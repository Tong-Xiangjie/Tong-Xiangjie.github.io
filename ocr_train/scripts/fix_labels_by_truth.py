# -*- coding: utf-8 -*-
"""
fix_labels_by_truth.py —— 用 meta 真值修正识别文本，产出 manual_labels.json

只处理"安全可修"的情况：识别串与真值某一段**长度相同**，且差异字符全是
印刷/OCR 常见易混对（O/0、I/1、S/5、B/8…）。这时方框里印的必然是真值，
换成真值不会与画面冲突。

长度不同（漏掉前缀字母、真值是连体钞区间/带斜杠）一律不动，留在复核队列，
避免把"只截到数字"的裁图配上一个带字母的标签。

用法：
  python scripts/fix_labels_by_truth.py            # 只报告
  python scripts/fix_labels_by_truth.py --apply    # 写 manual_labels.json
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import serial_detect as SD

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / 'data' / 'serial_dataset'

# 真值里有时是西里尔字母（外高加索/德左等），印面上形同拉丁字母
_CYR = {'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O',
        'Р': 'P', 'С': 'C', 'Т': 'T', 'У': 'Y', 'Х': 'X', 'І': 'I', 'Ј': 'J',
        'Ѕ': 'S', 'З': '3', 'Ч': '4', 'Є': 'E', 'Г': 'R', 'Д': 'D', 'П': 'N',
        'а': 'a', 'в': 'b', 'е': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o',
        'р': 'p', 'с': 'c', 'т': 't', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j',
        'ѕ': 's', 'з': '3', 'ч': '4', 'є': 'e', 'г': 'r', 'д': 'd', 'п': 'n'}
_SEP = re.compile(r'[\s()\[\]{}<>/\\.,·•\-–—_]')


def printed(truth):
    """真值里实际印在纸上的字符（去掉括号、斜杠等分隔符）"""
    return _SEP.sub('', str(truth))


def translit(s):
    return ''.join(_CYR.get(c, c) for c in s)


CONFUSABLE = {
    frozenset(p) for p in [
        ('O', '0'), ('Q', '0'), ('D', '0'), ('U', '0'),
        ('I', '1'), ('L', '1'), ('J', '1'), ('T', '1'),
        ('S', '5'), ('B', '8'), ('Z', '2'), ('G', '6'),
        ('T', '7'), ('A', '4'), ('E', '3'), ('C', '6'),
        ('N', 'V'), ('M', 'N'), ('V', 'Y'), ('K', 'X'),
        ('W', 'V'), ('P', 'R'), ('F', 'E'), ('H', 'M'),
    ]
}


def confusable(c, t):
    if c == t:
        return True
    return frozenset((c, t)) in CONFUSABLE


def fix_one(cand_norm, truth_norms, truth_raw=''):
    """返回 (修正后的标签 or None, 说明)"""
    best = None
    for t in truth_norms:
        if len(t) != len(cand_norm):
            continue
        diff = [(a, b) for a, b in zip(cand_norm, t) if a != b]
        if not diff:
            return t, '完全一致'
        if all(confusable(a, b) for a, b in diff):
            score = 1.0 - len(diff) / float(len(t))
            if best is None or score > best[1]:
                best = (t, score)
    if best and best[1] >= 0.7:
        return best[0], f'易混字符 {best[1]:.0%} 吻合'

    # 罗马数字/西里尔真值：按"印面字符数"对齐——个数一致说明方框圈住了整串
    pr = printed(truth_raw)
    if pr and len(pr) == len(cand_norm):
        label = SD.norm_serial(translit(pr))
        if label:
            return label, f'印面字符数一致（{len(pr)}），真值转写'
    return None, ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    args = ap.parse_args()

    recs = [json.loads(l) for l in (DS / 'records.jsonl').read_text(encoding='utf-8').splitlines()
            if l.strip()]
    qp = DS / 'review_queue.json'
    queue = json.loads(qp.read_text(encoding='utf-8')) if qp.exists() else []
    by_cid = {}
    for r in recs:
        by_cid.setdefault(str(r.get('copyId')), []).append(r)

    labels, report = {}, []
    for q in queue:
        cid = str(q.get('copyId'))
        gt = q.get('version') or ''
        truth_norms = SD.split_expected(gt)
        if not truth_norms:
            report.append((cid, q.get('img') or '', gt, '', '真值为空，跳过'))
            continue
        mine = by_cid.get(cid) or []
        done = False
        for r in mine:
            for s in (r.get('serials') or []):
                new, why = fix_one(s['norm'], truth_norms, gt)
                if not new:
                    continue
                labels[f"{cid}|{r['img']}"] = {'text': new, 'version': gt,
                                               'from': s['text'], 'why': why}
                report.append((cid, r['img'], gt, f"{s['text']} → {new}", why))
                done = True
        if not done:
            img = mine[0]['img'] if mine else ''
            ocr = ','.join(str(s.get('text')) for r in mine for s in (r.get('serials') or []))
            report.append((cid, img, gt, ocr, '长度不一致/未识别，留待人工'))

    fixed = [r for r in report if r[3] and '→' in r[3]]
    print(f'待复核 {len(queue)} 条：可安全修正 {len(fixed)} 条，其余 {len(queue) - len(fixed)} 条')
    for cid, img, gt, ocr, why in report:
        if '→' in ocr:
            print(f'  ✓ {cid:10s} {img:22s} 真值={gt:16s} {ocr}  ({why})')
    print('\n--- 未修（留复核） ---')
    for cid, img, gt, ocr, why in report:
        if '→' not in ocr:
            print(f'  · {cid:10s} 真值={gt:22s} 识别={ocr or "无"}  {why}')

    if args.apply:
        p = DS / 'manual_labels.json'
        old = {}
        if p.exists():
            old = json.loads(p.read_text(encoding='utf-8'))
        old.update(labels)
        p.write_text(json.dumps(old, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'\n已写入 {p}（{len(old)} 条）')


if __name__ == '__main__':
    main()
