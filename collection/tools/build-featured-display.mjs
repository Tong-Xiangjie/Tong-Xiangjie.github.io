// build-featured-display.mjs —— 生成 collection/featured-display.js
// ============================================================
// 为什么需要它（用户 2026-12）：
//   主页封面要在"分享模式"下也能把精选/图版完整展示给所有人。分享模式会按范围
//   裁剪 data 文件（data-loader.js 的 shareDataKeep），范围外的数据根本不会下载，
//   封面就拿不到那些藏品的图片 URL 和图注。
//   所以把"封面要用的展示数据"提前算好、静态落盘：以后封面不再依赖 data 文件。
//
// 用法：node collection/tools/build-featured-display.mjs
//   · 平时不用手动跑：.github/workflows/featured-display.yml 会在 featured.js /
//     分类配置 / 数据文件变动后自动重跑并提交（和 thumbs.yml 一个套路）；
//   · 本地手动跑只是为了立刻看到结果 / 排查；
//   · 输出里会列出取不到的 copyId（数据里删了/没图），好排查。
//
// 图注口径必须与 home.js 的 captionOf() 完全一致：
//   父专题 → 年份 → 子专题（跳过纯年份层）→ 系列名 → 品种名，空格拼接、不去重。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const COLLECTION = resolve(HERE, '..');
const ROOT = resolve(COLLECTION, '..');

function runScript(file, expr) {
    const src = readFileSync(file, 'utf8') + '\n;globalThis.__out = (' + expr + ');';
    const ctx = { globalThis: {}, window: {}, console: { log() { }, warn() { }, error() { } } };
    vm.runInNewContext(src, ctx, { timeout: 20000 });
    return ctx.globalThis.__out;
}

// ---------- 1. 读 featured.js（用户手动维护的两串 copyId）----------
const featuredSrc = readFileSync(join(COLLECTION, 'featured.js'), 'utf8');
const fctx = { window: {}, console: { log() { }, warn() { } } };
vm.runInNewContext(featuredSrc, fctx, { timeout: 5000 });
const featuredIds = (fctx.window.FEATURED_COPY_IDS || []).map(String);
const plateIds = fctx.window.HOME_PLATE_IMAGES || { notes: [], coins: [] };

// ---------- 2. 读两棵分类树（拿 dataFile / dataKey / 路径名）----------
const trees = [];
for (const cfg of ['config.js', 'coin-config.js']) {
    const p = join(COLLECTION, cfg);
    if (!existsSync(p)) continue;
    const src = readFileSync(p, 'utf8');
    // config.js 里的 allDataKeys 推导依赖 categoryTree；整段执行即可
    const ctx = { globalThis: {}, window: {}, console: { log() { }, warn() { }, error() { } }, document: { querySelector() { return null; } } };
    try {
        vm.runInNewContext(src + '\n;globalThis.__tree = (typeof categoryTree !== "undefined" ? categoryTree : (typeof coinCategoryTree !== "undefined" ? coinCategoryTree : null));', ctx, { timeout: 10000 });
        if (ctx.globalThis.__tree) trees.push(ctx.globalThis.__tree);
    } catch (e) {
        console.warn('配置树读取失败:', cfg, e.message);
    }
}

// ---------- 3. 收集 dataFile → { key, catPath } ----------
const labelsByKey = new Map();   // dataKey / 文件 basename → 分类路径
const sources = new Map();       // 文件绝对路径 → dataKey（变量名）
function walkTree(nodes, path) {
    for (const n of nodes || []) {
        const p = path.concat(n.name ? [n.name] : []);
        if (n.dataFile) {
            const file = resolve(COLLECTION, n.dataFile);
            const base = basename(file).replace(/\.js$/i, '');
            if (!labelsByKey.has(base)) labelsByKey.set(base, p);
            if (n.dataKey) {
                if (!labelsByKey.has(n.dataKey)) labelsByKey.set(n.dataKey, p);
                if (!sources.has(file)) sources.set(file, n.dataVar || n.dataKey);
            }
        }
        if (n.children) walkTree(n.children, p);
    }
}
for (const t of trees) walkTree(t, []);

// ---------- 4. 把每个 data 文件单独装进沙箱，取那个变量 ----------
function loadDataFile(file, key) {
    const src = readFileSync(file, 'utf8');
    // 只替换**第一条**顶层 const/let/var 声明，其余原样（数据文件都是单变量字面量）
    const m = src.match(/^(?:\uFEFF)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/m);
    if (!m) throw new Error('找不到顶层声明: ' + file);
    const transformed = 'globalThis.__data =' + src.slice(m.index + m[0].length);
    const ctx = { globalThis: {}, window: {}, console: { log() { }, warn() { }, error() { } } };
    vm.runInNewContext(transformed, ctx, { timeout: 20000 });
    return ctx.globalThis.__data;
}

const index = new Map();   // copyId → { copy, catPath, seriesName, varietyName }
let loadedFiles = 0;
for (const [file, key] of sources) {
    let data;
    try { data = loadDataFile(file, key); } catch (e) { console.warn('读取失败:', file, e.message); continue; }
    loadedFiles++;
    if (!data || !data.series) continue;
    const catPath = labelsByKey.get(key) || labelsByKey.get(basename(file).replace(/\.js$/i, '')) || [];
    for (const series of data.series) {
        const groups = series.varieties
            ? series.varieties.map(v => ({ list: v.copies || [], varietyName: v.varietyName || '' }))
            : [{ list: series.copies || [], varietyName: '' }];
        for (const g of groups) for (const c of g.list) {
            if (!c || c.copyId == null) continue;
            const id = String(c.copyId);
            if (!index.has(id)) {
                index.set(id, { copy: c, catPath, seriesName: series.seriesName || '', varietyName: g.varietyName || '' });
            }
        }
    }
}

// ---------- 5. 图注（与 home.js captionOf 同一套）----------
function captionOf(it) {
    if (!it) return '';
    const cp = it.copy || {};
    const parts = [];
    const path = it.catPath || [];
    if (path[0]) parts.push(path[0]);
    const y = parseInt(String(cp.year || '').replace(/[^0-9]/g, ''), 10);
    if (y > 1000) parts.push(y + '年');
    function pushTopic(name) {
        const s = String(name || '').trim();
        if (!s) return;
        if (/^\d{3,4}\s*年?$/.test(s)) return;
        parts.push(s);
    }
    if (path[1]) pushTopic(path[1]);
    for (let i = 2; i < path.length; i++) pushTopic(path[i]);
    if (it.seriesName) parts.push(String(it.seriesName));
    if (it.varietyName) parts.push(String(it.varietyName));
    return parts.filter(Boolean).join(' ');
}

// ---------- 6. 拼展示数据 ----------
const missing = [];
const display = {};
for (const id of featuredIds) {
    const hit = index.get(id);
    const img = hit && hit.copy ? (hit.copy.img1 || hit.copy.img2 || '') : '';
    if (!img) { missing.push(id); continue; }
    display[id] = {
        img,
        img2: hit.copy.img2 || img,
        caption: captionOf(hit)
    };
}

function urlOrId(v) {
    const s = String(v || '');
    if (/^(https?:)?\//.test(s) || /\.(jpe?g|png|webp)$/i.test(s)) return s;   // 已经是 URL/路径
    const hit = index.get(s);
    return hit && hit.copy ? (hit.copy.img1 || hit.copy.img2 || '') : '';
}
const plateDisplay = { notes: [], coins: [] };
for (const mode of ['notes', 'coins']) {
    const seen = new Set();
    for (const v of (plateIds[mode] || [])) {
        const u = urlOrId(v);
        if (!u || seen.has(u)) continue;
        seen.add(u);
        plateDisplay[mode].push(u);
    }
}

// ---------- 7. 落盘 ----------
const outLines = [];
outLines.push('// 自动生成，别手改 —— node collection/tools/build-featured-display.mjs');
outLines.push('//');
outLines.push('// 封面用的静态展示数据（图片 URL + 图注）。为什么要它见脚本里的注释：');
outLines.push('// 分享模式会按范围裁剪 data 文件，封面靠这份文件才能把精选/图版完整展示给所有人。');
outLines.push('// 改了 featured.js 的 FEATURED_COPY_IDS / HOME_PLATE_IMAGES 之后重跑生成脚本。');
outLines.push('window.FEATURED_DISPLAY = {');
const ids = Object.keys(display);
ids.forEach((id, i) => {
    const d = display[id];
    outLines.push('    ' + JSON.stringify(id) + ': { img: ' + JSON.stringify(d.img)
        + ', img2: ' + JSON.stringify(d.img2)
        + ', caption: ' + JSON.stringify(d.caption) + ' }' + (i === ids.length - 1 ? '' : ','));
});
outLines.push('};');
outLines.push('');
outLines.push('window.HOME_PLATE_DISPLAY = ' + JSON.stringify(plateDisplay, null, 4) + ';');
outLines.push('');

const outFile = join(COLLECTION, 'featured-display.js');
writeFileSync(outFile, outLines.join('\n'), 'utf8');

console.log('读取数据文件:', loadedFiles, '/', sources.size);
console.log('精选条目:', Object.keys(display).length, '/', featuredIds.length);
if (missing.length) console.log('取不到（数据里没有/没图）:', missing.join(', '));
console.log('图版候选: notes', plateDisplay.notes.length, 'coins', plateDisplay.coins.length);
console.log('已写入:', outFile);
