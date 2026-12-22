# -*- coding: utf-8 -*-
"""把 ocr_demo.py 产出的 results/*.json 合成一张自包含的 HTML 报告（图片 base64 内嵌）。

用法：
    python build_report.py results/base_free.json results/base_md.json -o report.html
"""
import base64
import html
import json
import argparse
from pathlib import Path

DEMO_DIR = Path(__file__).resolve().parent
MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def img_data_uri(p: Path) -> str:
    mime = MIME.get(p.suffix.lower(), "image/jpeg")
    return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode("ascii")


def find_sample(name: str):
    direct = DEMO_DIR / "samples" / name
    if direct.exists():
        return direct
    for p in (DEMO_DIR / "samples").rglob(name):
        return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("jsons", nargs="+")
    ap.add_argument("-o", "--out", default="report.html")
    args = ap.parse_args()

    runs = []
    for j in args.jsons:
        jp = Path(j) if Path(j).is_absolute() else DEMO_DIR / j
        runs.append(json.loads(jp.read_text(encoding="utf-8")))

    cards = []
    for run in runs:
        for r in run["results"]:
            img = find_sample(r["image"])
            uri = img_data_uri(img) if img else ""
            text = html.escape(r["text"] or ("（失败）" + r.get("error", "")))
            cards.append(f"""
    <article class="card">
      <div class="thumb"><img src="{uri}" alt="{html.escape(r['image'])}"></div>
      <div class="body">
        <div class="meta">
          <span class="name">{html.escape(r['image'])}</span>
          <span class="pill mode">{html.escape(r['mode'])}</span>
          <span class="pill prompt">{html.escape(r['prompt'])}</span>
          <span class="pill time">{r['seconds']} s</span>
          <span class="pill chars">{r['chars']} 字</span>
        </div>
        <pre class="out">{text}</pre>
      </div>
    </article>""")

    doc = f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DeepSeek-OCR 本地实测</title>
<style>
  :root {{ --bg:#f6f7f9; --card:#fff; --ink:#1b1f24; --sub:#6b7280; --line:#e5e7eb; --accent:#1677ff; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; background:var(--bg); color:var(--ink);
         font:14px/1.6 "Segoe UI","Microsoft YaHei",system-ui,sans-serif; }}
  header {{ padding:28px 32px 8px; }}
  h1 {{ margin:0 0 6px; font-size:22px; }}
  .lead {{ color:var(--sub); margin:0 0 4px; }}
  .stats {{ display:flex; gap:10px; flex-wrap:wrap; margin-top:12px; }}
  .stats span {{ background:var(--card); border:1px solid var(--line); border-radius:999px;
                 padding:4px 12px; color:var(--sub); }}
  .stats b {{ color:var(--ink); }}
  main {{ padding:16px 32px 48px; display:flex; flex-direction:column; gap:16px; }}
  .card {{ display:grid; grid-template-columns:minmax(260px, 38%) 1fr; gap:18px;
           background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px; }}
  .thumb {{ display:flex; align-items:flex-start; }}
  .thumb img {{ width:100%; height:auto; border-radius:10px; border:1px solid var(--line); }}
  .meta {{ display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px; }}
  .name {{ font-weight:600; margin-right:4px; }}
  .pill {{ font-size:12px; padding:2px 9px; border-radius:999px; background:#eef2f7; color:#374151; }}
  .pill.mode {{ background:#e8f1ff; color:#0b5cd5; }}
  .pill.time {{ background:#e9f9ef; color:#0f7a3d; }}
  .pill.chars {{ background:#f3eefe; color:#5b2bbf; }}
  pre.out {{ margin:0; padding:12px 14px; background:#fafbfc; border:1px solid var(--line);
             border-radius:10px; white-space:pre-wrap; word-break:break-word;
             font:13px/1.65 "Cascadia Code","Consolas","Microsoft YaHei",monospace; max-height:420px; overflow:auto; }}
  footer {{ padding:0 32px 36px; color:var(--sub); }}
  footer code {{ background:#eef2f7; padding:1px 6px; border-radius:6px; color:#374151; }}
  @media (max-width:820px) {{ .card {{ grid-template-columns:1fr; }} }}
</style></head>
<body>
<header>
  <h1>DeepSeek-OCR 本地实测</h1>
  <p class="lead">模型 deepseek-ai/DeepSeek-OCR（3B MoE，bfloat16 约 6.7 GB），本机 RTX 5070 8GB，eager 注意力，未接入网站。</p>
  <div class="stats">
    <span>模型加载 <b>{runs[0]['load_seconds']} s</b></span>
    <span>测试图 <b>{len(cards)}</b> 张</span>
    <span>显卡 <b>RTX 5070 Laptop 8GB</b>（显存峰值 7.80 GB）</span>
    <span>环境 <b>Python 3.13 · torch 2.11.0+cu128 · transformers 4.46.3</b></span>
  </div>
</header>
<main>
{''.join(cards)}
</main>
<footer>
  <p>本页由 <code>C:\\Users\\57891\\.cache\\dsocr-demo\\build_report.py</code> 生成，仅本地测试，未接入网站。</p>
  <p>复现：<code>ocr_demo.py samples/*.jpg --mode base --prompt free</code>；模式 tiny / small / base / large / gundam，提示词 free / md / ground / extract。</p>
</footer>
</body></html>"""
    outp = DEMO_DIR / args.out
    outp.write_text(doc, encoding="utf-8")
    print("report ->", outp)


if __name__ == "__main__":
    main()
