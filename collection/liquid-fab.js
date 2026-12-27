/* ============================================================================
   liquid-fab.js —— 右下角「液体气泡」悬浮球（Liquid stack 竖排版）
   ----------------------------------------------------------------------------
   把原来只在图片加载失败时才出现的「重新加载图片」悬浮球（#imgRetryFab），
   升级成 uilibrary.dev/lab 的 Liquid plus（竖排气泡那一款）：
     · 一颗常驻右下角的 56px 圆按钮（+）；
     · 点开后，+ 转 45° 变 ×，气泡一个接一个从按钮里被「拉」出来，自下而上竖排，
       每个气泡（48px）之间由一条液颈连着，随后液颈逐个断开；
       两个动作：最下面（离按钮最近）是「重新加载图片」，最上面是「分享」；
     · 关闭时从最上面那颗开始，依次被下面那颗「吞」回去，按钮会咕咚鼓一下。
   这样手机上也能分享（以前只有 Ctrl+Shift+S 快捷键），分享快捷键已移除。

   实现要点（照搬 lab 的 liquid-stack.tsx，改成原生 JS）：
     · 几何：R=28 圆按钮、B=24 气泡半径、GAP=10、DROP=13、NECK=4.5、STAGGER 0.15/0.08；
     · 弹簧（Spring）驱动每颗气泡的升程 / 大小 / 液颈 / 悬停鼓起 / 落回吞没 / 转动；
     · 形状画在 WebGL 片元着色器里（圆 + 圆 + 线段液颈，smin 平滑并集）；
       取不到 WebGL 时退化成 CSS 圆（.lp-fallback），功能不受影响；
     · 配色跟随站点主题色 --theme（白天黑夜都是主题色气泡 + 白图标；站内换主题时立即换色）；
     · prefers-reduced-motion 下弹簧直接到位；
     · 失败图数量角标由 LiquidFab.setRetryCount 更新（core.js 的 updateRetryFab 调它）。
   ========================================================================== */
(function () {
    'use strict';

    // 尺寸（CSS px）。按钮 56 圆；上面两颗 48px 气泡，间距 10px。
    var R = 28, B = 24, GAP = 10, N = 2;
    var DROP = 13;                                  // 收拢时藏在下面那颗里的水滴半径
    var STEP = [R + GAP + B, 2 * B + GAP];          // 每颗气泡圆心相对下面那颗的升程：62 / 58
    var BOX = { w: 120, h: 206 };                   // 给气泡过冲留出上方空间
    var C = { x: BOX.w / 2, y: BOX.h - 10 - R };    // 按钮圆心（BOX 坐标系）
    var NECK = 4.5;                                 // 静止时液颈半径
    var STAGGER = { open: 0.15, close: 0.08 };      // 相邻气泡先后出发的间隔（秒）
    var RELEASE = 0.32, RELEASED = -9;              // 液颈断开时机与"已断开"半径

    // 配色：跟随站点主题色 --theme（白天黑夜都是同一个主题色 + 白图标，不再黑白反转；
    // 悬停高光是把主题色往白色提亮一档）。
    var DEFAULT_THEME = [22, 119, 255];
    function parseColor(s) {
        s = String(s || '').trim();
        var h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
        if (h) {
            var v = h[1];
            if (v.length === 3) v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
            return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
        }
        var m = /^rgba?\(([^)]+)\)/i.exec(s);
        if (m) { var p = m[1].split(','); return [parseFloat(p[0]) || 0, parseFloat(p[1]) || 0, parseFloat(p[2]) || 0]; }
        return null;
    }
    function mix(a, b, t) {
        return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
    }
    function rgbStr(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
    function readThemeTone() {
        var raw = '';
        try {
            var cs = getComputedStyle(document.documentElement);
            // 白天用 --theme，黑夜用 --theme-light（站点在暗色下把主题色提亮的那一档）
            var dark = (cs.colorScheme || '').indexOf('dark') >= 0;
            if (dark) raw = (cs.getPropertyValue('--theme-light') || '').trim();
            if (!raw) raw = (cs.getPropertyValue('--theme') || '').trim();
        } catch (e) { }
        var fill = parseColor(raw) || DEFAULT_THEME;
        return { fill: fill, lift: mix(fill, [255, 255, 255], 0.16), ink: 'rgba(255,255,255,.95)' };
    }
    var tone = { fill: DEFAULT_THEME, lift: mix(DEFAULT_THEME, [255, 255, 255], 0.16), ink: 'rgba(255,255,255,.95)' };
    function refreshTone() {
        tone = readThemeTone();
        if (root) {
            root.style.setProperty('--lp-fill', rgbStr(tone.fill));
            root.style.setProperty('--lp-ink', tone.ink);
        }
    }

    var FRAG = [
        'precision highp float;',
        'uniform vec2 uRes;',
        'uniform float uScale;',
        'uniform vec3 uS[3];',
        'uniform vec3 uN[2];',
        'uniform vec3 uColor;',
        'uniform vec4 uGlow;',
        'uniform vec3 uTint;',
        'float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }',
        'float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0); return length(pa - ba * h); }',
        'void main(){',
        '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;',
        '  float d = length(p - uS[0].xy) - uS[0].z;',
        '  for (int i = 1; i <= 2; i++) {',
        '    d = smin(d, length(p - uS[i].xy) - uS[i].z, 6.0);',
        '    vec3 n = uN[i - 1];',
        '    if (n.z > -11.9) d = smin(d, sdSeg(p, vec2(uS[0].x, n.x), vec2(uS[0].x, n.y)) - n.z, 12.0);',
        '  }',
        '  float a = clamp(0.5 - d * uScale, 0.0, 1.0);',
        '  float m = uGlow.w * (1.0 - smoothstep(uGlow.z * 0.2, uGlow.z, length(p - uGlow.xy)));',
        // ★ 半透明：气泡 / 按钮不挡住底下的文字（0.78 仍能看清白图标，又能透出页面内容）
        '  float oa = a * 0.78;',
        '  gl_FragColor = vec4(mix(uColor, uTint, m) * oa, oa);',
        '}'
    ].join('\n');
    var VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

    function Spring(x, t, k, c) { this.x = x; this.t = t; this.k = k; this.c = c; this.v = 0; }
    Spring.prototype.to = function (t, k, c) {
        this.t = t;
        if (k !== undefined) this.k = k;
        if (c !== undefined) this.c = c;
    };
    Spring.prototype.step = function (dt) {
        var a = -this.k * (this.x - this.t) - this.c * this.v;
        this.v += a * dt;
        this.x += this.v * dt;
    };

    var ICONS = {
        retry: '<svg class="lp-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path data-part="arc" d="M20 11a8 8 0 1 0-.7 4.6"/><path data-part="head" d="M20 4v7h-7"/></svg>',
        share: '<svg class="lp-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle data-part="dot" cx="18" cy="5" r="2.2"/><circle data-part="dot" cx="6" cy="12" r="2.2"/><circle data-part="dot" cx="18" cy="19" r="2.2"/><path data-part="line" d="M8 10.9l8-4.7M8 13.1l8 4.7"/></svg>'
    };
    // 自下而上：第一个紧挨按钮
    var ITEMS = [
        { id: 'retry', label: '重新加载图片' },
        { id: 'share', label: '分享' }
    ];
    // 分享模式下不能再次分享：最上面的「分享」气泡整个不创建（见 gate.js 的 __gateShareMode）
    var activeItems = ITEMS;

    var root, canvas, layer, trigger, mark, itemEls = [], itemBadge;
    var gl = null, glU = null;
    var open = false, hover = -1, down = false;
    var reduceMotion = false;
    var onRetryCb = null;
    var lift, size, neck, joined, swell, gulp, squash, turn, glowY, glowOn, allSprings;
    var clock = 0, wasOpen = false, hoverWas = -1, later = [];
    var gapWas = [], itemShown = [false, false];
    var last = 0, started = false;
    var S, NK;

    function play(el) {
        if (!el || el.hasAttribute('data-play')) return;
        el.setAttribute('data-play', '');
        setTimeout(function () { el.removeAttribute('data-play'); }, 760);
    }

    function centre(k) {
        var y = C.y;
        for (var i = 0; i <= k; i++) y -= lift[i].x;
        return y;
    }

    function setOpen(v) {
        open = !!v;
        trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        trigger.setAttribute('aria-label', open ? '收起操作' : '更多操作');
        layer.setAttribute('aria-hidden', open ? 'false' : 'true');
        if (!open) hover = -1;
    }
    function closeMenu() { if (open) setOpen(false); }

    function activate(index) {
        var it = activeItems[index];
        if (!it) return;
        closeMenu();
        if (it.id === 'retry') {
            if (onRetryCb) onRetryCb();
        } else if (it.id === 'share') {
            if (typeof window.shareOpenDialog === 'function') window.shareOpenDialog();
        }
    }

    function initGL() {
        try {
            gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
        } catch (e) { gl = null; }
        if (!gl) { root.classList.add('lp-fallback'); return; }
        function shader(type, src) {
            var sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            return sh;
        }
        var prog = gl.createProgram();
        gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
        gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; root.classList.add('lp-fallback'); return; }
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var at = gl.getAttribLocation(prog, 'a');
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
        function u(n) { return gl.getUniformLocation(prog, n); }
        glU = {
            uRes: u('uRes'), uScale: u('uScale'), uS: u('uS'), uN: u('uN'),
            uColor: u('uColor'), uGlow: u('uGlow'), uTint: u('uTint')
        };
    }

    function step(dt) {
        if (open !== wasOpen) {
            wasOpen = open;
            later.length = 0;
            turn.to(open ? 45 : 0);
            if (open) {
                // 自下而上：每颗比下面那颗晚 0.15s 出发；出来 0.32s 后液颈断开
                gulp[0].v -= 1.4;
                for (var i = 0; i < N; i++) {
                    (function (i) {
                        later.push({ at: clock + i * STAGGER.open, run: function () { lift[i].to(STEP[i], 340, 21); size[i].to(B, 420, 24); } });
                    })(i);
                    (function (i) {
                        later.push({ at: clock + i * STAGGER.open + RELEASE, run: function () { joined[i] = false; } });
                    })(i);
                }
            } else {
                // 自上而下：最上面那颗先被吸回去，下面依次
                for (var k = 0; k < N; k++) {
                    (function (k) {
                        later.push({ at: clock + (N - 1 - k) * STAGGER.close, run: function () { joined[k] = true; lift[k].to(0, 420, 32); size[k].to(DROP, 420, 32); } });
                    })(k);
                }
            }
        }
        for (var li = later.length - 1; li >= 0; li--) {
            if (later[li].at <= clock) { var fn = later[li].run; later.splice(li, 1); fn(); }
        }
        squash.to(down ? 0.9 : 1);
        for (var s = 0; s < N; s++) swell[s].to(hover === s ? 3 : 0);
        if (hover >= 0) {
            glowY.to(centre(hover));
            if (hoverWas < 0 && glowOn.x < 0.05) { glowY.x = glowY.t; glowY.v = 0; }
        }
        glowOn.to(hover >= 0 && open ? 1 : 0);
        hoverWas = hover;
        if (reduceMotion) {
            for (var a = 0; a < allSprings.length; a++) { allSprings[a].x = allSprings[a].t; allSprings[a].v = 0; }
        } else {
            for (var b = 0; b < allSprings.length; b++) allSprings[b].step(dt);
        }
        for (var i2 = 0; i2 < N; i2++) {
            var rp = i2 === 0 ? R : size[i2 - 1].x;
            var rc = size[i2].x;
            var D = lift[i2].x;
            var g = D - rp - rc;
            var rm = Math.min(rp, rc);
            if (!joined[i2]) neck[i2].to(RELEASED, 150, 22);
            else neck[i2].to(g <= 0 ? rm * Math.min(1, 0.5 + D / (2 * rm)) : Math.min(rm, NECK * Math.sqrt(GAP / g)), 520, 20);
            if (reduceMotion) { neck[i2].x = neck[i2].t; neck[i2].v = 0; }
            if (gapWas[i2] > 0 && g <= 0 && !open) gulp[i2].v += 2.2;
            gapWas[i2] = g;
        }
        clock += dt;
    }

    function paint() {
        var rect = canvas.getBoundingClientRect();
        var dpr = window.devicePixelRatio || 1;
        var scale = (rect.width / BOX.w) * dpr;
        var W = Math.max(1, Math.round(BOX.w * scale));
        var H = Math.max(1, Math.round(BOX.h * scale));
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }

        var rb = R * squash.x * (1 + gulp[0].x * 0.05);
        var ys = [], radii = [];
        var y = C.y, rp = rb;
        for (var i = 0; i < N; i++) {
            // 分享模式下第二颗（分享）气泡没有 DOM 节点：上传 uniform 前就把圆和液颈藏掉
            if (!itemEls[i]) {
                ys.push(y); radii.push(0);
                NK[3 * i] = 0; NK[3 * i + 1] = 0; NK[3 * i + 2] = -999;
                S[3 * (i + 1)] = C.x; S[3 * (i + 1) + 1] = C.y; S[3 * (i + 1) + 2] = -999;
                continue;
            }
            var yc = y - lift[i].x;
            var rc = size[i].x * (1 + gulp[i + 1].x * 0.05) + swell[i].x;
            ys.push(yc); radii.push(rc);
            var inset = Math.min(i === 0 ? 14 : 10, lift[i].x / 2);
            NK[3 * i] = y - inset;
            NK[3 * i + 1] = yc + inset;
            NK[3 * i + 2] = Math.min(neck[i].x, rp, rc);
            S[3 * (i + 1)] = C.x; S[3 * (i + 1) + 1] = yc; S[3 * (i + 1) + 2] = rc;
            y = yc; rp = rc;
        }
        S[0] = C.x; S[1] = C.y; S[2] = rb;

        if (gl && glU) {
            gl.viewport(0, 0, W, H);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform2f(glU.uRes, W, H);
            gl.uniform1f(glU.uScale, W / BOX.w);
            gl.uniform3fv(glU.uS, S);
            gl.uniform3fv(glU.uN, NK);
            gl.uniform3f(glU.uColor, tone.fill[0] / 255, tone.fill[1] / 255, tone.fill[2] / 255);
            gl.uniform4f(glU.uGlow, C.x, glowY.x, 30, Math.max(0, Math.min(1, glowOn.x)));
            gl.uniform3f(glU.uTint, tone.lift[0] / 255, tone.lift[1] / 255, tone.lift[2] / 255);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // DOM：气泡跟着液体走；露出来（超过 60% 行程）才可点 / 可聚焦
        for (var j = 0; j < N; j++) {
            var el = itemEls[j];
            if (!el) continue;
            el.style.transform = 'translate3d(0px,' + (ys[j] - C.y).toFixed(3) + 'px,0)';
            var show = lift[j].t > 0 && lift[j].x > 0.6 * STEP[j];
            if (show !== itemShown[j]) {
                itemShown[j] = show;
                if (show) el.setAttribute('data-shown', ''); else el.removeAttribute('data-shown');
                el.setAttribute('tabindex', show ? '0' : '-1');
            }
            if (hover === j) el.setAttribute('data-hover', ''); else el.removeAttribute('data-hover');
        }
        if (mark) mark.style.transform = 'rotate(' + turn.x.toFixed(2) + 'deg)';
        if (trigger) trigger.style.transform = 'scale(' + (rb / R).toFixed(4) + ')';
    }

    function frame(now) {
        var dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        while (dt > 1e-6) { var h = Math.min(dt, 1 / 240); step(h); dt -= h; }
        paint();
        requestAnimationFrame(frame);
    }

    function start() {
        if (started) return;
        started = true;
        lift = STEP.map(function () { return new Spring(0, 0, 340, 21); });
        size = STEP.map(function () { return new Spring(DROP, DROP, 420, 24); });
        neck = STEP.map(function () { return new Spring(DROP, DROP, 520, 20); });
        joined = STEP.map(function () { return true; });
        swell = STEP.map(function () { return new Spring(0, 0, 300, 24); });
        gulp = [0, 0, 0].map(function () { return new Spring(0, 0, 420, 13); });
        squash = new Spring(1, 1, 700, 26);
        turn = new Spring(0, 0, 340, 17);
        glowY = new Spring(C.y, C.y, 230, 27);
        glowOn = new Spring(0, 0, 200, 26);
        allSprings = lift.concat(size, neck, swell, gulp, [squash, turn, glowY, glowOn]);
        gapWas = STEP.map(function () { return -B; });
        S = new Float32Array(3 * (N + 1));
        NK = new Float32Array(3 * N);
        wasOpen = false; hoverWas = -1; clock = 0; later = [];
        try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
        catch (e) { reduceMotion = false; }
        initGL();
        last = performance.now();
        paint();
        requestAnimationFrame(frame);
    }

    function create(opts) {
        opts = opts || {};
        onRetryCb = opts.onRetry || null;
        root = document.createElement('div');
        root.id = 'lpFab';
        root.className = 'lp-fab';

        canvas = document.createElement('canvas');
        canvas.className = 'lp-canvas';
        canvas.setAttribute('aria-hidden', 'true');

        layer = document.createElement('div');
        layer.className = 'lp-layer';
        layer.setAttribute('role', 'menu');
        layer.setAttribute('aria-hidden', 'true');
        layer.addEventListener('pointerleave', function () { hover = -1; });

        activeItems = window.__gateShareMode
            ? ITEMS.filter(function (it) { return it.id !== 'share'; })
            : ITEMS;
        itemEls = [];
        activeItems.forEach(function (it, i) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'lp-item';
            b.setAttribute('role', 'menuitem');
            b.setAttribute('aria-label', it.label);
            b.setAttribute('data-icon', it.id);
            b.setAttribute('tabindex', '-1');
            b.innerHTML = ICONS[it.id] || '';
            if (it.id === 'retry') {
                itemBadge = document.createElement('span');
                itemBadge.className = 'lp-item-badge';
                itemBadge.hidden = true;
                b.appendChild(itemBadge);
            }
            b.addEventListener('pointerenter', function () { hover = i; play(b); });
            b.addEventListener('pointerleave', function () { if (hover === i) hover = -1; });
            b.addEventListener('focus', function () { hover = i; });
            b.addEventListener('blur', function () { if (hover === i) hover = -1; });
            b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); activate(i); });
            itemEls.push(b);
            layer.appendChild(b);
        });

        trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.id = 'imgRetryFab';
        trigger.className = 'lp-button';
        trigger.setAttribute('aria-label', '更多操作');
        trigger.setAttribute('aria-haspopup', 'menu');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.innerHTML = '<span class="lp-mark"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">'
            + '<path d="M12 5v14M5 12h14"/></svg></span>';
        mark = trigger.querySelector('.lp-mark');
        trigger.addEventListener('pointerdown', function () { down = true; });
        trigger.addEventListener('pointerup', function () { down = false; });
        trigger.addEventListener('pointerleave', function () { down = false; });
        trigger.addEventListener('pointercancel', function () { down = false; });
        trigger.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var viaKey = e.detail === 0;
            setOpen(!open);
            // 键盘打开时把焦点交给第一颗已经露出来的气泡
            if (open && viaKey) {
                setTimeout(function () {
                    for (var i = 0; i < itemEls.length; i++) {
                        if (itemEls[i].hasAttribute('data-shown')) { try { itemEls[i].focus({ preventScroll: true }); } catch (e2) { } break; }
                    }
                }, 260);
            }
        });
        trigger.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
        });

        root.appendChild(canvas);
        root.appendChild(layer);
        root.appendChild(trigger);
        document.body.appendChild(root);

        // 点外面 / Esc 关闭
        document.addEventListener('pointerdown', function (e) {
            if (!open) return;
            if (root && root.contains(e.target)) return;
            setOpen(false);
        }, true);
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && open) setOpen(false);
        });
        // 悬浮泡打开时，任何"与它无关的操作"都应当把它收起：
        //   · 页面滚动（捕获阶段，内部滚动容器滚也算）
        //   · 滚轮（菜单本身没有可滚动内容，滚轮就是滚页面）
        //   · 窗口尺寸变化
        //   · 路由/hash 切换
        window.addEventListener('scroll', function () { if (open) setOpen(false); }, true);
        document.addEventListener('wheel', function () { if (open) setOpen(false); }, { capture: true, passive: true });
        window.addEventListener('resize', function () { if (open) setOpen(false); });
        window.addEventListener('hashchange', function () { if (open) setOpen(false); });

        // 站点换主题色 / 切换明暗（theme.js 会改 html 上的 style / data-color-scheme）时立刻换配色
        refreshTone();
        try {
            new MutationObserver(function () { refreshTone(); })
                .observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-color-scheme', 'class'] });
        } catch (e) { }
        try {
            if (window.matchMedia) {
                var mq = window.matchMedia('(prefers-color-scheme: dark)');
                var onScheme = function () {
                    refreshTone();
                    try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e2) { }
                };
                if (mq.addEventListener) mq.addEventListener('change', onScheme);
                else if (mq.addListener) mq.addListener(onScheme);
            }
        } catch (e) { }

        start();
        return trigger;
    }

    function setRetryCount(n) {
        var count = Math.max(0, Number(n) || 0);
        var text = count > 999 ? '999+' : String(count);
        // 角标只挂在「重新加载图片」气泡上：收起时随气泡一起不可见，点开才看得到
        if (itemBadge) {
            itemBadge.textContent = text;
            itemBadge.hidden = count <= 0;
        }
        // 提示框也挂在重新加载气泡上（不是「+」按钮）
        var retryBtn = itemEls[0];
        if (retryBtn) retryBtn.title = count > 0 ? '重新加载未显示的图片（' + count + ' 张）' : '';
        if (trigger) {
            if (count > 0) trigger.classList.add('show'); else trigger.classList.remove('show');
        }
    }

    window.LiquidFab = { create: create, setRetryCount: setRetryCount };
})();
