# -*- coding: utf-8 -*-
"""
train_rec.py —— 用 PaddleX 3.x 的模块训练器微调冠号识别模型

PaddleOCR 3.x 没有 `--train` 参数，真正的入口是
  paddlex.modules.build_trainer(config).train()
config 是 PaddleX 的 yaml（Global / CheckDataset / Train / Evaluate / Export）。

数据要求（由 build_serial_dataset.py 生成）：
  data/serial_dataset/images/*.jpg
  data/serial_dataset/train.txt   →  images/xxx.jpg\t冠号
  data/serial_dataset/val.txt

用法：
  python scripts/train_rec.py                 # 按 configs/rec_serial_finetune.yml 训练
  python scripts/train_rec.py --config xxx.yml --batch 8
"""

import argparse
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_engine  # noqa: F401  先 import 它，触发 CUDA DLL 注册

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CFG = ROOT / 'configs' / 'rec_serial_finetune.yml'


def to_attr(obj):
    """普通 dict/list → PaddleX 的 AttrDict（trainer 用属性访问配置）。"""
    from paddlex.utils.config import AttrDict
    if isinstance(obj, dict):
        return AttrDict({k: to_attr(v) for k, v in obj.items()})
    if isinstance(obj, list):
        return [to_attr(v) for v in obj]
    return obj


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--config', default=str(DEFAULT_CFG))
    ap.add_argument('--batch', type=int, default=0, help='覆盖 batch_size')
    ap.add_argument('--epochs', type=int, default=0, help='覆盖 epochs_iters')
    ap.add_argument('--resume', default='', help='从某个 pdparams 继续训练')
    args = ap.parse_args()

    cfg_raw = yaml.safe_load(Path(args.config).read_text(encoding='utf-8'))

    # dataset_dir 转绝对路径，免得受 cwd 影响
    ds = Path(cfg_raw['Global']['dataset_dir'])
    if not ds.is_absolute():
        ds = (ROOT / ds).resolve()
    cfg_raw['Global']['dataset_dir'] = str(ds)
    if args.batch:
        cfg_raw['Train']['batch_size'] = args.batch
    if args.epochs:
        cfg_raw['Train']['epochs_iters'] = args.epochs
    if args.resume:
        cfg_raw['Train']['resume_path'] = args.resume

    for f in ('train.txt', 'val.txt'):
        if not (ds / f).exists():
            print(f'缺少数据文件: {ds / f}\n先跑：python scripts/build_serial_dataset.py')
            return
    n_train = len((ds / 'train.txt').read_text(encoding='utf-8').strip().splitlines())
    n_val = len((ds / 'val.txt').read_text(encoding='utf-8').strip().splitlines())
    if n_train == 0:
        print('train.txt 是空的，先跑 build_serial_dataset.py')
        return

    from paddlex import build_trainer
    # 必须显式导入注册模块，否则 build_trainer 会报 "not a registered model name"
    import paddlex.repo_apis.PaddleOCR_api.text_rec  # noqa: F401
    print(f'训练样本 {n_train} / 验证 {n_val}  → 输出 {ROOT / cfg_raw["Global"]["output"]}')
    trainer = build_trainer(to_attr(cfg_raw))
    trainer.train()


if __name__ == '__main__':
    main()
