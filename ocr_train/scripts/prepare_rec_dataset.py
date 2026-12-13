# -*- coding: utf-8 -*-
"""
prepare_rec_dataset.py —— 把「标注台导出 zip」和「现有自动数据集」合并成可训练的识别数据集

字典固定为 46 个字符：
  0-9 A-Z  +  罗马数字 Ⅰ Ⅱ Ⅲ Ⅳ Ⅴ Ⅵ Ⅶ Ⅷ Ⅸ Ⅹ

用法：
  # 只用标注台导出的 zip
  python scripts/prepare_rec_dataset.py --zip D:/note-labels-20261213-0012.zip --out data/rec_dataset_v2

  # 合并现有自动数据集（data/serial_dataset）里的样本
  python scripts/prepare_rec_dataset.py --zip xxx.zip --auto data/serial_dataset

说明：
  - 标签里出现字典外字符（中文、斜杠、Ⅺ/Ⅻ、小写以外的符号）的样本会被丢弃并计数，
    不做静默改写，避免「图里有的字被删掉」导致图文对不上。
  - 空格和常见标点会被去掉（"ZA000000 17458" → "ZA00000017458"）。
  - 按原图名分组切分 train/val，同一张票的正反面不会分到两边。
"""

import argparse
import hashlib
import io
import json
import re
import shutil
import sys
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

DIGITS = '0123456789'
LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
ROMAN10 = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ'
ASCII_OF = {
    'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V',
    'Ⅵ': 'VI', 'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X'
}
CHARSET = set(DIGITS + LETTERS + ROMAN10)
DICT = list(DIGITS + LETTERS + ROMAN10)

STRIP = re.compile(r'[\s\-—－:：·.,，。、_/\\|〈〉《》「」【】\[\]()（）<>{}]+')


def clean_label(text: str):
    """规范化标签；返回 (label, None) 或 (None, 原因)。"""
    if not text:
        return None, 'empty'
    # L/K、C/V 这种「上下叠放的冠字」写法：裁图是竖框，旋转后字母是躺倒的，
    # 直接当横排文本训会把噪声带进模型，先不入库（要保留就上下各标一框）
    if re.search(r'[/|｜]', text):
        return None, 'stacked'
    t = STRIP.sub('', text).upper()
    if not t:
        return None, 'empty'
    bad = [c for c in t if c not in CHARSET]
    if bad:
        return None, 'bad_char:' + ''.join(sorted(set(bad)))
    return t, None


def group_key(name: str) -> str:
    """从文件名取「同一张票」的分组键：25657826-1__3 → 25657826"""
    stem = Path(name).stem
    return re.split(r'[-_]', stem)[0] or stem


def is_val(key: str, ratio: float) -> bool:
    h = int(hashlib.md5(key.encode('utf-8')).hexdigest()[:8], 16)
    return (h % 1000) < ratio * 1000


def read_zip(z: Path):
    """读标注台导出 zip：rec/train.txt + rec/images/*"""
    out = []
    with zipfile.ZipFile(z) as zf:
        names = set(zf.namelist())
        if 'rec/train.txt' not in names:
            print(f'  [跳过] {z.name}: 没有 rec/train.txt')
            return out
        lines = zf.read('rec/train.txt').decode('utf-8').splitlines()
        for i, ln in enumerate(lines):
            if not ln.strip() or '\t' not in ln:
                continue
            rel, text = ln.split('\t', 1)
            arc = 'rec/' + rel.replace('\\', '/')
            if arc not in names:
                print(f'  [缺图] {z.name}: {arc}')
                continue
            out.append({
                'zip': zf.read(arc), 'suffix': Path(rel).suffix or '.jpg',
                'label_raw': text, 'src': z.name,
                'group': group_key(Path(rel).name), 'seq': f'{i:04d}',
            })
    return out


def read_auto(ds: Path):
    """读现有自动数据集：train.txt / val.txt + images/"""
    out = []
    img_dir = ds / 'images'
    for split in ('train.txt', 'val.txt'):
        p = ds / split
        if not p.exists():
            continue
        for i, ln in enumerate(p.read_text(encoding='utf-8').splitlines()):
            if not ln.strip() or '\t' not in ln:
                continue
            rel, text = ln.split('\t', 1)
            ip = img_dir / Path(rel).name
            if not ip.exists():
                continue
            out.append({
                'path': ip, 'suffix': ip.suffix,
                'label_raw': text, 'src': 'auto',
                'group': group_key(ip.name), 'seq': f'{split[:2]}{i:04d}',
            })
    return out


def ascii_form(label: str) -> str:
    """罗马字形 → ASCII 写法：ⅩⅦ813772 → XVII813772（只用于比对旧自动集的写法）"""
    out = ''
    for ch in label:
        out += ASCII_OF.get(ch, ch)
    return out


def load_roman_map(meta_path: Path):
    """meta 里所有罗马冠字票 → {ASCII 写法: 罗马字形写法}，用来清洗旧自动集里的 ASCII 标签"""
    m = {}
    ambiguous = set()
    if not meta_path.exists():
        return m
    try:
        meta = json.loads(meta_path.read_text(encoding='utf-8'))
    except Exception:
        return m
    for e in meta:
        v = (e.get('version') or '').strip()
        if not v or not any(c in ROMAN10 for c in v):
            continue
        a = STRIP.sub('', ascii_form(v)).upper()
        g = STRIP.sub('', v).upper()
        if a == g:
            continue
        # 「ⅠⅡⅢ」「ⅢⅡⅠ」都会写成 IIIIII，这种一律不映射，免得改错
        if a in m and m[a] != g:
            ambiguous.add(a)
        m[a] = g
    for a in ambiguous:
        m.pop(a, None)
    if ambiguous:
        print(f'   [跳过] {len(ambiguous)} 个 ASCII 写法有歧义：{" ".join(sorted(ambiguous)[:6])}')
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--zip', action='append', default=[], help='标注台导出的 zip，可多次')
    ap.add_argument('--auto', default=str(ROOT / 'data' / 'serial_dataset'),
                    help='现有自动数据集目录（含 train.txt/val.txt/images）')
    ap.add_argument('--no-auto', action='store_true', help='只用 zip，不读自动数据集')
    ap.add_argument('--out', default=str(ROOT / 'data' / 'rec_dataset_v2'))
    ap.add_argument('--val-ratio', type=float, default=0.15)
    ap.add_argument('--dup-roman', type=int, default=1,
                    help='含罗马数字的样本在 train.txt 里重复几行（过采样，抵消拉丁样本的优势）')
    ap.add_argument('--meta', default=str(ROOT / 'data' / 'processed' / 'meta.json'),
                    help='用 meta 里的罗马冠字真值，把旧自动集里的 ASCII 写法改回罗马字形')
    args = ap.parse_args()

    samples = []
    roman_map = load_roman_map(Path(args.meta))
    for zp in args.zip:
        p = Path(zp)
        if not p.exists():
            print(f'[警告] 找不到 {p}')
            continue
        print(f'读 zip: {p.name}')
        samples.extend(read_zip(p))
    if not args.no_auto:
        p = Path(args.auto)
        if p.exists():
            print(f'读自动数据集: {p}')
            samples.extend(read_auto(p))

    out = Path(args.out)
    img_dir = out / 'images'
    img_dir.mkdir(parents=True, exist_ok=True)

    stats = Counter()
    drops = Counter()
    train_lines, val_lines = [], []
    seen = set()

    for s in samples:
        label, why = clean_label(s['label_raw'])
        if label is None:
            drops[why] += 1
            continue
        if label in roman_map:                       # 旧自动集把 ⅩⅦ 写成 XVII，统一回字形
            label = roman_map[label]
            stats['ascii_to_roman'] += 1
        key = (s['src'], s['group'], label, s['seq'])
        if key in seen:
            stats['dup'] += 1
            continue
        seen.add(key)

        name = f"{Path(s['src']).stem}__{s['group']}__{s['seq']}{s['suffix']}"
        dst = img_dir / name
        if 'zip' in s:
            dst.write_bytes(s['zip'])
        else:
            shutil.copyfile(s['path'], dst)

        line = f'images/{name}\t{label}'
        if is_val(s['group'], args.val_ratio):
            val_lines.append(line)
        else:
            rep = args.dup_roman if any(c in ROMAN10 for c in label) else 1
            for _ in range(max(1, rep)):
                train_lines.append(line)
            stats['oversample_rows'] += max(0, rep - 1)
        stats['kept'] += 1
        stats['roman_' + str(sum(1 for c in label if c in ROMAN10))] += 1
        for c in label:
            if c in ROMAN10:
                stats['roman_char_' + c] += 1

    (out / 'train.txt').write_text('\n'.join(train_lines) + '\n', encoding='utf-8')
    (out / 'val.txt').write_text('\n'.join(val_lines) + '\n', encoding='utf-8')
    (out / 'dict.txt').write_text('\n'.join(DICT) + '\n', encoding='utf-8')

    info = {
        'dict_size': len(DICT),
        'input_samples': len(samples),
        'train': len(train_lines),
        'val': len(val_lines),
        'dropped': dict(drops),
        'stats': dict(stats),
    }
    (out / 'stats.json').write_text(
        json.dumps(info, ensure_ascii=False, indent=2), encoding='utf-8')

    print()
    print(f'输入样本 {len(samples)} → 保留 {stats["kept"]}'
          f'（train {len(train_lines)} / val {len(val_lines)}）')
    if drops:
        print('丢弃：')
        for k, v in drops.most_common():
            print(f'  {v:4d}  {k}')
    rc = {k[11:]: v for k, v in stats.items() if k.startswith('roman_char_')}
    if rc:
        print('罗马数字样本覆盖：' + '  '.join(f'{c}:{n}' for c, n in
                                        sorted(rc.items(), key=lambda kv: ROMAN10.index(kv[0]))))
    print(f'字典 {len(DICT)} 个字符 → {out / "dict.txt"}')
    print(f'输出目录: {out}')
    print('\n下一步：把 configs/rec_serial_finetune.yml 的 dataset_dir 指到上面这个目录再训练')


if __name__ == '__main__':
    main()
