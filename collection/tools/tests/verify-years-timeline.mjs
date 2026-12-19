// 币海拾年（时间轴专题）两件事的验证（已进仓库：collection/tools/tests）：
//   ① 换年份/月份后回到顶部
//   ② 标题下的标语改成"所选时间段一共花了多少钱"
import { createServer } from 'node:http';
import { readFile, stat, mkdtemp } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';

let pass = 0, fail = 0, skipped = 0;
const ok = (c, m) => { c ? (pass++, console.log(`  ✓ ${m}`)) : (fail++, console.log(`  ✗ ${m}`)); };
// ★ "数据里当前没有这个场景"⇒ 单独计数、既不计通过也不计失败，但必须打印原因。
//   （以前这类地方是 `console.log(...); return null;` —— 既没判红也没计数，读起来却像没事。）
const skip = (m) => { skipped++; console.log(`  ○ 跳过（数据里当前没有该场景）：${m}`); };

console.log('══════ ① 静态：两处代码都在 ══════\n');
const sp = readFileSync('collection/special.js', 'utf8');
const fn = sp.slice(sp.indexOf('function onTimelineFilterChangeInner'), sp.indexOf('// ---------- 返回专题概览'));
const helper = sp.slice(sp.indexOf('function rerenderTimeline'), sp.indexOf('function onTimelineFilterChangeInner'));
ok(/specialPageCaches\[selectedSpecial\]\.scrollY = 0/.test(helper), '① rerenderTimeline 里先把滚动缓存清零（否则会被 render 末尾的还原拉回去）');
ok(/app\.scrollTop = 0/.test(helper), '① rerenderTimeline 渲染后把容器滚到顶部');
// 这里只匹配函数名，不写死参数：那个调用后来加了参数（keepChrome: true 用来把
// 进入动画限制在下面的列表上），写死 renderTimelineContent(config) 会让这条断言无故变红
ok(helper.indexOf('scrollY = 0') < helper.indexOf('renderTimelineContent('), '① 顺序正确：先清缓存、再渲染');
ok(/rerenderTimeline\(\)/.test(fn), '① 换年份/月份走 rerenderTimeline()');
ok(/rerenderTimeline\(\)/.test(sp.slice(sp.indexOf('function setTimelineOrderInner'), sp.indexOf('function rerenderTimeline'))), '① 换最新/最早（排序）也走 rerenderTimeline()');
ok((sp.match(/specialPageCaches\[[^\]]+\]\.scrollY = 0/g) || []).length === 1, '① 全站只有这一处清零（没有顺手破坏别处的滚动记忆）');
const hdr = sp.slice(sp.indexOf('let periodTotal'), sp.indexOf('const sloganText') + 260);
ok(/periodTotal/.test(hdr) && /你一共花了/.test(hdr), '② 标语由"这段时间花了多少"算出来');
ok(/config\.slogan/.test(hdr), '② 一件都没记价格时仍回退到原来的标语（不硬说 0 元）');
ok(/item\.copy\.price/.test(hdr), '② 金额口径与每天那条"这天，你一共花了X元"一致');

// ─────────── ③ 单月发光（用户 2026-XX，**两次修正后收口**）───────────
//   「拾年那里，假如选取了单个月份，可以让这个热力图的边缘有发光效果。**仅限于选取单个月**。」
//   修正一：「不是，发光效果是要求热力图那个**月份的小方块**边缘发光，怎么变成了热力图发光？」
//           ⇒ 发光对象 = **月份格子自己**；整块热力图/网格外框发光那套已撤掉。
//   修正二：「**只有单个月分发光**」+ 追问里明确选「选"历年 X 月"（年份=全部）时，干脆不发光」
//           ⇒ 判据收紧成"**年份与月份都落在具体的某一个值上**（唯一确定一个格子）才发光"，
//             于是「历年 X 月」0 格、「只筛某一年」0 格、「全部时间」0 格、「某年某月」恰好 1 格。
// 只做静态收口（逐格判据、类加在格子上、样式只用不参与布局的属性、reduced-motion 兜底）；
// 运行时行为（四种状态的逐格枚举、逐格四边像素证据、零位移、两主题光色、其它板块不误伤）
// 在 verify-hm-glow.mjs，主用例 verify-heatmap.mjs 里也有一节 ⑦-g 盯着它。
console.log('\n══════ ③ 单月发光（静态：只有"某年某月"唯一那一格发光）══════\n');
{
  const cssSp = readFileSync('collection/layout.css', 'utf8');
  const cssCode = cssSp.replace(/\/\*[\s\S]*?\*\//g, '');   // 先去注释，别被这次改动写的长注释带偏
  const hmBuilder = sp.slice(sp.indexOf('function buildMonthHeatmap'), sp.indexOf('\nfunction applyTimelineFilter'));
  ok(/const\s+glowMonth\s*=\s*\(\s*timelineFilterMonth\s*!==\s*'全部'\s*\)\s*\?\s*Number\(timelineFilterMonth\)\s*:\s*0/.test(hmBuilder),
    '③ ★★ 判据原文之一：月份必须落在唯一一个月上（timelineFilterMonth !== \'全部\' 才取月份数字）' +
    ' —— "全部月份"（含"只筛某一年"）**不**发光');
  ok(/const\s+glowYear\s*=\s*\(\s*timelineFilterYear\s*===\s*'全部'\s*\)\s*\?\s*''\s*:\s*String\(timelineFilterYear\)/.test(hmBuilder),
    '③ ★★ 判据原文之二：年份必须落在具体某一年上（glowYear，\'全部\' ⇒ 空串）' +
    ' —— 热力图是"历年全景"、年份筛选不让它少渲染行，所以"只亮一格"必须由发光自己按年收窄');
  ok(/const\s+glowOne\s*=\s*\(\s*glowYear\s*!==\s*''\s*&&\s*glowMonth\s*>\s*0\s*\)/.test(hmBuilder),
    '③ ★★★ 判据原文之三：**年月都具体**才发光（glowOne）—— 「历年 X 月」（年份=全部）按用户口径"干脆不发光"');
  ok(/const\s+glow\s*=\s*\(\s*glowOne\s*&&\s*glowMonth\s*===\s*m\s*\+\s*1\s*&&\s*String\(y\)\s*===\s*glowYear\s*\)\s*\?\s*'\s*hm-month-glow'\s*:\s*''/.test(hmBuilder),
    '③ ★★★ 逐格判据：拿 12 格循环里的 m/y 与筛选的年月逐格比对 —— 唯一确定的那一格才亮');
  ok(!/glowYear\s*===\s*''\s*\|\|/.test(hmBuilder),
    '③ ★★★ 上一版"历年 X 月每格都亮"的放松写法（glowYear === \'\' || …）**已经不在了**（不留过时的绿）');
  ok(/tl-heatmap-cell\$\{edge\}\$\{onClass\}\$\{glow\}/.test(hmBuilder),
    '③ ★★★ 状态类只加在**月份格子** `.tl-heatmap-cell` 的 class 上（不是容器/行/标签）');
  // 注释里也会提到这两个类名（说明用）⇒ 判"容器上没有状态类"必须用**去掉注释的代码**
  const hmCode = hmBuilder.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  ok(/<div class="tl-heatmap">/.test(hmCode) && !/hm-single-month/.test(hmCode),
    '③ ★★ 容器上**没有**任何发光状态类（"整块热力图发光"那一版已撤掉）');
  const codeOnly = sp.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  ok((codeOnly.match(/hm-month-glow/g) || []).length === 1, '③ 全站只有这一处**代码**写这个类（不扩散）');
  ok(!/hm-single-month/.test(codeOnly) && !/\.tl-heatmap\.hm-single-month/.test(cssCode),
    '③ ★★ 整块发光那套（容器状态类 + 容器的发光伪元素规则）在 JS 与 CSS 里都已删除');
  ok(!/--hm-gap/.test(cssCode), '③ ★★ 为"算整块发光框宽度"引入的 --hm-gap 也已删除（容器样式回到改动前）');
  const rule = (cssCode.match(/\.tl-heatmap-cell\.hm-month-glow::after\s*\{[^}]*\}/) || [''])[0];
  ok(/box-shadow\s*:/.test(rule), `③ ★★ 发光画在**格子自己的 ::after** 上、用 box-shadow 实现：${rule.replace(/\s+/g, ' ').slice(0, 170)}`);
  ok(/var\(--theme\)/.test((rule.match(/box-shadow\s*:[^;]*;/g) || []).slice(-1)[0] || ''),
    '③ ★ 生效的那条 box-shadow 取站点既有主题色 var(--theme)（不写死新品牌色）');
  ok(/position\s*:\s*absolute/.test(rule) && /pointer-events\s*:\s*none/.test(rule),
    '③ ★★ 发光伪元素出流（position: absolute）且不吃事件（pointer-events: none）⇒ 不参与布局、不抢 hover/点击');
  ok(!/(?:^|[{;\s])(margin|padding|border(?!-radius)|height|width|float|display|font|gap|flex|grid|zoom|contain)[a-z-]*\s*:/.test(rule),
    '③ ★★ 发光规则里没有任何会改动版式的属性（只用 box-shadow + 自身定位；border-radius 只是圆角、不影响布局）');
  const rm = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]{0,400}?\.tl-heatmap-cell\.hm-month-glow::after[^{]*\{[^}]*\}/.exec(cssCode);
  ok(!!rm && /animation\s*:\s*none/.test(rm[0]), '③ ★ reduced-motion 下显式关掉动画（本实现是静态发光，这条是约定/兜底）');
  // 暗色 = 白光（用户追加口径：「暗色下不太显眼，可以调成白光」）；浅色 = 主题色（不许用白光）
  const darkRule = (cssCode.match(/html\[data-color-scheme="dark"\]\s*\.tl-heatmap-cell\.hm-month-glow::after\s*\{[^}]*\}/) || [''])[0];
  ok(/255,\s*255,\s*255/.test(darkRule),
    `③ ★★★ 暗色主题下发光改成白光（选择器 = html[data-color-scheme="dark"] .tl-heatmap-cell.hm-month-glow::after，沿用站点既有的明暗机制、不新造）：${darkRule.replace(/\s+/g, ' ').slice(0, 170)}`);
  const lightShadow = (rule.match(/box-shadow\s*:[^;]*;/g) || []).slice(-1)[0] || '';
  ok(!/255,\s*255,\s*255/.test(lightShadow),
    '③ ★★★ 浅色/默认那条发光保持主题色、**不是白光**（白光照在白底上几乎看不见）');
  // 用户追加口径：「好像原来的那圈无渐变的光圈还在，和渐变的叠在一起，我希望只有一层」
  //   ⇒ 发光只允许**一层**，且必须是 blur > 0 的柔光（0 blur 的"实圈"= 用户否掉的那一圈）。
  //   层数 = box-shadow 值里**顶层逗号**数 + 1（括号感知：color-mix(...) 里的逗号不算；
  //   也不能按 px 个数算 —— 偏移量可以写无单位的 0）；blur = 每层的第 3 个长度。
  const layersOf = (t) => ((t || '').match(/box-shadow\s*:([^;]*);/g) || []).map(decl => {
    const v = decl.replace(/^box-shadow\s*:/, '').replace(/;\s*$/, '').trim();
    if (!v) return { n: 0, blurs: [] };
    const parts = []; let d = 0, cur = '';
    for (const ch of v) {
      if (ch === '(') d++; else if (ch === ')') d--;
      if (ch === ',' && d === 0) { parts.push(cur); cur = ''; } else cur += ch;
    }
    parts.push(cur);
    const blurs = parts.filter(p => p.trim()).map(p => {
      const px = (p.match(/-?[\d.]+px|\b0\b/g) || []);
      return parseFloat(px[2] ?? '0');   // 0 0 <blur> <spread>
    });
    return { n: parts.filter(x => x.trim()).length, blurs };
  });
  const lL = layersOf(rule).slice(-1)[0] || { n: 0, blurs: [] };
  const dL = layersOf(darkRule).slice(-1)[0] || { n: 0, blurs: [] };
  ok(lL.n === 1 && dL.n === 1,
    `③ ★★★ 发光**只有一层**（浅色 ${lL.n} 层 / 暗色 ${dL.n} 层）—— 用户否掉的是"实圈 + 柔光"叠成两圈`);
  ok(lL.blurs.every(b => b > 0) && dL.blurs.every(b => b > 0),
    `③ ★★★ 这一层是 blur > 0 的**柔光**（浅色 blur ${lL.blurs.join('/')}px / 暗色 blur ${dL.blurs.join('/')}px）⇒ 没有 blur = 0 的"无渐变光圈"`);
}

// ─────────── 起服务 + 无头浏览器 ───────────
const ROOT = process.cwd();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const full = join(ROOT, p);
    if (!existsSync(full)) { res.writeHead(404).end('nf'); return; }
    if ((await stat(full)).isDirectory()) { res.writeHead(302, { Location: p + '/index.html' }).end(); return; }
    const buf = await readFile(full);
    res.writeHead(200, { 'Content-Type': MIME[extname(full).toLowerCase()] || 'application/octet-stream', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
    res.end(buf);
  } catch (e) { res.writeHead(500).end(String(e.message)); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/collection/index.html`;

const chromePath = (process.env.CHROME_PATH ? [process.env.CHROME_PATH] : [`${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']).find(p => p && existsSync(p));
if (!chromePath) { console.log('  ✗ 找不到 Chrome：请设置 CHROME_PATH 环境变量，或安装 Chrome/Chromium'); process.exit(2); }
const userDir = await mkdtemp(join(tmpdir(), 'cdpYT-'));
const DP = 11900 + Math.floor(Math.random() * 90);
const child = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${DP}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', ...(process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let msgId = 0; const pending = new Map();
const ws = new WebSocket(await (async () => { for (let i = 0; i < 80; i++) { try { const l = await (await fetch(`http://127.0.0.1:${DP}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl; } catch {} await sleep(250); } throw new Error('CDP 未就绪'); })());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const errors = [];
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text + ' ' + (m.params.exceptionDetails?.exception?.description || '')); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
function send(method, params = {}) { return new Promise((res, rej) => { const i = ++msgId; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }); }
async function evaluate(e) {
  const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result.value;
}
await send('Runtime.enable');
await send('Page.enable');
async function boot(hash) {
  await send('Page.navigate', { url: `${BASE}?t=${Date.now()}#${hash}` });
  for (let i = 0; i < 140; i++) {
    const r = await evaluate(`(()=>typeof onTabClick==='function' && document.readyState==='complete' && Object.keys(viewScrollContainers||{}).length>0)()`).catch(() => false);
    if (r) break;
    await sleep(120);
  }
  await sleep(700);
}
const openYears = async () => {
  const id = await evaluate(`(()=>{
    const t = (typeof specialCategoryTree !== 'undefined' && specialCategoryTree) ? specialCategoryTree : [];
    const hit = t.find(c => /拾年|时间轴/.test(c.name || '')) || t.find(c => c.id === 'timeline');
    if (!hit) return '';
    if (typeof onSpecialOverviewItemClick === 'function') onSpecialOverviewItemClick(hit.id);
    return hit.id;
  })()`);
  for (let i = 0; i < 40; i++) {
    const ready = await evaluate(`!!document.querySelector('.timeline-header') && !!document.getElementById('timelineYearFilter')`).catch(() => false);
    if (ready) break;
    await sleep(300);
  }
  await sleep(500);
  return id;
};
const state = () => evaluate(`(()=>{
  const app = getRenderContainer();
  const ys = document.getElementById('timelineYearFilter');
  const ms = document.getElementById('timelineMonthFilter');
  const sl = document.querySelector('.timeline-slogan');
  return JSON.stringify({
    year: ys ? ys.value : null, month: ms ? ms.value : null,
    slogan: sl ? sl.textContent.trim() : null,
    count: (document.querySelector('.timeline-top-count') || {}).textContent || null,
    scrollTop: app ? Math.round(app.scrollTop) : -1,
    scrollable: app ? Math.round(app.scrollHeight - app.clientHeight) : -1,
    cache: (typeof specialPageCaches !== 'undefined' && selectedSpecial && specialPageCaches[selectedSpecial]) ? specialPageCaches[selectedSpecial].scrollY : null,
    opts: ys ? [...ys.options].map(o => o.value) : []
  });
})()`).then(JSON.parse);
// 独立重算：自己解析日期与价格，不调用页面里的过滤器
// ★ 必须把评级费台账也算进来：时间轴上现在多了 5 条评级费条目（special.js 的
//   gradingFeeEntries()，按**付款日期**落位），它们同样计入"这天/这段时间你一共花了多少"。
//   漏掉这一段的话，全部年份口径会差 4198.5 元（页面 52646 vs 只算藏品的 48448）。
//   台账的形状不同（batches[].payDate / paidFee），所以单独遍历一遍。
const expectSum = (year, month) => evaluate(`(()=>{
  const px = (s) => { const m = String(s == null ? '' : s).match(/[0-9]+(?:\\.[0-9]+)?/); return m ? parseFloat(m[0]) : NaN; };
  const pd = (s) => { const m = String(s||'').trim().match(/(\\d{4})\\s*年\\s*(\\d{1,2})\\s*月\\s*(\\d{1,2})\\s*日?/); return m ? { y: +m[1], mo: +m[2] } : null; };
  let sum = 0, n = 0, priced = 0;
  // ★ 藏品侧的 copyId 全集：台账判"已售出"的依据就是"cert 匹配不到 copyId"。
  const copyIds = new Set();
  for (const map of [window.DATA_MAP, window.COIN_DATA_MAP]) {
    if (!map) continue;
    for (const k of Object.keys(map)) {
      const d = map[k]; if (!d || !d.series) continue;
      const scan = (arr) => { for (const c of (arr || [])) if (c && c.copyId) copyIds.add(String(c.copyId)); };
      for (const s of d.series) { if (s.varieties) { for (const v of s.varieties) scan(v.copies); } else scan(s.copies); }
    }
  }
  // ★★ 裸币价口径（用户裁定 2026-10）：自送评且**非换壳**的藏品，录入价里含评级费，
  //   条目与统计都按「录入价 − 该枚评级费」算；换壳行按原价、不计费。
  //   同一 cert 出现两次时取**第一次**，与页面 gradingFeeIndex() 一致。
  const feeOfCert = {};
  const feeData = window.DATA_MAP && window.DATA_MAP['gradingFeeData'];
  if (feeData && Array.isArray(feeData.batches)) {
    for (const b of feeData.batches) {
      for (const it of (b.items || [])) {
        if (!it || !it.cert || feeOfCert[it.cert] !== undefined) continue;
        if (!copyIds.has(String(it.cert))) continue;              // 已售出 ⇒ 不参与
        const f = px(it.paidFee);
        feeOfCert[it.cert] = it.reholder ? 0 : (isNaN(f) ? 0 : f);
      }
    }
  }
  for (const map of [window.DATA_MAP, window.COIN_DATA_MAP]) {
    if (!map) continue;
    for (const k of Object.keys(map)) {
      const d = map[k]; if (!d || !d.series) continue;
      const walk = (arr) => { for (const c of (arr || [])) {
        if (!c || !c.purchaseDate) continue;
        const dt = pd(c.purchaseDate); if (!dt) continue;
        if (${JSON.stringify(year)} !== '全部' && String(dt.y) !== ${JSON.stringify(year)}) continue;
        if (${JSON.stringify(month)} !== '全部' && String(dt.mo).padStart(2, '0') !== ${JSON.stringify(month)}) continue;
        n++;
        const raw = px(c.price);
        if (!isNaN(raw) && raw > 0) {
          const fri = (c.copyId && feeOfCert[c.copyId] != null) ? feeOfCert[c.copyId] : 0;
          sum += (raw - fri >= 0) ? (raw - fri) : raw;            // 裸币价
          priced++;
        }
      } };
      for (const s of d.series) { if (s.varieties) { for (const v of s.varieties) walk(v.copies); } else walk(s.copies); }
    }
  }
  // ★ 评级费台账：按**付款日期** paidDate 落位，只数**匹配得上 copyId 且非换壳**的行
  //   （匹配不上 = 已售出；换壳 = 不计入评级费），金额取这些行的 paidFee（折后）。
  //   ★ 这一段是**加回总额**的一半：Σ裸币价 + 评级费支出 == Σ 藏品 price。
  const fee = window.DATA_MAP && window.DATA_MAP['gradingFeeData'];
  if (fee && Array.isArray(fee.batches)) {
    for (const b of fee.batches) {
      const m = String(b.paidDate || '').match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
      if (!m) continue;
      if (${JSON.stringify(year)} !== '全部' && m[1] !== ${JSON.stringify(year)}) continue;
      if (${JSON.stringify(month)} !== '全部' && m[2] !== ${JSON.stringify(month)}) continue;
      const live = (b.items || []).filter(it => it && copyIds.has(String(it.cert)) && !it.reholder);
      // ★ 一条"评级费"= 该批未售出且非换壳行之和，所以这里只 push **一条**（不是每行一条）。
      let amt = 0;
      for (const it of live) { const p = px(it.paidFee); if (!isNaN(p)) amt += p; }
      amt = Math.round(amt * 10) / 10;
      if (amt <= 0) continue;   // 整批已售出 ⇒ 不出现在时间轴上
      n++; sum += amt; priced++;
    }
  }
  return JSON.stringify({ sum: Math.round(sum), n, priced });
})()`).then(JSON.parse);

// ─────────── ② 进入币海拾年 ───────────
console.log('\n══════ ② 标语：所选时间段一共花了多少 ══════\n');
await boot('notes');
const sid = await openYears();
// ★ 兜底的 id 必须是时间轴自己的 'timeline'（special-bridge.js）——
//   这里原来写的是 'years' = 年份图鉴：只要还有任何一个专题在，"进入币海拾年"就绿了
//   （恒真），真出问题时又会点开另一个专题、把失败伪装成"标语为空"。
ok(sid === 'timeline', `进入币海拾年（specialCategoryTree 里命中的 id = "${sid || '没找到'}"，应为 "timeline"）`);
const s0 = await state();
ok(!!s0.slogan, `标题下的标语现在是：「${s0.slogan}」`);
ok(/你一共花了\s*\d+\s*元/.test(s0.slogan || ''), '标语换成了"…你一共花了 N 元"');
ok(!/一钞一年号/.test(s0.slogan || ''), '不再是原来那句 slogan（一钞一年号，一纸一春秋）');
const e0 = await expectSum(s0.year, s0.month);
const got0 = parseInt((s0.slogan.match(/一共花了\s*(\d+)\s*元/) || [])[1], 10);
ok(got0 === e0.sum, `★ 金额与独立重算一致：页面 ${got0} 元 vs 测试自己算 ${e0.sum} 元（${s0.year}/${s0.month}，${e0.n} 件，其中 ${e0.priced} 件有价）`);
ok(/到目前为止/.test(s0.slogan || ''), '全部年份+全部月份时措辞是"到目前为止"（不是"全部时间段"这种别扭说法）');
ok(!/在|里/.test((s0.slogan || '').replace('到目前为止', '')), `措辞里没有多余的"在/里"（${s0.slogan}）`);

// ─────────── ③ 换年份/月份要回到顶部 ───────────
console.log('\n══════ ③ 换筛选后回到顶部 ══════\n');
const scrollTest = async (label, setter, plantStale) => {
  const pre = await state();
  if (pre.scrollable < 80) {
    // ★ 原来这里只 console.log 然后 return null：既不判红也不计数（假跳过）。
    //   内容不够长是"这份数据当前没有可滚的场景"，明确记成跳过。
    skip(`${label}：时间轴内容不够长（可滚 ${pre.scrollable}px < 80px），"换筛选后回到顶部"没有可判对象`);
    return null;
  }
  // 种一个"上次记住的旧位置"，模拟真实场景：缓存里明明有值，换筛选时必须作废
  if (plantStale) {
    await evaluate(`(()=>{ if (typeof selectedSpecial !== 'undefined' && selectedSpecial) {
      specialPageCaches[selectedSpecial] = specialPageCaches[selectedSpecial] || {};
      specialPageCaches[selectedSpecial].scrollY = 999; } return 1; })()`);
    const planted = await state();
    ok(planted.cache === 999, `${label}：先往缓存里种一个旧位置 ${planted.cache}（模拟"上次记住的 999px"）`);
  }
  await evaluate(`(()=>{ const app = getRenderContainer(); app.scrollTop = ${Math.min(420, pre.scrollable)}; return 1; })()`);
  await sleep(350);
  const scrolled = await state();
  ok(scrolled.scrollTop > 60, `${label}：先把列表滚到 ${scrolled.scrollTop}px（可滚 ${scrolled.scrollable}px，确认这就是真滚动容器）`);
  await evaluate(setter);
  await sleep(700);
  const after = await state();
  return { scrolled, after };
};
const years = s0.opts.filter(v => v !== '全部');
if (years.length === 0) {
  // ★ 年份下拉是**按数据生成的**（special.js 里 availableYears 来自带日期的条目）。
  //   所以"没有年份"要先分清是"这份数据里根本没有带日期的藏品"（⇒ 跳过）
  //   还是"数据里有、下拉却是空的"（⇒ 产品 bug，必须判红）。
  const anyDated = (await expectSum('全部', '全部')).n;
  if (anyDated === 0) skip('没有任何带购买/付款日期的条目，年份下拉只有"全部"可选，"换年份"没有可判对象');
  else ok(false, `数据里有 ${anyDated} 件带日期的条目，但年份下拉里一个具体年份都没有（下拉是空的）`);
}
else {
  const y = years[years.length - 1];
  const r1 = await scrollTest(`换到 ${y} 年`, `(()=>{ const s=document.getElementById('timelineYearFilter'); s.value=${JSON.stringify(y)}; s.dispatchEvent(new Event('change')); return 1; })()`, true);
  if (r1) {
    ok(r1.after.year === y, `③ 筛选确实生效（现在看的是 ${r1.after.year} 年）`);
    ok(r1.after.scrollTop === 0, `★ 换年份后回到顶部（scrollTop ${r1.scrolled.scrollTop} → ${r1.after.scrollTop}）`);
    ok(r1.after.cache === 0, `★ 缓存里那个旧位置也被作废了（999 → ${r1.after.cache}），不会被 render 末尾的还原拉回 999px`);
    const ey = await expectSum(y, r1.after.month);
    const gy = parseInt((r1.after.slogan.match(/一共花了\s*(\d+)\s*元/) || [])[1], 10);
    ok(gy === ey.sum, `标语金额跟着变：${gy} 元 = 独立重算 ${ey.sum} 元（${ey.n} 件）`);
    ok(new RegExp(y).test(r1.after.slogan), `措辞里带上了年份（${r1.after.slogan}）`);
    ok(r1.after.slogan.indexOf('在') < 0 && r1.after.slogan.indexOf('里') < 0, `年份那句没有"在/里"（${r1.after.slogan}）`);
  }
  // ★ 月份**不再写死 '07'**。月份下拉本身固定列 01~12（special.js），但"7 月有没有记录"
  //   完全取决于数据：写死 07 时，一旦数据里没有 7 月的条目，页面会按设计回退到原来的
  //   静态标语（"一件都没记价格时仍回退"），于是 `页面的数字 === 独立重算的 0` 必然不成立
  //   —— 那是站主改数据的假红，不是回归。这里改成：用测试自己的独立口径先扫一遍数据，
  //   挑一个"全部年份下有记录、且当前选中的年份 y 下也有记录"的月份来测。
  const ALL_MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
  const monthsInY = [];
  for (const m of ALL_MONTHS) {
    const s = await expectSum(y, m);
    if (s.n > 0) monthsInY.push({ m, sum: s.sum, n: s.n });
  }
  if (monthsInY.length === 0) {
    skip(`${y} 年里没有任何带月份的购买/付款记录，"换月份 / 历年 X 月"整节跳过`);
  } else {
    const mon = monthsInY[0].m;
    const monLabel = parseInt(mon, 10);
    console.log(`  （月份样本从数据里现算：${y} 年有记录的月份 = ${monthsInY.map(x => x.m).join('/')}，取 ${mon}）`);
    const r2 = await scrollTest(`换月份（${mon}）`, `(()=>{ const s=document.getElementById('timelineMonthFilter'); s.value=${JSON.stringify(mon)}; s.dispatchEvent(new Event('change')); return 1; })()`);
    if (r2) {
      ok(r2.after.month === mon, `③ 月份筛选生效（${mon} 月）`);
      ok(r2.after.scrollTop === 0, `★ 换月份后也回到顶部（scrollTop ${r2.scrolled.scrollTop} → ${r2.after.scrollTop}）`);
      const em = await expectSum(r2.after.year, mon);
      const gm = parseInt((r2.after.slogan.match(/一共花了\s*(\d+)\s*元/) || [])[1], 10);
      ok(gm === em.sum, `${mon} 月的金额也一致：${gm} 元 = 独立重算 ${em.sum} 元（${em.n} 件）`);
      ok(new RegExp(`${monLabel}月`).test(r2.after.slogan), `措辞里带上了月份（${r2.after.slogan}）`);
      ok(r2.after.slogan.indexOf('在') < 0 && r2.after.slogan.indexOf('里') < 0, `年+月那句也没有"在/里"（${r2.after.slogan}）`);
    }
    // 只选月份（年份回到全部）：措辞应是"历年7月，你一共花了N元"
    // ★ 这里必须**自己**把月份设上：上一步 scrollTest 在"筛出来的列表太短"时会整段跳过
    //   （连 setter 都没执行），直接依赖它的话，这一步其实测的是"全部+全部"
    //   —— 一旦数据里最新那个年份只有一两条记录，就会变成假红（实测踩到过）。
    await evaluate(`(()=>{ const m=document.getElementById('timelineMonthFilter'); if (!m) return 0; m.value=${JSON.stringify(mon)}; m.dispatchEvent(new Event('change')); return 1; })()`);
    await sleep(500);
    await evaluate(`(()=>{ const s=document.getElementById('timelineYearFilter'); s.value='全部'; s.dispatchEvent(new Event('change')); return 1; })()`);
    await sleep(800);
    const rm = await state();
    const em2 = await expectSum('全部', mon);
    const gm2 = parseInt((rm.slogan.match(/一共花了\s*(\d+)\s*元/) || [])[1], 10);
    ok(new RegExp(`^历年${monLabel}月，你一共花了`).test(rm.slogan || ''), `只选月份时措辞是"历年${monLabel}月，…"（${rm.slogan}）`);
    ok(gm2 === em2.sum, `只选月份时的金额也一致：${gm2} 元 = 独立重算 ${em2.sum} 元（${em2.n} 件）`);
  }
  // 换"最新/最早"（排序）也要回到顶部（用户追加要求）
  const preSort = await state();
  if (preSort.scrollable < 80) {
    skip(`排序：时间轴内容不够长（可滚 ${preSort.scrollable}px < 80px），"换排序后回到顶部"没有可判对象`);
  }
  else {
    await evaluate(`(()=>{ getRenderContainer().scrollTop = ${Math.min(420, preSort.scrollable)}; return 1; })()`);
    await sleep(350);
    const scrolledS = await state();
    ok(scrolledS.scrollTop > 60, `换排序前先把列表滚到 ${scrolledS.scrollTop}px`);
    const clicked = await evaluate(`(()=>{
      const btn = [...document.querySelectorAll('#timelineSortSeg .seg-btn')].find(b => !b.classList.contains('active'));
      if (!btn) return '';
      btn.click();
      return btn.textContent.trim();
    })()`);
    await sleep(800);
    const afterS = await state();
    ok(!!clicked, `点到了另一颗排序按钮「${clicked}」`);
    ok(afterS.scrollTop === 0, `★ 换最新/最早后也回到顶部（${scrolledS.scrollTop} → ${afterS.scrollTop}）`);
    ok(afterS.cache === 0 || afterS.cache === null, `排序也把缓存里的旧位置作废（${afterS.cache}）`);
    const eS = await expectSum(afterS.year, afterS.month);
    const gS = parseInt(((afterS.slogan || '').match(/一共花了\s*(\d+)\s*元/) || [])[1], 10);
    ok(gS === eS.sum, `排序只改顺序不改金额（${gS} 元 = 独立重算 ${eS.sum} 元）`);
    const firstDate = await evaluate(`(()=>{ const h = document.querySelector('.timeline-date-label'); return h ? h.textContent.trim() : ''; })()`);
    ok(!!firstDate, `列表确实重排了（首条日期：${firstDate}）`);
  }
}

// ─────────── ④ 只重置这一条缓存，不误伤别的 ───────────
console.log('\n══════ ④ 不误伤别的滚动缓存 ══════\n');
await evaluate(`(()=>{ const s=document.getElementById('timelineYearFilter'); if(s){s.value='全部'; s.dispatchEvent(new Event('change'));}
  const m=document.getElementById('timelineMonthFilter'); if(m){m.value='全部'; m.dispatchEvent(new Event('change'));} return 1; })()`);
await sleep(800);
const planted = JSON.parse(await evaluate(`(()=>{
  if (typeof specialPageCaches === 'undefined' || typeof selectedSpecial === 'undefined' || !selectedSpecial) return JSON.stringify(null);
  specialPageCaches['__overview__'] = { scrollY: 321 };
  specialPageCaches['__other_special__'] = { scrollY: 654, currentSubId: 'x' };
  const put = (id, v) => { const el = document.getElementById(id); if (!el) return null; el.value = v; el.dispatchEvent(new Event('change')); return el.value; };
  const ys = document.getElementById('timelineYearFilter');
  const yv = put('timelineYearFilter', ys.options[ys.options.length - 1].value);
  const ms = document.getElementById('timelineMonthFilter');
  const mv = put('timelineMonthFilter', ms.options[1].value);
  return JSON.stringify({ ov: 321, other: 654, year: yv, month: mv, id: selectedSpecial });
})()`));
await sleep(900);
const afterTouch = JSON.parse(await evaluate(`(()=>{
  if (typeof specialPageCaches === 'undefined') return JSON.stringify(null);
  return JSON.stringify({ ov: specialPageCaches['__overview__'] ? specialPageCaches['__overview__'].scrollY : null,
    other: specialPageCaches['__other_special__'] ? specialPageCaches['__other_special__'].scrollY : null,
    timeline: (typeof selectedSpecial !== 'undefined' && selectedSpecial && specialPageCaches[selectedSpecial]) ? specialPageCaches[selectedSpecial].scrollY : null,
    scrollTop: getRenderContainer() ? Math.round(getRenderContainer().scrollTop) : -1 });
})()`));
if (!planted) { ok(false, '④ 拿不到 specialPageCaches（无法验证）'); }
else {
  ok(afterTouch.ov === 321, `换筛选后"专题概览"的缓存原封不动（321 → ${afterTouch.ov}）`);
  ok(afterTouch.other === 654, `别的专题的缓存也没被动（654 → ${afterTouch.other}）`);
  ok(afterTouch.timeline === 0, `只有时间轴自己那条被清零（${afterTouch.timeline}）`);
  ok(afterTouch.scrollTop === 0, `换筛选后仍停在顶部（${afterTouch.scrollTop}px，这次是年+月一起换）`);
  await evaluate(`(()=>{ delete specialPageCaches['__other_special__']; delete specialPageCaches['__overview__']; return 1; })()`);
}

// ─────────── ⑤ 滚动记忆机制自检 ───────────
// ★ 这一节原来是 `ok(true, '⑤ 机制自检已输出（信息性，不影响结论）')` —— 一条恒真断言，
//   日志里却是个绿色 ✓。现在改成三条**真断言**：
//     · 当前容器 key 注册的滚动容器 == 正在渲染的那个（滚动记忆链路的前提）；
//     · 容器真的能滚到 300px（否则"存下 300"这条没有意义）；
//     · saveFullState() 必须把 300 存进**页面自己某个滚动记忆桶**里（不再给某个具体桶
//       做快照：存进 specialPageCaches 还是 modeStates 由当前模式/视图决定，写死一个
//       桶就等于把实现细节钉死，换个板块就假红）。
console.log('\n══════ ⑤ 滚动记忆机制自检 ══════\n');
// ★ 先把筛选复位到"全部/全部"：④ 节留下的是"最后一个年份 + 某月"，数据里那个年份
//   可能只筛出一两条记录，容器根本滚不动 —— 那样"存下的位置 == 实际位置"就没有可判对象。
await evaluate(`(()=>{ const set=(id,v)=>{ const el=document.getElementById(id); if (el) { el.value=v; el.dispatchEvent(new Event('change')); } };
  set('timelineYearFilter','全部'); set('timelineMonthFilter','全部'); return 1; })()`);
await sleep(800);
const mech = JSON.parse(await evaluate(`(()=>{
  const key = getContainerKey();
  const vc = viewScrollContainers[key];
  const app = getRenderContainer();
  const out = { key: key, same: vc === app,
    vcTag: vc ? (vc.id || vc.className || vc.tagName) : null,
    appTag: app ? (app.id || app.className || app.tagName) : null,
    vcRoom: vc ? Math.round(vc.scrollHeight - vc.clientHeight) : -1,
    appRoom: app ? Math.round(app.scrollHeight - app.clientHeight) : -1 };
  if (app) app.scrollTop = 300;
  out.appAfterSet = app ? Math.round(app.scrollTop) : -1;
  if (typeof saveFullState === 'function') saveFullState();
  // 把页面所有可能的"滚动记忆落点"都读出来（不写死某一个桶）
  out.stored = {
    specialPageCaches: (typeof selectedSpecial !== 'undefined' && selectedSpecial && specialPageCaches[selectedSpecial]) ? specialPageCaches[selectedSpecial].scrollY : null,
    overviewCache: (specialPageCaches && specialPageCaches['__overview__']) ? specialPageCaches['__overview__'].scrollY : null,
    modeOverview: (typeof modeStates !== 'undefined' && modeStates[currentMode]) ? (modeStates[currentMode].overviewScrollY ?? null) : null,
    modeCategory: (typeof modeStates !== 'undefined' && modeStates[currentMode]) ? (modeStates[currentMode].categoryScrollY ?? null) : null,
    modeSearch: (typeof modeStates !== 'undefined' && modeStates[currentMode]) ? (modeStates[currentMode].searchScrollY ?? null) : null,
    settings: (typeof settingsPageCache !== 'undefined' && settingsPageCache) ? settingsPageCache.scrollY : null
  };
  out.saved = out.stored.specialPageCaches;
  if (app) app.scrollTop = 0;
  return JSON.stringify(out);
})()`));
console.log(`      容器 key = ${mech.key}；viewScrollContainers[key] 与 getRenderContainer() ${mech.same ? '是同一个元素' : '不是同一个元素'}`);
console.log(`      viewScrollContainers[key] = ${mech.vcTag}（可滚 ${mech.vcRoom}px）`);
console.log(`      getRenderContainer()     = ${mech.appTag}（可滚 ${mech.appRoom}px，设 300 后读回 ${mech.appAfterSet}px）`);
console.log(`      saveFullState() 之后页面各滚动记忆桶 = ${JSON.stringify(mech.stored)}`);
ok(mech.same === true,
   `⑤ 容器 key「${mech.key}」注册的滚动容器就是当前正在渲染的那个（${mech.vcTag}）—— 滚动记忆链路的前提`);
if (mech.appRoom < 300) {
  skip(`当前筛选下时间轴内容不够长（可滚 ${mech.appRoom}px < 300px），"存下的位置 == 实际位置"没有可判对象`);
} else {
  ok(mech.appAfterSet === 300,
     `⑤ 时间轴容器真的能滚到 300px（设 300 读回 ${mech.appAfterSet}px，可滚 ${mech.appRoom}px）—— 下面那条不是空断言`);
  if (!mech.same) {
    skip('viewScrollContainers[key] 与 getRenderContainer() 不是同一个元素（改动前就存在），"存下的位置 == 实际位置"没有可比对象');
  } else {
    const storedVals = Object.entries(mech.stored).filter(([, v]) => v !== null);
    ok(storedVals.some(([, v]) => v === mech.appAfterSet),
       `⑤ saveFullState() 没有把位置丢掉：300 出现在页面自己的滚动记忆里（${storedVals.map(([k, v]) => k + '=' + v).join(' / ') || '（一个桶都没写）'}）`);
  }
}

console.log(`\n  ──────── 通过 ${pass} / 失败 ${fail} / 跳过 ${skipped} ────────`);
ok(errors.length === 0, `全程无未捕获异常（${errors.length} 条）`);
if (errors.length) errors.slice(0, 4).forEach(e => console.log('    ! ' + e.slice(0, 160)));

try { ws.close(); } catch {}
child.kill();
server.close();
process.exitCode = fail ? 1 : 0;
