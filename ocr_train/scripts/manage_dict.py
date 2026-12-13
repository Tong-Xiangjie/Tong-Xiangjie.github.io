# -*- coding: utf-8 -*-
"""
manage_dict.py —— 收集数据集中的字符，对比 PP-OCRv4 预训练字典，补缺失

PP-OCRv4 中文识别的字典默认有 6623 个字符（ppocr_keys_v1.txt）。
票证场景会多出的字符：
  - 罗马数字：ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ
  - 英文字母（港币/外汇券冠字）：A-Z
  - 可能还有老字体异体字

使用：
  python scripts/manage_dict.py \
      --meta data/processed/meta.json \
      --pretrained-dict ./assets/ppocr_keys_v1.txt \
      --output data/processed/dict_extended.txt
"""

import argparse
import json
import re
from collections import Counter
from pathlib import Path


ROMAN_CHARS = set('ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ')

# 票证常见但 PP-OCRv4 字典里可能缺的字符（先手动列一批）
EXTRA_CHARS = [
    # 罗马数字
    'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ',
    # 英镑符号（可能出现在老钞）
    '£',
    # 日元
    '¥', '￥',
]


def collect_all_chars(meta_path: str, crops_meta_path: str = None) -> Counter:
    """从元数据 + crops 基线识别结果里收集所有出现过的字符。"""
    counter = Counter()

    with open(meta_path, 'r', encoding='utf-8') as f:
        meta = json.load(f)

    for r in meta:
        for gt in r.get('gt_texts', []):
            counter.update(gt['label'])
        if r.get('version'):
            counter.update(r['version'])
        if r.get('varietyName'):
            counter.update(r['varietyName'])

    if crops_meta_path and Path(crops_meta_path).exists():
        with open(crops_meta_path, 'r', encoding='utf-8') as f:
            crops = json.load(f)
        for c in crops:
            text = c.get('baseline_text', '')
            if text and c.get('baseline_conf', 0) > 0.7:
                counter.update(text)

    return counter


def load_pretrained_dict(path: str) -> set:
    if not Path(path).exists():
        print(f'  [WARN] 预训练字典不存在: {path}')
        print('         从 PaddleOCR 包内下载: paddleocr --help 或手动下载')
        print('         https://paddleocr.bj.bcebos.com/dygraph_v2.0/en/ppocr_keys_v1.txt')
        return set()
    with open(path, 'r', encoding='utf-8') as f:
        return set(line.strip() for line in f if line.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--meta', required=True)
    ap.add_argument('--crops-meta', default=None)
    ap.add_argument('--pretrained-dict', default='')
    ap.add_argument('--output', required=True)
    args = ap.parse_args()

    counter = collect_all_chars(args.meta, args.crops_meta)
    all_chars = set(counter.keys())

    print(f'数据集中出现的字符总数: {len(all_chars)}')
    print(f'  - 罗马数字: {len(all_chars & ROMAN_CHARS)} 个')
    print(f'  - ASCII 字母: {len([c for c in all_chars if c.isascii() and c.isalpha()])} 个')
    print(f'  - ASCII 数字: {len([c for c in all_chars if c.isascii() and c.isdigit()])} 个')
    print(f'  - 其他: {len(all_chars) - len(all_chars & ROMAN_CHARS) - len([c for c in all_chars if c.isascii()])} 个')

    # 加上预设的 EXTRA_CHARS
    all_chars.update(EXTRA_CHARS)

    # 对比预训练字典
    pretrained = load_pretrained_dict(args.pretrained_dict)
    missing = all_chars - pretrained if pretrained else all_chars
    if pretrained:
        print(f'\nPP-OCRv4 预训练字典大小: {len(pretrained)}')
        print(f'数据集中缺失字符（需要补）: {len(missing)} 个')
        if missing:
            print(f'  缺失字符: {"".join(sorted(missing, key=ord))}')

    # 生成扩展字典 = 预训练字典 + 缺失字符
    out_chars = sorted((pretrained | all_chars) if pretrained else all_chars, key=ord)

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text('\n'.join(out_chars) + '\n', encoding='utf-8')

    print(f'\n✅ 扩展字典已保存: {out_path} ({len(out_chars)} 个字符)')
    print()
    print('📝 下一步：')
    print('   把这个字典路径填到 configs/rec_ppocrv4_finetune.yml 的 label_file 字段')


if __name__ == '__main__':
    main()
