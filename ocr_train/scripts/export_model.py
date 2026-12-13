# -*- coding: utf-8 -*-
"""
export_model.py —— 训练 ckpt → Paddle 推理模型 → ONNX

两步导出：
  1. 用 PaddleOCR 的 export_model 脚本把 .pdparams 转成 inference model
  2. 用 paddle2onnx 把 inference model 转成 ONNX

使用：
  # 先导出 Paddle 推理模型
  python scripts/export_model.py \
      --ckpt outputs/rec_ppocrv4/best_accuracy.pdparams \
      --config configs/rec_ppocrv4_finetune.yml \
      --out-dir models/inference/rec_ppocrv4

  # 再转 ONNX
  python scripts/export_model.py \
      --ckpt outputs/rec_ppocrv4/best_accuracy.pdparams \
      --config configs/rec_ppocrv4_finetune.yml \
      --out-dir models/inference/rec_ppocrv4 \
      --to-onnx
"""

import argparse
import os
import subprocess
import sys
from pathlib import Path


def export_paddle_inference(ckpt: str, config: str, out_dir: str):
    """调用 PaddleOCR 的 export_model 转推理模型。"""
    # PaddleOCR 2.x 内置脚本位置
    import paddleocr
    pkg_dir = Path(paddleocr.__file__).parent
    export_script = pkg_dir / 'tools' / 'export_model.py'

    if not export_script.exists():
        # 新版本路径可能变了，尝试找一下
        candidates = list(pkg_dir.rglob('export_model.py'))
        if candidates:
            export_script = candidates[0]
        else:
            print('❌ 找不到 PaddleOCR 的 export_model.py', file=sys.stderr)
            print(f'   PaddleOCR 安装在: {pkg_dir}', file=sys.stderr)
            sys.exit(1)

    cmd = [
        sys.executable, str(export_script),
        '-c', config,
        '-o', f'Global.pretrained_model={ckpt}',
        '-o', f'Global.save_inference_dir={out_dir}',
    ]

    print(f'执行: {" ".join(cmd)}')
    result = subprocess.run(cmd, check=False)
    if result.returncode != 0:
        print(f'❌ 导出推理模型失败 (exit {result.returncode})')
        sys.exit(1)

    print(f'✅ Paddle 推理模型: {out_dir}')


def export_onnx(infer_dir: str, onnx_out: str):
    """用 paddle2onnx 转 ONNX。"""
    try:
        import paddle2onnx
    except ImportError:
        print('❌ paddle2onnx 未安装: pip install paddle2onnx')
        sys.exit(1)

    model_file = Path(infer_dir) / 'inference.pdmodel'
    params_file = Path(infer_dir) / 'inference.pdiparams'

    if not model_file.exists():
        print(f'❌ 找不到推理模型文件: {model_file}')
        sys.exit(1)

    cmd = [
        sys.executable, '-m', 'paddle2onnx',
        '--model_file', str(model_file),
        '--params_file', str(params_file),
        '--opset_version', '12',
        '--save_file', onnx_out,
    ]

    print(f'执行: {" ".join(cmd)}')
    result = subprocess.run(cmd, check=False)
    if result.returncode != 0:
        print(f'❌ ONNX 导出失败 (exit {result.returncode})')
        sys.exit(1)

    # 验证 ONNX
    try:
        import onnx
        m = onnx.load(onnx_out)
        onnx.checker.check_model(m)
        size_mb = Path(onnx_out).stat().st_size / 1024 / 1024
        print(f'✅ ONNX 模型有效: {onnx_out} ({size_mb:.1f} MB)')
    except Exception as e:
        print(f'⚠️  ONNX 验证失败: {e}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ckpt', required=True, help='训练产出的 .pdparams')
    ap.add_argument('--config', required=True, help='训练 yaml')
    ap.add_argument('--out-dir', required=True, help='推理模型输出目录')
    ap.add_argument('--to-onnx', action='store_true',
                    help='同时导出 ONNX（适合前端 onnxruntime-web）')
    ap.add_argument('--onnx-name', default='rec_ppocrv4_finetune.onnx')
    args = ap.parse_args()

    os.chdir(Path(__file__).resolve().parent.parent)

    Path(args.out_dir).mkdir(parents=True, exist_ok=True)

    # Step 1: Paddle inference model
    export_paddle_inference(args.ckpt, args.config, args.out_dir)

    # Step 2: ONNX（可选）
    if args.to_onnx:
        onnx_path = str(Path(args.out_dir) / args.onnx_name)
        export_onnx(args.out_dir, onnx_path)

    print()
    print('📝 交付物清单：')
    print(f'   推理模型目录: {args.out_dir}')
    print(f'   里面有 inference.pdmodel + inference.pdiparams')
    if args.to_onnx:
        print(f'   ONNX: {Path(args.out_dir) / args.onnx_name}')
        print()
        print('💡 onnxruntime-web 前端使用：')
        print('   import { InferenceSession } from "onnxruntime-web";')
        print('   const session = await InferenceSession.create("rec_ppocrv4_finetune.onnx");')


if __name__ == '__main__':
    main()
