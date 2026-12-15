# -*- coding: utf-8 -*-
"""boost_digits.py —— 把「纯数字冠号」在 train.txt 里过采样

动机：去重后 320 个标签里纯数字只有 47 个，首位 0/1 占了一半，
      5 开头全库只有 2 张。k09 的 7 位纯数字 5772552 被读成 F772552，
      就是「数字串首位=5」这个先验太弱。
做法：在当前 train.txt（已按稀有字平衡过）之上，对纯数字标签追加重复行：
      首位 2-9 → 补到 6 行；首位 0/1 → 补到 3 行。
      val.txt 不动，避免验证集被污染。
用法：python scripts/boost_digits.py [--write]

实测结论（2026-12-14）：这套过采样不值得用。train 1187→1316 行重训后
val acc 0.8542→0.8542、norm_edit_dis 0.9436→0.9345，回归从 21/22 掉到
18/22（r2、r5、f1 都坏，k09 只从第 3 升到第 2）。脚本留作记录，别再跑。
"""
import argparse
import shutil
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRAIN = ROOT / 'data' / 'rec_dataset_v2' / 'train.txt'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--target-rare', type=int, default=6, help='首位 2-9 的目标行数')
    ap.add_argument('--target-common', type=int, default=3, help='首位 0/1 的目标行数')
    ap.add_argument('--write', action='store_true')
    args = ap.parse_args()

    lines = [l for l in TRAIN.read_text(encoding='utf-8').splitlines() if '\t' in l]
    per = Counter()
    for l in lines:
        per[l.split('\t')[1]] += 1

    extra = []
    for lab, n in per.items():
        if not lab.isdigit():
            continue
        target = args.target_rare if lab[0] in '23456789' else args.target_common
        if n >= target:
            continue
        ln = next(l for l in lines if l.split('\t')[1] == lab)
        extra.extend([ln] * (target - n))

    print(f'现有 {len(lines)} 行，去重标签 {len(per)}，纯数字标签 '
          f'{sum(1 for k in per if k.isdigit())}')
    print(f'追加 {len(extra)} 行 → 共 {len(lines) + len(extra)}')
    by = Counter(l.split('\t')[1] for l in extra)
    for lab, n in sorted(by.items(), key=lambda kv: kv[0])[:12]:
        print(f'  {lab:12s} +{n}')

    if args.write:
        bak = TRAIN.with_name('train.preboost.txt')
        if not bak.exists():
            shutil.copyfile(TRAIN, bak)
            print(f'备份 → {bak.name}')
        TRAIN.write_text('\n'.join(lines + extra) + '\n', encoding='utf-8')
        print(f'已写入 {TRAIN}')
    else:
        print('（未写入，加 --write 生效）')


if __name__ == '__main__':
    main()
