/*
 * ocr.js —— 浏览器里的「检框 + 识别冠号」推理层（onnxruntime-web）
 *
 * 输入：canvas/ImageData 形式的 {data(RGBA), w, h}
 * 输出：冠号文本 + 方框（原图坐标）+ 摆正后的票面
 *
 * 所有预处理/后处理都按 PaddleOCR 的口径来：
 *   det: 长边缩到 960 并补到 32 的倍数，BGR，mean/std 归一化；DB 后处理
 *        thresh 0.3 / box_thresh 0.6 / unclip 1.5
 *   rec: 高 48 等比缩放，BGR，(x/255-0.5)/0.5；CTC 贪心解码
 */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.NoteOcr = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  let ort = null;
  let detSess = null, recSess = null;
  let CHARS = [];
  let IP = null;

  const ROMAN = {
    'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI', 'Ⅶ': 'VII',
    'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X', 'Ⅺ': 'XI', 'Ⅻ': 'XII',
    'ⅰ': 'i', 'ⅱ': 'ii', 'ⅲ': 'iii', 'ⅳ': 'iv', 'ⅴ': 'v', 'ⅵ': 'vi',
    'ⅶ': 'vii', 'ⅷ': 'viii', 'ⅸ': 'ix', 'ⅹ': 'x'
  };

  function normSerial(s) {
    if (!s) return '';
    let out = '';
    for (const ch of s) out += (ROMAN[ch] !== undefined ? ROMAN[ch] : ch);
    return out.toUpperCase().replace(/[^0-9A-Z]/g, '');
  }

  /* -------------------------- 罗马数字上下文修正 -------------------------- */

  const ROMAN_VAL = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const GLYPH_OF = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ'];
  const ASCII_OF = {
    'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V',
    'Ⅵ': 'VI', 'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X'
  };

  /** 一个罗马数字串的值；不是合法罗马数字返回 0 */
  function romanNum(s) {
    if (!s || !/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)) return 0;
    let t = 0;
    for (let i = 0; i < s.length; i++) {
      const v = ROMAN_VAL[s[i]], n = ROMAN_VAL[s[i + 1]] || 0;
      t += v < n ? -v : v;
    }
    return t;
  }

  /**
   * Ⅴ/V、Ⅹ/X、Ⅰ/I 字形本来就一样，模型有时会把字形输出成 ASCII。
   * 这里只做「同形字逐个换回字形」：Ⅰ→Ⅰ、V→Ⅴ、X→Ⅹ，绝不把相邻的
   * I 和 X 合成 Ⅸ —— 冠字是逐个印的（Ⅹ Ⅰ Ⅹ 三个字），合成会把
   * 分得很开的 Ⅹ Ⅰ Ⅹ 读成 ⅩⅨ（这就是之前那个 bug）。
   * 模型已经给出全字形时原样返回。
   */
  const ASCII_ONE = { I: 'Ⅰ', V: 'Ⅴ', X: 'Ⅹ' };

  function romanize(text) {
    if (!text) return text;
    const i = text.search(/\d/);
    if (i <= 0) return text;
    const pre = text.slice(0, i);
    if (!/[Ⅰ-Ⅹ]/.test(pre)) return text;                  // 完全没罗马字形：判不了，不动
    if (/[A-Z]/.test(pre.replace(/[IVX]/g, ''))) return text;  // 有别的字母：是拉丁冠字，不动
    if (!/[IVX]/.test(pre)) return text;                   // 模型全给的字形：它已经认对了
    let out = '';
    for (const ch of pre) out += (ASCII_ONE[ch] || ch);
    return out + text.slice(i);
  }

  /**
   * Ⅴ/Ⅵ、Ⅸ/Ⅹ 这两对字形只差一个 Ⅰ，模型在样本少的时候会互相串。
   * 冠字前缀里出现这几对的，顺手给出「换个字形」的备选文本（1~2 处替换），
   * 放到放大区里并列显示，让人一眼挑。
   */
  const CONFUSE = { 'Ⅴ': 'Ⅵ', 'Ⅵ': 'Ⅴ', 'Ⅸ': 'Ⅹ', 'Ⅹ': 'Ⅸ' };

  function romanAlts(text) {
    if (!text) return [];
    const i = text.search(/\d/);
    if (i <= 0) return [];
    const pre = text.slice(0, i), post = text.slice(i);
    const pos = [];
    for (let k = 0; k < pre.length && pos.length < 4; k++) {
      if (CONFUSE[pre[k]]) pos.push(k);
    }
    const swaps = [];
    for (let a = 0; a < pos.length; a++) swaps.push([pos[a]]);
    for (let a = 0; a < pos.length; a++) {
      for (let b = a + 1; b < pos.length; b++) swaps.push([pos[a], pos[b]]);
    }
    const out = [];
    for (const sw of swaps) {
      let s = pre;
      for (const k of sw) s = s.slice(0, k) + CONFUSE[s[k]] + s.slice(k + 1);
      const t = s + post;
      if (t !== text && out.indexOf(t) < 0) out.push(t);
      if (out.length >= 3) break;
    }
    return out;
  }

  function shapeScore(n) {
    if (!n || n.length < 5 || n.length > 18) return 0;
    const nd = (n.match(/\d/g) || []).length;
    if (nd < 5) return 0;
    if (/^\d{5,14}$/.test(n)) return 0.55;               // 纯数字（外汇券背面的 11376 只有 5 位）
    // 罗马数字冠字：Ⅰ Ⅱ Ⅲ … Ⅹ 经 normSerial 映射成 I/V/X，最多十组
    if (/^[IVX]{1,10}\d{4,10}$/.test(n)) return 0.95;
    if (/^[A-Z]{1,6}\d{5,10}$/.test(n)) return 1;         // MD669190 / J9069497791
    if (/^[A-Z]\d{5,10}[A-Z]$/.test(n)) return 0.9;       // H310826F / C078365R
    if (/^\d[A-Z]\d{5,10}$/.test(n)) return 0.9;          // 1K955369（分数冠字压印）
    // 其它「字母数字混排」一律不认：442 之类的碎框靠这条挡掉
    return 0;
  }

  /* ------------------------------ 张量预处理 ------------------------------ */

  /** RGB(A) → BGR 的 CHW float32 张量数据 */
  function toCHW(img, dstW, dstH, mean, std) {
    const ch = img.ch || 4;
    const src = img.data, sw = img.w, sh = img.h;
    const out = new Float32Array(3 * dstW * dstH);
    const plane = dstW * dstH;
    const kx = sw / dstW, ky = sh / dstH;
    for (let y = 0; y < dstH; y++) {
      const sy = Math.min(sh - 1, (y + 0.5) * ky - 0.5);
      const y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(sh - 1, y0 + 1);
      const wy = Math.max(0, Math.min(1, sy - y0));
      for (let x = 0; x < dstW; x++) {
        const sx = Math.min(sw - 1, (x + 0.5) * kx - 0.5);
        const x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(sw - 1, x0 + 1);
        const wx = Math.max(0, Math.min(1, sx - x0));
        const p00 = (y0 * sw + x0) * ch, p10 = (y0 * sw + x1) * ch;
        const p01 = (y1 * sw + x0) * ch, p11 = (y1 * sw + x1) * ch;
        for (let c = 0; c < 3; c++) {
          const v = (src[p00 + c] * (1 - wx) + src[p10 + c] * wx) * (1 - wy) +
            (src[p01 + c] * (1 - wx) + src[p11 + c] * wx) * wy;
          // RGB 的第 c 个通道 → BGR 平面
          const bgr = c === 0 ? 2 : (c === 2 ? 0 : 1);
          out[bgr * plane + y * dstW + x] = (v / 255 - mean[bgr]) / std[bgr];
        }
      }
    }
    return out;
  }

  const DET_MEAN = [0.485, 0.456, 0.406];   // BGR 顺序（与 PaddleOCR 一致）
  const DET_STD = [0.229, 0.224, 0.225];

  /* --------------------------------- 检测 --------------------------------- */

  async function detect(note, limit) {
    limit = limit || 960;
    const w0 = note.w, h0 = note.h;
    let s = Math.min(limit / w0, limit / h0);
    let nw = Math.max(32, Math.round(w0 * s / 32) * 32);
    let nh = Math.max(32, Math.round(h0 * s / 32) * 32);
    const data = toCHW(note, nw, nh, DET_MEAN, DET_STD);
    const t = new ort.Tensor('float32', data, [1, 3, nh, nw]);
    const feeds = {};
    feeds[detSess.inputNames[0]] = t;
    const out = await detSess.run(feeds);
    const prob = out[detSess.outputNames[0]].data;
    const boxes = dbPost(prob, nw, nh, w0 / nw, h0 / nh);
    return boxes;
  }

  /** DB 后处理：阈值 → 连通域 → 框得分 → unclip 外扩 */
  function dbPost(prob, w, h, sx, sy, thresh, boxThresh, unclip, minSize) {
    thresh = thresh === undefined ? 0.3 : thresh;
    boxThresh = boxThresh === undefined ? 0.6 : boxThresh;
    unclip = unclip === undefined ? 1.5 : unclip;
    minSize = minSize === undefined ? 3 : minSize;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < prob.length; i++) mask[i] = prob[i] > thresh ? 255 : 0;
    const cc = IP.connectedComponents(mask, w, h, true);
    const out = [];
    const sum = new Float64Array(cc.count + 1);
    const cnt = new Int32Array(cc.count + 1);
    for (let i = 0; i < prob.length; i++) {
      const l = cc.labels[i];
      if (l) { sum[l] += prob[i]; cnt[l]++; }
    }
    for (let i = 1; i <= cc.count; i++) {
      const st = cc.stats[i];
      if (Math.min(st.w, st.h) < minSize) continue;
      const score = sum[i] / Math.max(1, cnt[i]);
      if (score < boxThresh) continue;
      // unclip：按 PaddleOCR 的 distance = area*ratio/perimeter
      const d = st.area * unclip / (2 * (st.w + st.h));
      const x1 = Math.max(0, st.x - d), y1 = Math.max(0, st.y - d);
      const x2 = Math.min(w, st.x + st.w + d), y2 = Math.min(h, st.y + st.h + d);
      out.push({
        box: [x1 * sx, y1 * sy, x2 * sx, y2 * sy],
        score: score,
        src: [st.x, st.y, st.w, st.h]
      });
    }
    return out;
  }

  /* --------------------------------- 识别 --------------------------------- */

  function rotate90(img) {
    // 顺时针 90°：竖排的冠号转成横排
    const w = img.w, h = img.h, ch = img.ch || 4;
    const out = new Uint8Array(w * h * ch);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = h - 1 - y, ny = x;
        const sp = (y * w + x) * ch, dp = (ny * h + nx) * ch;
        for (let c = 0; c < ch; c++) out[dp + c] = img.data[sp + c];
      }
    }
    return { data: out, w: h, h: w, ch: ch };
  }

  /** 单块裁图 → 文本 / 置信度 / 间距 */
  async function recOnCrop(crop) {
    const rh = 48;
    const rw = Math.max(8, Math.min(1600, Math.round(crop.w * rh / crop.h)));
    const data = toCHW(crop, rw, rh, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
    const t = new ort.Tensor('float32', data, [1, 3, rh, rw]);
    const feeds = {};
    feeds[recSess.inputNames[0]] = t;
    const out = await recSess.run(feeds);
    return trimTail(ctcDecode(out[recSess.outputNames[0]]), 0.40);
  }

  /**
   * 竖排但「字本身是正立的、只是竖着往下堆」的号码（港币、纪念钞常见）。
   * 这种图转 90° 只会把字转歪；整条拼成横排再交给 rec 也不行——CTC 会把
   * 「1」这种细字当成空档跳过。所以按行把每个字切开，一个字一次识别。
   * 字的颜色可能是红也可能是黑：纸底亮度取 85 分位，比它暗一截、或明显偏红的算字。
   * 返回每个字的 [y1, y2)（列方向），定位不到像样的字块就返回 null。
   */
  function stackCells(img) {
    const w = img.w, h = img.h, ch = img.ch || 4, src = img.data;
    const n = w * h;
    const lum = new Float32Array(n);
    const red = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += ch) {
      const r = src[p], g = src[p + 1], b = src[p + 2];
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      red[i] = r - Math.max(g, b);
    }
    const sorted = Array.prototype.slice.call(lum).sort(function (a, b) { return a - b; });
    const bg = sorted[Math.floor(n * 0.85)] || 255;
    const thrL = bg * 0.55;
    // 字是深红/黑，纸底花纹只是浅红：红度阈值跟着图自己走
    const rs = Array.prototype.slice.call(red).sort(function (a, b) { return a - b; });
    const thrR = Math.max(40, (rs[Math.floor(n * 0.90)] || 0) * 0.9);
    const isInk = function (i) { return red[i] > thrR || lum[i] < thrL; };

    const prof = new Int32Array(h);
    let mx = 0;
    for (let y = 0; y < h; y++) {
      let c = 0;
      for (let x = 0; x < w; x++) {
        if (isInk(y * w + x)) c++;
      }
      prof[y] = c;
      if (c > mx) mx = c;
    }
    if (mx < 3) return null;
    const thr = Math.max(1.5, mx * 0.16);
    const bands = [];
    let st = -1;
    for (let y = 0; y <= h; y++) {
      const on = y < h && prof[y] >= thr;
      if (on && st < 0) st = y;
      else if (!on && st >= 0) { bands.push([st, y]); st = -1; }
    }
    if (bands.length < 3) return null;
    // 一个数字的笔画在行投影上会断成好几截：把挨得很近的段并回同一个字
    const mg = Math.max(3, Math.round(w * 0.13));
    const merged = [];
    for (const b of bands) {
      const last = merged[merged.length - 1];
      if (last && b[0] - last[1] <= mg) last[1] = b[1];
      else merged.push([b[0], b[1]]);
    }
    if (merged.length < 3 || merged.length > 24) return null;
    const hs = merged.map(function (b) { return b[1] - b[0]; })
      .sort(function (a, b) { return a - b; });
    const med = hs[hs.length >> 1];
    const keep = merged.filter(function (b) {
      const hh = b[1] - b[0];
      return hh >= med * 0.5 && hh <= med * 1.8;
    });
    if (keep.length < 3 || keep.length < merged.length * 0.6) return null;
    return keep;
  }

  /** 竖排逐字识别：一个字一次 rec，再按顺序拼起来 */
  async function recStacked(crop, bands) {
    const texts = [], confs = [];
    for (const b of bands) {
      const q = IP.cropImage(crop, 0, b[0], crop.w, b[1] - b[0]);
      const r = await recOnCrop(q);
      if (!r.text) continue;
      texts.push(r.text);
      confs.push(r.conf);
    }
    if (texts.length < 3) return null;
    // 单独一个「1」会被模型认成罗马数字 Ⅰ；只有左右都是纯数字字时才当 1
    for (let i = 0; i < texts.length; i++) {
      if (texts[i] !== 'Ⅰ') continue;
      const a = i > 0 ? texts[i - 1] : '0';
      const b = i < texts.length - 1 ? texts[i + 1] : '0';
      if (/^\d+$/.test(a) && /^\d+$/.test(b)) texts[i] = '1';
    }
    let sum = 0;
    for (const c of confs) sum += c;
    return { text: texts.join(''), conf: sum / confs.length };
  }

  async function recOne(note, box, pad) {
    pad = pad === undefined ? 0.10 : pad;
    const W = note.w, H = note.h;
    const cropAt = function (p) {
      const x1 = Math.max(0, Math.floor(box[0] - (box[2] - box[0]) * p));
      const y1 = Math.max(0, Math.floor(box[1] - (box[3] - box[1]) * p));
      const x2 = Math.min(W, Math.ceil(box[2] + (box[2] - box[0]) * p));
      const y2 = Math.min(H, Math.ceil(box[3] + (box[3] - box[1]) * p));
      if (x2 - x1 < 4 || y2 - y1 < 4) return null;
      return IP.cropImage(note, x1, y1, x2 - x1, y2 - y1);
    };
    const crop = cropAt(pad);
    if (!crop) return { text: '', conf: 0 };
    if (crop.h <= crop.w * 1.5) {
      const a = await recOnCrop(crop);
      // 检测框切得紧时末位常被挤掉（k04 的 QE99989731 就丢了末位 1，且
      // 逐字分全在 0.9 以上，内部再截是截不回来的）。留白放大到 0.25 再认一次：
      // 只有「在原串后面补了字」才采用 —— 以原文本开头、更长、平均分没掉超过
      // 0.10、形状仍合法。
      // 只认「补尾」不认「补头」：放大留白后首位很容易被吃掉一个字形的边
      // （r5 的 Ⅷ→Ⅶ、k01 的 J→L、w1 的 357185→Ⅷ357185），那不是补字；
      // 原本没字时更不许凭空冒一个（封箱单 a2 就会冒出假候选）。
      const wide = pad < 0.24 ? cropAt(0.25) : null;
      if (wide && wide.h <= wide.w * 1.5) {
        const b = await recOnCrop(wide);
        if (a.text.length > 0 && b.text.length > a.text.length &&
            b.text.startsWith(a.text) && b.conf >= a.conf - 0.10 &&
            shapeScore(normSerial(b.text)) > 0) return b;
      }
      return a;
    }
    // 高瘦框有两种完全不同的竖排：
    //   a) 整串被转了 90°（字躺着）→ 顺时针/逆时针各转一次
    //   b) 字是正立的、只是竖着往下堆（港币纪念钞）→ 逐字切开单独认
    let best = await recOnCrop(rotate90(crop));
    const ccw = await recOnCrop(rotate90(rotate90(rotate90(crop))));
    if (ccw.conf > best.conf) best = ccw;
    const bands = stackCells(crop);
    if (bands) {
      const rs = await recStacked(crop, bands);
      if (rs && rs.conf > best.conf) best = rs;
    }
    return best;
  }

  /**
   * [1,T,C] → 文本 + 平均置信度 + 字符间距。
   * gaps[i] 是第 i 个字符前面隔了几个 blank 帧：印字分得开（Ⅰ 与 Ⅹ 之间、
   * 冠字与号码之间）时这段时间位就会很长，用来判断「一个组合字形」还是「两个独立字形」。
   */
  function ctcDecode(tensor) {
    const dims = tensor.dims;
    const T = dims[1], C = dims[2];
    const p = tensor.data;
    let text = '', prev = -1, sum = 0, cnt = 0, blanks = 0;
    const gaps = [], scores = [];
    for (let t = 0; t < T; t++) {
      let bi = 0, bv = -1e9;
      for (let c = 0; c < C; c++) {
        const v = p[t * C + c];
        if (v > bv) { bv = v; bi = c; }
      }
      if (bi !== prev && bi !== 0) {
        text += (bi < CHARS.length ? CHARS[bi] : '');
        sum += bv; cnt++;                 // 模型输出已是 softmax 概率
        scores.push(bv);
        gaps.push(blanks);
        blanks = 0;
      } else if (bi === 0) {
        blanks++;
      }
      prev = bi;
    }
    return { text: text, conf: cnt ? sum / cnt : 0, gaps: gaps, scores: scores };
  }

  /**
   * 检测框常比号码本身宽一截，右边那片底纹会被 CTC 读成一两个字
   * （民国票 r3 就是末尾凭空多出「12」）。号码本身印得实、笔画清楚，
   * 底纹误读的那几个字置信度会明显低一截，所以只砍「末尾连续的低置信字」，
   * 中间不动，砍完还得剩至少 5 个字。
   */
  function trimTail(res, minScore) {
    if (!res || !res.scores || res.scores.length !== res.text.length) return res;
    let n = res.text.length;
    const keepMin = 5;
    while (n > keepMin && res.scores[n - 1] < minScore) n--;
    if (n === res.text.length) return res;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += res.scores[i];
    return {
      text: res.text.slice(0, n), conf: sum / n,
      gaps: res.gaps.slice(0, n), scores: res.scores.slice(0, n)
    };
  }

  /**
   * 掐头去尾：整图（含评级标签）那一遍常把号码连同旁边的字/条码一起框进来
   * （r2 的「冠号：ⅢⅡ 09191201」被读成「ⅩBⅢⅡ091912011T」——头多 ⅩB、尾多 1T）。
   *
   * 做法是在整串里枚举窗口 [i, j)，要求：
   *   1. 窗口两端那个字的置信度 ≥ edgeMin —— 读得虚的字不该被当成号码的开头/结尾；
   *   2. 窗口形状像冠号（shapeScore ≥ minShape）；
   * 满足的窗口里取最长的那段（同长取平均分高的），这样「ⅢⅡ09191201」不会被
   * 贪高分截成「ⅢⅡ0919120」。
   *
   * 再设一道闸：切掉的那截平均分必须 < minDropped。r2 切掉的 Ⅹ/ B / 1 / T 是
   * 0.69/0.57/0.18/0.47，平均 0.48；而评级标签上的条码串
   * （S1089E64E2132896006G、29065E2515511059G）整串都在 0.98 以上 —— 那是真印上去
   * 的字，切一半也能凑出「像冠号」的形状，但那是硬造，所以原样返回。
   * 只有「一个候选都没有」的兜底路径才用它，正常票根本走不到，影响面为零。
   */
  function trimJunk(res, minDropped, minShape) {
    if (!res || !res.scores || res.scores.length !== res.text.length) return res;
    const n = res.text.length;
    const keepMin = 5, edgeMin = 0.60;
    let best = null;
    for (let i = 0; i <= n - keepMin; i++) {
      if (res.scores[i] < edgeMin) continue;
      for (let j = i + keepMin; j <= n; j++) {
        if (res.scores[j - 1] < edgeMin) continue;
        const t = res.text.slice(i, j);
        if (shapeScore(normSerial(t)) < minShape) continue;
        const len = j - i;
        if (best && len < best.j - best.i) continue;
        let sum = 0;
        for (let k = i; k < j; k++) sum += res.scores[k];
        const conf = sum / len;
        if (!best || len > best.j - best.i || conf > best.conf) {
          best = { i: i, j: j, conf: conf };
        }
      }
    }
    if (!best) return res;
    if (best.i === 0 && best.j === n) return res;
    let dropped = 0;
    for (let k = 0; k < best.i; k++) dropped += res.scores[k];
    for (let k = best.j; k < n; k++) dropped += res.scores[k];
    const nd = n - (best.j - best.i);
    if (nd > 0 && dropped / nd >= minDropped) return res;
    return {
      text: res.text.slice(best.i, best.j), conf: best.conf,
      gaps: res.gaps.slice(best.i, best.j), scores: res.scores.slice(best.i, best.j)
    };
  }

  /* -------------------------------- 对外接口 -------------------------------- */

  async function init(opts) {
    ort = opts.ort;
    IP = opts.imgproc;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;
    if (opts.wasmBytes) {
      // ORT 1.19 的 wasm 后端 = mjs 胶水 + wasm 二进制，双击打开（file://）时都下不了，只能内联。
      //   wasm  → blob URL（ORT 会 fetch 它，blob 可 fetch）
      //   mjs   → blob URL（ORT 动态 import 它）
      // 注意：不能再同时设 wasmBinary —— 那样 ORT 就不设 locateFile，
      // 转而 new URL('.wasm', import.meta.url)，在 blob/data 模块里会抛 Invalid URL。
      const wasmUrl = URL.createObjectURL(
        new Blob([opts.wasmBytes], { type: 'application/wasm' }));
      const paths = { wasm: wasmUrl };
      if (opts.mjsB64) {
        const text = b64Text(opts.mjsB64);
        if (opts.mjsMode === 'data') {
          paths.mjs = 'data:text/javascript;base64,' + opts.mjsB64;
        } else {
          paths.mjs = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
        }
      }
      ort.env.wasm.wasmPaths = paths;
    }
    CHARS = ['blank'].concat(opts.dict || [], [' ']);
    // 只做「按框识别」的场景（标注台）可以不传 det，省掉一个会话
    detSess = opts.detBytes
      ? await ort.InferenceSession.create(opts.detBytes, { executionProviders: ['wasm'] })
      : null;
    recSess = await ort.InferenceSession.create(opts.recBytes, { executionProviders: ['wasm'] });
    return true;
  }

  function b64Text(b64) {
    const bin = atob(b64), n = bin.length;
    const u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(u8);
  }

  /** 旋转图里的框 → 原图（note）坐标；times 与 ImgProc.rotate90 一致 */
  function unrotBox(b, w, h, times) {
    const x1 = b[0], y1 = b[1], x2 = b[2], y2 = b[3];
    if (times === 1) return [y1, h - 1 - x2, y2, h - 1 - x1];
    if (times === 3) return [w - 1 - y2, x1, w - 1 - y1, x2];
    return [w - 1 - x2, h - 1 - y2, w - 1 - x1, h - 1 - y1];
  }

  function iou(a, b) {
    const ix1 = Math.max(a[0], b[0]), iy1 = Math.max(a[1], b[1]);
    const ix2 = Math.min(a[2], b[2]), iy2 = Math.min(a[3], b[3]);
    const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
    if (!inter) return 0;
    const ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
    return ua > 0 ? inter / ua : 0;
  }

  /**
   * 整条流水线：原图 → 票面（去斜裁切）→ 检框 → 逐框识别 → 打分挑冠号
   * 返回 { view, note, noteImg, cands }
   */
  async function run(img, onStep) {
    const t0 = performance.now();
    const view = IP.noteView(img);
    const note = view.img;
    if (onStep) onStep('已定位票面');
    let boxes = await detect(note);
    if (onStep) onStep('检到 ' + boxes.length + ' 个文本框');
    // 先把所有框都识别完再打分：前缀块（「1 压 K」的分数块、Ⅰ Ⅱ Ⅲ 这类罗马组）
    // 单独看 shapeScore 是 0 分，必须留着，下一步拼到号码框前面。
    const raw = [];
    for (const b of boxes) {
      const r = await recOne(note, b.box);
      if (!r.text) continue;
      raw.push({
        text: r.text.trim(), norm: normSerial(r.text), conf: r.conf,
        box: b.box, rect: IP.mapBoxBack(view, b.box)
      });
    }
    // 拼前缀：号码框左侧紧邻的小块，按 x 从左到右拼到号码前，
    // 输出 "1K 955369" / "Ⅰ Ⅱ Ⅲ 06173849" 这种保留分组的形式。
    for (const c of raw) {
      const bw = c.box[2] - c.box[0], bh = c.box[3] - c.box[1];
      if (!bw || !bh || bw / bh < 2) continue;          // 只处理「宽扁」的号码框
      if ((c.norm.match(/\d/g) || []).length < 5) continue;
      const pre = [];
      for (const p of raw) {
        if (p === c || p.absorbed || !p.text) continue;
        if (p.conf < 0.6 || p.norm.length > 8) continue; // 1K / Ⅰ / ⅡⅢ / ⅧⅨⅩ（VIII+IX+X=8）
        if (p.norm.length === 1 && /\d/.test(p.norm)) continue;  // 单个数字多半是碎框，别吸
        // 冠字块不一定是罗马字形：票样上的冠字就印成「（123）」，相当于别
        // 的票上的英文字母。纯罗马小块、方括号里的数字（识别常丢括号）、
        // 或「数字冠字（3 位以上）+ 纯数字号码」都按真冠字那样放宽距离。
        // 3 位下限是为了排除面额角上的「10」。
        const romanOnly = /^[IVX]+$/.test(p.norm) && !/\d/.test(p.text);
        const parenNum = /[（(]\s*\d{1,4}\s*[）)]/.test(p.text);
        const digitPrefix = /^\d{3,4}$/.test(p.norm) && /^\d/.test(c.norm);
        const prefixLike = romanOnly || parenNum || digitPrefix;
        const pw = p.box[2] - p.box[0], ph = p.box[3] - p.box[1];
        if (!pw || !ph) continue;
        const ar = pw / ph;
        if (ar < 0.35 || ar > (prefixLike ? 4.0 : 2.0)) continue;  // 冠字块可能更扁长
        if (pw > bw * (prefixLike ? 0.6 : 0.3)) continue;  // 明显比号码框小
        if (ph < bh * 0.5 || ph > bh * 1.7) continue;    // 和号码同一行高度
        const gap = c.box[0] - p.box[2];
        const maxGap = prefixLike ? Math.max(160, bw * 2.2) : Math.max(30, bw * 0.25);
        if (gap < -bw * 0.05 || gap > maxGap) continue;
        const dcy = Math.abs((p.box[1] + p.box[3]) / 2 - (c.box[1] + c.box[3]) / 2);
        if (dcy > bh * (prefixLike ? 0.7 : 0.45)) continue;
        // 拼完必须仍然像个冠号（只有 I/V/X/数字），否则说明吸错了东西
        // （比如连体钞角上的「10」+「BH008397」），不吸。
        if (!/^[IVX0-9]{4,16}$/.test(p.norm + c.norm)) continue;
        pre.push(p);
      }
      if (pre.length) {
        pre.sort(function (a, b) { return a.box[0] - b.box[0]; });
        pre.forEach(function (p) { p.absorbed = true; });
        c.text = pre.map(function (p) { return p.text; }).join(' ') + ' ' + c.text;
        c.norm = normSerial(c.text);
      }
    }
    const cands = [];
    for (const c of raw) {
      if (c.absorbed) continue;
      if (c.conf < 0.70) continue;      // 真冠号的置信度基本都在 0.88 以上，低分基本是票面上的杂字
      c.text = romanize(c.text);
      c.norm = normSerial(c.text);
      const shape = shapeScore(c.norm);
      if (shape <= 0) continue;
      // 票样上印的全零号（ZA0000000）是整批共用的固定号，不是这一枚的编号。
      // 外汇券 17376 那张就是全零号 1.000 把真号 16865470 压到第三位去了，
      // 所以降权到一半、状态也不给 auto。
      const fixedZero = /^[A-Z]{1,3}0{5,}$/.test(c.norm);
      cands.push({
        text: c.text, norm: c.norm, conf: c.conf, shape: shape,
        box: c.box, rect: c.rect, alts: romanAlts(c.text),
        score: (0.5 * shape + 0.5 * c.conf) * (fixedZero ? 0.5 : 1),
        status: shape >= 0.9 && c.conf >= 0.85 && !fixedZero ? 'auto' : 'review'
      });
    }
    const picked = cands;
    picked.sort(function (a, b) { return b.score - a.score; });
    // 同号印在两处 / 另一处略有差异：保留不重叠的前几名
    // 同号印在两处 / 连体钞一次印多张：保留全部不重叠的候选，
    // 去重与展示交给页面（连体钞 8 个冠号都要列出来）。
    const groups = [];
    for (const c of picked) {
      if (groups.length >= 12) break;
      let dup = false;
      for (const g of groups) {
        if (iou(g.box, c.box) > 0.3) { dup = true; break; }
      }
      if (!dup) groups.push(c);
    }
    // 票面上的日期、小字也会混进来：同一张票上的冠号框大小很接近，
    // 明显比其它候选矮一截的就是碎字（连体钞里的「13/2001」这种）。
    if (groups.length >= 3) {
      const hs = groups.map(function (c) { return c.box[3] - c.box[1]; }).sort(function (a, b) { return a - b; });
      const med = hs[hs.length >> 1];
      const keep = groups.filter(function (c) { return c.box[3] - c.box[1] >= med * 0.55; });
      if (keep.length >= 2 && keep.length < groups.length) {
        groups.length = 0;
        keep.forEach(function (c) { groups.push(c); });
      }
    }
    // 竖排号码 / 倒置扫描：票面摆正后一个字都没认到时，把票面转 90°、180°、
    // 270° 再检一遍；竖排的号码转过来就是横排，db+rec 都能正常工作。
    if (!groups.length) {
      for (const times of [1, 3, 2]) {
        const rt = IP.rotate90(note, times);
        const rb = await detect(rt, 1280);
        const got = [];
        for (const b of rb) {
          const r = await recOne(rt, b.box);
          if (!r.text || r.conf < 0.80) continue;
          const t = romanize(r.text), n = normSerial(t);
          const sh = shapeScore(n);
          if (sh <= 0) continue;
          const bb = unrotBox(b.box, note.w, note.h, times);
          got.push({
            text: t, norm: n, conf: r.conf, shape: sh, box: bb,
            rect: { cx: (bb[0] + bb[2]) / 2, cy: (bb[1] + bb[3]) / 2,
              w: bb[2] - bb[0], h: bb[3] - bb[1], a: 0 },
            score: 0.5 * sh + 0.5 * r.conf
          });
        }
        if (got.length) {
          got.sort(function (a, b) { return b.score - a.score; });
          got.forEach(function (c) {
            c.status = c.shape >= 0.9 && c.conf >= 0.85 ? 'auto' : 'review';
            c.rot = times * 90;
            groups.push(c);
          });
          break;
        }
      }
    }
    // 5 位纯数字只在票面上没有更正规的冠号时才算数（外汇券背面的 11376）；
    // 有正规冠号时，5 位纯数字多半是票上的期次/编号（国库券上的 19824）。
    if (groups.some(function (g) { return g.shape >= 0.9; })) {
      const keep5 = groups.filter(function (g) { return !/^\d{5}$/.test(g.norm); });
      if (keep5.length) {
        groups.length = 0;
        keep5.forEach(function (g) { groups.push(g); });
      }
    }
    // 票面上没找到：把整图（含评级标签）也检一遍，找 S/N 之类
    if (!groups.length) {
      const whole = await detect(img, 1280);
      for (const b of whole) {
        const r = trimJunk(await recOne(img, b.box), 0.70, 0.9);
        const n = normSerial(r.text);
        if (!r.text || r.conf < 0.85 || shapeScore(n) < 0.9) continue;
        groups.push({
          text: r.text, norm: n, conf: r.conf, shape: shapeScore(n),
          box: b.box, rect: { cx: (b.box[0] + b.box[2]) / 2, cy: (b.box[1] + b.box[3]) / 2, w: b.box[2] - b.box[0], h: b.box[3] - b.box[1], a: 0 },
          score: 0.5 * shapeScore(n) + 0.5 * r.conf, status: 'whole'
        });
      }
      groups.sort(function (a, b) { return b.score - a.score; });
    }
    // 评级盒照片：标签条（证书号 / 编号）会被一起检出来，位置固定在票面上部。
    // 只要下方还有别的候选，就把上沿这条降级成「来自评级标签」，别当冠号。
    // 只在「没定位到纸面」时做：一旦定位到纸面，裁切里本来就该没有标签。
    // （试过放宽到「总做」，外汇券 17376 那张误伤了票面右下的真号 —— 它那张
    //  note 的几何本身就把整块壳带进来了，属于 quad 定位问题，不是排序问题。）
    const onNote = groups.filter(function (g) { return g.status !== 'whole'; });
    const band = note.h * 0.25;
    if (!view.quad && onNote.some(function (g) { return g.box[1] > band; })) {
      onNote.forEach(function (g) {
        if (g.box[3] <= band) { g.status = 'label'; g.score *= 0.6; }
      });
      groups.sort(function (a, b) { return b.score - a.score; });
    }
    if (onStep) onStep('完成');
    return {
      // note 是识别用的原图；noteImg 只给界面看（自动色阶拉一下，灰蒙蒙的照片
      // 在缩略图里更清楚）。检测/识别走上色阶反而会掉字，两者必须分开。
      view: view, note: note,
      noteImg: IP.autoLevel ? IP.autoLevel(note) : note,
      cands: groups,
      ms: Math.round(performance.now() - t0)
    };
  }

  return {
    init: init, run: run, detect: detect, recOne: recOne,
    normSerial: normSerial, shapeScore: shapeScore, ctcDecode: ctcDecode
  };
});
