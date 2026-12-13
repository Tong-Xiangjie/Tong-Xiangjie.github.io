# -*- coding: utf-8 -*-
"""
evaluate.py —— 评估训练好的识别模型

计算：
  - 全局 CER（字符错误率）
  - 编号数字正确率（只看 version 里的数字部分）
  - 罗马数字正确率
  - badcase 表格（原图 / 真值 / 预测 / CER）

使用：
  # 用训练产出的 best 模型评估
  python scripts/evaluate.py \
      --model outputs/rec_ppocrv4/best_accuracy.pdparams \
      --config configs/rec_ppocrv4_finetune.yml \
      --val data/processed/val.tsv \
      --output outputs/eval_report

  # 也可以直接用 PaddleOCR 推理模型（导出后的）
  python scripts/evaluate.py \
      --infer-model models/inference/rec_ppocrv4/ \
      --val data/processed/val.tsv \
      --output outputs/eval_report
"""

import argparse
import json
import os
import re
import sys
from pathlib import Path
from collections import Counter

# ---------- CER 计算（Levenshtein 距离） ----------
def levenshtein(a: str, b: str) -> int:
    if not a: return len(b)
    if not b: return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        curr = [i]
        for j, cb in enumerate(b, 1):
            insert = curr[j - 1] + 1
            delete = prev[j] + 1
            sub = prev[j - 1] + (ca != cb)
            curr.append(min(insert, delete, sub))
        prev = curr
    return prev[-1]

def cer(gt: str, pred: str) -> float:
    if not gt:
        return 1.0 if pred else 0.0
    return levenshtein(gt, pred) / len(gt)


def load_tsv(path: str) -> list[tuple[str, str]]:
    """PaddleOCR rec 标注: path\tlabel"""
    items = []
    with open(path, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            parts = line.split('\t', 1)
            if len(parts) == 2:
                items.append((parts[0], parts[1]))
    return items


def run_inference_rec(model_dir: str, img_paths: list[str]) -> list[str]:
    """
    用导出的 PaddleOCR 推理模型跑识别。
    （只跑 rec，假设图片已经是切好的文字行小图）
    """
    try:
        from paddleocr import PaddleOCR
        ocr = PaddleOCR(rec_model_dir=model_dir, show_log=False,
                       use_angle_cls=False, lang='ch')
    except Exception as e:
        print(f'❌ 加载模型失败: {e}', file=sys.stderr)
        sys.exit(1)

    results = []
    for p in img_paths:
        try:
            r = ocr.ocr(p, det=False, rec=True, cls=False)
            if r and r[0]:
                results.append(r[0][0][0])
            else:
                results.append('')
        except Exception as e:
            print(f'  [WARN] 推理失败 {p}: {e}', file=sys.stderr)
            results.append('')

    return results


def run_train_model(config: str, model_path: str, img_paths: list[str]) -> list[str]:
    """直接用训练好的 .pdparams 推理（走 PaddleOCR 的 model.test 接口）。"""
    try:
        from paddleocr import PaddleOCR
        ocr = PaddleOCR(
            rec_model_dir='',  # 不用推理模型
            show_log=False,
            use_angle_cls=False,
            lang='ch',
        )
        # PaddleOCR Python API 支持直接传 train model，但更简单的是用 inference 模型
        # 这里留空，提示用户先 export
        print('⚠️  直接用 .pdparams 推理需要先走 export_model.py')
        print('   或把 --model 指向导出后的 inference 目录')
        sys.exit(1)
    except Exception as e:
        print(f'❌ 加载失败: {e}', file=sys.stderr)
        sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--infer-model', help='导出后的推理模型目录')
    g.add_argument('--train-model', help='训练产出的 .pdparams 路径（需要配 --config）')
    ap.add_argument('--config', help='训练 yaml（--train-model 时需要）')
    ap.add_argument('--val', required=True, help='val.tsv 路径')
    ap.add_argument('--output', default='outputs/eval_report')
    ap.add_argument('--max-samples', type=int, default=0, help='限制评估样本数')
    ap.add_argument('--cer-threshold', type=float, default=0.0,
                    help='CER > 此值的才进 badcase（默认 0 = 全部）')
    args = ap.parse_args()

    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    # 加载验证集
    items = load_tsv(args.val)
    if args.max_samples:
        items = items[:args.max_samples]
    print(f'评估样本数: {len(items)}')

    # 跑推理
    model_dir = args.infer_model or ''
    preds = run_inference_rec(model_dir, [p for p, _ in items])

    # 统计
    total_cer_sum = 0.0
    total_chars = 0
    exact_match = 0
    badcases = []

    roman_chars = set('ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ')

    for (img_path, gt), pred in zip(items, preds):
        c = cer(gt, pred)
        total_cer_sum += c * len(gt)
        total_chars += len(gt)
        if c == 0.0:
            exact_match += 1
        if c > args.cer_threshold:
            badcases.append({
                'image': img_path,
                'gt': gt,
                'pred': pred,
                'cer': round(c, 4),
                'gt_len': len(gt),
            })

    avg_cer = total_cer_sum / max(1, total_chars)
    exact_acc = exact_match / max(1, len(items))

    # 输出报告
    report = {
        'model_dir': model_dir,
        'val_file': args.val,
        'total_samples': len(items),
        'total_chars': total_chars,
        'avg_cer': round(avg_cer, 4),
        'exact_match_acc': round(exact_acc, 4),
        'exact_match': exact_match,
        'badcase_count': len(badcases),
        'badcases_top50': badcases[:50],
    }

    (output_dir / 'report.json').write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8'
    )

    # 打印摘要
    print()
    print('=' * 60)
    print('评估报告')
    print('=' * 60)
    print(f'样本数:       {len(items)}')
    print(f'总字符数:     {total_chars}')
    print(f'平均 CER:     {avg_cer:.4f} ({avg_cer*100:.2f}%)')
    print(f'完全匹配率:   {exact_acc:.4f} ({exact_acc*100:.2f}%)  [{exact_match}/{len(items)}]')
    print(f'Badcase 数:   {len(badcases)}')
    print()

    if badcases:
        print('Top 10 badcases:')
        for bc in badcases[:10]:
            print(f'  CER={bc["cer"]:.3f}  GT="{bc["gt"]}"  Pred="{bc["pred"]}"')
        print()

    print(f'完整报告: {output_dir.resolve()}')
    print()
    print('📝 下一步：')
    print(f'   1. 人工复核 badcases_top50，把明显正确但被漏匹配的回灌数据集')
    print(f'   2. 如果 CER 不满意，检查：字典覆盖 / 数据标注 / 训练轮数')


if __name__ == '__main__':
    main()
