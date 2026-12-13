# -*- coding: utf-8 -*-
"""
crop_text_regions.py —— 用基线 PP-OCR 检测票证上的文字区域并切出小图

这是数据集构建的第二步：
  1. 加载 build_dataset.py 生成的 meta.json
  2. 对每张票证图跑 PP-OCR det（只检测，不识别）
  3. 把检测框放大一点 padding，切出文字行小图
  4. 同时跑 rec 拿到基线识别结果，用来和 version 做自动匹配
  5. 输出 crops/ 目录 + crops_meta.json（每张 crop 的基线识别文本）

使用：
  python scripts/crop_text_regions.py \
      --meta data/processed/meta.json \
      --output data/processed/crops \
      --max-images 0        # 0 = 全部；先拿小批量试验可设 10
"""

import argparse
import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageOps


def detect_and_crop(img_path: str, out_dir: Path, base_name: str,
                    ocr_engine, padding: int = 3, max_h: int = 80) -> list[dict]:
    """
    检测 + 切框 + 基线识别。
    返回 [{crop_path, bbox, baseline_text, conf}, ...]
    """
    try:
        result = ocr_engine.ocr(img_path, det=True, rec=True, cls=False)
    except Exception as e:
        print(f'  [WARN] OCR 失败 {img_path}: {e}', file=sys.stderr)
        return []

    crops = []
    if not result or not result[0]:
        return []

    img = Image.open(img_path).convert('RGB')
    iw, ih = img.size

    for i, item in enumerate(result[0]):
        box = item[0]   # [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
        try:
            text = item[1][0]   # 识别文本
            conf = item[1][1]   # 置信度
        except (IndexError, TypeError):
            text, conf = '', 0.0

        # 正矩形 bbox + padding
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        x1 = max(0, int(min(xs)) - padding)
        y1 = max(0, int(min(ys)) - padding)
        x2 = min(iw, int(max(xs)) + padding)
        y2 = min(ih, int(max(ys)) + padding)

        # 跳过太小或太大的框
        bw, bh = x2 - x1, y2 - y1
        if bw < 10 or bh < 8:
            continue
        if bh > max_h * 2:
            continue
        # 太长的（整行副标）保留，太短的（单字碎片）丢弃
        if bw > iw * 0.9:
            continue

        patch = img.crop((x1, y1, x2, y2))
        out_path = out_dir / f'{base_name}_b{i:03d}.jpg'
        patch.save(out_path, quality=95)

        crops.append({
            'crop_path': str(out_path),
            'bbox': [x1, y1, x2, y2],
            'baseline_text': text,
            'baseline_conf': round(float(conf), 3),
        })

    return crops


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--meta', required=True, help='meta.json 路径')
    ap.add_argument('--output', required=True, help='输出 crops 目录')
    ap.add_argument('--max-images', type=int, default=0, help='限制处理图片数（0=全部）')
    ap.add_argument('--skip-existing', action='store_true', help='跳过已有 crop 的图片')
    args = ap.parse_args()

    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    with open(args.meta, 'r', encoding='utf-8') as f:
        meta = json.load(f)

    # 延迟导入 PaddleOCR，方便没有安装的时候也能先看 help
    print('正在加载 PaddleOCR...')
    try:
        from paddleocr import PaddleOCR
        ocr = PaddleOCR(use_angle_cls=False, lang='ch', show_log=False)
    except ImportError as e:
        print(f'❌ PaddleOCR 未安装: {e}', file=sys.stderr)
        print('   pip install paddleocr', file=sys.stderr)
        sys.exit(1)

    all_crops_meta = []
    total = len(meta)
    processed = 0

    for idx, record in enumerate(meta):
        if args.max_images and idx >= args.max_images:
            break

        for img_key in ('img1_local', 'img2_local'):
            img_path = record.get(img_key)
            if not img_path or not os.path.exists(img_path):
                continue

            base = Path(img_path).stem  # e.g. "40-148437-1"
            sub_out = out_dir / base
            sub_out.mkdir(exist_ok=True)

            if args.skip_existing and any(sub_out.glob('*.jpg')):
                continue

            crops = detect_and_crop(img_path, sub_out, base, ocr)
            for c in crops:
                all_crops_meta.append({
                    **c,
                    'source_img': img_path,
                    'source_copyId': record.get('copyId'),
                    'source_version': record.get('version'),
                    'source_year': record.get('year'),
                    'source_variety': record.get('varietyName'),
                })

            processed += 1
            if processed % 10 == 0:
                print(f'  进度: {processed} 张图，切出 {len(all_crops_meta)} 个小图')

    # 写 crops_meta.json
    meta_out = out_dir / 'crops_meta.json'
    with open(meta_out, 'w', encoding='utf-8') as f:
        json.dump(all_crops_meta, f, ensure_ascii=False, indent=2)

    print(f'\n✅ 完成：切出 {len(all_crops_meta)} 个文字小图')
    print(f'   crops 目录: {out_dir.resolve()}')
    print(f'   元数据: {meta_out}')


if __name__ == '__main__':
    main()
