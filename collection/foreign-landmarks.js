/* ============================================================================
   foreign-landmarks.js —— 外币板块：国家地标动画（.fl- 前缀）
   ----------------------------------------------------------------------------
   取自 uilibrary.dev/lab 的 Country menu（带国家地标的语言菜单）的动画思路：
   指针移到某个国家那一行，那个国家的地标会从下方一块块升起来、停一会儿、
   再落下去。这里没有 lab 的 webp 素材，所以九个国家的地标全部用 canvas 2D
   现画（扁平插画风格，颜色固定、浅色/深色侧栏上都看得清）。
   · 触发：鼠标移入分组标题；触屏上首次滚动到可见时也会自动播一次。
   · 时长：升起 700ms（各部件错峰）→ 停 1800ms → 退场 560ms，共约 3 秒。
   · prefers-reduced-motion 下直接画静止画面，不播动画。
   ========================================================================== */
(function () {
    'use strict';

    var W = 232, H = 124, BASE = 118;
    var RISE = 700, STAY = 1800, AWAY = 560;

    var C = {
        red: '#e0574a', orange: '#e08a4a', gold: '#d9a441', cream: '#f0e6d2',
        blue: '#5b7fa6', navy: '#3d4f6b', sky: '#8fb3d9', green: '#5c9b72',
        deep: '#3f6b54', purple: '#7d6aa8', pink: '#d98aa8', white: '#f7f4ee',
        gray: '#8b93a1', dark: '#3a3f4b', stone: '#b9b2a4'
    };

    function rrect(ctx, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function circle(ctx, cx, cy, r) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); }
    function onion(ctx, cx, baseY, w, h, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx, baseY - h);
        ctx.bezierCurveTo(cx + w * 0.75, baseY - h * 0.55, cx + w, baseY - h * 0.18, cx + w * 0.55, baseY);
        ctx.lineTo(cx - w * 0.55, baseY);
        ctx.bezierCurveTo(cx - w, baseY - h * 0.18, cx - w * 0.75, baseY - h * 0.55, cx, baseY - h);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx, baseY - h); ctx.lineTo(cx, baseY - h - 6); ctx.stroke();
    }

    // 每个国家：一个或多个部件（delay 越大越晚升起）
    var LANDS = {
        japan: [
            { d: 120, draw: function (x) { x.fillStyle = C.red; circle(x, 168, 40, 20); x.fill(); } },
            { d: 200, draw: function (x) {
                x.fillStyle = C.blue;
                x.beginPath(); x.moveTo(18, BASE); x.lineTo(78, 56); x.quadraticCurveTo(96, 44, 114, 56); x.lineTo(174, BASE); x.closePath(); x.fill();
                x.fillStyle = C.white;
                x.beginPath(); x.moveTo(78, 56); x.quadraticCurveTo(96, 44, 114, 56); x.lineTo(120, 64); x.lineTo(112, 68); x.lineTo(104, 60); x.lineTo(96, 69); x.lineTo(88, 60); x.lineTo(80, 68); x.lineTo(74, 63); x.closePath(); x.fill();
            } },
            { d: 300, draw: function (x) {
                x.fillStyle = C.red;
                x.fillRect(46, 76, 6, 42); x.fillRect(70, 76, 6, 42);
                x.beginPath(); x.moveTo(32, 70); x.quadraticCurveTo(61, 64, 90, 70); x.lineTo(88, 77); x.quadraticCurveTo(61, 71, 34, 77); x.closePath(); x.fill();
                x.fillRect(40, 84, 42, 5);
            } }
        ],
        south_korea: [
            { d: 100, draw: function (x) { x.fillStyle = C.green; x.beginPath(); x.moveTo(96, BASE); x.quadraticCurveTo(150, 62, 204, BASE); x.closePath(); x.fill(); } },
            { d: 200, draw: function (x) {
                x.fillStyle = C.gray;
                x.beginPath(); x.moveTo(150, 96); x.lineTo(153, 42); x.lineTo(161, 42); x.lineTo(164, 96); x.closePath(); x.fill();
                x.fillStyle = C.white; rrect(x, 144, 30, 26, 12, 5); x.fill();
                x.fillStyle = C.gray; x.fillRect(156, 14, 2, 18);
            } },
            { d: 300, draw: function (x) {
                x.fillStyle = C.dark;
                x.beginPath(); x.moveTo(20, 94); x.quadraticCurveTo(52, 68, 84, 94); x.lineTo(78, 99); x.quadraticCurveTo(52, 80, 26, 99); x.closePath(); x.fill();
                x.fillStyle = C.cream; x.fillRect(38, 96, 28, 22);
                x.fillStyle = C.dark; x.fillRect(49, 102, 7, 16);
            } }
        ],
        indonesia: [
            { d: 100, draw: function (x) { x.fillStyle = C.gray; x.beginPath(); x.moveTo(104, BASE); x.lineTo(152, 54); x.lineTo(200, BASE); x.closePath(); x.fill();
                x.fillStyle = C.orange; x.beginPath(); x.moveTo(142, 62); x.lineTo(152, 54); x.lineTo(162, 62); x.lineTo(158, 68); x.lineTo(152, 62); x.lineTo(146, 68); x.closePath(); x.fill(); } },
            { d: 220, draw: function (x) {
                x.fillStyle = C.white; circle(x, 162, 40, 6); x.fill(); circle(x, 172, 32, 8); x.fill(); circle(x, 184, 26, 5); x.fill();
                x.fillStyle = C.green; x.fillRect(70, BASE - 2, 70, 4);
            } },
            { d: 300, draw: function (x) {
                x.fillStyle = C.stone;
                rrect(x, 46, 104, 70, 14, 2); x.fill();
                x.fillStyle = C.dark;
                x.beginPath(); x.moveTo(58, 104); x.quadraticCurveTo(81, 76, 104, 104); x.closePath(); x.fill();
                x.fillStyle = C.gold; circle(x, 81, 86, 3); x.fill();
                x.fillStyle = C.green; x.fillRect(28, 82, 5, 36);
                x.strokeStyle = C.green; x.lineWidth = 3; x.lineCap = 'round';
                x.beginPath(); x.moveTo(30, 82); x.quadraticCurveTo(12, 76, 12, 88); x.stroke();
                x.beginPath(); x.moveTo(30, 82); x.quadraticCurveTo(46, 74, 48, 86); x.stroke();
                x.beginPath(); x.moveTo(30, 82); x.quadraticCurveTo(24, 66, 34, 64); x.stroke();
            } }
        ],
        russia: [
            { d: 100, draw: function (x) {
                x.fillStyle = C.red; x.fillRect(52, 80, 130, 38);
                x.fillStyle = C.cream; x.fillRect(58, 96, 118, 22);
            } },
            { d: 200, draw: function (x) {
                x.fillStyle = C.cream; x.fillRect(108, 52, 18, 66);
                onion(x, 117, 52, 17, 34, C.green);
                x.fillStyle = C.gold; circle(x, 117, 42, 3); x.fill();
                onion(x, 80, 74, 12, 26, C.red);
                x.fillStyle = C.cream; x.fillRect(72, 74, 16, 44);
                onion(x, 154, 74, 12, 26, C.blue);
                x.fillStyle = C.cream; x.fillRect(146, 74, 16, 44);
                onion(x, 58, 86, 9, 20, C.orange);
                x.fillStyle = C.cream; x.fillRect(52, 86, 12, 32);
                onion(x, 176, 86, 9, 20, C.purple);
                x.fillStyle = C.cream; x.fillRect(170, 86, 12, 32);
            } }
        ],
        ukarine: [
            { d: 100, draw: function (x) {
                x.fillStyle = C.blue; x.fillRect(26, BASE - 4, 180, 4);
                x.fillStyle = C.gold; x.fillRect(26, BASE - 9, 180, 4);
            } },
            { d: 200, draw: function (x) {
                x.fillStyle = C.cream; x.fillRect(102, 42, 28, 70);
                x.fillStyle = C.gold; circle(x, 116, 38, 10); x.fill();
                x.fillStyle = C.gold; x.fillRect(114, 20, 4, 10);
                x.fillStyle = C.blue;
                for (var i = 0; i < 3; i++) { rrect(x, 109, 52 + i * 18, 14, 10, 5); x.fill(); }
                x.fillStyle = C.cream; x.fillRect(64, 68, 20, 44);
                onion(x, 74, 68, 10, 22, C.gold);
                x.fillStyle = C.cream; x.fillRect(148, 68, 20, 44);
                onion(x, 158, 68, 10, 22, C.gold);
                x.fillStyle = C.cream; x.fillRect(30, 82, 18, 30);
                onion(x, 39, 82, 9, 18, C.gold);
                x.fillStyle = C.cream; x.fillRect(184, 82, 18, 30);
                onion(x, 193, 82, 9, 18, C.gold);
            } }
        ],
        france: [
            { d: 100, draw: function (x) {
                x.strokeStyle = C.dark; x.lineWidth = 4; x.lineCap = 'round';
                x.beginPath(); x.moveTo(116, 14); x.lineTo(116, 52); x.stroke();
                x.fillStyle = C.dark;
                x.beginPath(); x.moveTo(104, BASE); x.quadraticCurveTo(112, 86, 108, 52); x.lineTo(124, 52); x.quadraticCurveTo(120, 86, 128, BASE); x.lineTo(118, BASE); x.lineTo(116, 92); x.lineTo(114, BASE); x.closePath(); x.fill();
            } },
            { d: 220, draw: function (x) {
                x.strokeStyle = C.dark; x.lineWidth = 2.2;
                x.beginPath(); x.moveTo(106, 84); x.lineTo(126, 84); x.moveTo(108, 70); x.lineTo(124, 70); x.moveTo(110, 58); x.lineTo(122, 58); x.stroke();
                x.beginPath(); x.moveTo(107, 82); x.lineTo(123, 66); x.moveTo(125, 82); x.lineTo(109, 66); x.stroke();
                x.fillStyle = C.dark; rrect(x, 104, 96, 24, 8, 3); x.fill();
            } },
            { d: 300, draw: function (x) {
                x.fillStyle = 'rgba(143,179,217,.55)';
                circle(x, 52, 46, 12); x.fill(); circle(x, 66, 44, 15); x.fill(); circle(x, 80, 48, 11); x.fill();
                circle(x, 176, 68, 10); x.fill(); circle(x, 188, 66, 13); x.fill(); circle(x, 200, 70, 9); x.fill();
            } }
        ],
        albania: [
            { d: 100, draw: function (x) {
                x.fillStyle = C.green; x.beginPath(); x.moveTo(16, BASE); x.lineTo(74, 48); x.lineTo(120, 86); x.lineTo(164, 42); x.lineTo(216, BASE); x.closePath(); x.fill();
                x.fillStyle = C.stone; x.beginPath(); x.moveTo(56, BASE); x.lineTo(86, 54); x.lineTo(122, 78); x.lineTo(160, 48); x.lineTo(196, BASE); x.closePath(); x.fill();
            } },
            { d: 220, draw: function (x) {
                x.fillStyle = C.cream;
                rrect(x, 96, 62, 30, 40, 2); x.fill();
                for (var i = 0; i < 3; i++) x.fillRect(96 + i * 11, 56, 8, 8);
                x.fillStyle = C.dark; x.fillRect(107, 84, 8, 18);
                x.fillStyle = C.cream; x.fillRect(128, 78, 40, 26);
                for (var j = 0; j < 4; j++) x.fillRect(128 + j * 11, 73, 8, 7);
            } },
            { d: 300, draw: function (x) {
                x.fillStyle = C.red; x.fillRect(168, 22, 34, 24);
                x.fillStyle = '#1c1c1c';
                x.beginPath(); x.moveTo(185, 28); x.lineTo(192, 32); x.lineTo(190, 40); x.lineTo(185, 38); x.lineTo(180, 40); x.lineTo(178, 32); x.closePath(); x.fill();
                x.fillRect(183.6, 24, 2.8, 18);
                x.strokeStyle = C.dark; x.lineWidth = 2; x.beginPath(); x.moveTo(168, 22); x.lineTo(168, 84); x.stroke();
            } }
        ],
        brazil: [
            { d: 100, draw: function (x) {
                x.fillStyle = C.green; x.beginPath(); x.moveTo(16, BASE); x.quadraticCurveTo(80, 72, 150, BASE); x.closePath(); x.fill();
                x.fillStyle = C.gold; circle(x, 184, 34, 15); x.fill();
            } },
            { d: 220, draw: function (x) {
                x.fillStyle = C.stone; rrect(x, 92, 78, 22, 24, 2); x.fill();
                x.fillStyle = C.cream;
                x.beginPath(); x.moveTo(103, 30); x.lineTo(107, 30); x.lineTo(112, 78); x.lineTo(98, 78); x.closePath(); x.fill();
                x.fillRect(70, 36, 66, 7);
                circle(x, 103, 26, 5); x.fill();
            } },
            { d: 320, draw: function (x) {
                x.fillStyle = 'rgba(143,179,217,.55)';
                circle(x, 44, 42, 10); x.fill(); circle(x, 56, 40, 13); x.fill(); circle(x, 68, 44, 9); x.fill();
            } }
        ],
        venezuela: [
            { d: 100, draw: function (x) {
                x.fillStyle = C.deep;
                x.beginPath(); x.moveTo(20, BASE); x.lineTo(34, 38); x.lineTo(122, 38); x.lineTo(140, BASE); x.closePath(); x.fill();
                x.fillStyle = C.green;
                x.beginPath(); x.moveTo(34, 38); x.lineTo(122, 38); x.lineTo(118, 48); x.lineTo(38, 48); x.closePath(); x.fill();
            } },
            { d: 220, draw: function (x) {
                x.fillStyle = C.sky;
                x.beginPath(); x.moveTo(78, 40); x.lineTo(98, 40); x.quadraticCurveTo(96, 84, 102, BASE); x.lineTo(74, BASE); x.quadraticCurveTo(80, 84, 78, 40); x.closePath(); x.fill();
                x.fillStyle = C.white;
                x.beginPath(); x.moveTo(82, 40); x.lineTo(92, 40); x.quadraticCurveTo(91, 84, 94, BASE); x.lineTo(82, BASE); x.quadraticCurveTo(86, 84, 82, 40); x.closePath(); x.fill();
            } },
            { d: 320, draw: function (x) {
                x.fillStyle = 'rgba(143,179,217,.7)'; x.beginPath(); x.ellipse(88, BASE - 2, 44, 6, 0, 0, Math.PI * 2); x.fill();
                x.strokeStyle = C.dark; x.lineWidth = 1.6; x.lineCap = 'round';
                x.beginPath(); x.moveTo(168, 52); x.quadraticCurveTo(176, 46, 184, 52); x.quadraticCurveTo(176, 56, 168, 52); x.stroke();
                x.beginPath(); x.moveTo(190, 42); x.quadraticCurveTo(198, 36, 206, 42); x.quadraticCurveTo(198, 46, 190, 42); x.stroke();
            } }
        ]
    };

    function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
    function easeIn(t) { return t * t * t; }

    function drawScene(ctx, landId, elapsed) {
        var parts = LANDS[landId];
        if (!parts) return;
        ctx.clearRect(0, 0, W, H);
        var total = RISE + STAY + AWAY;
        var leave = elapsed > RISE + STAY ? easeIn(Math.min(1, (elapsed - RISE - STAY) / AWAY)) : 0;
        if (leave >= 1) return;
        ctx.save();
        ctx.globalAlpha = 1 - leave;
        ctx.translate(0, leave * 18);
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            var t = elapsed - p.d;
            var pr = t <= 0 ? 0 : easeOut(Math.min(1, t / (RISE - p.d)));
            if (pr <= 0) continue;
            ctx.save();
            ctx.globalAlpha = (1 - leave) * pr;
            ctx.translate(0, (1 - pr) * 64);
            p.draw(ctx);
            ctx.restore();
        }
        ctx.restore();
    }

    function prepCanvas(cv) {
        var dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
        var cw = Math.round(W * dpr), ch = Math.round(H * dpr);
        if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
        var ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return ctx;
    }

    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { }

    function playHeader(header) {
        var landId = header.getAttribute('data-land');
        var cv = header.querySelector('.fl-canvas');
        if (!landId || !cv) return;
        var ctx = prepCanvas(cv);
        if (reduce) { drawScene(ctx, landId, RISE + 10); return; }
        if (header._flRaf) cancelAnimationFrame(header._flRaf);
        var start = performance.now();
        var total = RISE + STAY + AWAY;
        function tick(now) {
            var el = now - start;
            drawScene(ctx, landId, el);
            if (el < total) header._flRaf = requestAnimationFrame(tick);
            else { header._flRaf = 0; ctx.clearRect(0, 0, W, H); }
        }
        header._flRaf = requestAnimationFrame(tick);
    }

    function init(container) {
        if (!container) return;
        var headers = container.querySelectorAll('.search-group-header--land[data-land]');
        if (!headers.length) return;
        var canObserve = typeof IntersectionObserver === 'function' && !reduce;
        for (var i = 0; i < headers.length; i++) {
            (function (h) {
                var cv = h.querySelector('.fl-canvas');
                if (cv) {
                    var ctx = prepCanvas(cv);
                    drawScene(ctx, h.getAttribute('data-land'), RISE + 10);
                    ctx.clearRect(0, 0, W, H);
                }
                h.addEventListener('pointerenter', function (e) {
                    if (e.pointerType === 'touch') return;
                    playHeader(h);
                });
                h.addEventListener('pointerdown', function () { playHeader(h); });
                if (canObserve) {
                    var seen = false;
                    var io = new IntersectionObserver(function (ents) {
                        for (var k = 0; k < ents.length; k++) {
                            if (ents[k].isIntersecting && !seen) {
                                seen = true;
                                playHeader(h);
                                io.disconnect();
                                break;
                            }
                        }
                    }, { threshold: 0.6 });
                    io.observe(h);
                }
            })(headers[i]);
        }
    }

    window.ForeignLandmarks = {
        has: function (id) { return !!LANDS[id]; },
        init: init,
        play: function (header) { playHeader(header); }
    };
})();
