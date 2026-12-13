# -*- coding: utf-8 -*-
"""
drop_server.py —— 拖一张图进去就出结果的本地测试页

为什么要本地服务：识别要跑 PaddleOCR，纯静态网页做不到，所以起一个只监听
127.0.0.1 的小服务（不对外），页面本身仍是单个 HTML。

页面里做三件事：
  1. 拖拽 / 点击选择 / Ctrl+V 粘贴图片
  2. 服务端去斜 + 贴边裁出票面 → OCR → 定位冠号
  3. 回显：原图（蓝框=票面、红框=冠号）、摆正后的票面、冠号放大、文本

用法：python scripts/drop_server.py         → http://127.0.0.1:5011
"""

import base64
import sys
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, request, jsonify, Response

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crop_note as CN
import ocr_engine
import serial_detect as SD

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 40 * 1024 * 1024


def _poly(rect, k=1.0):
    if not rect:
        return None
    pts = cv2.boxPoints(((rect['cx'] * k, rect['cy'] * k),
                         (rect['w'] * k, rect['h'] * k), 0))
    M = cv2.getRotationMatrix2D((rect['cx'] * k, rect['cy'] * k), rect['a'], 1.0)
    return cv2.transform(pts.reshape(-1, 1, 2), M).reshape(-1, 2).astype(np.int32)


def _b64(bgr, quality=88):
    ok, buf = cv2.imencode('.jpg', bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.tobytes()).decode() if ok else ''


def _fit(bgr, width):
    h, w = bgr.shape[:2]
    if w <= width:
        return bgr
    return cv2.resize(bgr, (width, max(1, int(h * width / float(w)))))


@app.route('/')
def index():
    return Response(PAGE, mimetype='text/html; charset=utf-8')


@app.route('/scan', methods=['POST'])
def scan():
    f = request.files.get('img')
    if f is None:
        return jsonify({'error': '没有收到图片'}), 400
    data = np.frombuffer(f.read(), dtype=np.uint8)
    bgr = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if bgr is None:
        return jsonify({'error': '图片解不开（换 jpg/png 试试）'}), 400
    if not ocr_engine.is_available():
        return jsonify({'error': f"OCR 不可用：{ocr_engine.get_error()}"}), 500

    view = CN.note_view(bgr)
    note = view['img']
    cands = SD.serial_candidates(bgr)
    groups = SD.select_groups(cands)
    if not groups and view['rect']:
        # 票面印的号太小、det 检不到：退回读评级标签上的 S/N / 冠号
        groups = SD.label_candidates(bgr)[:1]

    # 原图：蓝框=票面（透视四边形），红框=冠号
    vis = bgr.copy()
    th = max(2, vis.shape[1] // 500)
    if view.get('quad') is not None:
        cv2.polylines(vis, [np.asarray(view['quad'], np.int32).reshape(-1, 1, 2)],
                      True, (255, 0, 0), th)
    elif view.get('rect'):
        p = _poly(view['rect'])
        if p is not None:
            cv2.polylines(vis, [p], True, (255, 0, 0), th)
    for g in groups:
        p = _poly(g.get('rect'))
        if p is not None:
            cv2.polylines(vis, [p], True, (0, 0, 255), th)

    # 摆正后的票面 + 冠号框
    note_vis = note.copy()
    for g in groups:
        b = g.get('box_note')
        if b:
            cv2.rectangle(note_vis, (b[0], b[1]), (b[2], b[3]), (0, 0, 255), th)

    zooms = []
    for g in groups[:2]:
        b = g.get('box_note')
        if not b:
            continue
        h, w = note.shape[:2]
        pad_x, pad_y = int((b[2] - b[0]) * 0.08) + 4, int((b[3] - b[1]) * 0.3) + 4
        crop = note[max(0, b[1] - pad_y):min(h, b[3] + pad_y),
                    max(0, b[0] - pad_x):min(w, b[2] + pad_x)]
        if crop.size:
            zooms.append(_b64(_fit(crop, 560), 92))

    all_texts = [{'text': c['text'], 'conf': c['conf']} for c in cands[:8]]
    return jsonify({
        'size': {'w': bgr.shape[1], 'h': bgr.shape[0]},
        'note': view['rect'],
        'quad': None if view.get('quad') is None else
                [[float(x), float(y)] for x, y in view['quad']],
        'angle': round(view.get('angle') or 0.0, 2),
        'orig': _b64(_fit(vis, 900), 90),
        'crop': _b64(_fit(note_vis, 900), 90),
        'zooms': zooms,
        'serials': [{'text': g['text'], 'norm': g['norm'], 'conf': g['conf'],
                     'status': g['status']} for g in groups],
        'pool': all_texts,
        'ms': None,
    })


PAGE = """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>拖图识别 · 冠号</title>
<style>
body{background:#fff;color:#000;font-family:"Times New Roman","SimSun",serif;
     font-size:14px;margin:16px 22px}
h1{font-size:19px;margin:0 0 8px}
a{color:#00c}
#drop{border:2px dashed #999;border-radius:8px;padding:38px;text-align:center;
      color:#666;margin:12px 0;cursor:pointer;background:#fafafa}
#drop.on{border-color:#00c;background:#eef4ff;color:#00c}
.small{font-size:12px;color:#555}
.mono{font-family:"Courier New",monospace}
table{border-collapse:collapse;margin-top:10px}
td,th{border:1px solid #999;padding:4px 10px;vertical-align:top;text-align:left}
th{background:#eee}
.big{font-family:"Courier New",monospace;font-size:20px;font-weight:bold;background:#ffc}
.ok{color:#060;font-weight:bold}.rv{color:#b06f00;font-weight:bold}
.lb{color:#00609b;font-weight:bold}
img{border:1px solid #999;max-width:100%}
#out{display:none}
</style></head><body>

<h1>拖图识别 · 冠号</h1>
<p class="small">把评级图或裸票图拖进来（也可以点一下选择文件，或直接 Ctrl+V 粘贴截图）。
<span style="color:#00c">蓝框＝票面</span>，<span style="color:#c00">红框＝冠号</span>；
票面有倾斜会自动摆正后再裁切。</p>

<div id="drop">拖图片到这里 · 或点击选择 · 或 Ctrl+V 粘贴</div>
<input type="file" id="file" accept="image/*" style="display:none">
<div id="msg" class="small"></div>

<div id="out">
  <table>
    <tr><th>图片尺寸</th><td class="mono" id="size"></td>
        <th>检测到的倾斜</th><td class="mono" id="angle"></td></tr>
    <tr><th>冠号</th><td colspan="3" id="serials"></td></tr>
    <tr><th>其它候选</th><td colspan="3" class="small mono" id="pool"></td></tr>
  </table>
  <table><tr><td id="orig"></td><td id="crop"></td><td id="zooms"></td></tr></table>
  <p class="small">左：原图（框已按倾斜角度画出）　中：摆正并裁好的票面　右：冠号放大</p>
</div>

<script>
const drop=document.getElementById('drop'), file=document.getElementById('file');
const msg=document.getElementById('msg'), out=document.getElementById('out');

function send(f){
  if(!f) return;
  msg.textContent='识别中…（首次要加载模型，稍等）';
  const fd=new FormData(); fd.append('img', f);
  const t0=Date.now();
  fetch('/scan',{method:'POST',body:fd})
    .then(r=>r.json())
    .then(d=>{
      if(d.error){ msg.textContent='出错：'+d.error; return; }
      msg.textContent='用时 '+((Date.now()-t0)/1000).toFixed(1)+' 秒';
      document.getElementById('size').textContent=d.size.w+' × '+d.size.h;
      document.getElementById('angle').textContent=(d.angle>0?'+':'')+d.angle+'°';
      if(d.serials.length){
        document.getElementById('serials').innerHTML=d.serials.map((s,i)=>
          '<div class="big">'+s.text+'</div><span class="small">置信度 '+s.conf+
          ' · '+(s.status==='auto'?'<span class="ok">可信</span>':
              s.status==='label'?'<span class="lb">来自评级标签</span>':
              '<span class="rv">建议复核</span>')+
          '</span>').join('<hr>');
      }else{
        document.getElementById('serials').innerHTML='<span class="small">没找到冠号（背面 / 或字号太小）</span>';
      }
      document.getElementById('pool').textContent=
        d.pool.map(p=>p.text+'('+p.conf+')').join('   ')||'—';
      document.getElementById('orig').innerHTML='<img src="'+d.orig+'">';
      document.getElementById('crop').innerHTML='<img src="'+d.crop+'">';
      document.getElementById('zooms').innerHTML=
        d.zooms.map(z=>'<img src="'+z+'" style="display:block;margin-bottom:6px">').join('')||'';
      out.style.display='block';
    })
    .catch(e=>{ msg.textContent='请求失败：'+e; });
}

drop.onclick=()=>file.click();
file.onchange=e=>send(e.target.files[0]);
['dragenter','dragover'].forEach(k=>drop.addEventListener(k,e=>{
  e.preventDefault(); drop.classList.add('on');}));
['dragleave','drop'].forEach(k=>drop.addEventListener(k,e=>{
  e.preventDefault(); drop.classList.remove('on');}));
drop.addEventListener('drop',e=>{
  const f=e.dataTransfer.files && e.dataTransfer.files[0]; send(f);
});
document.addEventListener('paste',e=>{
  for(const it of (e.clipboardData||{}).items||[]){
    if(it.type.startsWith('image/')){ send(it.getAsFile()); break; }
  }
});
</script>
</body></html>
"""

if __name__ == '__main__':
    print('正在加载 OCR 模型…')
    ocr_engine.get_engine()          # 先加载好，免得第一张图等太久
    print('打开 http://127.0.0.1:5011')
    app.run(host='127.0.0.1', port=5011, debug=False, threaded=False)
