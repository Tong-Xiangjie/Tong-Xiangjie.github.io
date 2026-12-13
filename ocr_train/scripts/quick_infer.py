# -*- coding: utf-8 -*-
"""
quick_infer.py —— 快速推理脚本（本地验证用）

给定一张或多张票证图，跑完整 OCR 流程（det + rec），
用训练好的 fine-tune rec 模型替换基线识别。

使用：
  python scripts/quick_infer.py \
      --image ../notecollection/image/gkq/01-38182121-1.jpg \
      --rec-model models/inference/rec_ppocrv4/ \
      --det-model default \
      --dict data/processed/dict_extended.txt
"""

import argparse
import json
import sys
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--image', required=True, help='图片路径（支持多个）')
    ap.add_argument('--rec-model', required=True, help='训练好的 rec 推理模型目录')
    ap.add_argument('--det-model', default='default',
                    help='检测模型：default=PP-OCRv4_det_mobile, 或自己指定目录')
    ap.add_argument('--dict', default=None, help='扩展字典（可选，影响后处理）')
    ap.add_argument('--structured', action='store_true',
                    help='启用结构化解析（提取面额/年份/编号）')
    args = ap.parse_args()

    try:
        from paddleocr import PaddleOCR
    except ImportError:
        print('❌ PaddleOCR 未安装', file=sys.stderr)
        sys.exit(1)

    print('加载模型...')
    ocr_kwargs = dict(
        use_angle_cls=False,
        lang='ch',
        show_log=False,
        rec_model_dir=args.rec_model,
    )
    if args.det_model != 'default':
        ocr_kwargs['det_model_dir'] = args.det_model

    ocr = PaddleOCR(**ocr_kwargs)

    # 跑 OCR
    print(f'推理: {args.image}')
    result = ocr.ocr(args.image, det=True, rec=True, cls=False)

    # 打印原始结果
    print('\n📄 原始识别结果:')
    print('-' * 40)
    lines_text = []
    if result and result[0]:
        for i, item in enumerate(result[0]):
            box = item[0]
            text = item[1][0]
            conf = item[1][1]
            lines_text.append(text)
            print(f'  [{i:02d}] ({conf:.2f}) {text}')
    else:
        print('  (未检测到文字)')

    # 结构化解析
    if args.structured and lines_text:
        print('\n🔍 结构化解析:')
        print('-' * 40)
        parsed = parse_ticket_fields(lines_text)
        for k, v in parsed.items():
            if v:
                print(f'  {k}: {v}')

    print()


def parse_ticket_fields(lines: list[str]) -> dict:
    """
    从 OCR 识别行中提取票证关键字段。
    这是规则辅助——不是万能的，解析不出来的交给人。
    """
    import re

    all_text = ' '.join(lines)

    # 年份：19xx 或 20xx（票证发行年份一般在 1949-2005 之间）
    year_match = re.search(r'(19[5-9]\d|200[0-5])', all_text)

    # 面额：数字 + 元/角/分 / 圆
    face_match = re.search(r'(\d+)\s*[元角分圆]', all_text)

    # 编号：罗马数字段或纯数字段（6-10 位）
    # 先找罗马数字
    roman = re.findall(r'[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]{1,4}', all_text)
    # 再找长数字串
    number_seqs = re.findall(r'\d{6,12}', all_text)

    # 印刷厂（出现频率低，常见如 "北京印钞厂" / "上海印钞厂"）
    factory_match = re.search(r'([\u4e00-\u9fa5]{2,4}印钞厂)', all_text)

    return {
        '发行年份': year_match.group(1) if year_match else None,
        '面额': face_match.group(0) if face_match else None,
        '冠字罗马': ''.join(roman) if roman else None,
        '编号数字': number_seqs[-1] if number_seqs else None,  # 最长/最后那段
        '印刷厂': factory_match.group(1) if factory_match else None,
        '原始行数': len(lines),
    }


if __name__ == '__main__':
    main()
