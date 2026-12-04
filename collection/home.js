// home.js —— 站点的"封面页"（空 hash 时的默认视图）
// ============================================================
// 用户口径（2026-12）：
//   · 主页**不承担导航**：不列专题入口、不含深链接，只有底部一个「进入档案」；
//   · 中间是"精品展示"：五格覆盖式轮播（中间大、两侧叠在后面），停留 5s 自动前进，另有 ‹ › 手动切换；
//   · 精品来自 `collection/featured.js` 的 copyId 数组（顺序即展示顺序，不够五张就循环补齐）；
//   · 图注只有**一行**：分类 / 年份 / 机构 / 系列名 / 品种（去掉品种名开头重复的年份）；
//   · 所有 tab 点第二下回到主页；从主页点回板块时回到上次位置。
//
// ★ 轮播的实现要点（踩过坑）：
//   每一张图是**独立节点**，前进时只改各自的 transform/height/opacity —— 绝不重写 innerHTML。
//   之前那版每次前进都把五格内容重排版，图在槽位里被"换掉"、高度同时过渡，
//   看起来就是"图在变形"（用户原话：动画很丑、很诡异）。
//
// ★ 地址栏约定：主页 = 没有 hash。进主页只 replaceState，并在主页期间让 syncRoute 闭嘴。
(function () {
    'use strict';

    var STYLE_ID = 'dsh-home-style';
    var HOME_KEY = 'home';
    var LS_PREFIX = 'dsh:last-route:';
    var DWELL = 5000;
    var MOVE = 620;

    // ---------- 样式 ----------
    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var css = [
            '.home-wrap{max-width:760px;margin:0 auto;padding:clamp(40px,8vh,92px) 28px 64px;}',
            '.home-brand{font-family:var(--serif,Georgia,"Songti SC",serif);font-size:clamp(26px,3vw,36px);',
            'letter-spacing:.26em;line-height:1.2;margin:0;color:var(--text,#f4f4f7);}',
            '.home-rule{width:28px;height:1px;background:var(--border,rgba(255,255,255,.25));margin:20px 0 0;}',
            /* 舞台 */
            /* 舞台：比文字栏更宽（整幅出血），否则 ±2 那两张会被裁掉、只剩三张
               —— 用户 2026-12："现在只显示出来3个？是不是裁断了" */
            '.home-stage{position:relative;height:clamp(220px,32vh,320px);',
            'width:min(1120px,98vw);margin:clamp(34px,6vh,64px) 0 0 50%;transform:translateX(-50%);overflow:hidden;}',
            '.home-slot{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);',
            'transform-origin:center center;pointer-events:none;',
            'transition:transform ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1),height ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1),',
            'opacity ' + MOVE + 'ms ease,filter ' + MOVE + 'ms ease;}',
            '.home-slot img{display:block;height:100%;width:auto;max-width:none;object-fit:contain;}',
            '.home-slot.is-center{pointer-events:auto;cursor:zoom-in;}',
            '.home-ph{height:100%;width:200px;display:flex;align-items:center;justify-content:center;',
            'border:1px dashed var(--border,rgba(255,255,255,.28));border-radius:2px;',
            'font-size:11px;letter-spacing:.12em;color:var(--text-secondary,#9aa0a6);text-align:center;padding:8px;}',
            /* 左右切换（‹ ›）：只有字，不要底色、不要圆框 */
            '.home-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:9;border:0;background:none;',
            'padding:14px 10px;cursor:pointer;font-family:var(--serif,Georgia,serif);font-size:30px;line-height:1;',
            'color:var(--text,#f4f4f7);opacity:.5;transition:opacity .2s ease,transform .2s ease;}',
            '.home-nav:hover{opacity:1;}',
            '.home-prev{left:4px;}',
            '.home-next{right:4px;}',
            /* 图注：一行 */
            '.home-cap{margin:22px 0 0;text-align:center;font-family:var(--serif,Georgia,"Songti SC",serif);',
            'font-size:13.5px;line-height:1.85;letter-spacing:.02em;color:var(--text,#f4f4f7);',
            'font-variant-numeric:tabular-nums;min-height:26px;}',
            /* 底部唯一入口 */
            '.home-foot{margin:clamp(34px,6vh,60px) 0 0;font-size:12px;letter-spacing:.08em;}',
            '.home-enter{color:var(--text,#f4f4f7);text-decoration:none;',
            'border-bottom:1px solid var(--border,rgba(255,255,255,.28));padding-bottom:2px;',
            'transition:border-color .2s ease;}',
            '.home-enter:hover{border-color:var(--text,#f4f4f7);}',
            '.home-enter span{opacity:.35;margin-left:6px;display:inline-block;transition:opacity .2s ease,transform .2s ease;}',
            '.home-enter:hover span{opacity:1;transform:translateX(2px);}',
            // ★ 主页不显示任何"站点框架"（用户 2026-12："侧边栏和上面的那个东西都不应该有"）：
            //   顶部搜索条（含搜索框与提示行）、侧边栏、侧栏折叠按钮一律隐藏，主页就是一整幅封面。
            //   回板块靠底部的 tab 栏（点两下回主页 / 点一下进上次位置）。
            'body.dsh-home-active .top-search-container{display:none;}',
            'body.dsh-home-active .sidebar{display:none;}',
            'body.dsh-home-active .sidebar-toggle{display:none;}',
            '@media (max-width:760px){.home-wrap{padding:34px 20px 52px;}.home-prev{left:-2px;}.home-next{right:-2px;}}',
            '@media (prefers-reduced-motion: reduce){.home-slot{transition:none;}}'
        ].join('');
        var s = document.createElement('style');
        s.id = STYLE_ID; s.textContent = css;
        document.head.appendChild(s);
    }

    // ---------- 数据：copyId → 藏品（含分类名 / 品种名） ----------
    // 分类名取"该 dataKey 在分类树里所属的**顶层**板块名"（例：民国纸币），与侧栏一致。
    function catLabels() {
        var map = {};
        var walk = function (nodes, top) {
            if (!nodes) return;
            for (var i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                var t = top || n.name || '';
                if (n.dataFile) {
                    var base = String(n.dataFile).split('/').pop().replace(/\.js$/i, '');
                    if (!map[base]) map[base] = t;
                }
                // ★ 分类树里 dataKey 与文件名不是一个口径（例：dataKey 'commemorativeData' ↔ 文件 commemorative.js），
                //   而 DATA_MAP 是按 dataKey 索引的 ⇒ 两种键都登记一份，查的时候才不会落空。
                if (n.dataKey && !map[n.dataKey]) map[n.dataKey] = t;
                if (n.children) walk(n.children, t);
            }
        };
        try { if (typeof categoryTree !== 'undefined' && categoryTree) walk(categoryTree, ''); } catch (e) { }
        try { if (typeof coinCategoryTree !== 'undefined' && coinCategoryTree) walk(coinCategoryTree, ''); } catch (e) { }
        return map;
    }

    function buildIndex() {
        var idx = {};
        var labels = catLabels();
        var maps = [[window.DATA_MAP, 'notes'], [window.COIN_DATA_MAP, 'coins'], [window.FUN_DATA_MAP, 'fun']];
        for (var m = 0; m < maps.length; m++) {
            var map = maps[m][0], type = maps[m][1];
            if (!map) continue;
            for (var key in map) {
                var data = map[key];
                if (!data || !data.series) continue;
                var cat = labels[key] || '';
                for (var i = 0; i < data.series.length; i++) {
                    var series = data.series[i];
                    var groups = series.varieties
                        ? series.varieties.map(function (v) { return { list: v.copies || [], varietyName: v.varietyName || '' }; })
                        : [{ list: series.copies || [], varietyName: '' }];
                    for (var g = 0; g < groups.length; g++) {
                        for (var c = 0; c < groups[g].list.length; c++) {
                            var copy = groups[g].list[c];
                            if (!copy || copy.copyId == null) continue;
                            var idk = String(copy.copyId);
                            if (!idx[idk]) {
                                idx[idk] = {
                                    copy: copy, cat: cat, type: type, dataKey: key,
                                    seriesName: series.seriesName || '',
                                    varietyName: groups[g].varietyName || ''
                                };
                            }
                        }
                    }
                }
            }
        }
        return idx;
    }

    // 图注：一行 —— 分类 / 年份 / 机构 / 系列名 / 品种（去掉品种名开头重复的年份）
    // 例：民国纸币 1921年 震义银行 中华民国十年（1921年） 美钞版 兑换券 1元 知春亭
    function captionOf(it) {
        if (!it) return '';
        var cp = it.copy || {};
        var parts = [];
        if (it.cat) parts.push(it.cat);
        var y = parseInt(String(cp.year || '').replace(/[^0-9]/g, ''), 10);
        // ★ 口径统一（用户 2026-12）：**总是**在分类后写「N年」，同时把系列名开头重复的年份去掉。
        //   不能"有的补、有的不补"，否则同一行里一会儿有年份一会儿没有，看起来不统一。
        if (y > 1000) parts.push(y + '年');
        if (cp.bank) parts.push(String(cp.bank));
        var sn = String(it.seriesName || '').replace(/^\s*\d{3,4}\s*年\s*/, '');
        if (sn) parts.push(sn);
        var vn = String(it.varietyName || '').replace(/^\s*\d{3,4}\s*年\s*/, '').trim();
        if (vn) parts.push(vn);
        return parts.filter(Boolean).join(' ');
    }

    // ---------- 轮播 ----------
    // ★ state.dir：当前"自动前进"的方向。点过 ‹ 之后就默认往左走（用户 2026-12），
    //   点 › 再恢复往右；只存在内存里，刷新即复位（用户明确要求"刷新后失效"）。
    var state = { ring: [], pos: 0, timer: 0, hovering: false, dir: 1 };

    function buildRing(idx) {
        var ids = (window.FEATURED_COPY_IDS || []).slice();
        var picked = [];
        for (var i = 0; i < ids.length; i++) {
            var hit = idx[String(ids[i])];
            if (hit) picked.push(hit);            // 取不到的 id 静默跳过
        }
        if (!picked.length) return [];
        // ★ 不够五张就循环补齐（用户口径："循环重复吧"）—— 补出来的是**独立节点**，
        //   所以每张图仍然只是"挪位置"，不会出现同一槽位换图的形变。
        var ring = [];
        var guard = 0;
        while (ring.length < 5 && guard++ < 50) {
            for (var k = 0; k < picked.length && ring.length < 5; k++) ring.push(picked[k]);
            if (picked.length === 0) break;
        }
        return ring;
    }

    function slotHtml(it, i) {
        var img = it && it.copy ? (it.copy.img1 || it.copy.img2 || '') : '';
        var body = img ? '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async">'
            : '<div class="home-ph">暂无图片</div>';
        return '<div class="home-slot" data-i="' + i + '"' + (img ? ' data-img="' + esc(img) + '" data-img2="' + esc(it.copy.img2 || img) + '"' : '') + '>'
            + body + '</div>';
    }

    // 环形距离：把 i-pos 折成 [-L/2, L/2)，这样前进时每张图只是各自挪一格
    function offsetOf(i) {
        var L = state.ring.length;
        if (!L) return 99;
        var d = (i - state.pos) % L;
        if (d < 0) d += L;
        if (d > L / 2) d -= L;
        return d;
    }

    function layout() {
        var stage = document.querySelector('.home-stage');
        if (!stage) return;
        var H = stage.clientHeight || 240;
        var slots = [].slice.call(document.querySelectorAll('.home-slot'));
        var center = null;
        for (var i = 0; i < slots.length; i++) if (offsetOf(i) === 0) center = slots[i];
        var cw = center ? center.getBoundingClientRect().width : 0;
        if (!cw) cw = H * 1.4;

        for (var j = 0; j < slots.length; j++) {
            var k = offsetOf(j);
            var abs = Math.abs(k);
            var visible = abs <= 2;
            var sc = abs === 0 ? 1 : (abs === 1 ? 0.78 : 0.6);
            slots[j].style.height = Math.round(H * sc) + 'px';
            var dx = abs === 0 ? 0 : Math.round(cw * (abs === 1 ? 0.58 : 0.98));
            slots[j].style.transform = 'translate(-50%,-50%) translateX(' + (k < 0 ? -dx : dx) + 'px)';
            slots[j].style.zIndex = String(5 - abs);
            slots[j].style.opacity = visible ? (abs === 0 ? '1' : (abs === 1 ? '0.9' : '0.7')) : '0';
            slots[j].style.filter = abs === 0 ? 'none' : ('brightness(' + (abs === 1 ? 0.82 : 0.62) + ')');
            slots[j].classList.toggle('is-center', abs === 0);
        }
        var cap = document.querySelector('.home-cap');
        if (cap) {
            var cur = state.ring[state.pos];
            cap.textContent = captionOf(cur);
        }
    }

    function step(dir) {
        var L = state.ring.length;
        if (!L) return;
        state.pos = ((state.pos + dir) % L + L) % L;
        layout();
    }

    function startTimer() {
        stopTimer();
        state.timer = setInterval(function () {
            if (state.hovering || document.hidden) return;
            step(state.dir);          // 方向由最近一次手动切换决定
        }, DWELL);
    }
    function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = 0; } }

    // ---------- 渲染 ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function render() {
        ensureStyle();
        state.ring = buildRing(buildIndex());
        state.pos = 0;

        var slots = '';
        if (state.ring.length) {
            for (var i = 0; i < state.ring.length; i++) slots += slotHtml(state.ring[i], i);
        } else {
            slots = '<div class="home-slot" data-i="0"><div class="home-ph">精品展示：请在 featured.js 里填入 copyId</div></div>';
        }

        var html = ''
            + '<div class="home-wrap">'
            + '<h1 class="home-brand">铜の币纪主站</h1>'
            + '<div class="home-rule"></div>'
            + '<div class="home-stage">' + slots
            + '<button class="home-nav home-prev" type="button" aria-label="上一张">‹</button>'
            + '<button class="home-nav home-next" type="button" aria-label="下一张">›</button>'
            + '</div>'
            + '<div class="home-cap"></div>'
            + '<div class="home-foot"><a class="home-enter" href="javascript:void(0)" data-home-enter="1">进入档案<span>→</span></a></div>'
            + '</div>';

        var host = document.createElement('div');
        host.className = 'home-view';
        host.innerHTML = html;
        return host;
    }

    // ---------- 进 / 出主页 ----------
    var active = false;

    function container() {
        if (typeof ensureViewContainer !== 'function' || typeof switchViewContainer !== 'function') return null;
        return ensureViewContainer(HOME_KEY);
    }

    function enter() {
        var el = container();
        if (!el) return false;
        ensureStyle();
        el.innerHTML = '';
        el.appendChild(render());
        active = true;
        window.__homeActive = true;
        document.body.classList.add('dsh-home-active');
        // ★ 主页上**不允许任何 tab 处于选中态**（用户 2026-12："不要默认高亮选中纸币 —— 做一个主页出来
        //   就是避开这个的"）。启动流程里会先按默认模式给纸币加上 .active，这里统一摘掉。
        try {
            var tabs = document.querySelectorAll('.tab-item.active');
            for (var ti = 0; ti < tabs.length; ti++) tabs[ti].classList.remove('active');
        } catch (e) { }
        switchViewContainer(HOME_KEY);
        try { history.replaceState({ route: '' }, '', location.pathname + location.search); } catch (e) { }

        var stage = el.querySelector('.home-stage');
        if (stage) {
            stage.addEventListener('mouseenter', function () { state.hovering = true; });
            stage.addEventListener('mouseleave', function () { state.hovering = false; });
            stage.addEventListener('click', function (e) {
                var t = e.target;
                if (t.closest && t.closest('.home-nav')) return;          // 按钮自己处理
                var slot = t.closest ? t.closest('.home-slot') : null;
                if (!slot || !slot.classList.contains('is-center')) return;
                var img = slot.getAttribute('data-img');
                // ★ 只给**正面**：封面是陈列，不是查阅。传第二张会让大图弹窗出现翻面箭头，
                //   既与轮播自己的 ‹ › 语义打架，也破坏"一物一视"的观感（用户 2026-12 的口径）。
                if (img && typeof openModal === 'function') openModal(img);
            });
        }
        var prev = el.querySelector('.home-prev'), next = el.querySelector('.home-next');
        if (prev) prev.addEventListener('click', function (e) { e.stopPropagation(); state.dir = -1; step(-1); startTimer(); });
        if (next) next.addEventListener('click', function (e) { e.stopPropagation(); state.dir = 1; step(1); startTimer(); });
        var btn = el.querySelector('[data-home-enter]');
        if (btn) btn.addEventListener('click', function () { leave('notes'); });

        layout();                 // 先按窗口高度定一次尺寸
        requestAnimationFrame(layout);   // 布局落地后再对一次（图片尺寸依赖容器高度）
        startTimer();
        return true;
    }

    function exit() {
        active = false;
        window.__homeActive = false;
        document.body.classList.remove('dsh-home-active');
        stopTimer();
    }

    function leave(target) {
        if (!active) return false;
        var mode = target === 'coins' ? 'coins' : (target === 'notes' ? 'notes' : null);
        if (!mode) { exit(); return false; }
        exit();
        var remembered = null;
        try { remembered = localStorage.getItem(LS_PREFIX + mode); } catch (e) { }
        if (remembered && typeof applyRoute === 'function') {
            applyRoute('#' + remembered).catch(function () { });
            return true;
        }
        return false;   // 没有记忆 ⇒ 交给原本的 tab 逻辑（进概览）
    }

    function remember(route) {
        try {
            var seg = String(route || '').split('/');
            var mode = seg[0] === 'coins' ? 'coins' : (seg[0] === 'notes' ? 'notes' : null);
            if (!mode || active) return;
            localStorage.setItem(LS_PREFIX + mode, route);
        } catch (e) { }
    }

    window.dshHome = {
        get isActive() { return active; },
        enter: enter,
        exit: exit,
        leave: leave,
        remember: remember
    };
})();
