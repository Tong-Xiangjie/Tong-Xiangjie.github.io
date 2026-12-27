/* ============================================================================
   foreign-landmarks.js —— 国家地标动画（.fl- 前缀）
   ----------------------------------------------------------------------------
   移植自 uilibrary.dev/lab 的 Country menu（带国家地标的语言菜单）：
   · 画面素材（webp 分层图）来自 lab 的 /media/countries/<lang>/<name>.webp，
     已全部下载到 collection/country-landmarks/<lang>/ 备用（共 93 张）。
   · 动画逻辑（升起/铺设/横穿/鸟群/花瓣/海浪/飞机拉烟/灯光/烟花）按 lab 源码
     1:1 移植成原生 JS，不依赖 React。
   · 出现位置：分类页内容区右下角（最高图层，允许盖住文字），点进对应页面自动
     播一次（升起 → 停留 1.8s → 落下，约 2.4s）。
   · 对应关系（没有动画的国家/分类不播）：
       外币：日本 japan → ja、法国 france → fr、巴西 brazil → pt、印度尼西亚 indonesia → id
       人民币：第一~五套 rmb1~rmb5 → zh（中国）
   · 印尼（id）没有 lab 素材，为自绘分层图（火山与烟、海滩、婆罗浮屠、梅鲁神庙、
     高脚木屋、椰子树、前景绿植、帆船、海鸥），同样按 232×124 逻辑画布 7 倍出图。
   · prefers-reduced-motion 下不播。
   ========================================================================== */
(function () {
    'use strict';

    var WIDE = 232, TALL = 124;
    var STAY = 1.8, AWAY = 0.56;

    // 站点分类（currentCategoryId/currentSubId）→ lab 国家/语言代码
    var COUNTRY_LANG = {
        japan: 'ja', france: 'fr', brazil: 'pt', indonesia: 'id',
        rmb1: 'zh', rmb2: 'zh', rmb3: 'zh', rmb4: 'zh', rmb5: 'zh'
    };

    function asset(lang, name) { return './country-landmarks/' + lang + '/' + name + '.webp'; }

    var LANDS = {
  tr: [
    { src: asset("tr", "sea"), kind: "sea", late: 0, frames: 24, high: 8.27 },
    { src: asset("tr", "balloon2"), kind: "float", late: .26, sway: 1.3 },
    { src: asset("tr", "balloon3"), kind: "float", late: .22, sway: 2.6 },
    { src: asset("tr", "back"), kind: "rise", late: 0 },
    { src: asset("tr", "mosque"), kind: "rise", late: .04 },
    { src: asset("tr", "balloon1"), kind: "float", late: .18, sway: 0 },
    { src: asset("tr", "tower"), kind: "rise", late: .1 },
    { src: asset("tr", "houses"), kind: "rise", late: .15 },
    { src: asset("tr", "ferry"), kind: "cross", late: 0, from: -118, to: 6, takes: 2.1, bob: .4 },
    { src: asset("tr", "gull"), kind: "birds", late: 0, frames: 16, flock: [
      { from: [-16, 74], to: [214, 14], late: .02, takes: 2.0, size: 25, beat: 2.3, lift: 12 },
      { from: [-20, 100], to: [176, 44], late: .16, takes: 2.0, size: 19, beat: 2.7, lift: 10 },
      { from: [-14, 50], to: [196, 2], late: .28, takes: 2.0, size: 15, beat: 3.0, lift: 6 },
      { from: [40, 128], to: [250, 52], late: .1, takes: 1.9, size: 21, beat: 2.5, lift: 16 },
      { from: [-24, 30], to: [150, 12], late: .4, takes: 2.0, size: 12, beat: 3.2, lift: 4 },
    ] },
  ],
  en: [
    { src: asset("en", "towers"), kind: "rise", late: 0 },
    { src: asset("en", "street"), kind: "rise", late: .08 },
    { src: asset("en", "liberty"), kind: "rise", late: .14 },
    { src: asset("en", "road"), kind: "lay", late: 0 },
    { src: asset("en", "cab2"), kind: "cross", late: .1, from: 122, to: -96, takes: 1.9, bob: .15 },
    { src: asset("en", "cab1"), kind: "cross", late: 0, from: -134, to: 92, takes: 1.95, bob: .15 },
    { src: asset("en", "pigeon"), kind: "birds", late: 0, frames: 16, flock: [
      { from: [-14, 40], to: [190, 26], late: .1, takes: 1.8, size: 13, beat: 4.2, lift: 10 },
      { from: [-24, 48], to: [182, 32], late: .14, takes: 1.8, size: 12, beat: 4.6, lift: 11 },
      { from: [-20, 28], to: [186, 16], late: .2, takes: 1.8, size: 11, beat: 4.4, lift: 9 },
      { from: [-36, 38], to: [172, 24], late: .16, takes: 1.8, size: 12, beat: 4.1, lift: 12 },
      { from: [-40, 56], to: [168, 42], late: .22, takes: 1.8, size: 10, beat: 4.8, lift: 10 },
    ] },
  ],
  de: [
    { src: asset("de", "alps"), kind: "rise", late: 0 },
    { src: asset("de", "valley"), kind: "rise", late: .03 },
    { src: asset("de", "train"), kind: "cross", late: .46, from: 172, to: -122, takes: 1.95, bob: 0 },
    { src: asset("de", "village"), kind: "rise", late: .08 },
    { src: asset("de", "hill"), kind: "rise", late: .06 },
    { src: asset("de", "castle"), kind: "rise", late: .1 },
    { src: asset("de", "road"), kind: "lay", late: 0 },
    { src: asset("de", "beetle"), kind: "cross", late: 0, from: -132, to: 70, takes: 1.95, bob: .25 },
    { src: asset("de", "leaf"), kind: "petals", late: .1, frames: 24, count: 30 },
  ],
  es: [
    { src: asset("es", "sagrada"), kind: "rise", late: 0 },
    { src: asset("es", "land"), kind: "rise", late: .06 },
    { src: asset("es", "mills"), kind: "rise", late: .06 },
    { src: asset("es", "sails1"), kind: "spin", late: .06, x: 171, y: 102.6, speed: 95 },
    { src: asset("es", "sails0"), kind: "spin", late: .06, x: 157.5, y: 97.3, speed: 80 },
    { src: asset("es", "rose"), kind: "petals", late: .1, frames: 24, count: 34 },
  ],
  pt: [
    { src: asset("pt", "sugarloaf"), kind: "rise", late: .04 },
    { src: asset("pt", "car"), kind: "cross", late: .04, from: 0, to: 12, takes: 2, bob: 0, climb: 19 },
    { src: asset("tr", "sea"), kind: "sea", late: 0, frames: 24, high: 8.27 },
    { src: asset("pt", "corcovado"), kind: "rise", late: 0 },
    { src: asset("pt", "christ"), kind: "rise", late: 0 },
    { src: asset("pt", "town"), kind: "rise", late: .12 },
    { src: asset("pt", "palms"), kind: "rise", late: .17 },
    { src: asset("pt", "macaw"), kind: "birds", late: 0, frames: 16, flock: [
      { from: [-16, 70], to: [206, 20], late: .04, takes: 1.95, size: 25, beat: 2.8, lift: 10 },
      { from: [-26, 92], to: [180, 38], late: .16, takes: 1.95, size: 20, beat: 3.1, lift: 12 },
      { from: [-18, 40], to: [190, 6], late: .28, takes: 1.95, size: 16, beat: 3.3, lift: 6 },
    ] },
  ],
  zh: [
    { src: asset("zh", "lantern2"), kind: "float", late: .24, sway: 1.3 },
    { src: asset("zh", "hills"), kind: "rise", late: 0 },
    { src: asset("zh", "temple"), kind: "rise", late: .07 },
    { src: asset("zh", "front"), kind: "rise", late: .13 },
    { src: asset("zh", "lantern1"), kind: "float", late: .2, sway: 2.4 },
    { src: asset("zh", "lantern3"), kind: "float", late: .16, sway: .7 },
    { src: asset("zh", "lantern0"), kind: "float", late: .12, sway: 0 },
  ],
  fr: [
    { src: asset("fr", "fields"), kind: "rise", late: .08 },
    { src: asset("fr", "park"), kind: "rise", late: .12 },
    { src: asset("fr", "tower"), kind: "rise", late: 0 },
    { src: asset("fr", "hill"), kind: "rise", late: .04 },
    { src: asset("fr", "houses"), kind: "rise", late: .1 },
    { src: asset("fr", "place"), kind: "rise", late: .08 },
    { src: asset("fr", "road"), kind: "lay", late: 0 },
    { src: asset("fr", "riders"), kind: "birds", late: 0, frames: 40, flock: [{ from: [-30, 102.6], to: [262, 102.6], late: 0, takes: 2.0, size: 54, beat: 1.5, lift: 0 }] },
    { src: asset("fr", "smoke"), kind: "smoke", late: .12, from: -238, to: 236, takes: 1.75, frames: 24, planes: [-3, -2, -1, 0, 1, 2, 3].map(k => ({ x: 219.4 - Math.abs(k) * 7.6, y: 10.6 - k * 2.48, colour: k > 1 ? 0 : k < -1 ? 2 : 1 })) },
    { src: asset("fr", "jets"), kind: "cross", late: .12, from: -238, to: 236, takes: 1.75, bob: 0 },
  ],
  ar: [
    { kind: "fireworks", late: .5, bursts: [
      { x: 178, y: 33, r: 19, late: 0, colour: "#d8961a" }, { x: 224, y: 26, r: 17, late: .2, colour: "#c9772b" }, { x: 184, y: 14, r: 12, late: .44, colour: "#e3ae3c" },
      { x: 163, y: 50, r: 13, late: .62, colour: "#c9772b" }, { x: 217, y: 14, r: 14, late: .8, colour: "#d8961a" }, { x: 175, y: 28, r: 16, late: 1.0, colour: "#e3ae3c" },
    ] },
    { src: asset("ar", "oldtown"), kind: "rise", late: .04 },
    { src: asset("ar", "creek"), kind: "rise", late: .04 },
    { src: asset("ar", "dhow"), kind: "cross", late: .56, from: 60, to: 26, takes: 1.95, bob: .3 },
    { src: asset("ar", "abra"), kind: "cross", late: .6, from: -52, to: -16, takes: 1.95, bob: .25 },
    { src: asset("ar", "skyline"), kind: "rise", late: 0 },
    { src: asset("ar", "burj"), kind: "rise", late: .05 },
    { src: asset("ar", "lines-lit"), kind: "lights", late: .05, show: "lines" },
    { src: asset("ar", "lamps-lit"), kind: "lights", late: .05, show: "lamps" },
    { src: asset("ar", "sail"), kind: "rise", late: .1 },
    { src: asset("ar", "front"), kind: "rise", late: .15 },
    { src: asset("ar", "fountain"), kind: "rise", late: .34 },
    { src: asset("ar", "road"), kind: "lay", late: 0 },
    { src: asset("ar", "car"), kind: "cross", late: .05, from: -134, to: 72, takes: 1.8, bob: .1 },
    { src: asset("ar", "falcon"), kind: "birds", late: 0, frames: 32, flock: [
      { from: [-18, 74], to: [216, 16], late: .06, takes: 1.9, size: 28, beat: 1.9, lift: 14 },
      { from: [-24, 44], to: [170, 8], late: .24, takes: 1.95, size: 17, beat: 2.3, lift: 8 },
    ] },
  ],
  hi: [
    { src: asset("hi", "bazaar"), kind: "rise", late: .06 },
    { src: asset("hi", "taj"), kind: "rise", late: 0 },
    { src: asset("hi", "gates"), kind: "rise", late: .07 },
    { src: asset("hi", "garden"), kind: "rise", late: .13 },
    { src: asset("hi", "kite0"), kind: "float", late: .16, sway: 0 },
    { src: asset("hi", "kite1"), kind: "float", late: .22, sway: 1.7 },
    { src: asset("hi", "road"), kind: "lay", late: 0 },
    { src: asset("hi", "truck"), kind: "cross", late: 0, from: 150, to: -28, takes: 1.95, bob: .25 },
    { src: asset("hi", "tuk3"), kind: "cross", late: 0, from: 118, to: -78, takes: 1.95, bob: .35 },
    { src: asset("hi", "tuk4"), kind: "cross", late: 0, from: 196, to: 22, takes: 1.95, bob: .35 },
    { src: asset("hi", "tuk1"), kind: "cross", late: 0, from: -164, to: 22, takes: 1.95, bob: .3 },
    { src: asset("hi", "tuk0"), kind: "cross", late: 0, from: -132, to: 62, takes: 1.95, bob: .35 },
    { src: asset("hi", "tuk2"), kind: "cross", late: 0, from: -196, to: -14, takes: 1.95, bob: .35 },
    { src: asset("hi", "parakeet"), kind: "birds", late: 0, frames: 16, flock: [
      { from: [-16, 62], to: [206, 18], late: .06, takes: 1.85, size: 19, beat: 3.4, lift: 12 },
      { from: [-26, 78], to: [186, 32], late: .16, takes: 1.85, size: 16, beat: 3.7, lift: 13 },
      { from: [-18, 38], to: [192, 6], late: .26, takes: 1.85, size: 13, beat: 3.9, lift: 8 },
    ] },
    { src: asset("hi", "marigold"), kind: "petals", late: .1, frames: 24, count: 34 },
  ],
  id: [
    { src: asset("id", "volcano"), kind: "rise", late: 0 },
    { src: asset("id", "sea"), kind: "lay", late: .04 },
    { src: asset("id", "boat"), kind: "cross", late: .04, from: -36, to: 0, takes: 2.1, bob: .35 },
    { src: asset("id", "bush"), kind: "rise", late: .1 },
    { src: asset("id", "palm_l2"), kind: "rise", late: .16 },
    { src: asset("id", "borobudur"), kind: "rise", late: .06 },
    { src: asset("id", "palm_l1"), kind: "rise", late: .18 },
    { src: asset("id", "temple"), kind: "rise", late: .1 },
    { src: asset("id", "palm_r2"), kind: "rise", late: .2 },
    { src: asset("id", "palm_r1"), kind: "rise", late: .22 },
    { src: asset("id", "house"), kind: "rise", late: .13 },
    { src: asset("id", "front"), kind: "rise", late: .16 },
    { src: asset("id", "bird0"), kind: "cross", late: .04, from: -46, to: 14, takes: 2.2, bob: .35 },
    { src: asset("id", "bird1"), kind: "cross", late: .12, from: -34, to: 12, takes: 2.15, bob: .45 },
    { src: asset("id", "bird2"), kind: "cross", late: .2, from: -26, to: 10, takes: 2.25, bob: .3 },
    { src: asset("id", "bird3"), kind: "cross", late: .08, from: -38, to: 10, takes: 2.2, bob: .4 },
    { src: asset("id", "bird4"), kind: "cross", late: .16, from: -30, to: 12, takes: 2.1, bob: .35 },
    { src: asset("id", "bird5"), kind: "cross", late: .24, from: -42, to: 10, takes: 2.25, bob: .45 },
  ],
  ja: [
    { src: asset("ja", "fuji"), kind: "rise", late: 0 },
    { src: asset("ja", "trees"), kind: "rise", late: .06 },
    { src: asset("ja", "pagoda"), kind: "rise", late: .1 },
    { src: asset("ja", "torii"), kind: "rise", late: .15 },
    { src: asset("ja", "sakura"), kind: "rise", late: .18 },
    { src: asset("ja", "track"), kind: "lay", late: 0 },
    { src: asset("ja", "train"), kind: "cross", late: .05, from: -190, to: 40, takes: 1.95, bob: 0 },
    { src: asset("ja", "petal"), kind: "petals", late: .1, frames: 24, count: 46 },
  ],
};

    var smooth = function (a, b, v) { var t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    var glide = function (t) { return t <= 0 ? 0 : 1 - (1 + t * 7.5) * Math.exp(-t * 7.5); };
    var chance = function (i, k) { var v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

    function clean(node) {
        var canvas = node, pen = canvas.getContext('2d'); if (!pen) return null;
        var w = Math.round(WIDE * Math.max(1, Math.min(8, canvas.getBoundingClientRect().width / WIDE * devicePixelRatio)));
        if (Math.abs(canvas.width / w - 1) > .08) { canvas.width = w; canvas.height = Math.round(w * TALL / WIDE); }
        var sharp = canvas.width / WIDE;
        pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, canvas.width, canvas.height); pen.setTransform(sharp, 0, 0, sharp, 0, 0); pen.imageSmoothingQuality = 'high';
        return pen;
    }
    function paper(node) {
        var sheet = node.previousElementSibling;
        var pen = sheet && sheet.complete && sheet.naturalWidth ? clean(node) : null;
        return pen && { pen: pen, sheet: sheet };
    }

    var BURJ = { x: 203, left: 179, top: 6, wide: 48, high: 118 };
    var lampField = null;
    function lamps(pen, sheet, t) {
        if (t <= 0) return;
        var x = BURJ.x, left = BURJ.left, top = BURJ.top, wide = BURJ.wide, high = BURJ.high;
        if (!lampField) {
            var small = document.createElement('canvas'); small.width = wide; small.height = high;
            var ink = small.getContext('2d'); if (!ink) return;
            lampField = { pen: ink, image: ink.createImageData(wide, high) };
        }
        var data = lampField.image.data, front = smooth(0, .6, t) * 1.15;
        for (var i = 0; i < wide * high; i++) {
            var px = i % wide, h = 1 - Math.floor(i / wide) / high, seed = chance(i, 1);
            var wave = Math.pow(.5 + .5 * Math.sin((h * 1.7 - t * 1.25) * Math.PI * 2), 5);
            var turn = Math.pow(.5 + .5 * Math.sin((h * 2.6 + px / wide * 1.3 - t * .9) * Math.PI * 2), 8);
            var beat = (t * (1.1 + chance(i, 2) * 1.7) + seed) % 1;
            var flash = beat < .34 ? Math.pow(Math.sin(beat / .34 * Math.PI), 2) : 0;
            var bright = Math.min(1, wave * .85 + flash);
            data[i * 4] = 255; data[i * 4 + 1] = 196 + 52 * bright; data[i * 4 + 2] = 104 + 126 * bright;
            data[i * 4 + 3] = 255 * smooth(0, .1, front - h) * Math.min(1, .2 + wave * .95 + turn * .45 + flash);
        }
        lampField.pen.putImageData(lampField.image, 0, 0);
        pen.imageSmoothingEnabled = false; pen.drawImage(lampField.pen.canvas, left, top, wide, high); pen.imageSmoothingEnabled = true;
        pen.globalCompositeOperation = 'destination-in'; pen.drawImage(sheet, 0, 0, WIDE, TALL); pen.globalCompositeOperation = 'source-over';
        for (var j = 0; j < 9; j++) {
            var own = t * 2.1 + j / 9, round = Math.floor(own), u = own - round, hh = .06 + chance(j, round + 21) * .86; if (hh > front - .1) continue;
            var xx = x + (chance(j, round + 41) - .5) * 2 * ((1 - hh) * 10 + .6), yy = top + (1 - hh) * high, shine = Math.pow(Math.sin(u * Math.PI), 2), r = 2.2 + chance(j, round + 61) * 2.2;
            var bloom = pen.createRadialGradient(xx, yy, 0, xx, yy, r);
            bloom.addColorStop(0, 'rgb(255 244 214)'); bloom.addColorStop(.25, 'rgb(255 214 130 / .6)'); bloom.addColorStop(1, 'rgb(255 190 80 / 0)');
            pen.globalAlpha = shine; pen.fillStyle = bloom; pen.fillRect(xx - r, yy - r, r * 2, r * 2);
            pen.strokeStyle = '#fffaf0'; pen.lineWidth = .28; pen.beginPath();
            pen.moveTo(xx - r * .9 * shine, yy); pen.lineTo(xx + r * .9 * shine, yy);
            pen.moveTo(xx, yy - r * 1.2 * shine); pen.lineTo(xx, yy + r * 1.2 * shine); pen.stroke();
        }
        pen.globalAlpha = 1;
    }
    function lines(pen, sheet, t) {
        if (t <= 0) return;
        var front = TALL - smooth(0, .6, t) * (TALL + 24), glow = pen.createLinearGradient(0, front, 0, front + 22);
        glow.addColorStop(0, 'rgb(255 236 190 / 0)'); glow.addColorStop(.35, 'rgb(255 246 224)'); glow.addColorStop(1, 'rgb(255 205 120 / .62)');
        pen.fillStyle = glow; pen.fillRect(0, front, WIDE, TALL - front + 1);
        for (var i = 0; i < 2; i++) {
            var y = TALL + 24 - (((t - .55) * 130 + i * 86) % 172), run = pen.createLinearGradient(0, y - 5, 0, y + 24);
            if (t < .55 || y < front) continue;
            run.addColorStop(0, 'rgb(255 250 236 / 0)'); run.addColorStop(.2, 'rgb(255 250 236)'); run.addColorStop(1, 'rgb(255 250 236 / 0)');
            pen.fillStyle = run; pen.fillRect(0, y - 5, WIDE, 29);
        }
        pen.globalCompositeOperation = 'destination-in'; pen.drawImage(sheet, 0, 0, WIDE, TALL); pen.globalCompositeOperation = 'source-over';
    }
    function trail(pen, sheet, part, t, out) {
        var side = sheet.naturalHeight, speed = (part.to - part.from) / part.takes, STEP = 2.1, each = part.frames / 3;
        var sorted = Array.from(part.planes.entries()).sort(function (a, b) { return Math.abs(b[0] - 3) - Math.abs(a[0] - 3); });
        for (var s = 0; s < sorted.length; s++) {
            var n = sorted[s][0], plane = sorted[s][1];
            for (var j = 0; j < 120; j++) {
                var at = -10 + (j + chance(j, n + 40) * .7) * STEP, age = t - (at - plane.x - part.from) / speed; if (age <= 0) continue;
                var own = chance(j, n + 50), swell = 1 - Math.exp(-age * 1.9), size = 1.4 + swell * (4.6 + own * 3.4), long = 1 + 1.9 * Math.exp(-age * 9);
                var stir = Math.pow(Math.min(1, age * 1.15), 1.4);
                var wave = Math.sin(at * .085 + n * 1.7 + t * .8) * 1.5 + Math.sin(at * .23 + n * 2.9 - t * 1.6) * .8 + (chance(j, n + 60) - .5) * 2.2;
                var xx = at + 5.5 * (1 - Math.exp(-age * 7)) + age * 2.5 + (chance(j, n + 70) - .5) * stir * 3;
                var yy = plane.y + wave * stir - age * age * .5 - out * 5;
                pen.globalAlpha = smooth(0, .03, age) * (.95 - .72 * smooth(.1, 1.6, age)) * (plane.colour === 1 ? .8 : 1) * (1 - out);
                pen.save(); pen.translate(xx, yy); pen.scale(long, 1); pen.rotate(own * 6.28 + (chance(j, n + 80) - .5) * age * 1.6);
                pen.drawImage(sheet, (plane.colour * each + Math.floor(chance(j, n + 90) * each)) * side, 0, side, side, -size / 2, -size / 2, size, size);
                pen.restore();
            }
        }
        pen.globalAlpha = 1;
    }
    function burst(pen, one, t, n) {
        var UP = .2, LIFE = 1.05; if (t <= 0 || t >= UP + LIFE) return;
        var x = one.x, y = one.y, r = one.r, colour = one.colour;
        pen.strokeStyle = pen.fillStyle = colour; pen.lineCap = 'round';
        if (t < UP) {
            var uu = t / UP, at = y + 34 * Math.pow(1 - uu, 2);
            for (var i0 = 0; i0 < 5; i0++) {
                pen.globalAlpha = uu * (1 - i0 / 5); pen.lineWidth = .7 - i0 * .1;
                pen.beginPath(); pen.moveTo(x, at + i0 * 2.4 * (1.2 - uu)); pen.lineTo(x, at + (i0 + 1) * 2.4 * (1.2 - uu)); pen.stroke();
            }
            pen.globalAlpha = 1; return;
        }
        var u = (t - UP) / LIFE;
        var reach = function (v) { return 1 - Math.exp(-4.6 * Math.max(0, v)); };
        var drop = function (v) { return r * .42 * Math.pow(Math.max(0, v), 2); };
        if (u < .16) {
            var flash = pen.createRadialGradient(x, y, 0, x, y, r * .5);
            flash.addColorStop(0, colour); flash.addColorStop(1, 'rgb(255 255 255 / 0)');
            pen.globalAlpha = .5 * (1 - u / .16); pen.fillStyle = flash; pen.fillRect(x - r, y - r, r * 2, r * 2); pen.fillStyle = colour;
        }
        for (var i = 0; i < 84; i++) {
            var up = 1 - 2 * (i + .5) / 84, round = Math.sqrt(1 - up * up), a = i * 2.39996 + n, own = .84 + chance(i, n + 3) * .2;
            var dx = Math.cos(a) * round * r * own, dy = up * r * own, life = u / (.72 + chance(i, n + 5) * .28);
            if (life >= 1) continue;
            var near = .5 + (Math.sin(a) * round + 1) * .25, fade = (1 - smooth(.5, 1, life)) * near;
            var spark = life > .4 ? Math.pow(Math.max(0, Math.sin(t * (13 + chance(i, 8) * 9) + i * 1.9)), 2) * smooth(.4, .55, life) * (1 - smooth(.8, 1, life)) : 0;
            for (var k = 0; k < 3; k++) {
                var p = u - k * .035, q = p - .035; if (q < -.01) break;
                pen.globalAlpha = fade * (1 - k * .32); pen.lineWidth = (.62 - k * .15) * near;
                pen.beginPath(); pen.moveTo(x + dx * reach(p), y + dy * reach(p) + drop(p)); pen.lineTo(x + dx * reach(q), y + dy * reach(q) + drop(q)); pen.stroke();
            }
            if (spark > .02) { pen.globalAlpha = spark; pen.beginPath(); pen.arc(x + dx * reach(u), y + dy * reach(u) + drop(u), .42, 0, 7); pen.fill(); }
        }
        pen.globalAlpha = 1;
    }

    function run(node, t, leaving) {
        var head = smooth(0, .8, t) * 135, tail = leaving < 0 ? -35 : smooth(0, .54, leaving) * 135 - 35;
        var mask = head >= 135 && leaving < 0 ? 'none'
            : 'linear-gradient(90deg, transparent ' + tail.toFixed(2) + '%, #000 ' + (tail + 35).toFixed(2) + '%, #000 ' + (Math.max(tail + 35, head - 35)).toFixed(2) + '%, transparent ' + Math.max(tail + 35, head).toFixed(2) + '%)';
        node.style.maskImage = mask; node.style.setProperty('-webkit-mask-image', mask);
    }

    // 画一帧：since = 触发后秒数，leaving = 开始退场后的秒数（-1 表示还没退场）
    function pose(parts, nodes, since, leaving) {
        parts.forEach(function (part, i) {
            var node = nodes[i]; if (!node) return;
            var t = since - part.late, out = leaving < 0 ? 0 : Math.pow(smooth(0, .44, leaving - Math.max(0, .16 - part.late) * .7), 1.2);
            if (part.kind === 'rise' || part.kind === 'spin') {
                var down = (1 - glide(t)) * 104 + out * 104;
                node.style.opacity = String(smooth(0, .4, t));
                if (part.kind === 'rise') node.style.transform = 'translateY(' + down.toFixed(3) + '%)';
                else {
                    node.style.transformOrigin = part.x + 'px ' + part.y + 'px';
                    node.style.transform = 'translateY(' + (down * 1.24).toFixed(3) + 'px) rotate(' + (since * part.speed).toFixed(2) + 'deg)';
                }
            } else if (part.kind === 'lay') {
                run(node, t, leaving);
            } else if (part.kind === 'float') {
                var y = (1 - smooth(0, 1, t)) * 24 - since * 1.6 - out * 14, x = Math.sin(since * .9 + part.sway * 2) * 1.6;
                node.style.transform = 'translate(' + x.toFixed(3) + 'px, ' + y.toFixed(3) + 'px)'; node.style.opacity = String(smooth(0, .55, t) * (1 - out));
            } else if (part.kind === 'fall') {
                node.style.transform = 'translate(' + (-Math.max(0, t) * part.x + Math.sin(since * 3) * 1.5).toFixed(3) + 'px, ' + (Math.max(0, t) * part.y).toFixed(3) + 'px)';
                node.style.opacity = String(smooth(0, .3, t) * (1 - out));
            } else if (part.kind === 'cross') {
                var u = Math.max(0, t) / part.takes;
                var climb = part.climb || 0;
                var tx = part.from + (part.to - part.from) * u;
                var ty = Math.sin(since * 5) * part.bob - climb * u + (climb ? out * 130 + (1 - glide(t)) * 130 : 0);
                node.style.transform = 'translate(' + tx.toFixed(3) + 'px, ' + ty.toFixed(3) + 'px)';
                node.style.opacity = String(smooth(0, .35, t));
                node.style.clipPath = climb ? '' : 'inset(0 0 ' + (out * 100).toFixed(1) + '% 0)';
            } else if (part.kind === 'birds') {
                var pageB = paper(node); if (!pageB) return;
                var penB = pageB.pen, sheetB = pageB.sheet, sideB = sheetB.naturalWidth / part.frames;
                for (var b = 0; b < part.flock.length; b++) {
                    var bird = part.flock[b], bu = (since - bird.late) / bird.takes; if (bu <= 0 || bu >= 1) continue;
                    var f = Math.floor(((bu * bird.takes * bird.beat + bird.late * 7) % 1) * part.frames);
                    var bx = bird.from[0] + (bird.to[0] - bird.from[0]) * bu, by = bird.from[1] + (bird.to[1] - bird.from[1]) * bu - Math.sin(bu * Math.PI) * bird.lift;
                    penB.globalAlpha = 1 - out;
                    penB.drawImage(sheetB, f * sideB, 0, sideB, sideB, bx - bird.size / 2, by - bird.size / 2 - out * 20, bird.size, bird.size);
                }
            } else if (part.kind === 'petals') {
                var pageP = paper(node); if (!pageP || t <= 0) return;
                var penP = pageP.pen, sheetP = pageP.sheet, sideP = sheetP.naturalWidth / part.frames;
                for (var n = 0; n < part.count; n++) {
                    var near = chance(n, 1), size = 3.2 + near * near * 5.2, fall = 30 + near * 42, drift = 20 + near * 30;
                    var begin = chance(n, 2) * 1.1 - .35, own = t - Math.max(0, begin); if (own <= 0) continue;
                    var px = chance(n, 3) * (WIDE + 60) - drift * own + Math.sin(own * (2.6 + chance(n, 4) * 2) + n) * (2 + near * 3);
                    var py = -8 + Math.max(0, -begin) * 210 * chance(n, 5) + fall * own * (1 + own * .12) + Math.cos(own * 3.4 + n) * 1.6;
                    var pf = Math.floor(((own * (.7 + chance(n, 6) * .9) + chance(n, 7)) % 1) * part.frames);
                    penP.save(); penP.globalAlpha = smooth(0, .4, own) * (1 - out); penP.translate(px, py);
                    penP.rotate(chance(n, 8) * 6.28 + own * (chance(n, 9) - .5) * 3);
                    penP.drawImage(sheetP, pf * sideP, 0, sideP, sideP, -size / 2, -size / 2, size, size); penP.restore();
                }
            } else if (part.kind === 'lights') {
                var pageL = paper(node); if (!pageL) return;
                node.style.transform = 'translateY(' + ((1 - glide(t)) * 104 + out * 104).toFixed(3) + '%)'; node.style.opacity = String(1 - out);
                (part.show === 'lamps' ? lamps : lines)(pageL.pen, pageL.sheet, t - .3);
            } else if (part.kind === 'smoke') {
                var pageS = paper(node); if (pageS && t > 0) trail(pageS.pen, pageS.sheet, part, t, out);
            } else if (part.kind === 'fireworks') {
                var penF = clean(node); if (!penF) return;
                node.style.opacity = String(1 - out);
                part.bursts.forEach(function (one, n) { burst(penF, one, t - one.late, n); });
            } else {
                // sea：多帧雪碧图，逐帧叠画 + 左右 mask
                var canvas = node, sheet = canvas.previousElementSibling, pen = canvas.getContext('2d');
                if (!pen || !sheet || !sheet.complete || !sheet.naturalWidth) return;
                var w = sheet.naturalWidth, h = sheet.naturalHeight / part.frames, ff = (Math.max(0, since) * 9) % part.frames, a = Math.floor(ff), b = (a + 1) % part.frames;
                if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
                pen.globalAlpha = 1; pen.globalCompositeOperation = 'copy'; pen.drawImage(sheet, 0, a * h, w, h, 0, 0, w, h);
                pen.globalCompositeOperation = 'source-over'; pen.globalAlpha = ff - a; pen.drawImage(sheet, 0, b * h, w, h, 0, 0, w, h);
                run(canvas.parentElement, t, leaving);
            }
        });
    }

    // ── 舞台（固定定位，贴在当前内容区右下角；逻辑尺寸 232×124，按需整体缩放） ──
    var stage = null;
    var lands = {};
    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { }

    var state = { seq: 0, shown: null, nodes: [], since: 0, leaving: -1, last: 0, raf: 0, container: null, ro: null };

    function ensureStage() {
        if (stage && stage.isConnected) return stage;
        stage = document.createElement('div');
        stage.className = 'fl-stage';
        stage.setAttribute('aria-hidden', 'true');
        document.body.appendChild(stage);
        lands = {};
        return stage;
    }

    function buildLang(code) {
        if (lands[code]) return lands[code];
        var wrap = document.createElement('div');
        wrap.className = 'fl-land';
        wrap.dataset.land = code;
        wrap.style.visibility = 'hidden';
        LANDS[code].forEach(function (part) {
            if (part.kind === 'fireworks') {
                var s1 = document.createElement('span'); s1.className = 'fl-run';
                var c1 = document.createElement('canvas'); c1.setAttribute('data-part', ''); s1.appendChild(c1); wrap.appendChild(s1);
            } else if (part.kind === 'birds' || part.kind === 'petals' || part.kind === 'lights' || part.kind === 'smoke') {
                var s2 = document.createElement('span'); s2.className = 'fl-run';
                var i2 = document.createElement('img'); i2.src = part.src; i2.alt = ''; i2.decoding = 'async';
                var c2 = document.createElement('canvas'); c2.setAttribute('data-part', '');
                s2.appendChild(i2); s2.appendChild(c2); wrap.appendChild(s2);
            } else if (part.kind === 'sea') {
                var s3 = document.createElement('span'); s3.className = 'fl-sea';
                var i3 = document.createElement('img'); i3.src = part.src; i3.alt = ''; i3.decoding = 'async';
                var c3 = document.createElement('canvas'); c3.setAttribute('data-part', ''); c3.style.height = part.high + 'px';
                s3.appendChild(i3); s3.appendChild(c3); wrap.appendChild(s3);
            } else {
                var im = document.createElement('img'); im.src = part.src; im.alt = ''; im.setAttribute('data-part', ''); im.decoding = 'async';
                wrap.appendChild(im);
            }
        });
        stage.appendChild(wrap);
        lands[code] = wrap;
        return wrap;
    }

    function place(container) {
        if (!stage || !container) return;
        var r = container.getBoundingClientRect();
        var availW = Math.max(160, r.width - 24), availH = Math.max(90, r.height - 24);
        // 等比例尽量放大：横向顶到内容区两侧留白（左侧几乎贴着侧边栏），纵向不超过内容区高度
        // （不再设较小的封顶倍数：大窗口下之前被 5 倍卡住，左边会离侧边栏一大截）
        var k = Math.min(availW / WIDE, availH / TALL);
        // transform-origin 是 100% 100%（右下角）：left/top 写未缩放的逻辑尺寸，
        // 缩放后右下角仍钉在 (r.right-12, r.bottom-12)
        stage.style.left = Math.round(r.right - 12 - WIDE) + 'px';
        stage.style.top = Math.round(r.bottom - 12 - TALL) + 'px';
        stage.style.transform = 'scale(' + k + ')';
    }

    function resetParts(wrap) {
        var els = wrap.querySelectorAll('img, canvas, span');
        for (var i = 0; i < els.length; i++) {
            var st = els[i].style;
            st.removeProperty('transform'); st.removeProperty('opacity'); st.removeProperty('clip-path');
            st.removeProperty('mask-image'); st.removeProperty('-webkit-mask-image');
        }
    }

    function stop() {
        cancelAnimationFrame(state.raf); state.raf = 0;
        if (state.ro) { try { state.ro.disconnect(); } catch (e) { } state.ro = null; }
        state.container = null;
    }

    function hide() {
        state.seq++;
        stop();
        if (stage) stage.classList.remove('on');
        Object.keys(lands).forEach(function (k) { lands[k].style.visibility = 'hidden'; });
        state.shown = null; state.nodes = [];
    }

    function start(code) {
        var wrap = lands[code]; if (!wrap) return;
        Object.keys(lands).forEach(function (k) { lands[k].style.visibility = k === code ? 'visible' : 'hidden'; });
        resetParts(wrap);
        state.shown = code;
        state.nodes = Array.prototype.slice.call(wrap.querySelectorAll('[data-part]'));
        state.since = 0; state.leaving = -1; state.last = 0;
        if (stage) stage.classList.add('on');
        var mySeq = state.seq;
        function tick(now) {
            if (mySeq !== state.seq) return;
            var passed = Math.min(.05, (now - (state.last || now)) / 1000); state.last = now; state.since += passed;
            if (state.leaving < 0 && state.since > STAY) state.leaving = 0;
            if (state.leaving >= 0 && (state.leaving += passed) > AWAY) { hide(); return; }
            pose(LANDS[state.shown], state.nodes, state.since, state.leaving);
            state.raf = requestAnimationFrame(tick);
        }
        state.raf = requestAnimationFrame(tick);
    }

    function play(catId, subId, container) {
        var code = COUNTRY_LANG[String(catId) + '/' + String(subId)] || COUNTRY_LANG[String(subId)];
        if (reduce || !code || !LANDS[code] || !container) { hide(); return; }
        ensureStage();
        var wrap = buildLang(code);
        place(container);
        // 预加载并解码完所有分层图再开演（避免某层迟到半拍）
        var imgs = Array.prototype.slice.call(wrap.querySelectorAll('img'));
        var mySeq = ++state.seq;
        Promise.all(imgs.map(function (im) {
            return (im.decode ? im.decode().catch(function () { }) : Promise.resolve());
        })).then(function () {
            if (mySeq !== state.seq) return;
            state.container = container;
            place(container);
            if (typeof ResizeObserver === 'function') {
                state.ro = new ResizeObserver(function () { if (state.container) place(state.container); });
                try { state.ro.observe(container); } catch (e) { }
            }
            start(code);
        });
    }

    window.addEventListener('resize', function () { if (state.container) place(state.container); });
    window.addEventListener('hashchange', function () { hide(); });

    window.ForeignLandmarks = {
        has: function (id) { return !!COUNTRY_LANG[String(id)]; },
        play: play,
        hide: hide
    };
})();
