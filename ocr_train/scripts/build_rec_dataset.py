# -*- coding: utf-8 -*-
"""
build_rec_dataset.py —— 自动生成「冠字号码」识别数据集

核心思路（自动打标，不手画框）：
  1. 用已装好的 PP-OCRv5 对每张藏品图跑 det+rec
  2. 对检测到的每一行文字，用 meta.json 里的 version 真值反查：
       - version 的数字段（如 ⅣⅩ148437 → 148437）是否出现在该行
       - 该行是否含罗马数字字符
  3. 命中则判定为「冠字号码行」→ 裁剪 + 用 version 作为真值
  4. 同时生成可视化预览图（框 + 标签），方便人眼快速扫一遍

输出：
  data/rec_dataset/
    images/            裁剪出的编号行小图
    viz/               可视化预览（原图 + 框 + 标签）
    train.txt          PaddleX 格式: images/xxx.jpg<TAB>ⅣⅩ148437
    val.txt
    dict.txt           PaddleX 字符字典
    review_queue.json  自动配对不确定的样本（需人工核对）
    stats.json         统计

用法：
  # 先跑 20 条看效果
  python scripts/build_rec_dataset.py --limit 20

  # 全量
  python scripts/build_rec_dataset.py

  # 断点续跑
  python scripts/build_rec_dataset.py --resume
"""

import argparse
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent      # ocr_train/
sys.path.insert(0, str(ROOT / 'scripts'))
import ocr_engine

META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
OUT_DIR = ROOT / 'data' / 'rec_dataset'

ROMAN = set('ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ')
# 罗马数字的 ASCII 常见误识别形态（用于宽容匹配）
ROMAN_ASCII = set('IVXLCDM')


def norm(s: str) -> str:
    """归一化用于比较：去空白/标点，统一大小写。"""
    return re.sub(r'[\s\-—－:：·.,，。、]', '', s or '').upper()


def levenshtein(a: str, b: str) -> int:
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def version_parts(version: str):
    """从 version 拆出数字段和罗马数字段。"""
    digits = re.sub(r'\D', '', version or '')
    roman = ''.join(c for c in (version or '') if c in ROMAN)
    return digits, roman


def match_serial(text: str, version: str):
    """
    判断一行 OCR 文本是否是冠字号码。
    返回 (是否命中, 匹配置信度 auto|review, 命中说明)
    """
    if not text or not version:
        return False, 'no', ''

    t = norm(text)
    v = norm(version)
    digits, roman = version_parts(version)

    # 1) 整串几乎一致（去掉前缀后）
    if v and v in t:
        return True, 'auto', 'version 完整出现'

    # 2) 数字段完整出现且长度 >= 5
    if digits and len(digits) >= 5 and digits in t:
        return True, 'auto', f'数字段 {digits} 出现'

    # 3) 数字段编辑距离 1（应对 8/3、0/O 之类误识）
    if digits and len(digits) >= 6:
        # 从 t 里滑窗取等长片段比较
        L = len(digits)
        for i in range(0, max(1, len(t) - L + 1)):
            seg = t[i:i + L]
            if len(seg) == L and levenshtein(seg, digits) <= 1:
                return True, 'review', f'数字段模糊命中({seg}~{digits})'

    # 4) 含罗马数字字符 + 至少 4 位数字
    rom_in_text = sum(1 for c in text if c in ROMAN)
    ldigits = len(re.findall(r'\d', text))
    if rom_in_text >= 1 and ldigits >= 4:
        return True, 'review', f'含罗马数字{rom_in_text}个+{ldigits}位数字'

    # 5) 纯长数字串（外币冠字常无罗马数字），且 version 也是纯数字
    if digits and not roman and len(digits) >= 6 and len(re.findall(r'\d', text)) >= 6:
        if levenshtein(norm(''.join(re.findall(r'\w', t))), v) <= 2:
            return True, 'review', '纯数字串近似'

    return False, 'no', ''


def build_gt(text: str, version: str):
    """
    确定裁剪图的训练真值。
    优先用 version 原样（meta 是人工录入的权威），
    但如果 OCR 文本里明显包含额外前缀，仍用 version —— 让模型学纯编号。
    """
    return version


def draw_viz(img: Image.Image, boxes, out_path: Path):
    """在图上画出被采纳的框 + 标签。"""
    canvas = img.copy()
    d = ImageDraw.Draw(canvas)
    for b, label in boxes:
        x1, y1, x2, y2 = b
        d.rectangle([x1, y1, x2, y2], outline=(0, 170, 90), width=3)
        d.text((x1 + 4, max(0, y1 - 12)), label, fill=(200, 30, 30))
    canvas.save(out_path, quality=92)


def rel_img_path(p: str) -> Path:
    """meta 里的路径是相对 ocr_train 的，转绝对。"""
    p = Path(p)
    return p if p.is_absolute() else (ROOT / p).resolve()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--meta', default=str(META_PATH))
    ap.add_argument('--out', default=str(OUT_DIR))
    ap.add_argument('--limit', type=int, default=0, help='只处理前 N 条藏品')
    ap.add_argument('--val-ratio', type=float, default=0.15)
    ap.add_argument('--seed', type=int, default=42)
    ap.add_argument('--resume', action='store_true', help='跳过已处理过的藏品')
    ap.add_argument('--min-conf', type=float, default=0.0, help='rec 置信度下限')
    args = ap.parse_args()

    out = Path(args.out)
    img_dir = out / 'images'
    viz_dir = out / 'viz'
    img_dir.mkdir(parents=True, exist_ok=True)
    viz_dir.mkdir(parents=True, exist_ok=True)

    meta = json.loads(Path(args.meta).read_text(encoding='utf-8'))
    records = [r for r in meta if r.get('version')]
    if args.limit:
        records = records[:args.limit]
    print(f'待处理藏品: {len(records)} 条')

    # 已处理的（断点续跑）
    done_file = out / 'done.json'
    done = set()
    if args.resume and done_file.exists():
        done = set(json.loads(done_file.read_text(encoding='utf-8')))
        print(f'断点续跑：已完成 {len(done)} 条')

    if not ocr_engine.is_available():
        print('❌ PaddleOCR 不可用:', ocr_engine.get_error())
        sys.exit(1)
    print(f'OCR 引擎: PaddleOCR {ocr_engine.api_version()}')
    engine = ocr_engine.get_engine()
    if engine is None:
        print('❌ 引擎初始化失败:', ocr_engine.get_error())
        sys.exit(1)

    # 按 copyId 分组，保证同一藏品的正反面不跨集合
    import random
    random.seed(args.seed)
    cids = [r['copyId'] for r in records]
    random.shuffle(cids)
    n_val = max(1, int(len(cids) * args.val_ratio))
    val_set = set(cids[:n_val])

    train_lines, val_lines = [], []
    review = []
    stats = Counter()
    per_item = []

    t_start = time.time()
    for idx, rec in enumerate(records, 1):
        cid = rec['copyId']
        if cid in done:
            continue

        version = rec['version']
        split = 'val' if cid in val_set else 'train'
        accepted_any = False

        for img_key in ('img1_local', 'img2_local'):
            rel = rec.get(img_key)
            if not rel:
                continue
            ipath = rel_img_path(rel)
            if not ipath.exists():
                stats['img_missing'] += 1
                continue

            items, err = ocr_engine.run_ocr(str(ipath), mode='all')
            if err:
                stats['ocr_error'] += 1
                print(f'  [WARN] {ipath.name}: {err}')
                continue

            img = Image.open(str(ipath)).convert('RGB')
            iw, ih = img.size
            kept = []

            for k, it in enumerate(items):
                text = it['text']
                conf = it['conf']
                box = it['box']
                if not box or conf < args.min_conf:
                    continue
                hit, level, why = match_serial(text, version)
                if not hit:
                    continue

                x1, y1, x2, y2 = box
                pad = 3
                x1, y1 = max(0, x1 - pad), max(0, y1 - pad)
                x2, y2 = min(iw, x2 + pad), min(ih, y2 + pad)
                if x2 - x1 < 12 or y2 - y1 < 8:
                    continue

                gt = build_gt(text, version)
                fname = f'{cid}_{ipath.stem}_b{k:03d}.jpg'
                patch = img.crop((x1, y1, x2, y2))
                patch.save(img_dir / fname, quality=95)

                line = f'images/{fname}\t{gt}'
                if split == 'val':
                    val_lines.append(line)
                else:
                    train_lines.append(line)

                kept.append(([x1, y1, x2, y2], gt))
                accepted_any = True
                stats[f'accept_{level}'] += 1

                if level == 'review':
                    review.append({
                        'image': str(img_dir / fname),
                        'gt': gt,
                        'baseline_text': text,
                        'baseline_conf': round(conf, 3),
                        'reason': why,
                        'source': str(ipath),
                    })

            if kept:
                draw_viz(img, kept, viz_dir / f'{cid}_{ipath.stem}.jpg')

        if accepted_any:
            stats['item_hit'] += 1
        else:
            stats['item_miss'] += 1
            per_item.append({'copyId': cid, 'version': version, 'reason': 'no serial line'})

        done.add(cid)
        if idx % 10 == 0:
            el = time.time() - t_start
            print(f'  [{idx}/{len(records)}] 命中藏品 {stats["item_hit"]}，'
                  f'样本 {len(train_lines)+len(val_lines)}，'
                  f'用时 {el:.0f}s')

    # 写标注文件
    (out / 'train.txt').write_text('\n'.join(train_lines) + '\n', encoding='utf-8')
    (out / 'val.txt').write_text('\n'.join(val_lines) + '\n', encoding='utf-8')
    (out / 'review_queue.json').write_text(
        json.dumps(review, ensure_ascii=False, indent=2), encoding='utf-8')
    (out / 'done.json').write_text(json.dumps(sorted(done), ensure_ascii=False), encoding='utf-8')

    # 字典：真值字符 + 强制补罗马数字/数字/字母
    charset = Counter()
    for line in train_lines + val_lines:
        gt = line.split('\t', 1)[1]
        charset.update(gt)
    for c in ROMAN:
        charset[c] += 1
    for c in '0123456789':
        charset[c] += 1
    for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
        charset[c] += 1
    dict_chars = sorted(charset.keys(), key=ord)
    (out / 'dict.txt').write_text('\n'.join(dict_chars) + '\n', encoding='utf-8')

    stats_out = {
        'records': len(records),
        'train_samples': len(train_lines),
        'val_samples': len(val_lines),
        'review_samples': len(review),
        'dict_size': len(dict_chars),
        'elapsed_sec': round(time.time() - t_start, 1),
        'counters': dict(stats),
    }
    (out / 'stats.json').write_text(
        json.dumps(stats_out, ensure_ascii=False, indent=2), encoding='utf-8')

    print()
    print('=' * 55)
    print('✅ 数据集构建完成')
    print(f'  train: {len(train_lines)}   val: {len(val_lines)}')
    print(f'  需人工复核(review): {len(review)}')
    print(f'  字典大小: {len(dict_chars)}')
    print(f'  命中藏品: {stats["item_hit"]} / 未命中: {stats["item_miss"]}')
    print(f'  输出: {out}')
    print('=' * 55)
    if per_item:
        print('\n未命中样例（这些藏品没找到编号行，建议人工检查）:')
        for p in per_item[:5]:
            print(f'  copyId={p["copyId"]} version={p["version"]}')
    print('\n下一步: 打开 data/rec_dataset/viz/ 快速扫一眼框和标签是否合理')


if __name__ == '__main__':
    main()
