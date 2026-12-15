// 建"以图找藏品"的向量索引（DINOv2-small / int8 量化）
//
// 用法：
//   · GitHub Actions（.github/workflows/build-dino-index.yml）—— 改动了藏品数据就
//     自动重建并提交 dino-index.json，新增藏品不用手动处理；
//   · 本地手动跑（改索引范围/调试）：
//       1) 仓库根目录起服务：python -m http.server 8123
//       2) node collection/tools/build-dino-index.mjs
//
// 索引范围：硬币 + 纸币，**每件藏品的正反两面各算一条**（img1 正面、img2 背面）。
//   · 早期只索引硬币：纸币有冠号，"识别冠号 → 对账"能解决"我有没有"；
//     但用户实际会拍纸币来找，而且拍的多半是**背面**，所以现在两边都收。
//   · 同一张图在数据里被多个条目引用时只收一次（seen 去重）。
//   · 数据里引用了不存在的图片就跳过（记进日志），不让整批中断。
// ONLY_COINS=true 可以退回"只索引硬币"，平时不用。
const ONLY_COINS = false;
// DRY=1：只收集条目并打印统计，不跑推理（改索引范围时先这么确认一遍数量）。
// CHROME_HEADLESS=1：CI 没有显示器，走 headless=new。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:8123/collection/';
const OUT = path.join(process.cwd(), 'collection', 'ocr', 'dino-index.json');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9371;
// 本地跑用 TEMP（Windows），CI 里（Linux）没有 TEMP，退回系统临时目录
const TMP = process.env.TEMP || process.env.TMPDIR || os.tmpdir();
const PROFILE = path.join(TMP, 'ocrtest', 'profile-dino-build');
// CI 的机器没有显示器：置 CHROME_HEADLESS=1 走无头模式（本地不用，无头时 WebGL/canvas 行为略有差异）
const HEADLESS = process.env.CHROME_HEADLESS === '1';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function ensureChrome() {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return; } catch (e) { }
  const args = [
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--window-size=1280,900'
  ];
  if (HEADLESS) args.push('--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu');
  args.push('about:blank');
  spawn(CHROME, args, { detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return; } catch (e) { }
  }
  throw new Error('Chrome 没起来（CHROME_PATH=' + CHROME + '）');
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0; this.pending = new Map();
    this.ready = new Promise((res, rej) => { this.ws.onopen = () => res(); this.ws.onerror = () => rej(new Error('ws')); });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

const main = async () => {
  await ensureChrome();
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(BASE)}`, { method: 'PUT' })).json();
  const cdp = new CDP(t.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const ev = async (expr, awaitP = true) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: awaitP, returnByValue: true });
    if (r.exceptionDetails) throw new Error('页面异常: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  };

  // 等站点数据就绪
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    if (await ev(`!!(document.body && document.body.innerText.length > 200)`)) break;
  }

  // 注入 ort（和 OCR 引擎同一个文件）并建会话
  console.log('加载模型…');
  const setup = await ev(`(async () => {
    function loadScript(src) {
      return new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src; s.onload = res; s.onerror = () => rej(new Error('加载失败 ' + src));
        document.head.appendChild(s);
      });
    }
    if (!window.ort) await loadScript('/collection/ocr/lib/ort.min.js');
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;
    ort.env.wasm.wasmPaths = {
      mjs: location.origin + '/collection/ocr/lib/ort-wasm-simd-threaded.mjs',
      wasm: location.origin + '/collection/ocr/lib/ort-wasm-simd-threaded.wasm'
    };
    window.__sess = await ort.InferenceSession.create('/collection/ocr/dino_vits14_q8.onnx', {
      executionProviders: ['wasm'], graphOptimizationLevel: 'all'
    });
    return { input: __sess.inputNames, output: __sess.outputNames };
  })()`);
  console.log('会话就绪：', JSON.stringify(setup));

  // 收集条目（数据在站点全局里，形状与站内渲染一致）
  const items = await ev(`(() => {
    const out = [];
    const seen = new Set();
    // ★ 数据文件里是顶层 const 声明：顶层 const 只进"全局词法环境"，
    //   不会挂到 window 上（所以 getAllDataKeys() 里根本没有硬币那几份）。
    //   这里按分类树里的变量名逐个取：先试 eval（能读到全局 const），再退回 window。
    const srcs = [];
    try { if (typeof walkTree === 'function' && typeof coinCategoryTree !== 'undefined') walkTree(coinCategoryTree, srcs); } catch (e) { }
    try { if (typeof walkTree === 'function' && typeof categoryTree !== 'undefined') walkTree(categoryTree, srcs); } catch (e) { }
    const datas = [];
    const seenVar = new Set();
    for (const s of srcs) {
      if (!s || !s.var || seenVar.has(s.var)) continue;
      seenVar.add(s.var);
      let d = null;
      try { d = eval(s.var); } catch (e) {
        try { d = window[s.var]; } catch (e2) { }
      }
      if (d && Array.isArray(d.series)) datas.push(d);
    }
    for (const d of datas) {
      for (const s of d.series) {
        const groups = s.varieties ? s.varieties.map(v => ({ v, copies: v.copies || [] })) : [{ v: null, copies: s.copies || [] }];
        for (const g of groups) {
          for (const c of g.copies) {
            // 正反两面各一条：搜索时用户拍背面比拍正面更常见（标签/封装挡住正面细节）。
            const imgs = [];
            if (c.img1) imgs.push({ src: c.img1, back: 0 });
            if (c.img2 && c.img2 !== c.img1) imgs.push({ src: c.img2, back: 1 });
            for (const im of imgs) {
              const img = im.src;
              ${ONLY_COINS ? "if (img.indexOf('/coincollection/image/') < 0) continue;" : ''}
              if (seen.has(img)) continue;
              seen.add(img);
              const bits = [];
              if (c.gradingCompany) bits.push(c.gradingCompany);
              if (c.grade) bits.push(c.grade);
              // 藏品类别：用来在界面上写清"索引里各有多少件"，也方便将来按类别过滤
              let k = 'other';
              if (img.indexOf('/coincollection/') >= 0) k = 'coin';
              else if (img.indexOf('/notecollection/') >= 0) k = 'note';
              out.push({
                n: g.v ? (g.v.varietyName || s.seriesName || '') : (s.seriesName || ''),
                s: s.seriesName || '',
                g: bits.join(' '),
                y: c.year ? String(c.year) : '',
                i: img,
                k: k,
                b: im.back
              });
            }
          }
        }
      }
    }
    return out;
  })()`);
  console.log('待索引条目：', items.length);
  if (process.env.DRY === '1') {
    const stat = {};
    for (const it of items) {
      const key = it.k + (it.b ? '-back' : '-front');
      stat[key] = (stat[key] || 0) + 1;
    }
    console.log('分类统计：', JSON.stringify(stat, null, 2));
    await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`).catch(() => { });
    cdp.ws.close();
    return;
  }

  // 逐条算向量（串行，wasm 单线程跑并发没意义）
  // ★ 支持断点续跑：中途被打断（关终端、CI 超时）时，已算好的那部分留在
  //   PARTIAL 里，重跑会跳过它们接着算。放临时目录而不是仓库里 —— 它只是缓存，
  //   提交上去会让仓库多一份没人看的大文件。
  const PARTIAL = path.join(TMP, 'ocrtest', 'dino-partial.json');
  const done = new Map();     // 图片地址 → 已算好的条目
  try {
    if (fs.existsSync(PARTIAL)) {
      const prev = JSON.parse(fs.readFileSync(PARTIAL, 'utf8'));
      for (const it of (prev.items || [])) done.set(it.i, it);
      console.log(`断点续跑：已算好 ${done.size} 条`);
    }
  } catch (e) {
    console.log('断点文件读不了，从头开始：', e.message);
  }
  const out = [];
  const skipped = [];   // 数据里引用了不存在的图片：记下来跳过，别让整批中断
  const t0 = Date.now();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const have = done.get(it.i);
    if (have) { out.push(have); continue; }
    let vec = null;
    try {
      vec = await ev(`(async () => {
      const url = ${JSON.stringify(it.i)}.replace('https://tong-xiangjie.github.io', '');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('图片失败 ' + url)); img.src = url; });
      // 短边 256 → 中心裁 224（DINOv2 官方预处理）
      const s = 256 / Math.min(img.naturalWidth, img.naturalHeight);
      const rw = Math.max(224, Math.round(img.naturalWidth * s));
      const rh = Math.max(224, Math.round(img.naturalHeight * s));
      const mid = document.createElement('canvas');
      mid.width = rw; mid.height = rh;
      const mctx = mid.getContext('2d');
      mctx.imageSmoothingQuality = 'high';
      mctx.drawImage(img, 0, 0, rw, rh);
      const cx = Math.max(0, Math.round((rw - 224) / 2)), cy = Math.max(0, Math.round((rh - 224) / 2));
      const cv = document.createElement('canvas');
      cv.width = 224; cv.height = 224;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(mid, cx, cy, 224, 224, 0, 0, 224, 224);
      const px = ctx.getImageData(0, 0, 224, 224).data;
      const n = 224 * 224;
      const arr = new Float32Array(3 * n);
      const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
      for (let p = 0; p < n; p++) {
        arr[p] = (px[p * 4] / 255 - mean[0]) / std[0];
        arr[n + p] = (px[p * 4 + 1] / 255 - mean[1]) / std[1];
        arr[2 * n + p] = (px[p * 4 + 2] / 255 - mean[2]) / std[2];
      }
      const feeds = {};
      feeds[__sess.inputNames[0]] = new ort.Tensor('float32', arr, [1, 3, 224, 224]);
      const out = await __sess.run(feeds);
      const o = out[__sess.outputNames[0]];
      const dim = o.dims[o.dims.length - 1];
      let norm = 0;
      for (let j = 0; j < dim; j++) norm += o.data[j] * o.data[j];
      norm = Math.sqrt(norm) || 1;
      const q = new Array(dim);
      for (let j = 0; j < dim; j++) q[j] = Math.max(-127, Math.min(127, Math.round(o.data[j] / norm * 127)));
      return q;
    })()`);
    } catch (e) {
      skipped.push(it.i + '（' + String(e.message).replace(/\s+/g, ' ').slice(0, 100) + '）');
      continue;
    }
    out.push({ n: it.n, s: it.s, g: it.g, y: it.y, i: it.i, k: it.k, b: it.b, v: vec });
    // 每 25 条落一次盘：被打断最多丢 25 条
    if (out.length % 25 === 0) {
      try {
        fs.mkdirSync(path.dirname(PARTIAL), { recursive: true });
        fs.writeFileSync(PARTIAL, JSON.stringify({ items: out }));
      } catch (e) { /* 写不了断点不影响主流程 */ }
    }
    if ((i + 1) % 10 === 0 || i === items.length - 1) {
      const el = (Date.now() - t0) / 1000;
      const per = el / (i + 1);
      console.log(`  ${i + 1}/${items.length}  ${per.toFixed(2)}s/张  预计剩余 ${Math.round(per * (items.length - i - 1))}s`);
    }
  }

  const payload = {
    model: 'dinov2-small',
    dim: out[0] ? out[0].v.length : 0,
    quant: 'int8-normalized',
    builtAt: new Date().toISOString(),
    items: out
  };
  fs.writeFileSync(OUT, JSON.stringify(payload));
  console.log(`写好 ${OUT}：${out.length} 条，${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
  try { fs.unlinkSync(PARTIAL); } catch (e) { /* 没断点文件也无所谓 */ }
  if (skipped.length) {
    console.log(`跳过 ${skipped.length} 张（数据里引用了不存在/读不出的图片）：`);
    for (const s of skipped.slice(0, 20)) console.log('  ' + s);
    if (skipped.length > 20) console.log(`  …还有 ${skipped.length - 20} 张`);
  }
  await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`).catch(() => { });
  cdp.ws.close();
};

main().catch(e => { console.error('FAILED', e.message); process.exit(1); });
