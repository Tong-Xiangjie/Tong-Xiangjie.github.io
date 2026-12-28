// ==================== label-tool.js ====================
// 「评级标签」弹窗：只读展示 DeepSeek-OCR 离线预识别出来的评级盒标结果。
//
// 入口在「我的 → 工具箱」，和「文章 HTML 生成器」「OCR识别」并列。
// 数据来自静态文件 ocr/label-index.json —— 由
//   ocr_train/deepseek_ocr_demo/batch_labels.py
// 在本地跑完模型后生成，网页这边不发任何推理请求、也不上传图片。
//
// ★ 为什么是离线预识别：DeepSeek-OCR 权重 6.7GB，8GB 显卡几乎吃满，
//   静态站和浏览器都扛不住。折中方案 = 本地批处理出 JSON，网页只读结果；
//   新增藏品图后重跑脚本即可（脚本支持断点续跑）。

(function () {
    'use strict';

    const INDEX_URL = 'ocr/label-index.json';

    let els = null;
    let built = false;
    let closeTimer = 0;
    let lightboxTimer = 0;
    let toastTimer = 0;

    let indexData = null;      // 整个 label-index.json
    let loading = null;        // 正在加载的 Promise
    let kindFilter = 'all';    // all | coin | note
    let keyword = '';
    let selectedRel = '';      // 当前选中的条目
    let filtered = [];         // 当前筛选后的列表

    function esc(s) {
        return String(s === null || s === undefined ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function buildDOM() {
        if (built) return;
        const wrap = document.createElement('div');
        wrap.className = 'lt-modal';
        wrap.id = 'ltModal';
        wrap.innerHTML = [
            '<div class="lt-card" role="dialog" aria-modal="true" aria-label="评级标签" tabindex="-1">',
            '  <div class="lt-head">',
            '    <h3 class="lt-title">评级标签</h3>',
            '    <span class="lt-badge">DeepSeek-OCR 离线预识别</span>',
            '    <span class="lt-head-spacer"></span>',
            '    <button type="button" class="lt-close" id="ltClose" aria-label="关闭">×</button>',
            '  </div>',
            '  <div class="lt-tools" id="ltTools">',
            '    <input type="search" class="lt-search" id="ltSearch" placeholder="搜索证书号 / 名称 / 分数 / 公司 / 冠号" autocomplete="off">',
            '    <div class="segmented lt-seg" id="ltSeg" role="radiogroup" aria-label="藏品类型">',
            '      <span class="seg-pill" aria-hidden="true"></span>',
            '      <button type="button" class="seg-btn active" data-kind="all" role="radio" aria-checked="true">全部</button>',
            '      <button type="button" class="seg-btn" data-kind="coin" role="radio" aria-checked="false">硬币</button>',
            '      <button type="button" class="seg-btn" data-kind="note" role="radio" aria-checked="false">纸币</button>',
            '    </div>',
            '    <span class="lt-count" id="ltCount"></span>',
            '  </div>',
            '  <div class="lt-state" id="ltState">正在读取离线识别结果…</div>',
            '  <div class="lt-body" id="ltBody" style="display:none">',
            '    <div class="lt-list" id="ltList"></div>',
            '    <div class="lt-detail" id="ltDetail">',
            '      <div class="lt-detail-empty">左侧选一条查看标签识别结果</div>',
            '    </div>',
            '  </div>',
            '  <div class="lt-foot" id="ltFoot">',
            '    离线预识别结果，覆盖已跑过脚本的评级藏品（<code>ocr/label-index.json</code>）；新增图片后运行 <code>ocr_train/deepseek_ocr_demo/batch_labels.py</code> 重跑。',
            '  </div>',
            '</div>',
            '<div class="lt-lightbox" id="ltLightbox" aria-hidden="true">',
            '  <button type="button" class="lt-lightbox-close" id="ltLightboxClose" aria-label="关闭">×</button>',
            '  <img class="lt-lightbox-img" id="ltLightboxImg" alt="">',
            '</div>',
            '<div class="lt-toast" id="ltToast"></div>'
        ].join('\n');
        document.body.appendChild(wrap);

        const byId = function (id) { return document.getElementById(id); };
        els = {
            modal: wrap,
            close: byId('ltClose'),
            tools: byId('ltTools'),
            search: byId('ltSearch'),
            seg: byId('ltSeg'),
            count: byId('ltCount'),
            state: byId('ltState'),
            body: byId('ltBody'),
            list: byId('ltList'),
            detail: byId('ltDetail'),
            foot: byId('ltFoot'),
            lightbox: byId('ltLightbox'),
            lightboxImg: byId('ltLightboxImg'),
            lightboxClose: byId('ltLightboxClose'),
            toast: byId('ltToast')
        };

        els.close.addEventListener('click', closeModal);
        els.modal.addEventListener('mousedown', function (e) {
            if (e.target === els.modal) closeModal();
        });
        els.search.addEventListener('input', function () {
            keyword = els.search.value.trim().toLowerCase();
            applyFilter(false);
        });
        els.seg.addEventListener('click', function (e) {
            const btn = e.target.closest('.seg-btn');
            if (!btn) return;
            kindFilter = btn.getAttribute('data-kind') || 'all';
            Array.prototype.forEach.call(els.seg.querySelectorAll('.seg-btn'), function (b) {
                const on = b === btn;
                b.classList.toggle('active', on);
                b.setAttribute('aria-checked', on ? 'true' : 'false');
            });
            if (typeof layoutSegmented === 'function') layoutSegmented(els.seg, true);
            applyFilter(true);
        });
        els.lightbox.addEventListener('click', closeLightbox);
        els.lightboxClose.addEventListener('click', function (e) {
            e.stopPropagation();
            closeLightbox();
        });
        document.addEventListener('keydown', function (e) {
            if (!els || !els.modal.classList.contains('open')) return;
            if (e.key === 'Escape') {
                e.stopPropagation();
                if (els.lightbox.classList.contains('open')) closeLightbox();
                else closeModal();
            }
        });

        built = true;
    }

    /* ============================ 打开 / 关闭 ============================ */

    function openModal() {
        buildDOM();
        if (els.modal.classList.contains('open')) return;
        els.modal.classList.remove('closing');
        clearTimeout(closeTimer);
        els.modal.classList.add('open');
        document.body.classList.add('lt-modal-open');
        const card = els.modal.querySelector('.lt-card');
        if (card) { try { card.focus({ preventScroll: true }); } catch (e) { } }
        if (typeof layoutSegmented === 'function') {
            requestAnimationFrame(function () { layoutSegmented(els.seg, false); });
        }
        loadIndex();
    }

    function closeModal() {
        if (!els || !els.modal.classList.contains('open')) return;
        if (els.lightbox.classList.contains('open')) closeLightbox();
        els.modal.classList.add('closing');
        document.body.classList.remove('lt-modal-open');
        clearTimeout(closeTimer);
        closeTimer = setTimeout(function () {
            els.modal.classList.remove('open');
            els.modal.classList.remove('closing');
        }, 180);
    }

    window.labelToolOpen = openModal;

    function prefersReducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function openLightbox(src) {
        if (!els || !els.lightbox || !src) return;
        clearTimeout(lightboxTimer);
        els.lightbox.classList.remove('closing');
        els.lightboxImg.src = src;
        els.lightbox.classList.add('open');
        els.lightbox.setAttribute('aria-hidden', 'false');
        try { els.lightboxClose.focus({ preventScroll: true }); } catch (e) { }
    }

    function closeLightbox() {
        if (!els || !els.lightbox || !els.lightbox.classList.contains('open')) return;
        els.lightbox.classList.add('closing');
        clearTimeout(lightboxTimer);
        lightboxTimer = setTimeout(function () {
            els.lightbox.classList.remove('open');
            els.lightbox.classList.remove('closing');
            els.lightbox.setAttribute('aria-hidden', 'true');
            els.lightboxImg.removeAttribute('src');
        }, 180);
    }

    function toast(text) {
        els.toast.textContent = text;
        els.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 1600);
    }

    /* ============================ 数据加载 ============================ */

    function showState(text, isError, isLoading) {
        els.state.textContent = text;
        els.state.classList.toggle('error', !!isError);
        els.state.classList.toggle('loading', !!isLoading);
        els.state.style.display = '';
        els.body.style.display = 'none';
        els.tools.style.display = 'none';
    }

    function loadIndex() {
        if (indexData) {
            showList();
            return;
        }
        if (loading) return;
        showState('正在读取离线识别结果…', false, true);
        loading = fetch(INDEX_URL)
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(function (d) {
                loading = null;
                indexData = (d && Array.isArray(d.items)) ? d : { items: [] };
                if (!indexData.items.length) {
                    showState('还没有离线识别结果。\n先运行 ocr_train/deepseek_ocr_demo/batch_labels.py 生成 ocr/label-index.json。', false, false);
                    return;
                }
                showList();
            })
            .catch(function (e) {
                loading = null;
                showState('读取 ocr/label-index.json 失败：' + ((e && e.message) || e), true, false);
            });
    }

    function showList() {
        els.state.style.display = 'none';
        els.body.style.display = '';
        els.tools.style.display = '';
        syncFootHint();
        if (typeof layoutSegmented === 'function') {
            requestAnimationFrame(function () { layoutSegmented(els.seg, false); });
        }
        applyFilter(true);
    }

    function syncFootHint() {
        if (!els || !els.foot || !indexData) return;
        const items = indexData.items || [];
        const notes = items.filter(function (x) { return x.kind === 'note'; }).length;
        const coins = items.length - notes;
        const base = '离线预识别结果，覆盖已跑过脚本的评级藏品（<code>ocr/label-index.json</code>）；新增图片后运行 <code>ocr_train/deepseek_ocr_demo/batch_labels.py</code> 重跑。';
        els.foot.innerHTML = notes === 0
            ? base + ' 当前索引只有 ' + coins + ' 条硬币结果，纸币尚未生成（运行 <code>batch_labels.py --kind note</code>）。'
            : base + ' 当前索引：硬币 ' + coins + ' 条，纸币 ' + notes + ' 条。';
    }

    /* ============================ 列表筛选 ============================ */

    function entryText(it) {
        const d = it.declared || {};
        const o = it.ocr || {};
        return [
            it.copyId, d.company, d.grade, d.series, d.variety, d.condition, d.dataFile,
            o.company, o.grade, o.cert, o.year, o.material, o.serial,
            (o.specs || []).join(' '), o.raw, o.lines ? o.lines.join(' ') : ''
        ].join(' ').toLowerCase();
    }

    function applyFilter(animate) {
        const all = indexData ? indexData.items : [];
        filtered = [];
        for (let i = 0; i < all.length; i++) {
            const it = all[i];
            if (kindFilter !== 'all' && it.kind !== kindFilter) continue;
            if (keyword && entryText(it).indexOf(keyword) === -1) continue;
            filtered.push(it);
        }
        els.count.textContent = '显示 ' + filtered.length + ' / ' + all.length + ' 条';
        renderList(!!animate);
        // 当前选中项被筛掉了就换到第一条
        const still = filtered.some(function (it) { return it.rel === selectedRel; });
        if (!still) {
            selectedRel = filtered.length ? filtered[0].rel : '';
            renderDetail(true);
        }
    }

    function displayName(it) {
        const d = it.declared || {};
        return d.variety || d.series || (it.ocr && it.ocr.lines && it.ocr.lines[0]) || it.rel;
    }

    function renderList(animate) {
        const wrap = els.list;
        wrap.innerHTML = '';
        wrap.classList.toggle('lt-list-anim', !!animate);
        if (!filtered.length) {
            const hasNote = indexData && indexData.items.some(function (x) { return x.kind === 'note'; });
            if (kindFilter === 'note' && !keyword && !hasNote) {
                wrap.innerHTML = '<div class="lt-detail-empty lt-empty-hint">纸币标签的离线识别结果尚未生成。<br>'
                    + '请运行 <code>ocr_train/deepseek_ocr_demo/batch_labels.py --kind note</code> 生成。</div>';
            } else {
                wrap.innerHTML = '<div class="lt-detail-empty">没有匹配的条目</div>';
            }
            return;
        }
        filtered.forEach(function (it, idx) {
            const d = it.declared || {};
            const o = it.ocr || {};
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'lt-row' + (it.rel === selectedRel ? ' active' : '');
            row.setAttribute('data-rel', it.rel);
            if (animate) row.style.setProperty('--i', Math.min(idx, 16));
            const company = o.company || d.company || '';
            const grade = o.grade || d.grade || '';
            const cert = o.cert || it.copyId || '';
            row.innerHTML = '<img class="lt-row-thumb" src="' + esc(it.img) + '" alt="" loading="lazy">'
                + '<span class="lt-row-main">'
                + '<span class="lt-row-name">' + esc(displayName(it)) + '</span>'
                + '<span class="lt-row-sub">' + esc([company, grade, cert].filter(Boolean).join(' · ')) + '</span>'
                + '</span>'
                + '<span class="lt-row-tag ' + (it.kind === 'coin' ? 'coin' : '') + '">'
                + (it.kind === 'coin' ? '硬币' : '纸币') + '</span>';
            row.addEventListener('click', function () {
                selectedRel = it.rel;
                Array.prototype.forEach.call(wrap.querySelectorAll('.lt-row'), function (r) {
                    r.classList.toggle('active', r === row);
                });
                renderDetail(true);
            });
            wrap.appendChild(row);
        });
    }

    /* ============================ 详情渲染 ============================ */

    function checkChip(label, val, declaredVal) {
        if (val === null || val === undefined) return '';
        if (val) return '<span class="lt-check-item ok">' + esc(label) + ' ✓ 与数据一致</span>';
        return '<span class="lt-check-item bad">' + esc(label) + ' ✗ 数据里是 ' + esc(declaredVal || '—') + '</span>';
    }

    function renderDetail(animate) {
        const it = filtered.find(function (x) { return x.rel === selectedRel; });
        const wrap = els.detail;
        if (!it) {
            wrap.innerHTML = '<div class="lt-detail-empty">左侧选一条查看标签识别结果</div>';
            return;
        }
        const d = it.declared || {};
        const o = it.ocr || {};
        const ck = it.check || {};
        const name = displayName(it);
        const series = d.series && d.variety && d.series !== d.variety ? d.series : '';

        const fields = [];
        const addField = function (label, value) {
            if (value === null || value === undefined || value === '') return;
            fields.push('<div class="lt-field"><span class="lt-field-label">' + esc(label) + '</span>'
                + '<span class="lt-field-value">' + esc(value) + '</span></div>');
        };
        addField('评级公司', o.company || d.company || '');
        addField('评级分数', o.grade || d.grade || '');
        addField('证书编号', o.cert || it.copyId || '');
        addField('年份', o.year || '');
        addField('规格', (o.specs || []).join(' '));
        addField('材质', o.material || '');
        addField('冠号', o.serial || '');
        if (d.condition && it.kind === 'note') addField('数据里的品相', d.condition);

        const checks = [
            checkChip('公司', ck.company, d.company),
            checkChip('分数', ck.grade, d.grade),
            checkChip('证书号', ck.cert, it.copyId)
        ].filter(Boolean).join('');

        const raw = o.raw || '';
        const rawHtml = o.error
            ? '<pre class="lt-raw">（识别失败）' + esc(o.error) + '</pre>'
            : '<pre class="lt-raw">' + esc(raw) + '</pre>';

        wrap.innerHTML = ''
            + '<div class="lt-detail-head">'
            + '  <img class="lt-detail-img" src="' + esc(it.img) + '" alt="" title="点击查看大图">'
            + '  <div class="lt-detail-info">'
            + '    <h4 class="lt-detail-name">' + esc(name) + '</h4>'
            + (series ? '<p class="lt-detail-sub">' + esc(series) + '</p>' : '')
            + (fields.length ? '<div class="lt-fields">' + fields.join('') + '</div>' : '<p class="lt-detail-sub">没有解析出字段，看下面的原文。</p>')
            + (checks ? '<div class="lt-check">' + checks + '</div>' : '')
            + '  </div>'
            + '</div>'
            + '<div class="lt-raw-head"><b>识别原文</b><span>gundam / free'
            + (o.seconds ? ' · ' + o.seconds + ' 秒' : '')
            + ' · 模型 ' + esc(indexData.model || 'DeepSeek-OCR') + '</span></div>'
            + rawHtml
            + '<div class="lt-actions">'
            + '  <button type="button" class="lt-btn primary" id="ltCopyJson">复制识别结果 JSON</button>'
            + '  <button type="button" class="lt-btn" id="ltCopyRaw">复制原文</button>'
            + '  <button type="button" class="lt-btn" id="ltOpenImg">查看原图</button>'
            + '</div>';

        const imgEl = wrap.querySelector('.lt-detail-img');
        if (imgEl) imgEl.addEventListener('click', function () { openLightbox(it.img); });
        const btnJson = wrap.querySelector('#ltCopyJson');
        if (btnJson) btnJson.addEventListener('click', function () {
            const payload = {
                img: it.img,
                kind: it.kind,
                copyId: it.copyId,
                declared: it.declared,
                ocr: Object.assign({}, o, { lines: undefined, raw: raw }),
                check: it.check
            };
            copyText(JSON.stringify(payload, null, 2), '已复制 JSON');
        });
        const btnRaw = wrap.querySelector('#ltCopyRaw');
        if (btnRaw) btnRaw.addEventListener('click', function () { copyText(raw, '已复制原文'); });
        const btnImg = wrap.querySelector('#ltOpenImg');
        if (btnImg) btnImg.addEventListener('click', function () { openLightbox(it.img); });
        if (animate && typeof wrap.animate === 'function' && !prefersReducedMotion()) {
            wrap.animate([
                { opacity: 0, transform: 'translateY(6px)' },
                { opacity: 1, transform: 'none' }
            ], { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        }
    }

    function copyText(text, okMsg) {
        if (!text) return;
        const done = function () { toast(okMsg || '已复制'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
        } else {
            fallbackCopy(text, done);
        }
    }

    function fallbackCopy(text, done) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { }
        document.body.removeChild(ta);
    }
})();
