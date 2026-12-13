# -*- coding: utf-8 -*-
"""
showcase.py —— 票证 OCR 效果可视化

四个页面：
  /       概览
  /serial 冠号识别：原图红框 + 识别文本 + 真值 + 可信/复核
  /note   票面裁切：原图红框 | 裁切结果
  /coin   硬币裁切：原图橙框 | 裁切结果

方框不靠前端画，服务端直接把框画进缩略图，前端只有 <img>，
不会因为图片缩放比例算错位置。

运行：python scripts/showcase.py    → http://127.0.0.1:5002
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, Response, abort, request

ROOT = Path(__file__).resolve().parent.parent          # ocr_train/
REPO = ROOT.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import crop_coin as CC                                  # noqa: E402
import crop_note as CN                                  # noqa: E402

app = Flask(__name__)
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0

SERIAL_DIR = ROOT / 'data' / 'serial_dataset'
META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
COIN_IMG_ROOT = REPO / 'coincollection' / 'image'
SKIP_COIN = '26852948'

_cache = {}


def _read(path):
    return cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_COLOR)


def _safe_path(rel):
    p = Path(rel)
    p = p.resolve() if p.is_absolute() else (REPO / p).resolve()
    if REPO not in p.parents and p != REPO:
        abort(403)
    if not p.exists():
        abort(404)
    return p


def _meta():
    if 'meta' not in _cache:
        _cache['meta'] = json.loads(META_PATH.read_text(encoding='utf-8'))
    return _cache['meta']


def _name_map():
    if 'names' in _cache:
        return _cache['names']
    m = {}
    for r in _meta():
        for k in ('img1_local', 'img2_local'):
            p = r.get(k)
            if not p:
                continue
            ap = Path(p) if Path(p).is_absolute() else (ROOT / p)
            ap = ap.resolve()
            if ap.exists():
                m[ap.name] = ap
    _cache['names'] = m
    return m


def _records():
    if 'records' in _cache:
        return _cache['records']
    p = SERIAL_DIR / 'records.jsonl'
    recs = []
    if p.exists():
        recs = [json.loads(l) for l in p.read_text(encoding='utf-8').splitlines() if l.strip()]
    _cache['records'] = recs
    return recs


def _rel(path):
    return Path(path).resolve().relative_to(REPO).as_posix()


def _fit(bgr, width):
    h, w = bgr.shape[:2]
    if w <= width:
        return bgr
    s = width / float(w)
    return cv2.resize(bgr, (width, max(1, int(h * s))), interpolation=cv2.INTER_AREA)


def _draw_box(bgr, box, color):
    x1, y1, x2, y2 = [int(v) for v in box]
    cv2.rectangle(bgr, (x1, y1), (x2, y2), color, max(2, bgr.shape[1] // 400))
    return bgr


def _encode(bgr, quality=86):
    ok, buf = cv2.imencode('.jpg', bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        abort(500)
    return Response(buf.tobytes(), mimetype='image/jpeg')


# ======================= 图片接口 =======================

@app.route('/thumb')
def thumb():
    p = _safe_path(request.args['path'])
    w = int(request.args.get('w', '520'))
    box = request.args.get('box')
    key = ('thumb', str(p), box, w)
    if key in _cache:
        return Response(_cache[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    if box:
        bgr = _draw_box(bgr, [float(v) for v in box.split(',')], (0, 0, 255))
    ok, buf = cv2.imencode('.jpg', _fit(bgr, w), [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    if not ok:
        abort(500)
    _cache[key] = buf.tobytes()
    return Response(_cache[key], mimetype='image/jpeg')


@app.route('/note_box')
def note_box():
    p = _safe_path(request.args['path'])
    key = ('notebox', str(p))
    if key in _cache:
        return Response(_cache[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    vis = _fit(_draw_box(bgr, CN.find_note_bbox(bgr), (0, 0, 255)), 520)
    ok, buf = cv2.imencode('.jpg', vis, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    _cache[key] = buf.tobytes()
    return Response(_cache[key], mimetype='image/jpeg')


@app.route('/note_crop')
def note_crop():
    p = _safe_path(request.args['path'])
    key = ('notecrop', str(p))
    if key in _cache:
        return Response(_cache[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    x1, y1, x2, y2 = CN.find_note_bbox(bgr)
    ok, buf = cv2.imencode('.jpg', _fit(bgr[y1:y2, x1:x2], 520),
                           [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    _cache[key] = buf.tobytes()
    return Response(_cache[key], mimetype='image/jpeg')


@app.route('/coin_box')
def coin_box():
    p = _safe_path(request.args['path'])
    key = ('coinbox', str(p))
    if key in _cache:
        return Response(_cache[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    vis = _fit(_draw_box(bgr, CC.find_coin_bbox(bgr), (0, 140, 255)), 520)
    ok, buf = cv2.imencode('.jpg', vis, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    _cache[key] = buf.tobytes()
    return Response(_cache[key], mimetype='image/jpeg')


@app.route('/coin_crop')
def coin_crop():
    p = _safe_path(request.args['path'])
    key = ('coincrop', str(p))
    if key in _cache:
        return Response(_cache[key], mimetype='image/jpeg')
    bgr = _read(p)
    if bgr is None:
        abort(404)
    x1, y1, x2, y2 = CC.find_coin_bbox(bgr)
    ok, buf = cv2.imencode('.jpg', _fit(bgr[y1:y2, x1:x2], 520),
                           [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    _cache[key] = buf.tobytes()
    return Response(_cache[key], mimetype='image/jpeg')


# ======================= 页面 =======================

CSS = """
:root{--bg:#f5f1eb;--card:#fff;--ink:#2c2416;--soft:#6b5e4a;--gold:#b8860b;
      --gold2:#e8d7a8;--red:#8b2e1f;--border:#d6cbb8;--ok:#0a7;--warn:#b06f00;}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
     background:var(--bg);color:var(--ink)}
header{background:var(--card);border-bottom:1px solid var(--border);padding:20px 28px}
header h1{font-size:19px;font-weight:600;letter-spacing:.5px}
header small{color:var(--soft);font-weight:400;font-size:12px;margin-left:10px}
nav{margin-top:12px;display:flex;gap:8px;flex-wrap:wrap}
nav a{padding:6px 14px;border-radius:20px;text-decoration:none;color:var(--soft);
      font-size:13px;border:1px solid transparent}
nav a.on,nav a:hover{color:var(--ink);border-color:var(--gold2);background:#fbf7ef}
.wrap{padding:22px 28px}
.stats{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:20px}
.stat{background:var(--card);border-radius:14px;padding:14px 20px;flex:1;min-width:130px;
      box-shadow:0 2px 10px rgba(44,36,22,.06)}
.stat b{display:block;font-size:26px;color:var(--red)}
.stat span{font-size:12px;color:var(--soft)}
.bar{background:var(--card);border-radius:14px;padding:12px 18px;margin-bottom:18px;
     display:flex;gap:12px;align-items:center;flex-wrap:wrap;
     box-shadow:0 2px 10px rgba(44,36,22,.06);font-size:13px}
.bar a,.bar button{padding:5px 12px;border-radius:16px;border:1px solid var(--border);
     background:#fff;color:var(--soft);text-decoration:none;font-size:12px;cursor:pointer}
.bar a.on{background:var(--gold2);color:var(--ink);border-color:var(--gold)}
input[type=text]{padding:6px 12px;border-radius:8px;border:1px solid var(--border);
     font-size:13px;width:200px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}
.card{background:var(--card);border-radius:14px;overflow:hidden;
      box-shadow:0 2px 10px rgba(44,36,22,.06)}
.card .imgs{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--border)}
.card .imgs img{width:100%;height:200px;object-fit:contain;background:#2b2b2b;display:block}
.card .meta{padding:10px 14px}
.mono{font-family:Menlo,Consolas,monospace}
.txt{font-size:17px;font-weight:600;letter-spacing:.5px}
.sub{font-size:12px;color:var(--soft);margin-top:3px}
.badge{display:inline-block;padding:2px 8px;border-radius:5px;font-size:11px;
       margin-left:6px;font-weight:400}
.badge.ok{background:#e3f7ef;color:var(--ok)}
.badge.warn{background:#fdf1dc;color:var(--warn)}
.empty{color:var(--soft);padding:40px;text-align:center}
"""

NAV = [('/', '概览'), ('/serial', '冠号识别'), ('/note', '票面裁切'), ('/coin', '硬币裁切')]


def shell(page, title, sub, body):
    links = ''.join(
        f'<a href="{u}" class="{"on" if u == page else ""}">{n}</a>' for u, n in NAV)
    return (f'<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">'
            f'<title>{title} · 票证 OCR</title><style>{CSS}</style></head><body>'
            f'<header><h1>{title}<small>{sub}</small></h1><nav>{links}</nav></header>'
            f'{body}</body></html>')


def pager(off, size, total, base, left=''):
    prev = (f'<a href="{base}?offset={max(0, off - size)}">← 上一批</a>'
            if off > 0 else '<span></span>')
    nxt = (f'<a href="{base}?offset={off + size}" style="margin-left:auto">下一批 →</a>'
           if off + size < total else '<span style="margin-left:auto"></span>')
    return (f'<div class="bar">{left}<span style="color:#6b5e4a">'
            f'{off + 1}–{min(off + size, total)} / {total}</span>{prev}{nxt}</div>')


@app.route('/')
def index():
    recs = _records()
    auto = sum(1 for r in recs if r.get('status') == 'auto')
    review = len(recs) - auto
    meta = _meta()
    coins = [p for p in COIN_IMG_ROOT.rglob('*.jpg')
             if p.parent.name != 'thumb' and SKIP_COIN not in p.name]
    dp = SERIAL_DIR / 'dict.txt'
    chars = len([l for l in dp.read_text(encoding='utf-8').splitlines() if l.strip()]) \
        if dp.exists() else 0
    stats = [('藏品总数', len(meta)),
             ('有本地图', sum(1 for r in meta if r.get('img1_local'))),
             ('冠号自动通过', auto), ('冠号待复核', review),
             ('冠号字符集', chars), ('硬币图', len(coins))]
    cards = ''.join(f'<div class="stat"><b>{v}</b><span>{k}</span></div>' for k, v in stats)
    body = (f'<div class="wrap"><div class="stats">{cards}</div>'
            '<div class="bar"><a href="/serial">→ 冠号识别（红框 + 文本）</a>'
            '<a href="/note">→ 票面裁切</a><a href="/coin">→ 硬币裁切</a></div></div>')
    return shell('/', '概览', '数据规模与自动/人工分工', body)


@app.route('/serial')
def serial_page():
    recs = _records()
    status = request.args.get('status', '')
    q = (request.args.get('q') or '').strip().lower()
    rows = [r for r in recs
            if (not status or r.get('status') == status)
            and (not q or q in str(r.get('text', '')).lower()
                 or q in str(r.get('version', '')).lower()
                 or q in str(r.get('copyId', '')))]
    names = _name_map()
    cards = []
    for r in rows[:120]:
        p = names.get(r.get('img') or '')
        if not p:
            continue
        rel = _rel(p)
        box = ','.join(str(int(v)) for v in r['box']) if r.get('box') else ''
        ok = r.get('status') == 'auto'
        cards.append(
            f'<div class="card"><div class="imgs">'
            f'<img loading="lazy" src="/thumb?path={rel}&box={box}&w=520">'
            f'<img loading="lazy" src="/thumb?path={rel}&box={box}&w=2000">'
            f'</div><div class="meta">'
            f'<div class="txt mono">{r.get("text", "")}'
            f'<span class="badge {"ok" if ok else "warn"}">'
            f'{"可信" if ok else "待复核"}</span></div>'
            f'<div class="sub mono">真值 {r.get("version") or "—"} · conf {r.get("conf")}</div>'
            f'<div class="sub">copyId {r.get("copyId")} · {r.get("dataFile")}</div>'
            f'</div></div>')
    filt = (f'<a href="/serial" class="{"" if status else "on"}">全部 {len(recs)}</a>'
            f'<a href="/serial?status=auto" class="{"on" if status == "auto" else ""}">可信</a>'
            f'<a href="/serial?status=review" class="{"on" if status == "review" else ""}">'
            f'待复核</a>'
            f'<form method="get" action="/serial" style="margin-left:auto;display:flex;gap:8px">'
            f'<input type="text" name="q" value="{q}" placeholder="搜冠号 / copyId">'
            f'<button>搜索</button></form>')
    grid = ''.join(cards) or '<div class="empty">没有匹配记录</div>'
    body = f'<div class="wrap"><div class="bar">{filt}</div><div class="grid">{grid}</div></div>'
    return shell('/serial', '冠号识别', '左：原图红框＝识别位置　右：该区域放大', body)


@app.route('/note')
def note_page():
    meta = [r for r in _meta() if r.get('img1_local')]
    off = max(0, int(request.args.get('offset', 0) or 0))
    cards = []
    for r in meta[off:off + 24]:
        p = Path(r['img1_local']) if Path(r['img1_local']).is_absolute() else ROOT / r['img1_local']
        if not p.exists():
            continue
        rel = _rel(p)
        cards.append(
            f'<div class="card"><div class="imgs">'
            f'<img loading="lazy" src="/note_box?path={rel}">'
            f'<img loading="lazy" src="/note_crop?path={rel}">'
            f'</div><div class="meta">'
            f'<div class="txt mono">{r.get("version") or "—"}</div>'
            f'<div class="sub">{r.get("varietyName") or ""} · copyId {r.get("copyId")}</div>'
            f'</div></div>')
    body = (f'<div class="wrap">{pager(off, 24, len(meta), "/note")}'
            f'<div class="grid">{"".join(cards)}</div></div>')
    return shell('/note', '票面裁切', '左：原图红框　右：裁出的票面（已排除标签条）', body)


@app.route('/coin')
def coin_page():
    imgs = sorted(p for p in COIN_IMG_ROOT.rglob('*.jpg')
                  if p.parent.name != 'thumb' and SKIP_COIN not in p.name)
    off = max(0, int(request.args.get('offset', 0) or 0))
    cards = []
    for p in imgs[off:off + 24]:
        rel = _rel(p)
        cards.append(
            f'<div class="card"><div class="imgs">'
            f'<img loading="lazy" src="/coin_box?path={rel}">'
            f'<img loading="lazy" src="/coin_crop?path={rel}">'
            f'</div><div class="meta">'
            f'<div class="txt mono" style="font-size:14px">{p.stem}</div>'
            f'<div class="sub">{p.parent.name}</div></div></div>')
    body = (f'<div class="wrap">{pager(off, 24, len(imgs), "/coin", "<span></span>")}'
            f'<div class="grid">{"".join(cards)}</div></div>')
    return shell('/coin', '硬币裁切', '左：原图橙框　右：裁出的硬币（含异形币）', body)


if __name__ == '__main__':
    print('打开 http://127.0.0.1:5002')
    app.run(host='127.0.0.1', port=5002, debug=False, threaded=True)
