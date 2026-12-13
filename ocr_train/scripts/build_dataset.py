# -*- coding: utf-8 -*-
"""
build_dataset.py —— 钞券/票证 OCR 微调数据集构建

逐行解析 JS 数据文件（不用嵌套花括号正则，避免卡死）。

使用：
  python scripts/build_dataset.py \
      --data-root ../notecollection \
      --output data/processed \
      --val-ratio 0.15
"""

import argparse
import json
import os
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROMAN_CHARS = set('ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ')

# JS key 正则：支持 "key": 和 key:
# 注意：name 里如果有捕获组，这里会重复匹配导致 findall 返回多值
# 所以 JSKEY 用 (?:...) 非捕获组，但外面传入的 name 也不要包含捕获组
def JSKEY(name: str) -> str:
    return rf'(?:"{name}"|{name})\s*:\s*'

# 版本：name 可以是带捕获组的模式，外面包一层避免重复
def JSKEY_CAP(pattern: str) -> str:
    """pattern 应该像 img(\d+) 这样。findall 返回里第二个元素才是真正的捕获。"""
    return rf'(?:"{pattern}"|{pattern})\s*:\s*'
    # 上面会有重复捕获，所以 findall 会返回 3 元素；要用下面这个更干净的：
    # return rf'(?:"(?:{pattern})"|(?:{pattern}))\s*:\s*'  # 不行，pattern 里的捕获组会被吃掉


def parse_js_data_files(data_root: str) -> list[dict]:
    """逐行解析所有 JS 数据文件。"""
    data_root_p = Path(data_root)
    data_dir = data_root_p / 'data'
    records = []

    # 预编译正则
    re_series = re.compile(JSKEY(r'seriesName') + r'"([^"]*)"')
    re_variety = re.compile(JSKEY(r'varietyName') + r'"([^"]*)"')
    re_version = re.compile(JSKEY(r'version') + r'"([^"]*)"')
    re_year_val = re.compile(JSKEY(r'year') + r'(\d{4})')
    re_cid = re.compile(JSKEY(r'copyId') + r'(\d+)')
    # img 正则单独写，避免 JSKEY 里重复捕获组
    re_img = re.compile(
        r'(?:"img(\d+)"|img(\d+))\s*:\s*"(https://tong-xiangjie\.github\.io/[^"]+)"'
    )

    for js_file in sorted(data_dir.glob('*.js')):
        if js_file.name.endswith('_readme.js') or js_file.name == 'grading_fee.js':
            continue
        text = js_file.read_text(encoding='utf-8')
        if 'copies' not in text:
            continue

        lines = text.split('\n')
        current_series = ''
        current_variety = ''
        current_copy = None  # dict 或 None
        records_in_file = []

        def flush():
            nonlocal current_copy
            if current_copy and current_copy.get('img1_local'):
                records_in_file.append(current_copy)
            current_copy = None

        for line in lines:
            # seriesName
            m = re_series.search(line)
            if m:
                flush()
                current_series = m.group(1)
                continue
            # varietyName
            m = re_variety.search(line)
            if m:
                flush()
                current_variety = m.group(1)
                continue
            # copies: 数组开始
            if re.search(r'copies\s*:\s*\[', line):
                flush()
                continue
            # copyId —— 新 copy 块的起点
            m = re_cid.search(line)
            if m:
                flush()
                current_copy = {
                    'dataFile': js_file.name,
                    'seriesName': current_series,
                    'varietyName': current_variety,
                    'copyId': int(m.group(1)),
                }
                continue
            # 下面都是对 current_copy 填字段
            if current_copy is None:
                continue

            m = re_version.search(line)
            if m:
                current_copy['version'] = m.group(1)
                continue

            m = re_year_val.search(line)
            if m:
                current_copy['year'] = int(m.group(1))
                continue

            for g1, g2, url in re_img.findall(line):
                img_num = g1 or g2  # 两个捕获组总有一个有值
                img_key = f'img{img_num}_local'
                local_path = url.replace('https://tong-xiangjie.github.io/', '')
                current_copy[img_key] = str(data_root_p.parent / local_path)

        flush()
        records.extend(records_in_file)
        if records_in_file:
            print(f'  {js_file.name}: {len(records_in_file)} 条')

    return records


def extract_gt_texts(record: dict) -> list[dict]:
    """提取所有可能的真值文本。"""
    gts = []
    version = record.get('version', '')
    if version:
        gts.append({'label': version, 'kind': 'full_version'})
        digits = re.sub(r'\D', '', version)
        if digits and digits != version:
            gts.append({'label': digits, 'kind': 'number_only'})
        roman_only = ''.join(c for c in version if c in ROMAN_CHARS)
        if roman_only:
            gts.append({'label': roman_only, 'kind': 'roman_only'})

    year = record.get('year')
    if year:
        gts.append({'label': str(year), 'kind': 'year'})

    vn = record.get('varietyName', '')
    face_match = re.search(r'(\d+)\s*[元角分圆]', vn)
    if face_match:
        gts.append({'label': face_match.group(0), 'kind': 'face_value'})

    return gts


def split_by_collection(records: list[dict], val_ratio: float, seed: int) -> tuple:
    """按 copyId 分组切 train/val。"""
    import random
    random.seed(seed)

    groups = defaultdict(list)
    for r in records:
        key = r.get('copyId') or r.get('img1_local') or id(r)
        groups[key].append(r)

    group_keys = list(groups.keys())
    random.shuffle(group_keys)
    n_val = max(1, int(len(group_keys) * val_ratio))
    val_keys = set(group_keys[:n_val])

    train, val = [], []
    for k, recs in groups.items():
        if k in val_keys:
            val.extend(recs)
        else:
            train.extend(recs)

    return train, val


def build_tsv(records: list[dict], label_key: str = 'version') -> list[str]:
    """生成标注行: abs_path\tlabel"""
    lines = []
    for r in records:
        for img_key in ('img1_local', 'img2_local'):
            img_path = r.get(img_key)
            if not img_path or not os.path.exists(img_path):
                continue
            gt_text = r.get(label_key, '')
            if not gt_text:
                continue
            lines.append(f'{img_path}\t{gt_text}')
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data-root', default='../notecollection')
    ap.add_argument('--output', default='data/processed')
    ap.add_argument('--val-ratio', type=float, default=0.15)
    ap.add_argument('--seed', type=int, default=42)
    args = ap.parse_args()

    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    print('[1/5] 解析 JS 数据文件...')
    records = parse_js_data_files(args.data_root)
    print(f'    共解析到 {len(records)} 条藏品记录')

    valid = [r for r in records if r.get('img1_local') and os.path.exists(r['img1_local'])]
    print(f'    其中有本地图片的: {len(valid)} 条')

    # 检查一些坏记录
    missing = [r for r in records if r.get('img1_local') and not os.path.exists(r['img1_local'])]
    if missing:
        print(f'    ⚠️  图片路径不存在: {len(missing)} 条')
        for m in missing[:3]:
            print(f'       {m.get("copyId")}: {m.get("img1_local")}')

    print('[2/5] 切分 train/val...')
    train_recs, val_recs = split_by_collection(valid, args.val_ratio, args.seed)
    print(f'    train: {len(train_recs)} 条, val: {len(val_recs)} 条')

    print('[3/5] 收集字符集...')
    counter = Counter()
    for r in valid:
        for gt in extract_gt_texts(r):
            counter.update(gt['label'])
    charset_text = '\n'.join(sorted(counter.keys(), key=ord))
    (output_dir / 'char_dict_from_meta.txt').write_text(charset_text, encoding='utf-8')
    print(f'    字符集大小: {len(counter)} 种')
    roman_in_set = [c for c in counter if c in ROMAN_CHARS]
    if roman_in_set:
        print(f'    含罗马数字: {"".join(sorted(roman_in_set))}')

    print('[4/5] 构建标注文件...')
    train_lines = build_tsv(train_recs, label_key='version')
    val_lines = build_tsv(val_recs, label_key='version')

    (output_dir / 'train.tsv').write_text('\n'.join(train_lines) + '\n', encoding='utf-8')
    (output_dir / 'val.tsv').write_text('\n'.join(val_lines) + '\n', encoding='utf-8')
    print(f'    train.tsv: {len(train_lines)} 行')
    print(f'    val.tsv: {len(val_lines)} 行')

    print('[5/5] 保存 meta.json...')
    meta = []
    for r in valid:
        meta.append({
            'dataFile': r.get('dataFile'),
            'seriesName': r.get('seriesName'),
            'varietyName': r.get('varietyName'),
            'copyId': r.get('copyId'),
            'year': r.get('year'),
            'version': r.get('version'),
            'img1_local': r.get('img1_local'),
            'img2_local': r.get('img2_local'),
            'gt_texts': extract_gt_texts(r),
        })
    (output_dir / 'meta.json').write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8'
    )

    print()
    print('=' * 60)
    print('✅ 数据集构建完成！')
    print(f'   输出目录: {output_dir.resolve()}')
    print()
    print('📋 生成的文件:')
    for f in sorted(output_dir.iterdir()):
        size = f.stat().st_size
        if size > 1024:
            print(f'   {f.name}: {size/1024:.1f} KB')
        else:
            print(f'   {f.name}: {size} B')
    print()
    print('⚠️  提醒：当前是简化标注（整条图+version）')
    print('   真正训练 OCR rec 还需要切框 + 人工校对')


if __name__ == '__main__':
    main()
