// ==================== ocr-tool.js ====================
// 「OCR识别」工具：弹窗 + 图片输入 + 隐藏 iframe 里的推理引擎 + 结果展示。
//
// 入口在「我的 → 工具箱」（settings.js 的 renderSettingsPage，和「文章 HTML 生成器」并列）。
//
// 结构：
//   ┌ OCR识别  [已接入 DeepSee Vision 1.0] ─────────────┐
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
            '<div class="ocr-card" role="dialog" aria-modal="true" aria-label="OCR识别">',
            '  <div class="ocr-head">',
            '    <h3 class="ocr-title">OCR识别</h3>',
            '    <span class="ocr-badge">已接入 DeepSee Vision 1.0</span>',
            '    <span class="ocr-head-spacer"></span>',
            '    <button type="button" class="ocr-close" id="ocrClose" title="关闭">×</button>',
            '  </div>',
            '  <div class="ocr-body">',
            '    <div class="ocr-left">',
            '      <div class="ocr-drop" id="ocrDrop">',
            '        <div class="ocr-stage" id="ocrStage">',
            '          <canvas class="ocr-canvas" id="ocrCanvas"></canvas>',
            '          <canvas class="ocr-canvas" id="ocrCanvasBuf"></canvas>',
            '        </div>',
            '        <button type="button" class="ocr-clear" id="ocrClear" title="清空图片">清空 ×</button>',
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
            '          <button type="button" class="ocr-btn" id="ocrSearchBtn">在纸币中搜索</button>',
            '        </div>',
            '        <div class="ocr-actions ocr-actions-sub">',
            '          <button type="button" class="ocr-btn" id="ocrJsonBtn">复制 JSON</button>',
            '          <button type="button" class="ocr-btn" id="ocrRetryBtn">重新识别</button>',
            '        </div>',
            '      </div>',
            '      <div class="ocr-error" id="ocrError"></div>',
            '    </div>',
            '  </div>',
            '</div>',
            '<div class="ocr-toast" id="ocrToast"></div>',
            '<input type="file" accept="image/*" id="ocrFile" hidden>',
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
            altsBlock: byId('ocrAltsBlock'),
            alts: byId('ocrAlts'),
            candsBlock: byId('ocrCandsBlock'),
            cands: byId('ocrCands'),
            copyBtn: byId('ocrCopyBtn'),
            searchBtn: byId('ocrSearchBtn'),
            jsonBtn: byId('ocrJsonBtn'),
            retryBtn: byId('ocrRetryBtn'),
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
        //   触屏设备（pointer:coarse）才显示。
        const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        if (!coarse) els.camBtn.style.display = 'none';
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
        els.searchBtn.addEventListener('click', function () {
            const c = currentCand();
            if (!c) return;
            searchInNotes(overrideText ? textToNorm(overrideText) : (c.norm || textToNorm(c.text)));
        });
        els.jsonBtn.addEventListener('click', function () {
            if (!result) return;
            copyText(JSON.stringify(resultJson(), null, 2), '已复制 JSON');
        });
        els.retryBtn.addEventListener('click', function () {
            if (src) startRecognize();
        });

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
        try { els.close.focus({ preventScroll: true }); } catch (e) { }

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
     * 加载态文案。第二条（sub）放"下载百分比 / 引擎状态"这类补充信息。
     * ★ 进度条是**不确定型**的走马灯（和山河图的加载条同一套动效）：识别阶段根本
     *   给不出真实百分比，硬编一个假数值只会让人盯着一条几乎不动的条发呆。
     */
    function showLoading(text, sub) {
        els.loading.classList.add('show');
        els.empty.style.display = 'none';
        els.result.classList.remove('show');
        if (text) els.loadingText.textContent = text;
        els.loadingFile.textContent = sub || '';
    }

    function setLoadingText(text) {
        if (text) els.loadingText.textContent = text;
    }

    function setLoadingSub(text) {
        els.loadingFile.textContent = text || '';
    }

    function hideLoading() {
        els.loading.classList.remove('show');
        els.loadingFile.textContent = '';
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
                onResult(d.payload);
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
                    showError('识别失败：' + d.message);
                    if (!result) showEmpty();
                    els.retryBtn.disabled = !src;
                }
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
        const file = files[0];
        const isImage = /^image\//.test(file.type || '') ||
            /\.(jpe?g|png|webp|bmp|gif|avif|heic|heif)$/i.test(file.name || '');
        if (!isImage) {
            showError('请选择一张图片文件。');
            return;
        }
        loadFile(file);
    }

    function loadFile(file) {
        clearError();
        showLoading('正在读取图片…', '');
        decodeImage(file).then(function (bmp) {
            const fitted = fitToCanvas(bmp);
            if (bmp.close) { try { bmp.close(); } catch (e) { } }
            src = fitted;
            srcSeq++;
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

    function onResult(payload) {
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
            els.meta.textContent = '用时 ' + (result.ms || 0) + ' 毫秒，试试让票面占满画面、避开反光';
            els.altsBlock.style.display = 'none';
            els.candsBlock.style.display = 'none';
            els.copyBtn.disabled = true;
            els.searchBtn.disabled = true;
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

        els.copyBtn.disabled = false;
        els.searchBtn.disabled = false;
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
        els.candsBlock.style.display = cands.length > 1 ? '' : 'none';
        els.cands.innerHTML = '';
        cands.forEach(function (c, i) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ocr-cand' + (i === pickedIndex ? ' active' : '');
            b.innerHTML = '<span class="ocr-cand-text">' + esc(c.text) + '</span>'
                + '<span class="ocr-cand-meta">' + (c.conf * 100).toFixed(1) + '%</span>';
            b.addEventListener('click', function () {
                pickedIndex = i;
                overrideText = null;
                renderResult();
                drawPreview();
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
            engine: 'DeepSee Vision 1.0',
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

    function drawPreview() {
        if (!src || !built) return;
        initLayers();

        // 什么时候值得淡入：第一次画、换了另一张图、或者进出「放大」（取景完全不同）
        const fade = shownMode === null
            || shownSeq !== srcSeq
            || (previewMode === 'zoom') !== (shownMode === 'zoom');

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

    /* ============================ 复制 / 搜索 ============================ */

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

    /** 罗马数字字形 → ASCII（Ⅰ→I、Ⅴ→V …），去掉空格与其它符号，得到站内搜索用的关键词 */
    const ROMAN_ASCII = {
        'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI',
        'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X'
    };
    function textToNorm(s) {
        let out = '';
        for (const ch of String(s || '')) out += (ROMAN_ASCII[ch] !== undefined ? ROMAN_ASCII[ch] : ch);
        return out.toUpperCase().replace(/[^0-9A-Z]/g, '');
    }

    /**
     * 在纸币板块里按冠字号搜索。
     * ★ 搜索栏的字段值会经过 normalizeForSearch（NFKC + 去空白 + 小写），所以
     *   把冠号写成 "IX06173849" 也能命中站里存的 "Ⅸ 06173849"。
     */
    function searchInNotes(keyword) {
        if (!keyword) return;
        closeModal();
        try {
            const inSettings = (typeof isSettingsMode !== 'undefined') && isSettingsMode;
            const mode = (typeof currentMode !== 'undefined') ? currentMode : null;
            if ((inSettings || mode !== 'notes') && typeof enterNotesOrCoinsTab === 'function'
                && typeof MODE !== 'undefined') {
                enterNotesOrCoinsTab(MODE.NOTES);
            }
            const typeSel = document.getElementById('searchType');
            const input = document.getElementById('searchInput');
            if (!typeSel || !input) return;
            typeSel.value = 'version';
            typeSel.dispatchEvent(new Event('change', { bubbles: true }));
            input.value = keyword;
            if (typeof doSearch === 'function') doSearch();
        } catch (e) {
            console.warn('[ocr] 跳转搜索失败：', e);
        }
    }
})();
