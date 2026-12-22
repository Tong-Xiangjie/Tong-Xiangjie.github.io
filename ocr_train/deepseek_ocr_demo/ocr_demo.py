# -*- coding: utf-8 -*-
"""DeepSeek-OCR 本地独立测试脚本（不接入网站）。

用法：
    python ocr_demo.py samples/01_box_label.jpg
    python ocr_demo.py samples/*.jpg --mode base --prompt free --out results/base.json
    python ocr_demo.py samples/01_box_label.jpg --prompt md --mode gundam

环境：C:\\Users\\57891\\.cache\\dsocr （Python 3.13 + torch cu128 + transformers 4.46.3）
模型：C:\\Users\\57891\\.cache\\dsocr-model\\DeepSeek-OCR （bfloat16，约 6.7 GB）
"""
import os
import sys
import json
import time
import argparse
import re
from pathlib import Path

os.environ.setdefault("CUDA_VISIBLE_DEVICES", "0")
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import torch
from transformers import AutoModel, AutoTokenizer

MODEL_DIR = Path(os.environ.get("DSOCR_MODEL_DIR", r"C:\Users\57891\.cache\dsocr-model\DeepSeek-OCR"))
DEMO_DIR = Path(__file__).resolve().parent

PROMPTS = {
    "free": "<image>\nFree OCR. ",
    "md": "<image>\n<|grounding|>Convert the document to markdown. ",
    "ground": "<image>\n<|grounding|>OCR this image. ",
    "extract": "<image>\nExtract the text in the image. ",
}

# 官方 README 列出的分辨率档位（数字越大越准、越吃显存/时间）
MODES = {
    "tiny":   dict(base_size=512,  image_size=512,  crop_mode=False),
    "small":  dict(base_size=640,  image_size=640,  crop_mode=False),
    "base":   dict(base_size=1024, image_size=1024, crop_mode=False),
    "large":  dict(base_size=1280, image_size=1280, crop_mode=False),
    "gundam": dict(base_size=1024, image_size=640,  crop_mode=True),
}

# 模型输出里可能残留的特殊 token（如 <｜end▁of▁sentence｜>）；grounding 的 ref/det 标签保留
_SPECIAL_RE = re.compile(r"<[｜|][^｜|<>]{0,40}[｜|]>")


def clean_output(text):
    text = _SPECIAL_RE.sub("", text or "")
    return text.strip()


def load_model():
    t0 = time.time()
    tokenizer = AutoTokenizer.from_pretrained(str(MODEL_DIR), trust_remote_code=True, local_files_only=True)
    model = AutoModel.from_pretrained(
        str(MODEL_DIR),
        trust_remote_code=True,
        use_safetensors=True,
        local_files_only=True,
        torch_dtype=torch.bfloat16,
        _attn_implementation="eager",   # Windows 上没有 flash-attn，用 eager
    )
    model = model.eval().cuda()
    load_s = time.time() - t0
    vram = torch.cuda.memory_allocated() / 1e9
    print(f"[load] {load_s:.1f}s, VRAM allocated {vram:.2f} GB", flush=True)
    return tokenizer, model, load_s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("images", nargs="+")
    ap.add_argument("--mode", default="base", choices=list(MODES.keys()))
    ap.add_argument("--prompt", default="free", choices=list(PROMPTS.keys()))
    ap.add_argument("--out", default="")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    tokenizer, model, load_s = load_model()
    cfg = MODES[args.mode]
    results = []
    for img in args.images:
        p = Path(img)
        if not p.is_absolute():
            p = DEMO_DIR / p
        t0 = time.time()
        try:
            out = model.infer(
                tokenizer,
                prompt=PROMPTS[args.prompt],
                image_file=str(p),
                output_path=str(DEMO_DIR / "tmp_out"),
                **cfg,
                eval_mode=True,
            )
            err = ""
        except Exception as e:  # 显存不够等情况把错误记下来，不中断整批
            out = ""
            err = f"{type(e).__name__}: {e}"
            torch.cuda.empty_cache()
        dt = time.time() - t0
        text = clean_output(out)
        rec = {
            "image": p.name,
            "mode": args.mode,
            "prompt": args.prompt,
            "seconds": round(dt, 2),
            "chars": len(text),
            "text": text,
            "error": err,
        }
        results.append(rec)
        if not args.quiet:
            print(f"\n===== {p.name}  [{args.mode}/{args.prompt}]  {dt:.2f}s  {len(text)} chars =====")
            print(text if text else f"(ERROR) {err}")

    peak = torch.cuda.max_memory_allocated() / 1e9
    print(f"\n[peak] VRAM max allocated {peak:.2f} GB")
    if args.out:
        outp = Path(args.out)
        if not outp.is_absolute():
            outp = DEMO_DIR / outp
        outp.parent.mkdir(parents=True, exist_ok=True)
        with open(outp, "w", encoding="utf-8") as f:
            json.dump({"model": "deepseek-ai/DeepSeek-OCR", "load_seconds": round(load_s, 2),
                       "results": results}, f, ensure_ascii=False, indent=2)
        print(f"[saved] {outp}")


if __name__ == "__main__":
    main()
