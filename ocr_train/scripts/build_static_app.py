# -*- coding: utf-8 -*-
"""
build_static_app.py —— 打包一个「双击就能用」的静态识别页

产物：ocr_train/static/dist/index.html（单文件，无任何外部请求）
  里面内联了：
    onnxruntime-web 的 ort.min.js
    单线程 SIMD 版 wasm（gzip + base64）
    det.onnx / rec.onnx（gzip + base64）
    imgproc.js（图像处理）、ocr.js（推理流水线）、页面代码

用法：
  python scripts/build_static_app.py
  # 可选：--det / --rec 指定模型路径
"""

import argparse
import base64
import gzip
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / 'static'
OUT = STATIC / 'dist' / 'index.html'

ORT_DIST = Path(r'C:\Users\57891\.cache\ocr_js\node_modules\onnxruntime-web\dist')
DEF_DET = Path(r'C:\Users\57891\.cache\ocr_js\det.onnx')
DEF_REC = Path(r'C:\Users\57891\.cache\ocr_js\rec.onnx')
DICT_PATH = ROOT / 'output' / 'serial_rec_v2' / 'label_dict.txt'
BUILD = datetime.now().strftime('%Y-%m-%d %H:%M')


def b64_gz(path: Path) -> str:
    raw = path.read_bytes()
    return base64.b64encode(gzip.compress(raw, 9)).decode('ascii')


PAGE = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>DeepSee Vision 1.0 · 冠号识别（本地离线）</title>
<style>
  :root { --line:#bbb; --blue:#0044cc; --red:#cc0000; --gray:#666; }
  html,body { margin:0; padding:0; }
  body { background:#fff; color:#000; font-family:"Times New Roman","SimSun",serif;
         font-size:14px; padding:16px 22px 40px; }
  h1 { font-size:19px; font-weight:bold; margin:0 0 6px; }
  .sub { font-size:13px; font-weight:bold; color:var(--blue); letter-spacing:.02em;
         margin:-4px 0 6px; }
  .hint { font-size:12px; color:var(--gray); margin-bottom:12px; }
  #drop { border:2px dashed #999; border-radius:8px; padding:34px; text-align:center;
          color:#666; background:#fafafa; cursor:pointer; }
  #drop.on { border-color:var(--blue); background:#eef4ff; color:var(--blue); }
  #msg { font-size:12px; color:var(--gray); margin:10px 0; min-height:16px; }
  table.meta { border-collapse:collapse; margin:6px 0 14px; font-size:13px; }
  table.meta td { border:1px solid var(--line); padding:4px 10px; }
  table.meta td:first-child { background:#f0f0f0; }
  .serial { font-family:"Courier New",monospace; font-size:21px; font-weight:bold;
            background:#ffedb0; padding:2px 6px; display:inline-block; }
  .ok { color:#006600; font-weight:bold; }
  .rv { color:#b06f00; font-weight:bold; }
  .lb { color:#00609b; font-weight:bold; }
  .row { display:flex; gap:16px; flex-wrap:wrap; align-items:flex-start; }
  .card { }
  .cap { font-size:12px; color:var(--gray); margin-top:4px; }
  canvas { border:1px solid #999; background:#fff; max-width:100%; }
  #out { display:none; }
  .pool { font-size:12px; color:#333; word-break:break-all; }
  .bar { height:6px; background:#eee; width:220px; border-radius:3px; overflow:hidden; }
  .bar > i { display:block; height:100%; background:#0044cc; width:0; }
</style>
</head>
<body>
<h1>冠号识别 · 本地离线版</h1>
<div class="sub">DeepSee Vision 1.0</div>
<div style="font-size:11px;color:#999">构建 __BUILD__</div>
<div class="hint">
  把评级图或裸票图拖进来（也可以点击选择，或 Ctrl+V 粘贴截图）。全部计算在这台电脑的浏览器里完成，不上传任何图片。
  <span style="color:var(--blue)">蓝框＝票面</span>，<span style="color:var(--red)">红框＝冠号</span>。
</div>

<div id="drop">拖图片到这里，或点一下选择文件</div>
<input type="file" id="file" accept="image/*" style="display:none">
<div id="msg">正在加载模型…</div>
<div class="bar"><i id="prog"></i></div>

<div id="out">
  <table class="meta">
    <tr><td>图片尺寸</td><td id="size">—</td></tr>
    <tr><td>检测到的倾斜</td><td id="angle">—</td></tr>
    <tr><td>冠号</td><td id="serials">—</td></tr>
    <tr><td>其它候选</td><td id="pool" class="pool">—</td></tr>
  </table>
  <div class="row">
    <div class="card"><canvas id="cvOrig"></canvas><div class="cap">左：原图（蓝框＝票面，红框＝冠号）</div></div>
    <div class="card"><canvas id="cvNote"></canvas><div class="cap">中：摆正后的票面</div></div>
    <div class="card"><canvas id="cvZoom"></canvas><div class="cap">右：冠号放大</div></div>
  </div>
</div>

<script>__ORT__</script>
<script>window.__A = __ASSETS__;</script>
<script>__IMGPROC__</script>
<script>__OCR__</script>
<script>
(function () {
  'use strict';
  var A = window.__A;
  var drop = document.getElementById('drop');
  var file = document.getElementById('file');
  var msg = document.getElementById('msg');
  var prog = document.getElementById('prog');
  var out = document.getElementById('out');
  var ready = false;
  var busy = false;
  // ?ort=blob|data 切换 mjs 的内联方式（默认 blob，调试用）
  var mjsMode = (location.search.match(/[?&]ort=(blob|data)/) || [])[1] || 'blob';

  function setMsg(t) { msg.textContent = t; }
  function setProg(p) { prog.style.width = Math.round(p * 100) + '%'; }

  function b64ToBytes(b64) {
    var bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function dec(b64) {
    var u8 = b64ToBytes(b64);
    if (typeof DecompressionStream === 'undefined') {
      return Promise.resolve(u8);
    }
    var ds = new DecompressionStream('gzip');
    var st = new Blob([u8]).stream().pipeThrough(ds);
    return new Response(st).arrayBuffer().then(function (buf) {
      return new Uint8Array(buf);
    });
  }

  function boot() {
    var t0 = Date.now();
    dec(A.wasm).then(function (wasm) {
      setProg(0.25);
      setMsg('正在解压模型…');
      return Promise.all([dec(A.det), dec(A.rec), wasm]);
    }).then(function (arr) {
      setProg(0.5);
      setMsg('正在初始化推理引擎…');
      return NoteOcr.init({
        ort: ort, imgproc: ImgProc,
        detBytes: arr[0], recBytes: arr[1],
        wasmBytes: arr[2], mjsB64: A.mjs, dict: A.dict, mjsMode: mjsMode
      }).then(function () { return arr; });
    }).then(function () {
      ready = true;
      setProg(1);
      setMsg('就绪（加载用了 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒）');
    }).catch(function (e) {
      setMsg('初始化失败：' + e);
      console.error(e);
    });
  }
  boot();

  /* ------------------------------ 图片载入 ------------------------------ */
  function imgFromFile(f) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(f);
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = rej;
      im.src = url;
    });
  }

  function toPixels(im) {
    var cv = document.createElement('canvas');
    cv.width = im.naturalWidth || im.width;
    cv.height = im.naturalHeight || im.height;
    var ctx = cv.getContext('2d');
    ctx.drawImage(im, 0, 0);
    var d = ctx.getImageData(0, 0, cv.width, cv.height);
    return { data: d.data, w: cv.width, h: cv.height, ch: 4 };
  }

  function fitCanvas(cv, w, h, maxW) {
    var s = Math.min(1, maxW / w);
    cv.width = Math.max(1, Math.round(w * s));
    cv.height = Math.max(1, Math.round(h * s));
    cv.style.width = cv.width + 'px';
    return s;
  }

  function drawPixels(cv, img, maxW) {
    var s = fitCanvas(cv, img.w, img.h, maxW);
    var tmp = document.createElement('canvas');
    tmp.width = img.w; tmp.height = img.h;
    var tctx = tmp.getContext('2d');
    var id = tctx.createImageData(img.w, img.h);
    if (img.ch === 4) id.data.set(img.data);
    else {
      for (var i = 0, p = 0, q = 0; i < img.w * img.h; i++, p += 3, q += 4) {
        id.data[q] = img.data[p]; id.data[q + 1] = img.data[p + 1];
        id.data[q + 2] = img.data[p + 2]; id.data[q + 3] = 255;
      }
    }
    tctx.putImageData(id, 0, 0);
    var ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tmp, 0, 0, cv.width, cv.height);
    return s;
  }

  /** 把一块 RGBA 像素图贴到已有 canvas 的指定位置 */
  function blit(ctx, img, dx, dy, dw, dh) {
    var tmp = document.createElement('canvas');
    tmp.width = img.w; tmp.height = img.h;
    var t = tmp.getContext('2d');
    var id = t.createImageData(img.w, img.h);
    if (img.ch === 4) id.data.set(img.data);
    else {
      for (var i = 0, p = 0, q = 0; i < img.w * img.h; i++, p += 3, q += 4) {
        id.data[q] = img.data[p]; id.data[q + 1] = img.data[p + 1];
        id.data[q + 2] = img.data[p + 2]; id.data[q + 3] = 255;
      }
    }
    t.putImageData(id, 0, 0);
    ctx.drawImage(tmp, 0, 0, img.w, img.h, dx, dy, dw, dh);
  }

  /**
   * 旋转矩形 → 原图里的四个角点。
   * rotationMatrix 算的是「绕 (cx,cy) 旋转」的完整仿射（矩阵里已经带了平移量），
   * 所以必须喂绝对坐标；只喂 ±w/2、±h/2 这种相对偏移，会被平移量抵消到原点附近，
   * 框就画在画布左上角了。
   */
  function polyOf(r) {
    var M = ImgProc.rotationMatrix(r.cx, r.cy, r.a);
    var pts = [
      [r.cx - r.w / 2, r.cy - r.h / 2], [r.cx + r.w / 2, r.cy - r.h / 2],
      [r.cx + r.w / 2, r.cy + r.h / 2], [r.cx - r.w / 2, r.cy + r.h / 2]
    ];
    return pts.map(function (p) {
      return [M[0] * p[0] + M[1] * p[1] + M[2], M[3] * p[0] + M[4] * p[1] + M[5]];
    });
  }

  function strokePoly(ctx, pts, s, color, w) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var x = pts[i][0] * s, y = pts[i][1] * s;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }

  /* ------------------------------- 跑一张 ------------------------------- */
  function handle(f) {
    if (!ready) { setMsg('模型还没加载好，稍等一下'); return; }
    if (busy) return;
    busy = true;
    out.style.display = 'none';
    setMsg('识别中…');
    setProg(0.6);
    var lastPx = null;
    imgFromFile(f).then(function (im) {
      lastPx = toPixels(im);
      document.getElementById('size').textContent = lastPx.w + ' × ' + lastPx.h;
      return NoteOcr.run(lastPx, function (s) { setMsg(s); });
    }).then(function (res) {
      render(lastPx, res);
      setMsg('完成，用时 ' + res.ms + ' 毫秒（纯本地计算）');
      setProg(1);
      out.style.display = 'block';
      busy = false;
    }).catch(function (e) {
      setMsg('出错：' + e);
      console.error(e);
      busy = false;
    });
  }

  function render(px, res) {
    var cands = res.cands || [];
    var main = cands.filter(function (c) { return c.status === 'auto' || c.status === 'review'; });
    var others = cands.filter(function (c) { return c.status !== 'auto' && c.status !== 'review'; });
    var boxesOnNote = main;
    // 连体钞一张票上同号会印两处：文本按去重展示，但红框全画
    var uniq = [], cnt = {};
    boxesOnNote.forEach(function (c) {
      if (cnt[c.norm]) { cnt[c.norm]++; return; }
      cnt[c.norm] = 1; uniq.push(c);
    });

    // 原图：蓝框=票面（有透视时是四边形），红框=冠号
    var cvO = document.getElementById('cvOrig');
    var s = drawPixels(cvO, px, 640);
    var ctx = cvO.getContext('2d');
    var lw = 1.5;                              // 细线，但高 DPI 屏上仍看得清
    if (res.view.quad) strokePoly(ctx, res.view.quad, s, '#0044cc', lw);
    else if (res.view.rect) strokePoly(ctx, polyOf(res.view.rect), s, '#0044cc', lw);
    boxesOnNote.forEach(function (c) {
      strokePoly(ctx, polyOf(c.rect), s, '#cc0000', lw);
    });

    // 票面：红框
    var cvN = document.getElementById('cvNote');
    var disp = res.noteImg || res.note;          // 上过色阶的版本，只用于显示
    var sn = drawPixels(cvN, disp, 520);
    var cn = cvN.getContext('2d');
    cn.lineWidth = 1.5;
    cn.strokeStyle = '#cc0000';
    boxesOnNote.forEach(function (c) {
      cn.strokeRect(c.box[0] * sn, c.box[1] * sn,
        (c.box[2] - c.box[0]) * sn, (c.box[3] - c.box[1]) * sn);
    });

    // 冠号放大：并列展示去重后的前 8 个冠号，每块带序号和置信度
    var cvZ = document.getElementById('cvZoom');
    var topN = uniq.slice(0, 8);
    if (topN.length) {
      var panels = topN.map(function (c, i) {
        var b = c.box;
        var padx = (b[2] - b[0]) * 0.10 + 6, pady = (b[3] - b[1]) * 0.35 + 6;
        var x1 = Math.max(0, b[0] - padx), y1 = Math.max(0, b[1] - pady);
        var x2 = Math.min(res.note.w, b[2] + padx), y2 = Math.min(res.note.h, b[3] + pady);
        return {
          c: c,
          head: ('①②③④⑤⑥⑦⑧'[i] || (i + 1) + '.') + ' ' + c.text + '  ' + c.conf.toFixed(3),
          alt: (c.alts && c.alts.length) ? ('备选 ' + c.alts.join('  /  ')) : '',
          sub: ImgProc.cropImage(disp, Math.round(x1), Math.round(y1),
            Math.max(1, Math.round(x2 - x1)), Math.max(1, Math.round(y2 - y1)))
        };
      });
      var maxW = 300, totalH = 0;
      panels.forEach(function (p) {
        p.s = Math.min(1, maxW / p.sub.w);
        p.dw = Math.max(1, Math.round(p.sub.w * p.s));
        p.dh = Math.max(1, Math.round(p.sub.h * p.s));
        totalH += p.dh + 18 + (p.alt ? 14 : 0);
      });
      cvZ.width = maxW; cvZ.height = Math.round(totalH);
      cvZ.style.width = maxW + 'px';
      var zx = cvZ.getContext('2d');
      zx.fillStyle = '#fff'; zx.fillRect(0, 0, cvZ.width, cvZ.height);
      var zy = 0;
      panels.forEach(function (p) {
        zx.fillStyle = '#000';
        zx.font = '12px "Times New Roman","SimSun",serif';
        zx.fillText(p.head, 2, zy + 12);
        zy += 15;
        if (p.alt) {
          zx.fillStyle = '#8a6d00';
          zx.font = '11px "Times New Roman","SimSun",serif';
          zx.fillText(p.alt, 2, zy + 10);
          zx.fillStyle = '#000';
          zy += 14;
        }
        blit(zx, p.sub, 0, zy, p.dw, p.dh);
        zy += p.dh + 3;
      });
    } else {
      cvZ.width = 1; cvZ.height = 1;
    }

    // 文字
    var serials = document.getElementById('serials');
    if (uniq.length) {
      serials.innerHTML = uniq.map(function (c) {
        var tag = c.status === 'auto' ? '<span class="ok">可信</span>' :
          '<span class="rv">建议复核</span>';
        var times = cnt[c.norm] > 1 ? '（票面共 ' + cnt[c.norm] + ' 处）' : '';
        return '<div class="serial">' + c.text + '</div> <span class="cap">置信度 ' +
          c.conf.toFixed(3) + ' · ' + tag + times + '</span>';
      }).join('<hr>');
    } else {
      serials.innerHTML = '<span class="cap">没找到冠号（背面 / 或字号太小）</span>';
    }
    var ang = res.view.quad ? res.view.angle : (res.view.rect ? res.view.rect.a : 0);
    document.getElementById('angle').textContent =
      (ang > 0 ? '+' : '') + ang.toFixed(2) + '°';
    document.getElementById('pool').textContent = others.length
      ? others.map(function (c) {
        return c.text + '（' + (c.status === 'whole' ? '整图检出，不在票面内' : '来自评级标签') + '）';
      }).join('   ')
      : '—';
  }

  /* ------------------------------- 交互 ------------------------------- */
  drop.addEventListener('click', function () { file.click(); });
  file.addEventListener('change', function () {
    if (file.files && file.files[0]) handle(file.files[0]);
    file.value = '';
  });
  ['dragenter', 'dragover'].forEach(function (t) {
    drop.addEventListener(t, function (e) {
      e.preventDefault(); drop.classList.add('on');
    });
  });
  ['dragleave', 'drop'].forEach(function (t) {
    drop.addEventListener(t, function (e) {
      e.preventDefault(); drop.classList.remove('on');
    });
  });
  drop.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handle(f);
  });
  document.addEventListener('paste', function (e) {
    var it = e.clipboardData && e.clipboardData.items;
    if (!it) return;
    for (var i = 0; i < it.length; i++) {
      if (it[i].type && it[i].type.indexOf('image') === 0) {
        var f = it[i].getAsFile();
        if (f) handle(f);
        break;
      }
    }
  });

  // 调试用：?img=<路径> 时自动识别该图（双击打开不受影响）
  var q = (location.search.match(/[?&]img=([^&]+)/) || [])[1];
  if (q) {
    var iv = setInterval(function () {
      if (!ready) return;
      clearInterval(iv);
      fetch(decodeURIComponent(q)).then(function (r) { return r.blob(); })
        .then(function (b) { handle(new File([b], 'test.jpg', { type: b.type })); })
        .catch(function (e) { setMsg('调试图加载失败：' + e); });
    }, 300);
  }
})();
</script>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--det', default=str(DEF_DET))
    ap.add_argument('--rec', default=str(DEF_REC))
    ap.add_argument('--out', default=str(OUT))
    args = ap.parse_args()

    det = Path(args.det)
    rec = Path(args.rec)
    ort_js = ORT_DIST / 'ort.min.js'
    # 新版 ORT 的 wasm 后端 = mjs 胶水 + wasm 二进制，两个都要内联
    mjs = ORT_DIST / 'ort-wasm-simd-threaded.mjs'
    wasm = ORT_DIST / 'ort-wasm-simd-threaded.wasm'
    for p in (det, rec, ort_js, mjs, wasm, DICT_PATH):
        if not p.exists():
            print(f'缺少文件：{p}')
            return 1

    dict_chars = [c for c in DICT_PATH.read_text(encoding='utf-8').split('\n') if c]
    # ORT 的 mjs 胶水里用 import.meta.url 拼 wasm 路径；内联后模块来自 blob:/data:，
    # 拿它当相对 URL 的 base 会抛 Invalid URL，所以换成固定的绝对前缀。
    mjs_text = mjs.read_text(encoding='utf-8').replace(
        'import.meta.url', '"https://local.invalid/ort/ort-wasm-simd-threaded.mjs"')
    assets = {
        'wasm': b64_gz(wasm),
        'mjs': base64.b64encode(mjs_text.encode('utf-8')).decode('ascii'),
        'det': b64_gz(det),
        'rec': b64_gz(rec),
        'dict': dict_chars,
    }
    imgproc = (STATIC / 'js' / 'imgproc.js').read_text(encoding='utf-8')
    ocrjs = (STATIC / 'js' / 'ocr.js').read_text(encoding='utf-8')

    # 避免 </script> 提前结束
    js_guard = lambda s: s.replace('</script>', '<\\/script>')
    html = (PAGE
            .replace('__ORT__', js_guard(ort_js.read_text(encoding='utf-8')))
            .replace('__ASSETS__', json.dumps(assets))
            .replace('__IMGPROC__', js_guard(imgproc))
            .replace('__OCR__', js_guard(ocrjs))
            .replace('__BUILD__', BUILD))

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding='utf-8')
    print(f'已生成 {out}  （{out.stat().st_size / 1048576:.1f} MB）')

    # 标注台：只要 rec（按框识别），不需要 det
    label_src = STATIC / 'label.html'
    if label_src.exists():
        assets2 = {'wasm': assets['wasm'], 'mjs': assets['mjs'],
                   'rec': assets['rec'], 'dict': dict_chars}
        injection = (
            '<script>' + js_guard(ort_js.read_text(encoding='utf-8')) + '</script>\n'
            '<script>window.__A = ' + json.dumps(assets2) + ';</script>\n'
            '<script>' + js_guard(imgproc) + '</script>\n'
            '<script>' + js_guard(ocrjs) + '</script>')
        lout = out.parent / 'label.html'
        lout.write_text(label_src.read_text(encoding='utf-8')
                        .replace('<!--OCR_ASSETS-->', injection, 1)
                        .replace('__BUILD__', BUILD), encoding='utf-8')
        print(f'已生成 {lout}  （{lout.stat().st_size / 1048576:.1f} MB）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
