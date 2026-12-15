// ==================== router.js ====================
// 全站深链接（hash 路由）
//
// ★ 浏览器自带的滚动恢复关掉：站内滚动都在 .view-scroll-container 里，由本站
//   自己的记忆负责；窗口自动滚动会让 F5 之后"页面莫名停在半路"。
try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { }
// ★ 重新打开网站 = 清空上次的导航/搜索/展开/滚动记忆。必须在 home.js 读取
//   dsh:last-route:* 之前执行；router.js 比 home.js 先加载，函数声明也会提升。
clearPersistedRouteMemory();
//
// 为什么用 hash 而不是 History API + path：
//   本站部署在 GitHub Pages 的**项目页**（/collection/ 子路径），没有服务端路由。
//   用 History API 时刷新 /collection/notes/rmb3 会直接 404（除非再维护一份 404.html
//   跳转页）。hash 不需要任何服务端配合，刷新、直接粘贴、收藏、后退全部天然可用。
//
// 为什么集中在这里而不是把 URL 写入散落到各处：
//   全站的导航入口很多（顶部 Tab、侧栏父/子项、搜索结果跳转、文章列表、专题分组…），
//   在每一处都插一次写 URL 极易漏、也极易在后续改动中失效。
//   这里的做法是反过来的：**从当前状态生成 URL**（buildRoute），在几个关键入口调用
//   syncRoute() 即可，新增页面只要保证 currentMode/currentView 等状态正确，URL 自动跟上。
//
// URL 形态（# 后面）：
//   #notes                        纸币概览
//   #coins                        硬币概览
//   #notes/rmb3                   纸币 - 第三套人民币
//   #notes/hk/boc                 纸币 - 香港 - 中银（带子分类）
//   #notes/rmb3/s0/v1/c2          并定位到第 0 系列 / 第 1 品种 / 第 2 枚（自动展开）
//   #notes/search/watermark/水印   按下拉选项搜 water 字段…（见下方 type 段）
//   #articles                     文章列表
//   #articles/12                  第 12 篇文章
//   #articles/c-notes-rmb         文章列表 + 定位到某个侧边栏分类/子分类
//   #articles/q-水印/sm-title      文章列表 + 标题搜索"水印"
//   #articles/12/c-notes-rmb      文章 + 分类同时定位（各段可任意顺序）
//   #special                      方寸之间概览
//   #special/<configId>           某个专题
//   #special/<configId>/g<分组>    专题 + 定位到侧边栏子类（面额/年代…）
//   #settings                     设置
//
// 页面内锚点（搜索结果里的 #item-... 之类）不受影响：本路由器只认上面这些前缀，
// 认不出来的 hash 一律忽略（不报错、不改状态），避免将来加锚点时互相打断。
//
// ★ 历史记录策略：全程只用 replaceState，**不新增任何历史记录**。
//   本站的浏览方式是"连续点很多分类/条目"，若每次跳转都 push 一条历史，
//   用户要退出本站得按几十次后退键 —— 后退键被站点绑架了。
//   现在整个浏览过程只占一条历史记录，后退直接回到进入本站之前的页面。
//   地址栏依然实时反映当前位置，所以分享、收藏、刷新还原都不受影响。
//   细节见 syncRoute() 的注释。

// ========== 路由状态 ==========
let routerReady = false;
// ★ 重入保护：applyRoute() 会调用 enter* 系列函数，那些函数内部又会调用
//   syncRoute()。没有这个标记就会二次写 URL（并把 hashchange 再次触发）。
let applyingRoute = false;
// 上一次写进地址栏的 URL，用于避免重复 replaceState
let lastRoute = null;

// ========== 从当前状态生成 hash ==========
// 返回不带 '#' 的片段
function buildRoute() {
    const seg = [];

    // ---------- 设置页优先（它盖在任意板块之上） ----------
    if (isSettingsMode) return 'settings';

    // ---------- 文章板块 ----------
    if (currentMode === MODE.ARTICLES) {
        seg.push('articles');
        if (currentArticleView === VIEW.READER && currentArticleIndex >= 0) {
            // ★ 篇段用"稳定键"（a-<slug>）而不是序号：序号是 collectedArticles 的全局下标，
            //   前面增删一篇就会让分享出去的链接指到**别的**文章（用户报的问题，见
            //   article.js 顶部 articleSlugOf 的说明）。生成与解析都收口在
            //   articleRouteSegment() / articleIndexOfSlug() 里，别在这儿手拼。
            seg.push((typeof articleRouteSegment === 'function')
                ? articleRouteSegment(currentArticleIndex)
                : String(currentArticleIndex));
        }
        // ★ 侧边栏选中的分类/子分类也要进 URL，否则文章深链接"不灵敏"：
        //   同一个 #articles/12 会因为侧边栏停在不同分类而显示不同的列表，
        //   点开某分类后复制链接给别人，对方看到的却是全部分类。
        //   用 c- 前缀避免和纯数字的文章序号混淆，值编码后写进去。
        if (currentArticleCategory && currentArticleCategory !== 'all') {
            seg.push('c-' + encodeURIComponent(currentArticleCategory));
        }
        // ★ 搜索了但还没点进文章的那种状态也要能分享（用户报："搜索了东西但是没有
        //   点击进去的，确实可以加上深链接"）。关键词与搜索模式都要带上 ——
        //   只带关键词的话，别人打开会停在自己的模式上，而"标/全"下同一个词的
        //   结果集完全不同。
        if (articleSearchKeyword) {
            seg.push('q-' + encodeURIComponent(articleSearchKeyword));
            seg.push('sm-' + (articleSearchMode === 'fulltext' ? 'fulltext' : 'title'));
        }
        return seg.join('/');
    }

    // ---------- 设置/文章之外的板块 ----------
    if (currentMode === MODE.SPECIAL) {
        seg.push('special');
        if (selectedSpecial !== null && selectedSpecial !== undefined) {
            seg.push(String(selectedSpecial));
            // ★ 侧边栏子类（面额/年代…）：currentSubId 就是被选中的那一项。
            //   编号是通用的 —— 面额专题的 "10000元"、年份专题的 "1990s"、
            //   以及**将来任何按 groupBy 自动分组的专题**都用同一个变量，
            //   所以这里不必认识任何具体专题，新增专题自动获得精确深链接。
            //   用 g 前缀与 view-/order-/y-/m- 等子视图段区分开。
            if (currentSubId !== null && currentSubId !== undefined && currentSubId !== '') {
                seg.push('g' + encodeURIComponent(String(currentSubId)));
            }
            // ★★ 下面这些"子视图段"**只属于它自己的专题**（用户实测的 bug）：
            //   在山河切到"列表"→ 返回专题 → 再打开别的专题，别的专题的深链里
            //   就带上了 view-list；刷新时还原端又拿这个段去切山河视图 ⇒ 报错。
            //   根因：shanheViewMode / timelineSortOrder / timelineFilter* 都是**全局变量**，
            //   切专题时不会重置，所以写入端必须按"当前是不是它的专题"收口
            //   （还原端 applyRoute 里另有一道同样的守门，手改/旧链接也不会再出事）。
            const isShanheSpecial = String(selectedSpecial) === 'shanhe';
            const isTimelineSpecial = String(selectedSpecial) === 'timeline';
            // 山河专题的两个视图
            if (isShanheSpecial && typeof shanheViewMode === 'string' && shanheViewMode !== 'map') {
                seg.push('view-' + shanheViewMode);
            }
            // 时间轴专题的排序与筛选（只在非默认值时才写进 URL，保持链接简短）
            if (isTimelineSpecial && typeof timelineSortOrder === 'string' && timelineSortOrder !== 'desc') {
                seg.push('order-' + timelineSortOrder);
            }
            if (isTimelineSpecial && typeof timelineFilterYear === 'string' && timelineFilterYear && timelineFilterYear !== '全部') {
                seg.push('y-' + encodeURIComponent(timelineFilterYear));
            }
            if (isTimelineSpecial && typeof timelineFilterMonth === 'string' && timelineFilterMonth && timelineFilterMonth !== '全部') {
                seg.push('m-' + encodeURIComponent(timelineFilterMonth));
            }
        }
        return seg.join('/');
    }

    // ★ 兜底：纸币/硬币（以及将来任何同类板块）的段名从注册表取，
    //   原来是 `if (currentMode === MODE.COINS) seg.push('coins'); else seg.push('notes');`
    //   —— 那种写法新增板块会被静默当成纸币写进地址栏。
    const curDef = (typeof getModeDef === 'function') ? getModeDef() : null;
    seg.push((curDef && curDef.urlSegment) || currentMode);

    // ---------- 视图 ----------
    if (currentView === VIEW.SEARCH) {
        seg.push('search');
        // 用一个便于人读的前缀段放 type，关键词放最后一段
        if (currentSearchType && currentSearchType !== SEARCH_TYPE.ALL) {
            seg.push(String(currentSearchType));
        }
        if (currentSearchKeyword) seg.push(encodeURIComponent(currentSearchKeyword));
        return seg.join('/');
    }

    if (currentView === VIEW.CATEGORY && currentCategoryId) {
        seg.push(String(currentCategoryId));
        if (currentSubId) seg.push(String(currentSubId));

        // ★ 展开段：把"用户此刻展开了哪些系列/品种"编进 URL，让分类页链接可精确还原。
        //   形态：<mode>/<catId>[/<subId>]/s<i[,i...]>[/v<si.vi[,si.vi...]>]
        //   例：#notes/rmb/rmb3/s1,3/v1.0,3.2
        //   （parseRoute 一直能解析 s<i>/v<j> 单值形式，这里扩展为逗号列表，
        //     并保持对旧单值链接的兼容 —— 用户可能已经把老链接分享出去了。）
        //
        //   ★ 为什么是列表：手风琴本来就允许同时展开多个，只写一条的话
        //     用户展开了 3 个系列、分享出去只剩最上面那个（用户报告的问题）。
        //
        //   ★ 归属用 focusOwner 校验，不用 focusScope：
        //     focusScope 是"最近写入的作用域"，渲染分类页那一刻会被提前改成新分类，
        //     而序号还是旧分类的 —— 那时用 focusScope 校验会误判为合法
        //     （实测：从 rmb3 切到纪念钞，地址栏一度变成 #notes/commemorative/s1/v0）。
        //     focusOwner 只在"确定序号归属"时写入，与渲染时机无关。
        //   ★ 顺序即 DOM 序，天然稳定；这里再兜一层防御性排序与去重，
        //     避免任何上游异常产出 s3,1 这种看着就乱、也没法比较的链接。
        if (focusOwner === getCategoryScope() && focusSeries && focusSeries.length) {
            const seriesList = [...new Set(focusSeries)].filter(n => Number.isFinite(n)).sort((a, b) => a - b);
            if (seriesList.length) {
                seg.push('s' + seriesList.join(','));
                // 品种只在它的系列也展开时才写 —— 系列没展开的品种是肉眼看不到的，
                // 写进去会让链接声称一个用户此刻看不见的状态。
                const seriesSet = new Set(seriesList);
                const varietyList = [...new Set(focusVariety || [])].filter(k => {
                    const si = parseInt(String(k).split('.')[0], 10);
                    return Number.isFinite(si) && seriesSet.has(si);
                }).sort((a, b) => {
                    const [as, av] = String(a).split('.').map(Number), [bs, bv] = String(b).split('.').map(Number);
                    return (as - bs) || (av - bv);
                });
                if (varietyList.length) seg.push('v' + varietyList.join(','));
            }
        }
    }
    return seg.join('/');
}

// ========== 把 hash 解析成路由对象 ==========
//
// ★ 把 "s1,3" 这种列表段拆成数字数组。
//   同时兼容**旧的单值形式**（s1 / v2）：老链接可能已经被分享出去或存进书签，
//   不能让它们失效。两种形式在这里统一成列表，下游只处理列表。
function parseIdxList(raw) {
    if (raw === undefined || raw === null || raw === '') return [];
    const out = [];
    for (const piece of String(raw).split(',')) {
        const n = parseInt(piece, 10);
        if (Number.isFinite(n)) out.push(n);
    }
    return [...new Set(out)];
}

// ★ 品种段：新形式 "v1.0,3.2"（si.vi 对，能跨系列、能精确还原多个），
//   旧形式 "v2"（只有品种号，系列取同一个 s 段的值）。
function parseVarietyList(raw) {
    if (raw === undefined || raw === null || raw === '') return { pairs: [], bare: [] };
    const pairs = [], bare = [];
    for (const piece of String(raw).split(',')) {
        const m = /^(\d+)\.(\d+)$/.exec(piece.trim());
        if (m) { pairs.push([parseInt(m[1], 10), parseInt(m[2], 10)]); continue; }
        const n = parseInt(piece, 10);
        if (Number.isFinite(n)) bare.push(n);
    }
    return { pairs, bare: [...new Set(bare)] };
}

function parseRoute(hash) {
    const raw = String(hash || '').replace(/^#/, '').replace(/^\/+/, '');
    if (!raw) return null;
    const parts = raw.split('/').filter(p => p !== '');
    if (parts.length === 0) return null;

    const head = parts[0];

    // ★ 段名 → 板块统一由注册表解析（core.js 的 MODE_URL_SEGMENTS）。
    //   这里只留每个板块**特有的**子段解析：settings 没有、articles 带文章序号、
    //   special 带专题 id 与视图/排序/筛选段。
    //   原来每个板块各写一条 `head === 'xxx'`，新增板块时如果忘了回这里加，
    //   就会出现"页面上能切过去、但地址栏认不出来"这种最难查的半坏状态。
    const headMode = (typeof modeFromUrlSegment === 'function') ? modeFromUrlSegment(head) : null;

    if (headMode === MODE.SETTINGS) return { mode: 'settings' };

    if (headMode === MODE.ARTICLES) {
        // ★ 篇段 / 分类段 / 搜索段可以任意顺序出现，所以逐段判定而不是写死
        //   parts[1]/parts[2]：#articles/a-<slug>、#articles/c-xxx、#articles/q-水印/sm-title
        //   以及它们的任意组合都认。
        const r = { mode: 'articles', articleIndex: -1, articleSegment: null, articleSlug: null, categoryId: null, searchKeyword: undefined, searchMode: null };
        for (const p of parts.slice(1)) {
            if (p.startsWith('c-')) { r.categoryId = safeDecode(p.slice(2)); continue; }
            if (p.startsWith('q-')) { r.searchKeyword = safeDecode(p.slice(2)); continue; }
            if (p.startsWith('sm-')) {
                const m = p.slice(3);
                if (m === 'title' || m === 'fulltext') r.searchMode = m;
                continue;
            }
            // ★ fz-on / fz-off 是老版本的模糊开关段，现在模糊改成了「我的」里的
            //   持久化设置（不再是每条链接都带的状态），这里**照旧吞掉不报错**，
            //   免得老链接落到 parseInt 上被当成文章序号。
            if (p.startsWith('fz-')) continue;
            // ★ a-<slug>：文章的"稳定键"段（新链接）。这里**只原样记下来**，不解析成下标 ——
            //   收集文章是惰性的（只在进入文章板块时才跑），首次直进深链接时
            //   collectedArticles 还是空数组，在这儿解析一律得 -1，
            //   分享出去的链接会静默退化成"打开列表页"。真正的解析在 enterArticlesTab()。
            //   原样记下来还兼职一件事：shareScopeOf 要用它拼范围（范围必须是 hash 的前缀）。
            if (p.startsWith('a-')) { r.articleSegment = p; r.articleSlug = safeDecode(p.slice(2)); continue; }
            const idx = parseInt(p, 10);
            if (Number.isFinite(idx)) { r.articleIndex = idx; r.articleSegment = p; }
        }
        return r;
    }

    if (headMode === MODE.SPECIAL) {
        const r = { mode: 'special', configId: parts.length > 1 ? safeDecode(parts[1]) : null };
        // 余下片段是专题子视图参数：view-list / order-asc / y-2020 / m-5 / g<子类>
        for (const p of parts.slice(2)) {
            if (p.startsWith('g')) r.groupId = safeDecode(p.slice(1));
            else if (p.startsWith('view-')) r.shanheView = p.slice(5);
            else if (p.startsWith('order-')) r.timelineOrder = p.slice(6);
            else if (p.startsWith('y-')) r.timelineYear = safeDecode(p.slice(2));
            else if (p.startsWith('m-')) r.timelineMonth = safeDecode(p.slice(2));
        }
        return r;
    }
    // ★ 这一段是"分类树型板块"（纸币/硬币，以及将来任何同类板块）的通用解析：
    //   段名 → 板块由注册表解析，所以新增板块只要在 core.js 的 MODE_URL_SEGMENTS
    //   里加一行，深链接就能用，不必回这里加 `head === 'xxx'`。
    //   下面 rest 的解析（search / 分类 / s,v,c 展开段）对这些板块是同一套语义。
    const collectionMode = (typeof modeFromUrlSegment === 'function') ? modeFromUrlSegment(head) : null;
    if (collectionMode && (typeof isCollectionMode !== 'function' || isCollectionMode(collectionMode))) {
        const mode = collectionMode;
        // 余下片段：可能什么都有，逐段判定
        const rest = parts.slice(1);

        // 搜索：<mode>/search[/<type>][/<keyword>]
        if (rest[0] === 'search') {
            const typeRaw = rest[1];
            const knownTypes = Object.values(SEARCH_TYPE);
            let type = SEARCH_TYPE.ALL, kw = '';
            if (typeRaw && knownTypes.includes(typeRaw)) {
                type = typeRaw;
                kw = rest.length > 2 ? safeDecode(rest.slice(2).join('/')) : '';
            } else {
                kw = rest.length > 1 ? safeDecode(rest.slice(1).join('/')) : '';
            }
            return { mode, view: VIEW.SEARCH, searchType: type, searchKeyword: kw };
        }

        if (rest.length === 0) return { mode, view: VIEW.OVERVIEW };

        // 分类：<mode>/<catId>[/<subId>][/s<i[,i]>][/v<si.vi[,si.vi]>][/c<k>]
        // ★ 判定"第二段是不是子分类"时，要把带逗号/小数点的序号段也认出来，
        //   否则 #notes/rmb3/s1,3 中的 "s1,3" 会被当成子分类 id。
        //   旧写法只认 /^[svc]\d+$/，遇到列表段就漏判。
        const r = {
            mode,
            view: VIEW.CATEGORY,
            catId: safeDecode(rest[0]),
            subId: rest[1] && !/^[svc][\d.,]+$/.test(rest[1]) ? safeDecode(rest[1]) : null
        };
        // 展开段：s / v / c 任意组合、任意顺序；s/v 支持逗号列表
        for (const p of rest) {
            const m = /^([svc])([\d.,]+)$/.exec(p);
            if (!m) continue;
            if (m[1] === 's') {
                r.sIdxList = parseIdxList(m[2]);
            } else if (m[1] === 'v') {
                const { pairs, bare } = parseVarietyList(m[2]);
                r.vPairList = pairs;
                r.vBareList = bare;
            } else {
                const n = parseInt(m[2], 10);
                if (Number.isFinite(n)) r.cIdx = n;
            }
        }
        // ★ 兼容旧链接：把单独的 s<i> / v<j> 也暴露成 sIdx/vIdx。
        //   优先取列表首项（旧链接本来就只有一条），列表为空时为 undefined。
        if (r.sIdxList && r.sIdxList.length) r.sIdx = r.sIdxList[0];
        if (r.vBareList && r.vBareList.length) r.vIdx = r.vBareList[0];
        return r;
    }

    // 认不出来 → 忽略（不抛错、不改状态）
    return null;
}

function safeDecode(s) {
    try { return decodeURIComponent(s); } catch { return s; }
}

// ========== 事件绑定表 ==========
// 路由靠**模拟点击**对应入口来应用状态，而不是直接改内部变量。
// 原因：各板块的进入函数（enterNotesOrCoinsTab / enterArticlesTab / enterSettingsFromTab…）
// 除了设置状态，还负责 Tab 高亮、搜索框回填、容器切换、动画等一整套副作用；
// 直接改状态会漏掉这些，出现"URL 对了但界面不对"。
// 模拟点击让路由与手动操作走**同一条代码路径**，行为天然一致。

function tick(fn, ms) {
    // 统一的"等布局/动画稳定后执行"，比散落的 setTimeout 更容易统一调整
    return setTimeout(fn, ms === undefined ? 60 : ms);
}

// 等待某条件成立（带超时），用于等异步渲染出节点
function waitFor(cond, timeout) {
    return new Promise(resolve => {
        const t0 = Date.now();
        (function poll() {
            let ok = false;
            try { ok = !!cond(); } catch { ok = false; }
            if (ok) return resolve(true);
            if (Date.now() - t0 > (timeout || 2500)) return resolve(false);
            requestAnimationFrame(poll);
        })();
    });
}

// ========== 应用路由 ==========
async function applyRoute(hash, opts) {
    const route = parseRoute(hash);
    if (!route) return false;

    applyingRoute = true;
    // ★ 框架重入动画：同板块内下钻（列表 → 详情）不走 switchViewContainer，
    //   只经过 applyRoute ⇒ 这里也要触发一次，否则"点进卡片"框架是硬跳（用户 2026-12 的反馈）。
    if (typeof window.dshChromeAnim === 'function') window.dshChromeAnim();
    try {
        // ★ 先把目标板块的 modeStates 重置为"空白"，再交给 enter* 函数：
        //   那些函数是从 modeStates[mode] 里恢复状态的（saved.xxx），
        //   不重置的话，浏览器里已有的浏览状态会盖掉 URL 里写的状态。
        //   （这也是"复制链接发给别人能打开正确页面"的前提 —— 别人没有你的浏览状态。）
        if (route.mode === 'notes' || route.mode === 'coins') {
            const blank = {
                currentView: VIEW.OVERVIEW,
                currentCategoryId: null,
                currentSubId: null,
                currentSearchKeyword: '',
                currentSearchType: SEARCH_TYPE.ALL,
                expandedSeries: [],
                expandedVarieties: [],
                focusOwner: null,
                focusScope: null,
                focusSeries: [],
                focusVariety: [],
                overviewScrollY: 0,
                categoryScrollY: 0,
                searchScrollY: 0
            };
            if (route.view === VIEW.SEARCH) {
                blank.currentView = VIEW.SEARCH;
                blank.currentSearchKeyword = route.searchKeyword || '';
                blank.currentSearchType = route.searchType || SEARCH_TYPE.ALL;
            } else if (route.view === VIEW.CATEGORY) {
                blank.currentView = VIEW.CATEGORY;
                blank.currentCategoryId = route.catId || null;
                blank.currentSubId = route.subId || null;
                // ★ 展开段的序号必须**在这里**就写进快照。
                //   enterNotesOrCoinsTab() 是从 modeStates[mode] 恢复全局 focus* 的，
                //   而 renderSeriesList() 又是在 enter* **内部**跑的。
                //   若等到 enter* 之后再设全局，renderSeriesList() 看到的还是空数组 ——
                //   实测正是如此：它把 modeStates 里的序号又写回了空，URL 的展开段被抹掉。
                //   （focusOwner/scope 留空，由 renderSeriesList() 在渲染时补上。）
                //
                //   ★ 品种统一成 "si.vi" 形式：
                //     新链接直接给 v1.0,3.2 这样的对；旧链接给的是单独的 v<j>，
                //     此时品种号归属于同一个 s 段（旧语义就是"这个系列的某个品种"）。
                const sList = (route.sIdxList && route.sIdxList.length)
                    ? route.sIdxList.slice()
                    : ((route.sIdx === undefined) ? [] : [route.sIdx]);
                const vList = [];
                for (const pair of (route.vPairList || [])) vList.push(pair[0] + '.' + pair[1]);
                for (const vi of (route.vBareList || [])) {
                    const host = sList.length ? sList[0] : 0;
                    vList.push(host + '.' + vi);
                }
                // ★ 只有 v 段、没有 s 段的链接（用户实测 #notes/rmb/rmb3/v2 就是这种）：
                //   原来的写法是 vList 算出来了，却卡在 `if (sList.length)` 里没写进快照，
                //   于是"链接里写着展开、页面却没展开"，紧接着 syncRoute() 按页面状态
                //   重写地址栏 ⇒ v 段被抹掉。这里改成"品种指向的系列也算展开"：
                //   系列号从 v 段的 si 分量推出来（旧语义就是 sList[0] 或 0）。
                const seriesFromV = [];
                for (const k of vList) {
                    const si = parseInt(String(k).split('.')[0], 10);
                    if (Number.isFinite(si)) seriesFromV.push(si);
                }
                const mergedSeries = [...new Set(sList.concat(seriesFromV))].sort((a, b) => a - b);
                if (mergedSeries.length) {
                    blank.focusSeries = mergedSeries;
                    blank.focusVariety = vList;
                }
            }
            modeStates[route.mode] = Object.assign({}, modeStates[route.mode] || {}, blank);
        } else if (route.mode === 'articles') {
            // ★ 搜索关键词与搜索模式也要还原（搜索了但没点进文章的那种状态）：
            //   交给 enterArticlesTab 走 articleState 恢复，与分类/序号同一条路径。
            //   全文字搜索必须先等 preloadAllArticles() 把正文索引建好，
            //   否则过滤会得到空列表 —— 那段在下面 applyRoute 的文章分支里做。
            if (route.searchKeyword !== undefined && route.searchKeyword !== null) {
                articleState = Object.assign({}, articleState, { searchKeyword: route.searchKeyword });
            }
            if (route.searchMode) articleSearchMode = route.searchMode;
            articleState = Object.assign({}, articleState, {
                currentView: (route.articleIndex >= 0 || route.articleSlug) ? VIEW.READER : VIEW.LIST,
                currentIndex: route.articleIndex >= 0 ? route.articleIndex : -1,
                // ★ 稳定键原样带进快照：此刻数据可能还没收集，解析不了 → 放到
                //   enterArticlesTab()（它在 collectAllArticles() 之后，那里才认得 slug）。
                //   没有键就显式清掉，免得上一篇文章的键在这里复活。
                articleSlug: route.articleSlug || null,
                // ★ 分类也要吃进快照：enterArticlesTab 是从 articleState 恢复
                //   currentArticleCategory 的，不写的话链接里的分类段无效。
                currentCategory: route.categoryId || 'all',
                listScrollY: 0,
                readerScrollY: 0
            });
        }

        // ★ 清空各视图容器：enter* 只在"容器为空"时才重新渲染，
        //   不清的话 URL 里写的分类/搜索就不会生效（会停在原页面上）。
        // ★ 例外：裸概览路由（#notes / #coins，无分类、无搜索）和 #settings 的容器内容与 URL 无关，
        //   保留它们能省掉一次全量重渲染（实测 #notes 103ms → ~30–50ms，主页点图版的动画因此
        //   能立刻开始，而不是先冻~100ms）。分类/搜索/文章/专题仍然全量作废。
        const keepViews = route.mode === 'settings'
            || ((route.mode === 'notes' || route.mode === 'coins') && route.view === VIEW.OVERVIEW);
        if (!keepViews && typeof invalidateRenderedViews === 'function') invalidateRenderedViews();

        // ---------- 设置页 ----------
        if (route.mode === 'settings') {
            if (typeof enterSettings === 'function') enterSettings();
            return true;
        }

        // ---------- 文章 ----------
        if (route.mode === 'articles') {
            // ★ 全文模式必须先等正文索引就绪：getFilteredArticles() 在 fulltext 下
            //   查的是 articlePlainTextCache，索引没建好就过滤会得到空列表
            //   （用户会以为"链接坏了"）。title 模式只比标题，不必等。
            if (route.searchKeyword && route.searchMode === 'fulltext'
                && typeof preloadAllArticles === 'function') {
                try { await preloadAllArticles(); } catch (e) { /* 索引失败就退化成标题模式的结果 */ }
            }
            if (typeof enterArticlesTab === 'function') await enterArticlesTab();
            // ★ 搜索框要回填成链接里的关键词，否则界面显示"空搜索框 + 有结果的列表"。
            if (route.searchKeyword) {
                const inp = document.getElementById('searchInput');
                if (inp && inp.value !== route.searchKeyword) inp.value = route.searchKeyword;
                if (typeof renderArticleList === 'function') renderArticleList(true);
            }
            // 搜索模式的按钮文案（"标"/"全"）也要跟上
            if (route.searchMode && typeof updateSearchUIForMode === 'function') updateSearchUIForMode();
            return true;
        }

        // ---------- 专题 ----------
        if (route.mode === 'special') {
            if (typeof enterSpecialFromTab === 'function') enterSpecialFromTab();
            if (route.configId && route.configId !== 'overview') {
                await waitFor(() => typeof onSpecialOverviewItemClick === 'function');
                tick(() => {
                    try { onSpecialOverviewItemClick(route.configId, route.groupId || null); }
                    catch (e) { console.warn('[router] 打开专题失败:', route.configId, e); }
                }, 80);
                // 子视图参数（山河列表视图 / 时间轴排序与筛选）
                // ★ 有 groupId 时也要等，因为分组是异步（数据/树）就绪后才建出来的。
                if (route.shanheView || route.timelineOrder || route.timelineYear || route.timelineMonth || route.groupId) {
                    await waitFor(() => selectedSpecial === route.configId, 1500);
                    tick(() => applySpecialSubView(route), 160);
                }
            }
            return true;
        }

        // ---------- 纸币 / 硬币 ----------
        // ★ 展开信息要在 enter* **之前**登记：enter* 内部的 renderSeriesList()
        //   会消费它并直接生成已展开的标记（见 core.js 的 pendingReveal 注释）。
        //   主流程的 enter* 走 modeStates 里的 expandedSeries/expandedVarieties，
        //   这里单独给"路由指定的那些"再补一次，保证它们一定展开。
        //
        //   ★ 传列表而不是单值：深链接可以带多个系列/品种（#…/s1,3/v1.0,3.2），
        //     渲染时要一次性把**全部**目标都标成已展开 —— 若只传第一个，
        //     链接里其余的条目会打开后保持收起，等于链接说了不算。
        //   ★ 判据不能只看 s 段：用户实测的 #notes/rmb/rmb3/v2 只有品种段，
        //     route.sIdx 是 undefined ⇒ pendingReveal 从来没被登记 ⇒ 品种不展开 ⇒
        //     紧接着 syncRoute() 按"眼前什么都没展开"重写地址栏，v 段就被抹掉了。
        //     所以这里只要有**任何一种**展开段（s / v / c）就登记，并从 v 段
        //     反推出它所属的系列一并展开（品种在收起的系列里是看不见的）。
        const revealSeries = [];
        for (const n of (route.sIdxList || [])) if (revealSeries.indexOf(n) < 0) revealSeries.push(n);
        if (route.sIdx !== undefined && revealSeries.indexOf(route.sIdx) < 0) revealSeries.push(route.sIdx);
        for (const pair of (route.vPairList || [])) if (revealSeries.indexOf(pair[0]) < 0) revealSeries.push(pair[0]);
        for (const vi of (route.vBareList || [])) {
            const host = revealSeries.length ? revealSeries[0] : 0;
            if (revealSeries.indexOf(host) < 0) revealSeries.push(host);
        }
        const hasRevealSeg = revealSeries.length > 0
            || route.cIdx !== undefined || route.sIdx !== undefined;
        if (route.view === VIEW.CATEGORY && hasRevealSeg) {
            pendingReveal = {
                // 与 category-view.js 里 renderSeriesList 的匹配口径一致
                catId: String(route.subId || route.catId || ''),
                sIdx: (route.sIdx === undefined) ? revealSeries[0] : route.sIdx,
                sIdxList: revealSeries,
                vPairList: (route.vPairList || []).map(p => [p[0], p[1]]),
                vIdx: (route.vIdx === undefined) ? null : route.vIdx,
                cIdx: (route.cIdx === undefined) ? null : route.cIdx
            };
        }
        if (typeof enterNotesOrCoinsTab === 'function') enterNotesOrCoinsTab(route.mode);

        // 搜索视图：enter* 内部会按 saved.currentSearchKeyword 渲染，通常已够；
        // 这里再兜一次，确保关键词真的进了搜索框与结果区。
        if (route.view === VIEW.SEARCH && route.searchKeyword) {
            const inp = document.getElementById('searchInput');
            if (inp && inp.value !== route.searchKeyword) {
                inp.value = route.searchKeyword;
                if (typeof doSearch === 'function') doSearch();
            }
        }

        // 定位到具体条目：展开对应手风琴并滚到视野中央
        if (route.view === VIEW.CATEGORY && route.sIdx !== undefined) {
            await revealCopyInCategory(route, opts);
        }

        return true;
    } finally {
        applyingRoute = false;
    }

    // ★ 收尾时**确定性**地把地址栏与真实状态对齐一次。
    //   为什么需要这一步：applyRoute 全程抑制 syncRoute（避免回写打架），
    //   于是"链接里写了什么"和"界面实际能呈现出什么"可能不一致：
    //     · 旧格式 #…/s1/v0 要规范化成 #…/s1/v1.0
    //     · 越界 #…/s99/v7 一个系列都展不开，应纠正回真实状态
    //     · 越界混在有效里 #…/s0,99 应只留 s0
    //   不这么做的话，地址栏"显示一个做不到的状态"，用户复制出去还是坏的。
    //   （这一步必须放在 finally **之后** —— applyingRoute 还是 true 时 syncRoute 会直接返回。）
    syncFocusAndRoute();
}

// 展开并滚动到路由指定的条目。
// 约定（与 category-view.js 渲染时写入的属性对应）：
//   系列体 body-<scope>-s<si>、品种列表 list-<scope>-v<si>-<vi>、条目 data-copy-vindex
// ★ 所有查询都限定在**当前活动容器**内（scopeAccordionLookup / findCopyElement），
//   因为视图容器是复用的 —— 隐藏容器里残留着其它分类的同序号节点，
//   用 document.getElementById 会命中错误的那个（审查报告 B7）。
//
// ★ 支持多条：链接可以是 #…/s1,3/v1.0,3.2，这里把每个目标都打开，
//   滚动条只滚到**第一个**目标（滚多个等于没滚，最后一个是随机的）。
async function revealCopyInCategory(route, opts) {
    // 归一成"要处理的目标列表"：新链接给 sIdxList/vPairList，旧调用方给单个 sIdx/vIdx
    const sTargets = (route.sIdxList && route.sIdxList.length)
        ? route.sIdxList.slice()
        : ((route.sIdx === undefined || route.sIdx === null) ? [] : [route.sIdx]);
    if (!sTargets.length) return;

    // 每个系列要打开哪些品种（si -> [vi...]）
    const vBySeries = new Map();
    for (const pair of (route.vPairList || [])) {
        if (!vBySeries.has(pair[0])) vBySeries.set(pair[0], []);
        vBySeries.get(pair[0]).push(pair[1]);
    }
    if (route.vIdx !== undefined && route.vIdx !== null) {
        const host = sTargets[0];
        if (!vBySeries.has(host)) vBySeries.set(host, []);
        vBySeries.get(host).push(route.vIdx);
    }

    const scope = getCategoryScope();
    const firstSi = sTargets[0];
    const firstId = seriesScopeId(scope, firstSi);

    await waitFor(() => scopeAccordionLookup('body-' + firstId));

    // 先同步把**所有**目标系列标成已展开。
    // ★ 用 classList/内联样式直接改，而不是逐个 toggleSeries()：
    //   toggleSeries 会各自跑一段高度过渡动画，几十个目标叠加起来又慢又抖；
    //   而且它每次末尾都 syncFocusAndRoute()，中途态会被写进地址栏。
    //   这里一次性把 DOM 改到位，末尾统一 sync 一次即可。
    const openSeriesEl = (si) => {
        const sid = seriesScopeId(scope, si);
        const body = scopeAccordionLookup('body-' + sid);
        if (!body) return null;
        if (!body.classList.contains('open')) {
            body.classList.add('open');
            body.style.maxHeight = 'none';
            body.style.opacity = '1';
        }
        const icon = scopeAccordionLookup('icon-' + sid);
        if (icon && !icon.classList.contains('open')) icon.classList.add('open');
        return body;
    };
    const openVarietyEl = (si, vi) => {
        const vid = varietyScopeId(scope, si, vi);
        const list = scopeAccordionLookup('list-' + vid);
        if (!list) return null;
        if (!list.classList.contains('open')) {
            list.classList.add('open');
            list.style.maxHeight = 'none';
            list.style.opacity = '1';
        }
        const icon = scopeAccordionLookup('icon-' + vid);
        if (icon && !icon.classList.contains('open')) icon.classList.add('open');
        return list;
    };

    for (const si of sTargets) openSeriesEl(si);
    for (const [si, vis] of vBySeries) {
        if (!sTargets.includes(si)) continue;   // 系列没展开的品种不开（与 buildRoute 的口径一致）
        for (const vi of vis) openVarietyEl(si, vi);
    }

    // 地址栏跟上真实展开态。
    // ★ 必须放在下面的 tick 里，不能放在这里：此刻 DOM 未必就绪
    //   （waitFor 没等到时函数已经 return 了），而且概览跳转会在渲染后
    //   调 closeAllAccordions() 把刚展开的收掉 —— 那之后再同步才是最终状态。
    const syncAfter = () => {
        if (typeof syncFocusAndRoute === 'function') syncFocusAndRoute();
    };

    // 滚动只针对第一个目标；无品种系列的条目列表是**永久展开**的，
    // 但跳转流程会在渲染后调用 closeAllAccordions()，一旦被收起系列体的
    // scrollHeight 就会变成 0（"三角形转了但不展开"），所以这里仍显式确保它是开的。
    // 在指定的系列/品种容器里按 cIdx 找**那一条**。
    // ★ 不能再用全容器 findCopyElement(v,c)：data-acc-v + data-copy-vindex 在每个系列里
    //   都会重复，深系列会命中前面系列的同序号条目，滚到错误位置（用户 2026-12：
    //   "搜索结果点进去不滚到对应位置"）。限定在目标系列/品种里查，序号才是唯一的。
    const copyIn = (root, cIdx) => {
        if (!root || cIdx === undefined || cIdx === null) return null;
        return root.querySelector('.copy-item[data-copy-vindex="' + cIdx + '"]');
    };

    tick(() => {
        const seriesBody = scopeAccordionLookup('body-' + firstId);
        const firstVis = vBySeries.get(firstSi) || [];
        if (firstVis.length) {
            const vid = varietyScopeId(scope, firstSi, firstVis[0]);
            const vList = scopeAccordionLookup('list-' + vid);
            syncAfter();
            tick(() => {
                const target = copyIn(vList, route.cIdx);
                const el = target || vList || seriesBody;
                // ★ 从主页图版"恢复上次位置"时不要滚到系列：那会覆盖刚恢复的滚动位置。
                //   opts.noRevealScroll 只在 home.js 的记忆恢复路径上传。
                if (!(opts && opts.noRevealScroll) && el && typeof scrollIntoViewSmooth === 'function') scrollIntoViewSmooth(el, 'center');
                syncAfter();
            }, 120);
        } else {
            tick(() => {
                const copies = scopeAccordionLookup('copies-' + firstId);
                if (copies && copies.classList && !copies.classList.contains('open')) {
                    copies.classList.add('open');
                    copies.style.maxHeight = 'none';
                    copies.style.opacity = '1';
                }
                const target = copyIn(copies, route.cIdx);
                const el = target || copies;
                if (!(opts && opts.noRevealScroll) && el && typeof scrollIntoViewSmooth === 'function') scrollIntoViewSmooth(el, 'center');
                syncAfter();
            }, 120);
        }
    }, 80);
}

// 在活动容器里按"品种序号 + 品种内序号"找条目。
// 依据 category-view.js 渲染时写下的 data-acc-v / data-copy-vindex。
// ★ 不能只按 data-copy-index 找：那是全局序号，多个品种会重复。
function findCopyElement(vIdx, cIdx) {
    const container = getRenderContainer();
    if (!container || vIdx === undefined || vIdx === null || cIdx === undefined || cIdx === null) return null;
    return container.querySelector(
        '.copy-item[data-acc-v="' + vIdx + '"][data-copy-vindex="' + cIdx + '"]'
    );
}

// 应用专题的子视图参数（山河列表/地图、时间轴排序与筛选）。
// 都通过调用原有的切换函数来生效，而不是直接改变量 —— 那些函数还要重建视图与动画。
function applySpecialSubView(route) {
    // ★ 侧边栏子类（面额/年代…）的还原。
    //   为什么放在这里、而不是在点开专题时直接传进去：专题内容与分组列表都是
    //   异步就绪的，点开那一刻 specialCategoryTree 可能还没有 children，
    //   早设会被随后的渲染覆盖掉（与本文件顶部"等布局稳定"的既有做法一致）。
    //   这里不硬编码任何专题 —— 只要专题在配置里给了 dataKey/groupBy，
    //   syncSpecialGroupChildren() 就会为它建出 children，本段对新增专题自动生效。
    if (route.groupId !== undefined && route.groupId !== null && route.groupId !== '') {
        if (typeof selectedSpecial !== 'undefined' && selectedSpecial) {
            const tree = (typeof specialCategoryTree !== 'undefined' && specialCategoryTree) ? specialCategoryTree : [];
            const node = tree.find(c => c.id === selectedSpecial);
            if (node && node.children && node.children.length) {
                const hit = node.children.find(sub => String(sub.id) === String(route.groupId));
                const want = hit ? hit.id : null;
                if (want !== null && currentSubId !== want) {
                    currentSubId = want;
                    if (typeof renderSpecialContent === 'function') renderSpecialContent();
                    if (typeof renderSidebar === 'function') renderSidebar();
                    if (typeof triggerViewAnimation === 'function') triggerViewAnimation();
                }
            }
        }
    }
    // ★ 还原端也只认"当前专题就是它自己的专题"（与 buildRoute 那道守门成对）。
    //   手改过的/早先泄漏出去的链接（例如 #special/timeline/view-list）必须被**忽略**，
    //   而不是拿它去切山河视图 —— 那正是"刷新后出错"的来源。
    if (typeof selectedSpecial !== 'undefined' && String(selectedSpecial) === 'shanhe'
        && route.shanheView && typeof shanheViewMode === 'string' && shanheViewMode !== route.shanheView) {
        if (typeof shanheSwitchView === 'function') shanheSwitchView(route.shanheView);
    }
    // ★ 山河的"省"也要还原，而且必须放在上面那段**之后**：
    //   山河的省不是 groupBy 自动生成的子类（走不到上面那段 children 的匹配），
    //   它自己就是 currentSubId，而 shanheSwitchViewInner() 会清 currentSubId
    //   （切视图 = 退出省份），顺序反了就会被它抹掉。
    //   ★ 写入口一直是好的：buildRoute 会把省写成 g<省> 段（#special/shanhe/gxianggang/view-list）；
    //   缺的只是"读回来"—— 结果是刷新或分享那条链接会掉到地图/列表上，
    //   与用户报的"切 tab 回来变列表"是同一件事的两个入口。
    //   校验用**数据里真有的省份**（而不是链接里那串）：写了已删除的省份就安静退回地图，
    //   不会卡在一个空页面上 —— 与上面 children 校验同一个口径。
    if (typeof selectedSpecial !== 'undefined' && String(selectedSpecial) === 'shanhe'
        && route.groupId) {
        const cfg = (typeof getSpecialConfigs === 'function') ? getSpecialConfigs().find(c => c.id === 'shanhe') : null;
        const data = (cfg && typeof getData === 'function') ? getData(cfg.dataKey) : null;
        const items = data ? (data.items || data) : [];
        const known = items.some(it => String(it.province) === String(route.groupId));
        if (known && String(currentSubId || '') !== String(route.groupId)) {
            currentSubId = route.groupId;
            if (cfg && typeof renderShanheContent === 'function') renderShanheContent(cfg);
            // ★ 必须再同步一次地址栏：上面 shanheSwitchView() 那一步会顺手把 URL 改写成
            //   "不带省的列表"（换视图 = 退出省份，它自己的 finally 里就 syncRoute 了），
            //   而这里又把省还回来了 —— 不同步的话页面停在某个省、地址栏却写着列表，
            //   刷新一下位置就丢了。
            if (typeof syncRoute === 'function') syncRoute();
        }
    }
    if (typeof selectedSpecial !== 'undefined' && String(selectedSpecial) === 'timeline'
        && route.timelineOrder && typeof timelineSortOrder === 'string' && timelineSortOrder !== route.timelineOrder) {
        if (typeof setTimelineOrder === 'function') setTimelineOrder(route.timelineOrder);
    }
    const yearSelect = document.getElementById('timelineYearFilter');
    const monthSelect = document.getElementById('timelineMonthFilter');
    let needFilter = false;
    if (route.timelineYear && yearSelect) { yearSelect.value = route.timelineYear; needFilter = true; }
    if (route.timelineMonth && monthSelect) { monthSelect.value = route.timelineMonth; needFilter = true; }
    if (needFilter && typeof onTimelineFilterChange === 'function') onTimelineFilterChange();
}

// ========== 写入地址栏 ==========
// 由各导航入口在完成跳转后调用。
//
// ★ 历史记录策略：**只用 replaceState，永不 pushState**。
//   原因：浏览这个站点的自然方式是"连续点很多个分类/条目"，而每次跳转都 push 一条
//   历史的话，用户按一次后退只能退回上一个分类，要退出站点得按几十次
//   —— 浏览器后退键被这个站"绑架"了，回到别的网站变得非常烦人。
//   改成 replaceState 后：
//     · 地址栏仍然实时反映当前位置（#notes/rmb3 可分享、可收藏、刷新可还原）
//     · 整个浏览过程只占**一条**历史记录
//     · 后退键直接回到进入本站之前的那个页面（符合用户预期）
//
//   replace 形参保留是为了不动 16 处调用点，但它现在**不再影响行为** ——
//   历史上 replace=false 表示 pushState（"跳转"语义），那个语义已被废弃。
function syncRoute(replace) {
    if (applyingRoute) return;     // 正在应用路由，不要回写
    // ★★ 主页（空 hash）期间不许回写：否则任何一次 syncRoute 都会把 #notes 写回地址栏，
    //   "主页 = 没有 hash" 这个约定立刻失效（主页会自己 replaceState 清空 hash）。
    if (window.__homeActive) return;
    const route = buildRoute();
    // ★ 记住"上次位置"（主页回来时用）：只记真实的板块路由，主页期间不记。
    if (route && typeof window.dshHome === 'object' && window.dshHome && typeof window.dshHome.remember === 'function') {
        try { window.dshHome.remember(route); } catch (e) { }
    }
    // ★★ 判重必须比**地址栏里的真实内容**，不能比缓存的 lastRoute（用户报告："深链总是空的"）。
    //   lastRoute 只记"上一次由这里写进去的那串"，一旦地址栏被别的途径改过就和真实 URL 脱节：
    //   粘贴/分享链接打开、前进后退、用户手改 hash、applyRoute 里的 location.hash 赋值、
    //   甚至测试脚本赋值 —— 全都不经过这里。此后只要 buildRoute() 凑巧等于那个旧值，
    //   `route === lastRoute` 就会静默 return，地址栏永远不被纠正。
    //   实测复现：展开 s0（lastRoute=…/s0）→ 跳到 #notes → 再回 #notes/commemorative，
    //   界面靠记忆把 s0 重新展开、buildRoute() 也正确算出 …/s0，但地址栏停在 …/commemorative
    //   再也不动 —— 因为 lastRoute 还等于 …/s0。改成本地比较后，这一路立刻自愈。
    const cur = location.pathname + location.search + (location.hash || '');
    const url = location.pathname + location.search + (route ? '#' + route : '');
    lastRoute = route;
    if (url === cur) return;
    try {
        history.replaceState({ route }, '', url);
    } catch (e) {
        // file:// 或某些受限环境下 replaceState 会抛错。
        // ★ 注意不能用 `location.hash = route` 兜底 —— 改 hash 会**新增**一条历史记录，
        //   正好违背这里的目的。宁可不写地址栏（功能不受影响），也不要污染历史。
    }
}

// ========== 初始化 ==========
function initRouter() {
    if (routerReady) return;
    routerReady = true;

    // 浏览器前进/后退
    window.addEventListener('popstate', function () {
        applyRoute(location.hash);
    });
    // 用户手动改地址栏里的 hash（含点击页内锚点）
    window.addEventListener('hashchange', function () {
        if (applyingRoute) return;
        // ★ 用户把 hash 清空 = 回主页
        if (!location.hash) { if (window.dshHome && !window.dshHome.isActive) window.dshHome.enter(); return; }
        const parsed = parseRoute(location.hash);
        if (!parsed) return;             // 不是本站路由格式（页面锚点等）→ 忽略
        if (buildRoute() === location.hash.replace(/^#/, '')) return;  // 已经就是这个状态
        applyRoute(location.hash);
    });

    // ★ 首次进入：把初始状态写进地址栏，这样从"无 hash"打开也能得到可分享的 URL。
    //   有 hash 时由 main.js 在数据就绪后调用 applyInitialRoute()。
    //   ★ 例外：空 hash 现在表示**主页**（home.js 负责渲染），这里不要抢先写 #notes。
    if (!location.hash && !window.dshHome) syncRoute();
}

// ========== 普通加载/刷新：保留深链接，只丢"临时状态" ==========
// 2026-12 的旧策略是"重新打开网站一律回主页、初始 hash 全丢掉"（怕浏览器开机
// 恢复的旧标签把人带到过期页面）。用户实测后要求改回来：
//   刷新时**不能**把当前深链接抹掉 —— 深链接指向的东西（哪个板块、哪个分类、
//   哪篇文章、哪个专题）必须保留；
//   可以丢的是"临时状态"：滚动位置、主页图版的"上次位置"记忆（dsh:last-route:*）。
// 所以这里不再改写地址栏，只清 localStorage 里的位置记忆，然后把 hash 原样应用。
// 地址栏里的旧搜索深链会不会"看着乱"：会，但那是用户自己刷新出来的页面，
// 保留比静默改写更符合直觉 —— 而且这正是他要的。
function clearPersistedRouteMemory() {
    try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf('dsh:last-route:') === 0) keys.push(k);
        }
        for (const k of keys) localStorage.removeItem(k);
    } catch (e) { }
}

function applyInitialRoute() {
    let hash = location.hash;
    if (hash === '#') hash = '';
    if (!hash) {
        // ★ 空 hash = 主页（home.js）。渲染失败才退回原来的"写 #notes"。
        if (window.dshHome && window.dshHome.enter()) return;
        syncRoute(); return;
    }
    const parsed = parseRoute(hash);
    if (!parsed) return;                 // 认不出来就别动，保持默认首页
    lastRoute = null;                    // 强制本次同步一定写一次
    applyRoute(hash).catch(e => console.warn('[router] 初始路由应用失败:', e));
}
