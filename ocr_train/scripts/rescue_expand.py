# -*- coding: utf-8 -*-
"""
rescue_expand.py —— 补回被截断的前缀：把方框向左/右扩一点再读，读对了才采纳

很多"识别少了开头两个字母"的情况，是检测把字母和数字拆成了两个框。
这里把方框按比例左右外扩后重新识别，只有当复读结果与真值完全一致时才
写进 manual_labels.json —— 有复读做校验，不会把错误标签带进训练集。

用法：python scripts/rescue_expand.py [--apply]
"""

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_engine
import serial_detect as SD

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / 'data' / 'serial_dataset'
RATIOS = (0.20, 0.35, 0.50, 0.70)


def _read_crop(bgr, box, dl=0.0, dr=0.0):
    x1, y1, x2, y2 = [int(v) for v in box]
    w = max(1, x2 - x1)
    cx1 = max(0, x1 - int(w * dl))
    cx2 = min(bgr.shape[1], x2 + int(w * dr))
    cy1, cy2 = max(0, y1 - 4), min(bgr.shape[0], y2 + 4)
    crop = bgr[cy1:cy2, cx1:cx2]
    if crop.size == 0:
        return None, None
    if crop.shape[0] > crop.shape[1] * 1.2:
        crop = cv2.rotate(crop, cv2.ROTATE_90_CLOCKWISE)
    return crop, [cx1, cy1, cx2, cy2]


def _ocr_norm(crop):
    items, err = ocr_engine.run_ocr(crop, 'all')
    if err or not items:
        return ''
    return SD.norm_serial(''.join(i['text'] for i in items))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    args = ap.parse_args()

    meta = json.loads((ROOT / 'data' / 'processed' / 'meta.json').read_text(encoding='utf-8'))
    recs = [json.loads(l) for l in (DS / 'records.jsonl').read_text(encoding='utf-8').splitlines()
            if l.strip()]
    queue = json.loads((DS / 'review_queue.json').read_text(encoding='utf-8'))
    qcid = {str(q.get('copyId')): q for q in queue}

    labels = {}
    for r in recs:
        cid = str(r.get('copyId'))
        q = qcid.get(cid)
        if not q:
            continue
        truth = SD.split_expected(q.get('version') or '')
        if not truth:
            continue
        ap_img = None
        m = next((x for x in meta if str(x.get('copyId')) == cid), None)
        for k in ('img1_local', 'img2_local') if m else ():
            p = m.get(k)
            if not p:
                continue
            fp = Path(p) if Path(p).is_absolute() else (ROOT / p)
            if fp.exists() and fp.name == r.get('img'):
                ap_img = fp
                break
        if ap_img is None:
            continue
        bgr = cv2.imdecode(np.fromfile(str(ap_img), dtype=np.uint8), 1)
        for s in (r.get('serials') or []):
            if s.get('norm') in truth:
                continue
            found = None
            for dl in (0.0,) + RATIOS:
                for dr in (0.0,) + RATIOS:
                    crop, box = _read_crop(bgr, s['box'], dl, dr)
                    if crop is None:
                        continue
                    got = _ocr_norm(crop)
                    if got in truth:
                        found = (got, box)
                        break
                if found:
                    break
            if found:
                got, box = found
                labels[f"{cid}|{r['img']}"] = {'text': got, 'box': box,
                                               'version': q.get('version'),
                                               'from': s['text'], 'why': '外扩后复读一致'}
                print(f"  ✓ {cid} {r['img']}: {s['text']} → {got}  box={box}")
    print(f'可补回 {len(labels)} 条')
    if args.apply and labels:
        p = DS / 'manual_labels.json'
        old = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
        old.update(labels)
        p.write_text(json.dumps(old, ensure_ascii=False, indent=1), encoding='utf-8')
        print('已写入', p, len(old), '条')


if __name__ == '__main__':
    main()
