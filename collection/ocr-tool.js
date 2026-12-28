// ==================== ocr-tool.js ====================
// 「OCR识别」工具：弹窗 + 图片输入 + 隐藏 iframe 里的推理引擎 + 结果展示。
//
// 入口在「我的 → 工具箱」（settings.js 的 renderSettingsPage，和「文章 HTML 生成器」并列）。
//
// 结构：
//   ┌ OCR识别  [已接入 Numis Eye 1.0] ─────────────┐
//   │ 左：拖图 / 选择图片 / 拍照 / Ctrl+V，下面是画布       │ 右：冠号 + 备选 + 操作
//   └────────────────────────────────────────────────┘
//
// ★ 为什么推理跑在 iframe 里：模型 12MB + wasm 10.7MB，解析和 12MP 图的透视校正
//   都很吃主线程。放进独立文档后，主页面这边的 loading 动画（复用站内 .data-loading）
//   不会被推理卡成静止画面，换引擎版本时也只需要换整个 iframe。
//   引擎页见 collection/ocr/engine.html，两者之间只有 postMessage 协议。
//
// ★ 这个模型**只认纸币冠号**（冠字 + 号码），不是通用文字识别 —— 界面必须写清楚，
//   否则用户拿它去认证件/书籍会得到一堆空结果。
//
// ★ 隐私：图片只在本机浏览器里算，没有任何上传请求（引擎是同源的静态资源）。

(function () {
    'use strict';

    const ENGINE_SRC = 'ocr/engine.html';

    // 送进引擎前把图缩到这个长边以内：12MP 原图在 JS 里做透视校正要十几秒，
    // 2600 长边对冠号识别完全够（训练/验证用的样本也就是这个量级）。
    const IMG_MAX_SIDE = 2600;

    // 引擎里"冠号放大"要用的上下文比例（按候选框尺寸放大后取景）
    const ZOOM_SCALE = 3;

    let els = null;          // 弹窗内元素缓存
    let built = false;       // DOM 是否已建好
    let iframe = null;       // 引擎 iframe
    let iframeBooted = false;
    let engineReady = false;
    let engineReadyPromise = null;
    let engineReadyResolve = null;
    let engineReadyReject = null;

    let previewNoteUrl = ''; // 上次请求的预览地址（避免同一张图反复赋 src）

    let src = null;          // { canvas, w, h } 当前待识别的图（已缩放）
    let result = null;       // 引擎返回的 payload
    let noteImg = null;      // 摆正票面预览（Image，用于"摆正/放大"两种模式）
    let pickedIndex = 0;     // 当前主结果在 result.cands 里的下标
    let overrideText = null; // 用户点了备选/其它候选之后临时改写的冠号文本
    let previewMode = 'orig';// 'orig' | 'note' | 'zoom'
    let jobSeq = 0;
    let currentJobId = 0;
    let stepCount = 0;
    let toastTimer = 0;
    let closeTimer = 0;      // 关窗动画的收尾定时器（关了立刻开会把它清掉）
    let imgQuality = null;   // 当前图的质量指标（清晰度/高光），用于"拍不清"的分型提示
    let batch = null;        // 批量录入的队列状态（null = 单张模式）
    let batchJobId = 0;      // 批量模式下当前这张的任务 id

    function esc(s) {
        return String(s === null || s === undefined ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function errText(e) {
        return (e && e.message) ? e.message : String(e);
    }

    /* ============================ 弹窗 DOM ============================ */

    function buildDOM() {
        if (built) return;
        const wrap = document.createElement('div');
        wrap.className = 'ocr-modal';
        wrap.id = 'ocrModal';
        wrap.innerHTML = [
            '<div class="ocr-card" role="dialog" aria-modal="true" aria-label="OCR识别" tabindex="-1">',
            '  <div class="ocr-head">',
            '    <h3 class="ocr-title">OCR识别</h3>',
            '    <span class="ocr-badge">已接入 Numis Eye 1.0</span>',
            '    <span class="ocr-head-spacer"></span>',
            '    <button type="button" class="ocr-close" id="ocrClose" aria-label="关闭">×</button>',
            '  </div>',
            '  <div class="ocr-body">',
            '    <div class="ocr-left">',
            '      <div class="ocr-drop" id="ocrDrop">',
            '        <div class="ocr-stage" id="ocrStage">',
            '          <canvas class="ocr-canvas" id="ocrCanvas"></canvas>',
            '          <canvas class="ocr-canvas" id="ocrCanvasBuf"></canvas>',
            '        </div>',
            '        <button type="button" class="ocr-clear" id="ocrClear" aria-label="清空图片">清空 ×</button>',
            '        <div class="ocr-drop-hint">',
            '          <div class="ocr-drop-title">拖图到这里</div>',
            '          <div class="ocr-drop-actions">',
            '            <button type="button" class="ocr-btn" id="ocrPickBtn">选择图片</button>',
            '            <button type="button" class="ocr-btn" id="ocrCamBtn">拍照</button>',
            '          </div>',
            '          <div class="ocr-drop-keys">或 Ctrl+V 粘贴图片</div>',
            '        </div>',
            '      </div>',
            '      <div class="ocr-seg" id="ocrSeg">',
            '        <span class="ocr-seg-pill" id="ocrSegPill" aria-hidden="true"></span>',
            '        <button type="button" class="ocr-seg-btn active" data-mode="orig">原图</button>',
            '        <button type="button" class="ocr-seg-btn" data-mode="note">摆正</button>',
            '        <button type="button" class="ocr-seg-btn" data-mode="zoom">放大</button>',
            '      </div>',
            '    </div>',
            '    <div class="ocr-right">',
            '      <div class="ocr-loading data-loading" id="ocrLoading">',
            '        <div class="data-loading-text" id="ocrLoadingText">正在准备…</div>',
            '        <div class="data-loading-file" id="ocrLoadingFile"></div>',
            '        <div class="ocr-loading-track"><span class="ocr-loading-flow"></span></div>',
            '      </div>',
            '      <div class="ocr-empty" id="ocrEmpty">',
            '        <svg class="ocr-empty-icon" width="34" height="34" viewBox="0 0 24 24" fill="none"',
            '             stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">',
            '          <rect x="2.5" y="6" width="19" height="12" rx="2"></rect>',
            '          <circle cx="12" cy="12" r="2.6"></circle>',
            '        </svg>',
            '        <p class="ocr-empty-title">识别结果会出现在这里</p>',
            '        <p class="ocr-empty-text">只认纸币冠号（冠字 + 号码），不是通用文字识别。</p>',
            '        <p class="ocr-empty-text">图片只在本机浏览器里计算，不会上传。</p>',
            '        <p class="ocr-empty-meta">首次使用需下载识别模型（约 24MB），之后走本地缓存。</p>',
            '      </div>',
            '      <div class="ocr-result" id="ocrResult">',
            '        <div class="ocr-row-label">冠号</div>',
            '        <div class="ocr-serial-line">',
            '          <span class="ocr-serial" id="ocrSerial"></span>',
            '          <span class="ocr-status" id="ocrStatus"></span>',
            '        </div>',
            '        <div class="ocr-meta" id="ocrMeta"></div>',
            '        <div class="ocr-quality" id="ocrQuality"></div>',
            '        <div class="ocr-own" id="ocrOwn"></div>',
            '        <div id="ocrAltsBlock">',
            '          <div class="ocr-row-label">备选</div>',
            '          <div class="ocr-alts" id="ocrAlts"></div>',
            '        </div>',
            '        <div id="ocrCandsBlock">',
            '          <div class="ocr-row-label">其它候选</div>',
            '          <div class="ocr-cands" id="ocrCands"></div>',
            '        </div>',
            '        <div class="ocr-actions">',
            '          <button type="button" class="ocr-btn primary" id="ocrCopyBtn">复制</button>',
            '          <button type="button" class="ocr-btn" id="ocrJsonBtn">复制 JSON</button>',
            '          <button type="button" class="ocr-btn" id="ocrRetryBtn">重新识别</button>',
            '        </div>',
            '      </div>',
            '      <div class="ocr-similar" id="ocrSimilar">',
            '        <div class="ocr-similar-head">',
            '          <span class="ocr-similar-title">在收藏中找</span>',
            '          <button type="button" class="ocr-btn small" id="ocrFindBtn">找相似的</button>',
            '        </div>',
            '        <div class="ocr-similar-meta" id="ocrSimilarMeta"></div>',
            '        <div class="ocr-similar-list" id="ocrSimilarList"></div>',
            '      </div>',
            '      <div class="ocr-batch" id="ocrBatch">',
            '        <div class="ocr-batch-head">',
            '          <span id="ocrBatchTitle">批量识别</span>',
            '          <span class="ocr-batch-count" id="ocrBatchCount"></span>',
            '        </div>',
            '        <div class="ocr-batch-list" id="ocrBatchList"></div>',
            '        <div class="ocr-batch-actions">',
            '          <button type="button" class="ocr-btn primary" id="ocrBatchCsv">导出 CSV</button>',
            '          <button type="button" class="ocr-btn" id="ocrBatchCopy">复制全部</button>',
            '          <button type="button" class="ocr-btn" id="ocrBatchExit">退出批量</button>',
            '        </div>',
            '      </div>',
            '      <div class="ocr-error" id="ocrError"></div>',
            '    </div>',
            '  </div>',
            '</div>',
            '<div class="ocr-toast" id="ocrToast"></div>',
            '<input type="file" accept="image/*" id="ocrFile" multiple hidden>',
            '<input type="file" accept="image/*" capture="environment" id="ocrCamera" hidden>'
        ].join('\n');

        document.body.appendChild(wrap);

        const byId = function (id) { return document.getElementById(id); };
        els = {
            modal: wrap,
            close: byId('ocrClose'),
            drop: byId('ocrDrop'),
            stage: byId('ocrStage'),
            canvas: byId('ocrCanvas'),
            canvasBuf: byId('ocrCanvasBuf'),
            clearBtn: byId('ocrClear'),
            seg: byId('ocrSeg'),
            segPill: byId('ocrSegPill'),
            pickBtn: byId('ocrPickBtn'),
            camBtn: byId('ocrCamBtn'),
            file: byId('ocrFile'),
            camera: byId('ocrCamera'),
            loading: byId('ocrLoading'),
            loadingText: byId('ocrLoadingText'),
            loadingFile: byId('ocrLoadingFile'),
            empty: byId('ocrEmpty'),
            result: byId('ocrResult'),
            serial: byId('ocrSerial'),
            status: byId('ocrStatus'),
            meta: byId('ocrMeta'),
            quality: byId('ocrQuality'),
            own: byId('ocrOwn'),
            altsBlock: byId('ocrAltsBlock'),
            alts: byId('ocrAlts'),
            candsBlock: byId('ocrCandsBlock'),
            cands: byId('ocrCands'),
            copyBtn: byId('ocrCopyBtn'),
            jsonBtn: byId('ocrJsonBtn'),
            retryBtn: byId('ocrRetryBtn'),
            batch: byId('ocrBatch'),
            similar: byId('ocrSimilar'),
            similarMeta: byId('ocrSimilarMeta'),
            similarList: byId('ocrSimilarList'),
            findBtn: byId('ocrFindBtn'),
            batchTitle: byId('ocrBatchTitle'),
            batchCount: byId('ocrBatchCount'),
            batchList: byId('ocrBatchList'),
            batchCsv: byId('ocrBatchCsv'),
            batchCopy: byId('ocrBatchCopy'),
            batchExit: byId('ocrBatchExit'),
            error: byId('ocrError'),
            toast: byId('ocrToast')
        };

        bindEvents();
        built = true;
    }

    function bindEvents() {
        els.close.addEventListener('click', closeModal);
        els.modal.addEventListener('mousedown', function (e) {
            if (e.target === els.modal) closeModal();
        });

        els.pickBtn.addEventListener('click', function () { els.file.click(); });
        els.camBtn.addEventListener('click', function () { els.camera.click(); });
        // ★ 电脑上「拍照」和「选择图片」打开的是同一个文件对话框（没有摄像头入口，
        //   capture 属性只对手机有意义），按钮留着只会让人以为功能坏了 —— 直接藏掉。
        //   用 matchMedia 的 change 事件而不是开机查一次：平板/触屏本/开发者工具切换
        //   设备模拟时，指针类型是会变的。
        const coarseMq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
        const syncCamBtn = function () {
            els.camBtn.style.display = (coarseMq && coarseMq.matches) ? '' : 'none';
        };
        syncCamBtn();
        if (coarseMq) {
            if (coarseMq.addEventListener) coarseMq.addEventListener('change', syncCamBtn);
            else if (coarseMq.addListener) coarseMq.addListener(syncCamBtn);
        }
        els.file.addEventListener('change', function () {
            handleFiles(els.file.files);
            els.file.value = '';
        });
        els.camera.addEventListener('change', function () {
            handleFiles(els.camera.files);
            els.camera.value = '';
        });
        els.clearBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            clearImage();
        });

        // 拖放：整个左栏都能接（用户第一反应就是往图上拖）
        ['dragenter', 'dragover'].forEach(function (type) {
            els.drop.addEventListener(type, function (e) {
                e.preventDefault();
                els.drop.classList.add('dragover');
            });
        });
        ['dragleave', 'dragend'].forEach(function (type) {
            els.drop.addEventListener(type, function () { els.drop.classList.remove('dragover'); });
        });
        els.drop.addEventListener('drop', function (e) {
            e.preventDefault();
            els.drop.classList.remove('dragover');
            if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
        });

        // Ctrl+V：只在本弹窗打开时接管，粘贴板里有图才处理（有文字时不影响别处）
        document.addEventListener('paste', function (e) {
            if (!els || !els.modal.classList.contains('open')) return;
            const cd = e.clipboardData;
            if (!cd) return;
            const files = [];
            for (let i = 0; i < cd.items.length; i++) {
                const it = cd.items[i];
                if (it.kind === 'file' && /^image\//.test(it.type)) {
                    const f = it.getAsFile();
                    if (f) files.push(f);
                }
            }
            if (files.length) {
                e.preventDefault();
                handleFiles(files);
            }
        });

        document.addEventListener('keydown', function (e) {
            if (!els || !els.modal.classList.contains('open')) return;
            if (e.key === 'Escape') { e.stopPropagation(); closeModal(); }
        });

        els.seg.addEventListener('click', function (e) {
            const btn = e.target.closest('.ocr-seg-btn');
            if (!btn) return;
            setPreviewMode(btn.getAttribute('data-mode'));
        });

        els.copyBtn.addEventListener('click', function () {
            const t = displayText();
            if (t) copyText(t, '已复制冠号');
        });
        els.jsonBtn.addEventListener('click', function () {
            if (!result) return;
            copyText(JSON.stringify(resultJson(), null, 2), '已复制 JSON');
        });
        els.retryBtn.addEventListener('click', function () {
            if (src) startRecognize();
        });

        // 批量：导出 CSV / 复制全部 / 退出
        els.batchCsv.addEventListener('click', exportBatchCsv);
        els.batchCopy.addEventListener('click', function () {
            const text = batchRowsText('\t');
            if (text) copyText(text, '已复制全部结果');
        });
        els.batchExit.addEventListener('click', exitBatch);

        // 以图找藏品
        els.findBtn.addEventListener('click', findSimilar);

        // 窗口尺寸变了要重画（画布是按容器尺寸算的）
        window.addEventListener('resize', function () {
            if (!built || !els.modal.classList.contains('open')) return;
            moveSegPill();
            if (src) drawPreview();
        });
    }

    /* ============================ 打开 / 关闭 ============================ */

    function openModal() {
        buildDOM();
        if (els.modal.classList.contains('open')) return;
        // 上一次的收尾动画可能还在跑（关了立刻开）
        els.modal.classList.remove('closing');
        clearTimeout(closeTimer);
        els.modal.classList.add('open');
        // 独立类名：不动 body.modal-open（大图灯箱用的），两边同时开也不会互相解锁
        document.body.classList.add('ocr-modal-open');
        // 焦点给卡片本身（tabindex=-1）而不是关闭按钮：按钮一聚焦就会带出焦点框，
        // 看着像被"高亮选中"了。卡片接住焦点后 Tab / Esc 的行为不变。
        const cardEl = els.modal.querySelector('.ocr-card');
        if (cardEl) { try { cardEl.focus({ preventScroll: true }); } catch (e) { } }

        // 把引擎起来：模型下载要一会儿，趁用户选图的空档先跑
        ensureIframe();
        if (!engineReady) {
            showLoading('首次使用需要下载识别模型（约 24MB）…', '');
        } else if (!result && src) {
            showEmpty();
        } else if (!result) {
            hideLoading();
            showEmpty();
        }
        requestAnimationFrame(function () {
            moveSegPill();
            if (src) drawPreview();
        });
    }

    /**
     * 关闭：先播 180ms 的淡出 + 缩小，动画结束再真正隐藏。
     * ★ 逻辑上"已经关了"要立刻生效（ESC 连按、点了关闭又点开），所以先把
     *   open 之外的互斥状态清掉，只有 display 这一步等动画。
     */
    function closeModal() {
        if (!els || !els.modal.classList.contains('open')) return;
        els.modal.classList.add('closing');
        document.body.classList.remove('ocr-modal-open');
        clearTimeout(closeTimer);
        closeTimer = setTimeout(function () {
            els.modal.classList.remove('open');
            els.modal.classList.remove('closing');
        }, 180);
    }

    function clearImage() {
        if (batch) { batch = null; els.batch.classList.remove('show'); }
        src = null;
        srcSeq++;
        shownMode = null;
        shownSeq = -1;
        result = null;
        noteImg = null;
        previewNoteUrl = '';
        pickedIndex = 0;
        overrideText = null;
        currentJobId = 0;             // 让"正在跑的那张"的结果回来时被丢弃
        embedId = 0;                  // 向量计算也一并作废
        resetSimilar();
        if (els.similar) els.similar.classList.remove('show');
        els.drop.classList.remove('has-image');
        els.seg.classList.remove('show');
        clearError();
        hideLoading();
        els.result.classList.remove('show');
        showEmpty();
        // 画布留一块黑底很难看：直接清空并淡出
        [els.canvas, els.canvasBuf].forEach(function (c) {
            c.style.opacity = '0';
            const ctx = c.getContext('2d');
            ctx.clearRect(0, 0, c.width, c.height);
        });
    }

    // settings.js 的按钮用内联 onclick="ocrToolOpen()"，所以这里必须挂到 window 上
    window.ocrToolOpen = openModal;

    /* ======================== 右侧三种状态 ======================== */

    /**
     * 加载态文案。第二条（sub）放"下载百分比"这类补充信息。
     * ★ 进度条是**不确定型**的走马灯（和山河图的加载条同一套动效）：识别阶段根本
     *   给不出真实百分比，硬编一个假数值只会让人盯着一条几乎不动的条发呆。
     * ★ 主文案后面会自己挂一个"（N 秒）"：模型 24MB + ORT 编译内核，初始化本来就要
     *   几秒，不给秒数的话用户只会以为卡死了（"进度条卡住"就是这么来的）。
     */
    let loadingBase = '';
    let loadingTimer = 0;
    let loadingStart = 0;

    function tickLoading() {
        const s = Math.round((Date.now() - loadingStart) / 1000);
        els.loadingText.textContent = s >= 2 ? loadingBase + '（' + s + ' 秒）' : loadingBase;
    }

    function showLoading(text, sub) {
        els.loading.classList.add('show');
        els.empty.style.display = 'none';
        els.result.classList.remove('show');
        if (text) {
            loadingBase = text;
            loadingStart = Date.now();
        }
        els.loadingText.textContent = loadingBase;
        els.loadingFile.textContent = sub || '';
        if (!loadingTimer) loadingTimer = setInterval(tickLoading, 500);
    }

    function setLoadingText(text) {
        if (!text) return;
        loadingBase = text;
        loadingStart = Date.now();
        els.loadingText.textContent = text;
    }

    function setLoadingSub(text) {
        els.loadingFile.textContent = text || '';
    }

    function hideLoading() {
        els.loading.classList.remove('show');
        els.loadingFile.textContent = '';
        if (loadingTimer) { clearInterval(loadingTimer); loadingTimer = 0; }
    }

    function showEmpty() {
        els.empty.style.display = '';
    }

    function showError(msg) {
        els.error.textContent = msg;
        els.error.classList.add('show');
    }

    function clearError() {
        els.error.classList.remove('show');
        els.error.textContent = '';
    }

    function toast(text) {
        els.toast.textContent = text;
        els.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 1600);
    }

    /* ============================ 引擎通道 ============================ */

    function ensureIframe() {
        if (iframe) return iframe;
        iframe = document.createElement('iframe');
        iframe.id = 'ocrEngineFrame';
        iframe.title = 'OCR 引擎';
        // 不 display:none：某些浏览器对 display:none 的 iframe 会推迟布局/定时器；
        // 挪到屏幕外用 1px 大小，既算"可见"又不占版面。
        iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;'
            + 'border:0;opacity:0;pointer-events:none;';
        iframe.src = ENGINE_SRC;
        document.body.appendChild(iframe);
        window.addEventListener('message', onEngineMessage);
        return iframe;
    }

    function sendEngine(msg, transfer) {
        if (!iframe || !iframe.contentWindow) return;
        try {
            iframe.contentWindow.postMessage(msg, '*', transfer || []);
        } catch (e) { /* iframe 还没加载完，消息丢掉即可（会重发） */ }
    }

    function onEngineMessage(ev) {
        if (!iframe || ev.source !== iframe.contentWindow) return;
        const d = ev.data;
        if (!d || typeof d !== 'object') return;

        switch (d.type) {
            case 'boot':
                iframeBooted = true;
                // 引擎脚本就位：立刻让它开始下载模型 + 建会话
                if (!engineReady) sendEngine({ type: 'init' });
                break;

            case 'progress':
                if (!engineReady) {
                    // 模型下载有真实字节进度，放在第二行（主文案仍是"在加载什么"）
                    const pct = typeof d.pct === 'number' ? Math.round(d.pct * 100) + '%' : '';
                    showLoading(d.text || '正在加载识别引擎…', pct);
                }
                break;

            case 'ready':
                engineReady = true;
                if (engineReadyResolve) engineReadyResolve();
                engineReadyPromise = null;
                // 已经选了图：紧接着就会开跑，别在这里闪一下空态
                if (!result && !src) {
                    hideLoading();
                    showEmpty();
                }
                break;

            case 'step':
                if (d.id === currentJobId) {
                    stepCount++;
                    setLoadingText(d.text);
                }
                break;

            case 'result':
                if (d.id !== currentJobId) return;
                onResult(d.payload, d.id);
                break;

            case 'error':
                if (d.id === null || d.id === undefined) {
                    // 加载期出错（模型没下来 / wasm 初始化失败）：提示 + 允许重试
                    hideLoading();
                    engineReadyReject && engineReadyReject(new Error(d.message));
                    engineReadyPromise = null;
                    engineReadyResolve = null;
                    engineReadyReject = null;
                    showError(engineErrorText(d.message));
                    if (!result) showEmpty();
                } else if (d.id === currentJobId) {
                    hideLoading();
                    if (batch && d.id === batchJobId) {
                        // 批量里某一张失败不该打断整批：记一笔、接着跑下一张
                        const it = batch.items[batch.i];
                        if (it) { it.status = 'error'; it.err = d.message; }
                        batch.i++;
                        renderBatch();
                        runBatchNext();
                        break;
                    }
                    showError('识别失败：' + d.message);
                    if (!result) showEmpty();
                    els.retryBtn.disabled = !src;
                }
                break;
            case 'embedProgress':
                onEmbedProgress(d.text);
                break;
            case 'embedResult':
                if (d.id !== embedId) return;
                onEmbedResult(d.vec, d.ms);
                break;
            case 'embedError':
                if (d.id !== embedId) return;
                embedding = false;
                els.findBtn.disabled = false;
                els.findBtn.textContent = '找相似的';
                els.similarMeta.textContent = '';
                showError('相似检索失败：' + d.message);
                break;
        }
    }

    function engineErrorText(msg) {
        let text = '识别引擎加载失败：' + msg;
        if (location.protocol === 'file:') {
            text += '\n（用 file:// 直接打开网页时，浏览器禁止读取模型文件；请用本地服务器或线上地址打开）';
        }
        return text;
    }

    /**
     * 等引擎就绪。
     * ★ 必须处理"引擎加载失败后再点重新识别"：失败时 initPromise 会被置空，
     *   这里补发一次 init，让引擎重新下载/重建会话（第一次断网、第二次连上很常见）。
     */
    function waitEngine() {
        if (engineReady) return Promise.resolve();
        ensureIframe();
        if (iframeBooted && !engineReady) sendEngine({ type: 'init' });
        if (!engineReadyPromise) {
            engineReadyPromise = new Promise(function (resolve, reject) {
                engineReadyResolve = resolve;
                engineReadyReject = reject;
            });
        }
        return engineReadyPromise;
    }

    /* ============================ 图片输入 ============================ */

    function handleFiles(files) {
        if (!files || !files.length) return;
        const imgs = [];
        for (let i = 0; i < files.length; i++) {
            const f = files[i];
            const isImage = /^image\//.test(f.type || '') ||
                /\.(jpe?g|png|webp|bmp|gif|avif|heic|heif)$/i.test(f.name || '');
            if (isImage) imgs.push(f);
        }
        if (!imgs.length) {
            showError('请选择图片文件。');
            return;
        }
        // 一次拖进来多张 = 批量录入（单张仍是原来的"进去就出结果"）
        if (imgs.length > 1) startBatch(imgs);
        else loadFile(imgs[0]);
    }

    function loadFile(file) {
        // 从批量切回单张：先把批量表收掉
        if (batch) { batch = null; els.batch.classList.remove('show'); }
        clearError();
        showLoading('正在读取图片…', '');
        decodeImage(file).then(function (bmp) {
            const fitted = fitToCanvas(bmp);
            if (bmp.close) { try { bmp.close(); } catch (e) { } }
            src = fitted;
            srcSeq++;
            imgQuality = computeQuality(fitted.canvas);   // "拍不清"的分型提示要用
            resetSimilar();                              // 换图 = 上一张的相似结果作废
            if (els.similar) els.similar.classList.add('show');
            shownMode = null;         // 换了图：下一帧必须淡入
            result = null;
            noteImg = null;
            previewNoteUrl = '';
            pickedIndex = 0;
            overrideText = null;
            stepCount = 0;
            els.drop.classList.add('has-image');
            els.seg.classList.add('show');
            setPreviewMode('orig');
            showLoading('正在准备识别引擎…', engineReady ? '' : '首次需要下载模型');
            // ★ 解码失败与引擎失败的提示必须分开：合成一条链会把"模型没下载成功"
            //   报成"图片读取失败"，用户按提示换图片，怎么换都没用。
            return waitEngine().then(function () {
                clearError();
                startRecognize();
            }, function () {
                // 引擎加载失败：onEngineMessage 里已经写了具体原因，这里只收掉 loading
                hideLoading();
                if (!result) showEmpty();
            });
        }).catch(function (e) {
            hideLoading();
            showError('图片读取失败：' + errText(e));
        });
    }

    /* ============================ 批量录入 ============================ */

    /**
     * 一次拖进来多张 = 批量。左边照常显示"正在识别的那张"，右边换成一张表。
     *
     * ★ 必须**串行**：引擎那边一次只跑一张（onnx 推理中途打断会把会话搞坏），
     *   所以这里是"发一张 → 等结果 → 记一行 → 下一张"。
     * ★ 绝不写库：只出表格和 CSV，用户自己核对后再决定要不要录进藏品。
     */
    function startBatch(files) {
        const list = Array.prototype.slice.call(files, 0, 40);
        batch = {
            items: list.map(function (f) {
                return { file: f, name: f.name || '（粘贴的图片）', status: 'pending', serial: '', conf: 0, own: null, ms: 0, err: '' };
            }),
            i: 0
        };
        els.result.classList.remove('show');
        els.empty.style.display = 'none';
        els.batch.classList.add('show');
        if (els.similar) els.similar.classList.remove('show');
        resetSimilar();
        hideLoading();
        clearError();
        renderBatch();
        runBatchNext();
    }

    function exitBatch() {
        batch = null;
        els.batch.classList.remove('show');
        els.batchList.innerHTML = '';
        if (!result) showEmpty();
        else els.result.classList.add('show');
    }

    function runBatchNext() {
        if (!batch) return;
        if (batch.i >= batch.items.length) {
            hideLoading();
            setBatchHead('批量识别完成');
            renderBatch();
            return;
        }
        renderBatch();
        const it = batch.items[batch.i];
        it.status = 'running';
        renderBatch();
        showLoading('正在识别第 ' + (batch.i + 1) + ' / ' + batch.items.length + ' 张…', it.name);
        waitEngine().then(runBatchItem, function () {
            // 引擎都没起来：整批没法跑，直接把当前这张标失败并停在这
            it.status = 'error';
            it.err = '识别引擎加载失败';
            hideLoading();
            renderBatch();
        });
    }

    function runBatchItem() {
        if (!batch) return;
        const it = batch.items[batch.i];
        decodeImage(it.file).then(function (bmp) {
            const fitted = fitToCanvas(bmp);
            if (bmp.close) { try { bmp.close(); } catch (e) { } }
            src = fitted;
            srcSeq++;
            imgQuality = computeQuality(fitted.canvas);
            shownMode = null;
            result = null;
            noteImg = null;
            previewNoteUrl = '';
            els.drop.classList.add('has-image');
            els.seg.classList.add('show');
            setPreviewMode('orig');
            const data = fitted.canvas.getContext('2d').getImageData(0, 0, src.w, src.h);
            const copy = new Uint8Array(data.data);
            const id = ++jobSeq;
            currentJobId = id;
            batchJobId = id;
            sendEngine({ type: 'run', id: id, data: copy.buffer, w: src.w, h: src.h, ch: 4 }, [copy.buffer]);
        }).catch(function (e) {
            it.status = 'error';
            it.err = errText(e);
            batch.i++;
            renderBatch();
            runBatchNext();
        });
    }

    function onBatchResult(payload) {
        if (!batch) return;
        const it = batch.items[batch.i];
        if (it) {
            const cands = (payload && payload.cands) || [];
            const cand = cands[0];
            it.status = cand ? 'done' : 'empty';
            it.ms = (payload && payload.ms) || 0;
            if (cand) {
                it.serial = cand.text;
                it.conf = cand.conf;
                it.own = lookupOwned(cand.norm || textToNorm(cand.text))[0] || null;
            }
        }
        hideLoading();
        batch.i++;
        renderBatch();
        runBatchNext();
    }

    function setBatchHead(text) {
        if (els.batchTitle) els.batchTitle.textContent = text || '批量识别';
    }

    function renderBatch() {
        if (!batch) return;
        const done = batch.items.filter(function (x) { return x.status !== 'pending' && x.status !== 'running'; }).length;
        const ok = batch.items.filter(function (x) { return x.status === 'done'; }).length;
        els.batchCount.textContent = done + ' / ' + batch.items.length + '，识别到 ' + ok + ' 张';
        if (done < batch.items.length) setBatchHead('批量识别');
        els.batchList.innerHTML = '';
        batch.items.forEach(function (it, i) {
            const row = document.createElement('div');
            row.className = 'ocr-batch-row ' + it.status;
            let right;
            if (it.status === 'done') {
                right = '<span class="ocr-batch-serial">' + esc(it.serial) + '</span>'
                    + '<span class="ocr-batch-conf">' + (it.conf * 100).toFixed(1) + '%</span>'
                    + '<span class="ocr-batch-own ' + (it.own ? 'hit' : 'miss') + '">'
                    + (it.own ? '已收藏' : '未收藏') + '</span>';
            } else if (it.status === 'running') {
                right = '<span class="ocr-batch-hint">识别中…</span>';
            } else if (it.status === 'empty') {
                right = '<span class="ocr-batch-hint">没识别到冠号</span>';
            } else if (it.status === 'error') {
                right = '<span class="ocr-batch-hint err">' + esc(it.err || '失败') + '</span>';
            } else {
                right = '<span class="ocr-batch-hint">等待</span>';
            }
            row.innerHTML = '<span class="ocr-batch-no">' + (i + 1) + '</span>'
                + '<span class="ocr-batch-name">' + esc(it.name) + '</span>'
                + right;
            els.batchList.appendChild(row);
        });
    }

    function batchRowsText(sep) {
        if (!batch) return '';
        const lines = [];
        batch.items.forEach(function (it, i) {
            lines.push([
                String(i + 1),
                it.name,
                it.status === 'done' ? it.serial : '',
                it.status === 'done' ? it.conf.toFixed(3) : '',
                it.own ? '已收藏' : '未收藏',
                it.own ? it.own.condition : '',
                it.own ? it.own.price : '',
                it.status === 'done' ? String(it.ms) : '',
                it.status === 'error' ? it.err : ''
            ].join(sep));
        });
        return lines.join('\r\n');
    }

    function exportBatchCsv() {
        if (!batch) return;
        const head = ['序号', '文件', '冠号', '置信度', '是否已收藏', '评级', '买入价', '用时(ms)', '备注'].join(',');
        const body = batchRowsText(',');
        // BOM：Excel 双击打开中文不乱码
        const blob = new Blob(['\ufeff' + head + '\r\n' + body], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ocr-batch-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function decodeImage(file) {
        if (window.createImageBitmap) {
            // imageOrientation:'from-image'：手机拍的竖图带 EXIF 旋转，不解的话冠号会躺倒
            return createImageBitmap(file, { imageOrientation: 'from-image' })
                .catch(function () { return decodeViaImg(file); });
        }
        return decodeViaImg(file);
    }

    function decodeViaImg(file) {
        return new Promise(function (resolve, reject) {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
            img.onerror = function () {
                URL.revokeObjectURL(url);
                reject(new Error('浏览器打不开这种图片格式'));
            };
            img.src = url;
        });
    }

    function fitToCanvas(img) {
        const w0 = img.width || img.naturalWidth;
        const h0 = img.height || img.naturalHeight;
        const s = Math.min(1, IMG_MAX_SIDE / Math.max(w0, h0));
        const w = Math.max(1, Math.round(w0 * s));
        const h = Math.max(1, Math.round(h0 * s));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        return { canvas: c, w: w, h: h };
    }

    /* ============================ 识别 ============================ */

    function startRecognize() {
        if (!src) return;
        clearError();
        els.retryBtn.disabled = true;
        showLoading('正在定位票面…', '整张图都在本机计算，不放心的可以断网');
        const data = src.canvas.getContext('2d').getImageData(0, 0, src.w, src.h);
        // ★ 拷一份再传：transfer 会把 buffer 从这边 detach 掉，而原图还要留着画预览
        const copy = new Uint8Array(data.data);
        const id = ++jobSeq;
        currentJobId = id;
        stepCount = 0;
        sendEngine({ type: 'run', id: id, data: copy.buffer, w: src.w, h: src.h, ch: 4 }, [copy.buffer]);
    }

    function onResult(payload, id) {
        // 批量模式下结果进队列表格，不走单张那套渲染
        if (batch && id === batchJobId) { onBatchResult(payload); return; }
        hideLoading();
        els.retryBtn.disabled = false;
        result = payload || { cands: [] };
        pickedIndex = 0;
        overrideText = null;
        prepareNoteImage(result.preview);
        renderResult();
        drawPreview();
    }

    function prepareNoteImage(preview) {
        if (!preview || !preview.url) {
            previewNoteUrl = '';
            noteImg = null;
            return;
        }
        if (preview.url === previewNoteUrl && noteImg) return;   // 同一张图，已经解码过
        noteImg = null;
        previewNoteUrl = preview.url;
        const img = new Image();
        img.onload = function () {
            if (previewNoteUrl === preview.url) {
                noteImg = img;
                drawPreview();
            }
        };
        img.src = preview.url;
    }

    /* ============================ 结果渲染 ============================ */

    function currentCand() {
        if (!result || !result.cands || !result.cands.length) return null;
        return result.cands[Math.min(pickedIndex, result.cands.length - 1)];
    }

    function displayText() {
        if (overrideText) return overrideText;
        const c = currentCand();
        return c ? c.text : '';
    }

    function statusInfo(c) {
        if (c.status === 'auto') return { text: '可信', cls: 'ok' };
        if (c.status === 'label') return { text: '来自评级标签', cls: 'warn' };
        if (c.status === 'whole') return { text: '来自整图', cls: 'warn' };
        return { text: '待核对', cls: 'warn' };
    }

    /* ====================== 站内对账（按冠号查有没有） ====================== */

    /**
     * 冠号的归一化：全角/罗马字形/空格/大小写全部抹平，只剩 0-9A-Z。
     * 站内搜索用的 normalizeForSearch 已经做了去空白 + 小写，但它那套 foldCompat
     * 不展开罗马数字字形（ⅧⅨⅩ 会原样留下、最后被剥成空串），所以这里先自己做一次
     * NFKC —— ⅧⅨⅩ 变成 VIII IX X，才可能和 OCR 输出的 ASCII 字母比得上。
     */
    function normKey(v) {
        const raw = (v === null || v === undefined) ? '' : String(v).normalize('NFKC');
        const s = (typeof normalizeForSearch === 'function')
            ? normalizeForSearch(raw)
            : raw.toLowerCase();
        return s.toUpperCase().replace(/[^0-9A-Z]/g, '');
    }

    /**
     * 把归一化冠号拆成「字母部分 + 末尾数字」。
     * 冠号里的罗马数字在站内是单个字形（ⅧⅨⅩ），NFKC 展开后是 VIIIIXX；
     * OCR 模型只会输出 ASCII 字母（ⅧⅨⅩ → VIIIXX，少了 Ⅸ 里那个 I），
     * 两边归一化后必然差一两个字母 —— 所以要拆开来分开比。
     */
    function splitSerial(key) {
        const m = /^(.*?)(\d+)$/.exec(key);
        return m ? { head: m[1], num: m[2] } : { head: key, num: '' };
    }

    /** 编辑距离：只比 4~10 个字符的冠字部分，O(nm) 在这里完全可以忽略 */
    function editDistance(a, b) {
        if (a === b) return 0;
        if (!a.length) return b.length;
        if (!b.length) return a.length;
        let prev = [];
        for (let j = 0; j <= b.length; j++) prev[j] = j;
        for (let i = 1; i <= a.length; i++) {
            const cur = [i];
            for (let j = 1; j <= b.length; j++) {
                const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
            }
            prev = cur;
        }
        return prev[b.length];
    }

    /**
     * 在站内全部藏品里按冠号对账。
     * 遍历方式与 search.js 的"按冠字号搜索"同一套数据形状：
     *   getData(dataKey).series[].varieties[].copies[] 或 series[].copies[]
     * 返回 [{name, series, condition, price, date, copyId}]，可能多件（同号多收藏）。
     */
    function lookupOwned(norm) {
        const out = [];
        if (!norm) return out;
        if (typeof getData !== 'function' || typeof getAllDataKeys !== 'function') return out;
        // 数字部分（号码）必须一模一样，字母部分（冠字）容许差一两个字母：
        // 这是罗马数字字形 vs ASCII 的唯一可行折中，且号码有 4 位以上时几乎不会误配。
        const q = splitSerial(norm);
        const maxEdits = Math.max(1, Math.min(2, Math.floor((q.head.length || 0) / 4)));
        const sameSerial = function (dk) {
            if (dk === norm) return true;
            if (!q.num || q.num.length < 4) return false;
            const d = splitSerial(dk);
            if (d.num !== q.num) return false;
            return editDistance(d.head, q.head) <= maxEdits;
        };
        let keys;
        try { keys = getAllDataKeys() || []; } catch (e) { return out; }
        for (let k = 0; k < keys.length; k++) {
            let data;
            try { data = getData(keys[k]); } catch (e) { continue; }
            if (!data || !data.series) continue;
            for (let si = 0; si < data.series.length; si++) {
                const series = data.series[si];
                const groups = series.varieties
                    ? series.varieties.map(function (v) { return { v: v, copies: v.copies || [] }; })
                    : [{ v: null, copies: series.copies || [] }];
                for (let gi = 0; gi < groups.length; gi++) {
                    const copies = groups[gi].copies;
                    for (let ci = 0; ci < copies.length; ci++) {
                        const copy = copies[ci];
                        if (!copy || !copy.version) continue;
                        if (!sameSerial(normKey(copy.version))) continue;
                        out.push({
                            name: groups[gi].v ? (groups[gi].v.varietyName || '') : (series.seriesName || ''),
                            series: series.seriesName || '',
                            condition: copy.condition || '',
                            price: copy.price || '',
                            date: copy.purchaseDate || '',
                            copyId: copy.copyId || ''
                        });
                    }
                }
            }
            // 同号多件都列出来没意义，前端只显示第一件 + 总数（见 renderOwn）
            if (out.length > 20) break;
        }
        return out;
    }

    function renderOwn(cand) {
        const el = els.own;
        if (!el) return;
        if (!cand) { el.style.display = 'none'; el.innerHTML = ''; return; }
        const norm = overrideText ? textToNorm(overrideText) : (cand.norm || textToNorm(cand.text));
        const hits = lookupOwned(norm);
        el.style.display = '';
        if (!hits.length) {
            el.className = 'ocr-own miss';
            el.innerHTML = '<span class="ocr-own-tag">未收藏</span>站内还没有这个冠号';
            // 站内数据是 72 个文件并发注入的，工具开得快时会早于数据就绪 —— 那时
            // 对账全是"未收藏"，用户会以为没收藏。补几次：真收藏了会自己翻成"已收藏"。
            [400, 1200, 2600].forEach(function (ms) {
                setTimeout(function () {
                    if (el.className.indexOf('hit') >= 0) return;
                    if (currentCand() !== cand) return;
                    if (lookupOwned(norm).length) renderOwn(cand);
                }, ms);
            });
            return;
        }
        const h = hits[0];
        const bits = [];
        if (h.condition) bits.push(h.condition);
        if (h.price) bits.push(h.price);
        if (h.date) bits.push(h.date);
        el.className = 'ocr-own hit';
        el.innerHTML = '<span class="ocr-own-tag">已收藏</span>'
            + '<span class="ocr-own-name">' + esc(h.name) + (hits.length > 1 ? ' 等 ' + hits.length + ' 件' : '') + '</span>'
            + (bits.length ? '<span class="ocr-own-meta">' + esc(bits.join(' · ')) + '</span>' : '');
    }

    /* ============== 以图找藏品（DINOv2 图像向量 + 站内索引） ============== */

    let dinoIndex = null;      // 站内索引（懒加载，约 1MB：硬币 + 纸币，正反面各一条）
    let similarState = null;   // { list: [{it, score}], ms, hits }
    let embedId = 0;           // 当前这次向量计算的 id（丢弃过期结果）
    let embedding = false;

    // 相似度下限：达到就列出来，不再固定"前 5"——前 5 会把"确实很像"的 8 条砍掉。
    // 反过来，命中不足 5 条时补到 5 条，否则只有 1、2 行时用户没法比较。
    const SIMILAR_MIN = 0.80;
    const SIMILAR_MIN_ROWS = 5;

    function loadDinoIndex() {
        if (dinoIndex) return Promise.resolve(dinoIndex);
        // ★ 不能写 force-cache：索引会随藏品数据被 CI 重建，吃缓存就成了"新加的搜不到"。
        //   交给浏览器/SW 正常协商（1MB，且只在点「找相似的」时取一次，页面内缓存住）。
        return fetch('ocr/dino-index.json')
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(function (d) {
                dinoIndex = (d && d.items) ? d : { items: [] };
                // 分类计数在这里一次算完（渲染时只读）
                const cnt = { coin: 0, note: 0, other: 0 };
                for (let i = 0; i < dinoIndex.items.length; i++) {
                    const k = dinoIndex.items[i].k;
                    if (k === 'coin' || k === 'note') cnt[k]++; else cnt.other++;
                }
                dinoIndex.counts = cnt;
                return dinoIndex;
            });
    }

    function resetSimilar() {
        similarState = null;
        embedding = false;
        if (!els.similar) return;
        els.similarList.innerHTML = '';
        els.similarMeta.textContent = '';
        els.findBtn.disabled = false;
        els.findBtn.textContent = '找相似的';
    }

    function findSimilar() {
        if (!src) { showError('先放一张图片。'); return; }
        if (embedding) return;
        clearError();
        embedding = true;
        els.findBtn.disabled = true;
        els.findBtn.textContent = '算图中…';
        els.similarMeta.textContent = '第一次要点时间：要下图像模型（约 23MB）';
        els.similar.classList.add('show');
        const data = src.canvas.getContext('2d').getImageData(0, 0, src.w, src.h);
        const copy = new Uint8Array(data.data);
        embedId = ++jobSeq;
        sendEngine({ type: 'embed', id: embedId, data: copy.buffer, w: src.w, h: src.h, ch: 4 }, [copy.buffer]);
    }

    function onEmbedProgress(text) {
        if (embedding && text) els.similarMeta.textContent = text;
    }

    function onEmbedResult(vec, ms) {
        embedding = false;
        els.findBtn.disabled = false;
        els.findBtn.textContent = '再找一次';
        loadDinoIndex().then(function (idx) {
            const list = [];
            for (let k = 0; k < idx.items.length; k++) {
                const it = idx.items[k];
                const v = it.v || [];
                let s = 0;
                const m = Math.min(v.length, vec.length);
                // 索引里存的是"归一化后 ×127 的 int8"，所以点积 /127 就是余弦
                for (let i = 0; i < m; i++) s += (v[i] / 127) * vec[i];
                list.push({ it: it, score: s });
            }
            list.sort(function (a, b) { return b.score - a.score; });
            // 先按"≥80%"全收，再在不足 5 条时补齐
            const hits = [];
            for (let i = 0; i < list.length; i++) {
                if (list[i].score >= SIMILAR_MIN) hits.push(list[i]);
            }
            const shown = (hits.length >= SIMILAR_MIN_ROWS) ? hits : list.slice(0, SIMILAR_MIN_ROWS);
            similarState = {
                list: shown,
                ms: ms,
                hits: hits.length,
                total: list.length,
                counts: idx.counts || null
            };
            renderSimilar();
        }).catch(function (e) {
            els.similarMeta.textContent = '索引没加载成功';
            showError('相似检索失败：' + ((e && e.message) || e));
        });
    }

    function renderSimilar() {
        const wrap = els.similarList;
        if (!wrap) return;
        wrap.innerHTML = '';
        if (!similarState) { els.similarMeta.textContent = ''; return; }
        const c = similarState.counts;
        const scope = '索引 ' + (similarState.total || 0) + ' 件'
            + (c ? '（硬币 ' + c.coin + ' · 纸币 ' + c.note + (c.other ? ' · 其它 ' + c.other : '') + '）' : '');
        const tail = (similarState.ms || 0) + ' 毫秒';
        els.similarMeta.textContent = (similarState.hits >= SIMILAR_MIN_ROWS)
            ? scope + '；≥80% 共 ' + similarState.hits + ' 件 · ' + tail
            : scope + '；没有 ≥80% 的，最像的 ' + (similarState.list || []).length + ' 件 · ' + tail;
        const list = similarState.list || [];
        if (!list.length) {
            wrap.innerHTML = '<div class="ocr-similar-empty">收藏里还没有可比对的条目</div>';
            return;
        }
        list.forEach(function (row) {
            const it = row.it || {};
            const pct = Math.max(0, Math.round(row.score * 100));
            // 索引里正反两面各一条，名字上要标出来，否则同一品种会出现两行一样的标题
            const name = (it.n || '') + (it.b ? '（背面）' : '');
            const el = document.createElement('div');
            el.className = 'ocr-similar-row';
            el.innerHTML = '<img class="ocr-similar-thumb" src="' + esc(it.i || '') + '" alt="" loading="lazy">'
                + '<span class="ocr-similar-body">'
                + '<span class="ocr-similar-line">'
                + '<span class="ocr-similar-name">' + esc(name) + '</span>'
                + '<span class="ocr-similar-pct' + (pct >= 85 ? ' near' : '') + '">' + pct + '%</span>'
                + '</span>'
                + '<span class="ocr-similar-sub">' + esc([it.y, it.g].filter(Boolean).join(' · ')) + '</span>'
                + '</span>';
            wrap.appendChild(el);
        });
    }

    /* ==================== 拍不清的判断（纯图像指标） ==================== */

    /**
     * 在长边 480 的灰度图上算两个指标：
     *   lapVar —— 拉普拉斯响应的方差，越小越糊（<90 基本是虚焦/手抖）
     *   glare  —— "接近纯白且几乎无彩"的像素占比，高就是反光/过曝
     * 只用来**提示**，不参与打分：判错顶多多一句废话，不会影响识别结果。
     */
    function computeQuality(cv) {
        try {
            const maxSide = 480;
            const s = Math.min(1, maxSide / Math.max(cv.width, cv.height));
            const w = Math.max(16, Math.round(cv.width * s));
            const h = Math.max(16, Math.round(cv.height * s));
            const tmp = document.createElement('canvas');
            tmp.width = w; tmp.height = h;
            const ctx = tmp.getContext('2d');
            ctx.drawImage(cv, 0, 0, w, h);
            const d = ctx.getImageData(0, 0, w, h).data;
            const gray = new Float32Array(w * h);
            let bright = 0;
            for (let i = 0, p = 0; i < w * h; i++, p += 4) {
                const r = d[p], g = d[p + 1], b = d[p + 2];
                gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
                const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
                const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
                if (mx >= 248 && (mx - mn) <= 14) bright++;
            }
            let sum = 0, sum2 = 0, n = 0;
            for (let y = 1; y < h - 1; y++) {
                for (let x = 1; x < w - 1; x++) {
                    const i = y * w + x;
                    const v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
                    sum += v; sum2 += v * v; n++;
                }
            }
            const mean = n ? sum / n : 0;
            const lapVar = n ? Math.max(0, sum2 / n - mean * mean) : 0;
            return { lapVar: Math.round(lapVar), glare: bright / (w * h) };
        } catch (e) {
            return null;
        }
    }

    /** 一句话说明"这张图为什么可能不准"。没有明显问题时返回空串。 */
    function qualityHint(hasResult) {
        const q = imgQuality;
        if (!q) return '';
        // ★ 阈值是拿实测数据定的（长边 480 上的拉普拉斯方差）：
        //   原图 9542~15647；缩到 25% 再放大 4918~8119；12% 2341~4167；6% 445~840。
        //   所以 "800 以下=明显糊"、"1200 以下=偏糊"，再往下就全是糊图了。
        const veryBlur = q.lapVar < 800;
        const blur = q.lapVar < 1200;
        const glare = q.glare >= 0.18;
        if (!hasResult) {
            if (veryBlur) return '照片偏糊：手稳一点、点一下屏幕对焦后再拍';
            if (glare) return '画面有强反光：换个角度，别让灯光直射票面';
            if (blur) return '照片略糊，冠号可能看不清：靠近一点或重新对焦';
            return '';
        }
        const cand = currentCand();
        // 有结果时只在"糊 + 置信度也不高"才提糊：置信度 0.99 旁边挂一句"可能不准"是自相矛盾
        if (veryBlur || (blur && cand && cand.conf < 0.9)) return '照片偏糊，结果可能不准';
        // 冠号框贴着摆正图的边：多半是票面被框少了一截，冠号被切掉一半
        const note = result && result.note;
        if (note && cand && cand.box) {
            const ex = note.w * 0.015, ey = note.h * 0.015;
            if (cand.box[0] <= ex || cand.box[1] <= ey || cand.box[2] >= note.w - ex || cand.box[3] >= note.h - ey) {
                return '冠号贴着票面边缘，可能被裁掉了一截';
            }
        }
        if (glare) return '画面有强反光，冠号可能被挡住';
        return '';
    }

    /** 候选编号：①②③…（超过 20 个就退回普通数字） */
    const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
    function circled(i) {
        return i < CIRCLED.length ? CIRCLED.charAt(i) : String(i + 1);
    }

    function renderResult() {
        if (!result) { els.result.classList.remove('show'); return; }
        els.result.classList.add('show');
        els.empty.style.display = 'none';

        const cands = result.cands || [];
        const cand = currentCand();

        if (!cand) {
            els.serial.textContent = '没识别到冠号';
            els.serial.classList.add('empty');
            els.status.textContent = '无结果';
            els.status.className = 'ocr-status weak';
            // ★ 失败也要分型：糊了 / 反光了 / 真的没有，三种应对完全不同，
            //   只给一句"没找到"等于让用户自己猜。
            const why = qualityHint(false);
            els.meta.textContent = '用时 ' + (result.ms || 0) + ' 毫秒'
                + (why ? '' : '，试试让票面占满画面、避开反光');
            els.quality.textContent = why;
            els.quality.classList.toggle('show', !!why);
            els.altsBlock.style.display = 'none';
            els.candsBlock.style.display = 'none';
            if (els.own) els.own.style.display = 'none';
            els.copyBtn.disabled = true;
            els.jsonBtn.disabled = false;
            return;
        }

        els.serial.classList.remove('empty');
        els.serial.textContent = displayText();

        const st = statusInfo(cand);
        els.status.textContent = st.text;
        els.status.className = 'ocr-status ' + st.cls;

        // 一句话说清"几处、多可信、多快"：共识别到2处冠号，置信度0.994，用时4857毫秒
        let meta = '共识别到' + cands.length + '处冠号，置信度' + cand.conf.toFixed(3);
        if (result.ms) meta += '，用时' + result.ms + '毫秒';
        if (result.view && !result.view.hasNote) meta += '，未定位到票面（整图识别）';
        els.meta.textContent = meta;

        // 质量提示（明显糊/反光/冠号贴边才出现，正常图不占版面）
        const why = qualityHint(true);
        els.quality.textContent = why;
        els.quality.classList.toggle('show', !!why);

        // 站内对账：已收藏就报评级/买入价，没有就说没有
        renderOwn(cand);

        els.copyBtn.disabled = false;
        els.jsonBtn.disabled = false;

        // 备选：同一处冠号里 Ⅴ/Ⅵ、Ⅸ/Ⅹ 这类只差一个 Ⅰ 的字形，点一下换过去
        const alts = cand.alts || [];
        els.altsBlock.style.display = alts.length ? '' : 'none';
        els.alts.innerHTML = '';
        alts.forEach(function (t) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ocr-alt';
            b.textContent = t;
            b.addEventListener('click', function () {
                overrideText = (overrideText === t) ? null : t;
                renderResult();
                drawPreview();
            });
            els.alts.appendChild(b);
        });

        // 其它候选（连体钞一张上有多个冠号时全部列出来，点哪条哪条当主结果）
        // ★ 每条前面带 ①②③，和图上框的编号一一对应：一张图上有三处冠号时，
        //   "刚才看的是哪一处"靠编号就能对上，不用来回猜。
        els.candsBlock.style.display = cands.length > 1 ? '' : 'none';
        els.cands.innerHTML = '';
        cands.forEach(function (c, i) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ocr-cand' + (i === pickedIndex ? ' active' : '');
            b.innerHTML = '<span class="ocr-cand-no">' + circled(i) + '</span>'
                + '<span class="ocr-cand-text">' + esc(c.text) + '</span>'
                + '<span class="ocr-cand-meta">' + (c.conf * 100).toFixed(1) + '%</span>';
            b.addEventListener('click', function () {
                pickedIndex = i;
                overrideText = null;
                renderResult();
                // ★ 切另一处冠号：底图没变、只是框挪了位置 —— 不淡入。
                //   只有「放大」是例外，那一档画的是别的裁剪区域，图确实换了。
                drawPreview(previewMode === 'zoom');
            });
            els.cands.appendChild(b);
        });
    }

    /** 复制 JSON 的内容：只保留"能复现这次判断"的字段，不把内部调试量倒出去 */
    function resultJson() {
        const cands = (result && result.cands) || [];
        const cand = currentCand();
        const out = {
            tool: 'OCR识别',
            engine: 'Numis Eye 1.0',
            serial: displayText() || '',
            normalized: cand ? (overrideText ? textToNorm(overrideText) : cand.norm) : '',
            confidence: cand ? Number(cand.conf.toFixed(4)) : null,
            status: cand ? cand.status : 'none',
            candidates: cands.length,
            noteLocated: !!(result.view && result.view.hasNote),
            imageSize: src ? [src.w, src.h] : null,
            ms: result.ms || 0,
            alternatives: cand ? (cand.alts || []) : [],
            details: cands.map(function (c) {
                return {
                    text: c.text,
                    normalized: c.norm,
                    confidence: Number(c.conf.toFixed(4)),
                    status: c.status,
                    box: (c.box || []).map(function (v) { return Math.round(v); })
                };
            })
        };
        return out;
    }

    /* ============================ 画布预览 ============================ */

    // ★ 双层画布：两层都绝对定位居中、max-width/height 100%，靠透明度互换。
    //   但**只在"图真的换了"的时候才淡入**（首张、换图、进出「放大」）；
    //   「原图 ↔ 摆正」是同一张票面上的两种看法，底的图没变、只是框的位置挪了，
    //   这时候整张图淡出淡入反而像闪了一下 —— 直接原地重绘，只有框会动。
    let frontCanvas = null;
    let backCanvas = null;
    let shownMode = null;    // 当前可见层画的是哪个模式
    let shownSeq = -1;       // 当前可见层对应第几张图（loadFile / clearImage 时 +1）
    let srcSeq = 0;

    function initLayers() {
        if (frontCanvas) return;
        frontCanvas = els.canvas;
        backCanvas = els.canvasBuf;
        frontCanvas.style.opacity = '0';
        backCanvas.style.opacity = '0';
    }

    function moveSegPill() {
        const active = els.seg.querySelector('.ocr-seg-btn.active');
        if (!active) return;
        els.segPill.style.width = active.offsetWidth + 'px';
        els.segPill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    }

    function setPreviewMode(mode) {
        previewMode = mode;
        const btns = els.seg.querySelectorAll('.ocr-seg-btn');
        for (let i = 0; i < btns.length; i++) {
            btns[i].classList.toggle('active', btns[i].getAttribute('data-mode') === mode);
        }
        moveSegPill();
        drawPreview();
    }

    function themeColor() {
        const v = getComputedStyle(document.documentElement).getPropertyValue('--theme');
        return (v && v.trim()) || '#1677ff';
    }

    function drawPreview(forceFade) {
        if (!src || !built) return;
        initLayers();

        // 什么时候值得淡入：第一次画、换了另一张图、切换了预览档位（原图/摆正/放大）。
        // ★ 点候选列表换个冠号**不算** —— 底图没变，只是框的位置挪了，整张图闪一下
        //   反而碍眼；只有"放大"那一档换个冠号会换裁剪区域，由调用方传 forceFade。
        const fade = !!forceFade
            || shownMode === null
            || shownSeq !== srcSeq
            || shownMode !== previewMode;

        const canvas = fade ? backCanvas : frontCanvas;
        const ctx = canvas.getContext('2d');
        const stage = els.stage;
        const maxW = Math.max(200, (stage.clientWidth || 520) - 2);
        const maxH = Math.max(160, (stage.clientHeight || 360) - 2);
        const cand = currentCand();

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // "摆正/放大"要引擎给的票面预览；没有就退回原图（不会空白）
        if (previewMode !== 'orig' && noteImg && result && result.preview) {
            if (previewMode === 'zoom' && cand) drawZoom(ctx, canvas, maxW, maxH, cand);
            else drawNote(ctx, canvas, maxW, maxH, cand);
        } else {
            drawOriginal(ctx, canvas, maxW, maxH, cand);
        }

        if (fade) {
            // 画完才交换两层：新的一层淡入、旧的淡出
            canvas.style.opacity = '1';
            frontCanvas.style.opacity = '0';
            const tmp = frontCanvas;
            frontCanvas = backCanvas;
            backCanvas = tmp;
        } else {
            // 原地重绘：图上不闪，只有框跟着换位置
            canvas.style.opacity = '1';
        }
        shownMode = previewMode;
        shownSeq = srcSeq;
    }

    function fitCanvas(canvas, imW, imH, maxW, maxH) {
        const s = Math.min(maxW / imW, maxH / imH, 3);
        canvas.width = Math.max(1, Math.round(imW * s));
        canvas.height = Math.max(1, Math.round(imH * s));
        return s;
    }

    function strokeQuadRect(ctx, r, s, color, width) {
        if (!r) return;
        ctx.save();
        ctx.translate(r.cx * s, r.cy * s);
        ctx.rotate((r.a || 0) * Math.PI / 180);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.strokeRect(-r.w * s / 2, -r.h * s / 2, r.w * s, r.h * s);
        ctx.restore();
    }

    function drawOriginal(ctx, canvas, maxW, maxH, cand) {
        const s = fitCanvas(canvas, src.w, src.h, maxW, maxH);
        ctx.drawImage(src.canvas, 0, 0, canvas.width, canvas.height);

        const view = result && result.view;
        // 票面四角：让用户知道引擎认的"纸币边界"在哪（没定位到就不画）
        if (view && view.quad) {
            ctx.beginPath();
            view.quad.forEach(function (p, i) {
                const x = p[0] * s, y = p[1] * s;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.closePath();
            ctx.strokeStyle = 'rgba(34,181,115,0.9)';
            ctx.lineWidth = Math.max(1.5, canvas.width / 500);
            ctx.stroke();
        }

        const cands = (result && result.cands) || [];
        for (let i = 0; i < cands.length; i++) {
            if (cands[i] === cand) continue;
            strokeQuadRect(ctx, cands[i].rect, s, 'rgba(150,150,150,0.85)', Math.max(1, canvas.width / 700));
        }
        if (cand) strokeQuadRect(ctx, cand.rect, s, themeColor(), Math.max(2, canvas.width / 320));

        // 编号：和右侧候选列表的 ①②③ 对应（只标"这张图上真有多处冠号"的时候）
        if (cands.length > 1) {
            const rad = Math.max(9, Math.round(canvas.width / 55));
            for (let i = 0; i < cands.length; i++) {
                const r = cands[i].rect;
                if (!r) continue;
                const active = cands[i] === cand;
                // 放在框的左上角外侧，框本身不被盖住
                const bx = Math.max(rad + 1, Math.min(canvas.width - rad - 1, r.cx * s - r.w * s / 2));
                const by = Math.max(rad + 1, Math.min(canvas.height - rad - 1, r.cy * s - r.h * s / 2));
                ctx.beginPath();
                ctx.arc(bx, by, rad, 0, Math.PI * 2);
                ctx.fillStyle = active ? themeColor() : 'rgba(70,70,70,0.82)';
                ctx.fill();
                ctx.fillStyle = '#fff';
                ctx.font = Math.round(rad * 1.15) + 'px system-ui, -apple-system, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(circled(i), bx, by + rad * 0.06);
            }
        }
    }

    function drawNote(ctx, canvas, maxW, maxH, cand) {
        const pv = result.preview;
        const s = fitCanvas(canvas, pv.w, pv.h, maxW, maxH);
        ctx.drawImage(noteImg, 0, 0, canvas.width, canvas.height);

        if (!cand || !cand.box) return;
        // box 是**摆正图**坐标，预览图是它的等比缩放版
        const ns = pv.w / result.note.w;
        const x1 = cand.box[0] * ns * s, y1 = cand.box[1] * ns * s;
        const x2 = cand.box[2] * ns * s, y2 = cand.box[3] * ns * s;
        ctx.strokeStyle = themeColor();
        ctx.lineWidth = Math.max(2, canvas.width / 320);
        ctx.strokeRect(x1, y1, Math.max(2, x2 - x1), Math.max(2, y2 - y1));
    }

    function drawZoom(ctx, canvas, maxW, maxH, cand) {
        const pv = result.preview;
        const ns = pv.w / result.note.w;
        const bx1 = cand.box[0] * ns, by1 = cand.box[1] * ns;
        const bx2 = cand.box[2] * ns, by2 = cand.box[3] * ns;
        const bw = Math.max(2, bx2 - bx1), bh = Math.max(2, by2 - by1);

        // 取景：左右各留一点（冠字号常紧贴框边），上下留出整行的高度
        let x1 = bx1 - bw * 0.10;
        let x2 = bx2 + bw * 0.06;
        let y1 = by1 - bh * 0.85;
        let y2 = by2 + bh * 0.85;
        x1 = Math.max(0, x1); y1 = Math.max(0, y1);
        x2 = Math.min(pv.w, x2); y2 = Math.min(pv.h, y2);
        const rw = Math.max(4, x2 - x1), rh = Math.max(4, y2 - y1);

        let scale = ZOOM_SCALE;
        // 别超过舞台太多（否则 CSS 再压回来，白算一遍）
        scale = Math.min(scale, Math.max(1, maxW / rw));
        canvas.width = Math.max(1, Math.round(rw * scale));
        canvas.height = Math.max(1, Math.round(rh * scale));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(noteImg, x1, y1, rw, rh, 0, 0, canvas.width, canvas.height);
    }

    /* ============================ 复制 ============================ */

    function copyText(text, tip) {
        const done = function () { toast(tip || '已复制'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
        } else {
            fallbackCopy(text, done);
        }
    }

    function fallbackCopy(text, done) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        if (ok) done(); else toast('复制失败，请手动选择文本');
    }

    /**
     * 罗马数字字形 → ASCII（Ⅰ→I、Ⅴ→V …），去掉空格与其它符号。
     * ★ 只用于「复制 JSON」里的 normalized 字段：用户要拿这串去站内搜索时，
     *   搜索栏会走 normalizeForSearch（NFKC + 去空白 + 小写），"IX06173849"
     *   能命中站里存的 "Ⅸ 06173849"。
     */
    const ROMAN_ASCII = {
        'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI',
        'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X'
    };
    function textToNorm(s) {
        let out = '';
        for (const ch of String(s || '')) out += (ROMAN_ASCII[ch] !== undefined ? ROMAN_ASCII[ch] : ch);
        return out.toUpperCase().replace(/[^0-9A-Z]/g, '');
    }
})();
