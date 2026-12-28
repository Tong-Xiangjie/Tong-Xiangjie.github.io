// ==================== settings.js ====================
// 设置页渲染

let cacheConfirmPending = false;
let cacheConfirmTimer = null;

let articleCacheConfirmPending = false;
let articleCacheConfirmTimer = null;

// ★ 价格列表的展开状态。
//   以前这个状态只挂在 DOM 的 class 上（togglePriceList 直接 classList.toggle），
//   而「我的」页每次 renderSettingsPage() 都会整体重建 innerHTML —— 切板块、切评级页签、
//   加自定义颜色都会触发 —— 于是重建后展开态必然丢失（用户报的"切换板块后无法保持"）。
//   改成模块级变量：同一次会话内（含切板块往返、切页签）保持；刷新页面回到默认收起。
//   不写 localStorage：这是一次浏览里的临时开合，和主题、模糊搜索那种"偏好"不同类。
let priceListOpen = false;

// ★ 价格列表的排序方式与筛选板块，同理也必须由模块级变量持有：
//   它们是 <select> 的选中值，而整个「我的」页每次重渲染都会重建这两个 select，
//   重建后浏览器只会认 HTML 里写死的 selected（默认排序 / 全部藏品），
//   用户选过的"从高到低""某个板块"就没了（用户要求保留）。
//   与 priceListOpen 一样只活在本次会话里。
let priceSortOrder = 'default';   // 'default' | 'desc' | 'asc'
let priceFilter = 'all';          // 'all' 或 buildPriceFilterCategories() 里的某个 id

// ★ 价格列表面板**内部**的滚动位置（它是 max-height:420px + overflow-y:auto 的面板，
//   有自己的 scrollTop）。整个「我的」页重渲染时面板也一起重建，滚动位置会归零；
//   恢复时机见 renderSettingsPage 末尾。同样只活在本次会话里。
let priceListScrollTop = 0;

// 按当前的排序/筛选算出真正要渲染的数据。
// ★ 首屏渲染与用户切换排序/筛选必须走同一个函数，否则"汇总数字和下面列表对不上"
//   （这正是 onPriceSortOrFilterChange 里那段注释警告过的事）。
//   顺带做一次归一：筛选目标若已不存在（数据变了），退回"全部藏品"，
//   免得留下一个谁都选不中的 select 值。
function currentPriceListData(stats) {
    const s = stats || computeStats();
    let filterInfo = null;
    let filteredPrices = s.prices;

    if (priceFilter && priceFilter !== 'all') {
        const matchedCat = buildPriceFilterCategories().find(c => c.id === priceFilter);
        if (matchedCat) {
            filterInfo = { dataKey: matchedCat.dataKey, source: matchedCat.source };
            filteredPrices = filterPricesByCategory(s.prices, filterInfo);
        } else {
            priceFilter = 'all';
        }
    }
    return { filteredPrices, filterInfo };
}

// 筛选生效时那两行汇总（总投入 / 均价）。未筛选时返回空串。
// ★ 内容包一层 .price-list-summary-inner：内边距必须挂在**内层**，
//   否则外层 max-height 收到 0 时那 16px padding（+1px 边框）还留在布局里，
//   收起动画末段会把下面顶起来 17px（实测就是这 17px 在抖）。
function priceListSummaryHtml(filteredPrices, filterInfo) {
    if (!filterInfo) return '';
    const total = filteredPrices.reduce((sum, p) => sum + (p.noPrice ? 0 : p.value), 0);
    const pricedItems = filteredPrices.filter(p => !p.noPrice);
    const avg = pricedItems.length > 0 ? Math.round(total / pricedItems.length) : 0;
    return `<div class="price-list-summary-inner">`
        + `<div class="price-list-summary-row"><span>该板块总投入</span><span>${total.toFixed(0)}元</span></div>`
        + `<div class="price-list-summary-row"><span>该板块藏品均价</span><span>${avg}元/件</span></div>`
        + `</div>`;
}

// ========== 藏品构成：两张环形图 ==========
// 用户口径（2026-12）：「两张图，左边的展示纸币硬币，右边展示多个价格区间 & 未记录价格」，
// 并把原来的四张数字卡整体换掉（总数 / 已记价 这两个读数挪到环心与图例里，不丢数值）。
//
// ★ 价格区间是"上界"式（每档取 `< max`）：[0,50) [50,200) [200,500) [500,1000)
//   [1000,2000) [2000,∞)。高价值那段按用户要求切细一点 —— 目前最高价 2360 左右，
//   再往下切（1000～1499 / 1500～1999）会出现 1 件、0 件的扇区，饼面上等于看不见，
//   所以细到 500/1000/2000 这三档为止。
const PRICE_BUCKETS = [
    { max: 50, label: '50元以下' },
    { max: 200, label: '50～199元' },
    { max: 500, label: '200～499元' },
    { max: 1000, label: '500～999元' },
    { max: 2000, label: '1000～1999元' },
    { max: Infinity, label: '2000元以上' }
];

// 统计价格区间的件数；「未记录价格」单独一片（灰色），它和价格无关，所以不进区间判断。
// 件数为 0 的区间不产出扇区（0% 的扇区画不出来，只会让图例变长）。
function priceBucketSlices(prices) {
    const counts = PRICE_BUCKETS.map(() => 0);
    let unpriced = 0;
    for (const p of prices) {
        if (p.noPrice) { unpriced++; continue; }
        const v = Number(p.value) || 0;
        let i = PRICE_BUCKETS.findIndex(b => v < b.max);
        if (i < 0) i = PRICE_BUCKETS.length - 1;
        counts[i]++;
    }
    const slices = PRICE_BUCKETS
        .map((b, i) => ({ label: b.label, n: counts[i], cls: 'donut-c' + (i + 1) }))
        .filter(s => s.n > 0);
    if (unpriced > 0) slices.push({ label: '未记录价格', n: unpriced, cls: 'donut-c0' });
    return slices;
}

// 画一个环形图。slices 里的 cls 决定颜色（见 layout.css 的 .donut-c*），
// 百分比用 pathLength="100" 换算 —— 圆周长归一化成 100 后，dasharray 直接写百分比，
// 不用在 JS 里算周长（半径改了也不用跟着改）。
//
// ★ 用户口径（三次收口后的最终版）：
//   ① 明细默认藏起来，悬浮才出现；
//   ② 悬浮在**某一段弧**上只显示**那一段**的数据（不是整张表的全部数据）；
//   ③ 弧与弧之间留一点缝 —— 因为悬浮时那一片会"鼓"起来，没有缝的话会和邻居粘在一起；
//   ④ 气泡用站内已有的那套（tooltip.js，跟着鼠标走），不另造浮层；
//   ⑤ 只要指针还在**圆环那圈带子**里就保持显示，并在各段之间随鼠标切换文案
//      （不是"一离开这段弧就消失"）。
const DONUT_GAP = 0.7;      // 相邻两段之间的缝（pathLength 单位 ≈ 0.7%）；太小的扇区不留缝
// 圆环的几何：r=42、线宽 13 ⇒ 环带内沿 35.5、外沿 48.5（viewBox 单位）。
// 悬浮时 r 42.8 + 线宽 14.6 ⇒ 内沿仍是 35.5、外沿 50.1（所以判定带外沿给了 52）。
const DONUT_VIEW = 106;     // svg 的 viewBox 是 -3 ~ 103：四周各留 3 的余量给"鼓"出来的外沿
const DONUT_INNER = 34.5;
const DONUT_OUTER = 52;

function renderDonut(slices, centerNum, centerLabel) {
    const total = slices.reduce((sum, s) => sum + s.n, 0);
    let acc = 0;
    let rings = '';
    for (const s of slices) {
        const pct = total ? (s.n / total) * 100 : 0;
        // 缝只从"够宽"的扇区里让：像 1 件这种 0.2% 的细线再切一刀就没了
        const gap = pct > DONUT_GAP * 2 ? DONUT_GAP : 0;
        const dash = Math.max(pct - gap, 0.02);
        const pctText = pct > 0 && pct < 1 ? '<1%' : Math.round(pct) + '%';
        const tipText = `${s.label}，${s.n} 件（${pctText}）`;
        // data-from / data-to：这段弧占整圈的角度区间（0~100，12 点方向为 0、顺时针），
        // 由 donutHover() 用极坐标反查"鼠标在哪一段"，命中后把 data-donut-tip 交给站内气泡。
        rings += `<circle class="donut-slice ${s.cls}" cx="50" cy="50" r="42" pathLength="100"`
            + ` stroke-dasharray="${dash.toFixed(2)} ${(100 - dash).toFixed(2)}"`
            + ` stroke-dashoffset="${(-(acc + gap / 2)).toFixed(2)}"`
            + ` data-from="${acc.toFixed(2)}" data-to="${(acc + pct).toFixed(2)}"`
            + ` data-donut-tip="${escapeHtml(tipText)}"></circle>`;
        acc += pct;
    }
    return `<div class="stat-donut-card">`
        + `<div class="donut-chart">`
        // ★ viewBox 四周留 3 的余量（-3 ~ 103）：悬浮时这段弧会加粗并往外长，
        //   外沿 43.4 + 15.8/2 = 51.3 > 50 —— 不留余量就会被 svg 视口切出一条直边。
        + `<svg viewBox="-3 -3 106 106" aria-hidden="true"`
        + ` onmousemove="donutHover(event, this)" onmouseleave="donutLeave()">`
        // ★ 不画底环：各段加起来就是整圈，底环只会在缝隙里露出那点颜色 ——
        //   暗色主题下 --thumb-bg 是浅灰，看着就像缝隙被填成了白色（用户："也别填成白色的"）。
        //   缝隙留空，露出页面背景色即可；顺带让加粗的那圈和细的部分叠同一个底色（没有色差）。
        + `<g transform="rotate(-90 50 50)">${rings}`
        + `</g></svg>`
        + `<div class="donut-center"><span class="donut-center-num">${centerNum}</span>`
        + `<span class="donut-center-label">${centerLabel}</span></div>`
        + `</div>`
        + `</div>`;
}

// ===== 圆环的悬浮命中（只在"环带"里算，圆心和环外都不弹） =====
// ★ 为什么不用每段弧自己的 mouseover：弧只有 13px 厚，鼠标稍微往外/往里偏一点就离开元素、
//   气泡立刻消失（用户："只要在圆环区域内就保持显示、并随鼠标切换文案"）。这里改成在
//   **整个 <svg>** 上收事件，自己把鼠标位置换算成极坐标，再判断落在哪一段。
let donutTipAnchorEl = null;   // 交给 tooltip.js 的"假元素"：它只用来存放当前文案
let donutTipShown = false;     // 气泡此刻是否由圆环控制着（离开环带时要知道要不要收）

function donutTipAnchor() {
    if (!donutTipAnchorEl) donutTipAnchorEl = document.createElement('span');
    return donutTipAnchorEl;
}

function donutHover(e, svg) {
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const size = box.width / DONUT_VIEW;                // viewBox 单位 → px
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const dist = Math.sqrt(dx * dx + dy * dy) / size;
    if (dist < DONUT_INNER || dist > DONUT_OUTER) { donutLeave(); return; }
    // 12 点方向是 0%、顺时针涨；atan2 给的是"3 点方向为 0、逆时针"，所以要 +90 再归一
    let deg = Math.atan2(dy, dx) * 180 / Math.PI + 90;
    if (deg < 0) deg += 360;
    const pct = deg / 3.6;
    const slices = svg.querySelectorAll('.donut-slice');
    // ★ 两遍命中：先按**精确区间**找（0.21% 那种细弧只有精确匹配才不会误判），
    //   没找到再放宽 0.4 —— 那是给"正好落在两段之间的缝里"用的容差。
    const pick = (tol) => {
        for (const c of slices) {
            const from = parseFloat(c.dataset.from) || 0;
            const to = parseFloat(c.dataset.to) || 0;
            if (pct >= from - tol && pct <= to + tol) return c;
        }
        return null;
    };
    const hit = pick(0) || pick(0.4);
    if (!hit) { donutLeave(); return; }
    // 悬浮的那段"鼓"一下：粗细分给 CSS（.donut-hot 同时改 r 与 stroke-width，内沿不动只往外长），
    // 这里只负责标记是哪一段（鼠标落在缝里时，命中的是贴着的那一段）。
    slices.forEach(c => c.classList.toggle('donut-hot', c === hit));
    const text = hit.dataset.donutTip || '';
    const anchor = donutTipAnchor();
    if (!text) { donutLeave(); return; }
    if (donutTipShown && anchor.dataset.tip === text) return;   // 还在同一段：交给 tooltip.js 自己跟手
    // ★ tooltip.js 收起时会把 data-tip 挪回 title（unstash），下次 show 又 stash 回来 ——
    //   如果不先把 title 清掉，它会把**上一次**的文案又塞回 data-tip，气泡就卡在旧内容上。
    anchor.dataset.tip = text;
    anchor.removeAttribute('title');
    // 换文案前记下气泡**当前**宽度：换完要让宽度从旧值长/缩到新值（否则文字一变框就硬跳）
    const tipEl = window.dshTooltip && window.dshTooltip.el;
    const prevW = (tipEl && donutTipShown && tipEl.classList.contains('tip-in')) ? Math.round(tipEl.offsetWidth) : 0;
    donutTipShown = true;
    if (window.dshTooltip && typeof window.dshTooltip.show === 'function') {
        window.dshTooltip.show(anchor);
    }
    donutTipWrapText();
    donutTipSmoothResize(prevW, anchor);
}

// ★ 气泡换文案时的补丁（用户：「框的宽度和文字都是突变的，加点动画」，随后「整个框会闪一下？」）。
//   第一次实现是把**整个气泡**的透明度从 0.2 淡上来 —— 看起来就是"框闪了一下"。
//   现在改成：气泡本身（底色/描边）永远不透明，**只让文字淡入**（文字包一层 span 单独动），
//   宽度仍用 WAAPI 从旧值补到新值（宽度是 auto，CSS 过渡管不了）。
//   ★ 只动圆环这一处：气泡还是 tooltip.js 那一个，其它地方的气泡行为一个字没改。
let donutTipAnimAt = 0;    // 上一次"换文案"动画的时间：快速划过很多段时不叠加，免得一直闪

function donutTipSmoothResize(prevW, anchor) {
    const tip = window.dshTooltip && window.dshTooltip.el;
    if (!tip || !prevW) return;
    const w = tip.offsetWidth;
    if (!w) return;
    // 鼠标在几段之间快速扫过时会连续换文案：这时候再叠加动画会一直闪，直接硬换更稳
    const now = Date.now();
    const animate = now - donutTipAnimAt >= 200;
    if (animate) donutTipAnimAt = now;
    // ① 文字单独淡入（不动气泡本身）
    let textEl = tip.firstElementChild;
    if (textEl && textEl.classList && textEl.classList.contains('donut-tip-text')) {
        if (animate && typeof textEl.animate === 'function') {
            try { textEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'ease-out' }); } catch (e) { }
        }
    }
    // ② 宽度从旧值过渡到新值
    if (!animate || typeof tip.animate !== 'function') return;
    if (Math.abs(w - prevW) < 0.5) return;
    try {
        const anim = tip.animate([{ width: prevW + 'px' }, { width: w + 'px' }],
            { duration: 200, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' });
        // ★ 收尾补一次定位：宽度动画期间只要鼠标动过，tooltip.js 的 place() 就会拿"动画中的
        //   宽度"去算 left（它每次都量 offsetWidth）—— 动画结束后宽度变了、left 却还是按中间值
        //   算的，气泡就停在离鼠标偏一半差值的位置（用户：「为什么会突然离鼠标比较远」）。
        //   等动画结束再 show 一次（文案没变，只是重新量宽并居中），偏移就归零。
        if (anim && anim.finished) {
            anim.finished.then(function () {
                if (!donutTipShown) return;      // 期间已经离开环带：别把气泡又唤回来
                if (window.dshTooltip && typeof window.dshTooltip.show === 'function') {
                    window.dshTooltip.show(anchor);
                    donutTipWrapText();
                }
            }).catch(function () { });
        }
    } catch (e) { /* 不支持 WAAPI 就退回硬切，不影响功能 */ }
}

// tooltip.js 写完文字后，把内容包成一层 span —— 这样"淡入"只作用在文字上，
// 气泡的底色与描边全程保持不透明（不会再有"整个框闪一下"）。
function donutTipWrapText() {
    const tip = window.dshTooltip && window.dshTooltip.el;
    if (!tip) return;
    // ★ .dsh-tip-donut = white-space: nowrap。宽度动画是从旧宽度长起来的，
    //   开头那几帧框比新文案窄，文字会折成两行 ⇒ 气泡高度突变 ⇒ tooltip.js 的 place()
    //   判成"放不下"而上下翻面 —— 表现就是「先跳一下再恢复」。圆环的文案都很短，
    //   这里锁死不换行，宽度动画全程只有一行高。
    tip.classList.add('dsh-tip-donut');
    const text = tip.textContent || '';
    tip.textContent = '';
    const span = document.createElement('span');
    span.className = 'donut-tip-text';
    span.textContent = text;
    tip.appendChild(span);
}

function donutLeave() {
    document.querySelectorAll('.donut-slice.donut-hot').forEach(c => c.classList.remove('donut-hot'));
    // 摘掉圆环专用样式，气泡原样还给全站其它提示（它们可能真的需要换行）
    const tip = window.dshTooltip && window.dshTooltip.el;
    if (tip) tip.classList.remove('dsh-tip-donut');
    if (!donutTipShown) return;
    donutTipShown = false;
    if (window.dshTooltip && typeof window.dshTooltip.hide === 'function') window.dshTooltip.hide();
}

function renderSettingsPage() {
    const app = getRenderContainer();
    const currentTheme = localStorage.getItem('app-theme') || '#1677ff';
    const customColors = getCustomColors();
    const allStats = computeStats();
    const stats = computeStats(ratingMode);

    let html = `<div class="settings-page">`;
    html += `<h2>我的</h2>`;

    html += `<div class="settings-section">`;
    html += `<h3>藏品数量</h3>`;
    html += `<div class="stats-donuts">`;
    // 左：纸币 / 硬币（环心是藏品总数）
    html += renderDonut([
        { label: '纸币', n: allStats.notesCount, cls: 'donut-c1' },
        { label: '硬币', n: allStats.coinsCount, cls: 'donut-c2' }
    ].filter(s => s.n > 0), allStats.total, '藏品总数');
    // 右：价格区间 + 未记录价格（环心是已记录价格的件数）
    html += renderDonut(priceBucketSlices(allStats.prices),
        allStats.prices.filter(p => !p.noPrice).length, '已记价');
    html += `</div>`;
    html += `</div>`;

    html += `<div class="settings-section">`;
    html += `<h3>资金投入</h3>`;
    html += `<div class="stats-money">`;
    html += `<div class="money-row"><span class="money-label">藏品总投入</span><span class="money-value">${allStats.totalPrice.toFixed(0)}元</span></div>`;
    html += `<div class="money-row"><span class="money-label">藏品均价</span><span class="money-value">${allStats.avgPrice}元/件</span></div>`;
    html += `</div>`;

    html += `<div class="price-list-wrapper">`;
    html += `<div class="price-list-header" onclick="togglePriceList()">`;
    html += `<span>价格列表</span>`;
    html += `<div class="price-list-controls">`;
    html += `<select class="price-sort-select" id="priceSortSelect" onclick="event.stopPropagation()" onchange="onPriceSortOrFilterChange()">`;
    for (const [val, label] of [['default', '默认排序'], ['desc', '从高到低'], ['asc', '从低到高']]) {
        html += `<option value="${val}"${priceSortOrder === val ? ' selected' : ''}>${label}</option>`;
    }
    html += `</select>`;
    html += `<select class="price-filter-select" id="priceFilterSelect" onclick="event.stopPropagation()" onchange="onPriceSortOrFilterChange()">`;
    html += `<option value="all"${priceFilter === 'all' ? ' selected' : ''}>全部藏品</option>`;
    const filterCategories = buildPriceFilterCategories();
    for (const cat of filterCategories) {
        html += `<option value="${cat.id}"${priceFilter === cat.id ? ' selected' : ''}>${escapeHtml(cat.name)}</option>`;
    }
    html += `</select>`;
    html += `</div>`;
    html += `<span class="price-list-arrow${priceListOpen ? ' open' : ''}" id="priceListArrow">▼</span>`;
    html += `</div>`;
    // ★ 汇总行与列表都按"当前的排序 + 筛选"渲染，和切换时走同一套计算。
    //   初始状态必须和 setPriceSummaryShown 的口径一致：显示时带 .shown + max-height:none，
    //   否则重渲染后它会因为 max-height:0 / opacity:0 直接看不见（.shown 才是"展开态"）。
    const priceData = currentPriceListData(allStats);
    const priceSummaryHtml = priceListSummaryHtml(priceData.filteredPrices, priceData.filterInfo);
    const sumShown = !!priceData.filterInfo;
    html += `<div class="price-list-summary${sumShown ? ' shown' : ''}" id="priceListSummary" style="display:${sumShown ? 'block' : 'none'};max-height:${sumShown ? 'none' : '0px'};">${priceSummaryHtml}</div>`;
    // ★ 没有筛选时汇总行不显示，它让出的那段高度由列表用 .absorb 撑住 ——
    //   卡片外框总高因此始终一致，卡片以下（统计图表、整页外观设置）不会上下跳。
    html += `<div class="price-list-body${priceListOpen ? ' open' : ''}${sumShown ? '' : ' absorb'}" id="priceListBody">`;
    html += renderPriceListItems(priceData.filteredPrices, priceSortOrder, priceFilter, priceData.filterInfo);
    html += `</div>`;
    html += `</div>`;
    html += `</div>`;

    // ★「评级得分统计」和「藏品年代统计」是联动的（同一个币种口径），用户要求把两块放进
    //   **同一个圆角矩形**里：卡片顶上放币种切换，两个**小节标题各占一条柱状图的高度、居中**。
    //   （"占一条柱状图高度 / 可居左或居中"说的是这两条小节标题，不是卡片标题。）
    html += `<div class="settings-section stats-chart-card">`;
    html += `<div class="stats-chart-head">`;
    html += `<span class="stats-chart-name">统计图表</span>`;
    html += `<div class="rating-tabs">`;
    // ★ 会滑动的选中高亮块（和「明暗」那几个选项同一套，见 layoutSegmented）。
    //   放在最前面，靠 z-index 压在两个 tab 下面。
    html += `<span class="seg-pill" aria-hidden="true"></span>`;
    html += `<span class="rating-tab ${ratingMode === 'notes' ? 'active' : ''}" data-mode="notes" onclick="switchRatingMode('notes')">纸币</span>`;
    html += `<span class="rating-tab ${ratingMode === 'coins' ? 'active' : ''}" data-mode="coins" onclick="switchRatingMode('coins')">硬币</span>`;
    html += `</div>`;
    html += `</div>`;
    html += `<h3 class="stats-chart-sub">评级得分统计</h3>`;
    html += `<div id="ratingSection">`;
    html += buildRatingHTML(stats);
    html += `</div>`;
    html += `<h3 class="stats-chart-sub">藏品年代统计</h3>`;
    html += `<div id="yearSection">`;
    html += buildYearHTML(stats);
    html += `</div>`;
    html += `</div>`;

    // 外观（三态：跟随系统 / 亮 / 暗）
    html += `<div class="settings-section">`;
    html += `<h3>外观</h3>`;
    html += renderSegmented('colorSchemeSeg', '明暗', [
        ['system', '跟随系统'], ['light', '亮'], ['dark', '暗']
    ], getColorSchemeMode(), 'setColorSchemeMode');
    html += `</div>`;

    // 界面风格（与「明暗」「主题色」并列的第三个维度），开关式：默认关闭 = 标准实色。
    //
    // ★ 液态玻璃当前**封存**（见 theme.js 的 LIQUID-GLASS-DISABLED）：这一整块都不渲染 ——
    //   连「界面风格」小节标题一起去掉。为什么连标题也去掉：这一节里只有"液态玻璃"
    //   这一个开关，留下标题就是一行空标题；上一版就是只藏了小开关，标题、标签、
    //   那段说明照旧显示在「我的」里（用户实测报的就是这个）。
    //   「背景风格」那四张预览卡同理：它们是液态玻璃的参数，玻璃都没了，摆着只会误导。
    //   想恢复这个功能：删掉 theme.js 那段 + 这里这个 if（其余代码都还在）。
    const glassShelved = (typeof window !== 'undefined'
        && typeof window.isLiquidGlassShelved === 'function'
        && window.isLiquidGlassShelved());
    if (!glassShelved) {
        html += `<div class="settings-section">`;
        html += `<h3>界面风格${infoDot('液态玻璃：面板用背景模糊（backdrop-filter）做出磨砂质感，背景是缓慢漂移、大小不一的彩球。低端设备上会比标准风格更耗电；系统开启「减少透明度」或「减弱动效」时会自动退回实色 / 静止。')}</h3>`;
        html += renderToggleRow('uiStyleSwitch', '液态玻璃', isGlassStyle(), 'toggleUIStyle()');
        html += `</div>`;

        // 背景风格：四张动态预览卡（点击即选）。★ 只在液态玻璃开启时出现 —— 折叠态靠 CSS 过渡丝滑展开。
        html += '<div class="settings-section glass-bg-section' + (isGlassStyle() ? ' open' : '') + '" id="glassBgSection"' + (isGlassStyle() ? '' : ' aria-hidden="true"') + '>';
        html += `<h3>背景风格${infoDot('彩球：许多小正圆缓慢漂移；星云：更大更模糊、更慢；网格：细线网格平移转动；光带：几条斜向直线流动。四者的运动都是随机目标漂移，不会按固定路线来回。')}</h3>`;
        html += `<div class="glass-previews">`;
        [['orbs', '彩球'], ['nebula', '星云'], ['grid', '网格'], ['sheen', '光带']].forEach(function (opt) {
            var on = getGlassBg() === opt[0] ? ' active' : '';
            html += '<button type="button" class="glass-preview-card' + on + '" onclick="pickGlassBg(\'' + opt[0] + '\')">';
            html += '<span class="glass-preview" data-glass-preview="' + opt[0] + '"></span>';
            html += '<span class="glass-preview-name">' + opt[1] + '</span>';
            html += '</button>';
        });
        html += `</div>`;
        html += `</div>`;
    }
    html += `<div class="settings-section">`;
    html += `<h3>主题色</h3>`;
    html += `<div class="theme-colors" id="settingsThemeColors">`;
    // 预设主题色：按色相绕一圈排（蓝 → 靛 → 紫 → 玫红 → 红 → 酒红 → 铜 → 金 → 橙 → 绿 → 墨绿 → 青碧）
    // 「铜」是呼应站名「铜の币纪」特意加的。
    const presetColors = [
        '#1677ff', // 蓝（默认）
        '#2f54eb', // 靛蓝
        '#722ed1', // 紫
        '#eb2f96', // 玫红
        '#d92121', // 红
        '#b87333', // 铜
        '#ad8b00', // 金
        '#ff7d00', // 橙
        '#00b42a', // 绿
        '#237804', // 墨绿
        '#08979c'  // 青碧
    ];
    for (const color of presetColors) {
        const active = color === currentTheme ? ' active' : '';
        html += `<div class="theme-color${active}" style="background:${color}" data-color="${color}"></div>`;
    }
    html += `</div>`;

    html += `<div class="saved-colors" id="savedColorsContainer">`;
    if (customColors.length === 0) {
        html += `<span class="empty-colors-hint">${emptyArt('color', true)}还没添加自定义颜色哦～</span>`;
    } else {
        for (let i = 0; i < customColors.length; i++) {
            const color = customColors[i];
            const active = color === currentTheme ? ' active' : '';
            html += `<div class="saved-color-item">`;
            html += `<div class="color-block${active}" style="background:${color}" data-color="${color}" onclick="setTheme('${color}'); updateSettingsPageTheme('${color}')"></div>`;
            html += `<button class="remove-color-btn" onclick="removeCustomColor(${i})">×</button>`;
            html += `</div>`;
        }
    }
    html += `</div>`;

    html += `<div class="custom-color-row">`;
    html += `<label for="settingsCustomColor">自定义颜色</label>`;
    html += `<input type="color" id="settingsCustomColor" value="${currentTheme}">`;
    html += `<button class="add-color-btn" onclick="addCurrentCustomColor()">添加</button>`;
    html += `</div>`;
    html += `</div>`;

    // 文章搜索（模糊搜索 / 同义扩展）
    // ★ 从搜索栏搬过来的。放在「我的」是因为它是一条**偏好**（默认开、存 localStorage、
    //   不进 URL），和「网格直接用原图」「自动预缓存」同类，而不是一次搜索的状态。
    html += `<div class="settings-section">`;
    html += `<h3>文章搜索模式偏好${infoDot('开启后，您所输入的检索词将依据同义词表扩展为同义项与原词一并参与匹配。命中结果不再区分板块，而是根据相关性进行排序展示。该功能仅作用于文章板块。')}</h3>`;
    html += renderToggleRow('articleFuzzySwitch', '模糊搜索',
        articleFuzzyOn(), 'toggleArticleFuzzy()');
    html += `</div>`;

    // ★ 展开深度（三档）：只管“点开系列（父亲标题）后展开到哪一层”。
    html += `<div class="settings-section">`;
    html += `<h3>藏品展开程度${infoDot('选择查看藏品时的展开程度。「只展开系列」仅在点开系列后展开系列本身；「展开到单张」为默认档，点开系列后将一路展开至每一张藏品；「全部展开」则在进入分类时即展开全部系列与品种。展开程度只在某个系列第一次展开时生效；之后你在里面手动开过、收过的品种，本次浏览期间都按你的习惯保留（刷新后重新按档位算）。')}</h3>`;
    html += renderSegmented('expandDepthSeg', '点开系列后', [['series', '只展开系列'], ['copies', '展开到单张'], ['all', '全部展开']], expandDepth(), 'pickExpandDepth');
    html += `</div>`;

    // 网格画质
    html += `<div class="settings-section">`;
    html += `<h3>网格图片画质</h3>`;
    html += renderToggleRow('gridOriginalSwitch', '使用原图',
        gridUseOriginal(), 'toggleGridOriginal()');
    html += `</div>`;

    // ★ 封面（主页）轮播：开关 + 停留时长（用户 2026-12 提出）。
    //   存 localStorage，回主页时由 home.js 读取；默认开 / 5 秒，与原有口径一致。
    html += `<div class="settings-section">`;
    html += `<h3>封面轮播</h3>`;
    html += renderToggleRow('homeCarouselSwitch', '自动轮播',
        homeCarouselOn(), 'toggleHomeCarousel()');
    html += homeDwellControlHtml();
    html += `</div>`;

    // 图片缓存
    html += `<div class="settings-section">`;
    html += `<h3>图片缓存${infoDot('图片将被 Service Worker 缓存到本地，支持离线查看。若图片更换后依旧显示旧图，请点击此按钮并刷新网页。')}</h3>`;
    html += `<div class="export-buttons">`;
    html += `<button class="export-btn export-btn--danger" id="clearCacheBtn" onclick="clearImageCache()"><span id="clearCacheText">清除图片缓存</span></button>`;
    html += `</div>`;
    html += `</div>`;

    // 文章缓存
    html += `<div class="settings-section">`;
    html += `<h3>文章缓存${infoDot('文章正文缓存在内存中。若文章修改后依旧显示旧内容，请点击此按钮并刷新网页。')}</h3>`;
    html += `<div class="export-buttons">`;
    html += `<button class="export-btn export-btn--danger" id="clearArticleCacheBtn" onclick="clearArticleCache()"><span id="clearArticleCacheText">清除文章缓存</span></button>`;
    html += `</div>`;
    html += `</div>`;

    // 离线预缓存
    const precacheAutoOn = (typeof precacheAutoEnabled === 'function' && precacheAutoEnabled());
    html += `<div class="settings-section">`;
    html += `<h3>图片离线预缓存</h3>`;
    html += renderToggleRow('precacheAutoSwitch', '自动缓存',
        precacheAutoOn, 'togglePrecacheAuto()');
    html += `<div class="actions-caption">手动缓存</div>`;
    html += `<div class="export-buttons">`;
    html += `<button class="export-btn export-btn--ghost" onclick="runPrecacheThumbs()">预缓存缩略图</button>`;
    html += `<button class="export-btn export-btn--ghost" onclick="runPrecacheAll()"><span id="precacheAllText">预缓存全部图片</span></button>`;
    html += `</div>`;
    html += `<p class="export-hint" id="precacheStatus" style="font-size:0.75rem;color:var(--text-secondary);margin-top:6px;">本地已缓存0张图片</p>`;
    html += `</div>`;

    html += `<div class="settings-section">`;
    html += `<h3>数据导出</h3>`;
    html += `<div class="export-buttons">`;
    html += `<button class="export-btn" onclick="exportJSON()">数据备份.json</button>`;
    html += `<button class="export-btn" onclick="exportXLSX()">详细表格.xlsx</button>`;
    html += `<button class="export-btn" onclick="exportMarkdown()">概览报告.md</button>`;
    html += `<button class="export-btn" onclick="exportPriceList()">价格清单.txt</button>`;
    html += `</div>`;
    html += `</div>`;

    // 工具箱（文章 HTML 生成器）
    // ★ 入口放这里、不在底部 Tab 栏另开一个 tab：它是**写作辅助**，不是一块藏品内容，
    //   和「数据导出」「图片缓存」这些工具同类，所以统一收在「我的」页面最下面。
    // ★ 用 onclick="toolboxOpen()" 而不是在这里 addEventListener：整个设置页每次重渲染
    //   都是重建 innerHTML，事件监听得在 renderSettingsPage 里重新挂一遍（现有几个按钮
    //   全是内联 onclick，就是为避开这个坑）。toolbox.js 的顶层 function 是全局词法绑定，
    //   内联 onclick 取得到。
    // ★ 按钮**不依赖** toolbox.js 是否加载成功：万一副本没更新，toolboxOpen 未定义时
    //   内联 onclick 只会抛一条 ReferenceError（页面不白屏），不会把设置页弄坏。
    html += `<div class="settings-section">`;
    html += `<h3>工具箱</h3>`;
    html += `<div class="export-buttons">`;
    html += `<button class="export-btn export-btn--ghost" id="toolboxOpenBtn" onclick="toolboxOpen()">文章 HTML 生成器</button>`;
    // ★ 同上：内联 onclick 指向 ocr-tool.js 挂在 window 上的 ocrToolOpen()
    //   （那边自己建弹窗 DOM、自己起隐藏的推理 iframe）。
    //   按钮文字是用户指定的「OCR识别」，不要写成"文字识别"——它只认冠号。
    html += `<button class="export-btn export-btn--ghost" id="ocrToolOpenBtn" onclick="ocrToolOpen()">OCR识别</button>`;
    // ★ 评级标签：只读离线预识别结果（ocr/label-index.json），不跑模型。
    html += `<button class="export-btn export-btn--ghost" id="labelToolOpenBtn" onclick="labelToolOpen()">评级标签</button>`;
    html += `</div>`;
    html += `</div>`;

    html += `</div>`;
    app.innerHTML = html;

    // ★ 设置页是整体重建 innerHTML 的，滑块每次都得重新量一次位置
    //   （animate=false：重渲染时"滑过去"没意义，直接摆正）
    layoutAllSegmented(false);
    if (typeof initGlassPreviews === 'function') initGlassPreviews();   // 背景风格的动态小预览

    // ★ 延迟恢复滚动
    if (settingsPageCache && settingsPageCache.scrollY) {
        setTimeout(() => {
            app.scrollTop = settingsPageCache.scrollY || 0;
        }, 50);
    }

    // ★ 价格列表是"固定 420px + 内部滚动"的面板，它有自己的 scrollTop；
    //   上面那行恢复的是**整个「我的」页**的滚动，管不到它，面板一重渲染就回到顶部。
    //   这里挂监听 + 恢复，口径和展开态、排序筛选一致：只活在本次会话里。
    const plBody = document.getElementById('priceListBody');
    if (plBody) {
        plBody.addEventListener('scroll', function () {
            // ★ 面板收起时 max-height:0 会把 scrollTop 钳成 0，那不是用户在滚，
            //   别把已经记住的位置覆盖掉（和分类页滚动记忆同一个坑）。
            if (plBody.scrollHeight <= plBody.clientHeight + 1) return;
            priceListScrollTop = plBody.scrollTop || 0;
        }, { passive: true });
        // 收起状态下 clientHeight 为 0，设 scrollTop 无效，所以只在展开时恢复
        if (priceListOpen && priceListScrollTop > 0) {
            requestAnimationFrame(function () {
                if (plBody.scrollTop !== priceListScrollTop) plBody.scrollTop = priceListScrollTop;
            });
        }
    }

    document.querySelectorAll('#settingsThemeColors .theme-color').forEach(el => {
        el.addEventListener('click', function() {
            const color = this.dataset.color;
            updateSettingsPageTheme(color);
            if (typeof setTheme === 'function') setTheme(color);
        });
    });

    // ★ 异步刷新离线预缓存的已缓存张数
    if (typeof precacheRefreshStatus === 'function') precacheRefreshStatus();
}

// ========== 开关卡片（自动预缓存 / 网格画质 / 文章搜索共用） ==========
// 浅色卡片 = "状态/设置项"；主题色实心按钮 = "立即执行的动作"。两套语言分开，
// 也避免把开关和按钮排在同一行（之前那样看着很乱）。
//
// 参数：(id, label, on, onclickExpr, desc)
//   id          —— 给 .switch 元素的 id，用于 setSwitchState(id, on) 局部刷新
//   label       —— 显示文案
//   on          —— 当前是否开启（布尔）
//   onclickExpr —— 点击整张卡片时执行的全局函数表达式字符串
//   desc        —— 可选：开关下方的一行补充说明（.toggle-desc，0.72rem 次要色）。
//                  ★ 放在卡片**外面**（用户要求："放在按钮下面"）：卡片整块是一个
//                  点击区，说明放里面就变成"点文字也会切换开关"。
function renderToggleRow(id, label, on, onclickExpr, desc) {
    const checked = !!on;
    return `<div class="toggle-card" onclick="${onclickExpr}">`
        + `<div class="toggle-card-top">`
        + `<span class="toggle-label">${label}${infoDot(desc)}</span>`
        + `<span class="switch${checked ? ' on' : ''}" id="${id}" role="switch" aria-checked="${checked ? 'true' : 'false'}">`
        + `<span class="switch-knob"></span></span>`
        + `</div>`
        + `</div>`;
}

// ★ 补充说明统一挂到标题后面那颗 ⓘ 上：悬浮/键盘聚焦时由站内 tooltip.js 弹跟随气泡
//   （和热力图、环形图同一套 .dsh-tip），不再用常驻正文占版面。
//   点开系列的说明、背景风格、液态玻璃、模糊搜索都走这里。
function infoDot(text) {
    if (!text) return '';
    return `<span class="info-dot" role="img" tabindex="0" aria-label="说明"`
        + ` onclick="event.stopPropagation()"`
        + ` data-tip="${escapeHtml(text)}">&#9432;</span>`;
}

// 展开深度三档（配合 renderSegmented 的 'pickExpandDepth'）。
// 只写偏好，然后让 router 按当前地址重渲染一次（hashchange）。
function pickExpandDepth(v) {
    setExpandDepth(v);
    try { window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) { }
}

function setSwitchState(id, on) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-checked', on ? 'true' : 'false');
}

// 三态分段控件（如「明暗：跟随系统 / 亮 / 暗」）。
// options 是 [[值, 文案], ...]；onPickName 是全局函数名，点一下调 onPickName(值)。
function renderSegmented(id, label, options, current, onPickName) {
    let html = `<div class="toggle-card">`;
    if (label) html += `<div class="toggle-label">${label}</div>`;
    // ★ seg-no-anim：首帧滑块要"摆"到当前项上，不能从最左边滑过去（见 layoutSegmented）
    html += `<div class="segmented seg-no-anim" id="${id}" role="radiogroup">`;
    // ★ 会滑动的选中高亮块。放在最前面，靠 z-index 压在按钮下面（见 layout.css）
    html += `<span class="seg-pill" aria-hidden="true"></span>`;
    for (const [value, text] of options) {
        const active = value === current ? ' active' : '';
        html += `<button type="button" class="seg-btn${active}" data-value="${value}"`
            + ` role="radio" aria-checked="${value === current ? 'true' : 'false'}"`
            + ` onclick="${onPickName}('${value}'); updateSegmented('${id}', '${value}')">${text}</button>`;
    }
    html += `</div></div>`;
    return html;
}

// ★ 把滑块摆到当前选中项上。
//   几何从按钮上量（不写死宽度）：选项文字长了、窗口缩放了、字体换了都能自动跟正。
//   animate=true 时滑过去（用户点击），false 时直接到位（首帧 / 缩放 / 字体就绪）。
//   ★ 选中项的类名不统一：.segmented 用 .seg-btn.active，「纸币/硬币」的 .rating-tabs
//     用 .rating-tab.active，所以两种都认。
function layoutSegmented(idOrBox, animate) {
    const box = (typeof idOrBox === 'string') ? document.getElementById(idOrBox) : idOrBox;
    if (!box || !box.querySelector) return;
    const pill = box.querySelector('.seg-pill');
    if (!pill) return;
    const active = box.querySelector('.seg-btn.active, .rating-tab.active');
    // ★ 兜底：设置页有可能是在"还没显示"的时候渲染的（那时所有 rect 都是 0），
    //   或者宽度被字体/侧边栏影响。挂个 ResizeObserver，一有真实尺寸就重新量。
    //   这里不会有回环：滑块是绝对定位，改 --seg-w 不会反过来改变容器宽度。
    if (!box.__segObserved && typeof ResizeObserver === 'function') {
        box.__segObserved = true;
        try {
            new ResizeObserver(function () { layoutSegmented(box, false); }).observe(box);
        } catch (e) {}
    }
    if (!animate) box.classList.add('seg-no-anim');
    if (active) {
        const bb = box.getBoundingClientRect();
        const ab = active.getBoundingClientRect();
        // 绝对定位的 left:0 贴的是 padding 边，所以要减掉容器左边框宽度
        box.style.setProperty('--seg-x', (ab.left - bb.left - box.clientLeft) + 'px');
        box.style.setProperty('--seg-w', ab.width + 'px');
        pill.style.visibility = '';
    } else {
        // 没有选中项（理论上不该发生）：把滑块收起来，别留在原地误导
        box.style.setProperty('--seg-w', '0px');
        pill.style.visibility = 'hidden';
    }
    if (!animate) {
        // 摆位这一帧不能被过渡吃掉，所以等两帧再恢复动画
        requestAnimationFrame(function () {
            requestAnimationFrame(function () { box.classList.remove('seg-no-anim'); });
        });
    }
}

function layoutAllSegmented(animate) {
    // ★ 带上 .rating-tabs（纸币/硬币）：它复用同一套 .seg-pill 滑块
    document.querySelectorAll('.segmented, .rating-tabs').forEach(function (box) { layoutSegmented(box, animate); });
}

// 点完立刻更新高亮，不等整页重渲染
function updateSegmented(id, value) {
    const box = document.getElementById(id);
    if (!box) return;
    box.querySelectorAll('.seg-btn').forEach(function (btn) {
        const on = btn.dataset.value === value;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    layoutSegmented(box, true);      // ★ 滑块滑过去
}

// ★ 窗口尺寸变了（侧边栏宽度/字号都会跟着变）滑块要重新量；缩放时不播动画。
//   字体晚到会让按钮宽度变，所以 fonts.ready 之后再量一次。
let segRelayoutRaf = 0;
window.addEventListener('resize', function () {
    if (segRelayoutRaf) cancelAnimationFrame(segRelayoutRaf);
    segRelayoutRaf = requestAnimationFrame(function () {
        segRelayoutRaf = 0;
        layoutAllSegmented(false);
    });
});
if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    document.fonts.ready.then(function () { layoutAllSegmented(false); });
}

// ========== 网格画质：缩略图 / 原图 ==========
// 默认缩略图（冷启动一个板块约 1~2MB，原图要 40~100MB）；缓存热了之后两者一样快，
// 所以给个开关让"想要更清晰"的时候自己开。
// ★ 界面风格开关：和「使用原图」「模糊搜索」同一种写法（setSwitchState 局部刷新，不整页重渲染）
// ★ 点背景风格卡：选完立刻重渲染，让高亮跟过去（预览是 CSS 动画，重渲染后重新生成）
// ★ 切换背景风格**不要整页重渲染**：
//   ① 重渲染会把滚动位置弹回去（用户反馈"滚动被强行拉到某处"）；
//   ② 预览小场景会整体重建，动画从头开始，看起来"突变"。
//   所以这里只做两件事：换背景 + 就地更新卡片高亮。
function pickGlassBg(v) {
    setGlassBg(v);
    var cards = document.querySelectorAll('.glass-preview-card');
    for (var i = 0; i < cards.length; i++) {
        var oc = cards[i].getAttribute('onclick') || '';
        if (oc.indexOf("'" + v + "'") >= 0) cards[i].classList.add('active');
        else cards[i].classList.remove('active');
    }
}

function toggleUIStyle() {
    const next = !isGlassStyle();
    setUIStyle(next ? 'glass' : 'standard');
    setSwitchState('uiStyleSwitch', next);
    // ★ 背景风格区块只在玻璃开启时出现，并且用 CSS 过渡丝滑展开/收起
    const sec = document.getElementById('glassBgSection');
    if (sec) {
        if (next) { sec.removeAttribute('aria-hidden'); if (typeof initGlassPreviews === 'function') initGlassPreviews(); }
        else sec.setAttribute('aria-hidden', 'true');
        requestAnimationFrame(function () { sec.classList.toggle('open', next); });
    }
}

function toggleGridOriginal() {
    const next = !(typeof gridUseOriginal === 'function' && gridUseOriginal());
    setGridUseOriginal(next);
    setSwitchState('gridOriginalSwitch', next);
    // ★ 已渲染视图里的 <img src> 还是旧的，必须主动作废，否则要刷新页面才生效
    if (typeof invalidateRenderedViews === 'function') invalidateRenderedViews();
}

// 封面轮播开关 / 停留时长：只写偏好，回主页时 home.js 的 enter() 读取
function toggleHomeCarousel() {
    const next = !(typeof homeCarouselOn === 'function' && homeCarouselOn());
    setHomeCarouselOn(next);
    setSwitchState('homeCarouselSwitch', next);
    setHomeDwellEnabled(next);
}

// 关掉自动轮播时，停留时长那张卡变灰 + 不可操作（不占位变化，避免设置页跳动）
function setHomeDwellEnabled(on) {
    const card = document.getElementById('homeDwellCard');
    if (card) card.classList.toggle('is-off', !on);
    ['homeDwellRange', 'homeDwellInput'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.disabled = !on;
    });
}

// ===== 封面轮播：停留时长滑杆（2.0–10.0 秒，0.1 秒一档）=====
// 用户 2026-12：「某区间内连续可调；拉动的条倾向于整数；时间保留一位小数；可以自己输入」。
// 吸附规则：离整秒 ±0.08s 以内就吸到整秒，其余保留一位小数。
function homeDwellSec() {
    return Math.round(homeCarouselDwell() / 100) / 10;
}

function dwellPct(sec) {
    const min = HOME_DWELL_MIN / 1000, max = HOME_DWELL_MAX / 1000;
    const p = (sec - min) / (max - min) * 100;
    return Math.max(0, Math.min(100, p)).toFixed(1);
}

function clampDwellRaw(v) {
    const min = HOME_DWELL_MIN / 1000, max = HOME_DWELL_MAX / 1000;
    let n = parseFloat(v);
    if (!isFinite(n)) n = 5;
    return Math.min(max, Math.max(min, n));
}

function magnetDwell(v) {
    const n = Math.round(v);
    return Math.abs(v - n) < 0.08 ? n : Math.round(v * 10) / 10;
}

function clampDwellSec(v) {
    return magnetDwell(clampDwellRaw(v));
}

function paintDwell(sec) {
    const r = document.getElementById('homeDwellRange');
    if (r) {
        r.value = sec.toFixed(1);
        r.style.setProperty('--p', dwellPct(sec) + '%');
    }
    // 正在输入时不要改写用户敲的文本
    const i = document.getElementById('homeDwellInput');
    if (i && document.activeElement !== i) i.value = sec.toFixed(1);
}

function homeDwellControlHtml() {
    const sec = homeDwellSec();
    const min = HOME_DWELL_MIN / 1000, max = HOME_DWELL_MAX / 1000;
    const off = !homeCarouselOn();
    const dis = off ? ' disabled' : '';
    return `<div class="toggle-card home-dwell-card${off ? ' is-off' : ''}" id="homeDwellCard">`
        + `<div class="toggle-label">停留时长</div>`
        + `<div class="home-dwell-row">`
        + `<input type="range" class="home-dwell-range" id="homeDwellRange" min="${min}" max="${max}" step="0.01"`
        + ` value="${sec.toFixed(1)}" style="--p:${dwellPct(sec)}%"${dis}`
        + ` oninput="onHomeDwellRange(this.value)" aria-label="轮播停留时长">`
        + `<span class="home-dwell-value">`
        + `<input type="number" class="home-dwell-input" id="homeDwellInput" min="${min}" max="${max}" step="0.1"`
        + ` value="${sec.toFixed(1)}" oninput="onHomeDwellNumber(this.value)"`
        + ` onchange="commitHomeDwellNumber(this)" onblur="commitHomeDwellNumber(this)"${dis}`
        + ` aria-label="轮播停留秒数">`
        + `<span class="home-dwell-unit">秒</span></span>`
        + `</div></div>`;
}

function onHomeDwellRange(v) {
    const sec = magnetDwell(clampDwellRaw(v));   // 先按原始精度吸附整数，再落一位小数
    setHomeCarouselDwell(Math.round(sec * 1000));
    paintDwell(sec);
}

function onHomeDwellNumber(v) {
    const n = parseFloat(v);
    if (!isFinite(n)) return;
    const sec = clampDwellSec(n);
    setHomeCarouselDwell(Math.round(sec * 1000));
    // 只推滑条，不改写正在输入的文本框
    const r = document.getElementById('homeDwellRange');
    if (r) {
        r.value = sec.toFixed(1);
        r.style.setProperty('--p', dwellPct(sec) + '%');
    }
}

function commitHomeDwellNumber(el) {
    const sec = magnetDwell(clampDwellSec(el.value));
    el.value = sec.toFixed(1);
    setHomeCarouselDwell(Math.round(sec * 1000));
    paintDwell(sec);
}

// ★ 展开时让**每一条**都错开淡入（用户要求，原来只动了前 6 条）。
//   错开只排"一屏装得下"的那些行：屏幕外的行用户根本看不到，给它们排长延迟有两个坏处 ——
//   ① 400 条 × 每行几毫秒会把整段拉成一两秒；② backwards 填充期间它们是隐藏的，
//   用户这时候往下滚会看到一片空白。
//   所以一屏之后的行延迟封顶（≈整个错开窗口），既不拖长也不会被"藏住"。
//   延迟只能逐行写（CSS 的 nth-child 写到固定条数就到头了），所以结束时要清干净。
function playPriceListRowsIn(body) {
    if (!body) return;
    if (typeof prefersReducedMotion === 'function' && prefersReducedMotion()) return;
    const rows = [...body.querySelectorAll('.price-list-item')];
    if (!rows.length) return;
    const ROW_H = 30;                                   // 见 .price-list-item 的高度
    const perScreen = Math.max(1, Math.ceil((body.clientHeight || 420) / ROW_H));
    const step = Math.max(8, Math.min(24, Math.round(260 / perScreen)));
    const maxDelay = Math.min(rows.length, perScreen) * step;
    rows.forEach((el, i) => {
        el.style.animationDelay = Math.min(i, perScreen) * step + 'ms';
        el.classList.add('pl-enter');
    });
    setTimeout(() => {
        rows.forEach(el => {
            el.classList.remove('pl-enter');
            el.style.animationDelay = '';
        });
    }, 420 + maxDelay);
}

// ★ 汇总行的"下滑展开 / 上滑收起"（用户要求；原来是 display 硬切 + 一次性淡入）。
//   display:none 是不能过渡的，所以：
//     · 展开：先 display:block，max-height 从 0 量到自然高度，动画走完再放开成 none
//       （放开是为了窗口变窄、文字换行时不被裁）。
//     · 收起：从当前高度滑回 0，动画走完才 display:none。
//   max-height 用实测值而不是写死的数字，换行/字号变化都不会被裁。
//
//   ★ 起滑必须推迟一帧（用户报"收起的动画有卡顿"）：切换筛选时，同一个任务里还要
//     重建整张 394 行的价格列表并给每行挂 FLIP —— 那是几十毫秒的重活。如果滑动跟它
//     抢同一帧，140/220ms 的动画头几帧直接被拖住，看起来就是卡顿。推到下一帧再起滑，
//     重活先跑完，动画自己走得很干净。
//   ★ 用双层 rAF（和 layoutSegmented 同一个套路）：单层有可能和"设起点"落在同一帧里
//     被合并成一次样式计算，那样起止值只剩一个，动画根本不会发生。两层能保证中间
//     隔了一次完整的样式/布局，起点一定生效。
let priceSummaryTimer = null;
let priceSummarySeq = 0;
let priceSummaryBarTimer = null;
// 与 layout.css 的 .price-list-body.open 的 max-height 一致（列表张开时的上限）
const PRICE_LIST_MAX_H = 420;
function afterNextPaint(fn) {
    requestAnimationFrame(function () { requestAnimationFrame(fn); });
}
// 汇总行的实高：写进 --pl-sum-h，列表靠它算出"收起时要吸收多少"。
// ★ 用 getBoundingClientRect 而不是 scrollHeight：后者量不到上下内边距（实测差 17px），
//   吸收量和让出量对不上，卡片还是会先被顶下去再弹回来。必须在汇总行可见时量。
function priceSummaryMeasure(sum) {
    const h = Math.round(sum.getBoundingClientRect().height) || 0;
    if (h > 0) document.documentElement.style.setProperty('--pl-sum-h', h + 'px');
    return h;
}
// 列表的自绘滚动条（挂在 body 上、按宿主旧几何画）。动画期间它跟不上新几何会看着错位，
// 所以先隐掉，动画结束再让它重新对位。
function priceSummaryBar(bodyEl, hide) {
    const rec = bodyEl && bodyEl.__cscroll;
    const bar = rec && rec.bar;
    if (!bar) return;
    if (hide) {
        bar.style.transition = 'opacity 0.1s linear';
        bar.style.opacity = '0';
    } else {
        bar.style.transition = '';
        bar.style.opacity = '';
        priceSummaryBarTimer = null;
        if (typeof window.refreshCustomScrollbars === 'function') window.refreshCustomScrollbars();
    }
}
function setPriceSummaryShown(sum, show, html) {
    if (!sum) return;
    // ★ 汇总内容由这里统一管：**收起时不要立刻换内容** —— 一换内容高度就先缩一下
    //   （实测量到 16px，页面跟着跳 51px）。旧数字要一路滑上去，滑完再换/清空。
    const nextHtml = typeof html === 'string' ? html : null;
    const applyHtml = () => { if (nextHtml !== null) sum.innerHTML = nextHtml; };
    // ★ 先看这个栏目本来在不在（class 是唯一口径：整页重渲染时也是按 filterInfo 写出来的）。
    //   用户："假如一直有这个栏目就不用重复展开收起，只有在'全部藏品'与其他东西切换的时候才要这个动画"
    //   —— 分类 → 另一个分类时汇总行一直在，只换数字，不该重播一遍下拉/上收。
    const wasShown = sum.classList.contains('shown');
    const seq = ++priceSummarySeq;                 // 期间又切了一次就以最后一次为准
    if (priceSummaryTimer) { clearTimeout(priceSummaryTimer); priceSummaryTimer = null; }

    const reduced = (typeof prefersReducedMotion === 'function') && prefersReducedMotion();
    const body = document.getElementById('priceListBody');
    const wrapper = sum.closest('.price-list-wrapper');
    const listOpen = !!(body && body.classList.contains('open'));
    // ★ 关键：列表开着的时候，让**列表自己吸收/让出**汇总行那段高度 ——
    //   汇总行 max-height 67→0 的同时，列表 max-height 420→487，两者用同一时长同一条缓动，
    //   任意时刻之和恒等于 487：卡片外框总高不变，卡片以下（统计图表、整页外观设置）
    //   一个像素都不动。三次"卡"的根子就是整页跟着汇总行上下动 ——
    //   动 max-height 是布局动画，下面那一大段每帧都要重排重绘。
    //   列表没开（没有列表可吸收）时就不播动画，一次到位：一帧的事，不会卡。
    const canAbsorb = listOpen && !reduced;
    const setAbsorb = (on) => { if (body) body.classList.toggle('absorb', !!on); };
    const moveBar = (hide) => { if (listOpen) priceSummaryBar(body, hide); };
    // 列表要吸收/让出的那一段 = 汇总行实高 h。动画期间写**明确 px**：
    //   calc() 里带 var 的 max-height 浏览器不做插值（实测直接跳变，页面照样抖），
    //   两端都是纯 px 才真的过渡；收尾再交回 .absorb 类（算出来的值一模一样，不会跳）。
    const sumH = () => Math.round(sum.getBoundingClientRect().height) || 0;
    const pinBody = (px) => { if (body && canAbsorb) body.style.maxHeight = px + 'px'; };
    const clearBody = () => { if (body) body.style.maxHeight = ''; };

    if (wasShown === show) {                       // 状态没变：只换数字，不重播动画
        applyHtml();
        sum.style.display = show ? 'block' : 'none';
        sum.style.maxHeight = show ? 'none' : '';
        if (show) priceSummaryMeasure(sum);
        setAbsorb(!show);
        clearBody();
        moveBar(false);
        return;
    }

    if (reduced) {                                 // 减弱动效：一次到位，不播动画
        applyHtml();
        sum.classList.toggle('shown', show);
        sum.style.display = show ? 'block' : 'none';
        sum.style.maxHeight = show ? 'none' : '';
        if (show) priceSummaryMeasure(sum);
        setAbsorb(!show);
        clearBody();
        return;
    }

    moveBar(true);
    if (show) {
        // ── 下滑展开 ──
        applyHtml();
        sum.classList.add('shown');
        sum.style.display = 'block';
        const h = sumH();
        setAbsorb(false);                          // 静止值交回 CSS（420）
        pinBody(PRICE_LIST_MAX_H + h);             // 起点 = 刚才的吸收态高度，本帧不变
        if (wrapper) wrapper.classList.add('sum-expanding');
        // 先把起点定在 0（本帧就被样式计算吃掉），两帧后再放开到自然高度
        sum.style.maxHeight = '0px';
        afterNextPaint(() => {
            if (seq !== priceSummarySeq) return;
            sum.style.maxHeight = sum.scrollHeight + 'px';
            pinBody(PRICE_LIST_MAX_H);             // 487 → 420：与汇总行的 0 → h 精确互补
            // 220ms（--dur-2）+ 余量：滑完再放开高度上限
            priceSummaryTimer = setTimeout(() => {
                if (seq !== priceSummarySeq) return;
                sum.style.maxHeight = 'none';
                if (wrapper) wrapper.classList.remove('sum-expanding');
                clearBody();
                priceSummaryMeasure(sum);
                moveBar(false);
                priceSummaryTimer = null;
            }, 300);
        });
    } else {
        // ── 上滑收起 ──
        // ★ 这里必须先把 .shown 摘掉：.shown 上的过渡是入场时长（--dur-2/220ms），
        //   而列表吸收走的是退场时长（--dur-1/140ms），两边不同步卡片就会先被顶下去再弹回来。
        //   摘掉后两边都是 --dur-1/--ease-in，任意时刻高度之和恒定。
        //   摘类造成的高度变化会被同一帧写入的内联 max-height 立刻盖掉，不会先塌一下。
        // ★ 这里**不能**再判断 canAbsorb 就 return：列表没收起时没有东西可以吸收，
        //   但汇总行自己照样要滑走（用户报的"价格列表没展开时这个小栏目收不起来"就是这句）。
        const h = sumH();                          // ★ 必须在摘 .shown 之前量：摘了 max-height 就是 0
        priceSummaryMeasure(sum);
        sum.classList.remove('shown');
        pinBody(PRICE_LIST_MAX_H);                 // 从静止值 420 起（下一帧滑到 420 + h）
        sum.style.maxHeight = h + 'px';            // 从实高起
        afterNextPaint(() => {
            if (seq !== priceSummarySeq) return;
            sum.style.maxHeight = '0px';
            pinBody(PRICE_LIST_MAX_H + h);         // 420 → 487：与汇总行的 h → 0 精确互补
            // 140ms（--dur-1）+ 余量：滑动结束再收掉 display
            priceSummaryTimer = setTimeout(() => {
                if (seq !== priceSummarySeq) return;
                sum.style.display = 'none';
                sum.style.maxHeight = '';
                setAbsorb(true);                   // 静止态交给 CSS，值与刚才的内联完全一致
                clearBody();
                applyHtml();                       // 空内容留到最后再换
                moveBar(false);
                priceSummaryTimer = null;
            }, 260);
        });
    }
}

function togglePriceList() {
    const body = document.getElementById('priceListBody');
    const arrow = document.getElementById('priceListArrow');
    if (!body || !arrow) return;
    // ★ 以模块级变量为准（而不是 classList.toggle 盲翻）：
    //   重渲染后 DOM 的 class 是按 priceListOpen 写出来的，两边必须同一个口径。
    priceListOpen = !priceListOpen;
    body.classList.toggle('open', priceListOpen);
    arrow.classList.toggle('open', priceListOpen);
    // ★ 展开时全部条目错开进来（用户报的"展开缺少动画"：原来只有容器 max-height 在动，
    //   行是一次性出现的，看着还是硬切）。
    if (priceListOpen) playPriceListRowsIn(body);
}

function updateSettingsPageTheme(color) {
    document.querySelectorAll('.theme-color, .color-block').forEach(el => {
        el.classList.remove('active');
        if (el.dataset.color === color) {
            el.classList.add('active');
        }
    });
    const picker = document.getElementById('settingsCustomColor');
    if (picker) picker.value = color;
}

function addCurrentCustomColor() {
    const picker = document.getElementById('settingsCustomColor');
    if (!picker) return;
    const color = picker.value;
    addCustomColor(color);
    renderSettingsPage();
    if (typeof setTheme === 'function') setTheme(color);
}

// ========== 清除图片缓存 ==========
function clearImageCache() {
    if (!cacheConfirmPending) {
        cacheConfirmPending = true;
        fadeText('确 定 吗 ？');
        cacheConfirmTimer = setTimeout(() => {
            cacheConfirmPending = false;
            fadeText('清除图片缓存');
        }, 3000);
        return;
    }
    clearTimeout(cacheConfirmTimer);
    cacheConfirmPending = false;
    performClearImageCache();
}

async function performClearImageCache() {
    try {
        if (!('caches' in window)) throw new Error('浏览器不支持 Cache API');
        const keys = await caches.keys();
        await Promise.all(
            keys.filter(k => k.startsWith('collection-images')).map(k => caches.delete(k))
        );
        if ('serviceWorker' in navigator) {
            const registration = await navigator.serviceWorker.getRegistration();
            if (registration) {
                await registration.update();
                if (registration.waiting) {
                    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
            }
        }
        fadeText('已 清 除');
        setTimeout(() => fadeText('清除图片缓存'), 2000);
    } catch (e) {
        fadeText('清除失败！');
        setTimeout(() => fadeText('清除图片缓存'), 1000);
    }
}

function fadeText(text) {
    const span = document.getElementById('clearCacheText');
    if (!span) return;
    span.style.transition = 'opacity 0.15s ease';
    span.style.opacity = '0';
    setTimeout(() => {
        span.textContent = text;
        span.style.opacity = '1';
    }, 150);
}

// ========== 清除文章缓存 ==========
function clearArticleCache() {
    if (!articleCacheConfirmPending) {
        articleCacheConfirmPending = true;
        fadeArticleText('确 定 吗 ？');
        articleCacheConfirmTimer = setTimeout(() => {
            articleCacheConfirmPending = false;
            fadeArticleText('清除文章缓存');
        }, 3000);
        return;
    }
    clearTimeout(articleCacheConfirmTimer);
    articleCacheConfirmPending = false;
    articleContentCache = {};
    articlePlainTextCache = {};
    // ★ 索引没了，"建索引"这件事也必须一起重置（否则会有两个后果）：
    //   ① articlePreloadPromise 还钉在那个"已经跑完"的旧 Promise 上，
    //      之后切到全文 / 再进文章板块都只会拿到它、**不会真的重建**，
    //      于是全文搜索静默退化成只搜标题，而且再也恢复不了（只能刷新页面）。
    //   ② 提示词会一直停在"全文还在加载中"（状态永远回不到 ready）。
    //   清掉这三样之后，下次进文章板块（tab-switcher 在全文模式下会调
    //   preloadAllArticles）就会真的重建，提示词也会重新走一遍加载中 → 准备好啦。
    articlePreloadPromise = null;
    isArticlePreloading = false;
    articleFulltextState = 'idle';
    fadeArticleText('已 清 除');
    setTimeout(() => fadeArticleText('清除文章缓存'), 1000);
}

function fadeArticleText(text) {
    const span = document.getElementById('clearArticleCacheText');
    if (!span) return;
    span.style.transition = 'opacity 0.15s ease';
    span.style.opacity = '0';
    setTimeout(() => {
        span.textContent = text;
        span.style.opacity = '1';
    }, 150);
}

// ========== 清除 CDN 缓存（已移除） ==========
// 原先这里调用 jsDelivr purge 接口。现已移除，原因：
//   本仓库体积远超 jsDelivr 的 50MB 包上限，purge 会让 jsDelivr 无法重建缓存，
//   所有图片被 302 到 raw.githubusercontent.com（非 CDN、严格限流、明显更慢），
//   且这种状态无法自行恢复。图片现已改为 GitHub Pages 同源直出，jsDelivr 不再参与，
//   更新图片时用上方的「清除图片缓存」清掉本地 SW 缓存即可。