# -*- coding: utf-8 -*-
"""
demo_site.py —— 千禧年风格的模型演示站

白底黑字、蓝色下划线链接、表格排版，点开一个藏品就直接跑模型：
  票面裁切 → 冠号识别（文本 + 方框）→ 和真值比对

页面：
  /            首页（上传图片 / 搜索 / 藏品列表）
  /item?cid=   某个藏品跑模型
  /coins       硬币裁切示例

运行：python scripts/demo_site.py   → http://127.0.0.1:5003
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, Response, abort, redirect, request

ROOT = Path(__file__).resolve().parent.parent
REPO = ROOT.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import crop_coin as CC                     # noqa: E402
import crop_note as CN                     # noqa: E402
import ocr_engine                          # noqa: E402
import serial_detect as SD                 # noqa: E402

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 32 * 1024 * 1024

META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
COIN_ROOT = REPO / 'coincollection' / 'image'
UP_DIR = ROOT / 'data' / 'demo_uploads'
_thumb = {}
_model = {}


def _read(p):
    return cv2.imdecode(np.fromfile(str(p), dtype=np.uint8), cv2.IMREAD_COLOR)


def _safe(rel):
    p = Path(rel)
    p = p.resolve() if p.is_absolute() else (REPO / p).resolve()
    if REPO not in p.parents and p != REPO:
        abort(403)
    if not p.exists():
        abort(404)
    return p


def _rel(p):
    try:
        return Path(p).resolve().relative_to(REPO).as_posix()
    except ValueError:
        return Path(p).resolve().as_posix()


def _meta():
    if 'm' not in _model:
        _model['m'] = json.loads(META_PATH.read_text(encoding='utf-8'))
    return _model['m']


def _jpeg(bgr, q=86):
    ok, buf = cv2.imencode('.jpg', bgr, [int(cv2.IMWRITE_JPEG_QUALITY), q])
    if not ok:
        abort(500)
    return Response(buf.tobytes(), mimetype='image/jpeg')


def _fit(bgr, w):
    h, ww = bgr.shape[:2]
    if ww <= w:
        return bgr
    return cv2.resize(bgr, (w, max(1, int(h * w / float(ww)))), interpolation=cv2.INTER_AREA)


def _box(bgr, box, color=(255, 0, 0)):
    x1, y1, x2, y2 = [int(v) for v in box]
    cv2.rectangle(bgr, (x1, y1), (x2, y2), color, max(2, bgr.shape[1] // 420))
    return bgr


# ------------------------ 图片 ------------------------

@app.route('/img')
def img():
    """原图带框：nbox=票面框（红），sbox=冠号框（蓝，多组用 ; 分隔）"""
    p = _safe(request.args['path'])
    w = int(request.args.get('w', '640'))
    nbox = request.args.get('nbox', '')
    sbox = request.args.get('sbox', '')
    key = ('i', str(p), nbox, sbox, w)
    if key in _thumb:
        return Response(_thumb[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    if nbox:
        bgr = _box(bgr, [float(v) for v in nbox.split(',')], (0, 0, 255))     # 红：票面
    for part in [s for s in sbox.split(';') if s]:
        bgr = _box(bgr, [float(v) for v in part.split(',')], (255, 0, 0))     # 蓝：冠号
    ok, buf = cv2.imencode('.jpg', _fit(bgr, w), [int(cv2.IMWRITE_JPEG_QUALITY), 84])
    _thumb[key] = buf.tobytes()
    return Response(_thumb[key], mimetype='image/jpeg')


@app.route('/sbox')
def sbox():
    """按方框裁一小块（冠号放大），左右留边"""
    p = _safe(request.args['path'])
    box = [float(v) for v in request.args['box'].split(',')]
    w = int(request.args.get('w', '560'))
    key = ('s', str(p), request.args['box'], w)
    if key in _thumb:
        return Response(_thumb[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    h, ww = bgr.shape[:2]
    x1, y1, x2, y2 = [int(v) for v in box]
    px, py = int((x2 - x1) * 0.06), int((y2 - y1) * 0.35)
    part = bgr[max(0, y1 - py):min(h, y2 + py), max(0, x1 - px):min(ww, x2 + px)]
    if part.size == 0:
        abort(404)
    ok, buf = cv2.imencode('.jpg', _fit(part, w), [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    _thumb[key] = buf.tobytes()
    return Response(_thumb[key], mimetype='image/jpeg')


@app.route('/crop')
def crop():
    p = _safe(request.args['path'])
    kind = request.args.get('kind', 'note')
    key = ('c', str(p), kind)
    if key in _thumb:
        return Response(_thumb[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    if kind == 'coin':
        x1, y1, x2, y2 = CC.find_coin_bbox(bgr)
    else:
        x1, y1, x2, y2 = CN.find_note_bbox(bgr)
    ok, buf = cv2.imencode('.jpg', _fit(bgr[y1:y2, x1:x2], 640),
                           [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    _thumb[key] = buf.tobytes()
    return Response(_thumb[key], mimetype='image/jpeg')


# ------------------------ 页面骨架（千禧年风） ------------------------

HEAD = """<html><head><meta charset="utf-8">
<title>%s</title>
<style>
body{background:#ffffff;color:#000000;font-family:"Times New Roman","SimSun",serif;
     font-size:14px;margin:16px 24px}
h1{font-size:20px;font-weight:bold;margin:0 0 4px 0}
h2{font-size:16px;font-weight:bold;margin:18px 0 6px 0}
a{color:#0000cc;text-decoration:underline}
a:visited{color:#660099}
hr{border:0;border-top:1px solid #999999;margin:10px 0}
table{border-collapse:collapse;font-size:14px}
td,th{border:1px solid #999999;padding:3px 8px;vertical-align:top}
th{background:#eeeeee;text-align:left}
.small{font-size:12px;color:#555555}
.mono{font-family:"Courier New",monospace}
.ok{color:#006600;font-weight:bold}
.bad{color:#cc0000;font-weight:bold}
.big{font-family:"Courier New",monospace;font-size:22px;font-weight:bold;
     letter-spacing:1px;background:#ffffcc}
img{border:1px solid #999999}
form{margin:6px 0}
input[type=text]{border:1px solid #777;font-size:14px}
</style></head><body>
"""


def page(title, body):
    return Response(HEAD % title + body + '<hr><p class="small">票证 OCR 演示 · '
                    'PaddleOCR + 票面裁切 + 冠号定位</p></body></html>',
                    mimetype='text/html; charset=utf-8')


def h(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'))


# ------------------------ 首页 ------------------------

@app.route('/')
def index():
    q = (request.args.get('q') or '').strip()
    meta = [r for r in _meta() if r.get('img1_local')]
    if q:
        ql = q.lower()
        meta = [r for r in meta
                if ql in str(r.get('version', '')).lower()
                or ql in str(r.get('varietyName', '')).lower()
                or ql in str(r.get('copyId', '')) or ql in str(r.get('seriesName', '')).lower()]
    rows = ''.join(
        f'<tr><td><a href="/item?cid={r.get("copyId")}">{r.get("copyId")}</a></td>'
        f'<td class="mono">{h(r.get("version") or "—")}</td>'
        f'<td>{h(r.get("varietyName") or "")}</td>'
        f'<td class="small">{h(r.get("dataFile") or "")}</td></tr>'
        for r in meta[:120])
    body = f"""
<h1>票证 OCR 模型演示</h1>
<p class="small">点藏品编号 → 自动裁出票面、定位冠字号并识别；也可以在下面直接上传图片。</p>
<hr>
<h2>上传图片跑模型</h2>
<form action="/upload" method="post" enctype="multipart/form-data">
  选择图片：<input type="file" name="file" accept="image/*">
  类型：<select name="kind">
    <option value="note">纸币（裁票面 + 认冠号）</option>
    <option value="coin">硬币（裁硬币）</option>
  </select>
  <input type="submit" value="开始识别">
</form>
<p class="small">也可以贴仓库里的图片路径：</p>
<form action="/run" method="get">
  <input type="text" name="path" size="60" placeholder="notecollection/image/comm/J037241561-70-1.jpg">
  <select name="kind"><option value="note">纸币</option><option value="coin">硬币</option></select>
  <input type="submit" value="识别">
</form>
<hr>
<h2>藏品列表（{len(meta)} 条）</h2>
<form action="/" method="get">搜索：
  <input type="text" name="q" size="24" value="{h(q)}" placeholder="冠号 / 名称 / copyId">
  <input type="submit" value="查找"></form>
<table>
<tr><th>编号</th><th>真值冠号</th><th>名称</th><th>来源</th></tr>
{rows}
</table>
<p class="small">只显示前 120 条。<a href="/coins">→ 硬币裁切演示</a></p>
"""
    return page('票证 OCR 模型演示', body)


# ------------------------ 单图跑模型 ------------------------

def _verdict(norm, gt):
    """返回 (文字, class)。前缀/后缀也算一致（连体钞真值是区间、两段式真值）。"""
    if not gt:
        return '—', ''
    mt = SD._match_score(norm, SD.split_expected(gt))
    if mt is None:
        return '—', ''
    if mt >= 1.0:
        return '与真值一致', 'ok'
    if mt >= 0.9:
        return '与真值部分一致（真值是连体钞区间或多段）', 'ok'
    if mt >= 0.85:
        return '差 1 个字符，需复核', 'small'
    return '与真值不一致', 'bad'


def run_note(rel, gt=None):
    p = _safe(rel)
    bgr = _read(p)
    if bgr is None:
        abort(404)
    nbox = CN.find_note_bbox(bgr)
    cands = SD.serial_candidates(bgr, gt)

    # 去重后最多展示两组（同面两端 / 正背两面各一组的情况都覆盖）
    uniq = []
    for c in cands:
        if not any(c['norm'] == u['norm'] for u in uniq):
            uniq.append(c)
        if len(uniq) >= 2:
            break

    rows = [f'<tr><th>文件</th><td class="mono">{h(Path(rel).name)}</td></tr>',
            f'<tr><th>真值</th><td class="mono">{h(gt or "—")}</td></tr>']
    if uniq:
        for i, c in enumerate(uniq, 1):
            tag = f'冠号{i}' if len(uniq) > 1 else '识别冠号'
            txt, cls = _verdict(c['norm'], gt)
            rows.append(
                f'<tr><th>{tag}</th><td class="big">{h(c["text"])}</td></tr>'
                f'<tr><th>　置信度</th><td>{c["conf"]}　'
                f'<span class="{cls}">{txt}</span></td></tr>'
                f'<tr><th>　方框</th><td class="mono">{c["box"]}</td></tr>')
    else:
        rows.append('<tr><th>识别冠号</th><td class="small">本面未找到冠号'
                    '（多数券的冠号只印在票面正面）</td></tr>')

    nb = ','.join(str(int(v)) for v in nbox)
    sb = ';'.join(','.join(str(int(v)) for v in c['box']) for c in uniq)
    zoom = ''
    if uniq:
        zoom = (f'<td><img src="/sbox?path={rel}&box={sb.split(";")[0]}&w=560">'
                f'<br><span class="small">冠号放大</span></td>')

    return f"""
<h2>识别结果</h2>
<table>{''.join(rows)}</table>
<h2>票面裁切 / 冠号位置</h2>
<table><tr>
<td><img src="/img?path={rel}&nbox={nb}&sbox={sb}&w=560"><br>
<span class="small">原图：<span style="color:#cc0000">红框＝票面</span>　
<span style="color:#0000cc">蓝框＝冠号</span></span></td>
<td><img src="/crop?path={rel}&kind=note&w=560"><br><span class="small">裁出的票面</span></td>
{zoom}
</tr></table>
"""


def run_coin(rel):
    p = _safe(rel)
    bgr = _read(p)
    if bgr is None:
        abort(404)
    box = CC.find_coin_bbox(bgr)
    b = ','.join(str(int(v)) for v in box)
    return f"""
<h2>硬币裁切</h2>
<table><tr>
<td><img src="/img?path={rel}&box={b}&w=520"><br><span class="small">原图</span></td>
<td><img src="/crop?path={rel}&kind=coin&w=520"><br><span class="small">裁出的硬币</span></td>
</tr></table>
"""


@app.route('/item')
def item():
    cid = request.args.get('cid', '')
    rec = next((r for r in _meta() if str(r.get('copyId')) == str(cid)), None)
    if rec is None:
        abort(404)
    gt = rec.get('version') or ''
    parts = [f'<h1>copyId {h(cid)}</h1>',
             f'<p>真值冠号：<span class="mono">{h(gt or "—")}</span>　'
             f'{h(rec.get("varietyName") or "")}　'
             f'<span class="small">{h(rec.get("seriesName") or "")}</span></p><hr>']
    for k in ('img1_local', 'img2_local'):
        p = rec.get(k)
        if not p:
            continue
        ap = Path(p) if Path(p).is_absolute() else ROOT / p
        if not ap.exists():
            continue
        parts.append(run_note(_rel(ap), gt))
    body = ''.join(parts) + '<p><a href="/">← 返回列表</a></p>'
    return page(f'copyId {cid}', body)


@app.route('/run')
def run():
    rel = request.args.get('path', '')
    kind = request.args.get('kind', 'note')
    body = (f'<h1>{"硬币" if kind == "coin" else "纸币"}识别</h1>'
            f'<p class="small mono">{h(rel)}</p><hr>')
    body += run_coin(rel) if kind == 'coin' else run_note(rel)
    body += '<p><a href="/">← 返回列表</a></p>'
    return page('识别结果', body)


@app.route('/upload', methods=['POST'])
def upload():
    f = request.files.get('file')
    if not f or not f.filename:
        abort(400)
    UP_DIR.mkdir(parents=True, exist_ok=True)
    name = Path(f.filename).name
    dst = UP_DIR / name
    f.save(str(dst))
    return redirect(f'/run?path={_rel(dst)}&kind={request.form.get("kind", "note")}')


@app.route('/coins')
def coins():
    imgs = sorted(p for p in COIN_ROOT.rglob('*.jpg')
                  if p.parent.name != 'thumb' and '26852948' not in p.name)[:30]
    rows = ''.join(
        f'<tr><td class="mono">{p.stem}</td><td>{p.parent.name}</td>'
        f'<td><img src="/crop?path={_rel(p)}&kind=coin&w=160"></td>'
        f'<td><a href="/run?path={_rel(p)}&kind=coin">打开</a></td></tr>'
        for p in imgs)
    body = f"""<h1>硬币裁切演示</h1>
<p class="small">圆币、异形币（方孔／多边形）都在同一套流程里；装帧盒那枚已跳过。</p><hr>
<table><tr><th>文件</th><th>目录</th><th>裁切</th><th></th></tr>{rows}</table>
<p><a href="/">← 返回列表</a></p>"""
    return page('硬币裁切', body)


if __name__ == '__main__':
    print('http://127.0.0.1:5003')
    app.run(host='127.0.0.1', port=5003, debug=False, threaded=True)
