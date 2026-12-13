# -*- coding: utf-8 -*-
"""
download_pretrained.py —— 下载 PP-OCRv4 预训练权重

PaddleOCRv4 识别模型权重（mobile，适合 8GB 显存）：
  https://paddleocr.bj.bcebos.com/PP-OCRv4/chinese/ch_PP-OCRv4_rec_train.tar

也同时下载推理模型和字典：
  https://paddleocr.bj.bcebos.com/PP-OCRv4/chinese/ch_PP-OCRv4_rec_infer.tar
  https://paddleocr.bj.bcebos.com/dygraph_v2.0/en/ppocr_keys_v1.txt

使用：
  python scripts/download_pretrained.py
"""

import os
import tarfile
import urllib.request
from pathlib import Path


BASE = 'https://paddleocr.bj.bcebos.com'
OUT = Path(__file__).resolve().parent.parent / 'models'

FILES = [
    # (url, save_name, extract_tar)
    (f'{BASE}/PP-OCRv4/chinese/ch_PP-OCRv4_rec_train.tar',
     'ch_PP-OCRv4_rec_train.tar', True),
    (f'{BASE}/PP-OCRv4/chinese/ch_PP-OCRv4_rec_infer.tar',
     'ch_PP-OCRv4_rec_infer.tar', True),
    (f'{BASE}/dygraph_v2.0/en/ppocr_keys_v1.txt',
     'ppocr_keys_v1.txt', False),
]


def download(url: str, dest: Path):
    print(f'  下载: {url}')
    def progress(block_num, block_size, total_size):
        if total_size:
            pct = min(100, block_num * block_size * 100 // total_size)
            mb_done = block_num * block_size / 1024 / 1024
            mb_total = total_size / 1024 / 1024
            print(f'\r    {pct:3d}% ({mb_done:.1f}/{mb_total:.1f} MB)', end='', flush=True)
    urllib.request.urlretrieve(url, dest, reporthook=progress)
    print()


def extract_tar(src: Path, out_dir: Path):
    print(f'  解压: {src.name}')
    with tarfile.open(src, 'r') as tf:
        tf.extractall(out_dir)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    print(f'预训练权重输出目录: {OUT}')

    for url, name, is_tar in FILES:
        dest = OUT / name
        if dest.exists() and dest.stat().st_size > 0:
            print(f'⏭️  已存在，跳过: {name}')
            if is_tar:
                # 假设已经解压过了
                continue
        else:
            download(url, dest)
            if is_tar:
                extract_tar(dest, OUT)

    # 重命名训练权重目录为配置文件预期的名字
    train_dir = OUT / 'ch_PP-OCRv4_rec_train'
    expected_dir = OUT / 'PP-OCRv4_rec_train'
    if train_dir.exists() and not expected_dir.exists():
        train_dir.rename(expected_dir)
        print(f'  重命名: {train_dir.name} → {expected_dir.name}')

    print(f'\n✅ 下载完成！')
    print(f'   训练权重: {expected_dir}')
    print(f'   字典文件: {OUT / "ppocr_keys_v1.txt"}')
    print()
    print('📝 训练配置中需要确认的路径：')
    print(f'   pretrained_model: {expected_dir / "best_accuracy.pdparams"}')
    print(f'   character_dict_path: data/processed/dict_extended.txt')


if __name__ == '__main__':
    main()
