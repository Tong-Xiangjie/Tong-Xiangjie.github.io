// home.js —— 站点的"封面页"（空 hash 时的默认视图）
// ============================================================
// 用户口径（2026-12）：
//   · 主页**不承担导航**：不列专题入口、不含任何深链接，只有一个「进入档案」；
//   · 中间是"精品展示"：五格覆盖式轮播（中间大、两侧叠在后面），每张停留 5s 自动前进；
//   · 精品就来自 `collection/featured.js` 里的 copyId 数组（顺序即展示顺序，不够就循环补齐）；
//   · 再下面三栏"一页数据"（年代跨度 / 评级构成 / 来源），全部从已录入的数据现算；
//   · 所有 tab 点第二下回到主页；从主页点回板块时**回到上次位置**。
//
// 为什么单独建一个视图容器：站里各板块都是 `switchViewContainer(key)` 切出来的独立滚动容器
// （core.js 的 ensureViewContainer），主页沿用同一套，滚动、宽度、主题都不必另写。
//
// ★ 地址栏约定：主页 = **没有 hash**。进主页只 replaceState（不新增历史），
//   并在 homeActive 期间让 router 的 syncRoute 闭嘴（否则它会立刻把 #notes 写回去）。
(function () {
    'use strict';

    var STYLE_ID = 'dsh-home-style';
    var HOME_KEY = 'home';
    var LS_PREFIX = 'dsh:last-route:';
    var DWELL = 5000;          // 每张停留
    var MOVE = 650;            // 平移时长（与 CSS 过渡一致）

    // ---------- 样式 ----------
    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var css = [
            /* 整体：单列、贴顶、宽 720 */
            '.home-wrap{max-width:720px;margin:0 auto;padding:clamp(40px,8vh,96px) 28px 72px;font-family:inherit;}',
            /* 抬头 */
            '.home-brand{font-family:var(--serif,Georgia,"Songti SC",serif);font-size:clamp(26px,3vw,36px);',
            'letter-spacing:.26em;line-height:1.2;margin:0 0 14px;color:var(--text,#f4f4f7);}',
            '.home-sub{font-size:12px;letter-spacing:.18em;color:var(--text-secondary,#9aa0a6);margin:0 0 6px;}',
            '.home-rule{width:28px;height:1px;background:var(--border,rgba(255,255,255,.25));margin:18px 0 0;}',
            '.home-fact{font-size:12px;letter-spacing:.08em;color:var(--text-secondary,#9aa0a6);margin:16px 0 0;',
            'font-variant-numeric:tabular-nums;}',
            /* 轮播 */
            '.home-stage{position:relative;height:clamp(210px,30vh,300px);margin:clamp(36px,7vh,72px) 0 0;',
            'overflow:hidden;}',
            // ★ 槽位：绝对定位在舞台中心，**高度由 JS 给像素**（不用 transform:scale ——
            //   百分比位移是相对元素自身宽度的，五格宽窄不同，用百分比算必然错位）。
            '.home-slot{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);transform-origin:center center;',
            'transition:transform ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1),opacity ' + MOVE + 'ms ease,filter ' + MOVE + 'ms ease,height ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1);',
            'will-change:transform,height,opacity;}',
            '.home-slot img{display:block;height:100%;width:auto;max-width:none;object-fit:contain;}',
            /* 占位（没有图时） */
            '.home-ph{height:100%;width:200px;display:flex;align-items:center;justify-content:center;',
            'border:1px dashed var(--border,rgba(255,255,255,.28));border-radius:2px;',
            'font-size:11px;letter-spacing:.12em;color:var(--text-secondary,#9aa0a6);text-align:center;padding:8px;}',
            /* 中间那张的信息（正常文档流，紧跟舞台下方） */
            '.home-cap{margin:24px 0 0;text-align:center;}',
            '.home-cap-1{font-family:var(--serif,Georgia,"Songti SC",serif);font-size:15px;letter-spacing:.04em;',
            'color:var(--text,#f4f4f7);}',
            '.home-cap-2{font-size:11px;letter-spacing:.08em;color:var(--text-secondary,#9aa0a6);margin-top:5px;',
            'font-variant-numeric:tabular-nums;}',
            /* 三栏数据 */
            '.home-figs{display:flex;gap:0;margin:clamp(34px,6vh,64px) 0 0;border-top:1px solid var(--border,rgba(255,255,255,.14));}',
            '.home-fig{flex:1 1 0;padding:16px 14px 4px;border-left:1px solid var(--border,rgba(255,255,255,.14));}',
            '.home-fig:first-child{border-left:0;padding-left:0;}',
            '.home-fig dt{font-size:10.5px;letter-spacing:.16em;color:var(--text-secondary,#9aa0a6);margin:0 0 7px;}',
            '.home-fig dd{margin:0;font-size:13px;line-height:1.7;color:var(--text,#f4f4f7);letter-spacing:.02em;',
            'font-variant-numeric:tabular-nums;}',
            '.home-fig dd em{font-style:normal;color:var(--text-secondary,#9aa0a6);font-size:11.5px;}',
            /* 底部唯一入口 */
            '.home-foot{margin:clamp(40px,7vh,72px) 0 0;display:flex;align-items:baseline;justify-content:space-between;',
            'font-size:12px;letter-spacing:.08em;color:var(--text-secondary,#9aa0a6);}',
            '.home-enter{color:var(--text,#f4f4f7);text-decoration:none;border-bottom:1px solid var(--border,rgba(255,255,255,.28));',
            'padding-bottom:2px;transition:border-color .2s ease,opacity .2s ease;}',
            '.home-enter:hover{border-color:var(--text,#f4f4f7);}',
            '.home-enter span{opacity:.35;margin-left:6px;transition:opacity .2s ease,transform .2s ease;display:inline-block;}',
            '.home-enter:hover span{opacity:1;transform:translateX(2px);}',
            // ★ 主页不显示侧边栏（用户 2026-12："为什么主页还会有其他 tab 的侧边栏，这很诡异"）：
            //   主页是封面，只需要底部的 tab 栏；侧栏那串分类属于上一个板块，留在主页上会让人以为还在那里。
            'body.dsh-home-active .sidebar{display:none;}',
            /* 窄屏：只留中间一张 */
            '@media (max-width:760px){.home-wrap{padding:36px 20px 56px;}',
            '.home-figs{flex-direction:column;}.home-fig{border-left:0;border-top:1px solid var(--border,rgba(255,255,255,.14));padding:14px 0 2px;}',
            '.home-fig:first-child{border-top:0;}}',
            '@media (prefers-reduced-motion: reduce){.home-slot{transition:none;}}'
        ].join('');
        var s = document.createElement('style');
        s.id = STYLE_ID; s.textContent = css;
        document.head.appendChild(s);
    }

    // ---------- 数据：copyId → 藏品 ----------
    // ★ 自己建索引，不蹭 special.js 的 gradingCopyIndex（那个没有台账数据时返回 {}）。
    function buildIndex() {
        var idx = {};
        var maps = [[window.DATA_MAP, 'notes'], [window.COIN_DATA_MAP, 'coins'], [window.FUN_DATA_MAP, 'fun']];
        for (var m = 0; m < maps.length; m++) {
            var map = maps[m][0], type = maps[m][1];
            if (!map) continue;
            for (var k in map) {
                var data = map[k];
                if (!data || !data.series) continue;
                for (var i = 0; i < data.series.length; i++) {
                    var series = data.series[i];
                    var groups = series.varieties
                        ? series.varieties.map(function (v) { return { list: v.copies || [], name: series.seriesName + ' - ' + v.varietyName }; })
                        : [{ list: series.copies || [], name: series.seriesName }];
                    for (var g = 0; g < groups.length; g++) {
                        for (var c = 0; c < groups[g].list.length; c++) {
                            var copy = groups[g].list[c];
                            if (!copy || copy.copyId == null) continue;
                            var key = String(copy.copyId);
                            if (!idx[key]) idx[key] = { copy: copy, name: groups[g].name, type: type };
                        }
                    }
                }
            }
        }
        return idx;
    }

    // ---------- 轮播 ----------
    var state = { items: [], pos: 0, timer: 0, hovering: false, built: false };

    function pickItems(idx) {
        var ids = (window.FEATURED_COPY_IDS || []).slice();
        var out = [];
        for (var i = 0; i < ids.length; i++) {
            var hit = idx[String(ids[i])];
            // ★ 取不到的 id 直接跳过（不报错、不留空框）
            if (!hit) continue;
            out.push(hit);
        }
        return out;
    }

    // 五格里放 items[(pos + k) mod n]，不够就循环补齐（用户口径："循环重复吧"）
    function slotAt(k) {
        var n = state.items.length;
        if (!n) return null;
        return state.items[((state.pos + k) % n + n) % n];
    }

    function slotHtml(item, k) {
        var img = item && item.copy ? (item.copy.img1 || item.copy.img2 || '') : '';
        var body;
        if (img) {
            body = '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async">';
        } else {
            // ★ 占位机制：万一没有图，也给一个体面的框（不显示破图图标）
            body = '<div class="home-ph">暂无图片</div>';
        }
        return '<div class="home-slot" data-k="' + k + '"' + (img ? ' data-img="' + esc(img) + '" data-img2="' + esc(item.copy.img2 || img) + '"' : '') + '>'
            + body + '</div>';
    }

    function paintSlots() {
        var stage = document.querySelector('.home-stage');
        if (!stage) return;
        var H = stage.clientHeight || 240;
        var slots = document.querySelectorAll('.home-slot');
        // 第一遍：按层级定高度（用像素，不用 transform:scale —— 缩放会连带影响百分比位移的口径）
        for (var i = 0; i < slots.length; i++) {
            var k0 = parseInt(slots[i].getAttribute('data-k'), 10) || 0;
            var a0 = Math.abs(k0);
            var sc0 = a0 === 0 ? 1 : (a0 === 1 ? 0.78 : 0.6);
            slots[i].style.height = Math.round(H * sc0) + 'px';
        }
        // 第二遍：以**中间那张的实际宽度**为基准算像素位移
        var center = document.querySelector('.home-slot[data-k="0"]');
        var cw = center ? center.getBoundingClientRect().width : H * 1.4;
        if (!cw) cw = H * 1.4;
        for (var j = 0; j < slots.length; j++) {
            var k = parseInt(slots[j].getAttribute('data-k'), 10) || 0;
            var abs = Math.abs(k);
            var dx = abs === 0 ? 0 : Math.round(cw * (abs === 1 ? 0.58 : 0.98));
            slots[j].style.zIndex = String(5 - abs);
            slots[j].style.opacity = abs === 0 ? '1' : (abs === 1 ? '0.9' : '0.7');
            slots[j].style.filter = abs === 0 ? 'none' : ('brightness(' + (abs === 1 ? 0.82 : 0.62) + ')');
            slots[j].style.transform = 'translate(-50%,-50%) translateX(' + (k < 0 ? -dx : dx) + 'px)';
            slots[j].style.cursor = abs === 0 ? 'zoom-in' : 'default';
        }
    }

    function paintCaption() {
        var it = slotAt(0);
        var c1 = document.querySelector('.home-cap-1'), c2 = document.querySelector('.home-cap-2');
        if (!c1 || !c2) return;
        if (!it) { c1.textContent = ''; c2.textContent = ''; return; }
        var cp = it.copy || {};
        // 第一行：年份 · 机构 · 名称
        // ★ 名称取"系列名"（`系列 - 品种` 里的前半段）：品种名往往只是重复年份/面额，
        //   放进来会和开头的年份打架（实测："1999 · 中国人民银行 · 1999年 庆祝…纪念钞 - 1999年 50元"）。
        var nm = String(it.name || '');
        var dash = nm.indexOf(' - ');
        if (dash > 0) nm = nm.slice(0, dash);
        var parts = [];
        if (cp.year) parts.push(String(cp.year));
        if (cp.bank) parts.push(cp.bank);
        parts.push(nm);
        c1.textContent = parts.filter(Boolean).join(' · ');
        // 第二行：冠号 · 分数
        var p2 = [];
        if (cp.version) p2.push(String(cp.version));
        if (cp.condition) p2.push(String(cp.condition));
        c2.textContent = p2.join(' · ');
    }

    function advance() {
        if (!state.items.length) return;
        state.pos = (state.pos + 1) % state.items.length;
        // 重排五格内容（用新的 pos 重新取图），再画一次
        var stage = document.querySelector('.home-stage');
        if (!stage) return;
        var html = '';
        for (var k = -2; k <= 2; k++) html += slotHtml(slotAt(k), k);
        stage.innerHTML = html;
        paintSlots();
        paintCaption();
    }

    function startTimer() {
        stopTimer();
        state.timer = setInterval(function () {
            if (state.hovering || document.hidden) return;
            advance();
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
        var idx = buildIndex();
        state.items = pickItems(idx);
        state.pos = 0;

        var slotHtmlAll = '';
        if (state.items.length) {
            for (var k = -2; k <= 2; k++) slotHtmlAll += slotHtml(slotAt(k), k);
        } else {
            slotHtmlAll = '<div class="home-slot" data-k="0"><div class="home-ph">精品展示：请在 featured.js 里填入 copyId</div></div>';
        }

        var html = ''
            + '<div class="home-wrap">'
            + '<h1 class="home-brand">铜の币纪主站</h1>'
            + '<div class="home-rule"></div>'
            + '<div class="home-stage">' + slotHtmlAll + '</div>'
            + '<div class="home-cap"><div class="home-cap-1"></div><div class="home-cap-2"></div></div>'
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
        if (typeof window !== 'undefined') window.__homeActive = true;
        document.body.classList.add('dsh-home-active');   // 主页期间隐藏侧栏（见样式里的说明）
        switchViewContainer(HOME_KEY);
        // 地址栏回到"没有 hash"（replaceState，不新增历史）
        try { history.replaceState({ route: '' }, '', location.pathname + location.search); } catch (e) { }
        // 交互：hover 暂停、点中间放大
        var stage = el.querySelector('.home-stage');
        if (stage) {
            stage.addEventListener('mouseenter', function () { state.hovering = true; });
            stage.addEventListener('mouseleave', function () { state.hovering = false; });
            stage.addEventListener('click', function (e) {
                var slot = e.target.closest ? e.target.closest('.home-slot') : null;
                if (!slot || slot.getAttribute('data-k') !== '0') return;
                var img = slot.getAttribute('data-img');
                if (img && typeof openModal === 'function') openModal(img, slot.getAttribute('data-img2') || img);
            });
        }
        var btn = el.querySelector('[data-home-enter]');
        if (btn) btn.addEventListener('click', function () { leave('notes'); });
        paintSlots();
        paintCaption();
        startTimer();
        return true;
    }

    function exit() {
        active = false;
        window.__homeActive = false;
        document.body.classList.remove('dsh-home-active');
        stopTimer();
    }

    // 从主页进入某个板块：优先回到"上次位置"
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

    // 记住"上次位置"：由 router 在写地址栏时调用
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
