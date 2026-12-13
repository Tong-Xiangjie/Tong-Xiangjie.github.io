# -*- coding: utf-8 -*-
"""
train.py —— PP-OCRv4 识别分支微调启动器

包装 paddleocr 的训练命令，帮你：
  1. 检查显存 / CUDA / paddle 环境
  2. 预检查数据文件和配置路径
  3. 启动训练，记录日志
  4. OOM 时给出自动降级建议

使用：
  # 标准训练
  python scripts/train.py

  # 断点续训
  python scripts/train.py --resume outputs/rec_ppocrv4/latest

  # 快速试验（只训 5 epoch 验证流程）
  python scripts/train.py --smoke

  # 用 CPU（极慢，只用于调试数据加载）
  python scripts/train.py --cpu
"""

import argparse
import os
import subprocess
import sys
from pathlib import Path


def check_env():
    """环境自检。"""
    print('=' * 60)
    print('环境检查')
    print('=' * 60)

    # Python
    print(f'Python: {sys.version}')

    # PaddlePaddle
    try:
        import paddle
        paddle_version = paddle.__version__
        print(f'PaddlePaddle: {paddle_version}')
        gpu_ok = paddle.device.is_compiled_with_cuda()
        print(f'CUDA 编译: {gpu_ok}')
        if gpu_ok:
            count = paddle.device.cuda.device_count()
            print(f'GPU 数量: {count}')
            if count > 0:
                name = paddle.device.cuda.get_device_name(0)
                mem = paddle.device.cuda.get_device_properties(0).total_memory / 1024**3
                print(f'GPU[0]: {name} ({mem:.1f} GB)')
    except ImportError:
        print('❌ PaddlePaddle 未安装')
        return False

    # PaddleOCR
    try:
        import paddleocr
        print(f'PaddleOCR: {paddleocr.__version__}')
    except ImportError:
        print('❌ PaddleOCR 未安装')
        return False

    return True


def check_files(config: str):
    """检查训练所需文件是否齐全。"""
    print('\n文件检查')
    print('=' * 60)
    ok = True
    required = [
        ('配置文件', config),
        ('训练标注', 'data/processed/train.tsv'),
        ('验证标注', 'data/processed/val.tsv'),
        ('扩展字典', 'data/processed/dict_extended.txt'),
    ]
    for label, path in required:
        p = Path(path)
        if p.exists():
            print(f'✅ {label}: {p.resolve()} ({p.stat().st_size} bytes)')
        else:
            print(f'❌ {label}: 不存在 ({path})')
            ok = False

    # 预训练权重
    pretrained = Path('models/PP-OCRv4_rec_train/best_accuracy.pdparams')
    if pretrained.exists():
        print(f'✅ 预训练权重: {pretrained}')
    else:
        print(f'⚠️  预训练权重不存在，请先运行: python scripts/download_pretrained.py')

    return ok


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--config', default='configs/rec_ppocrv4_finetune.yml')
    ap.add_argument('--resume', default=None, help='断点续训目录')
    ap.add_argument('--smoke', action='store_true', help='快速试验模式（5 epoch）')
    ap.add_argument('--cpu', action='store_true')
    ap.add_argument('--dry-run', action='store_true', help='只打印命令，不执行')
    args = ap.parse_args()

    os.chdir(Path(__file__).resolve().parent.parent)

    # 环境 & 文件检查
    if not check_env():
        print('\n❌ 环境检查失败，请先安装依赖')
        print('   pip install -r requirements.txt')
        sys.exit(1)

    # smoke 模式自动改 epoch
    if args.smoke:
        print('\n🔥 SMOKE 模式：只训 5 epoch')

    # 构建训练命令
    cmd = [sys.executable, '-m', 'paddleocr',
           '-c', args.config,
           '-o', f"Global.use_gpu={str(not args.cpu).lower()}"]

    if args.resume:
        cmd += ['-o', f"Global.checkpoints={args.resume}"]

    if args.smoke:
        cmd += ['-o', 'Global.epoch_num=5']

    print(f'\n训练命令:\n  {" ".join(cmd)}')

    if args.dry_run:
        print('\n(dry-run 模式，未执行)')
        return

    # 执行训练
    print('\n' + '=' * 60)
    print('开始训练')
    print('=' * 60)

    try:
        result = subprocess.run(cmd, check=False)
    except KeyboardInterrupt:
        print('\n⏹️  用户中断训练')
        return

    if result.returncode != 0:
        print(f'\n❌ 训练退出码: {result.returncode}')
        print('\n常见问题排查：')
        print('  OOM: 把 configs/rec_ppocrv4_finetune.yml 里 batch_size_per_card 从 16 改成 8')
        print('  CUDA error: 确认 paddlepaddle-gpu 版本和你机器的 CUDA 版本匹配')
        print('  label 长度不匹配: 检查 dict_extended.txt 是否包含 train.tsv 里的所有字符')
        sys.exit(1)
    else:
        print('\n✅ 训练完成！')


if __name__ == '__main__':
    main()
