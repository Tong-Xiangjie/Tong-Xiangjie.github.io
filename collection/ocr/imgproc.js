/*
 * imgproc.js —— 浏览器端的最小图像处理库（纯 JS，无依赖）
 *
 * 目的：把 crop_note.py 里「从评级盒照片裁出票面 / 摆正 / 坐标映射」的逻辑
 *      1:1 移植到浏览器，这样静态网页（双击打开）也能得到与 Python 一致的结果。
 *
 * 只实现用得到的那几个算子：
 *   HSV 的 V/S、二值化、矩形核闭运算、8 邻域连通域、凸包 + 旋转卡壳的最小外接矩形、
 *   仿射变换（双线性 + 边界复制）。
 *
 * 像素格式：{data: Uint8ClampedArray|Uint8Array, w, h, ch}，data 按行优先，ch=3(RGB) 或 4(RGBA)。
 * 本文件同时可在 Node 下 require（用于和 Python 对照测试）。
 */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.ImgProc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------ 基础工具 ------------------------------ */

  function toRGB(img) {
    // 统一成 3 通道 RGB（RGBA 时丢掉 alpha）
    if (img.ch === 3) return img;
    const n = img.w * img.h;
    const out = new Uint8Array(n * 3);
    const src = img.data;
    for (let i = 0, p = 0, q = 0; i < n; i++, p += 4, q += 3) {
      out[q] = src[p]; out[q + 1] = src[p + 1]; out[q + 2] = src[p + 2];
    }
    return { data: out, w: img.w, h: img.h, ch: 3 };
  }

  /** V = max(r,g,b)，S = 255*(max-min)/max（与 OpenCV 的 HSV 一致） */
  function hsvVS(img) {
    const rgb = toRGB(img);
    const d = rgb.data, n = rgb.w * rgb.h;
    const V = new Uint8Array(n), S = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 3) {
      const r = d[p], g = d[p + 1], b = d[p + 2];
      let mx = r > g ? r : g; if (b > mx) mx = b;
      let mn = r < g ? r : g; if (b < mn) mn = b;
      V[i] = mx;
      S[i] = mx === 0 ? 0 : ((255 * (mx - mn)) / mx) | 0;
    }
    return { V: V, S: S, w: rgb.w, h: rgb.h };
  }

  /** 二值掩膜：pred(索引 i) 为真则 255，否则 0 */
  function maskFrom(w, h, pred) {
    const m = new Uint8Array(w * h);
    for (let i = 0, n = w * h; i < n; i++) m[i] = pred(i) ? 255 : 0;
    return m;
  }

  /* --------------------------- 形态学（矩形核） --------------------------- */

  // 单行滑动窗口最值（单调队列，O(1) 摊还）
  function slideRow(src, dst, w, h, k, isMax) {
    const r = k >> 1;
    const dq = new Int32Array(w + 1);
    for (let y = 0; y < h; y++) {
      const base = y * w;
      let head = 0, tail = 0;           // [head, tail)
      for (let x = 0; x < w + r; x++) {
        if (x < w) {
          const v = src[base + x];
          while (tail > head) {
            const bv = src[base + dq[tail - 1]];
            if (isMax ? bv <= v : bv >= v) tail--; else break;
          }
          dq[tail++] = x;
        }
        const cx = x - r;
        if (cx >= 0) {
          while (dq[head] < cx - r) head++;
          dst[base + cx] = src[base + dq[head]];
        }
      }
    }
  }

  function slideCol(src, dst, w, h, k, isMax) {
    const r = k >> 1;
    const dq = new Int32Array(h + 1);
    for (let x = 0; x < w; x++) {
      let head = 0, tail = 0;
      for (let y = 0; y < h + r; y++) {
        if (y < h) {
          const v = src[y * w + x];
          while (tail > head) {
            const bv = src[dq[tail - 1] * w + x];
            if (isMax ? bv <= v : bv >= v) tail--; else break;
          }
          dq[tail++] = y;
        }
        const cy = y - r;
        if (cy >= 0) {
          while (dq[head] < cy - r) head++;
          dst[cy * w + x] = src[dq[head] * w + x];
        }
      }
    }
  }

  function morphRect(mask, w, h, k, isMax) {
    const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
    slideRow(mask, tmp, w, h, k, isMax);
    slideCol(tmp, out, w, h, k, isMax);
    return out;
  }

  function dilateRect(mask, w, h, k) { return morphRect(mask, w, h, k, true); }
  function erodeRect(mask, w, h, k) { return morphRect(mask, w, h, k, false); }
  /** 闭运算：先膨胀后腐蚀 */
  function closeRect(mask, w, h, k) {
    return erodeRect(dilateRect(mask, w, h, k), w, h, k);
  }

  /* ------------------------------ 连通域 ------------------------------ */

  /**
   * 8 邻域连通域标注。
   * 返回 {labels: Int32Array, count, stats: [{x,y,w,h,area}]}（背景为 0，stats[0] 是背景）
   */
  function connectedComponents(mask, w, h, use8) {
    const labels = new Int32Array(w * h);   // 0 = 未标
    const stats = [{ x: 0, y: 0, w: 0, h: 0, area: 0 }];
    const stack = new Int32Array(w * h);
    let cur = 0;
    const dx8 = [1, -1, 0, 0, 1, 1, -1, -1];
    const dy8 = [0, 0, 1, -1, 1, -1, 1, -1];
    const nd = use8 === false ? 4 : 8;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i] || labels[i]) continue;
      cur++;
      let sp = 0;
      stack[sp++] = i;
      labels[i] = cur;
      let minx = w, miny = h, maxx = -1, maxy = -1, area = 0;
      while (sp > 0) {
        const p = stack[--sp];
        const x = p % w, y = (p / w) | 0;
        area++;
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
        for (let k = 0; k < nd; k++) {
          const nx = x + dx8[k], ny = y + dy8[k];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (mask[q] && !labels[q]) { labels[q] = cur; stack[sp++] = q; }
        }
      }
      stats.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, area: area });
    }
    return { labels: labels, count: cur, stats: stats };
  }

  /* --------------------------- 凸包 + 最小外接矩形 --------------------------- */

  function cross(o, a, b) {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }

  /** Andrew monotone chain；pts: [{x,y}] */
  function convexHull(pts) {
    if (pts.length <= 2) return pts.slice();
    const p = pts.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    const n = p.length;
    const hull = new Array(2 * n + 2);
    let k = 0;
    for (let i = 0; i < n; i++) {
      while (k >= 2 && cross(hull[k - 2], hull[k - 1], p[i]) <= 0) k--;
      hull[k++] = p[i];
    }
    for (let i = n - 2, t = k + 1; i >= 0; i--) {
      while (k >= t && cross(hull[k - 2], hull[k - 1], p[i]) <= 0) k--;
      hull[k++] = p[i];
    }
    return hull.slice(0, Math.max(0, k - 1));
  }

  /**
   * 最小面积外接矩形（旋转卡壳）。
   * 返回 4 个角点 [{x,y}...] 以及中心 {cx,cy}、两边长 {rw,rh}、OpenCV 风格角度 ang。
   */
  function minAreaRect(pts) {
    const hull = convexHull(pts);
    const n = hull.length;
    if (n === 0) return null;
    if (n === 1) {
      return { cx: hull[0].x, cy: hull[0].y, rw: 0, rh: 0, ang: 0, pts: [hull[0], hull[0], hull[0], hull[0]] };
    }
    if (n === 2) {
      const a = hull[0], b = hull[1];
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const ux = Math.cos(ang) * len / 2, uy = Math.sin(ang) * len / 2;
      return {
        cx: cx, cy: cy, rw: len, rh: 0, ang: ang * 180 / Math.PI,
        pts: [{ x: cx - ux, y: cy - uy }, { x: cx + ux, y: cy + uy },
        { x: cx + ux, y: cy + uy }, { x: cx - ux, y: cy - uy }]
      };
    }
    let best = null;
    for (let i = 0; i < n; i++) {
      const a = hull[i], b = hull[(i + 1) % n];
      let ex = b.x - a.x, ey = b.y - a.y;
      const el = Math.hypot(ex, ey);
      if (el < 1e-12) continue;
      ex /= el; ey /= el;
      // 以 (ex,ey) 为 x 轴，另一轴 (-ey,ex)
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (let j = 0; j < n; j++) {
        const u = hull[j].x * ex + hull[j].y * ey;
        const v = -hull[j].x * ey + hull[j].y * ex;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const wU = maxU - minU, hV = maxV - minV;
      const area = wU * hV;
      if (!best || area < best.area - 1e-9) {
        const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
        const cx = cu * ex - cv * ey, cy = cu * ey + cv * ex;
        best = { area: area, cx: cx, cy: cy, rw: wU, rh: hV, ang: Math.atan2(ey, ex) * 180 / Math.PI };
      }
    }
    const ang = best.ang * Math.PI / 180;
    const ex = Math.cos(ang), ey = Math.sin(ang);
    const hw = best.rw / 2, hh = best.rh / 2;
    const P = function (su, sv) {
      return { x: best.cx + su * hw * ex - sv * hh * ey, y: best.cy + su * hw * ey + sv * hh * ex };
    };
    best.pts = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
    return best;
  }

  /**
   * 由 4 个角点归一化成 {cx, cy, w, h, a}：
   * w/h 是去斜后的长/短边，a 是相对「横平竖直」的倾斜角（度，屏幕顺时针为正）。
   * 与 crop_note._norm_rect 等价。
   */
  function normRectFromCorners(pts, rw, rh) {
    let longest = -1, li = 0;
    const lens = [];
    for (let i = 0; i < 4; i++) {
      const a = pts[i], b = pts[(i + 1) % 4];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      lens.push(l);
      if (l > longest) { longest = l; li = i; }
    }
    let a0 = Math.atan2(pts[(li + 1) % 4].y - pts[li].y, pts[(li + 1) % 4].x - pts[li].x) * 180 / Math.PI;
    while (a0 <= -90) a0 += 180;
    while (a0 > 90) a0 -= 180;
    const tilt = a0 - 90 * Math.round(a0 / 90);        // 残差才是要摆正的角度
    const landscape = Math.abs(a0) < 45;
    const longSide = Math.max(rw, rh), shortSide = Math.min(rw, rh);
    let cx = 0, cy = 0;
    for (let i = 0; i < 4; i++) { cx += pts[i].x; cy += pts[i].y; }
    cx /= 4; cy /= 4;
    return {
      cx: cx, cy: cy,
      w: landscape ? longSide : shortSide,
      h: landscape ? shortSide : longSide,
      a: tilt
    };
  }

  /* --------------------------- 灰度 / 滤波 / 梯度 --------------------------- */

  function grayOf(img) {
    const rgb = toRGB(img);
    const d = rgb.data, n = rgb.w * rgb.h;
    const g = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 3) {
      g[i] = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000 | 0;
    }
    return { data: g, w: rgb.w, h: rgb.h };
  }

  /** 可分离滑动窗口均值滤波（边界按可用像素平均，效果接近 cv2.blur） */
  function boxBlur(g, w, h, k) {
    const r = k >> 1;
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const base = y * w;
      let sum = 0, cnt = 0;
      for (let x = 0; x < w; x++) {
        // 维护窗口 [x-r, x+r]
        if (x === 0) {
          for (let t = 0; t <= r && t < w; t++) { sum += g[base + t]; cnt++; }
        } else {
          const add = x + r, del = x - r - 1;
          if (add < w) { sum += g[base + add]; cnt++; }
          if (del >= 0) { sum -= g[base + del]; cnt--; }
        }
        tmp[base + x] = sum / cnt;
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0, cnt = 0;
      for (let y = 0; y < h; y++) {
        if (y === 0) {
          for (let t = 0; t <= r && t < h; t++) { sum += tmp[t * w + x]; cnt++; }
        } else {
          const add = y + r, del = y - r - 1;
          if (add < h) { sum += tmp[add * w + x]; cnt++; }
          if (del >= 0) { sum -= tmp[del * w + x]; cnt--; }
        }
        out[y * w + x] = sum / cnt;
      }
    }
    return out;
  }

  /** Sobel 梯度幅值（0~1020） */
  function sobelMag(g, w, h) {
    const mag = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = y > 0 ? y - 1 : 0, y2 = y < h - 1 ? y + 1 : h - 1;
      for (let x = 0; x < w; x++) {
        const x0 = x > 0 ? x - 1 : 0, x2 = x < w - 1 ? x + 1 : w - 1;
        const p00 = g[y0 * w + x0], p10 = g[y0 * w + x], p20 = g[y0 * w + x2];
        const p01 = g[y * w + x0], p21 = g[y * w + x2];
        const p02 = g[y2 * w + x0], p12 = g[y2 * w + x], p22 = g[y2 * w + x2];
        const gx = (p00 + 2 * p01 + p02) - (p20 + 2 * p21 + p22);
        const gy = (p00 + 2 * p10 + p20) - (p02 + 2 * p12 + p22);
        mag[y * w + x] = Math.sqrt(gx * gx + gy * gy);
      }
    }
    return mag;
  }

  /** 用直方图求分位数（scale 为最大值），比排序快 */
  function percentileOf(arr, p, scale) {
    const nb = 1024;
    const hist = new Int32Array(nb);
    let n = 0;
    for (let i = 0; i < arr.length; i++) {
      let b = (arr[i] / scale * nb) | 0;
      if (b < 0) b = 0; else if (b >= nb) b = nb - 1;
      hist[b]++; n++;
    }
    let acc = 0, target = (p / 100) * n;
    for (let b = 0; b < nb; b++) {
      acc += hist[b];
      if (acc >= target) return (b + 0.5) * scale / nb;
    }
    return scale;
  }

  /** 每个目标像素在源轴上的覆盖权重（等价 INTER_AREA 的采样网格） */
  function areaWeights(srcN, dstN) {
    const scale = srcN / dstN;
    const out = new Array(dstN);
    for (let d = 0; d < dstN; d++) {
      const a = d * scale, b = Math.min(srcN, (d + 1) * scale);
      const i0 = Math.floor(a), i1 = Math.min(srcN - 1, Math.max(i0, Math.ceil(b) - 1));
      const ws = new Float64Array(i1 - i0 + 1);
      let sum = 0;
      for (let i = i0; i <= i1; i++) {
        const l = Math.max(a, i), r = Math.min(b, i + 1);
        const w = r > l ? r - l : 0;
        ws[i - i0] = w; sum += w;
      }
      out[d] = { i0: i0, ws: ws, sum: sum > 0 ? sum : 1 };
    }
    return out;
  }

  /** 降采样（面积加权平均，等价 cv2.resize(INTER_AREA)） */
  function downscale(img, maxSide) {
    const w = img.w, h = img.h;
    const s = Math.min(1, maxSide / Math.max(w, h));
    if (s >= 1) return img;
    const nw = Math.max(1, Math.round(w * s)), nh = Math.max(1, Math.round(h * s));
    const ch = img.ch || 3;
    const xw = areaWeights(w, nw), yw = areaWeights(h, nh);
    // 先横向：w × nh 的 float 中间结果
    const tmp = new Float32Array(nw * h * ch);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < nw; x++) {
        const X = xw[x];
        for (let c = 0; c < ch; c++) {
          let acc = 0;
          for (let k = 0; k < X.ws.length; k++) {
            acc += img.data[(y * w + X.i0 + k) * ch + c] * X.ws[k];
          }
          tmp[(y * nw + x) * ch + c] = acc / X.sum;
        }
      }
    }
    const out = new Uint8Array(nw * nh * ch);
    const nc = Math.min(3, ch);
    for (let y = 0; y < nh; y++) {
      const Y = yw[y];
      for (let x = 0; x < nw; x++) {
        for (let c = 0; c < nc; c++) {
          let acc = 0;
          for (let k = 0; k < Y.ws.length; k++) {
            acc += tmp[((Y.i0 + k) * nw + x) * ch + c] * Y.ws[k];
          }
          const v = acc / Y.sum;
          out[(y * nw + x) * ch + c] = v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0);
        }
        if (ch === 4) out[(y * nw + x) * ch + 3] = 255;
      }
    }
    return { data: out, w: nw, h: nh, ch: ch };
  }

  /** 梯度强的点（角度扫描用），先降采样再取 92% 分位以上的点 */
  function edgePoints(roi, maxSide, keep) {
    maxSide = maxSide || 900; keep = keep || 25000;
    const small = downscale(roi, maxSide);
    const g = grayOf(small).data;
    const w = small.w, h = small.h;
    const mag = sobelMag(g, w, h);
    const thr = Math.max(percentileOf(mag, 92, 1024), 1e-6);
    const tmpX = [], tmpY = [];
    for (let i = 0; i < mag.length; i++) {
      if (mag[i] > thr) { tmpX.push(i % w); tmpY.push((i / w) | 0); }
    }
    const n = tmpX.length;
    const stride = n > keep ? Math.ceil(n / keep) : 1;
    const xs = new Float32Array(Math.ceil(n / stride)), ys = new Float32Array(xs.length);
    let k = 0;
    for (let i = 0; i < n; i += stride) { xs[k] = tmpX[i]; ys[k] = tmpY[i]; k++; }
    return { xs: xs.subarray(0, k), ys: ys.subarray(0, k) };
  }

  /** 点按 deg 旋转后 x/y 投影的集中度（越大越横平竖直） */
  function projScore(xs, ys, deg) {
    const n = xs.length;
    if (!n) return 0;
    const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
    const u = new Float32Array(n), v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const uu = xs[i] * c + ys[i] * s, vv = -xs[i] * s + ys[i] * c;
      u[i] = uu; v[i] = vv;
      if (uu < umin) umin = uu; if (uu > umax) umax = uu;
      if (vv < vmin) vmin = vv; if (vv > vmax) vmax = vv;
    }
    const hu = new Int32Array(Math.ceil(umax - umin) + 2);
    const hv = new Int32Array(Math.ceil(vmax - vmin) + 2);
    for (let i = 0; i < n; i++) {
      hu[(u[i] - umin) | 0]++;
      hv[(v[i] - vmin) | 0]++;
    }
    let sum = 0;
    for (let i = 0; i < hu.length; i++) sum += hu[i] * hu[i];
    for (let i = 0; i < hv.length; i++) sum += hv[i] * hv[i];
    return sum;
  }

  /** 角度扫描：粗扫 ±8°（0.25°）+ 细扫 ±0.35°（0.05°） */
  function sweepTilt(xs, ys, span, step, fineSpan, fineStep) {
    if (!xs || xs.length < 50) return 0;
    span = span || 8; step = step || 0.25;
    fineSpan = fineSpan || 0.35; fineStep = fineStep || 0.05;
    let best = -1, ba = 0;
    for (let d = -span; d <= span + 1e-9; d += step) {
      const sc = projScore(xs, ys, d);
      if (sc > best) { best = sc; ba = d; }
    }
    let best2 = -1, ba2 = ba;
    for (let d = ba - fineSpan; d <= ba + fineSpan + 1e-9; d += fineStep) {
      const sc = projScore(xs, ys, d);
      if (sc > best2) { best2 = sc; ba2 = d; }
    }
    return ba2;
  }

  /** 印刷纹理点：灰度减 9×9 均值的高频分量超阈值处（对颜色不敏感） */
  function texturePoints(roi, minFrac) {
    minFrac = minFrac === undefined ? 0.10 : minFrac;
    const W = roi.w, H = roi.h;
    const g = grayOf(roi).data;
    const base = boxBlur(g, W, H, 9);
    const hp = new Float32Array(W * H);
    for (let i = 0; i < hp.length; i++) hp[i] = Math.abs(g[i] - base[i]);
    const thr = Math.max(percentileOf(hp, 88, 255), 8);
    let m = new Uint8Array(W * H);
    for (let i = 0; i < hp.length; i++) m[i] = hp[i] > thr ? 255 : 0;
    const k = Math.max(3, Math.floor(W * 0.012)) | 1;
    m = closeRect(m, W, H, k);
    const cc = connectedComponents(m, W, H, true);
    if (!cc.count) return null;
    let bi = 1, ba = -1;
    for (let i = 1; i <= cc.count; i++) if (cc.stats[i].area > ba) { ba = cc.stats[i].area; bi = i; }
    if (ba < H * W * minFrac) return null;
    const stride = ba > 400000 ? Math.ceil(ba / 400000) : 1;
    const xs = new Float32Array(Math.ceil(ba / stride)), ys = new Float32Array(xs.length);
    let k2 = 0, seen = 0;
    for (let i = 0; i < W * H; i++) {
      if (cc.labels[i] !== bi) continue;
      if (seen++ % stride) continue;          // 按步长抽稀，均匀铺满整块
      xs[k2] = i % W; ys[k2] = (i / W) | 0; k2++;
      if (k2 >= xs.length) break;
    }
    return { xs: xs.subarray(0, k2), ys: ys.subarray(0, k2) };
  }

  function quantileSorted(arr, p) {
    const n = arr.length;
    if (!n) return 0;
    const idx = Math.min(n - 1, Math.max(0, Math.round((p / 100) * (n - 1))));
    return arr[idx];
  }

  /* --------------------------- find_note_rect --------------------------- */

  function arOf(b) {
    const bw = b[2] - b[0], bh = b[3] - b[1];
    return Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
  }

  function isStrip(b, W, H, arMin, thickMax) {
    arMin = arMin || 3.2; thickMax = thickMax || 0.35;
    const bw = b[2] - b[0], bh = b[3] - b[1];
    if (arOf(b) < arMin) return false;
    return (bw >= bh ? bh : bw) <= (bw >= bh ? H : W) * thickMax;
  }

  function isNote(b, W, H, areaMin, arMax) {
    areaMin = areaMin || 0.04; arMax = arMax || 3.2;
    if ((b[2] - b[0]) * (b[3] - b[1]) < W * H * areaMin) return false;
    return arOf(b) <= arMax;
  }

  function brightComponents(img, vThresh, ksize, minArea) {
    vThresh = vThresh || 170; ksize = ksize || 21; minArea = minArea || 0.012;
    const W = img.w, H = img.h;
    const vs = hsvVS(img);
    let m = maskFrom(W, H, function (i) { return vs.V[i] > vThresh; });
    m = closeRect(m, W, H, ksize);
    const cc = connectedComponents(m, W, H, true);
    const out = [];
    for (let i = 1; i <= cc.count; i++) {
      const s = cc.stats[i];
      if (s.area < W * H * minArea) continue;
      out.push([s.area / (W * H), [s.x, s.y, s.x + s.w, s.y + s.h]]);
    }
    out.sort(function (a, b) { return b[0] - a[0]; });
    return out;
  }

  /** 把与主块同向对齐、彼此相接的紧凑块并进来（防止票面被深色横带切碎） */
  function mergeAligned(main, others, W, H, gap) {
    gap = gap === undefined ? 0.04 : gap;
    let x1 = main[0], y1 = main[1], x2 = main[2], y2 = main[3];
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < others.length; i++) {
        const b = others[i];
        if (!b) continue;
        const bx1 = b[0], by1 = b[1], bx2 = b[2], by2 = b[3];
        const ov = Math.min(x2, bx2) - Math.max(x1, bx1);
        const ovw = ov / Math.max(1, Math.min(x2 - x1, bx2 - bx1));
        const vgap = Math.max(y1, by1) - Math.min(y2, by2);
        const ovv = (Math.min(y2, by2) - Math.max(y1, by1)) / Math.max(1, Math.min(y2 - y1, by2 - by1));
        const hgap = Math.max(x1, bx1) - Math.min(x2, bx2);
        const alignedV = ovw > 0.6 && vgap >= 0 && vgap <= H * gap;
        const alignedH = ovv > 0.6 && hgap >= 0 && hgap <= W * gap;
        if (alignedV || alignedH) {
          x1 = Math.min(x1, bx1); y1 = Math.min(y1, by1);
          x2 = Math.max(x2, bx2); y2 = Math.max(y2, by2);
          changed = true;
        }
      }
      if (changed && arOf([x1, y1, x2, y2]) > 3.5) return main;
    }
    return [x1, y1, x2, y2];
  }

  /** 印刷纹理（高频）掩膜：灰度减去 9×9 均值，超过自适应分位处算纹理 */
  function textureMaskOf(g, w, h, kFrac, pct, minThr) {
    kFrac = kFrac || 0.012; pct = pct === undefined ? 88 : pct;
    minThr = minThr === undefined ? 8 : minThr;
    const base = boxBlur(g, w, h, 9);
    const hp = new Float32Array(w * h);
    for (let i = 0; i < hp.length; i++) hp[i] = Math.abs(g[i] - base[i]);
    const thr = Math.max(percentileOf(hp, pct, 255), minThr);
    let m = new Uint8Array(w * h);
    for (let i = 0; i < hp.length; i++) m[i] = hp[i] > thr ? 255 : 0;
    const k = Math.max(3, Math.floor(w * kFrac)) | 1;
    return closeRect(m, w, h, k);
  }

  /**
   * 只看印刷纹理直接找票面（与 crop_note._note_blob_box 对应）：
   * 纹理块是实心矩形（填充率高），塑料壳浮雕花纹是空心环（填充率低）。
   * 返回 [x1,y1,x2,y2] 或 null。
   */
  function noteBlobBox(img, maxSide, minFrac, fillMin, arMax) {
    maxSide = maxSide || 1000; minFrac = minFrac || 0.04;
    fillMin = fillMin || 0.55; arMax = arMax || 3.6;
    const W = img.w, H = img.h;
    const small = downscale(img, maxSide);
    const w = small.w, h = small.h;
    const g = grayOf(small).data;
    const m = textureMaskOf(g, w, h);
    const cc = connectedComponents(m, w, h, true);
    let best = null, bestSc = 0;
    for (let i = 1; i <= cc.count; i++) {
      const s = cc.stats[i];
      if (s.area < w * h * minFrac || s.w < 24 || s.h < 24) continue;
      if (Math.max(s.w, s.h) / Math.max(1, Math.min(s.w, s.h)) > arMax) continue;
      const fill = s.area / (s.w * s.h);
      if (fill < fillMin) continue;
      const sc = s.area * fill * fill;
      if (sc > bestSc) { bestSc = sc; best = [s.x, s.y, s.x + s.w, s.y + s.h]; }
    }
    if (!best) return null;
    const k = W / w;                       // 降采样比例（横向）
    const ky = H / h;
    return [Math.max(0, Math.round(best[0] * k)), Math.max(0, Math.round(best[1] * ky)),
    Math.min(W, Math.round(best[2] * k)), Math.min(H, Math.round(best[3] * ky))];
  }

  /**
   * 只看颜色饱和度找票面。纸币基本都有大片彩色印刷，而评级盒内衬、塑料壳、
   * 桌面都是灰的（S 接近 0）。纪念券这类「大块平涂 + 一大片白」的票，
   * 纹理块会因为 fill 不够被判掉，这里补一条。
   * 返回 [x1,y1,x2,y2] 或 null。
   */
  function satBlobBox(img, maxSide, minFrac, fillMin, arMax) {
    maxSide = maxSide || 1000; minFrac = minFrac || 0.04;
    fillMin = fillMin || 0.5; arMax = arMax || 3.6;
    const W = img.w, H = img.h;
    const small = downscale(img, maxSide);
    const w = small.w, h = small.h;
    const vs = hsvVS(small);
    const n = w * h;
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = (vs.S[i] > 55 && vs.V[i] > 40) ? 255 : 0;
    const k = Math.max(3, Math.floor(w * 0.005)) | 1;
    const mm = closeRect(m, w, h, k);
    const cc = connectedComponents(mm, w, h, true);
    let best = null, bestSc = 0;
    for (let i = 1; i <= cc.count; i++) {
      const s = cc.stats[i];
      if (s.area < n * minFrac || s.w < 24 || s.h < 24) continue;
      if (Math.max(s.w, s.h) / Math.max(1, Math.min(s.w, s.h)) > arMax) continue;
      const fill = s.area / (s.w * s.h);
      if (fill < fillMin) continue;
      const sc = s.area * fill * fill;
      if (sc > bestSc) { bestSc = sc; best = [s.x, s.y, s.x + s.w, s.y + s.h]; }
    }
    if (!best) return null;
    const kx = W / w, ky = H / h;
    return [Math.max(0, Math.round(best[0] * kx)), Math.max(0, Math.round(best[1] * ky)),
    Math.min(W, Math.round(best[2] * kx)), Math.min(H, Math.round(best[3] * ky))];
  }

  /**
   * 只看「像纸的颜色」找票面：黑壳评级盒里票面的淡色半边几乎没有印刷纹理，
   * 饱和度也很低，纹理块和 satBlob 都只吃得到有图案的那半个，结果裁成半张票。
   * 这里把饱和度闸门压到「不是中性灰」就够了（纸偏暖、盒内衬是灰的），
   * 再去掉过暗的像素，取最大连通域，框住的基本就是整张纸。
   * 返回 [x1,y1,x2,y2] 或 null。
   */
  function paperBlobBox(img, maxSide, satMin, vMin, minFrac, fillMin, arMax) {
    maxSide = maxSide || 1000; satMin = satMin || 18; vMin = vMin || 110;
    minFrac = minFrac || 0.03; fillMin = fillMin || 0.45; arMax = arMax || 3.6;
    const W = img.w, H = img.h;
    const small = downscale(img, maxSide);
    const w = small.w, h = small.h;
    const vs = hsvVS(small);
    const n = w * h;
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = (vs.S[i] > satMin && vs.V[i] > vMin) ? 255 : 0;
    const k = Math.max(3, Math.floor(w * 0.004)) | 1;
    const mm = closeRect(m, w, h, k);
    const cc = connectedComponents(mm, w, h, true);
    let best = null, bestSc = 0;
    for (let i = 1; i <= cc.count; i++) {
      const s = cc.stats[i];
      if (s.area < n * minFrac || s.w < 24 || s.h < 24) continue;
      if (Math.max(s.w, s.h) / Math.max(1, Math.min(s.w, s.h)) > arMax) continue;
      const fill = s.area / (s.w * s.h);
      if (fill < fillMin) continue;
      const sc = s.area * fill * fill;
      if (sc > bestSc) { bestSc = sc; best = [s.x, s.y, s.x + s.w, s.y + s.h]; }
    }
    if (!best) return null;
    const kx = W / w, ky = H / h;
    return [Math.max(0, Math.round(best[0] * kx)), Math.max(0, Math.round(best[1] * ky)),
    Math.min(W, Math.round(best[2] * kx)), Math.min(H, Math.round(best[3] * ky))];
  }

  /** 旧版亮块逻辑：票面/标签条都比外壳亮时的兜底 */
  function brightBBox(img) {
    const W = img.w, H = img.h;
    const comps = brightComponents(img);
    if (!comps.length) return null;
    const notes = [], strips = [];
    for (let i = 0; i < comps.length; i++) {
      const b = comps[i][1];
      if (isNote(b, W, H)) notes.push(b);
      if (isStrip(b, W, H)) strips.push(b);
    }
    if (notes.length && (notes[0][2] - notes[0][0]) * (notes[0][3] - notes[0][1]) >= W * H * 0.12) {
      return mergeAligned(notes[0], notes.slice(1), W, H);
    }
    if (strips.length) {
      let x1 = 0, y1 = 0, x2 = W, y2 = H;
      for (let i = 0; i < strips.length; i++) {
        const b = strips[i];
        const bw = b[2] - b[0], bh = b[3] - b[1];
        if (bw >= bh) {
          if ((b[1] + b[3]) / 2 < H / 2) y1 = Math.max(y1, b[3]);
          else y2 = Math.min(y2, b[1]);
        } else {
          if ((b[0] + b[2]) / 2 < W / 2) x1 = Math.max(x1, b[2]);
          else x2 = Math.min(x2, b[0]);
        }
      }
      if (x2 - x1 > W * 0.3 && y2 - y1 > H * 0.3) return [x1, y1, x2, y2];
    }
    return null;
  }

  /**
   * 票面的旋转矩形 {cx, cy, w, h, a}；找不到可信票面时返回 null。
   * 与 crop_note.find_note_rect 一一对应：
   *   纹理块定位 ROI → 角度扫描求倾斜 → 印刷纹理求紧致边框。
   */
  function findNoteRect(img) {
    const W = img.w, H = img.h;
    let bbox = noteBlobBox(img);
    if (!bbox || (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) < W * H * 0.03) {
      bbox = brightBBox(img);
    }
    if (!bbox) return null;

    const x1 = Math.max(0, Math.floor(bbox[0])), y1 = Math.max(0, Math.floor(bbox[1]));
    const x2 = Math.min(W, Math.floor(bbox[2])), y2 = Math.min(H, Math.floor(bbox[3]));
    if ((x2 - x1) * (y2 - y1) > W * H * 0.90) return null;   // 几乎覆盖全图：裸票

    const roi = cropImage(img, x1, y1, x2 - x1, y2 - y1);
    const ep = edgePoints(roi);
    const a = sweepTilt(ep.xs, ep.ys);

    const tp = texturePoints(roi);
    let cx, cy, w, h;
    if (!tp) {
      // 纹理太稀：退回亮块外形（角度仍用扫描结果）
      const landscape = roi.w >= roi.h;
      w = landscape ? roi.w : roi.h; h = landscape ? roi.h : roi.w;
      cx = roi.w / 2; cy = roi.h / 2;
    } else {
      const rad = a * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
      const n = tp.xs.length;
      const u = new Float32Array(n), v = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        u[i] = tp.xs[i] * c + tp.ys[i] * s;
        v[i] = -tp.xs[i] * s + tp.ys[i] * c;
      }
      const us = u.slice().sort(), vs = v.slice().sort();
      const u1 = quantileSorted(us, 0.3), u2 = quantileSorted(us, 99.7);
      const v1 = quantileSorted(vs, 0.3), v2 = quantileSorted(vs, 99.7);
      const mu = (u1 + u2) / 2, mv = (v1 + v2) / 2;
      cx = mu * c - mv * s;
      cy = mu * s + mv * c;
      w = (u2 - u1) * 1.02; h = (v2 - v1) * 1.02;
    }
    const out = { cx: cx + x1, cy: cy + y1, w: w, h: h, a: a };
    out.w = Math.min(out.w, W);
    out.h = Math.min(out.h, H);
    out.cx = Math.min(Math.max(out.cx, out.w / 2), W - out.w / 2);
    out.cy = Math.min(Math.max(out.cy, out.h / 2), H - out.h / 2);
    return out;
  }

  /* --------------------------- 票面四角（透视） --------------------------- */

  /**
   * 总最小二乘直线拟合（等价于对质心做 PCA），带两轮截尾以近似 cv2.DIST_HUBER。
   * 返回 {x0, y0, vx, vy}：过质心的单位方向向量。
   */
  function fitLineTLS(xs, ys, idx) {
    const n = idx.length;
    if (n < 2) return null;
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += xs[idx[i]]; my += ys[idx[i]]; }
    mx /= n; my /= n;

    let keep = idx;
    let vx = 1, vy = 0;
    for (let it = 0; it < 3; it++) {
      let sxx = 0, syy = 0, sxy = 0;
      for (let i = 0; i < keep.length; i++) {
        const dx = xs[keep[i]] - mx, dy = ys[keep[i]] - my;
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
      }
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);   // 主轴角度
      vx = Math.cos(th); vy = Math.sin(th);
      if (it === 2) break;
      // 残差 = 到直线的垂距；截掉离群点再拟合一次
      const res = new Float64Array(keep.length);
      let sum = 0;
      for (let i = 0; i < keep.length; i++) {
        const dx = xs[keep[i]] - mx, dy = ys[keep[i]] - my;
        const r = Math.abs(dx * vy - dy * vx);
        res[i] = r; sum += r;
      }
      const cut = Math.max(1.5, 2.0 * (sum / keep.length));
      const next = [];
      for (let i = 0; i < keep.length; i++) {
        if (res[i] <= cut) next.push(keep[i]);
      }
      if (next.length < Math.max(8, keep.length * 0.5)) break;
      keep = next;
      // 用保留下来的点重新估质心
      let ax = 0, ay = 0;
      for (let i = 0; i < keep.length; i++) { ax += xs[keep[i]]; ay += ys[keep[i]]; }
      mx = ax / keep.length; my = ay / keep.length;
    }
    return { x0: mx, y0: my, vx: vx, vy: vy };
  }

  /** 两条直线 {x0,y0,vx,vy} 求交；平行返回 null */
  function lineIntersect(l1, l2) {
    const den = l1.vx * l2.vy - l1.vy * l2.vx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((l2.x0 - l1.x0) * l2.vy - (l2.y0 - l1.y0) * l2.vx) / den;
    return [l1.x0 + t * l1.vx, l1.y0 + t * l1.vy];
  }

  /**
   * 由「印刷纹理点」拟合票面的四个角（tl, tr, br, bl）。
   * 与 crop_note._quad_from_points 一致：极值初始化 + 三轮带状鲁棒直线拟合求交。
   */
  function quadFromPoints(xs, ys) {
    const n = xs.length;
    if (n < 80) return null;
    let iTL = 0, iBR = 0, iTR = 0, iBL = 0;
    let minS = Infinity, maxS = -Infinity, maxD = -Infinity, minD = Infinity;
    for (let i = 0; i < n; i++) {
      const s = xs[i] + ys[i], d = xs[i] - ys[i];
      if (s < minS) { minS = s; iTL = i; }
      if (s > maxS) { maxS = s; iBR = i; }
      if (d > maxD) { maxD = d; iTR = i; }
      if (d < minD) { minD = d; iBL = i; }
    }
    let quad = [[xs[iTL], ys[iTL]], [xs[iTR], ys[iTR]],
    [xs[iBR], ys[iBR]], [xs[iBL], ys[iBL]]];

    const all = new Int32Array(n);
    for (let i = 0; i < n; i++) all[i] = i;

    for (let iter = 0; iter < 3; iter++) {
      const lines = [];
      let ok = true;
      for (let k = 0; k < 4; k++) {
        const a = quad[k], b = quad[(k + 1) % 4];
        const ex = b[0] - a[0], ey = b[1] - a[1];
        const L = Math.hypot(ex, ey);
        if (L < 8) { ok = false; break; }
        const ux = ex / L, uy = ey / L;
        const nx = -uy, ny = ux;
        const band = Math.max(2, 0.02 * L);
        const sel = [];
        for (let i = 0; i < n; i++) {
          const dx = xs[i] - a[0], dy = ys[i] - a[1];
          const dist = Math.abs(dx * nx + dy * ny);
          if (dist >= band) continue;
          const t = dx * ux + dy * uy;
          if (t <= -0.03 * L || t >= 1.03 * L) continue;
          sel.push(i);
        }
        if (sel.length < 20) { ok = false; break; }
        const ln = fitLineTLS(xs, ys, sel);
        if (!ln) { ok = false; break; }
        lines.push(ln);
      }
      if (!ok) break;
      const next = [];
      for (let k = 0; k < 4; k++) {
        const p = lineIntersect(lines[(k + 3) % 4], lines[k]);
        if (!p) { ok = false; break; }
        next.push(p);
      }
      if (!ok || next.length !== 4) break;
      quad = next;
    }
    return quad;
  }

  /** 四角是否像个票面（凸、不太扁、面积合理、角不过钝） */
  function quadOk(quad, W, H) {
    if (!quad || quad.length !== 4) return false;
    for (let i = 0; i < 4; i++) {
      if (!isFinite(quad[i][0]) || !isFinite(quad[i][1])) return false;
    }
    let area = 0;
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4];
      area += a[0] * b[1] - b[0] * a[1];
    }
    area = Math.abs(area) / 2;
    if (area < W * H * 0.03 || area > W * H * 0.97) return false;
    // 凸性：相邻叉积同号
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4], c = quad[(i + 2) % 4];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) < 1e-9) return false;
      const s = cr > 0 ? 1 : -1;
      if (sign === 0) sign = s; else if (s !== sign) return false;
    }
    for (let k = 0; k < 4; k++) {
      const a = quad[(k + 3) % 4], b = quad[k], c = quad[(k + 1) % 4];
      const v1x = a[0] - b[0], v1y = a[1] - b[1];
      const v2x = c[0] - b[0], v2y = c[1] - b[1];
      const n1 = Math.hypot(v1x, v1y), n2 = Math.hypot(v2x, v2y);
      if (n1 < 1 || n2 < 1) return false;
      const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
      const ang = Math.acos(cos) * 180 / Math.PI;
      if (ang < 35 || ang > 145) return false;
    }
    return true;
  }

  /** 5 抽头高斯（[1,4,6,4,1]/16，边界复制），近似 cv2.GaussianBlur((5,5), 0) */
  function gauss5(g, w, h) {
    const k = [1, 4, 6, 4, 1];
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const base = y * w;
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let i = -2; i <= 2; i++) {
          let xx = x + i;
          if (xx < 0) xx = 0; else if (xx > w - 1) xx = w - 1;
          s += g[base + xx] * k[i + 2];
        }
        tmp[base + x] = s / 16;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let i = -2; i <= 2; i++) {
          let yy = y + i;
          if (yy < 0) yy = 0; else if (yy > h - 1) yy = h - 1;
          s += tmp[yy * w + x] * k[i + 2];
        }
        out[y * w + x] = s / 16;
      }
    }
    return out;
  }

  /** 双线性采样（越界返回 NaN） */
  function sampleGray(g, w, h, x, y) {
    if (x < 0 || y < 0 || x > w - 1.001 || y > h - 1.001) return NaN;
    const x0 = x | 0, y0 = y | 0;
    const fx = x - x0, fy = y - y0;
    return (g[y0 * w + x0] * (1 - fx) * (1 - fy) + g[y0 * w + x0 + 1] * fx * (1 - fy) +
      g[(y0 + 1) * w + x0] * (1 - fx) * fy + g[(y0 + 1) * w + x0 + 1] * fx * fy);
  }

  /**
   * 把「印刷纹理」四角外扩到纸边 —— 有白边的票面靠这一步才不会被切掉白边。
   * 与 crop_note._expand_quad_to_paper 一致：
   *   · 对每条边沿外法线取灰度剖面，整条边 17 个采样点逐位移取中位数；
   *   · 找最外侧那段够厚的「亮带」——亮带就是纸（白边），亮带外侧即纸边；
   *   · 印花→白边的跳变外面紧跟同一亮带，会被并进去，不会被误当纸边；
   *   · 亮带一直延伸出去（分辨不出纸边）就不动。
   */
  function expandQuadToPaper(img, quad, brightFrac, minBand) {
    brightFrac = brightFrac === undefined ? 0.72 : brightFrac;
    minBand = minBand === undefined ? 5 : minBand;
    const W = img.w, H = img.h;
    const g = gauss5(grayOf(img).data, W, H);
    const NT = 17;
    let cx = 0, cy = 0;
    for (let i = 0; i < 4; i++) { cx += quad[i][0]; cy += quad[i][1]; }
    cx /= 4; cy /= 4;
    const lines = [];
    for (let k = 0; k < 4; k++) {
      const a = quad[k], b = quad[(k + 1) % 4];
      const vx0 = b[0] - a[0], vy0 = b[1] - a[1];
      const L = Math.hypot(vx0, vy0);
      if (L < 12) return quad;
      let nx = -vy0 / L, ny = vx0 / L;
      if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      const D = Math.floor(Math.min(Math.max(0.08 * Math.min(W, H), 14), 0.25 * L));
      const rows = [];
      for (let i = 0; i < NT; i++) {
        const t = 0.10 + 0.05 * i;
        const px = a[0] + vx0 * t, py = a[1] + vy0 * t;
        const prof = new Float64Array(D + 1);
        let bad = false;
        for (let d = 0; d <= D; d++) {
          const v = sampleGray(g, W, H, px + nx * d, py + ny * d);
          prof[d] = v;
          if (d < 6 && isNaN(v)) bad = true;
        }
        if (bad) continue;
        rows.push(prof);
      }
      if (rows.length < 6) { lines.push(null); continue; }
      // 逐位移取中位数（忽略越界产生的 NaN，等价于 np.nanmedian）
      const lv = new Float64Array(D + 1);
      const col = [];
      for (let d = 0; d <= D; d++) {
        col.length = 0;
        for (let r = 0; r < rows.length; r++) {
          const v = rows[r][d];
          if (!isNaN(v)) col.push(v);
        }
        if (!col.length) { lv[d] = -1; continue; }
        col.sort(function (p, q) { return p - q; });
        const m = col.length;
        lv[d] = m % 2 ? col[(m - 1) >> 1] : (col[m / 2 - 1] + col[m / 2]) / 2;
      }
      let peak = -Infinity;
      for (let d = 0; d <= D; d++) if (lv[d] > peak) peak = lv[d];
      if (!(peak >= lv[0] + 20)) { lines.push(null); continue; }   // 外面没有更亮的纸
      const thr = brightFrac * peak;
      let shift = 0;
      let d = D;
      while (d >= 0) {
        if (lv[d] >= thr) {
          const e = d;
          while (d >= 0 && lv[d] >= thr) d--;
          if (e >= D) break;                     // 亮带一直延伸出去：分辨不出纸边
          if (e - d >= minBand) { shift = e + 1; break; }
        } else {
          d--;
        }
      }
      if (shift < 1) { lines.push(null); continue; }
      const ax = a[0] + nx * shift, ay = a[1] + ny * shift;
      lines.push({ x0: ax, y0: ay, vx: vx0 / L, vy: vy0 / L });
    }
    const out = [];
    for (let k = 0; k < 4; k++) {
      const l1 = lines[(k + 3) % 4], l2 = lines[k];
      if (!l1 || !l2) return quad;
      const p = lineIntersect(l1, l2);
      if (!p) return quad;
      out.push(p);
    }
    return out;
  }

  /**
   * 只保留纹理点的「主块」：按行/列密度找被空行隔开的若干段，取点数最多的那段。
   * 与 crop_note._core_points 一致：壳子噪点常和印花连成一块，按空档切开能去掉污染。
   */
  function corePoints(xs, ys, frac, massMin) {
    frac = frac === undefined ? 0.12 : frac;
    massMin = massMin === undefined ? 0.6 : massMin;
    if (xs.length < 100) return { xs: xs, ys: ys };
    const mainRun = function (vals) {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < vals.length; i++) {
        const v = Math.round(vals[i]);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      const n = hi - lo + 1;
      const cnt = new Float64Array(n);
      for (let i = 0; i < vals.length; i++) cnt[Math.round(vals[i]) - lo]++;
      let mx = 0, total = 0;
      for (let i = 0; i < n; i++) { if (cnt[i] > mx) mx = cnt[i]; total += cnt[i]; }
      const thr = mx * frac;
      const runs = [];
      let s = -1;
      for (let i = 0; i < n; i++) {
        if (cnt[i] >= thr) { if (s < 0) s = i; }
        else if (s >= 0) { runs.push([s, i - 1]); s = -1; }
      }
      if (s >= 0) runs.push([s, n - 1]);
      if (runs.length <= 1) return [lo, hi];
      let best = null;
      for (let k = 0; k < runs.length; k++) {
        let m = 0;
        for (let i = runs[k][0]; i <= runs[k][1]; i++) m += cnt[i];
        if (!best || m > best[0]) best = [m, runs[k][0], runs[k][1]];
      }
      if (best[0] < total * massMin) return [lo, hi];
      return [lo + best[1], lo + best[2]];
    };

    let yr = mainRun(ys);
    let nx = [], ny = [];
    for (let i = 0; i < ys.length; i++) {
      if (ys[i] >= yr[0] && ys[i] <= yr[1]) { nx.push(xs[i]); ny.push(ys[i]); }
    }
    if (nx.length < 100) return { xs: xs, ys: ys };
    const xr = mainRun(nx);
    const ox = [], oy = [];
    for (let i = 0; i < nx.length; i++) {
      if (nx[i] >= xr[0] && nx[i] <= xr[1]) { ox.push(nx[i]); oy.push(ny[i]); }
    }
    return { xs: ox, ys: oy };
  }

  /** 近正面拍摄时对边长度差不会太大；差异过大说明拟合被污染成梯形了 */
  function quadSane(quad, ratioHi) {
    ratioHi = ratioHi === undefined ? 1.18 : ratioHi;
    const L = function (a, b) {
      return Math.hypot(quad[b][0] - quad[a][0], quad[b][1] - quad[a][1]);
    };
    const pairs = [[L(0, 1), L(3, 2)], [L(0, 3), L(1, 2)]];
    for (let i = 0; i < 2; i++) {
      const a = pairs[i][0], b = pairs[i][1];
      if (Math.max(a, b) > Math.max(1e-6, Math.min(a, b)) * ratioHi) return false;
    }
    return true;
  }

  /** 四角围成的面积（鞋带公式） */
  function quadArea(quad) {
    let s = 0;
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }

  /**
   * 票面四角（原图坐标，顺序 tl, tr, br, bl）。找不到返回 null。
   * 做法与 crop_note.find_note_quad 一致：
   *   纹理块定位 ROI → 全部纹理点拟合四边 → 去掉连着壳子的噪点带再拟合一次
   *   → 排除梯形污染的候选 → 外扩到纸边。
   */
  function findNoteQuad(img) {
    const W = img.w, H = img.h;
    const boxes = [];
    const blob = noteBlobBox(img);
    if (blob) boxes.push(blob);
    // 塑料壳里的票面比壳亮，但纹理块只吃得到「有图案」的那一半
    // （白底色的左半幅没有纹理），这时用亮区框补一次，取面积大的那个。
    const bright = brightBBox(img);
    if (bright) {
      const ab = blob ? (blob[2] - blob[0]) * (blob[3] - blob[1]) : 0;
      const ay = (bright[2] - bright[0]) * (bright[3] - bright[1]);
      if (!blob || ay > ab * 1.2) boxes.push(bright);
    }
    // 纹理/亮块都失手时（大块平涂的纪念券最典型）靠颜色兜底
    const satb = satBlobBox(img);
    if (satb) boxes.push(satb);
    let best = null, bestArea = 0;
    for (let i = 0; i < boxes.length; i++) {
      const q = quadFromBox(img, boxes[i]);
      if (!q) continue;
      const a = quadArea(q);
      if (a > bestArea) { bestArea = a; best = q; }
    }
    if (!best) {
      // 纹理/亮区/饱和度全失手：直接信「像纸的颜色」那一块
      const pb = paperBlobBox(img);
      if (pb) {
        const q = [[pb[0], pb[1]], [pb[2], pb[1]], [pb[2], pb[3]], [pb[0], pb[3]]];
        q.paperBlob = true;
        return q;
      }
      return null;
    }
    // 最后一道：四角长宽比明显不像一张票（黑壳盒里淡色半边没纹理时，
    // 拟合结果只剩有图案的那半个），就换成「像纸的颜色」的外接框。
    // 只在长宽比可疑时才动用，且要求它确实更大、看起来更像整张票。
    if (aspectL(best) < 1.80) {
      const pb = paperBlobBox(img);
      if (pb) {
        const q = [[pb[0], pb[1]], [pb[2], pb[1]], [pb[2], pb[3]], [pb[0], pb[3]]];
        const ar = aspectL(q);
        if (ar >= 1.70 && ar <= 2.70 && quadArea(q) > bestArea * 1.08 && quadOk(q, W, H)) {
          q.paperBlob = true;          // 标记来源：精修时要对它多加一道闸
          return q;
        }
      }
    }
    return best;
  }

  /** 四角的长短边比（取长边/短边，>1） */
  function aspectL(q) {
    const L = function (a, b) { return Math.hypot(q[b][0] - q[a][0], q[b][1] - q[a][1]); };
    const a = Math.max(L(0, 1), L(3, 2), 1e-6);
    const b = Math.max(L(0, 3), L(1, 2), 1e-6);
    return Math.max(a, b) / Math.min(a, b);
  }

  /** 给定 ROI 框（原图坐标）→ 票面四角；失败返回 null */
  function quadFromBox(img, bbox) {
    const W = img.w, H = img.h;
    if (!bbox || (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) < W * H * 0.03) return null;
    const x1 = Math.max(0, Math.floor(bbox[0])), y1 = Math.max(0, Math.floor(bbox[1]));
    const x2 = Math.min(W, Math.floor(bbox[2])), y2 = Math.min(H, Math.floor(bbox[3]));
    if (x2 - x1 < 16 || y2 - y1 < 16) return null;
    if ((x2 - x1) * (y2 - y1) > W * H * 0.95) return null;   // 裸票：没多余内容

    const roi = cropImage(img, x1, y1, x2 - x1, y2 - y1);
    const tp = texturePoints(roi, 0.04);
    if (!tp) return null;
    const n = tp.xs.length;
    const px = new Float64Array(n), py = new Float64Array(n);
    for (let i = 0; i < n; i++) { px[i] = tp.xs[i] + x1; py[i] = tp.ys[i] + y1; }

    const cands = [];
    const core = corePoints(px, py);
    const sets = [{ xs: px, ys: py }, { xs: core.xs, ys: core.ys }];
    for (let s = 0; s < sets.length; s++) {
      const q = quadFromPoints(sets[s].xs, sets[s].ys);
      if (q && quadOk(q, W, H)) cands.push(q);
    }
    if (!cands.length) return null;
    let quad = cands[0];
    if (cands.length > 1) {
      const sane = cands.filter(function (q) { return quadSane(q); });
      const pool = sane.length ? sane : cands;
      quad = pool[0];
      for (let i = 1; i < pool.length; i++) {
        if (quadArea(pool[i]) > quadArea(quad)) quad = pool[i];
      }
    }
    const grown = expandQuadToPaper(img, quad);
    const q = quadOk(grown, W, H) ? grown : quad;
    // 白底色的票（左半幅没图案）纹理点只落在有图案那一边，
    // 拟合出来的四角会缩成半个票面。这种情况退回 ROI 框本身。
    const L = function (a, b) { return Math.hypot(q[b][0] - q[a][0], q[b][1] - q[a][1]); };
    const lng = Math.max(L(0, 1), L(1, 2)), sht = Math.min(L(0, 1), L(1, 2));
    const ar = sht > 0 ? lng / sht : 99;
    if (ar < 1.55 && quadArea(q) < (x2 - x1) * (y2 - y1) * 0.8) {
      // 拟合出来的四角「不像一张完整的票」（长宽比不对、又只占候选框的一角）：
      // 白底评级盒里纸面左半幅没图案时就会这样，直接退回候选框
      return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
    }
    return q;
  }

  /** 四角 → 目标矩形（保持长宽比，取对边较大值） */
  function quadTarget(quad) {
    const dist = function (a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); };
    const w = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
    const h = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
    return {
      dst: [[0, 0], [w, 0], [w, h], [0, h]],
      w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h))
    };
  }

  /* ------------------------------ 单应 / 透视 ------------------------------ */

  /** 高斯消元解 n 元线性方程组（A 为 n×n 二维数组，b 为 n 维） */
  function solveLinear(A, b) {
    const n = b.length;
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      }
      if (Math.abs(A[piv][col]) < 1e-12) return null;
      if (piv !== col) {
        const t = A[piv]; A[piv] = A[col]; A[col] = t;
        const tb = b[piv]; b[piv] = b[col]; b[col] = tb;
      }
      const d = A[col][col];
      for (let r = col + 1; r < n; r++) {
        const f = A[r][col] / d;
        if (!f) continue;
        for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
        b[r] -= f * b[col];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
      x[i] = s / A[i][i];
    }
    return x;
  }

  /**
   * 四对点求单应（等价 cv2.getPerspectiveTransform），h33 固定为 1。
   * 返回行优先 9 元数组，失败返回 null。
   */
  function getPerspectiveTransform(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const h = solveLinear(A, b);
    if (!h) return null;
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }

  /** 3×3 矩阵（行优先 9 元）求逆；奇异返回 null */
  function invert3(M) {
    const a = M[0], b = M[1], c = M[2], d = M[3], e = M[4], f = M[5],
      g = M[6], h = M[7], i = M[8];
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    if (!det || !isFinite(det)) return null;
    const k = 1 / det;
    return [
      A * k, -(b * i - c * h) * k, (b * f - c * e) * k,
      B * k, (a * i - c * g) * k, -(a * f - c * d) * k,
      C * k, -(a * h - b * g) * k, (a * e - b * d) * k
    ];
  }

  /** 点经单应映射（齐次归一化） */
  function applyH(Hm, x, y) {
    const w = Hm[6] * x + Hm[7] * y + Hm[8];
    const ws = Math.abs(w) < 1e-12 ? 1e-12 : w;
    return [(Hm[0] * x + Hm[1] * y + Hm[2]) / ws,
    (Hm[3] * x + Hm[4] * y + Hm[5]) / ws];
  }

  /** 透视变换（双线性 + 边界复制，近似 cv2.warpPerspective） */
  function warpPerspective(img, Hm, outW, outH) {
    const Hi = invert3(Hm);
    const ch = img.ch || 3, W = img.w, H = img.h, d = img.data;
    const out = new Uint8Array(outW * outH * ch);
    if (!Hi) return { data: out, w: outW, h: outH, ch: ch };
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const hw = Hi[6] * x + Hi[7] * y + Hi[8];
        const ws = Math.abs(hw) < 1e-12 ? 1e-12 : hw;
        const sx = (Hi[0] * x + Hi[1] * y + Hi[2]) / ws;
        const sy = (Hi[3] * x + Hi[4] * y + Hi[5]) / ws;
        let fx = sx, fy = sy;
        if (!(fx >= 0)) fx = 0; else if (fx > W - 1) fx = W - 1;
        if (!(fy >= 0)) fy = 0; else if (fy > H - 1) fy = H - 1;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
        const wx = fx - x0, wy = fy - y0;
        const p00 = (y0 * W + x0) * ch, p10 = (y0 * W + x1) * ch;
        const p01 = (y1 * W + x0) * ch, p11 = (y1 * W + x1) * ch;
        const dp = (y * outW + x) * ch;
        for (let c = 0; c < ch; c++) {
          const v = (d[p00 + c] * (1 - wx) + d[p10 + c] * wx) * (1 - wy) +
            (d[p01 + c] * (1 - wx) + d[p11 + c] * wx) * wy;
          out[dp + c] = v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0);
        }
      }
    }
    return { data: out, w: outW, h: outH, ch: ch };
  }

  /* ------------------------------ 仿射 / 裁切 ------------------------------ */

  function cropImage(img, x, y, w, h) {
    const ch = img.ch || 3;
    const out = new Uint8Array(w * h * ch);
    const d = img.data;
    for (let j = 0; j < h; j++) {
      const sy = y + j;
      if (sy < 0 || sy >= img.h) continue;
      for (let i = 0; i < w; i++) {
        const sx = x + i;
        if (sx < 0 || sx >= img.w) continue;
        const sp = (sy * img.w + sx) * ch, dp = (j * w + i) * ch;
        if (ch === 3) { out[dp] = d[sp]; out[dp + 1] = d[sp + 1]; out[dp + 2] = d[sp + 2]; }
        else { out[dp] = d[sp]; out[dp + 1] = d[sp + 1]; out[dp + 2] = d[sp + 2]; out[dp + 3] = d[sp + 3]; }
      }
    }
    return { data: out, w: w, h: h, ch: ch };
  }

  /** 由中心 + 角度（度，屏幕顺时针）构造 2x3 仿射矩阵，语义同 cv2.getRotationMatrix2D */
  function rotationMatrix(cx, cy, deg) {
    const r = deg * Math.PI / 180;
    const a = Math.cos(r), b = Math.sin(r);
    const M = [a, b, (1 - a) * cx - b * cy,
    -b, a, b * cx + (1 - a) * cy];
    return M;
  }

  function invertAffine(M) {
    const det = M[0] * M[4] - M[1] * M[3];
    const i = 1 / det;
    return [M[4] * i, -M[1] * i, (M[1] * M[5] - M[4] * M[2]) * i,
    -M[3] * i, M[0] * i, (M[3] * M[2] - M[0] * M[5]) * i];
  }

  /** 双线性 + 边界复制（与 cv2.warpAffine(INTER_CUBIC/BORDER_REPLICATE) 近似） */
  function warpAffine(img, M, outW, outH) {
    const ch = img.ch || 3, W = img.w, H = img.h, d = img.data;
    const Mi = invertAffine(M);
    const out = new Uint8Array(outW * outH * ch);
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const sx = Mi[0] * x + Mi[1] * y + Mi[2];
        const sy = Mi[3] * x + Mi[4] * y + Mi[5];
        let fx = Math.max(0, Math.min(W - 1, sx));
        let fy = Math.max(0, Math.min(H - 1, sy));
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
        const wx = fx - x0, wy = fy - y0;
        const p00 = (y0 * W + x0) * ch, p10 = (y0 * W + x1) * ch;
        const p01 = (y1 * W + x0) * ch, p11 = (y1 * W + x1) * ch;
        const dp = (y * outW + x) * ch;
        for (let c = 0; c < ch; c++) {
          const v = (d[p00 + c] * (1 - wx) + d[p10 + c] * wx) * (1 - wy) +
            (d[p01 + c] * (1 - wx) + d[p11 + c] * wx) * wy;
          out[dp + c] = v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0);
        }
      }
    }
    return { data: out, w: outW, h: outH, ch: ch };
  }

  /**
   * 第二遍几何：按「纸边」重新拟合四条直线，再两两求交。
   *
   * 第一遍纹理拟合只给出印刷花纹的外接四角，它和纸边既不平行也不等距 ——
   * 白内衬盒上最典型：纸面（150）和内衬（125）只差二十来个灰阶，带图案的右半幅
   * 拟合得到，左侧整片留白拟合不到；而且上边差 200px、下边差 60px，
   * 整张票被拧进 3°。只沿法线整体平移修不了倾斜，只能修位置。
   *
   * 于是沿每条边取 5 个位置，各自探出「纸边到这条边的距离」（逐通道中位数剖面，
   * 中位数不怕号码/花纹/反光；第一次出现「站得住的台阶」即纸边），
   * 再把这些距离拟合成直线 o(t)=A+B·t —— B 就是「边与纸边不平行」那部分。
   * 四条线两两求交，得到真正贴着纸边的四角。
   * 探不到台阶的位置直接跳过；有效位置不足 3 个时退化成整体平移（B=0）。
   */
  function fitPaperQuad(img, quad, keepShape) {
    const W = img.w, H = img.h, ch = img.ch || 4, d = img.data;
    const cx = (quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) / 4;
    const cy = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4;

    const edges = [];
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L = Math.sqrt(dx * dx + dy * dy);
      if (L < 24) return quad;
      let nx = dy / L, ny = -dx / L;
      if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      edges.push({ a: a, ux: dx / L, uy: dy / L, L: L, nx: nx, ny: ny });
    }

    // 沿边取一条带的中位色：t0 是沿边比例，ht 是半宽比例，off 是法线偏移（像素），n 是采样点数
    const bandAt = function (e, t0, ht, off, n) {
      const rs = [], gs = [], bs = [];
      for (let k = 0; k < n; k++) {
        const t = t0 + (k / (n - 1) * 2 - 1) * ht;
        const x = Math.round(e.a[0] + e.ux * t * e.L + e.nx * off);
        const y = Math.round(e.a[1] + e.uy * t * e.L + e.ny * off);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const p = (y * W + x) * ch;
        rs.push(d[p]); gs.push(d[p + 1]); bs.push(d[p + 2]);
      }
      if (rs.length < n * 0.6) return null;
      const mid = function (v) { v.sort(function (p, q) { return p - q; }); return v[v.length >> 1]; };
      const m = [mid(rs), mid(gs), mid(bs)];
      return { m: m, l: 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] };
    };

    // 在 t0 处探「纸边到这条边的距离」（像素）；没探到返回 -1，贴着边返回 0。
    // 基准色 ref 用整条边（41 点）算，逐位置只换窄带（21 点）：
    // 窄带自己定基准会被花纹、反光带偏，正是上一版把边拉出 8~11° 的原因。
    const scan = function (e, t0, ht, cnt, ref) {
      const stepOf = function (s) {
        const dr = s.m[0] - ref.m[0], dg = s.m[1] - ref.m[1], db = s.m[2] - ref.m[2];
        return { dl: s.l - ref.l, dc: Math.sqrt(dr * dr + dg * dg + db * db) };
      };
      for (let f = 0.02; f <= 0.65; f += 0.02) {
        const s1 = bandAt(e, t0, ht, e.L * f, cnt);
        if (!s1) return -1;
        const e1 = stepOf(s1);
        // 台阶判据：亮度差 ≥14 或 RGB 距离 ≥26
        if (Math.abs(e1.dl) < 14 && e1.dc < 26) continue;
        const dir = e1.dl < -6 ? -1 : 1;
        let ok = 0;
        for (let k = 1; k <= 2; k++) {
          const s2 = bandAt(e, t0, ht, e.L * (f + 0.02 * k), cnt);
          if (!s2) { ok++; continue; }                 // 出图了：台阶就当成站得住
          const e2 = stepOf(s2);
          const strong = Math.abs(e2.dl) >= 7 || e2.dc >= 18;
          if (strong && (Math.abs(e2.dl) < 6 || e2.dl * dir > 0)) ok++;
        }
        // 纸边落在「还是纸」的上一档 f-0.02 和「已经是背景」的 f 之间；
        // 按线性过渡取中点，比直接取整数档少一半（边长的 1%）量化误差 ——
        // 倾斜是 5 个位置拟合出来的，单档误差会被放大成 1~3°。
        if (ok >= 2) return (f - 0.01) * e.L;
      }
      return -1;
    };

    const TS = [0.16, 0.32, 0.5, 0.68, 0.84];
    const HT = 0.11;
    // 长宽比（长边/短边，竖票也算在内）
    const aspectOf = function (q) {
      const dist = function (i, j) {
        return Math.hypot(q[j][0] - q[i][0], q[j][1] - q[i][1]);
      };
      const lg = (dist(0, 1) + dist(2, 3)) / 2, sh = (dist(1, 2) + dist(3, 0)) / 2;
      const long = Math.max(lg, sh), short = Math.max(1, Math.min(lg, sh));
      return long / short;
    };
    // 一进门的四角已经像张票时保守一点：单边最多扩 30%。
    // 但「像张票」要用长边/短边的最大最小值判断 —— 用平均值会把歪掉的梯形也算成正常。
    const ar0 = aspectOf(quad);
    const capFrac = 0.65;
    for (let i = 0; i < 4; i++) {
      const e = edges[i];
      // 基准色：整条边在边附近几档里最亮的一档（拟合出的边常已落在纸外，
      // 直接拿 off=0 当基准会把纸面自己判成“台阶”）
      let ref = null;
      for (let f = -0.04; f <= 0.061; f += 0.02) {
        const s = bandAt(e, 0.5, 0.44, e.L * f, 41);
        if (s && (!ref || s.l > ref.l)) ref = s;
      }
      // 位移量（extent）沿用整条边的探测：这条路径已经在 20 张图上验过，
      // 逐位置的窄带只负责给出「倾斜」那一项（B）。
      let base = ref ? scan(e, 0.5, 0.44, 41, ref) : -1;
      if (base < 0.015 * e.L) base = 0;                // 不到 1.5% 是纸边锯齿，不动
      const got = [];
      if (ref) {
        for (let k = 0; k < TS.length; k++) {
          const o = scan(e, TS[k], HT, 21, ref);
          if (o >= 0) got.push({ t: TS[k], o: o });
        }
      }
      // Theil-Sen：两两斜率取中位数，单点离群（内衬接缝、标签条）拉不动整条线
      const theil = function (pts) {
        const sl = [];
        for (let a = 0; a < pts.length; a++) {
          for (let b = a + 1; b < pts.length; b++) {
            const dt = pts[b].t - pts[a].t;
            if (Math.abs(dt) < 1e-6) continue;
            sl.push((pts[b].o - pts[a].o) / dt);
          }
        }
        if (!sl.length) return null;
        sl.sort(function (p, q) { return p - q; });
        const B = sl[sl.length >> 1];
        const rs = pts.map(function (p) { return p.o - B * p.t; });
        rs.sort(function (p, q) { return p - q; });
        return { A: rs[rs.length >> 1], B: B };
      };
      let o0 = base, o1 = base;                        // 这条边两端的位移（像素）
      if (got.length >= 3) {
        let f1 = theil(got);
        if (f1) {
          const keep = got.filter(function (p) {
            return Math.abs(p.o - (f1.A + f1.B * p.t)) < 0.06 * e.L;
          });
          if (keep.length >= 3 && keep.length < got.length) f1 = theil(keep) || f1;
          const mean = f1.A + f1.B * 0.5;
          // 只有三个条件都满足才采用这条直线：
          //   ① 倾斜不超过 18% 边长（约 10°，不然是探到了别的边）
          //   ② 这条边的平均位移和整条边探测一致（不然逐位置已经跑偏）
          //   ③ 两端都还在 0..上限 之内
          if (Math.abs(f1.B) <= 0.18 * e.L && Math.abs(mean - base) <= 0.15 * e.L) {
            o0 = base - f1.B / 2;
            o1 = base + f1.B / 2;
          }
        }
      }
      // 只往外推不内缩
      const cap = capFrac * e.L;
      o0 = o0 < 0 ? 0 : (o0 > cap ? cap : o0);
      o1 = o1 < 0 ? 0 : (o1 > cap ? cap : o1);
      e.p0 = [e.a[0] + e.nx * o0, e.a[1] + e.ny * o0];
      e.p1 = [e.a[0] + e.ux * e.L + e.nx * o1, e.a[1] + e.uy * e.L + e.ny * o1];
    }

    // 相邻两条边的直线求交 → 四角
    const inter = function (p, q, r, s) {
      const ax = q[0] - p[0], ay = q[1] - p[1];
      const bx = s[0] - r[0], by = s[1] - r[1];
      const den = ax * by - ay * bx;
      if (Math.abs(den) < 1e-9) return null;
      const t = ((r[0] - p[0]) * by - (r[1] - p[1]) * bx) / den;
      return [p[0] + ax * t, p[1] + ay * t];
    };
    const out = [];
    for (let k = 0; k < 4; k++) {
      const c = inter(edges[(k + 3) % 4].p0, edges[(k + 3) % 4].p1,
        edges[k].p0, edges[k].p1);
      if (!c || !isFinite(c[0]) || !isFinite(c[1])) return quad;
      out.push(c);
    }

    // 四角都得落在图内，且不能离原四角超过一条对角线（求交病态时会飞出去）
    let diag = 0;
    for (let k = 0; k < 4; k++) {
      if (out[k][0] < 0 || out[k][1] < 0 || out[k][0] > W || out[k][1] > H) return quad;
      diag = Math.max(diag, Math.hypot(out[k][0] - quad[k][0], out[k][1] - quad[k][1]));
    }
    const span = Math.hypot(quad[2][0] - quad[0][0], quad[2][1] - quad[0][1]);
    if (diag > span) return quad;
    // 面积别变太离谱
    const a0 = quadArea(quad), a1 = quadArea(out);
    if (a1 < a0 * 0.85 || a1 > a0 * 2.6) return quad;
    // 总闸：纸币长宽比基本落在 1.45~2.6（长边/短边，竖票、票样也算在内）。
    // 越过这个范围、而原四角本来在范围内，说明拟合到的是内衬/标签条而不是纸边。
    const sane = function (ar) { return ar >= 1.45 && ar <= 2.6; };
    if (sane(aspectOf(quad)) && !sane(aspectOf(out))) return quad;
    // 精修把票压方/拉长超过 0.3 也要拦：黑壳盒里淡色半边探不到台阶时，只有上边
    // 咬得住标签条，会把整张票再多吃掉两成（n4 那种）。
    // 只对「像纸的颜色」这一路候选启用 —— 老路径的行为保持原样，免得连带改动。
    if (keepShape) {
      const arA = aspectOf(quad), arB = aspectOf(out);
      if (sane(arA) && Math.abs(arB - arA) > 0.30) return quad;
    }
    // 精修不该把票“拧”歪：长边方向相对原四角变了 4° 以上就整体不采用
    // （票面上方顶着一条标签时，只有靠边的那半段能探到台阶，会拧出 10° 来）
    const angOf = function (q) {
      return Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) * 180 / Math.PI;
    };
    const da = Math.abs(angOf(out) - angOf(quad));
    if (da > 4 && da < 176) return quad;
    return out;
  }

  /**
   * 摆正图里「票面上沿」在哪 —— 评级盒照片专用。
   *
   * 壳内的标签条和票面常常被纸面框框成一整块：塑料钞底色和标签条一样亮，
   * 中间只隔一条窄窄的深色内衬，纸面框顺着壳内那圈细亮边把两者连了起来。
   * 结果摆正图顶上顶着整条 ACG 标签，标签上的「冠号：YR735333」「2014年拾圓」
   * 又被识别成冠号混进候选（港币塑料钞就是这么「看着不好」的）。
   *
   * 做法：在摆正图上按「有色且够亮」再取一次最大色块，先开运算把壳那圈细亮边
   * 腐蚀掉，标签条自己长宽比就很扁（≈6）会被下面那道闸弹掉，剩下的大块就是票面。
   * 只返回它上沿要切掉的行数，左右和下面都不动 —— 标签永远在票面上方，
   * 横着切不会切到贴边印的真号。
   *
   * 三道闸，缺一不可：
   *   1. 色块得是「一张票」的形状：长宽比 1.4~3.0、占摆正图 20%~85%
   *      （几乎占满说明本来就是票面，不用切）
   *   2. 它上方紧邻的位置必须有条暗内衬（很暗、横贯整幅）—— 白纸边、浅色
   *      纸头不会有这条暗带，这样不会把票面上沿误当成标签切掉
   *   3. 切掉的不能太薄（≥15% 高）—— 标签条本身很厚，薄的一定是票面花边
   *
   * 返回要切掉的行数（摆正图坐标），不切返回 0。
   */
  function labelTopCut(img) {
    const small = downscale(img, 480);
    const w = small.w, h = small.h, n = w * h;
    const vs = hsvVS(small);
    const V = vs.V, S = vs.S;
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = (S[i] > 18 && V[i] > 110) ? 255 : 0;
    const k = Math.max(3, Math.round(w * 0.012)) | 1;
    const mm = closeRect(dilateRect(erodeRect(m, w, h, k), w, h, k), w, h,
      Math.max(3, Math.round(w * 0.006)) | 1);
    const cc = connectedComponents(mm, w, h, true);
    let best = null, bestSc = 0;
    for (let i = 1; i <= cc.count; i++) {
      const s = cc.stats[i];
      if (s.w < 24 || s.h < 24) continue;
      const fill = s.area / (s.w * s.h);
      if (fill < 0.5) continue;
      const ar = Math.max(s.w, s.h) / Math.max(1, Math.min(s.w, s.h));
      if (ar < 1.4 || ar > 3.0) continue;
      const cover = (s.w * s.h) / n;
      if (cover < 0.2 || cover > 0.85) continue;
      const sc = s.area * fill;
      if (sc > bestSc) { bestSc = sc; best = s; }
    }
    if (!best) return 0;
    // 闸 2：上沿外侧要有一条暗内衬，比票面本身明显暗。
    // 基准取「票面里 V 的中位数」，不取最上面几行的均值 —— 塑料钞上半幅本来就
    // 偏暗偏灰，拿局部均值当基准，暗带就不够暗了（hk6 那张就是这么漏判的）。
    const rowV = function (y) {
      let sum = 0;
      for (let x = 0; x < w; x++) sum += V[y * w + x];
      return sum / w;
    };
    let darkMin = 255;
    const yTop = best.y;
    for (let y = Math.max(0, yTop - Math.round(h * 0.08)); y < yTop; y++) {
      const v = rowV(y);
      if (v < darkMin) darkMin = v;
    }
    const inVals = [];
    const yEnd = Math.min(h, yTop + best.h), xEnd = Math.min(w, best.x + best.w);
    for (let y = yTop; y < yEnd; y++) {
      for (let x = best.x; x < xEnd; x++) inVals.push(V[y * w + x]);
    }
    if (!inVals.length) return 0;
    inVals.sort(function (a, b) { return a - b; });
    const medV = inVals[inVals.length >> 1];
    if (!medV || darkMin > medV * 0.6) return 0;
    // 闸 3：切掉的高度。
    // ★ 下限从 6% 提到 15%：评级盒里的标签条本来就厚（实测 hk_gov 29.9%、hk_sc 25.3%、
    //   taiwan 24.1%），而误切的那一类都很薄 —— 阿尔巴尼亚 3 lek 那张把票面自己的
    //   深色上花边 + 白边当成了"标签"，只切掉约 10%，图上看着就是"顶边被削掉一条"。
    //   宁可放过一条真标签（顶多让标签文字混进候选，用户能看出来），
    //   也不能把票面本身切掉一块 —— 后者会连冠号一起切走，且用户无从察觉。
    //   往上多留 1% 免得切到纸边。
    const y = Math.round((yTop - h * 0.01) * (img.h / h));
    if (y < img.h * 0.15) return 0;
    return y;
  }

  /**
   * 透视校正 + 裁切，等价 crop_note.note_view。
   * 返回 {img, quad, H, Hinv, yTop, rect, angle, M, Minv, x0, y0}
   *   quad  —— 原图里的四角（找不到票面时为 null）
   *   H     —— 原图 → 摆正图的单应（仿射兜底时为 null）
   *   yTop  —— 摆正图顶部切掉的评级标签高度（没切为 0）
   *   rect  —— 四角的最小外接旋转矩形（显示/角度用，兼容旧接口）
   */
  function noteView(img, rectIn) {
    if (rectIn !== undefined && rectIn !== null) {
      // 旧接口：显式给旋转矩形，走仿射
      const W = img.w, H = img.h;
      const M = rotationMatrix(rectIn.cx, rectIn.cy, rectIn.a);
      const rot = warpAffine(img, M, W, H);
      let x0 = Math.round(rectIn.cx - rectIn.w / 2);
      let y0 = Math.round(rectIn.cy - rectIn.h / 2);
      const x1 = x0 + Math.round(rectIn.w);
      const y1 = y0 + Math.round(rectIn.h);
      x0 = Math.max(0, x0); y0 = Math.max(0, y0);
      const crop = cropImage(rot, x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      return {
        img: crop, quad: null, rect: rectIn, H: null, Hinv: null,
        angle: rectIn.a, M: M, Minv: invertAffine(M), x0: x0, y0: y0
      };
    }

    const quad = findNoteQuad(img);
    if (!quad) {
      return {
        img: img, quad: null, rect: null, H: null, Hinv: null, angle: 0,
        M: null, Minv: null, x0: 0, y0: 0
      };
    }
    // 第二遍几何：按纸边重拟合四条直线（同时修「裁多了/裁少了」和「拧了几度」），
    // 再对近乎不倾斜的扫描件/正面照用「亮区外接框」兜一层。
    let quad2 = fitPaperQuad(img, quad, quad.paperBlob === true);
    const ang0 = Math.atan2(quad[1][1] - quad[0][1], quad[1][0] - quad[0][0]) * 180 / Math.PI;
    if (Math.abs(ang0) < 1) {
      const bb = brightBBox(img);
      if (bb) {
        const xs = quad2.map(function (p) { return p[0]; });
        const ys = quad2.map(function (p) { return p[1]; });
        const qx1 = Math.min.apply(null, xs), qx2 = Math.max.apply(null, xs);
        const qy1 = Math.min.apply(null, ys), qy2 = Math.max.apply(null, ys);
        const wq = qx2 - qx1, hq = qy2 - qy1;
        const dxl = qx1 - bb[0], dxr = bb[2] - qx2, dyt = qy1 - bb[1], dyb = bb[3] - qy2;
        const lim = 0.12;
        const inSide = function (d, dim) { return d >= -1 && d <= dim * lim; };
        if (inSide(dxl, wq) && inSide(dxr, wq) && inSide(dyt, hq) && inSide(dyb, hq)) {
          const x1 = Math.min(bb[0], qx1), y1 = Math.min(bb[1], qy1);
          const x2 = Math.max(bb[2], qx2), y2 = Math.max(bb[3], qy2);
          if ((x2 - x1) > wq * 1.03 || (y2 - y1) > hq * 1.03) {
            quad2 = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
          }
        }
      }
    }
    const tg = quadTarget(quad2);
    // 冠号常贴着纸边印，裁切不留边会把字切掉半截：四周各留 3% 的余量
    const pad = Math.max(12, Math.round(Math.min(tg.w, tg.h) * 0.03));
    const dst = [[pad, pad], [tg.w + pad, pad], [tg.w + pad, tg.h + pad], [pad, tg.h + pad]];
    const Hm = getPerspectiveTransform(quad2, dst);
    if (!Hm) {
      return {
        img: img, quad: null, rect: null, H: null, Hinv: null, angle: 0,
        M: null, Minv: null, x0: 0, y0: 0
      };
    }
    const out = warpPerspective(img, Hm, tg.w + pad * 2, tg.h + pad * 2);
    // 评级盒照片：摆正后顶上顶着整条标签（见 labelTopCut），把它切掉
    const yTop = labelTopCut(out);
    const noteImg = yTop > 0 ? cropImage(out, 0, yTop, out.w, out.h - yTop) : out;
    const mr = minAreaRect(quad2.map(function (p) { return { x: p[0], y: p[1] }; }));
    let angle = Math.atan2(quad[1][1] - quad[0][1], quad[1][0] - quad[0][0]) * 180 / Math.PI;
    while (angle <= -90) angle += 180;
    while (angle > 90) angle -= 180;
    return {
      img: noteImg, quad: quad2,
      H: Hm, Hinv: invert3(Hm), yTop: yTop,
      rect: mr ? { cx: mr.cx, cy: mr.cy, w: mr.rw, h: mr.rh, a: mr.ang } : null,
      angle: angle, M: null, Minv: null, x0: 0, y0: 0
    };
  }

  /**
   * 轻度自动色阶：不少照片（尤其是浅色纸面 + 白色内衬）整体发灰，
   * 把 [1%, 99%] 的灰度拉到 0..235，观感和后面的检测都更清楚。
   * 本来就已经铺满动态范围的照片不动（gain 上限 3 倍，避免把噪点放大）。
   */
  function autoLevel(img) {
    const n = img.w * img.h, ch = img.ch || 4, d = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < n; i++, p += ch) {
      hist[(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) | 0]++;
    }
    const cut = n * 0.01;
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > cut) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > cut) { hi = v; break; } }
    if (hi - lo < 90) return img;                       // 动态范围已经够开
    const gain = Math.min(3, 235 / (hi - lo));
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      lut[v] = Math.max(0, Math.min(255, Math.round((v - lo) * gain)));
    }
    const out = new Uint8Array(n * ch);
    for (let i = 0, p = 0; i < n; i++, p += ch) {
      out[p] = lut[d[p]]; out[p + 1] = lut[d[p + 1]]; out[p + 2] = lut[d[p + 2]];
      if (ch === 4) out[p + 3] = d[p + 3];
    }
    return { data: out, w: img.w, h: img.h, ch: ch };
  }

  /** 把「摆正图」里的轴对齐框映射回原图，返回旋转矩形 {cx,cy,w,h,a} */
  function mapBoxBack(view, box) {
    let pts;
    if (view.Hinv) {
      // 摆正图上可能切掉了顶部的评级标签（view.yTop），框坐标要加回来
      const yt = view.yTop || 0;
      pts = [[box[0], box[1] + yt], [box[2], box[1] + yt],
        [box[2], box[3] + yt], [box[0], box[3] + yt]]
        .map(function (p) { return applyH(view.Hinv, p[0], p[1]); });
    } else if (view.rect && view.Minv) {
      const Mi = view.Minv;
      pts = [
        [box[0] + view.x0, box[1] + view.y0],
        [box[2] + view.x0, box[1] + view.y0],
        [box[2] + view.x0, box[3] + view.y0],
        [box[0] + view.x0, box[3] + view.y0]
      ].map(function (p) {
        return [Mi[0] * p[0] + Mi[1] * p[1] + Mi[2], Mi[3] * p[0] + Mi[4] * p[1] + Mi[5]];
      });
    } else {
      return {
        cx: (box[0] + box[2]) / 2, cy: (box[1] + box[3]) / 2,
        w: box[2] - box[0], h: box[3] - box[1], a: 0
      };
    }
    const top = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]];
    let ang = Math.atan2(top[1], top[0]) * 180 / Math.PI;
    while (ang <= -90) ang += 180;
    while (ang > 90) ang -= 180;
    const w = Math.hypot(top[0], top[1]);
    const side = [pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]];
    const h = Math.hypot(side[0], side[1]);
    let cx = 0, cy = 0;
    for (let i = 0; i < 4; i++) { cx += pts[i][0]; cy += pts[i][1]; }
    return { cx: cx / 4, cy: cy / 4, w: w, h: h, a: ang };
  }

  /** 旋转矩形 → 轴对齐外接框 */
  function rectBBox(r) {
    if (!r) return null;
    return [r.cx - r.w / 2, r.cy - r.h / 2, r.cx + r.w / 2, r.cy + r.h / 2];
  }

  /**
   * 整图旋转 90° 的整数倍（times=1 顺时针 90°，2 = 180°，3 = 270°）。
   * 竖排号码、倒置扫描的票用得到：摆正后仍找不到冠号时转一圈再检。
   */
  function rotate90(img, times) {
    times = ((times % 4) + 4) % 4;
    if (!times) return img;
    const w = img.w, h = img.h, ch = img.ch || 4, src = img.data;
    const odd = times % 2;
    const nw = odd ? h : w, nh = odd ? w : h;
    const out = new Uint8Array(nw * nh * ch);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let nx, ny;
        if (times === 1) { nx = h - 1 - y; ny = x; }
        else if (times === 2) { nx = w - 1 - x; ny = h - 1 - y; }
        else { nx = y; ny = w - 1 - x; }
        const si = (y * w + x) * ch, di = (ny * nw + nx) * ch;
        for (let c = 0; c < ch; c++) out[di + c] = src[si + c];
      }
    }
    return { data: out, w: nw, h: nh, ch: ch };
  }

  return {
    rotate90: rotate90,
    toRGB: toRGB, hsvVS: hsvVS, maskFrom: maskFrom,
    dilateRect: dilateRect, erodeRect: erodeRect, closeRect: closeRect,
    connectedComponents: connectedComponents,
    convexHull: convexHull, minAreaRect: minAreaRect, normRectFromCorners: normRectFromCorners,
    brightComponents: brightComponents, findNoteRect: findNoteRect,
    textureMaskOf: textureMaskOf, noteBlobBox: noteBlobBox, brightBBox: brightBBox,
    grayOf: grayOf, boxBlur: boxBlur, sobelMag: sobelMag, downscale: downscale,
    edgePoints: edgePoints, texturePoints: texturePoints, sweepTilt: sweepTilt,
    projScore: projScore, percentileOf: percentileOf,
    cropImage: cropImage, rotationMatrix: rotationMatrix, invertAffine: invertAffine,
    warpAffine: warpAffine, noteView: noteView, mapBoxBack: mapBoxBack, rectBBox: rectBBox,
    fitLineTLS: fitLineTLS, quadFromPoints: quadFromPoints, quadOk: quadOk,
    findNoteQuad: findNoteQuad, quadTarget: quadTarget, expandQuadToPaper: expandQuadToPaper,
    corePoints: corePoints, quadSane: quadSane, quadArea: quadArea,
    getPerspectiveTransform: getPerspectiveTransform, invert3: invert3,
    applyH: applyH, warpPerspective: warpPerspective, autoLevel: autoLevel,
    fitPaperQuad: fitPaperQuad
  };
});
