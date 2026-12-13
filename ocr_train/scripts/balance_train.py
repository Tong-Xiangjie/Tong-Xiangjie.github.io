# -*- coding: utf-8 -*-
"""balance_train.py —— 按「每行里最稀有的那个字」做稀有度加权过采样。

为什么不在 prepare_rec_dataset.py 里改：
  那个生成器依赖标注台导出的 zip，仓库里已经没有了，重跑会把手工标的那批丢掉。
  所以这里只对已经生成好的 train.txt 做重整：标签一个字不改，只改每行重复几次。

做法：
  1. 先去重（旧逻辑按「含罗马字形」复制过一遍，Ⅹ 和 Ⅷ 拿到的倍数一样，等于没解决长尾）
  2. 以「去重后」的字频为准，每行取 rep = clamp(round(TARGET / 该行最稀有字频), 1, CAP)
  3. val.txt 原样不动（不能碰验证集，否则测出来的分数是假的）

用法：
  python scripts/balance_train.py            # 预演，只打印
  python scripts/balance_train.py --write    # 落盘（train.txt 备份为 train.prebalance.txt）
"""
import argparse
import collections
import io
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEF_DIR = ROOT / 'data' / 'rec_dataset_v2'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default=str(DEF_DIR))
    ap.add_argument('--target', type=int, default=50, help='每个字希望出现的行数')
    ap.add_argument('--cap', type=int, default=6, help='单行最多重复几次')
    ap.add_argument('--write', action='store_true')
    args = ap.parse_args()

    d = Path(args.dir)
    train_p = d / 'train.txt'
    lines = [l.rstrip('\n') for l in io.open(train_p, encoding='utf-8') if l.strip()]

    uniq, seen = [], set()
    for ln in lines:
        if ln in seen:
            continue
        seen.add(ln)
        uniq.append(ln)

    cnt = collections.Counter()
    for ln in uniq:
        cnt.update(ln.split('\t', 1)[1])

    plan = []
    for ln in uniq:
        label = ln.split('\t', 1)[1]
        rarest = min(cnt[c] for c in set(label))
        rep = int(round(args.target / max(1, rarest)))
        rep = max(1, min(args.cap, rep))
        plan.append((ln, rep, rarest))

    out = []
    for ln, rep, _ in plan:
        out.extend([ln] * rep)

    new_cnt = collections.Counter()
    for ln in out:
        new_cnt.update(ln.split('\t', 1)[1])

    print('去重前 %d 行 → 去重后 %d 行 → 加权后 %d 行' % (len(lines), len(uniq), len(out)))
    print('悬垂字数（只列 <60 的）：')
    rows = [(c, cnt[c], new_cnt[c]) for c in cnt if cnt[c] < 60]
    for c, a, b in sorted(rows, key=lambda x: x[1]):
        print('    %s  去重后 %3d  →  %3d' % (c, a, b))

    if not args.write:
        print('\n（预演，加 --write 才落盘）')
        return

    bak = d / 'train.prebalance.txt'
    if not bak.exists():
        shutil.copyfile(train_p, bak)
        print('已备份 → %s' % bak.name)
    train_p.write_text('\n'.join(out) + '\n', encoding='utf-8')
    print('已写入 %s（%d 行）' % (train_p, len(out)))


if __name__ == '__main__':
    main()
