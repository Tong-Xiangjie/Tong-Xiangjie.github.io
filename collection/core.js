// ==================== core.js ====================
// 常量定义
const MODE = { NOTES: 'notes', COINS: 'coins', SPECIAL: 'special', ARTICLES: 'articles', SETTINGS: 'settings' };
const VIEW = { OVERVIEW: 'overview', CATEGORY: 'category', SEARCH: 'search', LIST: 'list', READER: 'reader' };
const SEARCH_TYPE = { ALL: 'all', NAME: 'name', VERSION: 'version', YEAR: 'year', AGENCY: 'agency', KRAUSE: 'krause', COPYID: 'copyid' };
const SEARCH_MODE = { CLICK: 'click', REALTIME: 'realtime' };
// ★ 目录编号前缀归一化。
//   实测各数据文件 catalogNumber/krause 的原始形态只有三类：
//     ① 纯编号（324 条，如 "41a" / "130"）——不带前缀
//     ② "KM# 130"（5 条，克劳斯硬币目录）——目录名 + '#' + 空格
//     ③ "Sun-J2a1"（1 条）——"Sun" 是**编号本身的一部分**，不是可省的前缀
//         （下方 formatCatalogNumber 也专门用 /^sun[-#]/i 保留它，可互相印证）
//   以前只把 'Pick# ' 当特例剥掉，于是 ② 搜不到（审查报告 B3）。
//   ★ 刻意**不**把 sun / 裸 krause 当作前缀：那会把 ③ 剥成 "J2a1"，造成真实回归。
const CATALOG_PREFIX_RE = /^(?:pick|km)\s*[-#]\s*/i;

// 搜索用字符串归一化：NFKC（全角→半角，ＫＭ＃→KM#）→ 去掉所有空白 → 小写。
// 这样 'KM# 130' / 'KM#130' / 'ＫＭ＃130' 会被视为同一个串。
//
// ★ 但 NFKC 会把罗马数字（U+2160–U+2188 那一带）"兼容分解"成 ASCII 字母：
//   Ⅰ→I、Ⅱ→II、Ⅲ→III、Ⅶ→VII、ⅩⅦ→XVII。对搜索来说这是**错的**：
//   实测数据里 rmb2.js 的冠字号有 'ⅦⅡⅡ' / 'ⅠⅡⅡ' / 'ⅡⅠⅡ'，rmb5.js 有 'IO88888767'，
//   折叠之后 'ⅢⅡⅠ' 变成 6 个 I，于是能命中 'ⅠⅡⅢ'、甚至 'ⅦⅡⅡ'；
//   搜 'ⅠO888' 会命中 IO88888767。可这些本来就是不同的冠字号，必须区分开（用户实测报告）。
//   NFKC 本身是刚需（全角/半角必须等价、大小写不敏感也靠它），所以只把这一段"保出来"：
//   先换成私用区码位（NFKC 不动私用区），归一化完再换回去。
const COMPAT_KEEP_FIRST = 0x2160, COMPAT_KEEP_LAST = 0x2188;
const COMPAT_PUA_FIRST = 0xE000;
const COMPAT_PUA_RE = /[\uE000-\uE028]/g;                 // 41 个码位（0x2188-0x2160+1）
// 保护 → NFKC → 还原。数据里如果本来就带这段私用区字符（极罕见），就整体走老路，
// 免得把人家原本的字符换坏 —— 宁可那里维持旧行为，也不制造新的错配。
function foldCompat(v) {
    const s = String(v);
    if (COMPAT_PUA_RE.test(s)) return s.normalize('NFKC');
    return s
        .replace(/[\u2160-\u2188]/g, c => String.fromCharCode(COMPAT_PUA_FIRST + c.charCodeAt(0) - COMPAT_KEEP_FIRST))
        .normalize('NFKC')
        .replace(COMPAT_PUA_RE, c => String.fromCharCode(COMPAT_KEEP_FIRST + c.charCodeAt(0) - COMPAT_PUA_FIRST));
}
function normalizeForSearch(v) {
    if (v === undefined || v === null) return '';
    return foldCompat(v).replace(/[\s\u3000\u00a0]+/g, '').toLowerCase();
}

// 剥掉目录编号前缀（不区分大小写、不区分空白与全角）
function stripCatalogPrefix(v) {
    if (v === undefined || v === null) return '';
    return foldCompat(v).replace(CATALOG_PREFIX_RE, '');
}

// ========== 目录编号格式化（统一规则） ==========
function formatCatalogNumber(num) {
    if (!num) return '';
    const s = String(num).trim();
    if (/unlisted/i.test(s)) return '';
    if (s.includes('#') || /^sun[-#]/i.test(s)) return s;
    return 'Pick# ' + s;
}

// ========== 图片路径处理 ==========
// ★ 图片已不再走 jsDelivr。本仓库体积远超 jsDelivr 的 50MB 包上限：
//   data.jsdelivr.com 对 @main 返回 403 "Package size exceeded the configured limit of 50 MB"，
//   于是 jsDelivr 把所有请求 302 到 raw.githubusercontent.com（非 CDN、严格限流、国内很慢）。
//   现改为与站点同源的 GitHub Pages 直出 —— 图片本就在仓库里、也早已被 Pages 发布。
//   数据文件里存的是完整站点 URL（https://tong-xiangjie.github.io/...），
//   所以 getImageUrl 通常原样返回；下面的相对路径分支仅作兼容。
const SITE_BASE = 'https://tong-xiangjie.github.io/';
const IMAGE_BASE = SITE_BASE + 'notecollection/image/';

// ★ 坏文件名占位符：数据里有一批"文件名是空的"引用 —— URL 前缀齐全、但文件名只有
//   -1 / -2 这种编号，磁盘上当然不存在，照直去请求必然 404。
//   实测 42 处（rmb3.js 30、rmb2.js 4、hk_gov.js 4、brick_label.js 4）。
//   这些已经在数据里统一改成裸写法 "-1.jpg"/"-2.jpg"（原来写的是带完整站点 URL 的形式），
//   但这里仍保留渲染层归一化：以后录数据再犯同样的错（又写成完整 URL、写进别的字段、
//   编号换了花样）也不会破图，而且不会再往 failedImages 里灌 404
//   → 顶部「图片加载失败」角标不会一直挂着。
//   归一化后的调用方直接走"无图"分支：分类卡片显示「暂无图片」+ 自绘古钱币占位，
//   概览/时间轴显示「暂无图片」。
//   注：改成裸写法后，check-data.mjs 的"文件名是空的（形如 目录/-1.jpg）"清单就查不到
//   它们了（那份"待补清单"一并消失 —— 这正是当初写成完整 URL 形式的唯一作用）。
//   ★ 还有一种写法长得像 "{copyId}-1.jpg"（例如 rmb3 里的 0-1.jpg / 0-2.jpg），语义上
//   同样是"这条还没有图"，但它**不能**按文件名形状来判：磁盘上现有 82 张真图就是
//   这个形状（722-1.jpg、26279291-1.jpg、1-1.jpg…），按形状判会把真图误显示成古钱币。
//   这类只走运行时那条路：照常请求 → 404 → 降级成占位（img.img-failed），
//   好处是图补上之后，点顶部「图片加载失败」重试一次就能自己显出来。
const PLACEHOLDER_IMG_RE = /^-\d+\.[a-z0-9]+$/i;

function getImageUrl(path, subDir = 'comm') {
    if (!path) return '';
    // ★ 占位符判定必须放在最前面 —— 数据里的 img1/img2 写的是**完整绝对 URL**
    //   （如 https://tong-xiangjie.github.io/notecollection/image/rmb3/-1.jpg），
    //   放在 http:// 分支之后就永远走不到了。这里只看 basename，所以对
    //   722-1.jpg / 1943-10-17-1.jpg 这类正常带连字符的文件名不会误判。
    if (PLACEHOLDER_IMG_RE.test(path.substring(path.lastIndexOf('/') + 1))) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) {
        return path;
    }
    if (path.startsWith('/')) {
        return path;                       // 根绝对路径：同源直出
    }
    let relative = path;
    if (relative.startsWith('image/')) {
        relative = relative.substring(6);
    }
    if (relative.includes('/')) {
        return IMAGE_BASE + relative;
    }
    return IMAGE_BASE + subDir + '/' + relative;
}

// ========== 缩略图路径处理 ==========
// 缩略图与原图同构，放在图片根目录的 thumb/ 子目录下，且统一为 .jpg：
//   原图   <图片根目录>/<相对路径>.<ext>
//   缩略图 <图片根目录>/thumb/<相对路径>.jpg
// 由 tools/make-thumbs.ps1 生成（宽度 320px / JPEG q80，实测约 13KB/张）。
// 映射不上的一律回退原图，因此漏生成只会多耗流量，不会导致图片显示不出来。
const IMAGE_ROOT_RE = /^(?:https?:\/\/tong-xiangjie\.github\.io)?\/(notecollection\/image|coincollection\/image|funcollection\/[^/]+\/images)\/(.+)$/i;

function getThumbUrl(path, subDir = 'comm') {
    const full = getImageUrl(path, subDir);
    if (!full) return '';
    const m = full.match(IMAGE_ROOT_RE);
    if (!m) return full;                       // 未知目录 / 外部 URL → 回退原图
    const rel = m[2];
    if (/\.svg$/i.test(rel)) return full;      // 矢量图不做缩略图
    const slash = rel.lastIndexOf('/');
    const dir = slash >= 0 ? rel.substring(0, slash + 1) : '';
    const name = slash >= 0 ? rel.substring(slash + 1) : rel;
    const stem = name.replace(/\.[^./]+$/, '');
    return SITE_BASE + m[1] + '/thumb/' + dir + stem + '.jpg';
}

// ★ 判断两个图片地址是不是**同一张图**（忽略查询串 / 锚点）。
//   为什么必须忽略查询串：图片重试（retryFailedImages）会把真实地址后面拼一个
//   `?retry=<时间戳+随机串>` 再请求一次，加载成功后元素的 src 就永久带着这个尾巴；
//   而所有 `openModal(...)` 的调用点传进来的都是**数据里的裸地址**。
//   于是"用户点右下角刷新刷回来的这张图"和"数据里那张图"在做 `===` 比较时被判成
//   两张不同的图，飞入动画的 canFly 判据因此不成立、整段生长动画被跳过，
//   退化成蒙版淡入 —— 就是用户报的
//   「假如图片一开始没有加载出来，然后通过右下角的刷新刷出来了，这时点开刚加载出来的
//     图片变成大图的动画会消失，退化为淡入」。
//   去查询串的写法与 imgFallback() 里那条 `cur.split('?')[0] !== nextUrl` 保持一致：
//   本仓库的图片地址就是文件路径，唯一的查询串来源就是重试标记。
function sameImageUrl(a, b) {
    const cut = u => String(u || '').split('#')[0].split('?')[0];
    const x = cut(a), y = cut(b);
    return !!x && x === y;
}

// 属性值转义：URL 直接拼进 src="..." 时，引号会截断属性
function escapeAttr(url) {
    if (!url) return '';
    return String(url)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '%22')
        .replace(/'/g, '%27');
}

// ========== 缺图占位 ==========
// 占位图形是自绘的古钱币（collection/img-placeholder.svg），但**不是**当图片塞进 src：
// 那张 SVG 在 CSS 里当蒙版（mask-image）用，颜色来自主题变量，所以深浅主题自动适配
// （对照 <img src> / background-image 都拿不到 currentColor 这件事）。
// 元素这边只需要变成一个"透明的、已加载的"图片：不留浏览器碎图标，
// 也不遮挡底下由 CSS 画出来的钱币；降级态用 .img-failed 这个类标记。
// ★ 这个透明图必须**自带尺寸**，不能再用 1×1。
//   原先用的是 1×1 透明 GIF，于是凡是"靠图片自身尺寸撑开"的 <img> 在降级后都会塌：
//     · 专题大图弹窗（special.js 那张 width:auto + max-height:100%）塌成 1×1 —— 古钱币完全看不见；
//     · 详细信息卡片的 .info-lightbox-imgs img（width:48% + height:auto）塌成一条 1px 细缝；
//     · 八面图 .octo-face img（width:100% + height:auto）与文章正文图同理。
//   有固定尺寸的地方（.copy-thumb 56×40、.mini-thumb 36×26、.timeline-img 80×60 等）
//   大小由 CSS 说了算，与图片固有尺寸无关，所以换成 160×160 不会顶坏任何排版。
const TRANSPARENT_PIXEL = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22160%22%3E%3C/svg%3E';

// 图片兜底链的最后一档：缩略图 → 原图 → 占位（.img-failed + 透明图）。
// ★ 为什么占位时必须记下真实地址、并让元素继续留在 failedImages 里：
//   顶部「重新加载」按钮（retryFailedImages）是按元素的 src 重新请求的，
//   若把 src 换成占位图就不再改回来，重试只会一遍遍请求占位图，真图永远回不来。
//   用户明确要求"缺的地方要可以重新加载"，所以真实地址存进 data-retry-src；
//   重试成功后由 load 监听器把它连同 .img-failed 一起清掉。
function imgFallback(el, nextUrl) {
    if (!el || el.tagName !== 'IMG') return;
    const cur = el.getAttribute('src') || '';
    if (cur === TRANSPARENT_PIXEL) return;                // 已经处在占位态，不再套娃
    // 第一档：缩略图挂了 → 试原图（去查询串比较，重试时 src 会带 ?retry=...）
    if (nextUrl && cur.split('?')[0] !== nextUrl) {
        el.src = nextUrl;
        return;
    }
    // 第二档：占位。保留真实地址与 alt，随时可还原（重试再次失败也走这里）
    el.dataset.retrySrc = cur.split('?')[0] || el.dataset.retrySrc || nextUrl || '';
    if (el.alt) el.dataset.retryAlt = el.alt;
    el.alt = '';
    el.classList.add('img-failed');
    el.src = TRANSPARENT_PIXEL;
    if (typeof failedImages !== 'undefined' && failedImages) {
        failedImages.add(el);
        updateRetryFab();
    }
}

// 缩略图加载失败时的兜底：返回可直接拼进 <img ...> 的 onerror 属性片段。
// ★ 无论有没有"原图"这一档都要接上 —— 原图自己也会 404（数据里确实有这样的条目），
//   那种情况也必须能落到占位图，否则就是浏览器碎图标。
function thumbFallbackAttr(originalUrl) {
    return ` onerror="imgFallback(this, '${escapeAttr(originalUrl || '')}')"`;
}

// ========== 网格图片源：缩略图 / 原图可切换 ==========
// 默认用缩略图。冷启动时一个板块的原图合计可达 98MB（缩略图约 1.4MB，约 70 倍），
// 而且原图要解码进 36×26 / 56×40 这种小格子，手机上很浪费。
// 但 Service Worker 会把浏览过的图都缓存下来（stale-while-revalidate），缓存热了
// 之后两者一样快 —— 想在缓存热的时候要更清晰的画质，就在设置里打开这个开关。
const GRID_ORIGINAL_KEY = 'collection-grid-original';

function gridUseOriginal() {
    try { return localStorage.getItem(GRID_ORIGINAL_KEY) === '1'; } catch (e) { return false; }
}

function setGridUseOriginal(on) {
    try { localStorage.setItem(GRID_ORIGINAL_KEY, on ? '1' : '0'); } catch (e) {}
}

// ========== 封面轮播偏好（「我的」→ 封面轮播）==========
// 默认：自动播放开、停留 5 秒（与主页原有口径一致）。
// 关掉后封面停在当前这张，左右箭头仍可手动切换；进度条隐藏。
// 停留时长是连续可调的：2.0–10.0 秒（0.1 秒一档），存毫秒。
const HOME_CAROUSEL_KEY = 'collection-home-carousel';
const HOME_DWELL_KEY = 'collection-home-dwell';
const HOME_DWELL_MIN = 2000;
const HOME_DWELL_MAX = 10000;

function homeCarouselOn() {
    try { return localStorage.getItem(HOME_CAROUSEL_KEY) !== '0'; } catch (e) { return true; }
}

function setHomeCarouselOn(on) {
    try { localStorage.setItem(HOME_CAROUSEL_KEY, on ? '1' : '0'); } catch (e) {}
}

function homeCarouselDwell() {
    var ms = 0;
    try { ms = parseInt(localStorage.getItem(HOME_DWELL_KEY), 10); } catch (e) {}
    // 越界/脏数据回落到默认 5s（老的 3/5/8s 预设仍落在区间内，无需迁移）
    if (!(ms >= HOME_DWELL_MIN && ms <= HOME_DWELL_MAX)) ms = 5000;
    return Math.round(ms / 100) * 100;
}

function setHomeCarouselDwell(ms) {
    var n = parseInt(ms, 10);
    if (!(n >= HOME_DWELL_MIN && n <= HOME_DWELL_MAX)) n = 5000;
    n = Math.round(n / 100) * 100;
    try { localStorage.setItem(HOME_DWELL_KEY, String(n)); } catch (e) {}
}

// 网格 / 列表里的所有图片位统一走这里。
// 返回 { src, fallback }：fallback 交给 thumbFallbackAttr()，用原图时为空
// （原图都加载不出来，缩略图更不可能有 —— 缩略图就是从原图生成的）。
function gridImg(path, subDir = 'comm') {
    const full = getImageUrl(path, subDir);
    if (!full) return { src: '', fallback: '' };
    if (gridUseOriginal()) return { src: full, fallback: '' };
    const thumb = getThumbUrl(path, subDir) || full;
    return { src: thumb, fallback: thumb === full ? '' : full };
}
// =========================================================

// ========== 动效偏好 ==========
// 尊重系统的"减少动态效果"设置：动画与平滑滚动都应能关闭。
function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// 平滑滚动（reduced-motion 时改为瞬时跳转）
// ★ 保留：跳转到搜索结果时用它把目标手风琴滚到视野中央
//   （此前它一度是"零调用"的死代码，现已接入 navigateToCopy）
function scrollIntoViewSmooth(el, block) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: block || 'center'
    });
}

// 关闭弹层时先淡出再移除（专题灯箱、详细信息卡片都用它）。
// 原来这些地方是直接 overlay.remove()，蒙版会"啪"地一下消失。
function fadeOutAndRemove(el, ms) {
    if (!el || !el.parentNode) return false;
    if (el._fadeTimer) clearTimeout(el._fadeTimer);
    el.classList.add('lightbox-hide');
    const delay = prefersReducedMotion() ? 0 : (ms || 260);
    el._fadeTimer = setTimeout(function() {
        el._fadeTimer = null;
        if (el.parentNode) el.remove();
    }, delay + 40);
    return true;
}

// 精确高度的手风琴展开 / 收起。
// 为什么不用 CSS 里写死的 max-height：浏览器按时间线性插值 max-height，而元素实际
// 可视高度 = min(内容高度, 插值)。于是短面板几十毫秒就展完、剩下的时间全在空跑
// （观感是"啪一下弹开然后静止"），长面板则"冲得飞快然后戛然而止"。
// 这里先量出内容真实高度再过渡，动画速度就与内容长度无关；过渡结束后把高度限制
// 解除为 none，这样图片后加载导致的内容增长不会被裁掉。
function animateAccordion(el, open) {
    if (!el) return;
    clearTimeout(el._accTimer);
    const reduced = prefersReducedMotion();
    if (open) {
        const h = el.scrollHeight;
        el.style.maxHeight = h + 'px';
        el.classList.add('open');
        // ★ 兜底：scrollHeight 量到 0 说明此刻量不出内容高度（元素或其祖先尚未完成布局，
        //   例如刚 display 出来的容器、图片还没撑开）。若照原样把 max-height 钉成 0px，
        //   就会出现「三角形转了、系列体一点没长开」——用户看到的就是点了没反应。
        //   这时直接解除高度限制，宁可没有过渡动画，也不能让它停在 0。
        if (reduced || h === 0) { el.style.maxHeight = 'none'; return; }
        el._accTimer = setTimeout(function() {
            if (el.classList.contains('open')) el.style.maxHeight = 'none';
        }, 280);
    } else {
        el.style.maxHeight = el.scrollHeight + 'px';
        void el.offsetHeight;          // 先把当前高度固定下来，作为过渡起点
        el.classList.remove('open');
        el.style.maxHeight = '';       // 交回 CSS 的 max-height: 0
    }
}

// ========== 全局状态 ==========
let currentMode = MODE.NOTES;
let currentCategoryId = null;
let currentSubId = null;
let currentView = VIEW.OVERVIEW;
let currentSearchKeyword = '';
let currentSearchType = SEARCH_TYPE.ALL;
let isSettingsMode = false;
let settingsReturnState = null;
let isSidebarCollapsed = false;
let settingsPageCache = null;
let isArticlePreloading = false;

let selectedSpecial = null;
let specialPageCaches = {};
let specialCategoryTree = null;

let ratingMode = MODE.NOTES;

// ★ 「待展开条目」：从概览/搜索结果跳进分类页时，目标系列与品种应当在**渲染的那一刻**
//   就带 open 类和 max-height，而不是渲染完再靠 setTimeout 去 DOM 里找节点补开。
//   原因：后者是一条异步链（waitFor → 取节点 → toggleSeries → animateAccordion），
//   任何一环落空（节点还没生成、活动容器漂移、这次渲染的目标分类与作用域不一致）
//   都会静默失败 —— 表现就是用户报的"概览跳转点不开"，且不报错、无法排查。
//   改成渲染时生成后：展开与否是渲染的**输入**，不再依赖查找结果。
//   catId 参与匹配（取 currentSubId || currentCategoryId），确保这份待展开状态
//   确实属于正在渲染的那个分类，切分类时不会误展同序号系列。
let pendingReveal = null;   // { catId, sIdx, vIdx, cIdx }

// ★ 「展开状态」（用于把展开的手风琴编码进地址栏，让分类页的链接精确还原）。
//   与 pendingReveal 的区别很重要：
//     · pendingReveal 是**一次性指令** —— 渲染时消费掉立刻置 null，只负责"这次要展什么"；
//     · 下面这几个是**持续状态** —— 反映"用户此刻展开了哪些系列/品种"，
//       buildRoute() 要靠它生成 #notes/rmb3/s1,3/v1.0,3.2 这种精确链接。
//
//   ★ 用**列表**而不是单个值：手风琴本来就允许同时展开多个，地址栏只记一条的话，
//     用户展开了 3 个系列、分享出去只剩最上面那个（实测报告的问题）。
//     （命名里的 focus* 是历史遗留，实际语义是"已展开集合"。）
//
//   ★ 为什么 scope 要分成两个变量（这是踩过的坑）：
//     focusOwner —— 下面这些序号**属于哪个分类**（buildRoute 校验它）。
//     focusScope —— 最近一次写入的容器作用域（与 owner 分开，避免渲染时序污染）。
//   二者在稳定状态下相等，但**渲染分类页的那一刻会短暂不等**：
//   renderSeriesList() 会把 focusScope 写成新分类的 scope，而序号还是旧分类的。
//   如果只用一个变量同时表达"归属"和"当前"，这个瞬间就会把旧分类的序号
//   当成新分类的写进 URL（实测：从 rmb3 切到纪念钞 → #notes/commemorative/s1/v0）。
//   拆开之后，"归属校验"只看 focusOwner，与渲染时机的先后无关。
let focusOwner = null;      // 序号所属分类的作用域；null 表示"序号不可信"
let focusScope = null;      // 最近写入的作用域（= getCategoryScope()）
let focusSeries = [];       // 已展开的系列 si 列表（升序）
// 已展开的品种，扁平化为 "si.vi" 字符串列表（如 ['1.0','3.2']）。
// ★ 扁平化是有意的：buildRoute 要写成 v1.0,3.2 这种紧凑形式，
//   解析回来也是一层数组；如果用 [{si,vi}] 则处处要拆装，反而容易错。
let focusVariety = [];

let modeStates = {
    notes: {
        currentCategoryId: null, currentSubId: null, currentView: VIEW.OVERVIEW,
        currentSearchKeyword: '', currentSearchType: SEARCH_TYPE.ALL,
        searchMode: SEARCH_MODE.REALTIME, isSidebarCollapsed: false,
        expandedSeries: [], expandedVarieties: [],
        focusOwner: null, focusScope: null, focusSeries: [], focusVariety: [],
        overviewScrollY: 0, categoryScrollY: 0, searchScrollY: 0
    },
    coins: {
        currentCategoryId: null, currentSubId: null, currentView: VIEW.OVERVIEW,
        currentSearchKeyword: '', currentSearchType: SEARCH_TYPE.ALL,
        searchMode: SEARCH_MODE.REALTIME, isSidebarCollapsed: false,
        expandedSeries: [], expandedVarieties: [],
        focusOwner: null, focusScope: null, focusSeries: [], focusVariety: [],
        overviewScrollY: 0, categoryScrollY: 0, searchScrollY: 0
    }
};

let articleState = {
    currentView: VIEW.LIST,
    currentCategory: 'all',
    currentIndex: -1,
    searchKeyword: '',
    listScrollY: 0,
    readerScrollY: 0
};

// ==================== 板块注册表（mode registry）====================
//
// ★ 要加分类 / 专题 / tab / 图片动画？先看 collection/ARCHITECTURE-modes.md，
//   那份文档按"你要加什么"给了逐步步骤和需要跑的验证命令。
//
// ★ 存在的理由：以前"一个板块是什么"这件事散在 9 个文件、53 处
//   `currentMode === MODE.xxx` 的判断里 —— 加一个新 tab（比如将来的邮票）
//   要同时改 core.js / tab-switcher.js / router.js / search.js / overview.js
//   好几个文件、八九处分支，漏掉任何一处都会出现"能进去但搜索没反应"
//   "标签写错板块名""地址栏还原不了"这类半坏状态。
//   现在把这些差异集中到这一张表：新增板块 = 加一条注册表条目 + 一个渲染函数。
//
// ★ 每一项的字段（全部可选，缺失时走安全默认值）：
//     kind       'collection'（纸币/硬币这种"分类树+取数+搜索"的板块）
//                | 'special' | 'articles' | 'settings'，供 tab 分派与搜索三态判断用
//     urlSegment 地址栏里的板块标识段（#notes/rmb/rmb3 里的 "notes"）。
//                路由的"段名 → 板块"解析由它驱动，所以新板块只要写这一个字段，
//                深链接就能用，不用回 router.js 加 if。
//     tabAction  'collection' | 'articles' | 'special'，tab-switcher 据此决定
//                "点这个 tab 该走哪套进入流程"。**新增板块只要在这里写对这一个词，
//                就不用回 tab-switcher.js 加分支**（原来那里写的是
//                `target === MODE.NOTES || target === MODE.COINS` 这种穷举）
//     label      这个板块的中文名，用 modeLabel() 取。所有界面文案都从这儿出，
//                不再写 `currentMode === MODE.NOTES ? '纸币' : '硬币'` 这种二元假设
//                （那种写法一旦有第三个板块就会显示错名字）
//     tree       分类树（函数形式 → 惰性求值，避免加载顺序问题）
//     allDataKeys 该板块的全部 dataKey（函数形式）
//     map        全局数据表名（DATA_MAP / COIN_DATA_MAP / FUN_DATA_MAP）
//     containerKey 函数，返回该板块当前应显示的滚动容器 key
//     search     搜索能力三态：'full'（有完整搜索）| 'own'（自己一套搜索）
//                | 'none'（没搜索）。搜索框占位文案、下拉框显隐都由它决定
//     searchUi   函数（可选）。有它就用它来配置搜索栏（文章板块的切换按钮
//                文案与提示语和纸币/硬币不同，所以单独提供）；
//                没有它就按 search 走默认：'full' → 通用搜索栏，'none' → 只给占位文字
//     searcher   'collection' | 'articles'（点搜索按钮时该走哪套实现）
//
// ★ 为什么 tree/map 用函数而不是直接写变量：core.js 在 coin-config.js 之前加载，
//   直接写 `coinCategoryTree` 会在加载期抛 ReferenceError。函数惰性求值天然避开。
const MODE_REGISTRY = {
    [MODE.NOTES]: {
        kind: 'collection',
        label: '纸币',
        tree: function () { return typeof categoryTree !== 'undefined' ? categoryTree : null; },
        allDataKeys: function () { return typeof allDataKeys !== 'undefined' ? allDataKeys : []; },
        map: 'DATA_MAP',
        urlSegment: 'notes',
        containerKey: function () {
            if (currentView === VIEW.SEARCH) return 'notes_search';
            if (currentView === VIEW.CATEGORY) {
                return 'notes_category_' + String(currentSubId || currentCategoryId || 'overview').replace(/[^a-zA-Z0-9_\-]/g, '_');
            }
            return 'notes_overview';
        },
        search: 'full',
        searcher: 'collection',
        tabAction: 'collection'
    },
    [MODE.COINS]: {
        kind: 'collection',
        label: '硬币',
        tree: function () { return typeof coinCategoryTree !== 'undefined' ? coinCategoryTree : null; },
        allDataKeys: function () { return typeof coinAllDataKeys !== 'undefined' ? coinAllDataKeys : []; },
        map: 'COIN_DATA_MAP',
        urlSegment: 'coins',
        containerKey: function () {
            if (currentView === VIEW.SEARCH) return 'coins_search';
            if (currentView === VIEW.CATEGORY) {
                return 'coins_category_' + String(currentCategoryId || 'overview').replace(/[^a-zA-Z0-9_\-]/g, '_');
            }
            return 'coins_overview';
        },
        search: 'full',
        searcher: 'collection',
        tabAction: 'collection'
    },
    [MODE.SPECIAL]: {
        kind: 'special',
        label: '专题',
        tree: function () { return specialCategoryTree; },
        allDataKeys: function () {
            const configs = (typeof getSpecialConfigs === 'function') ? getSpecialConfigs() : [];
            return configs.map(function (c) { return c.dataKey; }).filter(Boolean);
        },
        map: 'FUN_DATA_MAP',
        urlSegment: 'special',
        containerKey: function () { return 'special_container'; },
        search: 'none',
        searcher: null,
        tabAction: 'special'
    },
    [MODE.ARTICLES]: {
        kind: 'articles',
        label: '文章',
        tree: null,
        allDataKeys: function () { return []; },
        map: null,
        containerKey: function () {
            if (currentArticleView === VIEW.READER && currentArticleIndex >= 0) {
                return 'articles_reader_' + currentArticleIndex;
            }
            return 'articles_list';
        },
        search: 'own',
        searcher: 'articles',
        tabAction: 'articles',
        urlSegment: 'articles',
        // 文章板块的搜索栏与纸币/硬币不同：一个"标/全"按钮在标题搜索与全文索引之间切，
        // 所以整段交给它自己配置（文案与 search.js 里原实现逐字一致）。
        searchUi: function (ui) {
            const titleMode = (typeof articleSearchMode !== 'undefined' && articleSearchMode === 'title');
            ui.placeholder = '在您选定的范围内查找文章';
            // ★ 必须为 true：文章板块要**藏掉**那个"全字段搜索"下拉框。
            //   原实现是 `select.classList.add('hidden')`；重构时误写成 false，
            //   结果文章页左上角多出一个"全字段搜索"选择框（用户报的回归）。
            //   这里保留原语义，别改成 false。
            ui.selectHidden = true;
            ui.toggleHidden = false;
            ui.toggleText = titleMode ? '标' : '全';
            ui.toggleTitle = titleMode ? '现在是按标题找，点“标”字能切到全文索引' : '现在是全文索引，点“全”字能切回按标题找';
            // ★ 提示文字的唯一来源在 article.js 的 articleSearchTip() ——
            //   preloadAllArticles() 里有「全文加载中/已就绪」两种文案，也走它。
            ui.tip = (typeof articleSearchTip === 'function')
                ? articleSearchTip()
                : ('现在是按标题找（边打边搜），点“标”字能切到全文索引');
        }
    },
    [MODE.SETTINGS]: {
        kind: 'settings',
        label: '我的',
        tree: null,
        allDataKeys: function () { return []; },
        map: null,
        urlSegment: 'settings',
        // 设置页不是"一个板块"：它是盖在任意板块之上的浮层，走哪个容器由当前板块决定。
        // 这个函数只是兜底（正常路径由 getContainerKey 里的 isSettingsMode 分支先接管）。
        containerKey: function () { return 'settings_container'; },
        search: 'none',
        searcher: null
    }
};

// 取某个板块的注册信息；moduleOrMode 省略时取当前板块。
// 未注册的板块返回 null —— 调用方自己决定怎么退化（**绝不**默认成硬币，
// 那样新板块会被静默当成硬币板块，正是旧代码 `=== NOTES ? a : b` 的坑）。
function getModeDef(mode) {
    const key = (mode === undefined || mode === null) ? currentMode : mode;
    return MODE_REGISTRY[key] || null;
}

// 板块中文名。界面文案统一走这里，不再用二元三元表达式。
// 未注册时的兜底：拿不到名字就用 mode 字符串本身（比"显示成硬币"诚实）。
function modeLabel(mode) {
    const def = getModeDef(mode);
    if (def && def.label) return def.label;
    const key = (mode === undefined || mode === null) ? currentMode : mode;
    return key || '';
}

// 是不是"分类树 + 取数 + 搜索"型的数据板块（纸币/硬币这一族）。
// ★ 用能力（kind）判断，而不是穷举 `=== MODE.NOTES || === MODE.COINS`：
//   后者在新增一个同类板块（比如将来的邮票）时，每一处都要回去补名字，
//   漏一处就出现"能看不能存状态/侧边栏不还原"这类半坏状态。
function isCollectionMode(mode) {
    const def = getModeDef(mode);
    return !!(def && def.kind === 'collection');
}

// 地址栏段名 → 板块。路由解析用它，所以新增板块不用回 router.js 加 if。
// ★ 用显式映射表而不是遍历 MODE_REGISTRY 找 urlSegment：这样"两个板块抢同一个
//   段名"是代码里一眼可见的重复 key，而不是运行时的静默覆盖。
const MODE_URL_SEGMENTS = {
    'notes': MODE.NOTES,
    'coins': MODE.COINS,
    'special': MODE.SPECIAL,
    'articles': MODE.ARTICLES,
    'settings': MODE.SETTINGS
};

// 段名没用/认不出来时返回 null（调用方决定怎么退化，**不要**默认成某个板块）
function modeFromUrlSegment(seg) {
    return MODE_URL_SEGMENTS[seg] || null;
}

// ========== 图片弹窗状态 ==========
let hammerManager = null;
let currentScale = 1, currentX = 0, currentY = 0;
let currentModalImg1 = '', currentModalImg2 = '';

// ========== 文章状态 ==========
let currentArticleView = VIEW.LIST;
let currentArticleCategory = 'all';
let currentArticleIndex = -1;
let collectedArticles = [];
let articleContentCache = {};
let articlePlainTextCache = {};
let articleSearchKeyword = '';
let articleSearchMode = 'title';
let articleCategoryTree = [];
// ★ 文章深链的稳定键表（slug → 下标）。为什么需要它见 article.js 的 articleSlugOf()：
//   深链里的"序号"是 collectedArticles 的下标，前面增删一篇会让后面所有文章的
//   分享链接指到**别的**文章；所以 URL 里改带稳定 slug，这张表把 slug 解回下标。
let articleSlugIndex = {};

// ========== 独立滚动容器系统 ==========
const viewScrollContainers = {};

function ensureViewContainer(key) {
    if (!viewScrollContainers[key]) {
        const div = document.createElement('div');
        div.className = 'view-scroll-container';
        div.id = 'view-' + key.replace(/[^a-zA-Z0-9_\-]/g, '_');
        div.style.cssText = 'height:100%;overflow-y:auto;display:none;';
        const content = document.querySelector('.content');
        if (!content) {
            console.error('Content element not found');
            return null;
        }
        content.insertBefore(div, document.getElementById('app'));
        // ★ 分类页滚动位置的采集点。
        //   为什么挂在容器上、而不是在各导航入口手动保存：导航入口散在 sidebar / overview /
        //   router / search 好几处，漏一处就变成"有时候能记住有时候不能"，极难排查。
        //   容器是唯一必经之路，挂这里一次就全覆盖。
        div.addEventListener('scroll', function () {
            // 文章板块的容器走自己那套记忆（语义见下方 articleScrollMemory）
            if (isArticleContainerKey(key)) { rememberArticleScroll(key, div); return; }
            rememberCategoryScroll(key, div);
        }, { passive: true });
        viewScrollContainers[key] = div;
    }
    return viewScrollContainers[key];
}

// ========== 概览页 / 分类页滚动位置的记忆 ==========
// 用户要求（原话）：
//   「全局和含有子类的板块的"概览页"应该保留滚动状态；全局的可以一直保留；
//     板块（例如"人民币"）的，在不切换板块浏览的前提下也应该保留，
//     切换后再次进入就是从头开始了。」
//   补充澄清（第二轮）：
//   「全局概览页滚动状态没有保存！全局是不受切换tab/小板块影响的。
//     另外，父类的滚动状态也不受切换tab影响。」
// 落实成三条规则：
//   · 全局概览（#notes / #coins，容器 notes_overview / coins_overview）：
//     滚动位置**一直**保留 —— 不受切 tab 影响，也不受进出任何分类（"小板块"）影响。
//   · 分类概览 / 分类列表（容器 notes_category_xxx）：
//     停留在该分类内浏览（含进出它的子分类、切 tab）时保留；
//     一旦进了**别的顶级分类**，再回到它就从顶部开始。
// 为什么必须单独记：视图容器虽然按分类分开（notes_category_<id>），但每次进入都要
//   重渲染 innerHTML —— 容器 scrollHeight 一归零，浏览器立刻把 scrollTop 钳到 0，
//   容器自身根本保不住位置。tab-switcher 里那条"从 modeStates 恢复 scrollY"的老路
//   只在容器**没被清空**时才走，容器一旦被清空（例如从侧边栏进过分类）就什么都不恢复。
// 记的是"容器 key → 位置"，归属则是**顶级分类 id**（currentCategoryId 在子分类里
//   指向的就是父分类），所以进出子分类不会误判成"换了板块"。
const categoryScrollMemory = { notes: {}, coins: {} };
const categoryScrollOwner = { notes: null, coins: null };

// 容器 key 前缀 → 板块。用它而不是 currentMode：scroll 事件可能在切板块的过程中
// 才派发，那时 currentMode 已经不是这个容器所属的板块了。
function modeOfContainerKey(key) {
    if (key.indexOf('notes') === 0) return 'notes';
    if (key.indexOf('coins') === 0) return 'coins';
    return null;
}

// 全局概览的容器 key（这类记忆永不作废）
function isOverviewContainerKey(key) {
    return key === 'notes_overview' || key === 'coins_overview';
}

function rememberCategoryScroll(key, el) {
    const mode = modeOfContainerKey(key);
    if (!mode || !el) return;
    // ★ 内容不足一屏（含"刚被 innerHTML='' 清空"这一瞬间）说明这是滚动被钳位，
    //   不是用户在滚动 —— 此时绝不能覆盖已记住的位置，否则每次离开都把记忆抹成 0。
    if (el.scrollHeight <= el.clientHeight + 1) return;
    categoryScrollMemory[mode][key] = el.scrollTop || 0;
}

// 进入某个顶级分类时调用：换了顶级分类 → 该板块的**分类**记忆作废
//（"切换后再次进入从头开始"）。全局概览那条必须留着 —— 用户明确要求"一直保留"。
function noteCategoryOwner(catId) {
    const mode = currentMode;
    if (!categoryScrollMemory[mode]) return;
    if (categoryScrollOwner[mode] === catId) return;
    const kept = {};
    for (const k of Object.keys(categoryScrollMemory[mode])) {
        if (isOverviewContainerKey(k)) kept[k] = categoryScrollMemory[mode][k];
    }
    categoryScrollMemory[mode] = kept;
    categoryScrollOwner[mode] = catId;
}

// 关闭板块（点已选中的分类/专题 → 回到概览）时调用：这个板块的滚动记忆就此作废，
// 下次点开从头开始。用户要求（原话）：
//   「关闭板块（如：民国纸币）后，再次点开就应该概览页从头开始，
//     现在需要点击另一个板块才会这样，否则还是原来那个滚动进度」
// 原因是原来只有 noteCategoryOwner（切换到**别的**顶级分类）才会作废记忆，
// 而"关闭"这条路径不经过它，于是记忆留了下来、再点开就还停在上次的进度上。
// 全局概览那两条照旧保留 —— 用户明确要求"全局的可以一直保留"。
function forgetCategoryScroll() {
    const mode = currentMode;
    if (!categoryScrollMemory[mode]) return;
    const kept = {};
    for (const k of Object.keys(categoryScrollMemory[mode])) {
        if (isOverviewContainerKey(k)) kept[k] = categoryScrollMemory[mode][k];
    }
    categoryScrollMemory[mode] = kept;
    // 归属清空：下次进入任何分类都会走 noteCategoryOwner 的"从头开始"分支
    categoryScrollOwner[mode] = null;
}

// 渲染完（概览页 / 分类页）调用：把记住的位置放回去。
// 返回放回去的位置（没放回则 0），供 tab-switcher 判断是否还要走老的回退路径。
function restoreCategoryScroll() {
    if (!isCollectionMode() || isSettingsMode) return 0;
    if (currentView !== VIEW.OVERVIEW && currentView !== VIEW.CATEGORY) return 0;
    const mode = currentMode;
    const key = getContainerKey();
    const y = (categoryScrollMemory[mode] || {})[key] || 0;
    if (!(y > 0)) return 0;
    const el = viewScrollContainers[key];
    if (!el) return 0;
    // 等一帧：innerHTML 刚写完，浏览器还没算完布局，此刻设 scrollTop 会被钳回 0。
    requestAnimationFrame(function () {
        if (el.scrollTop !== y) el.scrollTop = y;
    });
    return y;
}

// ========== 专题的滚动位置记忆 ==========
// 用户报的现象（原话）：「不同专题之间似乎滚动程度会相互影响？」
//
// 根因是两件事凑在一起：
//   ① MODE_REGISTRY 里 special 的 containerKey() 是**固定**的 'special_container'
//      —— 年份图鉴 / 面额大观 / 方寸山河 / 币海拾年 共用同一个滚动容器；
//      而 switchViewContainer() 是有意"不清空内容、不重置滚动"的（内容由各渲染函数自理）。
//   ② 每个专题各自的位置存在 specialPageCaches[selectedSpecial] 里，但它**只在
//      saveFullState()**（切板块、进设置页）时才写。专题之间互跳的入口
//      （侧边栏点专题名、点专题概览卡片）全是"直接覆盖 selectedSpecial"，
//      一覆盖就再也拿不到旧 key，旧位置从此没人记。
//   合起来就是：进一个从没去过的专题时，既没有记忆可还原、也没人把容器复位，
//   新专题就顶着**上一个专题**的滚动位置打开。实测：年份图鉴滚到 320px 后
//   切面额大观（首次），面额大观也从 320px 开始，且 specialPageCaches 全空。
//
// 收口成这一对：离开前 remember()，进入后 settle()。
// 注意别把"进专题"和"专题内部换筛选/换子类"混为一谈：后者不能动滚动位置
//（那条路由各渲染函数自己的缓存还原负责，见 special.js 的 rerenderTimeline）。
function rememberSpecialScroll() {
    if (currentMode !== MODE.SPECIAL || isSettingsMode) return;
    // ★ 必须复用 saveFullState()：它里面本来就是"按 selectedSpecial 归档"的那份实现
    //   （专题存 scrollY+currentSubId、地图只存 currentSubId、没选专题就存 __overview__），
    //   在这里再写一遍等于多一份会漂移的实现。
    //   ★ 也只能在改 selectedSpecial **之前**调用 —— 它就是靠这个变量认路的。
    saveFullState();
}

// 读回"上次离开这个专题时停在哪个子类 / 哪个省"。
//
// ★ 这个"读出口"是补上来的：写入口（saveFullState 的 SPECIAL 分支）一直是好的
//   —— 离开板块时 onTabClickInner 先 saveFullState()，所以切走那一刻的位置、
//   子类（山河就是省份）都已经归档了。但**从来没有人把它读回来**：
//   全站只有路由（applySpecialSubView）会在深链接时还原子类，而
//   "切到别的板块再切回来"这条路是 enterSpecialTab 里一句 `currentSubId = null`，
//   把子类连同省份一起清掉了。
//   山河的症状最明显（用户实测）：点进某个省时 shanheViewMode 被设成 'list'
//   （那是为了让深链带上 view-list），切回来时"视图模式还在、省份没了"，
//   渲染出来正好是**列表视图** —— 既不是他看的那个省，也不是地图。
function restoreSpecialSubId(id) {
    if (id === null || id === undefined) return null;
    const cache = specialPageCaches[id];
    // 用 || 而不是 ??：空字符串同样是"没有子类"（'' 是 selectedSpecial 的哨兵之一）
    return (cache && cache.currentSubId) ? cache.currentSubId : null;
}

function settleSpecialScroll() {
    if (currentMode !== MODE.SPECIAL || isSettingsMode) return;
    // 目标页自己的记忆：专题用它的 id，概览用 '__overview__'；没有记忆就是顶部。
    const key = (selectedSpecial === null || selectedSpecial === undefined) ? '__overview__' : selectedSpecial;
    const cache = specialPageCaches[key];
    const y = (cache && cache.scrollY) ? cache.scrollY : 0;
    const el = viewScrollContainers[getContainerKey()];
    if (!el) return;
    // ★ 先逼一次布局再设：刚写完 innerHTML 时浏览器还没算出新的 scrollHeight，
    //   这时候设一个偏大的值会被钳到**旧**内容的上限（渲染函数里那句"等一帧"同一个原因）。
    void el.scrollHeight;
    el.scrollTop = y;
}

// ========== 文章板块的滚动位置记忆 ==========
// 用户要求（原话）：「类似于纸币/硬币的概览页保留滚动进度，在文章板块也要体现。」
//
// 文章板块只有两种容器：
//   · articles_list            文章列表（搜索结果也用这一个）
//   · articles_reader_<index>  第 index 篇的阅读器
// 与纸币/硬币的区别：文章之间**没有层级**（不存在"父类 / 子类"），每篇文章就是一个
//   独立目标，所以这里不做 noteCategoryOwner 那种"换了板块就作废"的归属判断 ——
//   每个容器各自记住自己的位置，本次会话内一直有效。
//   这也正对上阅读场景：读到一半去别的板块转一圈回来，应该接着刚才的位置读；
//   读过的另一篇再打开，也应该回到上次停下的地方。
//
// 为什么不能只靠 articleState.listScrollY / readerScrollY（原有那套）：
//   · 容器一旦隐藏（display:none），它的 scrollTop 恒为 0 —— 在阅读器里调用
//     openArticleReader 时列表容器正是隐藏的，量出来的 0 会把已记住的位置冲掉；
//   · 那套值只在"切 tab / 返回列表"两条路径上被读，别处渲染（例如同义词表加载完
//     补一次 renderArticleList、文章正文 fetch 回来后再渲染）都不会恢复。
//   容器是唯一必经之路，位置记在容器这一层才不漏。
const articleScrollMemory = {};

// ★ 文章列表只有**一个**容器（articles_list），却承载多个逻辑列表：全部 + 每个侧栏分类。
//   所以列表的位置要再按"当前是哪个分类"分开记 —— 否则从"全部"点进某个板块，
//   那个板块的位置会把"全部"的位置覆盖掉，再回到全局就变成了回到顶部
//   （用户报的现象：「全局滚动到某处，点击侧边栏的板块浏览某篇文章再回到全局，
//     会回到顶部，而这是不希望的」）。
//   阅读器不用分层：它本来就是一篇一个容器（articles_reader_<index>）。
const articleListOwner = { current: null };

function articleListMemoryKey() {
    const cat = (typeof currentArticleCategory !== 'undefined' && currentArticleCategory)
        ? currentArticleCategory : 'all';
    return 'articles_list::' + cat;
}

// 容器 key → 记忆 key（列表要按分类再分一层）
function articleMemoryKeyOf(containerKey) {
    if (containerKey === 'articles_list') return articleListMemoryKey();
    return containerKey;
}

// 进入某个文章分类时调用：换了板块 → **其它板块**的列表记忆作废
//（与纸币/硬币的 noteCategoryOwner 同一条规则："切换后再次进入从头开始"）。
// ★ "全部"就是全局，不是某个板块 —— 它不改变归属，它那条记忆也永不作废，
//   因为用户明确要求"回到全局保留全局原来的状态"。
function noteArticleListOwner(catId) {
    const cat = catId || 'all';
    if (cat === 'all') return;
    if (articleListOwner.current === cat) return;
    for (const k of Object.keys(articleScrollMemory)) {
        if (k.indexOf('articles_list::') === 0
            && k !== 'articles_list::all'
            && k !== 'articles_list::' + cat) {
            delete articleScrollMemory[k];
        }
    }
    articleListOwner.current = cat;
}

function isArticleContainerKey(key) {
    return key === 'articles_list' || String(key).indexOf('articles_reader_') === 0;
}

// 阅读器容器的 key。与 MODE_REGISTRY 里 articles 的 containerKey() 必须一致。
function articleReaderContainerKey(index) {
    return 'articles_reader_' + index;
}

function rememberArticleScroll(key, el) {
    if (!el) return;
    // 同分类记忆：内容不足一屏（含"刚被 innerHTML='' 清空"这一瞬间）说明这是滚动被
    // 钳位，不是用户在滚动 —— 此时绝不能覆盖已记住的位置。
    if (el.scrollHeight <= el.clientHeight + 1) return;
    articleScrollMemory[articleMemoryKeyOf(key)] = el.scrollTop || 0;
}

function getRememberedArticleScroll(key) {
    const y = articleScrollMemory[articleMemoryKeyOf(key)];
    return (typeof y === 'number' && y > 0) ? y : 0;
}

// 渲染完调用：把记住的位置放回去（等一帧，innerHTML 刚写完时设 scrollTop 会被钳回 0）。
// 返回放回去的位置，没放回则 0。
function restoreArticleScroll(key) {
    const y = getRememberedArticleScroll(key);
    if (!(y > 0)) return 0;
    const el = viewScrollContainers[key];
    if (!el) return 0;
    requestAnimationFrame(function () {
        if (el.scrollTop !== y) el.scrollTop = y;
    });
    return y;
}

// ★ 所有模式都使用独立容器，#app 不再用于渲染
function getContainerKey() {
    // ★ 优先判断：如果正在设置页，直接返回设置容器 key
    //   （设置页是盖在任意板块之上的浮层，不是"一个板块"，所以不走注册表查表）
    if (isSettingsMode) {
        return 'settings_container';
    }

    // ★ 其余全部交给板块注册表。
    //   以前这里是 5 个 if 分支硬编码（ARTICLES / SPECIAL / NOTES / COINS / default），
    //   新增板块必须回来加一条 —— 漏了就静默落到 'default' 容器，
    //   表现为"能切过去但内容是空的"。现在注册表里写清楚就不用来改这里。
    const def = getModeDef();
    if (def && typeof def.containerKey === 'function') return def.containerKey();
    return 'default';
}

function switchToCurrentContainer() {
    const key = getContainerKey();
    switchViewContainer(key);
}

// ★ 进出主页时的交叉淡出（用户 2026-12："主页切换到其他页面的时候加上淡入淡出"）。
//   视图容器是兄弟节点、各自 height:100%，直接两张都留着会撑出滚动条；
//   做法是把"正在离开"的那张**原地钉住**（position:fixed 到它当前的矩形）再淡出，
//   它脱离文档流后新视图立刻在下面接管位置，视觉上就是一次干净的交叉淡出。
//   只做主页 ↔ 其它板块：板块之间的切换保持原来的硬切（那套已经很快，不需要再叠）。
function fadeOutView(el) {
    if (!el) return;
    if (el.__fadeTimer) { clearTimeout(el.__fadeTimer); el.__fadeTimer = 0; }
    if (!el.__fadeCss) el.__fadeCss = el.style.cssText;   // 记住原始行内样式，结束后还原
    const r = el.getBoundingClientRect();
    el.style.position = 'fixed';
    el.style.left = r.left + 'px';
    el.style.top = r.top + 'px';
    el.style.width = r.width + 'px';
    el.style.height = r.height + 'px';
    el.style.margin = '0';
    el.style.zIndex = '40';
    el.style.pointerEvents = 'none';
    el.style.transition = 'opacity .26s ease';
    el.style.opacity = '1';
    void el.offsetHeight;
    el.style.opacity = '0';
    el.__fadeTimer = setTimeout(function () {
        el.__fadeTimer = 0;
        if (el.__fadeCss != null) { el.style.cssText = el.__fadeCss; el.__fadeCss = null; }
        el.style.display = 'none';
    }, 300);
}

// 取消一个正在淡出的容器并恢复它的行内样式（例如用户很快又切回来）
function cancelViewFade(el, show) {
    if (!el) return;
    if (el.__fadeTimer) { clearTimeout(el.__fadeTimer); el.__fadeTimer = 0; }
    if (el.__fadeCss != null) { el.style.cssText = el.__fadeCss; el.__fadeCss = null; }
    if (show) el.style.display = 'block';
}

// ★ 交叉淡出只在"用户自己发起的切换"里生效。
//   首屏 / 深链的自动切换如果也淡出，刷新主页时会先看到默认渲染的纸币列表
//   在下面淡出（用户 2026-12 的截图：两页叠在一起）。第一次真实交互之后才允许淡出。
let viewFadeArmed = false;
function dshArmViewFade() { viewFadeArmed = true; }
try {
    window.addEventListener('pointerdown', dshArmViewFade, { capture: true, once: true });
    // 老浏览器/特殊情况没有 pointerdown 时兜底
    window.addEventListener('mousedown', dshArmViewFade, { capture: true, once: true });
    window.addEventListener('keydown', dshArmViewFade, { capture: true, once: true });
} catch (e) { }

function switchViewContainer(key) {
    // 1. 隐藏其它容器（进出主页时交叉淡出，其余硬切）
    const reduced = (typeof prefersReducedMotion === 'function' && prefersReducedMotion());
    const allowFade = viewFadeArmed && !reduced;
    for (const k of Object.keys(viewScrollContainers)) {
        if (k === key) continue;
        const el = viewScrollContainers[k];
        if (!el || el.style.display === 'none') continue;
        if (allowFade && (k === 'home' || key === 'home')) fadeOutView(el);
        else el.style.display = 'none';
    }
    // 2. 隐藏 #app
    const app = document.getElementById('app');
    if (app) app.style.display = 'none';

    // 3. 获取或创建目标容器
    const container = ensureViewContainer(key);
    if (!container) return;

    // ★ 目标容器可能正处在淡出中途（快速切回来）：取消淡出，恢复成正常布局
    cancelViewFade(container, false);

    // ★ 不要清空内容，不要重置滚动，由各渲染函数自行处理
    container.style.display = 'block';
    // ★ 详细信息卡片读的是全局 copyDetailList（{copy,name,detailFields}），
    //   而每个视图容器自己渲染时各建一份。容器是复用的，切回来时若不把这一份
    //   放回去，就会读到**另一个板块**（例如泉行纪胜专题）留下的列表 ——
    //   用户 2026-12："从泉行纪胜切到纸币/硬币，点条目详情看到的是专题内容"。
    try {
        if (typeof copyDetailList !== 'undefined') {
            copyDetailList = Array.isArray(container.__copyDetailList) ? container.__copyDetailList : [];
        }
    } catch (e) { }
    // 空状态可能是"容器还隐藏着"的时候渲染的：显示后补量一次剩余高度
    if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(container);

    dshChromeAnim();
}

// ★ 框架重入动画（侧栏 / 顶部搜索条 / 底部 tab 栏）
//   挂成全局，因为**不是所有视图切换都会调 switchViewContainer**：同板块内下钻（列表 → 详情）
//   往往复用同一个容器，只走 applyRoute，所以 router.js 里也要调一次（用户 2026-12 报"点进卡片没动画"）。
function dshChromeAnim() {
    try {
        // ★ 这里**不要**调用 dshUnlockHome：进主页时 __homeActive 还没置位前它会先把主页态解掉，
        //   框架先露一下再被收起 = 闪（用户 2026-12）。解锁只放在 home.js 的 exit() 与 hashchange 里。
        // ① 侧边栏：借用它自己的「收起 → 展开」过渡（和"我的 → 纸币/硬币"那一下同一套）
        var sb = document.querySelector('.sidebar');
        var bar = document.querySelector('.bottom-tabbar');
        var sbTouched = false, barTouched = false;
        if (sb && !sb.classList.contains('collapsed')) { sb.classList.add('collapsed'); sbTouched = true; }
        if (bar) { bar.classList.add('chrome-hidden'); barTouched = true; }

        // ★ 只强制**一次**重排：之前侧栏和 tab 栏各 void 一次 offsetWidth，
        //   等于同一帧连做两次同步布局，切板块那一下就会顿（用户 2026-12："主页到其他板块有点卡"）。
        if (sbTouched || barTouched) void document.body.offsetWidth;

        if (sbTouched) sb.classList.remove('collapsed');      // 展开 ⇒ 走 .sidebar 自己的过渡
        if (barTouched) bar.classList.remove('chrome-hidden'); // 升起 ⇒ 走 tab 栏的过渡

        // ③ 顶部搜索条：没有折叠态，给一条轻微下落淡入
        document.body.classList.remove('mode-switching');
        void document.body.offsetWidth;
        document.body.classList.add('mode-switching');
        if (window.__modeSwitchTimer) clearTimeout(window.__modeSwitchTimer);
        window.__modeSwitchTimer = setTimeout(function () {
            document.body.classList.remove('mode-switching');
        }, 260);

        // ④ 这里**不再**用 buildRoute() 补写地址栏。
        //   实测调用栈（用户 2026-12 的"从设置页出来点纸币又跳回设置页"）：
        //   buildRoute() 读的是 router 内部那份可能陈旧的记录，从设置页出来时它仍返回 'settings'，
        //   于是把 #settings 又写回去。深链的写入改由 home.js 的 syncLater(target) 明确指定目标。
    } catch (e) { }
}
window.dshChromeAnim = dshChromeAnim;

// 把当前视图状态补写进地址栏（主页不写；与 buildRoute 一致时不动）
function dshEnsureHash() {
    try {
        if (window.__homeActive) return;
        if (typeof buildRoute !== 'function') return;
        var r = String(buildRoute() || '');
        if (!r) return;
        if (location.hash === '#' + r) return;
        history.replaceState({ route: r }, '', '#' + r);
    } catch (e) { }
}
window.dshEnsureHash = dshEnsureHash;

function getRenderContainer() {
    const key = getContainerKey();
    return ensureViewContainer(key);
}

// ========== ★ 手风琴（系列 / 品种）ID 的作用域处理 ==========
// 问题（审查报告 B7，复现脚本 repro-accordion-id-collision.mjs）：
//   系列与品种的 DOM id 是 `series-${si}` / `v-${si}-${vi}`，**没有分类前缀**。
//   而视图容器的 DOM 是复用的（switchViewContainer 只改 display，不清空），
//   于是隐藏容器里旧分类的 body-series-0 仍然留在文档中。
//   document.getElementById('body-series-0') 返回的是**文档序第一个**，
//   结果是"在 A 分类展开的系列，切到 B 分类后被恢复到了 A 的隐藏节点上"。
// 修法（两道保险）：
//   ① ID 带上分类作用域前缀 → 不同分类之间不可能再撞名；
//   ② 查询一律限定在**当前活动容器**内（scopeAccordionLookup）→
//      即使还有别的历史节点残留在文档里也不会被误命中。

// 当前分类的作用域标识。用 getContainerKey() 保证与"哪个滚动容器"一一对应
// （所以设置页、搜索结果、文章等非分类视图不会与分类页冲突）。
function getCategoryScope() {
    return getContainerKey().replace(/[^a-zA-Z0-9_\-]/g, '_');
}

function seriesScopeId(scope, si) { return scope + '-s' + si; }
function varietyScopeId(scope, si, vi) { return scope + '-v' + si + '-' + vi; }

// 收起活动容器里的全部手风琴（系列 + 品种）。
// 深链接/搜索结果跳转前先收干净，避免一次性播放十几个展开动画。
// ★ 只动活动容器：隐藏容器里的状态保留着，用户切回去还是原样。
//
// ★★ 必须跳过 [data-acc-permanent]：
//   无品种（series 直接带 copies）的系列，它的条目列表是**永久展开**的 ——
//   没有对应的品种头可以再点开，一旦被收起就再也打不开。
//   历史 bug：概览跳转的流程是「渲染时展开 → 50ms 后 closeAllAccordions() →
//   revealCopyInCategory() 只按 vIdx 重开品种」，而这类系列的 vIdx 恒为 null，
//   于是 copy-list 被关掉后无人重开 → max-height 锁死在 0 → 系列体的
//   scrollHeight 变成 0 → 表现为「三角形转了但什么都不展开」。
function closeAllAccordions() {
    const container = getRenderContainer();
    if (!container) return;
    $$('.series-body.open, .copy-list.open', container).forEach(el => {
        if (el.hasAttribute && el.hasAttribute('data-acc-permanent')) return;   // 永久展开，不参与收起
        el.classList.remove('open');
        el.style.maxHeight = '';
    });
    $$('.series-expand-icon.open, .variety-expand-icon.open', container).forEach(el => {
        el.classList.remove('open');
    });
}

// ★ 拿到某个节点所属的「视图容器根」。
//   被点击的节点自己知道它在哪个容器里 —— 这比"猜当前活动容器"可靠得多。
function getViewRootOf(el) {
    let n = el;
    while (n) {
        if (n.classList && n.classList.contains('view-scroll-container')) return n;
        n = n.parentNode;
    }
    return null;
}

// ★ 两个查询原语：把"在哪个范围里找"集中到一处。
//   root 可以是任意元素（含视图容器）；传 null 表示全局查。
//   不能假定 root 一定是视图容器 —— 从被点节点往上找可能只到 .series-container，
//   这时用 root.querySelectorAll 依然正确（范围更小、不会漏）。
function $$(sel, root) {
    root = root || document;
    if (typeof root.querySelectorAll === 'function') return [...root.querySelectorAll(sel)];
    return [];
}
function $(sel, root) {
    root = root || document;
    if (typeof root.querySelector === 'function') return root.querySelector(sel);
    return null;
}

// 在可能的位置里查手风琴节点。
// ★ 为什么不像一开始那样"只查活动容器"：
//   活动容器是由 getContainerKey() 现算的，它依赖 currentMode / currentCategoryId /
//   currentSubId / currentView / isSettingsMode 这一串可变状态。只要其中任何一项在
//   "渲染时"和"点击时"之间发生漂移（切板块、深链接回填、设置页往返、画质开关作废
//   容器、路由应用中途……），查询就会落空；而 toggleSeries 里是 `if (!body) return;`
//   —— 静默什么都不做，用户看到的就是"点了没反应"。
//   现在改成按可靠性由高到低逐级下探，任何一级命中即可：
//     ① 被点元素自己所在的视图容器（最可靠：节点在哪就查哪）
//     ② 当前活动容器
//     ③ 任意已存在的视图容器
//     ④ 全局（id 已带分类作用域、全局唯一，不会串台）
function scopeAccordionLookup(domId, hintEl) {
    const id = String(domId);
    const sel = '[id="' + id.replace(/"/g, '\\"') + '"]';

    // ① 被点节点所在的容器
    if (hintEl) {
        const root = getViewRootOf(hintEl) || hintEl.parentNode;
        const hit = $(sel, root);
        if (hit) return hit;
    }
    // ② 当前活动容器
    const active = getRenderContainer();
    if (active) {
        const hit = $(sel, active);
        if (hit) return hit;
    }
    // ③ 其它已渲染的视图容器
    for (const k of Object.keys(viewScrollContainers)) {
        const c = viewScrollContainers[k];
        if (!c || c === active) continue;
        const hit = $(sel, c);
        if (hit) return hit;
    }
    // ④ 全局兜底
    return document.getElementById(id);
}

// ★ 点击路径专用：**就地解析**手风琴目标，而不是按 id 全文档查找。
//
//   为什么还需要这个（scopeAccordionLookup 不够吗）：
//   scopeAccordionLookup 的第 ① 级是"在 hintEl 所属的**视图容器**里按 id 查"。
//   视图容器粒度太粗 —— B7 的根因正是"跨板块切换只切 display、容器里的旧 DOM 全留着"，
//   于是同 id 节点可能在不同时刻存在于同一个视图容器内。第 ①/② 级一旦命中**另一个**
//   节点（旧批量残留、或隐藏容器的同 id 残留），点击就会作用在看不见的节点上：
//   用户看到三角形转了（图标恰好解析对了），系列体却纹丝不动。这就是
//   "点了没反应 / 必须切一下板块再回来才好"的成因。
//
//   而点击时的 DOM 结构是**确定**的，根本不用查 id：
//     .series-year-row      = hintEl.parentNode           → 里面必有 .series-body
//     .variety-row          = hintEl.parentNode           → 里面必有 .copy-list
//     .copy-list            = hintEl.nextElementSibling   → 条目列表就是它的下一个兄弟
//   所以先只在这几个节点里找；找不到再逐级放宽到视图容器、全局。
//   顺序是"由近及远"：结构越近，越不可能串台。
function accordionTargetOf(hintEl, domId, localSel) {
    const id = String(domId);
    const idSel = '[id="' + id.replace(/"/g, '\\"') + '"]';
    const match = (root) => {
        if (!root || typeof root.querySelector !== 'function') return null;
        if (localSel) {
            // 就地找：本地选择器 + id 双重确认，防止相邻的兄弟被误认成目标
            const local = root.querySelector(localSel);
            if (local && local.id === id) return local;
        }
        return root.querySelector(idSel);
    };
    if (!hintEl) return scopeAccordionLookup(domId, hintEl);
    // ① 就地：被点节点的父节点（即它在 DOM 里天然所属的那个行容器）
    const parent = hintEl.parentNode;
    const near = match(parent);
    if (near) return near;
    // ② 就地：被点节点的下一个兄弟（品种行 → .copy-list 就是紧邻的下一个兄弟）
    const next = hintEl.nextElementSibling;
    if (next && next.id === id) return next;
    // ③ 放宽到被点节点所属的视图容器
    const viewRoot = getViewRootOf(hintEl);
    const inView = match(viewRoot);
    if (inView) return inView;
    // ④ 最后才用原来的多级查找 / 全局兜底
    return scopeAccordionLookup(domId, hintEl);
}

// 收集展开态。
// ★ 按「作用域前缀」过滤，而不是按「活动容器」过滤。
//   id 形如 body-notes_category_rmb3-s0，前缀本身就唯一确定了分类。
//   只查活动容器时，一旦活动容器为空或发生漂移，就会收集到"空状态"，
//   恢复阶段再把用户原本开着的系列全关掉 —— 表现为"展开状态莫名丢失"。
//   改成按前缀收集后：既不串台（前缀不同），也不丢状态（不依赖活动容器）。
// ============================================================
// ★ 展开深度（三档，用户口径）：只控制“点开系列（父亲标题）后展开到哪一层”。
//   'series' = 只展开系列本身（以前的行为）；
//   'copies' = 展开到单张（默认）；
//   'all'    = 连同类其它系列一起展开到单张。
//   ★ 不点击时任何系列都不默认展开；也不碰记忆/收起/深链接/搜索等任何其它逻辑。
// ============================================================
const EXPAND_DEPTH_KEY = 'collection-expand-depth';
function expandDepth() {
    try { const v = localStorage.getItem(EXPAND_DEPTH_KEY); return (v === 'series' || v === 'all') ? v : 'copies'; } catch (e) { return 'copies'; }
}
function setExpandDepth(v) {
    try { localStorage.setItem(EXPAND_DEPTH_KEY, (v === 'series' || v === 'all') ? v : 'copies'); } catch (e) { }
}

// ★ 「全部展开」档专用：进入分类时就把系列/品种全部展开。
//   一旦这个分类被用户动过（展开或收起过），就不再干预，一律按记忆 ⇒ 收起照样被记住。
//   ★ 只在 'all' 档生效，不碰记忆本身的收集逻辑。
// ★ “用户动过这个分类”的标记：**只活在当前页面会话里**。
//   页面内：你收起过的分类不会被“全部展开”档重新撞开（按你的状态）；
//   刷新后：站点自己的展开记忆本来就不跨刷新，若把标记存 localStorage 反而会刷新后“全关”，
//   所以这里只用内存（刷新后回到该档的默认）。（不碰站点自己的记忆机制）
const __expandMemorized = Object.create(null);
function markExpandMemory(scope) { try { __expandMemorized[String(scope || '')] = 1; } catch (e) { } }
// ★ 按分类存一份“用户展开态”快照：用户每次手动展开/收起都会走 markExpandMemory，
//   此刻 DOM 已是最新状态。为什么不用 focusSeries：它在“本次没有 reveal 指令”时会被清空，
//   所以那句“手动展开或收起过的系列按您的习惯保留”一直没兑现。
//   （记忆仍只存在内存、不跨刷新，与原口径一致；不动 collectScopedExpanded 的语义。）
function snapshotExpandMemory(scope) {
    try {
        const key = String(scope || '');
        const snap = collectScopedExpanded();
        const empty = !snap.expandedSeries.length && !snap.expandedVarieties.length;
        if (empty) {
            // ★ 只有"当前真正显示的就是这个分类"时，空快照才代表用户把全部收起了。
            //   搜索/概览/别的分类里，late 定时器拍到的空快照会把它之前记住的展开态冲掉
            //   —— 用户 2026-12："搜索跳转后同板块其它展开没了"。
            let active = '';
            try { active = (typeof getCategoryScope === 'function') ? String(getCategoryScope() || '') : ''; } catch (e) { }
            if (active !== key) return;
        }
        if (!window.__expandMemoryByScope) window.__expandMemoryByScope = Object.create(null);
        window.__expandMemoryByScope[key] = snap;
    } catch (e) { }
}
function markExpandMemory(scope) { try { __expandMemorized[String(scope || '')] = 1; } catch (e) { } snapshotExpandMemory(scope); }
function hasExpandMemory(scope) { try { return __expandMemorized[String(scope || '')] === 1; } catch (e) { return false; } }
function autoExpandAll(scope) { return expandDepth() === 'all' && !hasExpandMemory(scope); }

function collectScopedExpanded() {

    const scope = getCategoryScope();
    const seriesPrefix = 'body-' + scope + '-s';
    const varietyPrefix = 'list-' + scope + '-v';
    const expandedSeries = [];
    const expandedVarieties = [];
    const seenSeries = new Set();
    const seenVarieties = new Set();

    const scan = (root) => {
        $$('.series-body.open', root).forEach(el => {
            const id = el.id || '';
            if (id.startsWith(seriesPrefix) && !seenSeries.has(id)) {
                seenSeries.add(id);
                expandedSeries.push(id.slice('body-'.length));
            }
        });
        $$('.copy-list.open', root).forEach(el => {
            const id = el.id || '';
            if (id.startsWith(varietyPrefix) && !seenVarieties.has(id)) {
                seenVarieties.add(id);
                expandedVarieties.push(id.slice('list-'.length));
            }
        });
    };
    for (const k of Object.keys(viewScrollContainers)) {
        if (viewScrollContainers[k]) scan(viewScrollContainers[k]);
    }
    scan(document);   // 全局兜底（前缀已保证不串台）

    return { expandedSeries, expandedVarieties };
}

// ★ 从**真实 DOM** 反推"已展开集合"，写进 focusOwner / focusScope / focusSeries / focusVariety。
//
//   为什么读 DOM 而不是让 toggleSeries 自己记账：
//   与其在点击处维护一套可能与 DOM 不同步的变量，不如在点击后（DOM 已是最终状态）
//   直接读出真实展开态。这样地址栏与界面所见严格一致，
//   不会出现"URL 说开着、界面没开"。
//
//   ★ 采集**全部**展开项（早期版本只取第一条，导致多开时链接丢失其余条目 —— 用户报告）。
//     顺序按文档序，结果稳定；同一系列内的品种按文档序。
function focusFromDom() {
    const container = (typeof getRenderContainer === 'function') ? getRenderContainer() : null;
    if (!container) return;
    // ★ 只认活动容器：容器的 DOM 是复用的（隐藏着、内容还留着），
    //   若读到隐藏容器里旧分类的手风琴，focusSeries 就会记成别分类的序号。
    //   ★ 判定必须用**内联** display —— switchViewContainer() 正是用
    //   style.display='none'/'block' 来切容器的。不能用 getComputedStyle：
    //   隐藏容器的祖先才是 display:none，它自己的 computed display 仍是 block，
    //   用 computed 判定等于没判。
    if (!container.style || container.style.display !== 'block') return;
    // ★ 用 getCategoryScope() 而不是 getContainerKey()：必须与 renderSeriesList()
    //   写入的 accScope 是同一个口径，否则 buildRoute 的归属校验永远为假、序号段被静默丢掉。
    focusScope = (typeof getCategoryScope === 'function') ? getCategoryScope() : null;
    focusOwner = focusScope;    // 刚采集到的序号就属于此刻这个分类
    focusSeries = [];
    focusVariety = [];

    const bodies = container.querySelectorAll('.series-body.open');
    for (const body of bodies) {
        const m = /-s(\d+)$/.exec(body.id || '');
        if (!m) continue;
        const si = parseInt(m[1], 10);
        if (!Number.isFinite(si)) continue;
        focusSeries.push(si);
        // 这一系列里开着的品种列表
        for (const list of body.querySelectorAll('.copy-list.open')) {
            const mv = /-v\d+-(\d+)$/.exec(list.id || '');
            if (!mv) continue;
            const vi = parseInt(mv[1], 10);
            if (Number.isFinite(vi)) focusVariety.push(si + '.' + vi);
        }
    }
    // 稳定排序（DOM 序理应已升序，这里只是保证不依赖浏览器实现细节）
    focusSeries.sort((a, b) => a - b);
    focusVariety.sort((a, b) => {
        const [as, av] = a.split('.').map(Number), [bs, bv] = b.split('.').map(Number);
        return (as - bs) || (av - bv);
    });
}

// ★ 作废所有已渲染视图的 DOM。
//   视图容器的 DOM 是复用的 —— switchViewContainer 特意"不清空、不重置滚动"，
//   返回时也只在"容器里没有内容"时才重渲染（见 tab-switcher 的 restoreNotesCoinsFromSettings）。
//   所以凡是会改变所有 <img src> 的全局设置（如「网格画质」），改完必须主动作废，
//   否则要刷新页面才生效。清空之后各视图会自然走"没内容 → 重新渲染"那条路径。
function invalidateRenderedViews() {
    for (const k of Object.keys(viewScrollContainers)) {
        if (k === 'settings_container') continue;   // 设置页自己不用动
        // ★ 主页也跳过：home.js 特意复用 DOM（重建会让 12 张图重新解码 = 回主页卡一下），
        //   而且主页不依赖「网格画质」这类会改 <img src> 的全局设置。
        if (k === 'home') continue;
        const el = viewScrollContainers[k];
        if (el) el.innerHTML = '';
    }
    // 山河地图把渲染好的节点缓存在 special.js 里复用，光清容器不够
    if (typeof dropShanheMapCache === 'function') dropShanheMapCache();
}

// ★ 「概览 → 分类详情」这条路的入场动画。
//   为什么单开一个、而不是直接复用 triggerViewAnimation()：
//     · 时长要**短**。triggerViewAnimation 用的 --dur-enter 是 0.36s，那是给
//       "换板块（整页内容整体替换）"用的，点一条概览条目只是同板块内的下一层，
//       0.36s 会显得拖沓；实测反馈要的是 150~250ms 这一档（这里取 0.2s）。
//     · 要有**方向感**。换板块是同一位置换内容（纯淡入，见 .content-enter 的注释）；
//       而"点进一条"是往下钻一层，轻微上移（translateY 6px）能把这一层关系说清楚。
//   时长与位移都写在新关键帧 navContentIn 里（见 layout.css），
//   与 .content-enter 的 contentFadeIn 各走各的，互不覆盖。
function triggerNavTransition() {
    const key = getContainerKey();
    const el = viewScrollContainers[key];
    if (!el) return;
    // 同样先 remove → 强制回流 → add：不然连续点两条概览条目时，
    // 第二次的类名没变化，浏览器不会重启动画（第二次就成了硬切）。
    el.classList.remove('content-enter-nav');
    void el.offsetHeight;
    el.classList.add('content-enter-nav');
}

function triggerViewAnimation() {
    const key = getContainerKey();
    const el = viewScrollContainers[key];
    if (!el) return;

    // ★ 强制重置动画：先移除动画，强制回流，再恢复
    el.style.animation = 'none';
    void el.offsetHeight;          // 强制回流
    el.style.animation = '';

    // ★ 正常触发 content-enter 类动画
    el.classList.remove('content-enter');
    void el.offsetHeight;          // 再次强制回流，确保类移除生效
    el.classList.add('content-enter');
}

// ========== 数据读取函数 ==========
function getSpecialConfigs() { return window.SPECIAL_CONFIGS || []; }

function buildSpecialCategoryTree() {
    specialCategoryTree = [];
    for (const config of getSpecialConfigs()) {
        const children = [];
        if (config.categories) {
            for (const cat of config.categories) {
                children.push({ id: cat.id, name: cat.name, dataKey: config.id });
            }
        }
        specialCategoryTree.push({
            id: config.id, name: config.name, dataKey: config.id,
            children: children.length > 0 ? children : null
        });
    }
}

// ★ 只用于**展示**的分类树：把标了 navHidden 的节点摘掉（节点本身仍留在 categoryTree 里）。
//   为什么摘在这里：getCategoryTree() 是"侧边栏 / 分类页 / 概览 / 搜索 / 文章分类导航"
//   这五处拿树的**唯一漏斗**，而 data-loader 的 walkTree() 读的是原始的 categoryTree ——
//   于是"数据照常加载、但导航里看不到"这件事只需要改这一个函数。
//   目前只有评级费台账（grading_fee）用它：那是笔支出账，不是藏品分类，
//   放在侧边栏里会多出一个点进去空空如也的分类。
//   返回新数组（不改原树），免得调用方顺手 push 到 categoryTree 上。
function visibleCategoryTree(tree) {
    return tree.filter(cat => !cat.navHidden);
}

function getCategoryTree() {
    const def = getModeDef();
    if (!def || typeof def.tree !== 'function') return null;
    const tree = def.tree();
    return tree ? visibleCategoryTree(tree) : null;
}

function getAllDataKeys() {
    const def = getModeDef();
    if (!def || typeof def.allDataKeys !== 'function') return [];
    return def.allDataKeys() || [];
}

function getData(dataKey) {
    const def = getModeDef();
    if (!def || !def.map) return null;
    const m = window[def.map];
    return (m && m[dataKey]) ? m[dataKey] : null;
}

// 把内部 dataKey 映射成人能读的分类路径（纸币要带上父分类，如 rmb3Data → 中国 - 第三套人民币）。
// ★ 全站只此一份：导出（stats.js）与时间轴（special.js）都用它。
//   以前 stats.js 里抄了三份同样的循环、special.js 里还有一份 getCategoryPath，已合并到这里。
//   找不到时返回 ''（调用方自己决定要不要回退成 dataKey）。
function getCategoryPath(dataKey, type) {
    let tree;
    if (type === 'notes') tree = typeof categoryTree !== 'undefined' ? categoryTree : null;
    else if (type === 'coins') tree = typeof coinCategoryTree !== 'undefined' ? coinCategoryTree : null;
    else return '';
    if (!tree) return '';
    for (const cat of tree) {
        if (cat.children && cat.children.length > 0) {
            for (const sub of cat.children) {
                if (sub.dataKey === dataKey) return cat.name + ' - ' + sub.name;
            }
        } else if (cat.dataKey === dataKey) {
            return cat.name;
        }
    }
    return '';
}

function getEffectiveSearchMode() {
    // ★ "这个板块有没有自己的搜索模式开关"由注册表的 search 字段说明：
    //   'full'（纸币/硬币，用户可在点击/实时之间切）与 'own'（文章，固定实时）
    //   走 modeStates；'none'（专题/设置）没有搜索，返回实时只是占位值。
    const def = getModeDef();
    if (def && def.search === 'full') {
        const st = modeStates[currentMode];
        return (st && st.searchMode) || SEARCH_MODE.REALTIME;
    }
    return SEARCH_MODE.REALTIME;
}

// ========== 工具函数 ==========
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

// ★ 空状态插图：把自绘的线稿 SVG 当蒙版用，颜色跟着主题走 —— 和缺图占位
//   （collection/img-placeholder.svg）完全同一套做法：SVG 只提供形状（黑色不透明线条 + 透明底），
//   实际颜色由 CSS 的 background-color: var(--text-secondary) 决定，所以浅色/深色都自动对。
//   一个问题一个画面，kind 就是 collection/empty-<kind>.svg 的后半截；见 layout.css 的
//   .empty-art-* 规则。
//   kind = 'collection' 用于「纸币/硬币」两个板块共用的空状态：它们文案相同（啥都木有），
//   按当前板块自动分成纸币、硬币两种画面。
function emptyArt(kind, small) {
    if (kind === 'collection') {
        kind = (typeof currentMode !== 'undefined' && currentMode === MODE.COINS) ? 'coins' : 'notes';
    }
    return '<span class="empty-art' + (small ? ' empty-art-sm' : '') +
           ' empty-art-' + kind + '" aria-hidden="true"></span>';
}

// ========== 整页空状态：在标题栏以下垂直居中（用户 2026-12） ==========
// "整页只有空状态"的页面（搜索无结果 / 分类为空 / 概览为空 / 专题概览为空…）
// 图标和文字应该在标题栏以下的剩余区域里上下居中；行内空状态不要用这一套。
function emptyPage(kind, text) {
    return '<div class="empty-fill"><div class="empty-state">' + emptyArt(kind) + text + '</div></div>';
}

// 量"空状态顶部 → 滚动容器底部"的剩余高度写成 min-height。
// 容器取最近的 .view-scroll-container，标题栏/筛选条的高度因此自动扣掉。
function fitEmptyFill(fill) {
    if (!fill || !fill.isConnected) return;
    let sc = null, p = fill.parentElement;
    while (p) {
        if (p.classList && p.classList.contains('view-scroll-container')) { sc = p; break; }
        p = p.parentElement;
    }
    if (!sc) return;
    const cr = sc.getBoundingClientRect();
    if (!(cr.height > 0)) return;              // 容器隐藏着（display:none）：等显示时再量
    const fr = fill.getBoundingClientRect();
    const top = fr.top - cr.top + (sc.scrollTop || 0);
    const h = sc.clientHeight - top;
    fill.style.minHeight = h > 0 ? Math.round(h) + 'px' : '';
}

function fitEmptyFills(root) {
    const list = (root || document).querySelectorAll('.empty-fill');
    for (const el of list) fitEmptyFill(el);
}

// 渲染完 / 切换视图后调用：先同步量一次，避免空状态首帧停在顶部、下一帧才跳到居中；
// 再连排两帧补量，等容器刚显示 / 布局稳定后修正。
function fitEmptyFillsSoon(root) {
    fitEmptyFills(root);
    const raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () {
        raf(function () { fitEmptyFills(root); });
    });
}
window.addEventListener('resize', function () {
    try { fitEmptyFills(); } catch (e) { }
});

// ★ 插图预热：这些 SVG 平时只是 CSS 里的 mask-image，浏览器要等到**某个元素第一次真的用到**时
//   才去取它们 —— 于是首个缺图/空状态会先空一下、再"啪"地跳出钱币或线稿。
//   index.html 的 <link rel="preload"> 已经在解析阶段就并行拉起来了，这里再补一遍
//   （个别浏览器会丢掉"没被立刻使用"的预加载），并顺手 decode()，让首帧直接用得上。
//   这份清单必须和 collection/index.html 里的预加载清单一致 ——
//   verify-img-placeholder.mjs 会把两边逐项比对，少一个都算失败。
const PLACEHOLDER_ART_FILES = [
    'img-placeholder.svg',
    'empty-search.svg', 'empty-notes.svg', 'empty-coins.svg', 'empty-articles.svg',
    'empty-special.svg', 'empty-shanhe.svg', 'empty-region.svg', 'empty-timeline.svg',
    'empty-tag.svg', 'empty-stats.svg', 'empty-color.svg'
];
(function warmUpPlaceholderArt() {
    try {
        for (const f of PLACEHOLDER_ART_FILES) {
            const im = new Image();
            im.src = f;
            // 解码失败无所谓：真用的时候浏览器会再取/再解一次
            if (im.decode) im.decode().catch(function () {});
        }
    } catch (e) { /* 预热失败不许影响任何功能 */ }
})();

function collectExpandedStates() {
    // ★ 改为"只收集当前活动容器里、本分类作用域下"的展开态（原来是无差别全文档扫描，
    //   会把隐藏容器里其它分类的节点也算进来 —— 见文件上方 getCategoryScope 的说明）。
    return collectScopedExpanded();
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('sidebarToggle');
    if (!sidebar || !toggle) return;
    isSidebarCollapsed = !isSidebarCollapsed;
    sidebar.classList.toggle('collapsed', isSidebarCollapsed);
    toggle.textContent = '☰';
    toggle.title = isSidebarCollapsed ? '展开侧边栏' : '收起侧边栏';
    // ★ 这里**有意**同时写两个板块的状态（不是笔误）：折叠是"想让内容区更宽"的界面偏好，
    //   不随板块切换而变，否则会出现"纸币折叠着、切到硬币又自己展开"的跳变。
    //   readme 第 9 节曾误写成"两个板块独立保存"，已按此实现更正文档。
    if (modeStates.notes) modeStates.notes.isSidebarCollapsed = isSidebarCollapsed;
    if (modeStates.coins) modeStates.coins.isSidebarCollapsed = isSidebarCollapsed;

    if (typeof fitSidebarLabelsDelayed === 'function') {
        fitSidebarLabelsDelayed();
    }
}

// ========== 状态保存与恢复 ==========
function saveFullState() {
    const key = getContainerKey();
    const container = viewScrollContainers[key];
    const scrollY = container ? container.scrollTop : 0;

    // ★ 优先保存设置页状态（如果正处于设置模式）
    if (isSettingsMode) {
        const container = viewScrollContainers['settings_container'];
        settingsPageCache = {
            scrollY: container ? container.scrollTop || 0 : 0
        };
        // 设置页不保存其他状态，直接返回
        return;
    }

    if (isCollectionMode() && !isSettingsMode) {
        const expanded = collectExpandedStates();
        const prev = modeStates[currentMode] || {};
        // ★ 顺带刷新"当前位置"：这里 DOM 一定是最终状态，是最省事也最准的采集时机。
        //   失焦（切到别的板块/设置页）时不清空 —— 板块切回来还要靠它还原 URL。
        if (typeof focusFromDom === 'function') focusFromDom();
        modeStates[currentMode] = {
            currentCategoryId, currentSubId, currentView,
            currentSearchKeyword: currentSearchKeyword || '',
            currentSearchType: currentSearchType || SEARCH_TYPE.ALL,
            searchMode: modeStates[currentMode] ? modeStates[currentMode].searchMode : SEARCH_MODE.REALTIME,
            isSidebarCollapsed: isSidebarCollapsed,
            expandedSeries: expanded.expandedSeries,
            expandedVarieties: expanded.expandedVarieties,
            focusOwner: focusOwner,
            focusScope: focusScope,
            // ★ 存副本：focusSeries/focusVariety 是数组，直接存引用的话，
            //   之后 focusFromDom() 里 push/sort 会连带改到"已保存的快照"，
            //   快照就不再是"保存那一刻的展开态"了（切板块还原时表现诡异）。
            focusSeries: focusSeries.slice(),
            focusVariety: focusVariety.slice(),
            overviewScrollY: currentView === VIEW.OVERVIEW ? scrollY : (prev.overviewScrollY || 0),
            categoryScrollY: currentView === VIEW.CATEGORY ? scrollY : (prev.categoryScrollY || 0),
            searchScrollY: currentView === VIEW.SEARCH ? scrollY : (prev.searchScrollY || 0)
        };
    } else if (currentMode === MODE.ARTICLES && !isSettingsMode) {
        const prev = articleState;
        articleState = {
            currentView: currentArticleView,
            currentCategory: currentArticleCategory,
            currentIndex: currentArticleIndex,
            searchKeyword: articleSearchKeyword,
            listScrollY: currentArticleView === VIEW.LIST ? scrollY : (prev.listScrollY || 0),
            readerScrollY: currentArticleView === VIEW.READER ? scrollY : (prev.readerScrollY || 0)
        };
    } else if (currentMode === MODE.SPECIAL && !isSettingsMode) {
        if (selectedSpecial !== null && selectedSpecial !== undefined) {
            const cfg = getSpecialConfigs().find(c => c.id === selectedSpecial);
            if (cfg && cfg.view === 'map') {
                specialPageCaches[selectedSpecial] = { currentSubId };
            } else {
                specialPageCaches[selectedSpecial] = {
                    scrollY: container ? container.scrollTop || 0 : 0,
                    currentSubId: currentSubId
                };
            }
        } else {
            // 保存概览滚动
            specialPageCaches['__overview__'] = {
                scrollY: scrollY
            };
        }
    }
}

function restoreSidebarState() {
    if (isCollectionMode()) {
        const saved = modeStates[currentMode];
        const sidebar = document.getElementById('sidebar');
        const toggle = document.getElementById('sidebarToggle');
        if (!sidebar || !toggle) return;
        const collapsed = saved ? saved.isSidebarCollapsed : false;
        sidebar.classList.toggle('collapsed', collapsed);
        toggle.textContent = '☰';
        toggle.title = collapsed ? '展开侧边栏' : '收起侧边栏';
        isSidebarCollapsed = collapsed;
        if (typeof fitSidebarLabelsDelayed === 'function') {
            fitSidebarLabelsDelayed();
        }
    }
}

function setupModalEvents() {
    const modal = document.getElementById('imageModal');
    if (!modal) return;

    // ★ 区分"点击"和"拖动结束"。
    //   拖动平移之后，浏览器仍会在 mouseup 时补发一次 click，不区分的话
    //   电脑上每次拖动查看都会顺手把弹窗关掉。
    //   判定拖动有两条路，满足任意一条就算拖动（都不关弹窗）：
    //     ① 位移超过 MODAL_DRAG_SLOP —— 8px 容差，避免手抖误判；
    //     ② 按住超过 MODAL_DRAG_HOLD_MS —— 用户要求"拖动时长大于某个阈值就算拖动"。
    //   ★ ② 是后加的：原来整个判断被关在"按住 < 800ms"这个门槛里，于是**慢速**拖动
    //     （哪怕已经移动了很远）会整段跳过判定、直接落到 closeModal()，弹窗被误关
    //     （用户报的就是这个）。阈值按用户要求取得比较小 —— 正常"点一下"远快于它。
    const MODAL_DRAG_SLOP = 8;
    const MODAL_DRAG_HOLD_MS = 400;
    let downX = 0, downY = 0, downTime = 0;
    const markDown = function(x, y) { downX = x; downY = y; downTime = Date.now(); };
    modal.addEventListener('mousedown', function(e) { markDown(e.clientX, e.clientY); });
    modal.addEventListener('touchstart', function(e) {
        const t = e.touches && e.touches[0];
        if (t) markDown(t.clientX, t.clientY);
    }, { passive: true });

    modal.addEventListener('click', function(e) {
        const t = e.target;
        // 关闭按钮与翻面按钮都长在蒙版里，点它们不能被"点哪儿都关"顺手关掉弹窗
        if (t && t.classList && (t.classList.contains('modal-close') || t.classList.contains('modal-nav'))) return;

        // 先算再清零（清零之后就量不出"按住了多久"了）。
        // 没有经过 mousedown/touchstart 的 click（downTime 为 0）两条都是 0，照常关闭。
        const held = downTime ? Date.now() - downTime : 0;
        const moved = downTime ? Math.hypot(e.clientX - downX, e.clientY - downY) : 0;
        downTime = 0;
        if (moved > MODAL_DRAG_SLOP || held > MODAL_DRAG_HOLD_MS) return;   // 算拖动，不关闭

        // 点哪儿都关（鼠标与触摸行为一致，包括点图片本身）。
        // 代价是"双击还原"不可用 —— 双击的第一下就已经把弹窗关了；
        // 缩放还原改用滚轮向下 / 双指捏合缩回 1 倍。
        closeModal();
    });

    // ★ 记录最近被点击的缩略图，供大图"从缩略图位置生长出来"的共享元素动画使用。
    //   用捕获阶段的全局监听（而不是改 15 处内联 onclick），新增图片位时自动生效。
    document.addEventListener('click', function(e) {
        const t = e.target;
        if (t && t.tagName === 'IMG' && !(t.closest && t.closest('#imageModal'))) {
            lastModalSourceImg = t;
        }
    }, true);

    // ★ 文章阅读器里的配图也可以点开看大图。
    //   用文档级委托，不依赖渲染时机（文章正文是异步取回后 innerHTML 进去的）。
    //   文章配图没有生成缩略图，所以正反面传同一张 —— openModal 会自动跳过垫底图，
    //   也就不会去请求一个注定 404 的缩略图。
    document.addEventListener('click', function(e) {
        const t = e.target;
        if (!t || t.tagName !== 'IMG') return;
        if (!t.closest || !t.closest('.article-reader')) return;
        if (t.closest('#imageModal')) return;
        const src = t.currentSrc || t.src;
        if (src) openModal(src, src);
    });

    // ★ 键盘：Esc 关弹窗、左右方向键翻正反面。
    //   stopImmediatePropagation 是必要的：专题灯箱也监听左右方向键（切换景观图），
    //   详情卡片也监听 Esc（关自己）。本处理器在页面加载时就注册了，比它们都早，
    //   因此抢先生效之后可以拦住它们 —— 弹窗开着时，这些键只归弹窗管。
    document.addEventListener('keydown', function(e) {
        if (!imageModalOpen) return;
        if (e.key === 'Escape') { e.stopImmediatePropagation(); closeModal(); return; }
        if (e.key === 'ArrowLeft') { e.stopImmediatePropagation(); e.preventDefault(); modalFlip(-1); return; }
        if (e.key === 'ArrowRight') { e.stopImmediatePropagation(); e.preventDefault(); modalFlip(1); }
    });
}

let lastModalSourceImg = null;
// 图片弹窗是否正开着。详情卡片 / 专题灯箱也监听 Esc，需要靠它做"分层关闭"：
// 弹窗开在它们上面时，Esc 只该关掉最上面那一层。
let imageModalOpen = false;

// ============================================================
// ★★★★★★★ 图片加载淡入 ★★★★★★★
// ============================================================
// CSS 让网格图片在未加载完时保持透明（opacity:0），加载完成后加 .img-loaded 淡入，
// 避免"色块 → 图片"的硬切。三重保障确保任何图片都不会加载完了却一直不显示：
//   ① load 事件（含懒加载后到达的图）
//   ② MutationObserver：插入时就已 complete 的图不会触发 load，需主动补标
//   ③ 定时兜底清扫（先做一次极廉价的 querySelector 短路检查）
// 图片加载中：在 <img> 旁边插一个独立的古钱币层（CSS 见 layout.css 的 .img-loader）。
// ★ 为什么不再把 mask 套在 <img> 上：mask 会把图片内容一起露出来 —— 图片加载到
//   一半时，已经解出来的像素会从古钱币的形状里透出来，占位符带上照片的颜色。
//   图片全程 opacity:0，古钱币是兄弟节点；加载完 loader 淡出、图片淡入。
// 只给“快进入视口”的图片挂：一页可能几十张懒加载图，全挂上动画会白烧 CPU。
const IMG_LOADING_CLASS = 'img-loading';
const IMG_LOADER_CLASS = 'img-loader';
let imgLoadingObserver = null;

function imgLoaderOf(img) {
    const next = img ? img.nextSibling : null;
    return (next && next.nodeType === 1 && next.classList.contains(IMG_LOADER_CLASS)) ? next : null;
}

// 用 offset* 而不是 rect：父节点链上可能有 transform（主页轮播），rect 会被缩放
function placeImgLoader(img, loader) {
    loader.style.left = img.offsetLeft + 'px';
    loader.style.top = img.offsetTop + 'px';
    loader.style.width = img.offsetWidth + 'px';
    loader.style.height = img.offsetHeight + 'px';
}

function hideImgLoader(img, instant) {
    const loader = imgLoaderOf(img);
    if (!loader) return;
    if (instant || prefersReducedMotion()) {
        if (loader.parentNode) loader.remove();
        return;
    }
    loader.classList.add('img-loader-out');
    setTimeout(function () { if (loader.parentNode) loader.remove(); }, 280);
}

function markImageLoaded(img) {
    if (!img || img.tagName !== 'IMG') return;
    const wasLoading = img.classList.contains(IMG_LOADING_CLASS) || !!imgLoaderOf(img);
    img.classList.remove(IMG_LOADING_CLASS);
    if (!img.classList.contains('img-loaded')) {
        img.classList.add('img-loaded');
        // 只有"加载中 → 加载完"这一趟才淡入。
        // ★ 缩略图→原图的二次 load 不加：那时 .img-loaded 已在，再加动画会闪黑一下。
        if (wasLoading && !prefersReducedMotion()) {
            img.classList.add('img-fadein');
            setTimeout(function () { img.classList.remove('img-fadein'); }, 300);
        }
    }
    hideImgLoader(img);
    if (imgLoadingObserver) { try { imgLoadingObserver.unobserve(img); } catch (e) { } }
}

function markImageLoading(img) {
    if (!img || img.tagName !== 'IMG') return;
    if (img.complete) { markImageLoaded(img); return; }
    if (!img.getAttribute('src')) return;
    // 弹窗垫底缩略图不单独挂：它 display:none 时 loader 会留在主图上
    if (img.classList.contains('modal-img-overlay')) return;
    if (!img.offsetWidth && !img.offsetHeight) return;   // 隐藏容器里的图不挂
    img.classList.add(IMG_LOADING_CLASS);
    let loader = imgLoaderOf(img);
    if (!loader) {
        if (!img.parentNode) return;
        loader = document.createElement('span');
        loader.className = IMG_LOADER_CLASS;
        loader.setAttribute('aria-hidden', 'true');
        img.parentNode.insertBefore(loader, img.nextSibling);
        // 父节点要是 static，absolute 会相对更外层定位；加个 relative（不改布局）
        try {
            if (getComputedStyle(img.parentNode).position === 'static') {
                img.parentNode.classList.add('img-loader-host');
            }
        } catch (e) { }
        if (img.classList.contains('modal-img')) loader.classList.add('img-loader--modal');
    }
    loader.classList.remove('img-loader-out');
    placeImgLoader(img, loader);
}

function watchImageLoadState(img) {
    if (!img || img.tagName !== 'IMG') return;
    if (img.complete) { markImageLoaded(img); return; }
    if (imgLoadingObserver) {
        try { imgLoadingObserver.observe(img); } catch (e) { markImageLoading(img); }
    } else {
        markImageLoading(img);
    }
}

function sweepLoadedImages(root) {
    const scope = (root && root.querySelectorAll) ? root : document;
    scope.querySelectorAll('img:not(.img-loaded)').forEach(function (img) {
        // complete 且 naturalWidth 为 0 表示加载失败；也必须标上，否则会一直隐形
        if (img.complete) markImageLoaded(img);
        else watchImageLoadState(img);
    });
}

function setupImageFadeIn() {
    // 古钱币只在图片靠近视口时挂上（加载完/出错就摘）
    if (typeof IntersectionObserver === 'function') {
        imgLoadingObserver = new IntersectionObserver(function (entries) {
            for (const e of entries) {
                const img = e.target;
                if (img.complete) { markImageLoaded(img); continue; }
                if (e.isIntersecting) markImageLoading(img);
                else hideImgLoader(img, true);   // 滚出去先把古钱币摘掉，.img-loading 留着（图片仍然不显示）
            }
        }, { rootMargin: '240px 0px' });
    }

    document.addEventListener('load', function(e) {
        if (e.target && e.target.tagName === 'IMG') markImageLoaded(e.target);
    }, true);

    // 出错时摘掉加载层；后面的 imgFallback 会换成缺图占位
    document.addEventListener('error', function(e) {
        if (e.target && e.target.tagName === 'IMG') {
            e.target.classList.remove(IMG_LOADING_CLASS);
            hideImgLoader(e.target);
            if (imgLoadingObserver) { try { imgLoadingObserver.unobserve(e.target); } catch (e2) { } }
        }
    }, true);

    try {
        const mo = new MutationObserver(function(muts) {
            for (const m of muts) {
                for (const n of m.addedNodes) {
                    if (!n || n.nodeType !== 1) continue;
                    if (n.tagName === 'IMG') {
                        watchImageLoadState(n);
                    } else if (n.querySelectorAll) {
                        n.querySelectorAll('img').forEach(watchImageLoadState);
                    }
                }
            }
        });
        mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {
        // 环境不支持 MutationObserver 时由定时兜底接管
    }

    // 首屏已经渲染出来的图（setup 之前插入的）也要纳入
    sweepLoadedImages();

    // 兜底清扫：只在启动后的一分钟内做有限次数。
    // 之后 load 事件 + MutationObserver 已能覆盖（晚到的懒加载图会触发 load，
    // 插入时就 complete 的图会被 MutationObserver 捕获），无需长期轮询。
    let sweeps = 0;
    const sweepTimer = setInterval(function() {
        if (++sweeps > 30) { clearInterval(sweepTimer); return; }
        sweepLoadedImages();
    }, 2000);
}

// ============================================================
// ★★★★★★★ 图片重试 ★★★★★★★
// ============================================================
let failedImages = new Set();
let retryFab = null;

// ==================== 底部 Tab 栏高度测量 ====================
//
// ★ 为什么必须实测而不能写死：Tab 栏高度由 .tab-item 的 rem 字号决定，而 rem
//   跟着浏览器「默认字号」与「文字缩放」走。按 10px 内边距 + 0.85rem 行盒 +
//   1px 边框估算出来的 41px 只在根字号 16px 时成立，实测：
//     根字号 16px → 41px    根字号 24px → 51px
//     根字号 20px → 46px    根字号 28px → 56px    文字缩放 200% → 61px
//   这个值被 .modal-img / .modal-img-overlay / .modal-content 用来"把弹窗图片
//   盒子停在 Tab 栏之上"，一旦偏小，图片内容就会重新画到 5 个 Tab 上。
//
// ★ 为什么优先用 getBoundingClientRect 而不是 offsetHeight：
//   offsetHeight 会取整；用 rect 保留小数，边界能压得更准。
//   rect.height 已经包含 .bottom-tabbar 自己的 padding-bottom: var(--sab)
//   （Home Indicator 让位），所以不需要再加一次 safe-area。
//
// ★ 兜底值从 16px 临时量一次，而不是读 --tabbar-h 的当前值：后者可能已经被
//   上一轮测量写成内联属性，直接读会把自己套进去（越量越大）。
function measureTabbarHeight() {
    const tb = document.querySelector('.bottom-tabbar');
    if (!tb) return;
    let h = 0;
    try {
        if (typeof tb.getBoundingClientRect === 'function') h = tb.getBoundingClientRect().height;
    } catch (e) { h = 0; }
    if (!(h > 0)) h = tb.offsetHeight || 0;      // 极少数环境下 rect 可能拿不到
    if (!(h > 0)) h = 41;                         // 元素还没布局出来时的最终兜底
    document.documentElement.style.setProperty('--tabbar-h', h + 'px');
}

// 绑定一次即可：初始化时量一次，之后由 ResizeObserver 盯着 Tab 栏自身。
//
// ★ 为什么必须用 ResizeObserver 而不是只靠 window.resize：
//   Tab 栏高度会因"浏览器默认字号 / 文字缩放"而变（见 measureTabbarHeight 的
//   实测表），但这类变化 **Chrome 不派发 window.resize** —— 实测把根字号从
//   16px 改到 28px，Tab 栏从 41px 变成 56px，resize 监听一次都没触发，
//   --tabbar-h 一直停在 41px，弹窗图片盒子因此越过 Tab 栏 15px。
//   ResizeObserver 直接观测元素盒子的变化，与"为什么变"无关，是这里唯一可靠的。
//   另外保留 resize / orientationchange / visualViewport 兜底：
//   横竖屏切换、地址栏收展这类场景它们更早触发。
function setupTabbarMetrics() {
    measureTabbarHeight();
    window.addEventListener('resize', measureTabbarHeight);
    window.addEventListener('orientationchange', measureTabbarHeight);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', measureTabbarHeight);
    if (typeof ResizeObserver === 'function') {
        const tb = document.querySelector('.bottom-tabbar');
        if (tb) {
            if (window.__tabbarRO) window.__tabbarRO.disconnect();
            window.__tabbarRO = new ResizeObserver(measureTabbarHeight);
            window.__tabbarRO.observe(tb);
        }
    }
    // 字体真正就绪后再量一次：Web 字体换入可能改变行盒高度
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(measureTabbarHeight).catch(function () {});
    }
}

function setupImageRetry() {
    document.addEventListener('error', (e) => {
        const t = e.target;
        if (t && t.tagName === 'IMG') {
            failedImages.add(t);
            updateRetryFab();
        }
    }, true);

    document.addEventListener('load', (e) => {
        const t = e.target;
        if (t && t.tagName === 'IMG') {
            // ★ 占位用的透明像素也是"加载成功"，但它代表原图仍然失败：不能从重试队列里
            //   摘掉，否则 FAB 会消失，用户再也没有机会找回真图。所以这里按"src 是不是
            //   那个透明像素"判断，而不是按有没有触发过 load。
            if (t.getAttribute('src') === TRANSPARENT_PIXEL) {
                failedImages.add(t);
            } else {
                t.removeAttribute('data-retry-src');
                if (t.dataset.retryAlt) { t.alt = t.dataset.retryAlt; t.removeAttribute('data-retry-alt'); }
                t.classList.remove('img-failed');   // 真图回来了，撤掉占位
                failedImages.delete(t);
            }
            updateRetryFab();
        }
    }, true);

    // ★ 右下角悬浮球改成液体气泡菜单（liquid-fab.js）：点开有「重新加载图片」与「分享」。
    //   它由 LiquidFab.create() 建立，返回的触发按钮就是 retryFab（保留 #imgRetryFab 与 .show 类，
    //   外面判断"有没有失败图"的口径不变）。脚本没加载出来时退回原来的纯重试圆球。
    if (window.LiquidFab && typeof window.LiquidFab.create === 'function') {
        retryFab = window.LiquidFab.create({
            onRetry: function () { retryFailedImages(); }
        });
    } else {
        retryFab = document.createElement('div');
        retryFab.id = 'imgRetryFab';
        retryFab.className = 'img-retry-fab';
        retryFab.innerHTML = '<span class="fab-icon">⟳</span><span class="fab-count" id="imgRetryCount"></span>';
        retryFab.onclick = () => { retryFailedImages(); };
        document.body.appendChild(retryFab);
    }
    updateRetryFab();
}

function updateRetryFab() {
    if (!retryFab) return;
    const count = failedImages.size;
    const has = count > 0;
    retryFab.classList.toggle('show', has);
    if (window.LiquidFab && typeof window.LiquidFab.setRetryCount === 'function') {
        window.LiquidFab.setRetryCount(count);
        return;
    }
    if (has) {
        const countEl = retryFab.querySelector('.fab-count');
        if (countEl) {
            countEl.textContent = count > 999 ? '999+' : String(count);
            countEl.style.fontSize = count > 999 ? '8px' : (count > 99 ? '9px' : (count > 9 ? '10px' : '12px'));
        }
        retryFab.title = '重新加载未显示的图片（' + count + ' 张）';
    }
}

function retryFailedImages() {
    const list = [...failedImages];
    failedImages.clear();
    updateRetryFab();
    for (const img of list) {
        if (!img.isConnected) continue;
        // ★ 已经落到占位图的，真实地址在 data-retry-src 上（src 此时是占位图）——
        //   不读它就会一遍遍请求占位图，真图永远回不来。
        let src = (img.dataset && img.dataset.retrySrc) || img.getAttribute('src') || img.src;
        if (!src) continue;
        const sep = src.includes('?') ? '&' : '?';
        img.src = src + sep + 'retry=' + Date.now() + Math.random().toString(36).slice(2, 6);
    }
}

// ========== 专题全屏布局 ==========
function applySpecialLayout() {
    const cfg = getSpecialConfigs().find(c => c.id === selectedSpecial);

    if (cfg && typeof syncSpecialGroupChildren === 'function') {
        syncSpecialGroupChildren(cfg);
    }

    const bodyRow = document.querySelector('.body-row');
    const toggleBtn = document.getElementById('sidebarToggle');
    const isMap = !!(cfg && cfg.view === 'map');
    const tree = specialCategoryTree ? specialCategoryTree.find(c => c.id === selectedSpecial) : null;
    const hasSub = !isMap && !!(tree && tree.children && tree.children.length > 0);

    if (isMap || !hasSub) {
        if (bodyRow) {
            // 统一走"收起侧栏"那个入口：用户亲手点 tab 的那一趟会带上收起动画
            // （见 tab-switcher.js 的 bodyRowHideSidebar），程序发起的仍是一帧到位。
            bodyRowHideSidebar();
            bodyRow.classList.remove('special-overview-mode');
        }
        if (toggleBtn) toggleBtn.style.display = 'none';
    } else {
        if (bodyRow) {
            bodyRow.classList.remove('sidebar-hidden');
            bodyRow.classList.remove('special-overview-mode');
        }
        if (toggleBtn) toggleBtn.style.display = '';
    }
}