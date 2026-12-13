# -*- coding: utf-8 -*-
"""
pick_label_samples.py —— 从 notecollection/image 里按分类挑一批图，拷到一个目录给标注台用

挑法：
  · 按「票」分组（xxx-1/-2/-3、xxx_OBV/_REV 视为同一张），优先取正面（-1 / _OBV），
    因为冠号基本都在正面；
  · 每个分类按文件数给配额（少的多给几种，多的少给几张），分类内均匀抽样；
  · 可用 --exclude-labels 传入标注台导出的 zip，跳过已经标过的票；
  · 拷贝名加上分类前缀（jp_burma__1944-100-1.jpg），不同分类重名也不会撞。

用法：
  python scripts/pick_label_samples.py                       # 默认 ~3 张/分类
  python scripts/pick_label_samples.py --per-folder 4 --out data/to_label2
  python scripts/pick_label_samples.py --exclude-labels C:\\Users\\me\\Downloads\\note-labels-xxx.zip
"""

import argparse
import csv
import json
import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMG_ROOT = ROOT.parent / 'notecollection' / 'image'
EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp'}
# 这些目录不是票面（装饰图 / 空目录 / 测试图 / 标签条），默认跳过
SKIP_DIRS = {'decoration', 'thumb', 'brick_label', 'test_note', 'box_label', 'to_label'}


def note_id(p: Path) -> str:
    s = p.stem
    s = re.sub(r'_?(OBV|REV)$', '', s, flags=re.I)
    s = re.sub(r'-\d+$', '', s)
    return s


def is_front(p: Path) -> bool:
    return bool(re.search(r'(-1|_OBV)$', p.stem, re.I))


def labeled_ids(zip_path) -> set:
    """标注台导出的 zip 里已出现过的图名 -> 票 id"""
    out = set()
    with zipfile.ZipFile(zip_path) as z:
        if 'labels.json' not in z.namelist():
            return out
        for it in json.loads(z.read('labels.json').decode('utf-8'))['items']:
            out.add(note_id(Path(it['name'])))
    return out


def quota(n_notes: int, per_folder: int) -> int:
    if n_notes <= 4:
        return min(n_notes, per_folder)
    if n_notes <= 12:
        return min(n_notes, max(2, per_folder - 1))
    return per_folder


def spread(items, k):
    """在有序列表里均匀取 k 个"""
    n = len(items)
    if k >= n:
        return list(items)
    idx = [round((i + 0.5) * n / k - 0.5) for i in range(k)]
    return [items[i] for i in idx]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=str(IMG_ROOT))
    ap.add_argument('--out', default=str(ROOT / 'data' / 'to_label'))
    ap.add_argument('--per-folder', type=int, default=4, help='大分类最多取几张（票）')
    ap.add_argument('--folders', default='', help='只看这些分类，逗号分隔')
    ap.add_argument('--exclude-labels', default='', help='标注台导出的 zip，跳过其中已标的票')
    args = ap.parse_args()

    src = Path(args.src)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    only = {s.strip() for s in args.folders.split(',') if s.strip()}
    done = labeled_ids(args.exclude_labels) if args.exclude_labels else set()

    rows, total = [], 0
    for d in sorted(p for p in src.iterdir() if p.is_dir()):
        if d.name in SKIP_DIRS or (only and d.name not in only):
            continue
        files = [f for f in d.iterdir() if f.suffix.lower() in EXTS]
        if not files:
            continue
        notes = {}
        for f in files:
            if note_id(f) in done:
                continue
            notes.setdefault(note_id(f), []).append(f)
        picks = []
        for nid in sorted(notes):
            fam = sorted(notes[nid], key=lambda p: p.name)
            fronts = [p for p in fam if is_front(p)]
            picks.append(fronts[0] if fronts else fam[0])
        k = quota(len(picks), args.per_folder)
        picks = spread(picks, k)
        for p in picks:
            dst = out / f'{d.name}__{p.name}'
            shutil.copy2(p, dst)
            rows.append([d.name, p.name, dst.name])
            total += 1
        print(f'{d.name:<24} 票 {len(notes):3d}  取 {len(picks)}  ' +
              ', '.join(p.name for p in picks))

    with (out / '_manifest.csv').open('w', newline='', encoding='utf-8-sig') as fh:
        w = csv.writer(fh)
        w.writerow(['folder', 'source', 'copied_as'])
        w.writerows(rows)
    print(f'\n共 {total} 张 -> {out}')


if __name__ == '__main__':
    main()
