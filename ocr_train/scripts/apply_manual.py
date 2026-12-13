# -*- coding: utf-8 -*-
"""
apply_manual.py —— 把视觉复核后的标注并回数据集

人工/视觉复核结果写在 data/serial_dataset/manual_labels.json，键为 "copyId|图片名"：
  {"26011874|I00181114-1.jpg": {"text": "I00181114"},
   "56515288|J180000183-1.jpg": {"text": "J18000183"},
   "90099069|J333686866-1.jpg": {"text": "J333686866",
                                 "box_norm": [0.80, 0.28, 0.87, 0.75]}}
可选字段：
  box       原图像素坐标 [x1,y1,x2,y2]，给了就用它
  box_norm  相对票面矩形（find_note_bbox）的 0~1 坐标
  两者都没有时，沿用 records.jsonl 里该图第一组的框
  drop      true 表示"这张确实没有冠号"，从记录里去掉、不进训练集

做四件事：
  1. 按标注裁出冠号行 → data/serial_dataset/images/manual_*.jpg
  2. 追加到 train.txt / val.txt（按 copyId 稳定切分）
  3. 更新 records.jsonl（标注记为 source=vision、status=auto）
  4. 从 review_queue.json 里移除已处理的条目

用法：python scripts/apply_manual.py
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crop_note as CN
import serial_detect as SD
from build_serial_dataset import _crop_line, _is_val, _save

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / 'data' / 'serial_dataset'
LABELS = DS / 'manual_labels.json'


def _abs(p):
    if not p:
        return None
    ap = Path(p)
    return ap if ap.is_absolute() else (ROOT / p)


def main():
    if not LABELS.exists():
        print(f'没有标注文件: {LABELS}')
        return
    labels = json.loads(LABELS.read_text(encoding='utf-8'))
    recs = [json.loads(l) for l in (DS / 'records.jsonl').read_text(encoding='utf-8').splitlines()
            if l.strip()]
    by_key = {}
    for r in recs:
        by_key[f"{r.get('copyId')}|{r.get('img')}"] = r

    # 先清掉上一轮并入的 manual_ 行，保证脚本可重复执行不会重复追加
    train = [l for l in (DS / 'train.txt').read_text(encoding='utf-8').splitlines()
             if l.strip() and 'manual_' not in l]
    val = [l for l in (DS / 'val.txt').read_text(encoding='utf-8').splitlines()
           if l.strip() and 'manual_' not in l]
    chars = set((DS / 'dict.txt').read_text(encoding='utf-8').split())

    img_dir = DS / 'images'
    img_dir.mkdir(parents=True, exist_ok=True)

    n_add = n_drop = n_skip = 0
    for key, lab in labels.items():
        cid, _, img_name = key.partition('|')
        rec = by_key.get(key)
        ap = None
        if rec:
            for k in ('img1_local', 'img2_local'):
                p = _abs(rec.get(k))
                if p and p.exists() and p.name == img_name:
                    ap = p
                    break
        if ap is None:                     # 记录里没有这张图，回 meta 找
            meta = json.loads((ROOT / 'data' / 'processed' / 'meta.json')
                              .read_text(encoding='utf-8'))
            m = next((x for x in meta if str(x.get('copyId')) == cid), None)
            for k in ('img1_local', 'img2_local') if m else ():
                p = _abs(m.get(k))
                if p and p.exists() and p.name == img_name:
                    ap = p
                    break
        if ap is None:
            print(f'  [SKIP] 找不到图片 {key}')
            n_skip += 1
            continue

        bgr = cv2.imdecode(np.fromfile(str(ap), dtype=np.uint8), cv2.IMREAD_COLOR)
        if bgr is None:
            n_skip += 1
            continue

        if lab.get('drop'):
            if rec:
                rec['serials'] = []
                rec['status'] = 'empty'
                rec['text'] = ''
            n_drop += 1
            continue

        text = (lab.get('text') or '').strip()
        if not text:
            n_skip += 1
            continue

        box = lab.get('box')
        if not box and lab.get('box_norm'):
            nx1, ny1, nx2, ny2 = CN.find_note_bbox(bgr)
            bw, bh = nx2 - nx1, ny2 - ny1
            a, b, c, d = lab['box_norm']
            box = [int(nx1 + a * bw), int(ny1 + b * bh), int(nx1 + c * bw), int(ny1 + d * bh)]
        if not box and rec and rec.get('serials'):
            box = rec['serials'][0]['box']
        if not box:
            print(f'  [SKIP] 没有可用方框 {key}')
            n_skip += 1
            continue

        crop = _crop_line(bgr, box)
        if crop is None:
            print(f'  [SKIP] 裁图失败 {key}')
            n_skip += 1
            continue

        fname = f'manual_{cid}_{Path(img_name).stem}.jpg'
        _save(crop, img_dir / fname)
        line = f'images/{fname}\t{text}'
        (val if _is_val(cid) else train).append(line)
        chars.update(SD.norm_serial(text))
        n_add += 1

        entry = {'text': text, 'norm': SD.norm_serial(text), 'conf': 1.0,
                 'box': [int(v) for v in box], 'score': 1.0,
                 'status': 'auto', 'source': 'vision'}
        if rec:
            serials = [s for s in (rec.get('serials') or [])
                       if SD.norm_serial(s.get('text') or '') != entry['norm']]
            rec['serials'] = [entry] + serials
            rec['status'] = 'auto'
            rec['text'], rec['norm'] = entry['text'], entry['norm']
            rec['box'], rec['conf'], rec['score'] = entry['box'], 1.0, 1.0
        else:
            new = {'copyId': cid, 'version': lab.get('version') or '',
                   'dataFile': '', 'img': img_name, 'serials': [entry],
                   'text': entry['text'], 'norm': entry['norm'], 'conf': 1.0,
                   'score': 1.0, 'status': 'auto', 'box': entry['box']}
            recs.append(new)
            by_key[key] = new

    (DS / 'train.txt').write_text('\n'.join(train) + '\n', encoding='utf-8')
    (DS / 'val.txt').write_text('\n'.join(val) + '\n', encoding='utf-8')
    (DS / 'dict.txt').write_text('\n'.join(sorted(chars)) + '\n', encoding='utf-8')
    with (DS / 'records.jsonl').open('w', encoding='utf-8') as f:
        for r in recs:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')

    qp = DS / 'review_queue.json'
    if qp.exists():
        queue = json.loads(qp.read_text(encoding='utf-8'))
        left = [q for q in queue if f"{q.get('copyId')}|{q.get('img') or ''}" not in labels
                and str(q.get('copyId')) not in {k.split('|')[0] for k in labels}]
        qp.write_text(json.dumps(left, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'待复核 {len(queue)} → {len(left)}')

    print(f'并入标注 {n_add} 条，标记无冠号 {n_drop} 条，跳过 {n_skip} 条')
    print(f'训练 {len(train)} / 验证 {len(val)}，字符集 {len(chars)}')


if __name__ == '__main__':
    main()
