# -*- coding: utf-8 -*-
"""
rescue_serial.py —— 对"没找到冠号"的图片补一轮分块放大识别

整张票面直接送检测时，字号偏小的冠号容易被漏掉。这里把票面切成
2x2 两块（带 25% 重叠），各放大 1.6 倍再识别，最后把框映射回原图。

输出 data/serial_dataset/rescue.json：
  {"copyId|图片名": [{"text","norm","conf","box","score","status"}, ...]}

用法：python scripts/rescue_serial.py
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crop_note as CN
import ocr_engine
import serial_detect as SD

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / 'data' / 'serial_dataset'
ZOOM = 1.6


def _tiles(w, h):
    """2x2 带 25% 重叠的切块，返回 (x0, y0, x1, y1)"""
    xm, ym = int(w * 0.55), int(h * 0.55)
    return [(0, 0, xm, ym), (w - xm, 0, w, ym),
            (0, h - ym, xm, h), (w - xm, h - ym, w, h)]


def rescue(bgr, expected=None):
    nx1, ny1, nx2, ny2 = CN.find_note_bbox(bgr)
    note = bgr[ny1:ny2, nx1:nx2]
    if note.size == 0:
        return []
    h, w = note.shape[:2]
    expected_norms = SD.split_expected(expected)
    out, seen = [], set()
    for x0, y0, x1, y1 in _tiles(w, h):
        part = note[y0:y1, x0:x1]
        part = cv2.resize(part, (int(part.shape[1] * ZOOM), int(part.shape[0] * ZOOM)),
                          interpolation=cv2.INTER_CUBIC)
        items, err = ocr_engine.run_ocr(part, mode='all')
        if err or not items:
            continue
        for it in items:
            box = it.get('box')
            if not box:
                continue
            n = SD.norm_serial(it.get('text') or '')
            shape = SD._shape_score(n)
            mt = SD._match_score(n, expected_norms)
            if shape <= 0 and mt != 1.0:
                continue
            if mt == 0.0:
                continue
            b = [int(box[0] / ZOOM) + x0 + nx1, int(box[1] / ZOOM) + y0 + ny1,
                 int(box[2] / ZOOM) + x0 + nx1, int(box[3] / ZOOM) + y0 + ny1]
            k = (n, b[0] // 40, b[1] // 40)
            if k in seen:
                continue
            seen.add(k)
            conf = float(it.get('conf') or 0.0)
            score = (0.5 * shape + 0.5 * conf) if mt is None else \
                    (0.75 * mt + 0.15 * shape + 0.10 * conf)
            out.append({'text': it['text'], 'norm': n, 'conf': round(conf, 4),
                        'box': b, 'score': round(score, 4),
                        'status': 'auto' if (mt is not None and mt >= 0.9) else 'review'})
    out.sort(key=lambda d: -d['score'])
    return out


def main():
    meta = json.loads((ROOT / 'data' / 'processed' / 'meta.json').read_text(encoding='utf-8'))
    rp = DS / 'records.jsonl'
    recs = [json.loads(l) for l in rp.read_text(encoding='utf-8').splitlines() if l.strip()]
    have = {f"{r.get('copyId')}|{r.get('img')}" for r in recs}

    if not ocr_engine.is_available():
        print('OCR 不可用', ocr_engine.get_error())
        return

    out = {}
    n_img = 0
    for m in meta:
        cid = str(m.get('copyId'))
        for k in ('img1_local', 'img2_local'):
            p = m.get(k)
            if not p:
                continue
            ap = Path(p) if Path(p).is_absolute() else (ROOT / p)
            if not ap.exists():
                continue
            key = f'{cid}|{ap.name}'
            if key in have:
                continue                      # 已经有结果的不重复跑
            bgr = cv2.imdecode(np.fromfile(str(ap), dtype=np.uint8), cv2.IMREAD_COLOR)
            if bgr is None:
                continue
            n_img += 1
            cands = rescue(bgr, m.get('version'))
            if cands:
                out[key] = cands[:4]
            if n_img % 10 == 0:
                print(f'  已补 {n_img} 张，命中 {len(out)} 张', flush=True)

    (DS / 'rescue.json').write_text(json.dumps(out, ensure_ascii=False, indent=1),
                                    encoding='utf-8')
    print(f'补跑 {n_img} 张，命中冠号 {len(out)} 张 -> rescue.json')


if __name__ == '__main__':
    main()
