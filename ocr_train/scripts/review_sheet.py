# -*- coding: utf-8 -*-
"""
review_sheet.py —— 生成人工/视觉复核用的拼图

只挑「需要复核」的条目（review_queue.json），每张卡放 N 条：
  标题：编号 / 文件名 / 真值 / OCR 文本 + 置信度
  主体：票面缩略 + 票面上/下两条横带放大（冠号九成印在上下带里）

输出 data/review/sheet_000.jpg ...

用法：
  python scripts/review_sheet.py                 # 全部
  python scripts/review_sheet.py --per 6 --limit 12   # 只看前 12 条
"""

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crop_note as CN

ROOT = Path(__file__).resolve().parent.parent
META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
DS = ROOT / 'data' / 'serial_dataset'
OUT = ROOT / 'data' / 'review'

CELL_W = 880
BAND_RATIO = 0.36          # 上/下横带各占票面高度的比例

_FONT_CANDIDATES = [
    r'C:\Windows\Fonts\msyh.ttc',
    r'C:\Windows\Fonts\simhei.ttf',
    r'C:\Windows\Fonts\simsun.ttc',
]
_font_cache = {}


def _font(size):
    if size in _font_cache:
        return _font_cache[size]
    from PIL import ImageFont
    f = None
    for p in _FONT_CANDIDATES:
        try:
            f = ImageFont.truetype(p, size)
            break
        except Exception:
            continue
    _font_cache[size] = f
    return f


def _text_block(lines, w, h):
    """用 PIL 画中文标题（cv2 的 Hershey 字体只有 ASCII）。"""
    from PIL import Image, ImageDraw
    img = Image.new('RGB', (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    y = 4
    for i, (txt, color) in enumerate(lines):
        f = _font(17)
        if f is not None:
            d.text((4, y), txt, font=f, fill=color)
            y += 22
        else:
            cv2.putText(np.asarray(img), txt, (4, y + 16),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1)
            y += 22
    return cv2.cvtColor(np.asarray(img), cv2.COLOR_RGB2BGR)


def _abs(p):
    if not p:
        return None
    ap = Path(p)
    return ap if ap.is_absolute() else (ROOT / p)


def _read(p):
    return cv2.imdecode(np.fromfile(str(p), dtype=np.uint8), cv2.IMREAD_COLOR)


def _fit_band(note, y0, y1):
    band = note[y0:y1]
    if band.size == 0:
        return None
    s = CELL_W / float(band.shape[1])
    return cv2.resize(band, (CELL_W, max(1, int(band.shape[0] * s))),
                      interpolation=cv2.INTER_AREA)


def _pad_canvas(img, w, h):
    out = np.full((h, w, 3), 245, np.uint8)
    ih, iw = img.shape[:2]
    out[:min(ih, h), :min(iw, w)] = img[:min(ih, h), :min(iw, w)]
    return out


def _zoom(bgr, box, w=560, h=112):
    x1, y1, x2, y2 = [int(v) for v in box]
    bw, bh = max(1, x2 - x1), max(1, y2 - y1)
    px, py = int(bw * 0.10) + 4, int(bh * 0.45) + 4
    cx1, cy1 = max(0, x1 - px), max(0, y1 - py)
    cx2, cy2 = min(bgr.shape[1], x2 + px), min(bgr.shape[0], y2 + py)
    part = bgr[cy1:cy2, cx1:cx2]
    if part.size == 0:
        return None
    s = min(w / float(part.shape[1]), h / float(part.shape[0]))
    return _pad_canvas(cv2.resize(part, (max(1, int(part.shape[1] * s)),
                                        max(1, int(part.shape[0] * s)))), w, h)


def _cell(rec, cands, idx):
    """一条藏品一个格子：标题 + 票面缩略(带框) + 候选冠号放大"""
    ap = None
    for k in ('img1_local', 'img2_local'):
        p = _abs(rec.get(k))
        if p and p.exists() and p.name == rec.get('_img'):
            ap = p
            break
    if ap is None:
        for k in ('img1_local', 'img2_local'):
            p = _abs(rec.get(k))
            if p and p.exists():
                ap = p
                break
    if ap is None:
        return None
    bgr = _read(ap)
    if bgr is None:
        return None
    nx1, ny1, nx2, ny2 = CN.find_note_bbox(bgr)
    note = bgr[ny1:ny2, nx1:nx2]
    if note.size == 0:
        return None

    line1 = f"#{idx} copyId={rec.get('copyId')}  {ap.name}"
    line2 = f"真值={rec.get('version') or '—'}"
    if cands:
        line2 += "    识别=" + " | ".join(f"{c['text']}({c['conf']:.2f})" for c in cands[:3])
    else:
        line2 += "    识别=未找到"
    head = _text_block([(line1, (0, 0, 0)), (line2[:120], (0, 0, 160))], CELL_W, 46)

    # 左：票面缩略 + 冠号位置红框
    tw, th = 300, 190
    s = min(tw / float(note.shape[1]), th / float(note.shape[0]))
    thumb = cv2.resize(note, (max(1, int(note.shape[1] * s)), max(1, int(note.shape[0] * s))))
    for c in cands:
        b = c['box']
        cv2.rectangle(thumb, (int((b[0] - nx1) * s), int((b[1] - ny1) * s)),
                      (int((b[2] - nx1) * s), int((b[3] - ny1) * s)), (0, 0, 255), 2)
    left = _pad_canvas(thumb, tw, th)
    cv2.rectangle(left, (0, 0), (tw - 1, th - 1), (150, 150, 150), 1)
    # 右：候选放大；没候选就看上下横带
    rights = []
    for c in cands[:3]:
        z = _zoom(bgr, c['box'], CELL_W - tw, 112)
        if z is not None:
            rights.append(z)
    if not rights:
        h = note.shape[0]
        for y0, y1 in ((0, int(h * BAND_RATIO)), (int(h * (1 - BAND_RATIO)), h)):
            band = note[y0:y1]
            if band.size == 0:
                continue
            s = (CELL_W - tw) / float(band.shape[1])
            rights.append(_pad_canvas(cv2.resize(
                band, (CELL_W - tw, max(1, int(band.shape[0] * s)))),
                CELL_W - tw, max(56, int(band.shape[0] * s))))
    body = np.vstack(rights) if rights else np.full((th, CELL_W - tw, 3), 245, np.uint8)
    body = _pad_canvas(body, CELL_W - tw, max(th, body.shape[0]))
    left = _pad_canvas(left, tw, body.shape[0])
    cv2.rectangle(left, (0, 0), (tw - 1, left.shape[0] - 1), (150, 150, 150), 1)
    cell = np.vstack([head, np.hstack([left, body])])
    cv2.line(cell, (0, cell.shape[0] - 1), (cell.shape[1], cell.shape[0] - 1), (0, 0, 0), 2)
    return cell


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--per', type=int, default=6, help='每张卡几条')
    ap.add_argument('--limit', type=int, default=0)
    args = ap.parse_args()

    meta = json.loads(META_PATH.read_text(encoding='utf-8'))
    by_cid = {str(r.get('copyId')): r for r in meta}

    queue = []
    qp = DS / 'review_queue.json'
    if qp.exists():
        queue = json.loads(qp.read_text(encoding='utf-8'))
    # 有冠号但状态是 review 的也算（它们不在 review_queue 里时补上）
    rp = DS / 'records.jsonl'
    if rp.exists():
        have = {str(q.get('copyId')) for q in queue}
        for ln in rp.read_text(encoding='utf-8').splitlines():
            if not ln.strip():
                continue
            r = json.loads(ln)
            if r.get('status') == 'review' and str(r.get('copyId')) not in have:
                queue.append({'copyId': r.get('copyId'), 'version': r.get('version'),
                              'img': r.get('img'), 'reason': '与真值不一致'})

    # 每个 copyId 取所有候选（正反面都可能有）
    recs = []
    if rp.exists():
        for ln in rp.read_text(encoding='utf-8').splitlines():
            if ln.strip():
                recs.append(json.loads(ln))
    rescue = {}
    sp = DS / 'rescue.json'
    if sp.exists():
        rescue = json.loads(sp.read_text(encoding='utf-8'))

    if args.limit:
        queue = queue[:args.limit]

    OUT.mkdir(parents=True, exist_ok=True)
    sheets = 0
    for start in range(0, len(queue), args.per):
        chunk = queue[start:start + args.per]
        cells = []
        for i, q in enumerate(chunk, start + 1):
            cid = str(q.get('copyId'))
            m = dict(by_cid.get(cid) or {})
            m['copyId'] = cid
            m['version'] = q.get('version') or m.get('version')
            mine = [r for r in recs if str(r.get('copyId')) == cid]
            m['_img'] = q.get('img') or (mine[0]['img'] if mine else None)
            cands = []
            for r in mine:
                if (r.get('img') or '') != (m['_img'] or ''):
                    continue                    # 方框只画在本图对应的候选上
                cands.extend(r.get('serials') or ([{'text': r.get('text'),
                                                   'conf': r.get('conf') or 0,
                                                   'box': r.get('box')}] if r.get('text') else []))
            # 分块放大补跑的结果也摆上来（还没并入数据集）
            cands.extend(rescue.get(f"{cid}|{m['_img']}") or [])
            cands.sort(key=lambda c: -(c.get('conf') or 0))
            c = _cell(m, cands, i)
            if c is not None:
                cells.append(c)
        if not cells:
            continue
        W = max(c.shape[1] for c in cells)
        canvas = np.full((sum(c.shape[0] for c in cells) + 4 * len(cells), W, 3),
                         255, np.uint8)
        y = 0
        for c in cells:
            canvas[y:y + c.shape[0], :c.shape[1]] = c
            y += c.shape[0] + 4
        path = OUT / f'sheet_{sheets:03d}.jpg'
        ok, buf = cv2.imencode('.jpg', canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        if ok:
            buf.tofile(str(path))
        print(f'{path.name}  {len(cells)} 条  {canvas.shape[1]}x{canvas.shape[0]}')
        sheets += 1
    print(f'共 {len(queue)} 条待复核，输出 {sheets} 张卡 -> {OUT}')


if __name__ == '__main__':
    main()
