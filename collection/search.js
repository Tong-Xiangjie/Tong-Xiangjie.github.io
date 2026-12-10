// ==================== search.js ====================
// 最终版：增量渲染 + FLIP 动画 + 极致紧凑 + 图片恢复正常

// ---------- 全局状态 ----------
let prevSearchResults = null;
let prevSearchKeyword = '';
let isFirstSearch = true;

// ---------- 静态头部 ----------
function ensureSearchStaticHeader(container) {
  let header = container.querySelector('.search-static-header');
  if (!header) {
    header = document.createElement('div');
    header.className = 'search-static-header';
    header.style.cssText = `
      position: sticky;
      top: 0;
      z-index: 10;
      background: var(--bg);
      padding: 2px 0 4px 0;
      margin: 0 0 10px 0;
      border-bottom: 1px solid var(--border);
      box-shadow: 0 1px 4px rgba(0,0,0,0.04);
    `;
    header.innerHTML = `
      <div class="back-bar" style="margin:0; padding:2px 0;">
        <button class="back-btn" onclick="backFromSearch()" style="padding:2px 10px; font-size:0.8rem;">← 返回</button>
      </div>
      <div class="panel-header" style="margin:0; padding:0 0 2px 0;">
        <h2 id="searchModeLabel" style="margin:0; font-size:1.1rem;">${modeLabel()}板块搜索结果</h2>
        <p id="resultMeta" style="margin:2px 0 0 0; font-size:0.8rem;">共找到0件符合要求的藏品</p>
      </div>
    `;
    container.prepend(header);
  }
  return header;
}

// ★ 必须按"当前渲染容器"去查，**不能用全局 document.getElementById('resultMeta')**：
//   每个板块的搜索容器各自 prepend 了一个 .search-static-header（见 ensureSearchStaticHeader），
//   里面都带 id="resultMeta" —— id 在文档里是重复的，全局查找永远只命中**文档中第一个**，
//   也就是"最先被创建的那个板块"的头部。于是：
//     先在硬币搜索 → 硬币容器先建，之后无论切到纸币搜什么，计数都被写进**硬币**的头部；
//     纸币自己的头部从创建起就停在初始文案"共找到0件符合要求的藏品"。
//   表现就是"某个板块搜索界面上永远显示 0 件"（用户报的问题），而且切来切去时
//   到底是哪个板块显示 0，取决于两个容器谁先被创建 —— 这解释了"一会儿纸币、一会儿硬币"。
//   注意：两个容器的**条目数是各自正确的**，所以搜索功能本身看起来完全正常。
function updateSearchMeta(count, keyword, container) {
  const root = container || (typeof getRenderContainer === 'function' ? getRenderContainer() : null) || document;
  const meta = root.querySelector('#resultMeta') || root.querySelector('.search-static-header p');
  if (meta) {
    let text = `共找到${count}件符合要求的藏品`;
    if (keyword) text += ` · 搜索关键词：${escapeHtml(keyword)}`;
    meta.textContent = text;
  }
}

// ---------- 动态包装器 ----------
function ensureDynamicWrapper(container) {
  let wrapper = container.querySelector('.search-dynamic-wrapper');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'search-dynamic-wrapper';
    wrapper.style.cssText = 'position: relative; width: 100%; height: auto; max-height: none; overflow: visible;';
    container.appendChild(wrapper);
  }
  return wrapper;
}

// ---------- 构建扁平列表 ----------
function buildNewFlatList(results, keyword) {
  const groupMap = new Map();
  for (const item of results) {
    if (!groupMap.has(item.dataKey)) groupMap.set(item.dataKey, []);
    groupMap.get(item.dataKey).push(item);
  }

  const flatList = [];
  const allKeys = getAllDataKeys();
  for (const dataKey of allKeys) {
    const items = groupMap.get(dataKey);
    if (!items || items.length === 0) continue;

    const first = items[0];
    const label = first.parentName ? `${first.parentName} - ${first.catName}` : first.catName;
    flatList.push({
      key: `group|${dataKey}`,
      type: 'group',
      data: { label, count: items.length, dataKey }
    });

    for (const item of items) {
      flatList.push({
        key: getItemKey(item),
        type: 'item',
        data: { item, index: results.indexOf(item) + 1, keyword }
      });
    }
  }
  return flatList;
}

function getItemKey(item) {
  if (item.hasVarieties) {
    return `${item.dataKey}|s${item.sIdx}|v${item.vIdx}|c${item.cIdx}`;
  } else {
    return `${item.dataKey}|s${item.sIdx}|c${item.cIdx}`;
  }
}

// ---------- 渲染元素 ----------
function renderGroupElement(data) {
  return `<div class="search-result-group" data-key="group|${data.dataKey}" style="margin: 0 !important; padding: 0 !important; width: 100%;">
    <div class="search-group-header" style="display:flex; align-items:center; gap:4px; padding: 1px 6px !important; background:var(--sidebar-bg); border-radius:4px; font-size:0.8rem; font-weight:bold; margin: 0 !important; width:100%; box-sizing:border-box; line-height:1.4;">
      <span>${escapeHtml(data.label)}</span>
      <span class="count" style="font-weight:normal; color:var(--text-secondary); margin-left:auto; font-size:0.7rem;">${data.count}件</span>
    </div>
  </div>`;
}

function renderItemElement(data) {
  const item = data.item;
  const copy = item.copy;
  const img1 = getImageUrl(copy.img1);
  const img2 = getImageUrl(copy.img2);
  const g1 = gridImg(copy.img1);
  const g2 = gridImg(copy.img2);
  const displayName = item.hasVarieties
    ? `${item.series.seriesName} - ${item.variety.varietyName}`
    : item.series.seriesName;
  const catalogNum = copy.catalogNumber || copy.krause || '';
  const catalogDisplay = formatCatalogNumber(catalogNum);

  let detailParts = [];
  if (copy.version) detailParts.push(escapeHtml(copy.version));
  if (copy.condition || copy.grade) detailParts.push(escapeHtml(copy.condition || copy.grade));
  if (copy.year) detailParts.push(copy.year + '年发行');
  if (catalogDisplay) detailParts.push(escapeHtml(catalogDisplay));
  const detailHtml = detailParts.join(' · ');

  let thumbHtml = '';
  if (img1) thumbHtml += `<img class="mini-thumb" src="${escapeAttr(g1.src)}"${thumbFallbackAttr(g1.fallback)} loading="lazy" decoding="async" alt="" onclick="event.stopPropagation(); openModal('${escapeAttr(img1)}', '${escapeAttr(img2 || img1)}')">`;
  if (img2) thumbHtml += `<img class="mini-thumb" src="${escapeAttr(g2.src)}"${thumbFallbackAttr(g2.fallback)} loading="lazy" decoding="async" alt="" onclick="event.stopPropagation(); openModal('${escapeAttr(img2)}', '${escapeAttr(img1 || img2)}')">`;
  if (!img1 && !img2) thumbHtml += `<div class="mini-thumb" style="display:flex;align-items:center;justify-content:center;font-size:0.5rem;">O_O</div>`;

  const dataKey = item.dataKey;
  const si = item.sIdx;
  const vi = item.hasVarieties ? item.vIdx : 'null';
  const ci = item.cIdx;
  const hasVarieties = item.hasVarieties;

  return `<div class="search-result-item" data-key="${getItemKey(item)}"
            onclick="navigateToCopy('${dataKey}', ${si}, ${vi}, ${ci}, ${hasVarieties})"
            style="display: flex; align-items: center; gap: 4px !important; width: 100% !important; box-sizing: border-box; cursor: pointer; padding: 2px 6px !important; margin: 0 !important; background: transparent; border-radius: 3px; transition: background 0.15s; border: none; outline: none;">
    <div class="dual-thumb" style="flex-shrink: 0; display:flex; gap:2px;">${thumbHtml}</div>
    <div class="info" style="flex: 1 1 0; min-width: 0; overflow: hidden; line-height:1.3;">
      <div class="name" style="font-weight: bold; font-size: 0.8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin:0;">${escapeHtml(displayName)}</div>
      <div class="detail" style="font-size: 0.7rem; color: var(--text-secondary); line-height:1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin:0;">${detailHtml}</div>
    </div>
    <div class="index-num" style="flex-shrink: 0; margin-left: auto; padding-left: 6px; font-size: 0.65rem; color: var(--text-secondary); text-align: right; line-height:1;">#${data.index}</div>
  </div>`;
}

// ---------- ★ FLIP 协调（仅可视区条目做位移） ----------
// keptScroll：本次重建前用户的滚动位置。传进来就全程保持不变
//   （FLIP 的位移量是"同一滚动状态下 旧位置 - 新位置"，与绝对 scrollTop 无关，
//    所以保持不动反而更简单、也不会闪）。
// ★ 渲染世代号：每重建一次列表就自增。
//   用途是让**异步回调**能判断自己是不是已经过期了。
//   起因（用户报的 bug）：搜「2222」没有结果 → 进下面的空状态分支 → 排一个
//   400ms 的定时器去写"空空如也"。此时**快速**连删两个 2 回到「222」（有 10 条），
//   新结果同步渲染好了，可那个旧定时器随后醒来，一句
//   `wrapper.innerHTML = 空状态` 把刚渲染出来的 10 条整个抹掉。
//   键位稍慢一点就不会触发（定时器已经跑完了），所以症状是"快速连续删才复现"。
//   同理，FLIP 的 requestAnimationFrame 也会被更新的渲染抢先 —— 它按**旧**的
//   位置表去改**新**的 DOM，让条目乱飞。
//   两者都用"捕获自己那一代、醒来时对不上就什么都不做"来收口。
let searchRenderGeneration = 0;

function reconcileWithFLIP(wrapper, oldKeyMap, newFlatList, container, keptScroll) {
  const generation = ++searchRenderGeneration;

  // 清理残留的删除节点
  const absNodes = document.querySelectorAll('.search-delete-anim');
  for (const node of absNodes) node.remove();

  // ★ 保留用户滚动位置（审查报告 A5 / 你的第 4 点）
  //   以前这里强制 scrollTop = 0，导致"边打边搜"时每敲一个字符列表就跳回顶部，
  //   翻到第 3 屏想再细化关键词基本没法用（配合 search.js 里另外三处归零一起放大）。
  //   现在改为：重建前后都停在原位置。
  // 临时关掉浏览器滚动锚定：重建会大改 DOM 高度，锚定会自行"纠正"滚动位置，干扰保留
  // ★ 恢复成 ''（即"不设内联值"）而不是"渲染开始时读到的那个值"。
  //   全仓只有这一处会写 overflowAnchor，所以 '' 就是它该有的正常态。
  //   之所以不能按渲染时刻捕获：边打边搜时同一帧内可能连着渲染 A、B 两次，
  //   B 读到的 prevAnchor 正是 A 设下的 'none'，B 的 rAF 再把它"恢复"成 'none'，
  //   滚动锚定就被永久禁用了。写死 '' 对嵌套渲染天然幂等。
  container.style.overflowAnchor = 'none';
  const restoreScroll = () => {
    container.style.overflowAnchor = '';
    if (typeof keptScroll === 'number' && container.scrollTop !== keptScroll) {
      container.scrollTop = keptScroll;
    }
  };

  const containerRect = container.getBoundingClientRect();

  // 记录旧位置（相对于容器视口）
  const oldRects = new Map();
  for (const child of wrapper.children) {
    const key = child.dataset.key;
    if (key) {
      const rect = child.getBoundingClientRect();
      oldRects.set(key, {
        top: rect.top - containerRect.top,
        left: rect.left - containerRect.left,
        width: rect.width,
        height: rect.height
      });
    }
  }

  const newKeySet = new Set(newFlatList.map(item => item.key));
  const oldKeys = Array.from(oldKeyMap.keys());
  const deleteKeys = oldKeys.filter(k => !newKeySet.has(k));
  const retainKeys = oldKeys.filter(k => newKeySet.has(k));

  const deleteElements = [];

  // 处理删除节点：移到 body，固定定位
  for (const key of deleteKeys) {
    const el = oldKeyMap.get(key);
    if (!el) continue;
    const oldRect = oldRects.get(key);
    if (!oldRect) continue;

    const left = containerRect.left + oldRect.left;
    const top = containerRect.top + oldRect.top;

    el.remove();
    el.classList.add('search-delete-anim');
    el.style.position = 'fixed';
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.width = oldRect.width + 'px';
    el.style.margin = '0';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '100';
    el.style.transition = 'none';
    el.style.transform = 'translate(0,0)';
    el.style.opacity = '1';
    document.body.appendChild(el);

    void el.offsetHeight;
    el.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
    el.style.transform = 'translateX(40px)';
    el.style.opacity = '0';

    const onFinish = () => {
      el.removeEventListener('transitionend', onFinish);
      if (el.parentNode) el.remove();
    };
    el.addEventListener('transitionend', onFinish);
    deleteElements.push(el);
  }

  // 如果新列表为空
  if (newFlatList.length === 0) {
    wrapper.innerHTML = '';
    // ★ 这条分支**提前 return，不会注册 rAF**，所以滚动锚定必须在这里就恢复掉：
    //   否则"非空渲染 A → 空渲染 B"时，A 的 rAF 会因为世代过期而直接退出，
    //   overflowAnchor 就永远停在 'none' 没人还原了。
    restoreScroll();
    setTimeout(() => {
      // ★ 这 400ms 里用户可能已经又打字了。若期间发生过任何一次重建，
      //   本次的"空空如也"就是过期结论，写下去会把新结果覆盖掉 —— 直接放弃。
      if (generation !== searchRenderGeneration) return;
      wrapper.innerHTML = emptyPage('search', '啊呜，这里空空如也υ´• ﻌ •`υ');
      if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(wrapper);
      for (const el of deleteElements) {
        if (el.parentNode) el.remove();
      }
    }, 400);
    return;
  }

  // 构建新节点
  const finalNodes = [];
  for (const item of newFlatList) {
    let el;
    if (oldKeyMap.has(item.key)) {
      el = oldKeyMap.get(item.key);
      el.innerHTML = item.type === 'group' ? renderGroupElement(item.data) : renderItemElement(item.data);
      // 增量更新会重建节点；缓存命中的图立即标为已加载，避免每次输入都重新淡入
      if (typeof sweepLoadedImages === 'function') sweepLoadedImages(el);
      el.style.position = '';
      el.style.left = '';
      el.style.top = '';
      el.style.width = '';
      el.style.margin = '';
      el.style.pointerEvents = '';
      el.style.zIndex = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.style.transition = '';
      el.classList.remove('search-delete-anim');
    } else {
      el = document.createElement('div');
      el.dataset.key = item.key;
      if (item.type === 'group') {
        el.className = 'search-result-group';
        el.innerHTML = renderGroupElement(item.data);
        el.style.opacity = '1';
        el.style.transform = '';
      } else {
        el.className = 'search-result-item';
        el.innerHTML = renderItemElement(item.data);
        el.style.transition = 'none';
        el.style.transform = 'translateX(40px)';
        el.style.opacity = '0';
      }
    }
    finalNodes.push(el);
  }

  wrapper.innerHTML = '';
  for (const el of finalNodes) {
    wrapper.appendChild(el);
  }

  // ★ 重建 DOM 后不再强制滚动归零：保持在 keptScroll，下面 RAF 里量到的
  //   新位置与上面的旧位置处于同一滚动状态，FLIP 位移量因此依然正确。
  void container.offsetHeight;

  // 在 RAF 内部记录新位置（此时布局已稳定）
  requestAnimationFrame(() => {
    // ★ 同一类竞态：这一帧之前若又重建过，oldRects/oldKeyMap 描述的都是**上一版**
    //   DOM 的位置，照着它给现在的节点加位移会让条目乱飞。交给最新那一代的 rAF 处理。
    if (generation !== searchRenderGeneration) return;
    restoreScroll();
    const containerRect2 = container.getBoundingClientRect();

    // 记录新位置
    const newRects = new Map();
    for (const key of retainKeys) {
      const el = oldKeyMap.get(key);
      if (el && el.parentNode) {
        const rect = el.getBoundingClientRect();
        newRects.set(key, {
          top: rect.top - containerRect2.top,
          left: rect.left - containerRect2.left
        });
      }
    }

    // ★ 关键修改：只对删除前在可视区内的条目做 FLIP 位移
    const clientH = container.clientHeight || container.offsetHeight;
    const fadeDelay = '0.22s';

    for (const key of retainKeys) {
      const el = oldKeyMap.get(key);
      if (!el || !el.parentNode) continue;
      const oldRect = oldRects.get(key);
      const newRect = newRects.get(key);
      if (!oldRect || !newRect) continue;

      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      const wasVisible = oldRect.top < clientH; // 删除前条目顶部在可视区内

      if (dx === 0 && dy === 0) continue;

      if (!wasVisible) {
        // ★ 旧位置在首屏以下：不播超长位移，落到新位置后延迟淡入
        el.style.transition = 'none';
        el.style.transform = '';
        el.style.opacity = '0';
        void el.offsetHeight;
        el.style.transition = 'opacity 0.2s ease';
        el.style.transitionDelay = fadeDelay;
        el.style.opacity = '1';
        const clearDelay = () => {
          el.removeEventListener('transitionend', clearDelay);
          el.style.transition = '';
          el.style.transitionDelay = '';
        };
        el.addEventListener('transitionend', clearDelay);
        continue;
      }

      // 旧位置可见：正常 FLIP（从原地出发，滑到新位置）
      el.style.transition = 'none';
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      el.style.opacity = '1';
      void el.offsetHeight;
      el.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
      el.style.transform = '';
      el.style.opacity = '1';
    }

    // 新增条目从右侧滑入（无论是否可见，新增条目本来就不在旧列表中）
    for (const item of newFlatList) {
      if (!oldKeyMap.has(item.key) && item.type === 'item') {
        const el = wrapper.querySelector(`[data-key="${item.key}"]`);
        if (el) {
          void el.offsetHeight;
          el.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
          el.style.transform = '';
          el.style.opacity = '1';
        }
      }
    }
  });

  // 清理删除节点
  setTimeout(() => {
    for (const el of deleteElements) {
      if (el.parentNode) el.remove();
    }
  }, 400);
}

// ---------- 应用搜索结果 ----------
function applySearchResultsDiff(newResults, keyword) {
  const container = getRenderContainer();
  if (!container) return;

  // ★ 保留滚动位置（你的第 4 点 / 审查报告 A5）
  //   这里原来会强制 container.scrollTop = 0。配合 reconcileWithFLIP 里另外三处归零，
  //   结果是"边打边搜"每敲一个字符、以及点"搜索"时，列表都跳回顶部：
  //   翻到第 3 屏想再细化关键词就没法用了。
  //   keptScroll === null 表示这是该视图第一次渲染 → 首次搜索仍从顶部开始（符合预期）。
  const keptScroll = container.dataset.searchRendered === '1' ? container.scrollTop : null;

  container.style.position = 'relative';
  container.style.overflowX = 'hidden';
  container.style.overflowY = 'auto';
  container.style.boxSizing = 'border-box';
  container.style.width = '100%';

  ensureSearchStaticHeader(container);
  updateSearchMeta(newResults.length, keyword, container);

  const wrapper = ensureDynamicWrapper(container);
  wrapper.style.overflowX = 'hidden';
  wrapper.style.overflowY = 'hidden';

  const oldKeyMap = new Map();
  for (const child of wrapper.children) {
    const key = child.dataset.key;
    if (key) oldKeyMap.set(key, child);
  }

  const newFlatList = buildNewFlatList(newResults, keyword);
  reconcileWithFLIP(wrapper, oldKeyMap, newFlatList, container, keptScroll);
  container.dataset.searchRendered = '1';
}

// ---------- performSearchAndRender ----------
function performSearchAndRender(rawKeyword, type) {
  const keyword = getActualKeyword(rawKeyword, type);
  const isEmptySearch = !keyword || keyword === '';
  // ★ 关键词的归一化形态只算一次，由所有副本共用（原来每条副本各自构造匹配串）
  const plan = makeSearchPlan(keyword, type);
  let results = [];
  const keys = getAllDataKeys();

  for (const dataKey of keys) {
    const data = getData(dataKey);
    if (!data || !data.series) continue;

    let catName = dataKey, parentName = '';
    const tree = getCategoryTree() || [];
    for (const cat of tree) {
      if (cat.dataKey === dataKey) { catName = cat.name; break; }
      if (cat.children) {
        for (const sub of cat.children) {
          if (sub.dataKey === dataKey) { catName = sub.name; parentName = cat.name; break; }
        }
      }
    }

    // ★ 这一组副本共用的分类元数据，只算一次（逐条算等于把分类树查找做上千遍）。
    //   含"上级分类名 + 分类名 + 集合描述"，用来让**侧边栏上写着的名字也能搜到**。
    //   刻意**不含**集合自身的 name（如硬币的"纪念币"）：那个词在其它上下文里太通用，
    //   并进去会让"搜纪念币"从 19 件变成"整个板块全部命中"。
    const metaText = [parentName, catName, data.desc]
      .filter(v => v === null || v === undefined ? false : String(v).trim() !== '')
      .join(' ');

    for (let si = 0; si < data.series.length; si++) {
      const series = data.series[si];
      if (series.varieties) {
        for (let vi = 0; vi < series.varieties.length; vi++) {
          const variety = series.varieties[vi];
          if (!variety.copies) continue;
          for (let ci = 0; ci < variety.copies.length; ci++) {
            const copy = variety.copies[ci];
            if (matchEntry(copy, series, variety, plan, type, isEmptySearch, metaText)) {
              results.push({ dataKey, catName, parentName, sIdx: si, vIdx: vi, cIdx: ci,
                series, variety, copy, hasVarieties: true });
            }
          }
        }
      } else if (series.copies) {
        for (let ci = 0; ci < series.copies.length; ci++) {
          const copy = series.copies[ci];
          if (matchEntry(copy, series, null, plan, type, isEmptySearch, metaText)) {
            results.push({ dataKey, catName, parentName, sIdx: si, cIdx: ci,
              series, copy, hasVarieties: false });
          }
        }
      }
    }
  }

  // ★ 分享模式：搜索结果也只保留**分享范围内**的藏品。
  //   不加这一步的话，收件人在搜索框里随便打两个字就能把范围外的藏品全捞出来
  //   （用户实测：「搜索输入东西也会刷新」）。口径与概览页完全一致：
  //   shareRouteAllowed 用的就是门禁那套 shareScopeMatch，非分享模式一律放行。
  if (typeof shareRouteAllowed === 'function') {
    const modeSeg = String(location.hash || '').replace(/^#/, '').split('/')[0] || 'notes';
    results = results.filter(function (r) {
      const base = shareSearchRouteBase(r.dataKey);
      if (!base) return true;                    // 认不出来就放行：宁可多留，不可误裁
      let h = modeSeg + '/' + base + '/s' + r.sIdx;
      if (r.vIdx !== null && r.vIdx !== undefined) h += '/v' + r.vIdx;
      return shareRouteAllowed(h);
    });
  }

  applySearchResultsDiff(results, keyword);
  prevSearchResults = results;
  prevSearchKeyword = keyword;
  isFirstSearch = false;
}

// 搜索结果里只有 dataKey，没有路由 id —— 这里把 dataKey 折回它在分类树里的路由段。
// 规则与 router.js 一致（实测确认）：
//   · 挂了 dataKey 的子分类 ⇒ 路由是**三段** notes/<父id>/<子id>（如 notes/rmb/rmb3）；
//     少一段（notes/rmb3）会被应用当成无效路由、回退到概览。
//   · 顶层分类（没有 children）⇒ 路由是两段 notes/<分类id>（如 notes/commemorative）。
function shareSearchRouteBase(dataKey) {
  try {
    for (const cat of getCategoryTree()) {
      if (cat.children && cat.children.length > 0) {
        for (const sub of cat.children) if (sub.dataKey === dataKey) return cat.id + '/' + sub.id;
      } else if (cat.dataKey === dataKey) {
        return cat.id;
      }
    }
  } catch (e) { }
  return '';
}

// ============================================================
// 以下为原有函数（保持不变）
// ============================================================

function updateSearchUIForMode() {
  const input = document.getElementById('searchInput');
  const select = document.getElementById('searchType');
  const toggle = document.getElementById('modeToggle');
  const tip = document.getElementById('searchTip');

  // ★ 整段由板块注册表驱动（core.js 的 MODE_REGISTRY.search / searchUi）。
  //   原来这里是三层嵌套 if：先按 currentMode 猜占位文字，再按 currentMode
  //   分三支配置搜索栏 —— 新增板块必须回来加分支，漏了就显示成别的板块的文案。
  //   现在"这个板块有没有搜索、长什么样"写在注册表里。
  const def = (typeof getModeDef === 'function') ? getModeDef() : null;
  const ui = {};

  if (def && typeof def.searchUi === 'function') {
    // 板块自带搜索栏配置（文章板块）
    def.searchUi(ui);
  } else if (def && def.search === 'full') {
    // 通用搜索栏（纸币/硬币）：占位文字 + 点击/实时切换
    const modeSearch = getEffectiveSearchMode();
    const isClick = modeSearch === SEARCH_MODE.CLICK;
    ui.placeholder = '整个板块都能搜哦';
    ui.selectHidden = false;
    ui.toggleHidden = false;
    ui.toggleText = isClick ? '□' : '■';
    ui.toggleTitle = '切换搜索模式';
    // ★ 两种模式的提示严格对齐：模式名(4) + 括号说明(4) + 切换字符(1) + 目标模式(4)，
    //   两边总字数完全一致，切换时文字不会跳动。（对标文章板块的做法）
    ui.tip = `现在是「${isClick ? '点击搜索' : '实时搜索'}」（${isClick ? '打完回车' : '边打边搜'}），点“${isClick ? '□' : '■'}”能换成「${isClick ? '实时搜索' : '点击搜索'}」`;
  } else {
    // 没有搜索的板块（专题/设置，以及将来任何 search:'none' 的新板块）
    ui.placeholder = '这页没搜索功能啦';
    ui.selectHidden = true;
    ui.toggleHidden = true;
    ui.tip = '';
  }

  if (input) input.placeholder = ui.placeholder;

  if (!select || !toggle || !tip) return;

  select.classList.toggle('hidden', !!ui.selectHidden);
  // ★ 用户反馈：文章板块不应出现「全字段搜索」下拉栏。
  //   原因：可见的不是原生 select（它早已 display:none），而是 dropdown.js
  //   生成的自定义外壳 .dd（含 .dd-trigger / .dd-label-text）。原来只藏了 select，
  //   外壳还在 ⇒ 文章页仍能看到那个下拉。现在外壳一起藏（class + 行内样式，双保险）。
  //   ★ 外壳是 dropdown.js 在搜索栏配置**之后**才生成的，所以当场取不到，
  //     必须延后重试（幂等，多试几次也无害）。
  //   ★ 外壳不是 #searchType 的祖先（dropdown.js 会替换 select 并保留旧壳），
  //     所以改成按**搜索栏容器**整片处理：里面所有 .dd 外壳一起隐/显。
  //     延后重试是因为外壳可能在配置之后才生成（幂等，多试几次无害）。
  const hideDdShell = () => {
    const bar = (select.closest && select.closest('.top-search-container')) || document.body || document;
    const shells = bar.querySelectorAll ? bar.querySelectorAll('.dd') : [];
    for (let k = 0; k < shells.length; k++) {
      shells[k].classList.toggle('hidden', !!ui.selectHidden);
    }
  };
  hideDdShell();
  setTimeout(hideDdShell, 0);
  setTimeout(hideDdShell, 120);
  setTimeout(hideDdShell, 400);
  toggle.classList.toggle('hidden', !!ui.toggleHidden);
  if (ui.toggleText !== undefined) toggle.textContent = ui.toggleText;
  if (ui.toggleTitle !== undefined) toggle.title = ui.toggleTitle;
  tip.textContent = ui.tip || '';
}

function doSearch(opts) {
  // ★ try/finally 收口写 URL。
  //   搜索曾经是全站唯一会 pushState 的地方：边打边搜时每个字符都改 URL，
  //   若留着 pushState，后退键要按几十次才能离开搜索页。
  //   现在 router.js 统一改成"全程 replaceState"，这里不再需要区分 replace ——
  //   传参保留仅为兼容调用点，不再影响行为。
  const replace = !!(opts && opts.replace);
  try {
    doSearchInner();
  } finally {
    if (typeof syncRoute === 'function') syncRoute(replace);
  }
}

function doSearchInner() {
  const input = document.getElementById('searchInput');
  if (!input) return;

  // ★ 从分类视图进搜索前，先把当前真实展开态拍进记忆（含 autoExpand 开出来的系列）。
  //   否则搜索结果点回同分类时，只能按旧记忆恢复，用户刚展开的其它系列会消失。
  if (typeof currentView !== 'undefined' && currentView === VIEW.CATEGORY
      && typeof snapshotExpandMemory === 'function' && typeof getCategoryScope === 'function') {
    try { snapshotExpandMemory(getCategoryScope()); } catch (e) { }
  }

  const rawKeyword = input.value.trim();

  if (currentMode === MODE.ARTICLES) {
    articleSearchKeyword = rawKeyword;
    renderArticleList();
    return;
  }

  saveFullState();

  const typeSelect = document.getElementById('searchType');
  const type = typeSelect ? typeSelect.value : SEARCH_TYPE.ALL;
  currentSearchKeyword = rawKeyword;
  currentSearchType = type;
  currentView = VIEW.SEARCH;
  switchToCurrentContainer();
  performSearchAndRender(rawKeyword, type);
}

// 边打边搜的 input 事件处理器。
// ★ 必须是具名函数而不是内联箭头：各板块切换时要用 removeEventListener 把它摘掉，
//   匿名函数摘不掉（原代码传的就是 doSearch 本身，这里保持同样的可摘除性）。
function onSearchInput() {
  doSearch({ replace: true });
}

function resetSearch() {
  // ★ try/finally 收口写 URL
  try {
    resetSearchInner();
  } finally {
    if (typeof syncRoute === 'function') syncRoute(true);
  }
}

function resetSearchInner() {
  const input = document.getElementById('searchInput');
  if (!input) return;

  input.value = '';
  input.focus();

  if (currentMode === MODE.ARTICLES) {
    articleSearchKeyword = '';
    renderArticleList();
    return;
  }

  if (currentView === VIEW.SEARCH) {
    backFromSearch();
    return;
  }

  currentSearchKeyword = '';
  updateSearchUIForMode();
}

function toggleSearchMode() {
  if (currentMode === MODE.ARTICLES) {
    if (typeof toggleArticleSearchMode === 'function') {
      toggleArticleSearchMode();
    }
    return;
  }
  if (currentMode !== MODE.NOTES && currentMode !== MODE.COINS) return;

  const current = modeStates[currentMode].searchMode;
  const newMode = current === SEARCH_MODE.CLICK ? SEARCH_MODE.REALTIME : SEARCH_MODE.CLICK;
  modeStates[currentMode].searchMode = newMode;

  const toggle = document.getElementById('modeToggle');
  const tip = document.getElementById('searchTip');
  const toggleChar = newMode === SEARCH_MODE.CLICK ? '□' : '■';
  if (toggle) toggle.textContent = toggleChar;
  // 与 updateSearchUIForMode 保持同一套对齐结构
  if (tip) tip.textContent = `现在是「${newMode === SEARCH_MODE.CLICK ? '点击搜索' : '实时搜索'}」（${newMode === SEARCH_MODE.CLICK ? '打完回车' : '边打边搜'}），点“${newMode === SEARCH_MODE.CLICK ? '□' : '■'}”能换成「${newMode === SEARCH_MODE.CLICK ? '实时搜索' : '点击搜索'}」`;

  const input = document.getElementById('searchInput');
  if (input) {
    input.removeEventListener('input', onSearchInput);
    if (newMode === SEARCH_MODE.REALTIME) {
      input.addEventListener('input', onSearchInput);
    }
  }
}

// ★ 这里原来有一张 key → 中文 label 的反向表（ensureDetailFieldLabels / detailFieldLabels），
//   唯一用途是让"评级机构"模式支持按中文字段名搜索（如输入"评级公司"）。
//   但 label 是**字段名**而不是字段值，匹配它等于"输入字段名 → 所有带该字段的条目
//   全部命中"（实测"评级分数"/"评级公司"各返回 339 件），把按字段搜索变成了浏览全部，
//   是反直觉的。字段名已经由搜索框旁边的下拉选项承担，所以整张表和它的构建函数一起删掉。

// ★「全字段搜索」= 数据文件在 detailFields 里声明的**全部字段**，
//   而不是只搜固定的那 7 个。各板块字段差异很大（纸币有 issueDate / withdrawnDate /
//   wmk / print / signature1 / signature2 / depositOnlyDate，硬币有 country / mint /
//   material / diameter / weight / edge / design / gradingCompany / grade / mintage），
//   原来写死 7 个字段让"全字段"名不副实（审查报告 B4）。
// ★ 图片字段不参与"全字段搜索"：img1/img2 的值是完整图片 URL，
//   并入后搜 "jpg" / "tong-xiangjie" 会把几乎全部条目命中，纯属噪声（实测 347 条）。
//   判定用 /^img/i 而不是写死 img1/img2，这样 yearImg / 未来新增的 imgN 也一起排除。
//   注意：remark 里偶尔含真实链接（如知乎考证链接），那是**正文内容**，保留可搜是正确的。
const SEARCH_IMAGE_KEY_RE = /^img/i;

function isSearchableField(key) {
  if (SEARCH_IMAGE_KEY_RE.test(key)) return false;
  if (key === 'readme' || key === 'detailFields' || key === 'author') return false;
  return true;
}

// ★ extraText：集合名/分类名这类**元数据**，由调用方按"当前 mode 的分类树"算好传进来。
//   为什么不在这里取：这一个函数被"全字段匹配"和"归一化匹配"各调一次，
//   而分类树查找是 O(树)，放在这里会被每条副本重复算一遍（上千条就是上千次）。
//   为什么必须带上它：搜索原来只看 series/copy 的字段，于是**侧边栏上明明写着的
//   分类名反而搜不到** —— 硬币板块搜"流通币""金银币"得 0 件（用户报的问题），
//   而"纪念币"能搜到只是因为碰巧有藏品的正文里出现了这三个字。
//   代价是"搜某个分类名"会返回该分类下的全部藏品 —— 这正是用户的预期行为。
function collectSearchFields(copy, series, variety, extraText) {
  const parts = [series.seriesName];
  if (variety) parts.push(variety.varietyName);
  if (extraText) parts.push(extraText);
  for (const [k, v] of Object.entries(copy)) {
    if (!isSearchableField(k)) continue;
    if (v === null || v === undefined || v === '') continue;
    const t = typeof v;
    // 只取标量；数组/对象（author、detailFields 等）跳过
    if (t !== 'string' && t !== 'number' && t !== 'boolean') continue;
    parts.push(String(v));
  }
  return parts;
}

// 一次搜索只算一次的关键词形态（避免逐条副本重复归一化）
function makeSearchPlan(keyword, type) {
  const kw = (keyword === null || keyword === undefined) ? '' : String(keyword);
  return {
    keyword: keyword,
    // ★ 下面三个形态是"统一比较口径"的关键。
    //   以前各字段分支写的是 String(字段).toLowerCase().includes(keyword) —— 只把
    //   **字段**转小写、关键词原样比较，于是大写输入在字段模式下必然 0 件：
    //   实测「KP04057」冠字号 0 件 /「kp04057」1 件，「ACG」评级机构 0 件 /
    //   「acg」316 件，「MS67」0 件 /「ms67」4 件。而同一串在"全字段"下却能命中
    //   （那里有 normalizeForSearch 兜底），用户极易误判成"我没有这张"。
    lower: kw.toLowerCase(),                 // 原样小写（旧行为的兜底）
    normKw: normalizeForSearch(kw),          // NFKC + 去空白 + 小写（字段模式用，不剥前缀）
    norm: normalizeForSearch(stripCatalogPrefix(kw))  // 剥目录前缀（目录编号模式用）
  };
}

// 字段值是否命中关键词。
// ★ 两边都过 normalizeForSearch（NFKC 全角→半角、去掉所有空白、转小写），
//   与"全字段""目录编号"完全同口径 —— 这就是"同一串字符换个搜索类型就查无此物"的正解。
//   再保留一层原样小写包含做兜底，保证不回归旧行为。
function fieldMatches(value, plan) {
  const s = (value === null || value === undefined) ? '' : String(value);
  if (!s) return false;
  if (plan.normKw && normalizeForSearch(s).includes(plan.normKw)) return true;
  return !!plan.lower && s.toLowerCase().includes(plan.lower);
}

// metaText：当前 mode 下这一条所属的"分类名 / 上级分类名"（见 collectSearchFields 的注释）。
//   只参与"全字段"匹配 —— 其它几种搜索类型语义明确（按系列名/版别/年份/评级机构/目录号），
//   把分类名并进去会让"按年份搜"这种精确搜索也命中整片分类，属于改错。
function matchEntry(copy, series, variety, plan, type, isEmpty, metaText) {
  if (isEmpty) return true;

  switch (type) {
    case SEARCH_TYPE.ALL: {
      const joined = collectSearchFields(copy, series, variety, metaText).join(' ');
      const lower = joined.toLowerCase();
      if (lower.includes(plan.lower)) return true;
      // 支持目录编号的前缀/空格差异，以及全角输入
      if (plan.norm) {
        if (lower.includes(plan.norm)) return true;
        if (normalizeForSearch(joined).includes(plan.norm)) return true;
      }
      // ★ 刻意不把 detailFields 的中文 label 并入全字段匹配：
      //   label 是**字段名**不是字段值，并入后输入"评级分数"会把所有条目都命中，
      //   反而把"全字段"变成"全部命中"。按字段名搜由上方的下拉选项负责。
      return false;
    }

    case SEARCH_TYPE.NAME:
      return fieldMatches(series.seriesName, plan) ||
             (variety ? fieldMatches(variety.varietyName, plan) : false);

    case SEARCH_TYPE.VERSION:
      return fieldMatches(copy.version, plan);

    case SEARCH_TYPE.YEAR:
      return fieldMatches(copy.year, plan);

    case SEARCH_TYPE.AGENCY:
      // "评级机构"既可能是公司名（硬币 gradingCompany），也可能是分数（纸币 condition）
      // ★ 不再匹配 detailFields 的中文**标签**（原来输入"评级分数"/"评级公司"会把
      //   所有带该字段的条目全部命中，实测 339 件，即"按字段名搜索 = 全命中"）：
      //   label 是字段名而不是字段值，匹配它等于把"按字段搜索"变成"浏览全部"，
      //   是反直觉的。字段名由下拉选项本身承担，不需要再当关键词。
      return fieldMatches(copy.condition, plan) ||
             fieldMatches(copy.grade, plan) ||
             fieldMatches(copy.gradingCompany, plan);

    case SEARCH_TYPE.KRAUSE: {
      const raw = String(copy.catalogNumber || copy.krause || '');
      const formatted = formatCatalogNumber(raw);
      // ① 原样包含（与旧行为一致，保证不回归）
      if (raw.toLowerCase().includes(plan.lower) || formatted.toLowerCase().includes(plan.lower)) return true;
      // ② 前缀/空白/全角无关：'KM#130'、'km# 130'、'ＫＭ＃130' 互相都能命中
      //    （此前只认 'Pick# ' 这一种写法，KM#/SUN# 一律搜不到 —— 审查报告 B3）
      if (!plan.norm) return false;
      const normRaw = normalizeForSearch(raw);
      const normFmt = normalizeForSearch(formatted);
      if (normRaw.includes(plan.norm) || normFmt.includes(plan.norm)) return true;
      // ③ 关键词自带前缀时（如输入 "KM#130"），用原始关键词再试一次：
      //    plan.norm 已被 stripCatalogPrefix 剥过，单独比较原始形态能覆盖更多写法
      const normKw = plan.normKw;
      return !!normKw && (normRaw.includes(normKw) || normFmt.includes(normKw));
    }

    case SEARCH_TYPE.COPYID: {
      // ★ 评级证书编号（copyId，detailFields 里的 label 正是"评级证书编号"）
      const id = String(copy.copyId || '');
      if (!id) return false;
      return fieldMatches(id, plan);
    }
  }
  return false;
}

function getActualKeyword(inputValue, searchType) {
  // ★ 前缀剥除统一交给 stripCatalogPrefix()：它同时处理 Pick# / KM# / SUN# / Krause
  //   以及全角与空格（原来只认硬编码的 'Pick# ' 一种写法）。
  if (searchType === SEARCH_TYPE.KRAUSE) {
    return stripCatalogPrefix(inputValue).trim();
  }
  return inputValue.trim();
}

function navigateToCopy(dataKey, si, vi, ci, hasVarieties) {
  // ★ try/finally 收口写 URL：跳转完成后把当前位置同步到地址栏。
  //   注意 syncRoute 只用 replaceState（不新增历史记录），传参已不影响行为 ——
  //   见 router.js 顶部「历史记录策略」。
  try {
    navigateToCopyInner(dataKey, si, vi, ci, hasVarieties);
  } finally {
    if (typeof syncRoute === 'function') syncRoute();
  }
}

function navigateToCopyInner(dataKey, si, vi, ci, hasVarieties) {
  const tree = getCategoryTree();

  // 找到这个 dataKey 属于哪个分类（带子分类的优先匹配子项）
  let targetCat = null, targetSub = null;
  for (const cat of tree) {
    if (cat.children) {
      const sub = cat.children.find(s => s.dataKey === dataKey);
      if (sub) { targetCat = cat; targetSub = sub; break; }
    } else if (cat.dataKey === dataKey) {
      targetCat = cat; targetSub = null; break;
    }
  }
  if (!targetCat) return;

  currentCategoryId = targetCat.id;
  currentSubId = targetSub ? targetSub.id : null;
  currentView = VIEW.CATEGORY;
  switchToCurrentContainer();
  renderSidebar();
  renderCurrentCategory();

  // 展开并滚动到目标条目。
  // ★ 这段逻辑原本在这里重复写了两份（一个 dataKey 在子分类下 / 在顶层分类下各一份），
  //   现在统一复用 router.js 的 revealCopyInCategory()：深链接与"从搜索结果跳过来"
  //   共用同一套 DOM 约定（body-series-<si> / list-v-<si>-<vi> / copies-series-<si>），
  //   以后改 id 规则只需要改一处。
  if (typeof revealCopyInCategory === 'function') {
    revealCopyInCategory({
      sIdx: si,
      vIdx: (hasVarieties && vi !== null && vi !== undefined) ? vi : undefined,
      cIdx: (ci === null || ci === undefined) ? undefined : ci
    }).catch(function () { /* 展开失败不影响已完成的跳转 */ });
  }
}

function backFromSearch() {
  // ★ 收口写 URL（离开搜索视图 → 回到概览或分类）
  try {
    backFromSearchInner();
  } finally {
    if (typeof syncRoute === 'function') syncRoute();
  }
}

function backFromSearchInner() {
  saveFullState();
  prevSearchResults = null;
  prevSearchKeyword = '';
  isFirstSearch = true;

  const prevCategoryId = currentCategoryId;
  currentView = prevCategoryId ? VIEW.CATEGORY : VIEW.OVERVIEW;
  switchToCurrentContainer();
  currentSearchKeyword = '';
  const input = document.getElementById('searchInput');
  if (input) input.value = '';

  if (currentView === VIEW.OVERVIEW) {
    renderOverview();
  } else {
    renderCurrentCategory();
    const saved = modeStates[currentMode];
    if (saved && (saved.expandedSeries?.length > 0 || saved.expandedVarieties?.length > 0)) {
      setTimeout(() => {
        restoreExpandedStates({
          expandedSeries: saved.expandedSeries || [],
          expandedVarieties: saved.expandedVarieties || []
        });
      }, 100);
    }
  }
  updateSearchUIForMode();
}