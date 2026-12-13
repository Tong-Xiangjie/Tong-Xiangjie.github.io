# -*- coding: utf-8 -*-
"""
build_serial_dataset.py —— 自动构建「冠字号」识别数据集

对每个藏品：
  1. crop_note 裁出票面（排除评级标签条）
  2. OCR 检测+识别
  3. 用 meta 里的 version 做严格校验：规范化后必须完全一致才算 auto
  4. 裁下冠号那一行 → 图片；标签用 OCR 实际读到的文本
     （不用 version 原文，避免把「ZA000000 17458」这种两段式真值塞进单行标签）

输出 data/serial_dataset/
  images/            冠号行裁图
  train.txt/val.txt  相对路径 \t 标签（按 copyId 分组切分，防止同藏品泄漏）
  dict.txt           字符集
  records.jsonl      每条记录（含原图坐标方框，供检测训练/复核）
  review_queue.json  不达标、需要人工确认的
  done.json          断点续跑用

用法：
  python scripts/build_serial_dataset.py --limit 12 --viz
  python scripts/build_serial_dataset.py            # 全量
"""

import argparse
import json
import re
import sys
import time
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crop_note as CN
import ocr_engine
import serial_detect as SD

ROOT = Path(__file__).resolve().parent.parent
META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
OUT_DIR = ROOT / 'data' / 'serial_dataset'

PAD_X = 0.04      # 冠号行左右留一点边距
PAD_Y = 0.18


def _load_meta():
    return json.loads(META_PATH.read_text(encoding='utf-8'))


def _abs(p):
    if not p:
        return None
    ap = Path(p)
    return ap if ap.is_absolute() else (ROOT / p)


def _crop_line(bgr, box):
    """按方框裁出冠号行，留少量边距。越界/退化框返回 None。"""
    h, w = bgr.shape[:2]
    try:
        x1, y1, x2, y2 = [int(v) for v in box]
    except (TypeError, ValueError):
        return None
    x1, y1 = max(0, min(x1, w - 1)), max(0, min(y1, h - 1))
    x2, y2 = max(x1 + 1, min(x2, w)), max(y1 + 1, min(y2, h))
    if x2 - x1 < 8 or y2 - y1 < 6:
        return None
    pw, ph = int((x2 - x1) * PAD_X), int((y2 - y1) * PAD_Y)
    crop = bgr[max(0, y1 - ph):min(h, y2 + ph), max(0, x1 - pw):min(w, x2 + pw)]
    if not crop.size:
        return None
    # 竖排冠号（票面竖放）：转成横排再送训练，识别模型只吃横排文本行
    if crop.shape[0] > crop.shape[1] * 1.2:
        crop = cv2.rotate(crop, cv2.ROTATE_90_CLOCKWISE)
    return crop


def _save(bgr, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    ok, buf = cv2.imencode('.jpg', bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 95])
    if ok:
        buf.tofile(str(path))


def _is_val(copy_id):
    """按 copyId 稳定切分，同一个藏品的正反面一定在同一侧。"""
    return (abs(hash(str(copy_id))) % 10) < 2


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--resume', action='store_true')
    ap.add_argument('--viz', action='store_true')
    ap.add_argument('--out', default=str(OUT_DIR))
    args = ap.parse_args()

    out_dir = Path(args.out)
    img_dir = out_dir / 'images'
    done_path = out_dir / 'done.json'
    out_dir.mkdir(parents=True, exist_ok=True)

    if not ocr_engine.is_available():
        print(f'OCR 不可用: {ocr_engine.get_error()}')
        return

    meta = _load_meta()
    done = set()
    if args.resume and done_path.exists():
        done = set(json.loads(done_path.read_text(encoding='utf-8')).get('done', []))
        print(f'续跑，已完成 {len(done)} 条')

    jobs = [r for r in meta if _abs(r.get('img1_local'))]
    if args.limit:
        jobs = jobs[:args.limit]
    print(f'待处理 {len(jobs)} 条藏品')

    est = ocr_engine.get_engine()
    if est is None:
        print('引擎初始化失败')
        return

    records, review = [], []
    train_lines, val_lines = [], []
    chars = set()
    viz_items = []
    t0 = time.time()

    if args.resume:
        for name, bucket in (('train.txt', train_lines), ('val.txt', val_lines)):
            p = out_dir / name
            if p.exists():
                bucket.extend(l for l in p.read_text(encoding='utf-8').splitlines() if l.strip())
        rp = out_dir / 'records.jsonl'
        if rp.exists():
            records.extend(json.loads(l) for l in rp.read_text(encoding='utf-8').splitlines()
                           if l.strip())
        qp = out_dir / 'review_queue.json'
        if qp.exists():
            review.extend(json.loads(qp.read_text(encoding='utf-8')))
        for ln in train_lines + val_lines:
            parts = ln.split('\t')
            if len(parts) == 2:
                chars.update(SD.norm_serial(parts[1]))

    for idx, rec in enumerate(jobs, 1):
        cid = str(rec.get('copyId'))
        if cid in done:
            continue
        gt = rec.get('version') or ''
        got = False
        for key in ('img1_local', 'img2_local'):
            ap_img = _abs(rec.get(key))
            if not ap_img or not ap_img.exists():
                continue
            bgr = cv2.imdecode(np.fromfile(str(ap_img), dtype=np.uint8), cv2.IMREAD_COLOR)
            if bgr is None:
                continue
            try:
                cands = SD.serial_candidates(bgr, gt)
            except Exception as e:                     # 单张失败不要中断整轮
                print(f'  [WARN] {ap_img.name}: {type(e).__name__}: {e}', flush=True)
                continue
            groups = SD.select_groups(cands, gt)
            if not groups:
                continue
            got = True
            # 一张票面可能有两组冠号，全部记下来；顺带按真值给结论
            serials = []
            for g in groups:
                serials.append({
                    'text': g['text'], 'norm': g['norm'], 'conf': g['conf'],
                    'box': g['box'], 'score': g['score'], 'status': g['status'],
                })
            top = serials[0]
            item = {
                'copyId': cid,
                'version': gt,
                'dataFile': rec.get('dataFile'),
                'img': ap_img.name,
                'serials': serials,
                # 下面这几个字段是 serials[0] 的副本，方便只看主冠号的地方取值
                'text': top['text'],
                'norm': top['norm'],
                'conf': top['conf'],
                'score': top['score'],
                'status': top['status'],
                'box': top['box'],
            }
            records.append(item)

            done_texts = set()
            for s in serials:
                if s['status'] != 'auto':
                    continue
                if s['text'].strip() in done_texts:
                    continue
                line_img = _crop_line(bgr, s['box'])
                if line_img is None:
                    continue
                fname = f'{cid}_{Path(ap_img.name).stem}_{len(done_texts)}.jpg'
                _save(line_img, img_dir / fname)
                line = f'images/{fname}\t{s["text"].strip()}'
                (val_lines if _is_val(cid) else train_lines).append(line)
                done_texts.add(s['text'].strip())
                chars.update(s['norm'])
                if args.viz:
                    viz_items.append((bgr.copy(), s, gt))
                    if len(viz_items) == 9:
                        _sheet(viz_items, out_dir / 'viz' / f'sheet_{idx}.jpg')
                        viz_items = []

            if not done_texts:
                review.append({'copyId': cid, 'version': gt, 'img': ap_img.name,
                               'ocr': [s['text'] for s in serials],
                               'score': top['score'], 'reason': '与真值不一致'})

        if not got:
            review.append({'copyId': cid, 'version': gt, 'reason': '未找到冠号'})

        done.add(cid)
        if idx % 20 == 0:
            dt = time.time() - t0
            print(f'  {idx}/{len(jobs)}  平均 {dt / max(1, len(done)):.1f}s/条  '
                  f'auto {len(train_lines) + len(val_lines)}  待复核 {len(review)}',
                  flush=True)

    if args.viz and viz_items:
        _sheet(viz_items, out_dir / 'viz' / 'sheet_rest.jpg')

    (out_dir / 'train.txt').write_text('\n'.join(train_lines) + '\n', encoding='utf-8')
    (out_dir / 'val.txt').write_text('\n'.join(val_lines) + '\n', encoding='utf-8')
    (out_dir / 'dict.txt').write_text('\n'.join(sorted(chars)) + '\n', encoding='utf-8')
    (out_dir / 'review_queue.json').write_text(
        json.dumps(review, ensure_ascii=False, indent=2), encoding='utf-8')
    with (out_dir / 'records.jsonl').open('w', encoding='utf-8') as f:
        for r in records:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    done_path.write_text(json.dumps({'done': sorted(done)}, ensure_ascii=False),
                         encoding='utf-8')

    print(f'\n完成：冠号样本 {len(train_lines) + len(val_lines)}'
          f'（训练 {len(train_lines)} / 验证 {len(val_lines)}），'
          f'待复核 {len(review)}，字符集 {len(chars)}')
    print(f'输出目录: {out_dir}')


def _sheet(items, out_path, cols=3, cell=360):
    rows = (len(items) + cols - 1) // cols
    canvas = np.full((rows * cell, cols * cell * 2, 3), 255, np.uint8)
    for i, (bgr, cand, gt) in enumerate(items):
        r, c = divmod(i, cols)
        vis = SD.draw_result(bgr, cand, gt)
        crop = _crop_line(bgr, cand['box'])

        def fit(im):
            hh, ww = im.shape[:2]
            sc = min(cell / float(ww), cell / float(hh))
            im = cv2.resize(im, (max(1, int(ww * sc)), max(1, int(hh * sc))))
            pad = np.full((cell, cell, 3), 245, np.uint8)
            pad[:im.shape[0], :im.shape[1]] = im
            return pad

        y0 = r * cell
        canvas[y0:y0 + cell, c * cell * 2:c * cell * 2 + cell] = fit(vis)
        canvas[y0:y0 + cell, c * cell * 2 + cell:c * cell * 2 + cell * 2] = fit(crop)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ok, buf = cv2.imencode('.jpg', canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    if ok:
        buf.tofile(str(out_path))


if __name__ == '__main__':
    main()
