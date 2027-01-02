// ==================== category-view.js ====================

let copyDetailList = []; // 当前分类页已渲染的 copy 元信息，供详细信息卡片使用

// ========== 通过分类树查找 dataKey（纸币/硬币统一） ==========
function findDataKeyByCategory(categoryId, subId) {
    const tree = getCategoryTree();
    for (const cat of tree) {
        if (cat.id === categoryId) {
            if (subId && cat.children) {
                for (const sub of cat.children) {
                    if (sub.id === subId) {
                        return sub.dataKey;
                    }
                }
                return null; // 子分类不存在
            }
            // 无子分类或未指定子分类，返回自身 dataKey
            return cat.dataKey || null;
        }
    }
    return null;
}

function renderCurrentCategory() {
    if (!currentCategoryId) {
        switchToCurrentContainer();
        renderOverview();
        triggerViewAnimation();
        return;
    }

    // ★ 归属校验（"当前位置"失效就丢弃）。
    //   focusSeries/focusVariety 是**序号**，只在同一个分类内才有意义。
    //   用户在 A 分类展开了系列 3，再切到只有 2 个系列的 B 分类 —— 若不丢弃，
    //   buildRoute() 会写出 B/s3 这种指向不存在系列的链接，别人点开会看到错误页面。
    //   ★ 判定条件是"序号所属分类**变了**"，不是"当前 scope 不等于本分类"：
    //     后者有时序漏洞 —— renderSeriesList() 会把 focusScope 提前写成新分类的 scope，
    //     而序号还是旧分类的，此时"等于当前"成立，旧序号就被当成新分类的写进 URL
    //     （实测：从 rmb3 切到纪念钞，地址栏变成 #notes/commemorative/s1/v0）。
    //     focusOwner 与渲染时机解耦，所以只看它。
    const nowScope = getCategoryScope();
    if (focusOwner !== null && focusOwner !== nowScope) {
        focusSeries = [];
        focusVariety = [];
        const st = modeStates[currentMode];
        if (st) { st.focusSeries = []; st.focusVariety = []; }
    }
    focusOwner = nowScope;
    focusScope = nowScope;

    if (currentMode === MODE.SPECIAL) {
        renderSpecialContent();
        return;
    }

    const tree = getCategoryTree();
    const cat = tree.find(c => c.id === currentCategoryId);
    if (!cat) { renderOverview(); triggerViewAnimation(); return; }

    // ★ 滚动记忆的归属判定：currentCategoryId 在子分类里指向的是**父分类**，
    //   所以"进出子分类"不会被误判成换了板块；只有真的换了顶级分类才作废旧记忆。
    if (typeof noteCategoryOwner === 'function') noteCategoryOwner(cat.id);

    // 如果有子分类但未选择子分类，显示分类概览
    if (cat.children && cat.children.length > 0 && !currentSubId) {
        renderCategoryOverview(cat);
        return;
    }

    // ★ 统一使用 findDataKeyByCategory，不再依赖 subCategoryMap
    let dataKey = null;
    if (currentSubId) {
        dataKey = findDataKeyByCategory(cat.id, currentSubId);
    }
    if (!dataKey && cat.dataKey) {
        dataKey = cat.dataKey;
    }

    if (!dataKey) { renderOverview(); triggerViewAnimation(); return; }

    const data = getData(dataKey);
    if (!data) {
        const app = getRenderContainer();
        app.innerHTML = emptyPage('collection', '啥都木有');
        if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(app);
        triggerViewAnimation();
        return;
    }

    const subName = currentSubId ? getSubName(cat, currentSubId) : '';
    const title = subName || (cat.name || '');
    renderSeriesList(data, title);
}

function getSubName(cat, subId) {
    if (cat.children) {
        for (const sub of cat.children) {
            if (sub.id === subId) return sub.name;
        }
    }
    return '';
}

function renderCategoryOverview(cat) {
    const app = getRenderContainer();

    let allItems = [];
    let globalIndex = 1;

    if (cat.children && cat.children.length > 0) {
        for (const sub of cat.children) {
            const data = getData(sub.dataKey);
            if (!data || !data.series) continue;

            const catLabel = cat.name + ' - ' + sub.name;
            for (let si = 0; si < data.series.length; si++) {
                const series = data.series[si];
                if (series.varieties) {
                    for (let vi = 0; vi < series.varieties.length; vi++) {
                        const variety = series.varieties[vi];
                        if (!variety.copies) continue;
                        for (let ci = 0; ci < variety.copies.length; ci++) {
                            allItems.push({
                                catLabel, catId: cat.id, subId: sub.id,
                                dataKey: sub.dataKey, si, vi, ci,
                                series, variety, copy: variety.copies[ci],
                                hasVarieties: true, globalIndex: globalIndex++
                            });
                        }
                    }
                } else if (series.copies) {
                    for (let ci = 0; ci < series.copies.length; ci++) {
                        allItems.push({
                            catLabel, catId: cat.id, subId: sub.id,
                            dataKey: sub.dataKey, si, vi: null, ci,
                            series, variety: null, copy: series.copies[ci],
                            hasVarieties: false, globalIndex: globalIndex++
                        });
                    }
                }
            }
        }
    }

    // ★ 分享模式：分类概览也只显示**分享范围内**的藏品 —— 范围外的**直接不渲染**，
    //   不是变灰（用户原话：「概览不展示指的是直接不显示出来，而不是把不显示的变成灰色」）。
    //   与 overview.js 全局概览同一口径、同一个谓词（shareRouteAllowed ⇒ shareScopeMatch）。
    //   子分类的路由是**三段** notes/<父id>/<子id>，父 id 不能丢。
    if (typeof shareRouteAllowed === 'function') {
        const modeSeg = String(location.hash || '').replace(/^#/, '').split('/')[0] || 'notes';
        allItems = allItems.filter(function (it) {
            let h = modeSeg + '/' + it.catId + (it.subId ? '/' + it.subId : '') + '/s' + it.si;
            if (it.hasVarieties && it.vi !== null && it.vi !== undefined) h += '/v' + it.vi;
            return shareRouteAllowed(h);
        });
    }

    let html = `<div class="overview-header"><h2>${escapeHtml(cat.name)}</h2><p>共${allItems.length}件藏品</p></div>`;
    if (allItems.length === 0) {
        html += emptyPage('collection', '啥都木有');
        app.innerHTML = html;
        if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(app);
        triggerViewAnimation();
        return;
    }

    const grouped = {};
    const groupSub = {};
    for (const item of allItems) {
        if (!grouped[item.catLabel]) grouped[item.catLabel] = [];
        grouped[item.catLabel].push(item);
        groupSub[item.catLabel] = item.subId;
    }

    for (const [label, items] of Object.entries(grouped)) {
        html += `<div class="search-result-group">`;
        html += `<div class="search-group-header">${escapeHtml(label)}<span class="count">${items.length}件</span></div>`;
        for (const item of items) {
            const c = item.copy;
            const img1 = getImageUrl(c.img1);
            const img2 = getImageUrl(c.img2);
            const g1 = gridImg(c.img1);
            const g2 = gridImg(c.img2);
            const displayName = item.hasVarieties && item.variety
                ? `${item.series.seriesName} - ${item.variety.varietyName}`
                : item.series.seriesName;

            const catalogNum = c.catalogNumber || c.krause || '';
            const catalogDisplay = formatCatalogNumber(catalogNum);

            html += `<div class="search-result-item" onclick="navigateFromOverview('${item.dataKey}', ${item.si}, ${item.hasVarieties ? item.vi : 'null'}, ${item.ci}, ${item.hasVarieties})">`;
            html += `<div class="dual-thumb">`;
            if (img1) html += `<img class="mini-thumb" src="${escapeAttr(g1.src)}"${thumbFallbackAttr(g1.fallback)} loading="lazy" decoding="async" alt="" onclick="event.stopPropagation(); openModal('${escapeAttr(img1)}', '${escapeAttr(img2 || img1)}')">`;
            if (img2) html += `<img class="mini-thumb" src="${escapeAttr(g2.src)}"${thumbFallbackAttr(g2.fallback)} loading="lazy" decoding="async" alt="" onclick="event.stopPropagation(); openModal('${escapeAttr(img2)}', '${escapeAttr(img1 || img2)}')">`;
            if (!img1 && !img2) html += `<div class="mini-thumb" style="display:flex;align-items:center;justify-content:center;font-size:0.5rem;">O_O</div>`;
            html += `</div>`;
            html += `<div class="info">`;
            html += `<div class="name">${escapeHtml(displayName)}</div>`;
            html += `<div class="detail">`;
            if (c.version) html += `${escapeHtml(c.version)} · `;
            // ★ 评级公司在分数**前面**、中间恰好一个半角空格（`PCGS MS67`）—— 与
            //   overview.js 的 renderOverviewGroup() 同一口径（那边管全局概览 #coins，
            //   这里管分类概览 #coins/<父分类>；两处都是"概览"，用户要求一起改）。
            //   与详情页的色块（下面 renderCopiesList：公司 + 空格 + 分数）也是同一口径。
            //   · 公司键名 gradingCompany（分数是 grade/condition），纸币没有这个字段
            //     ⇒ 对纸币恒等变换。
            //   · 仍然按板块分流（isCoinBoardLayout()），纸币/其它板块文本逐字不变。
            //   · 没有公司时不加前缀：不留前导空格、不出现 undefined/null
            //     （含字符串 "undefined"/"null" 那种坏值）。
            //   ★ 为什么这段逻辑在两处各写一遍、不抽公共函数：verify-flip-state.mjs 会按
            //     花括号配平把本文件里的单个函数抽出来塞进 vm 跑，抽出去的函数若引用别处
            //     定义的新函数就会 ReferenceError；所以本文件保持自包含，两边一致性由
            //     verify-coin-overview-company.mjs 同时覆盖两条路由来守（那边 ① 与 ② 两节）。
            const rawCompany = (typeof c.gradingCompany === 'string' && isCoinBoardLayout()) ? c.gradingCompany.trim() : '';
            const companyText = (rawCompany && rawCompany !== 'undefined' && rawCompany !== 'null') ? rawCompany : '';
            if (companyText) html += `${escapeHtml(companyText)} `;
            if (c.condition || c.grade) html += `${escapeHtml(c.condition || c.grade)} · `;
            if (c.year) html += `${c.year}年发行`;
            if (catalogDisplay) html += ` · ${escapeHtml(catalogDisplay)}`;
            html += `</div></div>`;
            html += `<div class="index-num">#${item.globalIndex}</div>`;
            html += `</div>`;
        }
        html += `</div>`;
    }

    app.innerHTML = html;
    // ★ 概览页不播国家地标动画
    if (window.ForeignLandmarks) window.ForeignLandmarks.hide();
    triggerViewAnimation();

    // ★ 分类概览页：把离开前记住的滚动位置放回去（同板块内往返才有效，见 core.js）
    if (typeof restoreCategoryScroll === 'function') restoreCategoryScroll();

    // ★ 分类概览图片是懒加载的，渲染完成后在后台补齐
    if (typeof schedulePrecacheCurrentView === 'function') schedulePrecacheCurrentView();
}

function renderSeriesList(data, title) {
    const app = getRenderContainer();
    copyDetailList = []; // 重置详细信息列表

    // ★ 注意：pendingReveal 只对"这一次渲染"有效。无论下面走哪个分支都必须消费掉，
    //   否则空数据提前 return 时它会残留下来，污染下一次无关的分类渲染。
    const reveal = (pendingReveal && pendingReveal.catId === String(currentSubId || currentCategoryId || ''))
        ? pendingReveal : null;
    pendingReveal = null;

    if (!data || !data.series || data.series.length === 0) {
        app.innerHTML = emptyPage('collection', '啥都木有，赶快攒钱库库买入۹( ÒہÓ )۶');
        app.__copyDetailList = copyDetailList;
        // ★ 空分类页（如第一套人民币暂无藏品）也照样播对应动画
        if (window.ForeignLandmarks) window.ForeignLandmarks.play(currentCategoryId, currentSubId || '', app);
        if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(app);
        return;
    }

    // ★ 本分类的作用域（用于给手风琴 id 加前缀，避免跨分类撞名 —— 审查报告 B7）
    const accScope = getCategoryScope();

    // ★ 此刻才最终确定"当前位置"的归属：这里渲染的一定是目标分类，
    //   所以 focusOwner/focusScope 取本分类作用域必然正确。
    //   为什么不放在 applyRoute / enter* 里定：那两处都可能早于容器建立
    //   （getContainerKey() 还不代表目标分类），而且这一路上 syncRoute() 会被调用多次，
    //   归属一旦填错，buildRoute() 就会把序号丢掉甚至写成别的分类的序号。
    //   放在"真正渲染这个分类"的唯一出口上，比在调用链里补更稳。
    focusOwner = accScope;
    focusScope = accScope;
    // ★ 但序号不能无条件继承：只有"本次渲染确实展开了某些系列"才保留展开态。
    //   反例（实测）：在 rmb3 展开 s1/v0 → 去搜索 → 再点侧边栏回到 rmb3。
    //   这条路径既没走 applyRoute（没有 pendingReveal），也没走"能恢复展开态"的
    //   enterNotesOrCoinsTab，于是界面上一个系列都没展开，而 focus 还留着 s1/v0，
    //   buildRoute() 就写出 …/s1/v0 —— URL 声称的位置和眼前所见不一致，复制出去是错的。
    //   没有 reveal 指令 = 本次不是"定位跳转"，那就以"什么都没展开"为准。
    //
    //   ★ 归一成数组：reveal 可能来自深链接（列表）或概览/搜索（单值），
    //     统一在这里转成集合，下面按集合判定，两条来源就不会各写一套逻辑。
    const wantSeries = new Set();
    const wantVarieties = new Set();
    // ★ 记忆接线：站点已经会把“用户手动展开/收起过的展开态”反推到 focusSeries / focusVariety
    //   （见 core.js 的 collectScopedExpanded / focusFromDom），但渲染时从来没用上，所以那句“按您的习惯保留”一直是空的。
    //   这里把它们当作“本分类的记忆”接进来；只认当前作用域的 id，不跨分类串台。
    //   ★ 用 id 直接比对（而不是拆字符串拼 si.vi），这样不依赖 id 的拼接格式。
    const memSnap = ((window.__expandMemoryByScope || {})[accScope]) || {};
    const memSeriesIds = new Set((memSnap.expandedSeries || []).map(String));
    const memVarietyIds = new Set((memSnap.expandedVarieties || []).map(String));
    if (reveal) {
        const sList = (reveal.sIdxList && reveal.sIdxList.length)
            ? reveal.sIdxList
            : ((reveal.sIdx === undefined || reveal.sIdx === null) ? [] : [reveal.sIdx]);
        for (const n of sList) if (Number.isFinite(n)) wantSeries.add(n);
        // 新链接的品种用 si.vi 对表达（能跨系列）；旧的单值 vIdx 归属同一个 s
        for (const pair of (reveal.vPairList || [])) {
            if (Number.isFinite(pair[0]) && Number.isFinite(pair[1])) wantVarieties.add(pair[0] + '.' + pair[1]);
        }
        if (reveal.vIdx !== undefined && reveal.vIdx !== null && Number.isFinite(reveal.vIdx)) {
            const host = sList.length ? sList[0] : 0;
            wantVarieties.add(host + '.' + reveal.vIdx);
        }
    }
    if (!reveal) {
        focusSeries = [];
        focusVariety = [];
    }
    // ★★ 靠"记忆"还原的展开也必须进深链（用户报告："能够记忆不同板块的展开，但是这没有在深链
    //   上面体现 —— 点开另外一个曾经展开过的板块后，深链接总是空的，刷新后会丢失展开状态"）。
    //   症状成因：本函数在这里把 focusSeries 清空后，下面只会拿 __expandMemoryByScope 把记忆里
    //   的系列/品种**自动打开**（只改 DOM 的 open 类），从不回写 focusSeries ⇒ buildRoute() 的
    //   `focusSeries.length` 为 0、s/v 段写不出来 ⇒ URL 是空的；而记忆是内存态（modeStates /
    //   __expandMemoryByScope），刷新就没了 ⇒ 展开态彻底丢失。两条现象合起来正是用户描述的样子。
    //   修法：渲染落地后从 DOM 重新采集一次并同步路由（focusFromDom + syncRoute）。
    //   ★ 为什么用 focusFromDom 而不是在这里自己算 s/v：它只认 DOM 里**真正开着**的东西，
    //     于是天然满足上面那条"本次没有展开就不许写序号"的口径（DOM 没开 → 序号自然为空），
    //     比"渲染时先清空、之后再不管"更严格；而且它建立的 focusOwner 就是当前分类，
    //     不会再出现"序号属于旧分类 ⇒ buildRoute 的归属校验为假 ⇒ 段被静默丢掉"。
    //   ★ 分三次：渲染里同步加 open 类的那部分落地后一次；档位②/③那种分步异步补开
    //     （见上面 340/760/1400 那几处 setTimeout）跑完再各补一次，否则最后几个品种会漏。
    if (typeof syncFocusAndRoute === 'function') {
        const resync = function () {
            try {
                syncFocusAndRoute();                 // 内部即 focusFromDom() + syncRoute()（只 replaceState）
                if (st) {                            // 展开态一并重拍档，切板块回来时也一致
                    st.focusSeries = focusSeries.slice();
                    st.focusVariety = focusVariety.slice();
                }
            } catch (e) { }
        };
        setTimeout(resync, 0);
        setTimeout(resync, 200);
        setTimeout(resync, 600);
        setTimeout(resync, 1200);
        setTimeout(resync, 2000);
        setTimeout(resync, 3000);
    }
    const st = modeStates[currentMode];
    if (st) {
        st.focusOwner = accScope;
        st.focusScope = accScope;
        // 展开态一并落档：切板块再回来时靠它还原地址栏
        st.focusSeries = focusSeries.slice();
        st.focusVariety = focusVariety.slice();
    }

    let html = `<div class="series-header">`;
    html += `<h2>${escapeHtml(title || data.name || '')}</h2>`;
    if (data.desc) html += `<div class="series-desc">${escapeHtml(data.desc)}</div>`;
    html += `</div>`;
    html += `<div class="series-container">`;

    for (let si = 0; si < data.series.length; si++) {
        const series = data.series[si];
        const seriesId = seriesScopeId(accScope, si);

        // ★ 「全部展开」档：进入分类时自动全开。
        //   不能只在渲染里加 open 类（会被进入时的 closeAllAccordions() 扫掉），
        //   所以延后补开。只安排一次，且仅在 autoExpandAll() 为真（档位为 all 且该分类无记忆）时。
        if (si === 0 && autoExpandAll(getCategoryScope()) && !window.__autoExpandScheduled) {
            window.__autoExpandScheduled = 1;
            const runAll = () => { try { openListsIn(document); document.querySelectorAll('.series-body').forEach(b => { if (!b.classList.contains('open')) { b.classList.add('open'); b.style.maxHeight = 'none'; } const ic = document.getElementById('icon-' + String(b.id || '').replace(/^body-/, '')); if (ic) ic.classList.add('open'); }); openListsIn(document);
                // ★ 这一档已经替这些系列开过一次了 ⇒ 记成"档位已用过"。
                //   于是你把它收起、再点开时，档位不再插手（不会把里面手动收起的品种又撞开），
                //   一律按你自己留下的状态 —— 与 toggleSeries 里 firstExpand 是同一件事。
                try { const __sc = getCategoryScope(); document.querySelectorAll('.series-body').forEach(function (b) { const sid = String(b.id || '').replace(/^body-/, ''); if (sid) markSeriesDepthUsed(__sc, sid); }); } catch (e) { }
            } catch (e) { } };
            requestAnimationFrame(runAll); setTimeout(runAll, 300); setTimeout(runAll, 700);
        }

        // ★ 空系列：既没有品种，也没有条目。这种系列**不能**渲染成可点击的头 ——
        //   点下去三角形会转（open 类加上了），但系列体里什么都没有，scrollHeight=0，
        //   视觉上就是「点了没反应」。用户报的"概览跳转点不开"最终定位到这里：
        //   数据里曾把「啥都木有」这句占位提示直接写成了 seriesName。
        //   改为输出一行不可展开的占位行，不再给三角形这个假交互。
        const varieties = series.varieties || [];
        const copies = series.copies || [];
        const isEmptySeries = varieties.length === 0 && copies.length === 0;

        if (isEmptySeries) {
            html += `<div class="series-year-row series-year-row-empty">`;
            html += `<div class="series-year-header series-year-header-empty">`;
            html += `<span class="series-name-label series-name-label-empty">${escapeHtml(series.seriesName)}</span>`;
            html += `<span class="series-empty-badge">暂无藏品</span>`;
            html += `</div></div>`;
            continue;
        }

        // 本系列是否要在本次渲染里直接展开
        const openSeries = wantSeries.has(si) || memSeriesIds.has(seriesId) || autoExpandAll(getCategoryScope());

        let seriesTotal = 0;
        if (series.varieties) {
            for (const v of series.varieties) seriesTotal += (v.copies ? v.copies.length : 0);
        } else {
            seriesTotal += (series.copies ? series.copies.length : 0);
        }

        html += `<div class="series-year-row">`;
        html += `<div class="series-year-header" onclick="toggleSeries('${seriesId}', this)">`;
        html += `<span class="series-name-label">${escapeHtml(series.seriesName)}</span>`;
        html += `<span class="series-count-badge">${seriesTotal}件</span>`;
        html += `<span class="series-expand-icon${openSeries ? ' open' : ''}" id="icon-${seriesId}">▼</span>`;
        html += `</div>`;
        html += `<div class="series-body${openSeries ? ' open' : ''}" id="body-${seriesId}"${openSeries ? ' style="max-height:none;"' : ''}>`;

        if (series.varieties && series.varieties.length > 0) {
            for (let vi = 0; vi < series.varieties.length; vi++) {
                const variety = series.varieties[vi];
                const copies = variety.copies || [];
                const uid = varietyScopeId(accScope, si, vi);
                // 目标品种：仅在目标系列内部才认，避免在别的系列里误展开同序号品种
                // ★ 用 si.vi 复合键：新品种段能跨系列（v1.0,3.2），只比 vi 会串台
                // ★★ 品种的开合**不继承系列的**（用户口径："关闭最上层后再次展开要保留关闭前的状态"）。
                //   收起系列只是把它自己关上，里面"用户留下的品种展开态"必须照原样渲染出来：
                //   系列体是关着的，所以此刻看不见；一旦再展开系列，就正好回到关闭前的深度。
                //   原来写成 `openSeries && (...)`，记忆里的品种被系列的开合状态一票否决 ⇒
                //   收起系列 + 切板块再回来，只能回到"中间那层"，还要再点一次才是单张（用户报告）。
                //   不切板块时之所以正常，是因为 DOM 没重建、里面的 open 类还在，看着像是"记住了"。
                //   另外这也和记忆的口径一致：collectScopedExpanded() 本来就是扫全部 .copy-list.open，
                //   从不看父体系列开不开 —— 渲染这一侧原来比记忆更严，是两处口径不一致造成的。
                const openVariety = wantVarieties.has(si + '.' + vi) || memVarietyIds.has(uid) || autoExpandAll(getCategoryScope());

                html += `<div class="variety-row">`;
                html += `<div class="variety-header" onclick="toggleVariety('${uid}', this)">`;
                html += `<span class="variety-name">${escapeHtml(variety.varietyName)}</span>`;
                html += `<span class="variety-summary">`;
                html += `<span class="count">${copies.length}件</span>`;
                html += `<span class="variety-expand-icon${openVariety ? ' open' : ''}" id="icon-${uid}">▼</span>`;
                html += `</span></div>`;
                html += `<div class="copy-list${openVariety ? ' open' : ''}" id="list-${uid}" data-acc-v="${vi}"${openVariety ? ' style="max-height:none;opacity:1;"' : ''}>`;
                // ★ 有品种但品种里没条目时（例如 japan 的 C/D/E 序列：品种名是真实资料，
                //   只是还没上图），仍然渲染出「啥都木有」这一行 —— 保证展开后**有内容**，
                //   否则同样会出现"三角形转了但不展开"。
                html += renderCopiesList(copies, data.detailFields, `${series.seriesName} - ${variety.varietyName}`, vi);
                html += `</div></div>`;
            }
        } else if (series.copies && series.copies.length > 0) {
            // ★ data-acc-permanent：无品种系列的条目列表没有对应的"品种头"可以再点开，
            //   所以它必须**永久展开**，不能让 closeAllAccordions() 收起来
            //   （否则系列体唯一的子元素高度为 0，系列体的 scrollHeight 也变成 0，
            //   表现为"三角形转了但什么都不展开"）。详见 core.js 的 closeAllAccordions()。
            html += `<div class="copy-list open" id="copies-${seriesId}" data-acc-series="${si}" data-acc-v="-1" data-acc-permanent="1" style="max-height:none;opacity:1;">`;
            html += renderCopiesList(series.copies, data.detailFields, series.seriesName, -1);
            html += `</div>`;
        }

        html += `</div></div>`;
    }

    html += `</div>`;
    app.innerHTML = html;
    // ★ 把这一份详细信息列表挂到容器上：容器复用、切回本分类时由
    //   core.js 的 switchViewContainer() 还原，避免读到别的板块留下的 copyDetailList。
    app.__copyDetailList = copyDetailList;

    // ★ 分类页（系列列表）：同样把离开前记住的滚动位置放回去
    if (typeof restoreCategoryScroll === 'function') restoreCategoryScroll();

    // ★ 国家地标动画（lab Country menu 移植版）：点进对应分类页时在内容区右下角播一次
    //   （外币：日本/法国/巴西；人民币：第一~五套 → 中国）
    if (window.ForeignLandmarks) window.ForeignLandmarks.play(currentCategoryId, currentSubId || '', app);

    // ★ 藏品列表图片是懒加载的，渲染完成后在后台补齐
    if (typeof schedulePrecacheCurrentView === 'function') schedulePrecacheCurrentView();
}

// ★ 当前渲染的是不是硬币板块。
//   为什么需要它：renderCopiesList() 是**纸币与硬币共用**的（renderCategoryContent 两条
//   板块路径都走它），而这次改的「评级色块 + 色块之后一个空格 + 材质/直径/重量并成一行」
//   是**硬币板块**的版式（用户指定）。纸币那边的色块本来就是数据里现成的 condition
//   （"ACG 66E"，公司名已经在里面了），条目文本一个字都不该变 —— 所以色块与年份之间
//   那个空格要按板块分流（材质/直径/重量三字段纸币数据里根本没有，天然不变）。
//   判据用 currentMode（与 getData() / getModeDef() 同源），不靠猜。
function isCoinBoardLayout() {
    return typeof currentMode !== 'undefined' && typeof MODE !== 'undefined' && currentMode === MODE.COINS;
}

function renderCopiesList(copies, detailFields, displayName, accV) {
    if (!copies || copies.length === 0) {
        // 行内空状态：用 18px 的小图（这块默认只有一行文字，块级大图会把列表撑开）
        return '<div class="copy-list-empty" style="padding:8px;font-size:0.8rem;color:var(--text-secondary);">' +
               emptyArt('collection', true) + '啥都木有</div>';
    }
    // ★ 条目「第三行」（目录编号 / 材质 / 直径 / 重量 合并成的那一行）的两个常量。
    //   SPEC_SEP：字段之间的分隔符 = **全角空格 U+3000**。用户原话「间隔可以宽一点，
    //     例如全角空格」，半角空格太挤。只用 join(SPEC_SEP)，所以它只会出现在字段
    //     **之间** —— 字段缺失时跳过、只剩一个字段时没有分隔符，因此天然不会出现
    //     连续全角空格，也不会留下首尾全角空格。
    //   TRIM_EDGE：去掉值**首尾**的空白（半角与全角都去），值内部一律不动 ——
    //     用户明确「值本身保持原样照抄，不要在值中间做替换」。
    //   ★ 为什么放在函数内部而不是模块级：本仓库的校验脚本会按标记把本文件切成几段再拼成
    //     category-view.modal.js 跑（见 verify-flip-state.mjs 的 getModalSource），模块级常量
    //     有落在切片之外的风险（gridThumbForUrl 里的 URL_CANDIDATE_SELECTORS 踩过同一个坑）。
    //     第二行（色块与年份之间）按用户答复**保持半角一个空格**，这里不涉及。
    const SPEC_SEP = '\u3000';
    const TRIM_EDGE = /^[\s\u3000]+|[\s\u3000]+$/g;
    // ★ accV：本条列表属于哪个品种（无品种层时传 -1）。
    //   data-copy-index 是 **全局** 序号（openCopyDetail 需要它去 copyDetailList 取数据），
    //   data-copy-vindex 才是**品种内**序号 —— 深链接里的 cIdx 指的是后者。
    const vAttr = (accV === undefined || accV === null) ? '' : ` data-acc-v="${accV}"`;
    let html = '';
    let vIndex = 0;
    for (const c of copies) {
        const idx = copyDetailList.length;
        const curVIndex = vIndex++;
        copyDetailList.push({ copy: c, name: displayName || '', detailFields: detailFields || [] });

        const img1 = getImageUrl(c.img1);
        const img2 = getImageUrl(c.img2);
        const g1 = gridImg(c.img1);
        const g2 = gridImg(c.img2);
        const catalogNum = c.catalogNumber || c.krause || '';
        const catalogDisplay = formatCatalogNumber(catalogNum);

        html += `<div class="copy-item" data-copy-vindex="${curVIndex}"${vAttr}>`;
        html += `<div class="dual-thumb">`;
        if (img1) html += `<img class="copy-thumb" src="${escapeAttr(g1.src)}"${thumbFallbackAttr(g1.fallback)} loading="lazy" decoding="async" alt="O_o" onclick="event.stopPropagation(); openModal('${escapeAttr(img1)}', '${escapeAttr(img2 || img1)}')">`;
        if (img2) html += `<img class="copy-thumb" src="${escapeAttr(g2.src)}"${thumbFallbackAttr(g2.fallback)} loading="lazy" decoding="async" alt="o_O" onclick="event.stopPropagation(); openModal('${escapeAttr(img2)}', '${escapeAttr(img1 || img2)}')">`;
        if (!img1 && !img2) html += `<div class="copy-thumb no-img">暂无图片</div>`;
        html += `</div>`;
        html += `<div class="copy-info">`;

        if (c.version) {
            html += `<div class="version"><span class="version-text">${escapeHtml(c.version)}</span><span class="copy-detail-link" onclick="openCopyDetail(${idx})">详细信息</span></div>`;
        } else {
            html += `<div class="version"><span class="copy-detail-link" onclick="openCopyDetail(${idx})">详细信息</span></div>`;
        }

        html += `<div>`;
        // ★ 评级合成**一个**色块：评级公司在前、分数在后，中间恰好一个半角空格
        //   （原来是 <span class="condition">MS67</span><span class="meta">ACG</span>
        //     两个块、顺序还是反的 —— 用户要的是「ACG MS67」一个色块）。
        //   数据里 grade 是分数（硬币 "MS67"）、gradingCompany 是评级公司（硬币 "ACG"）；
        //   纸币那边没有 gradingCompany 字段，公司名本来就写在 condition 里（"ACG 66E"），
        //   所以这段拼接对纸币是**恒等变换**，两个板块不会互相误伤
        //   （verify-copy-detail-text.mjs 对纸币全表逐条按数据现算比对守着这件事；
        //     该用例只钉渲染行为、不钉数据内容，所以正常编辑数据不会假红）。
        const gradeText = c.condition || c.grade || '';
        const companyText = c.gradingCompany || '';
        const chipText = companyText ? (gradeText ? companyText + ' ' + gradeText : companyText) : gradeText;
        const chipHtml = chipText ? `<span class="condition">${escapeHtml(chipText)}</span>` : '';

        // 年份与购藏信息：文字与分隔符与改动前**逐字一致**，只在色块与它之间补一个空格
        const metaParts = [];
        if (c.year) metaParts.push(`<span class="meta">${c.year}年发行</span>`);
        if (c.purchaseDate) metaParts.push(`<span class="meta"> · ${escapeHtml(c.purchaseDate)}</span>`);
        if (c.price) {
            const priceText = String(c.price).includes('元') ? c.price : c.price + '元';
            metaParts.push(`<span class="meta">以${escapeHtml(priceText)}的价格购入</span>`);
        }
        // 色块与非空时，色块与后面那段文字之间恰好一个空格（色块本身没有后续时不留尾随空格）。
        // ★ 这个空格是硬币板块的版式：纸币条目文本必须逐字不变，所以按板块分流。
        html += chipHtml + ((chipHtml && metaParts.length && isCoinBoardLayout()) ? ' ' : '') + metaParts.join('');
        html += `</div>`;

        // ★ 第三行 = 目录编号 + 材质 + 直径（* 厚度）+ 重量 + 造币厂，合并成**一行**。
        //   各字段之间用**全角空格 U+3000**（SPEC_SEP）分隔 —— 见函数开头那两个常量的说明：
        //   分隔符只加在字段**之间**，所以字段缺失时不会留下连续全角空格 / 首尾全角空格
        //   （只有一个字段时压根没有分隔符）。
        //   ★ 直径和厚度之间是**半角空格 + `*` + 半角空格**（用户 2026-12 明确：
        //     "注意空格，* 左右是半角，其他的沿用全角"）。
        //   直径/重量一律**原样照抄数据值**：数据里写 "外接圆直径30mm" 就照写
        //   （不做正则抽数 / 单位补全 / 汉字剥离 —— 用户明确要求"不用过滤"）；
        //   值内部一个字都不动，只用 TRIM_EDGE 去掉首尾空白。
        //   只有字段在数据里不存在（undefined/null/空串/纯空白）时才不渲染它：
        //   绝不填空字符串、undefined、null、0 或"未知"。
        const specParts = [];
        if (catalogDisplay) specParts.push(escapeHtml(catalogDisplay));
        // 纸币：目录编号后面接标准尺寸（全角空格由 specParts.join(SPEC_SEP) 统一加），
        // 没有标准尺寸就跳过；硬币仍走下面的材质/直径/重量那套，不重复显示。
        if (!isCoinBoardLayout()) {
            const stdSize = (c.size === undefined || c.size === null) ? '' : String(c.size).replace(TRIM_EDGE, '');
            if (stdSize) specParts.push(escapeHtml(stdSize));
        }
        const diaText = (c.diameter === undefined || c.diameter === null) ? '' : String(c.diameter).replace(TRIM_EDGE, '');
        const thickText = (c.thickness === undefined || c.thickness === null) ? '' : String(c.thickness).replace(TRIM_EDGE, '');
        let sizeText = diaText;
        if (diaText && thickText) sizeText = diaText + ' * ' + thickText;
        else if (!diaText && thickText) sizeText = thickText;
        for (const v of [c.material, sizeText, c.weight, c.mint]) {
            const s = (v === undefined || v === null) ? '' : String(v).replace(TRIM_EDGE, '');
            if (s) specParts.push(escapeHtml(s));
        }
        if (specParts.length) html += `<div class="meta">${specParts.join(SPEC_SEP)}</div>`;
        if (c.remark) html += `<div class="meta">${escapeHtml(c.remark)}</div>`;
        html += `</div>`;
        html += `</div>`;
    }
    return html;
}

// hintEl：被点击的那个头部元素（onclick 里传 this）。
// ★ 就地解析目标节点（accordionTargetOf），不再按 id 全文档查找 ——
//   理由见 core.js 里 accordionTargetOf 的注释：容器复用时同 id 节点可能不止一个，
//   按 id 查有可能把图标和系列体解析到**不同**的节点上，表现就是"三角形转了但不展开"。
//   now 从被点元素本身出发按 DOM 结构就近取，图标与 body 必然来自同一行、同一批节点。
//
// ★ 末尾的 syncFocusAndRoute()：手风琴的开关也是"位置变化"，要让地址栏跟着走
//   （展开第 2 个系列 → #notes/rmb3/s2）。不这么做的话，地址栏会停留在进入分类时的
//   状态，用户此时复制链接得到的是错的。
function syncFocusAndRoute() {
    // animateAccordion 是同步加/去 open 类的，所以此刻 DOM 已是最终状态。
    if (typeof focusFromDom === 'function') focusFromDom();
    // syncRoute 内部只做 replaceState —— 不会新增历史记录（见 router.js 顶部说明）。
    if (typeof syncRoute === 'function') syncRoute();
}

// ★ 统一的“补开”工具（三档共用）：把指定系列体内的品种体打开，
//   并预热每个品种的**第一张原图**（用户反馈“点开小板块第一张会卡一下”）。

// ★ 展开时把该系列下各品种体打开（与自动全开共用同一套逻辑）：
function openListsIn(root) {
    if (!root) return 0;
    // ★ 模仿人类点击：先点大系列（已开），再一个个点小系列（品种）。
    //   ★ 不能一开始把品种头抓成快照：点击会触发 syncFocusAndRoute()，
    //     中途 DOM 可能被替换，快照里后面的节点就失效了 ⇒ “展开一半就停”
    //     （品种越多越容易撞上，如广东省银行大洋票）。
    //     现在每一步都**重新查**“下一个还没展开的品种头”，并在 root 脱离时回退到按 id 重新取。
    const bodyId = root.id || null;
    const pick = () => {
        const scope = document.contains(root) ? root : (bodyId ? document.getElementById(bodyId) : null) || root;
        if (!scope || !scope.querySelectorAll) return null;
        return Array.prototype.slice.call(scope.querySelectorAll('.variety-header')).find(el => {
            const row = el.closest('.variety-row');
            const list = row ? row.querySelector('.copy-list') : null;
            return !!list && !list.classList.contains('open');
        }) || null;
    };
    let guard = 0;
    const step = () => {
        if (guard++ > 400) return;              // 防止意外死循环
        const h = pick();
        if (!h) return;
        try { h.click(); } catch (e) { }        // 就是人手点一下品种头
        setTimeout(step, 140);                  // 等这一层开完再点下一个
    };
    setTimeout(step, 90);
    return pick() ? 1 : 0;
}
// ★ 预热单张图片：缩略图 eager+decode，原图（点开后看的那张）用 Image 预加载。
function warmImage(im) {
    try {
        im.loading = 'eager';
        if (im.decode) im.decode().catch(() => { });
        if (!im.getAttribute('src') || /^data:/.test(im.getAttribute('src') || '')) {
            const s = im.getAttribute('data-src') || im.getAttribute('data-lazy-src') || null;
            if (s) im.src = s;
        }
        const full = im.getAttribute('data-full') || im.getAttribute('data-original') || null;
        if (full && !im.__warmed) { im.__warmed = 1; const p = new Image(); p.src = full; }
    } catch (e) { }
}
// ★ 悬停预热：指到哪张就把那张的原图拉下来（不预热全部，省流量）。
document.addEventListener('pointerover', function (e) {
    const im = e.target && e.target.closest ? e.target.closest('.copy-list img') : null;
    if (im) warmImage(im);
}, { passive: true });

// ★ 「这个系列本次会话里已经用过一次档位了吗」。
//   用户口径原话：「只有在这个小系列第一次展开的时候才使用这里的展开程度，否则就应该用记忆」。
//   为什么需要它：原来每次点开一个关着的系列，都会按档位把里面的品种重新全开一遍 ——
//   于是你手动收起来的品种，收起系列再点开又冒出来了，设置页那句
//   「手动展开或收起过的系列均将按您的习惯保留」就是这么落空的。
//   ★ 只活在当前页面会话里，和站点自己的展开记忆一样不跨刷新（刷新后第一次展开重新按档位算）。
const __seriesDepthUsed = Object.create(null);
function seriesDepthUsed(scope, id) {
    try { return __seriesDepthUsed[String(scope) + '|' + String(id)] === 1; } catch (e) { return false; }
}
function markSeriesDepthUsed(scope, id) {
    try { __seriesDepthUsed[String(scope) + '|' + String(id)] = 1; } catch (e) { }
}

function toggleSeries(id, hintEl) {
    const depthScope = getCategoryScope();
    // ★ 用户口径（三档）：点开“父亲标题”（系列）后展开到哪一层
    //   —— 'series：只展开系列本身（原行为）；'copies：展开到单张（默认）；
    //   'all：连同类其它系列一起展开到单张。
    //   ★ 三档都只在这个系列**第一次展开**时生效（见上面 seriesDepthUsed）；收起不受影响，
    //     也不会让别人动 —— 收起只关自己，别人开着的照旧开着。
    try {
        const depth = expandDepth();
        const sRowEl = hintEl && hintEl.closest ? hintEl.closest('.series-year-row') : null;
        const sBodyEl = sRowEl ? sRowEl.querySelector('.series-body') : null;
        // ★ 「第一次展开」认的是"这次点击会把它打开"：收起那一下不该把首次机会用掉，
        //   否则收起再点开就轮到记忆了（那样也不是错的，但会少给用户一次档位体验）。
        const willOpen = !!(sBodyEl && !sBodyEl.classList.contains('open'));
        const firstExpand = willOpen && !seriesDepthUsed(depthScope, id);
        if (willOpen) markSeriesDepthUsed(depthScope, id);
        if (depth !== 'series' && firstExpand) {
            const openInside = () => {
                try {
                    const roots = depth === 'all'
                        ? Array.prototype.slice.call(document.querySelectorAll('.series-body'))
                        : [sBodyEl];
                    const n = roots.reduce((acc, r) => acc + openListsIn(r), 0);
                    
                } catch (e) {  }
            };
            // ★ 用户口径：模仿人类点击 —— 先点大系列（走站点自身动画展开），
            //   开完后再一个个点小系列（品种头）；不做图片预热、不改 class、不关动画。
            setTimeout(openInside, 340); setTimeout(openInside, 760);
                    // ★ 档位②的 openInside 是分步展开（每步 140ms，8 个品种约 1.1s），
                    //   所以在它跑完之后再补一次“用户展开态”快照，否则最后一个品种会漏掉。
                    //   只在仍停留在同一分类时才写，避免导航离开时把好快照覆盖成空（实测踩过这个坑）。
                    try {
                        const __memScope = getCategoryScope();
                        setTimeout(function () { try { if (getCategoryScope() === __memScope && typeof snapshotExpandMemory === 'function') snapshotExpandMemory(__memScope); } catch (e) { } }, 1400);
                    } catch (e) { }
        }
    } catch (e) { }
    const body = accordionTargetOf(hintEl, 'body-' + id, '.series-body');
    const icon = accordionTargetOf(hintEl, 'icon-' + id, '.series-expand-icon');
    if (!body) {
        // 真找不到才报错：能帮助定位"渲染用的 id"与"onclick 里的 id"不一致这类问题
        console.warn('[accordion] 找不到系列体:', 'body-' + id);
        return;
    }
    // 用精确高度过渡，避免固定 max-height 造成的"弹开后空跑"
    animateAccordion(body, !body.classList.contains('open'));
    if (icon) icon.classList.toggle('open');
    // ★ 快照必须**在改完 class 之后**拍。原来 markExpandMemory() 写在函数第一行，
    //   拍到的是点击**之前**的状态 ⇒ 你收起一个品种，记忆里记的却是"它还开着"，
    //   下次渲染又替你打开（与上面"档位覆盖记忆"是同一个毛病的两半）。
    //   animateAccordion() 是同步加/去 'open' 类的（只有 max-height 走过渡），所以这里紧接着拍
    //   就是用户看到的最终状态；档位那次异步补开另有一趟 1400ms 的补拍（见上）。
    markExpandMemory(depthScope);
    syncFocusAndRoute();
}

function toggleVariety(id, hintEl) {
    const list = accordionTargetOf(hintEl, 'list-' + id, '.copy-list');
    const icon = accordionTargetOf(hintEl, 'icon-' + id, '.variety-expand-icon');
    if (!list) {
        console.warn('[accordion] 找不到品种列表:', 'list-' + id);
        return;
    }
    animateAccordion(list, !list.classList.contains('open'));
    if (icon) icon.classList.toggle('open');
    // ★ 同上：快照要在 class 改完之后拍，否则记忆里存的是点击前的状态（正好是反的）。
    markExpandMemory(getCategoryScope());
    syncFocusAndRoute();
}

// ========== 图片弹窗 ==========
// ★ 秒开策略：先用缩略图占位 —— 它通常已经在缓存里（网格刚显示过），可以瞬间出图；
//   原图在后台静默加载，到货后再无缝替换。避免点开后对着黑屏等 1MB 下载。
// ★ 共享元素过渡：从被点击的缩略图位置"生长"到全屏，关闭时缩回。
//   缩略图是原图的等比缩放，所以「缩略图矩形」与「全屏 contain 矩形」宽高比一致，
//   于是可以只用 translate + 均匀 scale 完成 —— 无畸变、全程 GPU 合成、
//   且完全不去碰 Hammer 的捏合缩放（它操作 #imageContainer，这里操作独立的飞行图层）。
let modalLoadToken = 0;
let modalFlightEl = null;
let modalFlightTimer = null;
let modalCloseTimer = null;
let modalFlipBusy = false;     // 翻面动画进行中（防止连点叠加成闪烁）
let modalFlipTimer = null;
let currentModalSide = 1;      // 当前看的是哪一面：1 = 正面(img1)，2 = 反面(img2)
let modalFullReady = false;    // 原图是否已解码完成 —— 完成前禁止缩放/拖动
let modalLoadSrc = '';         // 本次加载要显示的**原始**地址（用来判断"到货的是不是当前这一面"）

const MODAL_FLIGHT_MS = 320;
const MODAL_FLIGHT_EASE = 'cubic-bezier(.22,.61,.36,1)';
const MODAL_HIDE_MS = 300;   // 与 CSS 的 --dur-3 保持一致（蒙版淡出时长）
// 最大放大倍率：触摸双指与桌面滚轮共用同一个上限，保证两端手感一致
const MODAL_MAX_SCALE = 8;

// ★ 取「图片真实内容」在视口中的矩形，而不是元素框。
//   网格里的缩略图元素框是固定尺寸（.mini-thumb 36×26、.copy-thumb 56×40、
//   .timeline-img 80×60），图片靠 object-fit 内接，所以元素框的比例（约 4:3）
//   ≠ 图片本身的比例（纸币普遍约 1.7:1）。直接拿元素框当飞行起点，图片会带着
//   错误比例起飞、看起来像被拉伸。这里按真实宽高比算出内接矩形。
function imageContentRect(el) {
    const box = el.getBoundingClientRect();
    const nw = el.naturalWidth || 0, nh = el.naturalHeight || 0;
    if (!nw || !nh || box.width <= 0 || box.height <= 0) return box;
    const ar = nw / nh;
    // contain 内接（over：铺满并溢出，可见部分被框裁掉；这里统一取不溢出的内接矩形）
    let w = box.width, h = w / ar;
    if (h > box.height) { h = box.height; w = h * ar; }
    const left = box.left + (box.width - w) / 2;
    const top = box.top + (box.height - h) / 2;
    // 注意：必须带上 right / bottom —— closeModal 用它们判断缩略图是否还在视口内，
    // 缺了就会导致「关闭时缩回」这一步永远不触发。
    return { left: left, top: top, width: w, height: h, right: left + w, bottom: top + h };
}

// 在网格 / 概览 / 搜索结果里找出「某个原图 URL」对应的缩略图元素。
// 用途：翻到反面后关闭时，要让图缩回**它自己那一面**所在的格子，
//       而不是用户最初点进来的那个格子（否则图上飞的是反面、落点却是正面，
//       错位一个格，动画结束还会从反面硬切到反面）。
//
// 为什么不能直接比对 el.src：网格按设置里的开关可能用缩略图、也可能用原图，
// 所以**两个方向都要比** —— 原图 URL 与"由它推导出的缩略图 URL"，
// 两边的元素 src 也同样两种形态都试一次。
//
// ★ 这里的候选元素是**按类名显式列举**的，必须覆盖 openModal 的每一个入口。
//   漏掉哪一类，那一类的"翻面后退出/详情卡片退出"就会退化成 fallbackSrc
//   （= 最初点进来的那张），落点错位。历史教训：
//     · 只列了 .mini-thumb / .copy-thumb 时，专题时间线的 .timeline-img 漏网
//       → 币海拾年翻面后缩回的是**原来那张**的位置（用户报告的 bug）
//     · 详情卡片里的 .info-lightbox-imgs img 也漏网
//       → 从详情卡片点开大图，退出缩回的是网格里那张的位置而不是卡片里那张
//     · 完整八面图浮层的 .octo-face img 同样漏网（同一个坑踩第三次）
//       → 在八面图里翻面后退出，反面缩回了正面的那个格子
//         （用户报告的"翻面后退出大图，图片会回到错误的框内"）
//   .info-lightbox-imgs img 没有类名，只能靠祖先类名定位。
//   非 <img> 元素（如 .copy-thumb 的占位 <div>）天然没有 src，比对时会被跳过。
//
// ★ 同一个 URL 在页面上常常有**多份**，取哪一份决定动画落点，所以按
//   DOM 序先后就是优先级，列表顺序即优先级顺序，不要随便调换：
//     1. .octo-face img          —— 完整八面图浮层里的六张
//     2. .info-lightbox-imgs img —— 详情卡片里的那两张（"详细信息"弹出后）
//     3. .timeline-img           —— 专题/币海拾年时间线
//     4. img.mini-thumb          —— 网格缩略图
//     5. img.copy-thumb          —— 分类视图明细行的缩略图
//   为什么八面图排第一：它是铺满屏幕的浮层，z-index 高于详情卡片与网格，
//   打开时下面那些全被盖住 —— 此时只有它那六张是"用户看到的那一份"。
//   为什么卡片必须排在网格前面：在分类视图里同一张图会同时出现在
//   「明细行 .copy-thumb」和「详情卡片 .info-lightbox-imgs img」里。用户是从卡片里
//   点开大图的，而卡片浮在明细行之上、面积也大得多；若先命中 .copy-thumb，
//   缩回动画就会飞到下面那张小缩略图 —— 正是用户报告的
//   "退出缩小的位置是原先概览图所在的地方而不是弹窗处"。
//   （详情卡片打开时，网格被浮层盖住，此时它才是"用户看到的那一份"。）
//
// ★ 但"第一个匹配"并不等于"用户看到的那一份"：同一个 URL 的元素可能存在于
//   **已隐藏的视图容器**里。实测（搜索态）：querySelector 命中的第一份
//   .mini-thumb 属于另一个 viewScrollContainers 容器，getBoundingClientRect()
//   是 0×0，于是 closeModal 里 modalShrinkTarget() 判为"不在视口内"，
//   整个缩回飞行被跳过 —— 观感就是用户报告的
//   "搜索结果的图片退出是直接淡化，没有缩回动画"（入场正常，因为入场用的是
//   lastModalSourceImg 直接量到的被点元素）。
//   所以这里按"有没有真实尺寸 / 在不在视口内"挑最优候选，而不是取第一个。
//   注意不能简单地把 0×0 的直接丢掉：网格里被滚出视口的那份仍有尺寸，
//   它正是 closeModal 的 fallback 要用的（"反面格子被滚出视口"仍然缩回原位）。
function gridThumbForUrl(url) {
    if (!url) return null;
    // ★ 选择器表放在函数内部，不用模块级常量。
    //   本仓库的校验脚本会按标记把 category-view.js 切成几段、再拼成
    //   category-view.modal.js 跑（见 verify-flip-state.mjs 的 getModalSource），
    //   模块级的 const 有可能落在切片之外，于是运行时报
    //   "URL_CANDIDATE_SELECTORS is not defined" —— 真实页面不会（整文件加载），
    //   但校验脚本会。放在函数内既避开这个坑，也让这张表跟着函数一起走。
    //   代价是每次调用新建一个 5 元素数组（closeModal / 翻面时才各调一次），
    //   可以忽略。顺序即优先级，理由见上方注释。
    const URL_CANDIDATE_SELECTORS = [
        '.octo-face img',
        '.info-lightbox-imgs img',
        'img.timeline-img',
        'img.mini-thumb',
        'img.copy-thumb'
    ];
    const t = (typeof getThumbUrl === 'function') ? getThumbUrl(url) : '';
    const want = (t && t !== url) ? [url, t] : [url];
    const vw = window.innerWidth, vh = window.innerHeight;
    let fallback = null;   // 有尺寸但不在视口内
    for (let c = 0; c < URL_CANDIDATE_SELECTORS.length; c++) {
        const els = document.querySelectorAll(URL_CANDIDATE_SELECTORS[c]);
        for (let i = 0; i < els.length; i++) {
            const el = els[i];
            if (!el.isConnected) continue;
            const s = el.currentSrc || el.getAttribute('src') || '';
            if (!s) continue;
            // 元素 src 也是原图/缩略图两种形态都可能，所以它自己再推导一次来比
            const st = (typeof getThumbUrl === 'function') ? getThumbUrl(s) : '';
            let hit = false;
            for (let k = 0; k < want.length; k++) {
                if (want[k] === s || (st && want[k] === st)) { hit = true; break; }
            }
            if (!hit) continue;
            const r = (typeof el.getBoundingClientRect === 'function') ? el.getBoundingClientRect() : null;
            // 完全没渲染出来（隐藏容器里的那份）→ 直接跳过，它只会让动画落空
            if (!r || r.width <= 0 || r.height <= 0) continue;
            // 在视口内 → 就是它
            if (r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw) return el;
            // 有尺寸但被滚出去了 → 留作兜底，继续找视口内的
            if (!fallback) fallback = el;
        }
    }
    return fallback;
}

// 关闭：缩回那张图**本来应在**的位置。
// ★ 这里**不要求**落点在视口内（与入场不同）：格子被滚出屏幕时，图片就该朝它
//   真实所在的位置飞出去 —— 飞出屏幕也是对的，而不是被夹回视口内、更不是放弃动画。
//   只挡真正不可用的矩形：没有尺寸（隐藏视图容器里那份 0×0）、或数值不是有限数。
//   （历史上这里要求"必须在视口内"，于是屏幕外那张格子被整段判掉、缩回飞行被跳过，
//     退化成整体淡出 —— 就是用户报告的"图片完全不在屏幕中时点退出没有动画"。）
function modalShrinkTarget(to) {
    if (!to) return null;
    const w = to.width, h = to.height;
    if (!isFinite(to.left) || !isFinite(to.top) || !isFinite(w) || !isFinite(h)) return null;
    if (w < 8 || h < 8) return null;
    return to;
}

// 视口内「按 contain 铺满」的矩形
function modalContainRect(ar) {
    // ★ 之前这里用 window.innerWidth/innerHeight，而 .modal-img 的盒子是 CSS 的 100vw/100dvh
    //   —— 两套坐标系在移动端并不相等（地址栏展开时 innerHeight 明显小于 dvh），
    //   会导致共享元素飞行动画的落点偏移。
    //   现在直接量 .modal-content 的实际盒子，让 JS 与 CSS 共用同一个来源，天然不会漂移。
    const box = document.querySelector('.modal-content')?.getBoundingClientRect();
    const vw = (box && box.width) || window.innerWidth;
    const vh = (box && box.height) || window.innerHeight;
    let w = vw, h = vw / ar;
    if (h > vh) { h = vh; w = vh * ar; }
    const left = (vw - w) / 2, top = (vh - h) / 2;
    return { left: left, top: top, width: w, height: h, right: left + w, bottom: top + h };
}

// ★ 关闭动画的**起飞**矩形：取图片此刻在屏幕上真实占据的那块（含捏合放大 / 滚轮缩放 /
//   拖动位移），而不是"未放大的 contain 矩形"。
//   入场可以用 contain 矩形（刚打开时必然是 1 倍），但关闭不行：用户放大后点关闭，
//   若还从 contain 矩形起飞，第一帧就先跳回原始大小、再缩回缩略图 —— 用户报告的
//   "图片放大后点击关闭，会突变变回正常大小后再出现关闭动画"。
//   这里用 imageContentRect 而不是元素框：.modal-img 靠 object-fit 内接，元素框比例
//   ≠ 图片比例。放大是作用在父级 #imageContainer 上的等比 scale3d，元素框量出来已经是
//   放大后的框，内接换算按比例缩放后依然成立。
//   量不到（元素没了 / 尺寸为 0）时返回 null，调用方回退到原来的 contain 矩形。
function modalShrinkFromRect() {
    const img = document.getElementById('modalImg');
    if (!img) return null;
    const r = imageContentRect(img);
    if (!r || r.width <= 1 || r.height <= 1) return null;
    return r;
}

function cancelModalFlight() {
    if (modalFlightTimer) { clearTimeout(modalFlightTimer); modalFlightTimer = null; }
    if (modalFlightEl) {
        if (modalFlightEl.parentNode) modalFlightEl.remove();
        modalFlightEl = null;
    }
}

// 从 fromRect 飞到 toRect（元素最终落在 toRect，靠 transform 反向偏移回到起点）
function startModalFlight(fromRect, toRect, srcUrl, onDone) {
    cancelModalFlight();
    const el = document.createElement('img');
    el.className = 'modal-flight';
    el.src = srcUrl;
    el.style.left = toRect.left + 'px';
    el.style.top = toRect.top + 'px';
    el.style.width = toRect.width + 'px';
    el.style.height = toRect.height + 'px';
    const s = fromRect.width / toRect.width;
    const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
    const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
    el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')';
    document.body.appendChild(el);
    modalFlightEl = el;

    void el.offsetWidth;   // 先落到起始状态，再启动过渡
    el.style.transition = 'transform ' + MODAL_FLIGHT_MS + 'ms ' + MODAL_FLIGHT_EASE;
    el.style.transform = 'none';

    let done = false;
    const finish = function () {
        if (done) return;
        done = true;
        if (modalFlightTimer) { clearTimeout(modalFlightTimer); modalFlightTimer = null; }
        if (onDone) onDone();
        // ★ 飞行图层的寿命**只由这一次飞行决定**：飞完就必须撤掉，不能只指望调用方
        //   在 onDone 里调 cancelModalFlight() —— openModal 的落地回调第一句就是
        //   "token 变了就直接 return"（翻面会推进 modalLoadToken），于是
        //   「缩略图还在飞向全屏时就翻面」会让那个回调整段跳过，这一层就永远留在
        //   DOM 里：它停在"全屏 contain"那一格、z-index 1002（高于 .modal 的 1000），
        //   扛着一张低清缩略图，把下面**已经加载好的当前面大图**整块盖住 ——
        //   用户报告的「加载中翻面，加载完成后看不到新那一面」就是这么来的。
        //   （放在 onDone() 之后：调用方自己的状态恢复顺序与原来完全一致。）
        if (modalFlightEl === el) {
            if (el.parentNode) el.remove();
            modalFlightEl = null;
        }
    };
    el.addEventListener('transitionend', finish, { once: true });
    // 兜底：过渡未触发（元素被隐藏等）也必须收尾，否则弹窗会卡在半透明状态
    modalFlightTimer = setTimeout(finish, MODAL_FLIGHT_MS + 80);
    return el;
}

// 当前这一面要显示的图（1 = 正面 img1，2 = 反面 img2）
function currentModalSrc() {
    return (currentModalSide === 2 && currentModalImg2) ? currentModalImg2 : currentModalImg1;
}

// 当前这一面的缩略图，用来给「垫底层」#modalImgOverlay 当低清占位。
// skip = true 时返回空：调用方已确认"这张图就是屏幕上那张已加载完的图"，不需要垫底。
function currentModalBackdrop(skip) {
    if (skip) return '';
    const full = currentModalSrc();
    const t = getThumbUrl(full);
    return (t && t !== full) ? t : '';
}

function resetModalZoom() {
    const container = document.getElementById('imageContainer');
    if (container) container.style.transform = 'translate3d(0px, 0px, 0px) scale3d(1, 1, 1)';
    currentScale = 1; currentX = 0; currentY = 0;
    // 翻面浮层可能还残留着"收起"动画的 forwards 终态（压扁 + 半透明），
    // 这里连同动画类一起清掉，避免它挡住图片。
    // ★ 但**不能**把它永久关掉：它接下来还要当"原图解码完成前的垫底缩略图层"。
    //   所以清完之后，垫底身份由 beginModalBackdrop() 恢复（幂等）。
    clearModalFlipLayer();
    beginModalBackdrop();
}

// 让 #modalImgOverlay 进入「垫底缩略图层」状态（幂等）。
// 与主图同框同形，且 DOM 里在主图之后 → 天然盖在主图上层。
// 主图原图就绪后 opacity 0→1 淡入把它盖住，随后由 loadModalImage 撤掉。
function beginModalBackdrop() {
    const overlay = document.getElementById('modalImgOverlay');
    if (!overlay) return;
    overlay.classList.remove('flip-out', 'flip-in');
    overlay.style.animation = 'none';
    overlay.style.display = '';
    overlay.style.transform = '';
    overlay.style.opacity = '';
    overlay.classList.add('backdrop-layer');
}

// 清掉翻面浮层上的动画状态与图片。幂等，可随时调用。
// keepTransform 省略/false：连内联 transform、opacity 一起清（关闭弹窗时用）。
// keepTransform = true：只清"上一半动画"的残留（src / 动画类），
//   但保留当前内联 transform，好让下一半从同一个压扁状态接着展开。
// hide = true：顺手把浮层设为 display:none。翻面动画全程用它 ——
//   浮层此时不承担任何可见职责（主图自己就能完成压扁/展开），
//   而它的 CSS 基态是个极窄（--flip-collapse）且 0.25 不透明的盒子，留着就会在屏幕中间
//   画出一条细竖带（实测残留 526 像素）。
// ★ 例外：浮层带着 .backdrop-layer 时直接返回 —— 那说明它正被当作
//   "原图解码完成前的垫底缩略图"用，是画面本身，不能清。
function clearModalFlipLayer(keepTransform, hide) {
    const overlay = document.getElementById('modalImgOverlay');
    if (!overlay) return;
    // ★ 正在当「垫底缩略图层」用时（.backdrop-layer），这里什么都不能动：
    //   它此刻扛着原图解码完成前要显示的那张缩略图，是画面本身。
    //   调用方要撤掉它，得先自己摘掉那个类（closeModal 就是这么做的）。
    if (overlay.classList.contains('backdrop-layer')) return;
    overlay.classList.remove('flip-out', 'flip-in');
    overlay.style.animation = 'none';
    if (!keepTransform) {
        overlay.style.transform = '';
        overlay.style.opacity = '';
    }
    overlay.style.display = hide ? 'none' : '';
    // ★ 必须清 src：这个 <img> 带着 .modal-img-overlay 的动画类残留时
    //   如果还挂着上一张图，会在下次翻面／关闭时一闪而过。
    overlay.removeAttribute('src');
}

// 把「当前这一面」装进弹窗，返回本次加载的 token。
// ★ 主图直接请求原图；缩略图由**独立的垫底层** #modalImgOverlay 承担
//   （给它挂 .backdrop-layer）。两层同框同形，垫底层在 DOM 里靠后，
//   所以它盖在主图之上 —— 原图解码完成前看到的就是同一张图的低清版，
//   原图就绪后撤掉垫底层即可（见 dropModalBackdrop）。
//   历史：垫底图原本铺在 #modalImg 的 background-image 上，靠"原图不透明直接
//   盖住背景"来工作；那样无法单独控制它的显隐，所以改成了独立图层。
// ★ 原图解码完成前**禁止缩放/拖动**（画面还只是低清垫底图）：用 modalFullReady
//   卡住 Hammer 与滚轮，并给弹窗挂 .modal-loading 把提示语换成"原图加载中…"。
// ★ opts.onReady：原图**解码就绪或彻底失败**时回调一次。翻面动画靠它决定
//   "什么时候展开新面" —— 用固定定时器会在慢网下展开出空白（见 modalFlip）。
// ★ 主图的 opacity 全程由 closeModal（关闭时置 '0'）与 finish()（收尾时清空）
//   管理，本函数不再碰它 —— 否则会出现"某次关闭留下的 opacity:'0' 被下一次
//   打开继承"的状态泄漏，主图永远不显形。
function loadModalImage(opts) {
    const modal = document.getElementById('imageModal');
    const modalImg = document.getElementById('modalImg');
    if (!modal || !modalImg) return 0;

    const full = currentModalSrc();
    if (!full) return 0;
    const token = ++modalLoadToken;
    // 这一轮"该显示哪一面"的原始地址：onload 里用它确认到货的图属于当前面（见下）
    modalLoadSrc = full;
    const backdropUrl = currentModalBackdrop(!!(opts && opts.skipBackdrop));
    const backdrop = document.getElementById('modalImgOverlay');
    const backdropSrc = backdropUrl || '';
    const onReady = (opts && typeof opts.onReady === 'function') ? opts.onReady : null;
    let readyFired = false;
    const fireReady = function () {
        if (readyFired) return;
        readyFired = true;
        if (onReady) onReady(token);
    };
    // 兜底：图加载不出来（数据里确实有"引用了但没上传"的图）也必须让翻面收尾，
    // 否则第二次点击永远不会到来，"正反切换"会卡死在压扁状态。
    let readyTimer = null;
    if (onReady) readyTimer = setTimeout(fireReady, 1200);

    modalFullReady = false;
    modal.classList.add('modal-loading');

    modalFullReady = false;
    modal.classList.add('modal-loading');

    // 原图缺失时退到缩略图（数据里确实存在"引用了但图没上传"的图）
    modalImg.onerror = function () {
        modalImg.onerror = null;
        if (backdropUrl && modalImg.src !== backdropUrl) {
            modalImg.src = backdropUrl;
            // 退成缩略图后主图自己就是"画面本身"，垫底层不必再留一份
            if (backdrop) {
                backdrop.classList.remove('backdrop-layer');
                backdrop.style.display = 'none';
                backdrop.removeAttribute('src');
            }
        } else if (typeof imgFallback === 'function') {
            // ★ 连缩略图都没有、或缩略图也挂了：落到占位图（自绘古钱币）。
            //   大图弹窗里也得给个交代 —— 否则用户看到的就是浏览器碎图标。
            //   imgFallback 会把真实地址记进 data-retry-src 并留在重试队列，
            //   顶部「重新加载」仍然能把它换回真图。
            imgFallback(modalImg, '');
        }
        fireReady();   // 失败也要放行，让翻面动画能收尾
    };
    // 主图就绪 → 撤掉垫底层。
    // ★ 这里**不**去动 modalImg 的 opacity：主图全程保持可见。
    //   曾经的做法是"把主图藏起来、只显示垫底层，等原图就绪再把主图淡入"，
    //   那个模型很脆：opacity 是跨次打开继承的内联状态，一旦某次关闭留下
    //   opacity:'0'，下一次打开主图就再也不显形（垫底缩略图会一直停在屏幕上，
    //   看起来就像"新图加载不出来"）。
    //   现在改成：垫底层只是主图**下面**的一张低清图，主图就绪后把它撤掉即可，
    //   不涉及任何 opacity 状态机。
    modalImg.onload = function () {
        if (token !== modalLoadToken) return;   // 已经翻到另一面了，丢弃这次结果
        // ★ 第二道闸：到货的这张必须就是"当前这一面"的地址。
        //   token 挡的是"又新发起了一次加载"；这里挡的是"同一个 token 下当前面被换掉"
        //   —— 翻面是先改 currentModalSide、再走 loadModalImage 换 src 的，这段窗口里
        //   迟到的 load 事件只可能属于上一面。把它当成"当前面就绪"，用户就会觉得
        //   "翻过去的那一面不显形、得再翻一次才看得到"。
        //   真撞上就给当前面重新挂一次加载，而不是把这份迟到的结果算数。
        if (modalLoadSrc !== currentModalSrc()) { loadModalImage({}); return; }
        modalFullReady = true;
        modal.classList.remove('modal-loading');
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        dropModalBackdrop(token);
        fireReady();
    };
    // ★ 垫底缩略图由独立的「垫底层」承担（#modalImgOverlay + .backdrop-layer），
    //   而不是给 #modalImg 铺 background-image。原因：background-image 与 src
    //   抢同一个盒子、且无法单独控制显隐；独立图层能清晰地"在原图就绪时撤掉"。
    //   垫底层的身份由 beginModalBackdrop() 建立，这里只负责给它换 src。
    //   注意：**不要**先 removeAttribute('src') 再赋值 —— 那会让垫底层先空一帧，
    //   而它此刻可能正是画面上唯一可见的东西（"上一个缩略图闪一下"就是这么来的）。
    //
    // ★ opts.flyFromThumb：本次打开正在跑「缩略图飞向全屏」的生长动画。
    //   那种情况下**先不要显示垫底层** —— 飞行图层已经扛着同一张缩略图从格子
    //   起飞，垫底层从同一位置显示同一张图等于画了两遍，观感是"立刻出现一张
    //   放大的缩略图当背景，同时又在播放大动画"。
    //   落地时若原图仍未就绪，再由 openModal 的落地回调把垫底层补上
    //   （见 restoreModalBackdrop），这样"飞行中"和"飞行后"两段都不缺画面。
    if (backdrop) {
        if (backdropSrc) {
            if (!backdrop.classList.contains('backdrop-layer')) beginModalBackdrop();
            if (backdrop.getAttribute('src') !== backdropSrc) backdrop.src = backdropSrc;
            if (opts && opts.flyFromThumb) backdrop.style.display = 'none';
        } else {
            // 来源本身就是已加载好的原图（文章配图）：连垫底图都不用，
            // 顺带省掉一次注定 404 的缩略图请求
            dropModalBackdrop();
        }
    }
    modalImg.src = full;
    // 命中缓存时 load 事件可能已经错过（complete 同步就是 true）
    if (modalImg.complete) {
        modalFullReady = true;
        modal.classList.remove('modal-loading');
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        dropModalBackdrop(token);
        fireReady();
    }
    resetModalZoom();
    // ★ 抑制垫底层必须放在 resetModalZoom() **之后**：那个函数会调
    //   beginModalBackdrop()，把 display 复位成 ''（垫底身份要求它可见）。
    //   放在前面会被它覆盖掉 —— 实测过，顺序反了这条就失效。
    if (opts && opts.flyFromThumb && backdrop && backdropSrc) {
        backdrop.style.display = 'none';
    }
    return token;
}

// 撤掉垫底缩略图层。token 用来作废"已经翻到另一面/已关闭"的迟到调用。
function dropModalBackdrop(token) {
    if (token !== undefined && token !== modalLoadToken) return;
    const overlay = document.getElementById('modalImgOverlay');
    if (!overlay) return;
    overlay.classList.remove('backdrop-layer');
    overlay.style.display = 'none';
    overlay.removeAttribute('src');
}

// 生长动画落地时调用：如果原图**还没**就绪，就把垫底缩略图补上。
// 生长动画期间垫底层是被刻意藏起来的（见 loadModalImage 的 flyFromThumb），
// 因为飞行图层已经扛着同一张缩略图在飞。落地之后画面得有人接：
//   · 原图已就绪 → 主图直接显形（loadModalImage 的 onload 已经处理）
//   · 原图未就绪 → 主图还是 opacity:0（openModal 为了不重影而设的），
//                  这里把垫底层补上，否则会空一段
// 已经是垫底身份（或已就绪）时不重复动作。
function restoreModalBackdrop() {
    if (modalFullReady) return;
    const overlay = document.getElementById('modalImgOverlay');
    if (!overlay || !overlay.getAttribute('src')) return;
    if (overlay.classList.contains('backdrop-layer')) {
        overlay.style.display = '';
        return;
    }
    beginModalBackdrop();
}

// 「此刻真的画在屏幕上」的那张图是谁 —— 关闭时交给飞行图层扛的就是它。
//   返回 { src, from }：
//     from='img'      主图自己：原图已解码，或者已经退成缩略图/占位图
//     from='backdrop' 垫底层 #modalImgOverlay 里的低清缩略图 ——
//                     原图**还在下载**，主图此刻一点像素都没有（naturalWidth=0）。
//                     旧写法把这种"还在下载的原图"当飞行源，整段缩回动画
//                     naturalWidth 恒为 0：飞的是空的，而真正可见的那张低清图
//                     留在弹窗里跟着蒙版一起淡出（用户报的"淡出和飞回叠加"）。
//     from='none'     谁都画不出来（图挂了 / 元素丢了）→ src 退回主图地址，
//                     宁可飞一张暂时空白的，也别打断关闭流程。
function modalPainted() {
    const img = document.getElementById('modalImg');
    const overlay = document.getElementById('modalImgOverlay');
    const imgSrc = img ? (img.currentSrc || img.getAttribute('src') || '') : '';
    if (img && imgSrc && img.complete && img.naturalWidth > 0) return { src: imgSrc, from: 'img' };
    if (overlay && overlay.classList.contains('backdrop-layer')) {
        const ovSrc = overlay.currentSrc || overlay.getAttribute('src') || '';
        if (ovSrc && overlay.complete && overlay.naturalWidth > 0) return { src: ovSrc, from: 'backdrop' };
    }
    return { src: imgSrc, from: 'none' };
}

// 正反面切换（圆形 ‹ › 按钮 / 左右方向键）
//
// ★ 这是"把卡片翻过来"，所以做两半的压缩/展开动画（详见 layout.css 里
//   .modal-img-overlay 上方那段注释，说明了为什么用 scaleX 而不是 rotateY）。
// ★ 时序必须由图片**解码就绪**驱动，不能用固定定时器：新面没解码完就展开，
//   用户会看到半张空白，反而比不做动画更糟。
//
// ★ 这里**不动 lastModalSourceImg**（原来会置空，那正是"翻面后退出没有动画"
//   的根因：置空之后 closeModal 里"缩回缩略图"那条路径整段被跳过，只剩整体淡出）。
//   它记的是**用户点进来时的那张缩略图**，作为缩回时的**兜底**端点。
// ★ 缩回的**首选**端点不是它，而是"当前这一面"所在的格子 —— 见 closeModal 里的
//   gridThumbForUrl()。停在反面关闭时会缩回反面自己的格子，飞行终点与落点格子里
//   的缩略图是同一张图，能无缝接上；只有当那个格子找不到/被滚出视口时，才回退到这里。
const MODAL_FLIP_HALF_MS = 90;

// 左右滑动翻面的判据（只在"触摸 + 未放大 + 双面图"时才用得上，见 handleSwipeFlip）
const SWIPE_MIN_DIST = 60;          // 最小横向位移（px）—— 低于这个算手抖
const SWIPE_MIN_VELOCITY = 0.25;    // 最小横向速度（px/ms）—— 慢慢拖是"拖动查看"
const SWIPE_HORIZONTAL_BIAS = 1.5;  // |dx| 至少是 |dy| 的多少倍，才算"横向滑动"

function modalFlip(dir) {
    if (!currentModalImg2) return false;
    const modal = document.getElementById('imageModal');
    const modalImg = document.getElementById('modalImg');
    if (!modal || !modalImg) return false;
    // 动画进行中不再受理：连点会把两半动画叠加成闪烁（键盘长按很容易触发）
    if (modalFlipBusy) return false;

    // 换到另一面。src 要等第一半动画结束时才真正替换（见下），
    // 所以这里只动"当前是哪一面"这个状态，让 currentModalSrc() 先指向新面。
    currentModalSide = (currentModalSide === 1) ? 2 : 1;

    if (prefersReducedMotion()) {
        loadModalImage({});
        return true;
    }

    const finishHalf = function () {
        // ★ 用"翻面动画还在不在进行"兜底，挡住重复调用；真正的归属判断在
        //   下面 onReady 里用 token 做（翻面自己会推进 token，不能拿旧值比）。
        if (!modalFlipBusy) return;
        modal.classList.remove('modal-flipping');
        clearModalFlipLayer(true);
        modalImg.classList.remove('flip-out', 'flip-in');
        // 保留"压扁"终态，好让下一半从同一个形状接着展开
        // ★ 值必须和 CSS 里 modalFlipOut 的 to / modalFlipIn 的 from 完全一致，
        //   否则"收起来的位置"和"展开的起点"对不上，中间会闪一下。
        //   所以直接引用 CSS 变量 --flip-collapse，不在 JS 里写死数字。
        modalImg.style.animation = 'none';
        modalImg.style.transform = 'scale3d(var(--flip-collapse), 1, 1)';
        modalImg.style.opacity = '0.25';
        // ★ modalFlipBusy 必须一直保持到"第二半的画面就位"为止，不能在这里先清掉。
        //   loadModalImage 末尾有一条"命中缓存 ⇒ complete 同步为真 ⇒ 立刻
        //   fireReady()"的分支，它会在本函数还没返回时就把 onReady 叫起来；
        //   要是这里先清了 busy，onReady 里的兜底判断就会误判成"已经又翻了一次"
        //   而直接退出，flip-in 永远挂不上 —— 命中缓存的翻面会卡死在压扁态。
        // ★ token 必须在**调用之前**就占好并闭包捕获：onReady 有可能在
        //   loadModalImage 返回之前就被同步叫起来（就是上面那条分支），
        //   那时才去接返回值只会拿到 undefined / 抛 TDZ。
        //   loadModalImage 内部是 `++modalLoadToken`，所以预占的值就是它将要用的值。
        const flipToken = modalLoadToken + 1;
        loadModalImage({
            onReady: function (token) {
                // 弹窗已关 / 这已经是另一次加载了：作废，交给后来者
                if (!modalFlipBusy || token !== modalLoadToken) return;
                modalFlipBusy = false;
                modal.classList.remove('modal-flipping');
                modalImg.style.animation = '';
                modalImg.style.transform = '';
                modalImg.style.opacity = '';
                modalImg.classList.remove('flip-out', 'flip-in');
                void modalImg.offsetWidth;   // 让展开动画从"压扁"这一帧重新起算
                modalImg.classList.add('flip-in');
            }
        });
        if (flipToken !== modalLoadToken) {
            // loadModalImage 没能开始（缺图/元素丢失），别把"翻面中"永远留着
            modalFlipBusy = false;
            modal.classList.remove('modal-flipping');
            modalImg.style.animation = '';
            modalImg.style.transform = '';
            modalImg.style.opacity = '';
        }
    };

    modalFlipBusy = true;
    modal.classList.add('modal-flipping');
    // ★ 浮层（#modalImgOverlay）**不参与翻面动画**。
    //   它当初的用途是"前半段显示旧图、主图在底下换源"，但现在主图自己是
    //   100vw/100dvh + object-fit:contain 的整屏盒子，JS 又直接换它的 src，
    //   所以主图**独自**就能完成"压扁旧图 → 换源 → 从压扁展开新图"。
    //   让浮层也一起压扁的后果（实测逐像素对比，浮层开/关两版截图）：
    //     · t=0 差异 73.6% 的像素 —— 浮层满幅不透明，把主图整个盖住，
    //       两张同尺寸的图叠在一起；
    //     · 之后 0.25%~0.5% —— 半透明浮层给正在变淡的主图叠了一层亮度。
    //   观感就是"动画中间会多出一张横向压扁的图"。
    //   另外它自己那条 flip-out 曾经还被内联 animation:none 压掉（见下），
    //   于是干脆静止糊一张压扁旧图 —— 现已一并去掉。
    //   保留浮层元素本身：关闭/生长动画的收尾仍会调用 clearModalFlipLayer()，
    //   那个函数会清掉它的 src 与内联样式。
    //   还必须在翻面期间让它**彻底不渲染**：它的 CSS 基态是
    //   transform: scale3d(var(--flip-collapse),1,1) + opacity: .25 —— 即使没有 src，
    //   一个极窄的半透明盒子仍会在屏幕中间画出一条细竖带
    //   （实测残留 526 像素、最大色差 101）。display:none 才是真正的"不画"。
    clearModalFlipLayer(true, true);
    modalImg.classList.remove('flip-in');
    modalImg.classList.add('flip-out');

    modalFlipTimer = setTimeout(finishHalf, MODAL_FLIP_HALF_MS + 40);
    return true;
}

function openModal(imgSrc1, imgSrc2) {
    const modal = document.getElementById('imageModal');
    const modalImg = document.getElementById('modalImg');
    if (!modal || !modalImg || !imgSrc1) return;

    // ★ 打开前补量一次底部 Tab 栏高度：--tabbar-h 决定 .modal-content /
    //   .modal-img 的高度，也就是图片盒子的下边界。用户改了浏览器默认字号
    //   之后 Chrome 不一定派发 resize，只靠初始化那一次会用到过期的值，
    //   图片盒子就会越过 Tab 栏顶。这里再量一次，成本只是一次几何读取。
    if (typeof measureTabbarHeight === 'function') measureTabbarHeight();

    currentModalImg1 = imgSrc1;
    // 正反面是同一张时（文章配图、专题灯箱就是这么调用的）不显示翻面按钮
    currentModalImg2 = (imgSrc2 && imgSrc2 !== imgSrc1) ? imgSrc2 : '';
    currentModalSide = 1;
    imageModalOpen = true;
    modal.classList.toggle('multi-img', !!currentModalImg2);

    // 来源图必须就是这一张，否则不做生长动画（例如从别处调用 openModal）
    const sourceEl = lastModalSourceImg;
    const sourceSrc = (sourceEl && typeof sourceEl.getAttribute === 'function')
        ? sourceEl.getAttribute('src') : '';
    // ★ 比较一律走 sameImageUrl()（忽略查询串），不能再用 `===`：
    //   右下角刷新按钮刷回来的图，元素 src 带着 `?retry=…` 重试尾巴，而 imgSrc1 是
    //   数据里的裸地址 —— 直接比字符串会把这张图判成"不是同一个来源"，于是
    //   sourceIsFull / canFly 双双落空，生长动画整段被跳过（退化成淡入）。
    //   判据与 user 报的那个 bug 一一对应，见 core.js 里 sameImageUrl() 的注释。
    const sourceIsFull = !!sourceEl && sourceEl.tagName === 'IMG' && sourceEl.complete === true &&
        sameImageUrl(sourceEl.currentSrc || sourceSrc, imgSrc1);
    const backdrop = currentModalBackdrop(sourceIsFull);
    const canFly = !prefersReducedMotion() && !!sourceEl && sourceEl.isConnected &&
        typeof sourceEl.getBoundingClientRect === 'function' &&
        // 来源可能挂在缩略图上，也可能直接是原图（刷回来的那张就是原图），两种都认
        (sameImageUrl(sourceSrc, imgSrc1) || (!!backdrop && sameImageUrl(sourceSrc, backdrop)));

    cancelModalFlight();
    // 关键：关闭时给蒙版挂的 .modal-hide 若残留，蒙版会一直停在对它生效的
    // opacity:0 终态（forwards），弹窗看着就是全黑的空壳 —— 必须摘掉。
    if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
    modal.classList.remove('modal-hide');

    const token = loadModalImage({ skipBackdrop: sourceIsFull, flyFromThumb: canFly });
    // 生长动画期间先把主图藏起来，只留飞行图层在飞，避免两者重影；
    // 飞行落地（见下面的 startModalFlight 回调）后立即恢复。
    // ★ 注意：主图的 opacity 是一个"进进出出"的状态，必须成对设置。
    //   曾经把这里改成"索性不清零"，结果飞行落地时没人恢复它 —— 主图永久停在
    //   上次关闭留下的 opacity:'0' 上，画面上只剩垫底缩略图，看起来像新图加载不出来。
    modalImg.style.opacity = canFly ? '0' : '';
    modal.style.display = 'flex';
    modal.classList.add('modal-show');

    const scrollY = window.scrollY;
    document.body.classList.add('modal-open');
    document.body.style.top = `-${scrollY}px`;

    // Hammer / 滚轮只绑一次即可，具体是否响应由 modalFullReady 把关
    initPinchZoom();

    // ★ 预热「另一面」的原图。
    //   翻面的第二半要等新面**解码就绪**才展开（见 modalFlip）。不预热的话，
    //   用户第一次点翻面时那张原图才刚开始下载——这里的原图动辄 3700×2100，
    //   实测冷缓存下光下载就要 800ms 上下，再叠加解码就可能压过 1200ms 兜底，
    //   于是纸币会长时间卡在"压扁"状态，看着像卡死。
    //   打开时顺手取一次，等用户真去翻的时候就在 HTTP 缓存里了。
    //   放在弹窗显示之后：不跟正面那张抢首屏，也不影响生长动画。
    //   失败无所谓（数据里确实有"引用了但没上传"的图），忽略即可。
    if (currentModalImg2) {
        const pre = new Image();
        pre.decoding = 'async';
        pre.onerror = function () { this.onerror = null; };
        pre.src = currentModalImg2;
    }

    if (canFly) {
        const from = imageContentRect(sourceEl);
        if (from.width >= 8 && from.height >= 8) {
            // 缩略图与原图等比，直接用缩略图的宽高比即可
            // ★ 落地后必须把主图的 opacity 恢复（上面刚设成 '0'）。
            //   与 closeModal 里那次 '0' 成对：谁设谁负责恢复。
            //   同时补上垫底层 —— 生长动画期间它是被藏起来的（见下面 restoreModalBackdrop）。
            startModalFlight(from, modalContainRect(from.width / from.height),
                sourceEl.currentSrc || sourceEl.src,
                function () {
                    if (token !== modalLoadToken) return;
                    cancelModalFlight();
                    modalImg.style.opacity = '';
                    restoreModalBackdrop();
                });
        } else {
            // 来源格子太小，不做生长动画 —— 那也就没有飞行图层承担画面，
            // 必须立刻把垫底层放出来，否则主图 opacity:'0' + 无垫底 = 全空。
            modalImg.style.opacity = '';
            restoreModalBackdrop();
        }
    }
}

function closeModal() {
    const modal = document.getElementById('imageModal');
    if (!modal) return;

    // ★ 翻面动画可能正跑到一半就点了关闭。先把"进行中"标记与定时器收掉，
    //   否则那个 90ms 的收尾回调会在弹窗关掉之后触发，
    //   把 modalFlipBusy 卡在 true —— 下次打开图片就再也翻不了面。
    //   （transform / 浮层的实际清理统一放在 finish() 里，避免两处各清一半。）
    //   同时推进 modalLoadToken：让在途的 loadModalImage 回调（含翻面第二半的
    //   收尾）整体作废，不会再往已经关掉的弹窗上写 transform。
    if (modalFlipTimer) { clearTimeout(modalFlipTimer); modalFlipTimer = null; }
    modalFlipBusy = false;
    modalLoadToken++;
    modal.classList.remove('modal-flipping');
    // ★ 必须在这里就把主图上的翻面动画摘干净。
    //   .modal-img.flip-in { animation: modalFlipIn 90ms … forwards } —— forwards 让
    //   动画结束后**永久保持终态**，而终态里含 opacity:1。
    //   CSS 动画的优先级**高于内联样式**，所以下面那行 modalImg.style.opacity = '0'
    //   会被 flip-in 的 opacity:1 完全压掉：缩回动画照常播，但一张**全尺寸的反面大图
    //   会原地静止不动**，直到 finish() 里 remove('flip-in') 才消失 —— 这就是
    //   "翻面后退出，缩回动画上多一张静止大图，动画结束才消失"的根因。
    //   摘掉动画的同时连内联 animation/transform 一起复位，避免下次打开第一眼是压扁的。
    const closingImg = document.getElementById('modalImg');
    if (closingImg) {
        closingImg.classList.remove('flip-out', 'flip-in');
        closingImg.style.animation = '';
        closingImg.style.transform = '';
    }

    // ★ 蒙版淡出（原来是 finish() 里直接 display:none，所以"啪"地一下就没了）。
    //   淡的是**蒙版层**（#modalBackdrop），不是 .modal 自己 —— 图片不在那一层里，
    //   所以：走回缩动画时，飞行图层在 modal 之外（z-index 更高）扛着图片飞回原格子，
    //   蒙版同时独立渐隐；不走回缩时，图片也确实跟着查看器一起被 finish() 收掉。
    modal.classList.remove('modal-show');

    let done = false;
    const finish = function () {
        if (done) return;
        done = true;
        if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
        cancelModalFlight();
        modal.style.display = 'none';
        modal.classList.remove('modal-show', 'modal-hide', 'modal-loading', 'multi-img', 'modal-flipping');
        imageModalOpen = false;
        modalFullReady = false;
        modalFlipBusy = false;
        if (modalFlipTimer) { clearTimeout(modalFlipTimer); modalFlipTimer = null; }
        // ★ 先摘掉垫底层的身份，再交给 clearModalFlipLayer 去清。
        //   带着 .backdrop-layer 时那个函数会直接返回（它在保护"正在当垫底图的浮层"）。
        const bd = document.getElementById('modalImgOverlay');
        if (bd) {
            bd.classList.remove('backdrop-layer');
            bd.style.display = 'none';
        }
        clearModalFlipLayer();
        const img = document.getElementById('modalImg');
        if (img) {
            // 用 removeAttribute 而不是 src='' —— 后者在某些浏览器里会被解析成
            // "当前页面地址"，白白发起一次指向文档本身的请求。
            img.removeAttribute('src');
            img.style.opacity = '';
            img.style.backgroundImage = '';
            // ★ 必须连翻面动画的残留一起清干净：内联 animation / transform
            //   会盖住 .modal-show 的进入动画、也会让下次打开第一眼是压扁的。
            img.style.animation = '';
            img.style.transform = '';
            img.classList.remove('flip-out', 'flip-in');
        }
        const scrollY = parseInt(document.body.style.top || '0') * -1;
        document.body.classList.remove('modal-open');
        document.body.style.top = '';
        if (scrollY) window.scrollTo(0, scrollY);
        if (hammerManager) { hammerManager.destroy(); hammerManager = null; }
    };

    // 关闭：缩回缩略图位置（前提是那张缩略图还在、且仍在视口内且没被滚走）
    //
    // ★ 落点优先取「当前正在显示的这一面」所在的格子，而不是用户最初点进来的那个。
    //   翻过面之后两者不是同一个格子（同一张图的正反面在网格里是两个格子），
    //   而缩回图层里飞的是 currentModalSrc()（= 当前面）。若仍落在点进来的那个格子：
    //     · 图上飞的是反面、落点却是正面的格子 → 错位一个格
    //     · 落点格子里显示的其实是反面的缩略图 → 动画结束那一刻从反面硬切到反面，
    //       观感就是"图层突然消失、恢复正常"
    //   改成落在自己那一面之后，飞行终点与落点格子里的缩略图是同一张图，能无缝接上。
    //   找不到 / 不在视口内 / 尺寸过小时，回退到最初点进来的格子 ——
    //   于是"反面格子被滚出视口"这类情况仍然保有原来的稳健行为（而不是退化成整体淡出）。
    const fallbackSrc = lastModalSourceImg;
    const faceUrl = currentModalSrc();
    const preferredSrc = gridThumbForUrl(faceUrl);
    const modalImg = document.getElementById('modalImg');
    // ★ 关闭这一刻"画面上那张图"是谁（决定飞行图层扛什么、以及要不要淡出）。
    //   from='backdrop' = 原图还在下载、真正可见的是垫底低清图 —— 这是唯一一种
    //   "淡出会淡到图片本身"的情形。注意**不能**只看 modalFullReady：原图 404 时
    //   它也一直是 false，但那时画面上要么是退成缩略图的主图（from='img'）、
    //   要么什么都没有（from='none'），都该照旧走"蒙版淡出 + 图片飞回"
    //   （verify-flip.mjs 的"蒙版同时在淡出"就钉着这条，rmb3 那组图本地就是全缺的）。
    const painted = modalPainted();
    const stillLoading = painted.from === 'backdrop';
    let flown = false;
    // ★ 落点依次试：「当前这一面」的格子 → 用户最初点进来的那张。
    //   为什么不能写成 gridThumbForUrl(faceUrl) || fallbackSrc（旧写法）：
    //   gridThumbForUrl 在格子被滚出视口时**故意**把那个"有尺寸但不在视口内"的
    //   元素返回出来当兜底（见它的注释），于是 `||` 永远轮不到 fallbackSrc；
    //   紧接着 modalShrinkTarget() 又会因为"不在视口内"把它判掉 —— 整个缩回飞行
    //   被跳过，只剩整体淡出。这正是用户报告的极端情况：
    //   「图片完全不在屏幕中、但可以靠翻面看到，这时点退出没有动画，直接淡出」。
    //   现在 modalShrinkTarget 只挡"没尺寸 / 数值非法"的矩形，屏幕外的格子照样算数，
    //   于是这一面会朝它**本来应在**的位置飞出去（用户要的正是这个）；
    //   只有首选那个格子根本不存在或没有尺寸时，才退到用户点进来的那张，
    //   两个都不行才退化成整体淡出。
    if (!prefersReducedMotion() && modalImg) {
        const candidates = [];
        if (preferredSrc) candidates.push(preferredSrc);
        if (fallbackSrc && fallbackSrc !== preferredSrc) candidates.push(fallbackSrc);
        for (let i = 0; i < candidates.length; i++) {
            const src = candidates[i];
            if (!src || !src.isConnected || typeof src.getBoundingClientRect !== 'function') continue;
            const to = modalShrinkTarget(imageContentRect(src));
            if (!to) continue;
            // ★ 飞行图层扛"此刻真的画在屏幕上"的那张图，而不是 modalImg.src：
            //   · 原图已就绪 → 主图
            //   · 原图还在下载 → 垫底层里那张低清缩略图。旧写法把 modalImg.src
            //     （= 还在下载的原图）交给飞行图层，它整段动画 naturalWidth 恒为 0、
            //     什么像素都画不出来，而真正可见的那张低清图留在弹窗里跟着淡出 ——
            //     用户看到的就是"淡出"与"飞回"叠加，而且飞的是空的。
            modalImg.style.opacity = '0';
            const flightEl = startModalFlight(modalShrinkFromRect() || modalContainRect(to.width / to.height), to,
                painted.src, finish);
            flown = true;
            // ★ 加载中：弹窗里那份低清图要撤掉（否则同一张图"原地留一张 + 再飞一张"），
            //   但**等飞行图层真把这张图画出来之后再撤** —— 撤早了会空一帧
            //   （飞行图层是一次新请求，命中缓存时才是同步就绪）。
            if (stillLoading) {
                const dropBackdrop = function () { dropModalBackdrop(); };
                if (flightEl && !flightEl.complete) flightEl.addEventListener('load', dropBackdrop, { once: true });
                else dropBackdrop();
            }
            break;
        }
    }

    // ★ 蒙版渐隐 —— **任何关闭路径都走这里**，包括"原图还没加载完就关闭"。
    //   用户原话（本轮）：「当原图未加载好的时候就点击关闭大图，那个黑色的蒙版
    //   不是像原图那样渐变消失，而是直接消失。」以前正是下面那一支特例造成的：
    //   那时蒙版和图片同在一个 .modal 上（rgba 背景画在 .modal 自己身上），
    //   淡 .modal 就等于淡图片本身，与用户更早的那条要求（「原图还没有加载出来的时候
    //   就点击关闭图片……我不希望淡出动画」，指**图片本身**不要在飞回时叠加淡出）
    //   直接冲突 —— 当时选了"索性不淡"，于是蒙版硬切消失。
    //   现在蒙版独立成层（#modalBackdrop，见 index.html 与 layout.css），
    //   图片（.modal-content 里的主图 / 垫底低清图）与整只查看器保持 opacity:1，
    //   飞行图层扛着图片飞回去：两条动画互不干扰，两个要求同时成立。
    //   所以这里不再有特例，也不再需要 flown / stillLoading 参与判断。
    modal.classList.add('modal-hide');

    // 兜底：无论是否回缩，蒙版淡出结束后都必须真正隐藏。
    // （回缩动画的 finish 会先触发，done 保证只执行一次）
    const hideMs = prefersReducedMotion() ? 0 : MODAL_HIDE_MS;
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(finish, (flown ? MODAL_FLIGHT_MS : 0) + hideMs + 80);
}

function initPinchZoom() {
    const container = document.getElementById('imageContainer');
    if (!container) return;
    if (hammerManager) { hammerManager.destroy(); hammerManager = null; }
    // ★ Hammer 走 CDN + defer；若被拦截/离线导致未加载，这里静默降级为"无捏合缩放"，
    //   而不是让 openModal 整条链路抛 ReferenceError（灯箱仍可看大图）。
    if (typeof Hammer === 'undefined') return;
    hammerManager = new Hammer.Manager(container);
    const pinch = new Hammer.Pinch();
    const pan = new Hammer.Pan();
    hammerManager.add([pinch, pan]);
    let lastScale = 1, lastX = 0, lastY = 0;
    // 弹窗本体：滑动翻面要判断"弹窗是不是真的开着"（见下面的 handleSwipeFlip）
    const modalEl = document.getElementById('imageModal');

    function resetTransform() {
        currentScale = 1; currentX = 0; currentY = 0;
        container.style.transform = 'translate3d(0px, 0px, 0px) scale3d(1, 1, 1)';
    }

    function clampTransform() {
        const img = document.getElementById('modalImg');
        if (!img) return;
        const containerRect = container.parentElement.getBoundingClientRect();
        const imgRect = img.getBoundingClientRect();
        const scaledWidth = imgRect.width, scaledHeight = imgRect.height;
        let maxX = 0, maxY = 0;
        if (scaledWidth > containerRect.width) maxX = (scaledWidth - containerRect.width) / 2;
        if (scaledHeight > containerRect.height) maxY = (scaledHeight - containerRect.height) / 2;
        currentX = Math.min(maxX, Math.max(-maxX, currentX));
        currentY = Math.min(maxY, Math.max(-maxY, currentY));
        container.style.transform = `translate3d(${currentX}px, ${currentY}px, 0px) scale3d(${currentScale}, ${currentScale}, 1)`;
    }

    // ★ 以下手势一律要求 modalFullReady：原图还没解码完时画面只是低清垫底图，
    //   此时放大/拖动没有意义（而且拖的是那张垫底图，等原图盖上来位置就错位了）。
    hammerManager.on('pinchstart', function(e) {
        if (!modalFullReady) return;
        lastScale = currentScale; e.preventDefault();
    });
    hammerManager.on('pinchmove', function(e) {
        if (!modalFullReady) return;
        let newScale = lastScale * e.scale;
        newScale = Math.min(MODAL_MAX_SCALE, Math.max(1, newScale));
        currentScale = newScale;
        container.style.transform = `translate3d(${currentX}px, ${currentY}px, 0px) scale3d(${currentScale}, ${currentScale}, 1)`;
        e.preventDefault();
    });
    hammerManager.on('pinchend', function(e) {
        if (!modalFullReady) return;
        clampTransform(); e.preventDefault();
    });
    hammerManager.on('panstart', function(e) {
        if (!modalFullReady) return;
        lastX = currentX; lastY = currentY;
    });
    hammerManager.on('panmove', function(e) {
        if (!modalFullReady) return;
        if (currentScale > 1) {
            currentX = lastX + e.deltaX;
            currentY = lastY + e.deltaY;
            container.style.transform = `translate3d(${currentX}px, ${currentY}px, 0px) scale3d(${currentScale}, ${currentScale}, 1)`;
        }
        e.preventDefault();
    });
    hammerManager.on('panend', function(e) {
        // ★ 先判"滑动翻面"，再走缩放收口：前者不依赖 modalFullReady
        //   （原图没解码完也能翻，和左右两个按钮的行为一致），后者依赖。
        if (handleSwipeFlip(e)) return;
        if (!modalFullReady) return;
        clampTransform();
    });

    // ---- 触摸：左右滑动翻面 ----
    // ★ 为什么不用 Hammer.Swipe，而是在 panend 里自己判：
    //   实测它在这个组合里**永远不触发**。用 CDP 派发真实触摸并插桩的结果是：
    //     Hammer 收到了 input(pointerType=touch) → panstart(dx-19,vx-0.61)
    //     → panmove×7 → panend(dx-150,vx-0.58)，一切正常，
    //     但 swipe / swipeleft / swiperight 一次都没有。
    //   （Hammer 2.0.8 的 Swipe 与 Pan 同挂一个 Manager 时的状态机行为，
    //     与其去猜，不如直接用已经在稳定工作的 pan 管道自己判 ——
    //     判据还能写得更明白：位移 + 横向占比 + 速度。）
    //   触发条件（缺一不可）：
    //     · 弹窗确实开着 —— 关闭淡出期间 modal-show 已经被摘掉（见 closeModal），
    //       那时候再滑不该又翻一次。
    //     · 是触摸。桌面上横向拖动归"拖动查看"，而且鼠标拖完浏览器会补发一次
    //       click，跟"点哪儿都关"纠缠不清；桌面继续用左右两个按钮就好。
    //       触屏笔记本走的是触摸分支，照样能滑。
    //     · 当前没放大 —— 放大后横向拖动是"看图片的另一部分"，不是翻面。
    //     · 这张图确实有另一面 —— 单面图无面可翻，滑了也不该有反应。
    //     · 没在翻面中 —— 连滑不叠加动画。
    //     · 位移够 + 明显偏横向 + 够快（慢慢拖过去是"拖动查看"，不是"翻页"）。
    function handleSwipeFlip(e) {
        if (!modalEl || !modalEl.classList.contains('modal-show')) return false;
        if (e.pointerType !== 'touch') return false;
        if (currentScale > 1) return false;
        if (!currentModalImg2) return false;
        if (modalFlipBusy) return false;

        const dx = e.deltaX, dy = e.deltaY;
        if (Math.abs(dx) < SWIPE_MIN_DIST) return false;
        if (Math.abs(dx) < Math.abs(dy) * SWIPE_HORIZONTAL_BIAS) return false;
        if (Math.abs(e.velocityX) < SWIPE_MIN_VELOCITY) return false;

        // 手指向左 → 看另一面（"下一页"的语义）；向右 → 反过来。
        // 只有正反两面，所以方向只影响语义，动画本身是对称的。
        modalFlip(dx < 0 ? 1 : -1);
        return true;
    }

    // ---- 桌面端：滚轮缩放 ----
    // Hammer 的 pinch 只在触摸双指时生效，鼠标本身没有缩放手段，于是灯箱在桌面上
    // 完全没法放大（而底部的鼠标操作提示写着"滚轮缩放"，所以这里必须真的实现）。
    // 先摘掉上一次的监听：initPinchZoom 每次打开弹窗（以及 modalImg.onload）都会调用，
    // 不摘会不断累积监听器。
    if (container._wheelZoom) container.removeEventListener('wheel', container._wheelZoom);

    // 以视口坐标 (clientX, clientY) 为锚点缩放 —— 让光标下的那个点保持不动。
    // 变换是 translate(x,y) scale(s) 且 origin 为元素中心，所以图片的视觉中心
    // = 视口中心 + (currentX, currentY)；令锚点在缩放前后重合即可解出新的平移量。
    function zoomAt(clientX, clientY, factor) {
        const prev = currentScale;
        const next = Math.min(MODAL_MAX_SCALE, Math.max(1, prev * factor));
        if (next === prev) return;
        const vw = window.innerWidth, vh = window.innerHeight;
        const cx = vw / 2 + currentX, cy = vh / 2 + currentY;
        const k = next / prev;
        currentX = clientX - k * (clientX - cx) - vw / 2;
        currentY = clientY - k * (clientY - cy) - vh / 2;
        currentScale = next;
        container.style.transform = `translate3d(${currentX}px, ${currentY}px, 0px) scale3d(${currentScale}, ${currentScale}, 1)`;
        clampTransform();
    }

    container._wheelZoom = function(e) {
        if (e.ctrlKey) return;                    // Ctrl+滚轮是浏览器自己的缩放，不抢
        if (!modalFullReady) return;              // 原图没解码完，先别缩
        e.preventDefault();
        zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    // 注：不再绑定 dblclick 还原 —— 现在"点哪儿都关"，双击的第一下就已经关掉弹窗了，
    // 还原动作永远不会触发。缩回 1 倍用滚轮向下 / 双指捏合即可。

    container.addEventListener('wheel', container._wheelZoom, { passive: false });
    resetTransform();
}

// ========== 详细信息卡片 ==========
// ========== 完整八面图（ACG 出图） ==========
// 要拍就 8 张全齐：正/背两张就是 img1/img2，其余六张在 copy.imgExtra 里，
// 结构 { sideLight:[正面,背面], transmit:[正面,背面], uv:[正面,背面] }。
// ★ 键名必须以 img 开头：core.js 的 isSearchableField() 会把 /^img/i 的字段排除在
//   "全字段搜索"之外；若叫 extraImgs 之类，这 6 个 URL 会并进全字段匹配，
//   搜 "jpg"/"tong-xiangjie" 会命中几乎全站。
const OCTO_KINDS = [
    { key: 'sideLight', label: '侧光图' },
    { key: 'transmit', label: '透光图' },
    { key: 'uv', label: '荧光图' }
];
const OCTO_FACE_LABELS = ['正面', '背面'];
// 八面图浮层是否开着。Esc 要分层关闭（先关八面图，再关详情卡片），需要它做判据。
let octoGalleryOpen = false;

// 取出这一条藏品的八面图。没有、或结构不对，返回空数组（界面就完全不出现入口行）。
function getOctoViews(copy) {
    const extra = copy && copy.imgExtra;
    if (!extra || typeof extra !== 'object') return [];
    const out = [];
    for (const k of OCTO_KINDS) {
        const arr = extra[k.key];
        if (!Array.isArray(arr)) continue;
        const faces = [];
        for (let i = 0; i < arr.length && i < 2; i++) {
            const url = getImageUrl(arr[i]);
            if (url) faces.push({ label: OCTO_FACE_LABELS[i], url });
        }
        if (faces.length) out.push({ key: k.key, label: k.label, faces: faces });
    }
    return out;
}

// 打开八面图浮层。入口是详情卡片最后一行「完整八面图 / 点击查看」里的那个链接。
function openOctoGallery(idx) {
    const info = copyDetailList[idx];
    if (!info) return;
    const views = getOctoViews(info.copy);
    if (!views.length) return;

    closeOctoGallery(true);            // 防重复打开（连点两下不会叠两个）

    const box = document.createElement('div');
    box.id = 'octoLightbox';
    box.className = 'octo-lightbox';

    const inner = document.createElement('div');
    inner.className = 'octo-inner';

    const closeBtn = document.createElement('div');
    closeBtn.className = 'lightbox-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.onclick = (e) => { e.stopPropagation(); closeOctoGallery(); };
    inner.appendChild(closeBtn);

    let html = '<div class="octo-grid">';
    for (const v of views) {
        html += '<div class="octo-col">';
        html += `<div class="octo-col-title">${escapeHtml(v.label)}</div>`;
        html += '<div class="octo-faces">';
        for (const f of v.faces) {
            // 点缩略图看大图：直接复用现有的图片弹窗，于是缩放/拖动/左右翻正背全都有。
            // 把这一类的正/背两张一起传进去，大图里就能翻面。
            const other = (v.faces.length > 1 && v.faces[0].url !== f.url) ? v.faces[0].url : '';
            const partner = other || (v.faces[1] && v.faces[1].url !== f.url ? v.faces[1].url : f.url);
            const g = gridImg(f.url);
            // 固定宽度、高度自适应：宽度交给 .octo-face（一行两张），
            // 高度跟着图片自己的比例走，所以不会被拉伸；两张高度不同时
            // 由 .octo-faces 的 align-items: center 让中线对齐。
            html += `<div class="octo-face">`
                 + `<img src="${escapeAttr(g.src)}"${thumbFallbackAttr(g.fallback)} alt="" `
                 + `onclick="openModal('${escapeAttr(f.url)}', '${escapeAttr(partner)}')">`
                 + `<span class="octo-face-cap">${escapeHtml(f.label)}</span></div>`;
        }
        html += '</div></div>';
    }
    html += '</div>';

    const content = document.createElement('div');
    content.innerHTML = html;
    while (content.firstChild) inner.appendChild(content.firstChild);

    box.appendChild(inner);

    // ★ 必须插在 #imageModal **之前**：两者 z-index 都是 1000，同值时由 DOM 顺序决出上下。
    //   若按常规 appendChild 放到最后，从八面图点开的大图反而会被八面图盖住。
    const imgModal = document.getElementById('imageModal');
    if (imgModal && imgModal.parentNode) imgModal.parentNode.insertBefore(box, imgModal);
    else document.body.appendChild(box);

    box.addEventListener('click', function (e) {
        if (e.target === box) closeOctoGallery();
    });

    octoGalleryOpen = true;
}

function closeOctoGallery(silent) {
    const box = document.getElementById('octoLightbox');
    octoGalleryOpen = false;
    if (!box) return;
    if (silent) box.remove();          // 详情卡片一起关掉时用，不必再淡出
    else fadeOutAndRemove(box, 200);
}

// 实际尺寸展示：数据里只存原始测量值（如“光学测量 125.74mm * 58.04mm”），
// 这里统一按“长边 * 短边”排序，并与标准尺寸对比自动追加 标准/偏大/偏小尺寸。
// 判定容差 ±0.3mm；两边都超差且方向相反时，以偏差更大的一边为准。
const SIZE_TOLERANCE_MM = 0.3;

function parseSizePair(text) {
    const m = String(text || '').match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*[*×xX]\s*(\d+(?:\.\d+)?)\s*(?:mm)?/i);
    if (!m) return null;
    return { a: m[1], b: m[2] };
}

function formatActualSizeDisplay(actualSize, standardSize) {
    const raw = String(actualSize || '').trim();
    if (!raw) return '';
    const methodMatch = raw.match(/^(光学测量|手工测量)/);
    const method = methodMatch ? methodMatch[1] : '';
    const pair = parseSizePair(raw);
    if (!pair) return raw;
    let { a, b } = pair;
    if (Number(a) < Number(b)) [a, b] = [b, a];
    const base = `${method ? method + ' ' : ''}${a}mm * ${b}mm`;
    const std = parseSizePair(standardSize);
    if (!std) return base;
    let stdA = Number(std.a), stdB = Number(std.b);
    if (stdA < stdB) [stdA, stdB] = [stdB, stdA];
    const dLong = Number(a) - stdA;
    const dShort = Number(b) - stdB;
    const significant = [];
    if (Math.abs(dLong) > SIZE_TOLERANCE_MM + 1e-6) significant.push(dLong);
    if (Math.abs(dShort) > SIZE_TOLERANCE_MM + 1e-6) significant.push(dShort);
    if (!significant.length) return `${base} 标准尺寸`;
    const dominant = significant.reduce((x, y) => Math.abs(y) > Math.abs(x) ? y : x);
    return `${base} ${dominant > 0 ? '偏大尺寸' : '偏小尺寸'}`;
}

function openCopyDetail(idx) {
    const info = copyDetailList[idx];
    if (!info) return;
    const { copy, name, detailFields } = info;

    const old = document.getElementById('copyDetailLightbox');
    if (old) old.remove();

    const lightbox = document.createElement('div');
    lightbox.id = 'copyDetailLightbox';
    lightbox.className = 'info-lightbox';

    const inner = document.createElement('div');
    inner.className = 'info-lightbox-inner';

    const closeBtn = document.createElement('div');
    closeBtn.className = 'lightbox-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.onclick = (e) => { e.stopPropagation(); closeCopyDetail(); };
    inner.appendChild(closeBtn);

    let html = '';
    if (name) html += `<div class="info-lightbox-title">${escapeHtml(name)}</div>`;

    const img1 = getImageUrl(copy.img1);
    const img2 = getImageUrl(copy.img2);
    // 卡片里用缩略图（48% 宽度约 300px），点开大图才加载原图
    const g1 = gridImg(copy.img1);
    const g2 = gridImg(copy.img2);
    if (img1 || img2) {
        html += `<div class="info-lightbox-imgs">`;
        if (img1) html += `<img src="${escapeAttr(g1.src)}"${thumbFallbackAttr(g1.fallback)} alt="" onclick="openModal('${escapeAttr(img1)}', '${escapeAttr(img2 || img1)}')">`;
        if (img2) html += `<img src="${escapeAttr(g2.src)}"${thumbFallbackAttr(g2.fallback)} alt="" onclick="openModal('${escapeAttr(img2)}', '${escapeAttr(img1 || img2)}')">`;
        html += `</div>`;
    }

    const rows = [];
    for (const f of detailFields) {
        let val = copy[f.key];
        if (val === undefined || val === null) continue;
        val = String(val);
        if (val === '' || val === '---') continue;
        if (f.key === 'krause' || f.key === 'catalogNumber') {
            val = formatCatalogNumber(val);
            if (!val) continue;
        }
        if (f.key === 'actualSize') {
            val = formatActualSizeDisplay(val, copy.size);
        }
        rows.push({ label: f.label || f.key, value: val });
    }
    if (copy.remark && !detailFields.some(f => f.key === 'remark')) {
        rows.push({ label: '备注', value: String(copy.remark) });
    }

    // 完整八面图：入口固定放在最后一行。★ 只有「点击查看」是可点的链接（用户要求），
    // 前半段"完整八面图"就是普通的字段标签，和其它 .detail-row 长得完全一样。
    // 详情卡片只在"点到背景"时才关，所以这里不需要给链接做任何"别顺手关弹窗"的放行。
    const octoRow = getOctoViews(copy).length
        ? `<div class="detail-row"><span class="detail-label">完整八面图</span>`
          + `<span class="detail-value"><span class="octo-link" onclick="openOctoGallery(${idx})">点击查看</span></span></div>`
        : '';

    if (rows.length > 0 || octoRow) {
        html += `<div class="info-lightbox-body">`;
        for (const r of rows) {
            html += `<div class="detail-row"><span class="detail-label">${escapeHtml(r.label)}</span><span class="detail-value">${escapeHtml(r.value)}</span></div>`;
        }
        html += octoRow;
        html += `</div>`;
    }

    const content = document.createElement('div');
    content.className = 'info-lightbox-content';
    content.innerHTML = html;
    inner.appendChild(content);
    lightbox.appendChild(inner);
    document.body.appendChild(lightbox);

    lightbox.addEventListener('click', function(e) {
        if (e.target === lightbox) closeCopyDetail();
    });
    document.addEventListener('keydown', copyDetailKeyHandler);
}

function closeCopyDetail() {
    // ★ 卡片关了，八面图不能留在屏幕上：它是卡片的下一层，跟着一起收掉。
    closeOctoGallery(true);
    const overlay = document.getElementById('copyDetailLightbox');
    if (overlay) fadeOutAndRemove(overlay, 240);   // 先淡出再移除，避免硬切
    document.removeEventListener('keydown', copyDetailKeyHandler);
}

function copyDetailKeyHandler(e) {
    if (e.key !== 'Escape') return;
    // ★ 分层关闭：八面图开在详情卡片上面时，Esc 只该关掉最上面那一层。
    //   图片大图弹窗那一层由 core.js 里更早注册的处理器负责（它只在 imageModalOpen
    //   时才动手，并且会 stopImmediatePropagation），所以大图开着时走不到这里。
    if (octoGalleryOpen) { closeOctoGallery(); return; }
    closeCopyDetail();
}