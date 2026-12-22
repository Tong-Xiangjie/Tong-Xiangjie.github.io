# -*- coding: utf-8 -*-
"""评级标签离线批处理：扫描藏品数据里的评级币/评级钞 → DeepSeek-OCR 识别盒标 → 写静态 JSON。

用法（在仓库任意目录执行均可）：
    C:\\Users\\57891\\.cache\\dsocr\\Scripts\\python.exe ocr_train\\deepseek_ocr_demo\\batch_labels.py --kind coin
    ... --kind note          # 只跑纸币（约 400 张，耗时长，可随时 Ctrl+C，下次自动续跑）
    ... --kind all           # 硬币 + 纸币
    ... --force              # 忽略已有结果全部重跑
    ... --dry-run            # 只列出要处理的图，不加载模型

输出：collection/ocr/label-index.json（静态文件，随站发布；网页「我的 → 工具箱 → 评级标签」只读它）

★ 断点续跑：每跑完一张就立刻写回 JSON；已存在且没有 error 的条目默认跳过。
★ 环境：模型与依赖见同目录 ocr_demo.py 顶部说明（DeepSeek-OCR，bfloat16 约 6.7GB）。
"""
import os
import re
import json
import time
import shutil
import argparse
import subprocess
from datetime import datetime
from pathlib import Path

os.environ.setdefault("CUDA_VISIBLE_DEVICES", "0")
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[1]
DEFAULT_OUT = REPO_ROOT / "collection" / "ocr" / "label-index.json"
MODEL_DIR = Path(os.environ.get("DSOCR_MODEL_DIR", r"C:\Users\57891\.cache\dsocr-model\DeepSeek-OCR"))

PROMPT_FREE = "<image>\nFree OCR. "
GUNDAM = dict(base_size=1024, image_size=640, crop_mode=True)

_SPECIAL_RE = re.compile(r"<[｜|][^｜|<>]{0,40}[｜|]>")

# 从 JS 数据文件里抽评级条目（node 直接 eval 对象字面量，比正则可靠）
NODE_EXTRACT = r"""
const fs = require('fs'), path = require('path');
const root = process.argv[1];
const COMPANY_RE = /(ACG|PMG|PCGS|NGC|GBCA|NPGS|ICG|ANACS|SGS|CCGA|GSCA|CGA|公博|保粹|华夏|源泰|中钞|爱藏|国标|中乾)/i;
const SKIP_RE = /暂未评级|未评级|裸币/;
const out = [];
function scan(dir, kind) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js')).sort()) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    const m = s.match(/const\s+(\w+)\s*=\s*(\{[\s\S]*\});?\s*$/);
    if (!m) continue;
    let d; try { d = eval('(' + m[2] + ')'); } catch (e) { continue; }
    for (const se of (d.series || [])) {
      const groups = se.varieties
        ? se.varieties.map(v => ({ v, copies: v.copies || [] }))
        : [{ v: null, copies: se.copies || [] }];
      for (const g of groups) for (const c of g.copies) {
        let company = '', grade = '', condition = '';
        if (kind === 'coin') {
          company = String(c.gradingCompany || '').trim();
          grade = String(c.grade || '').trim();
          if (!company && !grade) continue;
        } else {
          condition = String(c.condition || '').trim();
          if (!condition || SKIP_RE.test(condition)) continue;
          const mm = condition.match(COMPANY_RE);
          if (!mm) continue;
          company = mm[1];
          grade = condition.replace(mm[1], '').trim();
        }
        const img = c.img1 || c.img || '';
        if (!img) continue;
        out.push({
          kind, dataFile: f,
          series: se.seriesName || '',
          variety: g.v ? (g.v.varietyName || '') : '',
          copyId: (c.copyId === 0 || c.copyId) ? String(c.copyId) : '',
          company, grade, condition, img
        });
      }
    }
  }
}
scan(path.join(root, 'coincollection', 'data'), 'coin');
scan(path.join(root, 'notecollection', 'data'), 'note');
console.log(JSON.stringify(out));
"""


def collect_entries():
    """跑 node 扫数据文件，返回按图片去重后的条目列表（硬币在前、纸币在后）"""
    node = shutil.which("node")
    if not node:
        raise SystemExit("找不到 node，无法解析 JS 数据文件")
    raw = subprocess.check_output([node, "-e", NODE_EXTRACT, str(REPO_ROOT)], text=True, encoding="utf-8")
    rows = json.loads(raw)
    seen = {}
    out = []
    for r in rows:
        m = re.search(r"/(coincollection|notecollection)/(image/.+)$", r["img"])
        if not m:
            continue
        rel = m.group(1) + "/" + m.group(2)
        if rel in seen:
            continue
        if not (REPO_ROOT / rel).exists():
            print(f"[warn] 图片不存在，跳过：{rel}")
            continue
        r["rel"] = rel
        seen[rel] = r
        out.append(r)
    return out


# ============================ OCR 文本 → 字段 ============================

COMPANIES = ["PCGS", "PMG", "NGC", "ACG", "GBCA", "NPGS", "ICG", "ANACS", "SGS", "CCGA", "GSCA",
             "公博", "保粹", "华夏", "源泰", "中钞", "爱藏", "国标", "中乾"]

MATERIALS = ["黄铜合金", "钢芯镀镍", "铝镁合金", "铜镍合金", "紫铜合金", "双色铜合金", "铜锌合金",
             "钢芯镀铜", "白铜", "不锈钢", "镍包钢", "银", "金"]


def clean_output(text):
    return _SPECIAL_RE.sub("", text or "").strip()


def parse_label(raw, kind, declared):
    lines = [ln.strip() for ln in (raw or "").splitlines() if ln.strip()]
    up = raw.upper()

    company = ""
    # ACG 盒标上常只印英文全称 "AI CANG GUARANTY"（logo 里的 ACG 不一定被读出来）
    if "AI CANG GUARANTY" in up or "GUARANTY" in up:
        company = "ACG"
    else:
        for c in COMPANIES:
            if c.upper() in up:
                company = c
                break

    cert = ""
    eight = re.findall(r"\b\d{8}\b", raw)
    want = str(declared.get("copyId") or "")
    if want and want in eight:
        cert = want
    elif eight:
        cert = eight[0]

    grade = ""
    gm = re.search(r"\b(MS|PF|PR|SP|AU|XF|VF|UNC)\s?-?(\d{1,2})\b", raw)
    if gm:
        grade = gm.group(1) + gm.group(2)
    else:
        gn = re.search(r"\b(\d{2})\s?E(?:PQ)?\b", raw)
        if gn:
            grade = gn.group(1) + "E"
        elif re.search(r"\bUNC\b", raw):
            grade = "UNC"

    year = ""
    for y in re.findall(r"\b(1[89]\d{2}|20[0-2]\d)\b", raw):
        if y != cert:
            year = y
            break

    specs = []
    for tok in re.findall(r"\d+(?:\.\d+)?(?:\s*[*×xX]\s*\d+(?:\.\d+)?)?\s*(?:mm|g)\b", raw):
        tok = re.sub(r"\s+", "", tok)
        if tok not in specs:
            specs.append(tok)

    material = ""
    for m in MATERIALS:
        if m in raw:
            material = m
            break

    serial = ""
    sm = re.search(r"冠号\s*[:：]?\s*([A-Z0-9]{4,})", raw)
    if sm:
        serial = sm.group(1)
    else:
        sm = re.search(r"\b([A-Z]{2,3})\s?(\d{5,8})\b", raw)
        if sm:
            serial = sm.group(1) + sm.group(2)

    return {
        "company": company,
        "grade": grade,
        "cert": cert,
        "year": year,
        "specs": specs,
        "material": material,
        "serial": serial,
        "lines": lines,
    }


def check_against_declared(raw, declared):
    """OCR 原文里是否出现了藏品数据里声明的公司 / 分数 / 证书号。

    返回值：True = 一致，False = 原文里明确出现了别的内容（不一致），None = 原文没写这一项（无法判断）。
    例如有些早期 ACG 盒标本来就没有证书号，不能记成"不一致"。
    """
    raw = raw or ""
    up = raw.upper()
    res = {}

    company = (declared.get("company") or "").strip()
    if company:
        key = company.upper()
        acg_alias = (key == "ACG" and ("AI CANG GUARANTY" in up or "GUARANTY" in up))
        if acg_alias or key in up or (len(company) >= 2 and company[:2] in raw):
            res["company"] = True
        else:
            found_other = any(c.upper() in up for c in COMPANIES)
            res["company"] = False if found_other else None
    else:
        res["company"] = None

    grade = (declared.get("grade") or "").strip()
    if grade:
        digits = re.findall(r"\d+", grade)
        if digits:
            if all(re.search(r"(?<!\d)" + d + r"(?!\d)", raw) for d in digits):
                res["grade"] = True
            else:
                has_grade = re.search(r"\b(?:MS|PF|PR|SP|AU|XF|VF|UNC)\s?-?\d{1,2}\b", raw) or re.search(r"\b\d{2}\s?E(?:PQ)?\b", raw)
                res["grade"] = False if has_grade else None
        elif re.search(r"UNC", grade, re.I):
            res["grade"] = True if re.search(r"\bUNC\b", raw, re.I) else None
        else:
            res["grade"] = None
    else:
        res["grade"] = None

    cid = str(declared.get("copyId") or "").strip()
    if cid and cid.isdigit() and len(cid) >= 6:
        if cid in raw:
            res["cert"] = True
        else:
            res["cert"] = False if re.search(r"\b\d{8}\b", raw) else None
    else:
        res["cert"] = None
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kind", default="all", choices=["all", "coin", "note"])
    ap.add_argument("--limit", type=int, default=0, help="最多处理几张（0=不限）")
    ap.add_argument("--force", action="store_true", help="忽略已有结果，全部重跑")
    ap.add_argument("--dry-run", action="store_true", help="只列出待处理图片")
    ap.add_argument("--reparse", action="store_true", help="不跑模型，只按新规则重新解析已有 raw 文本")
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    args = ap.parse_args()

    out_path = Path(args.out)
    if not out_path.is_absolute():
        out_path = REPO_ROOT / out_path

    all_entries = collect_entries()
    entries = all_entries
    if args.kind != "all":
        entries = [e for e in entries if e["kind"] == args.kind]

    existing = {}
    if out_path.exists():
        try:
            old = json.loads(out_path.read_text(encoding="utf-8"))
            for it in old.get("items", []):
                if it.get("rel"):
                    existing[it["rel"]] = it
        except Exception as e:
            print(f"[warn] 旧结果读取失败，将重建：{e}")

    def save():
        # 按数据文件里的顺序输出；不在当前数据里的旧条目（图片已删）放最后
        ordered = []
        seen = set()
        for e in all_entries:
            rec = existing.get(e["rel"])
            if rec is not None and e["rel"] not in seen:
                ordered.append(rec)
                seen.add(e["rel"])
        for rel, rec in existing.items():
            if rel not in seen:
                ordered.append(rec)
        doc = {
            "model": "deepseek-ai/DeepSeek-OCR",
            "mode": "gundam",
            "prompt": "free",
            "builtAt": datetime.now().isoformat(timespec="seconds"),
            "items": ordered,
        }
        out_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = out_path.with_suffix(out_path.suffix + ".tmp")
        tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(out_path)

    if args.reparse:
        n = 0
        for rec in existing.values():
            raw = rec.get("ocr", {}).get("raw") or ""
            if not raw:
                continue
            declared = rec.get("declared") or {}
            ocr = rec.setdefault("ocr", {})
            for k in ("company", "grade", "cert", "year", "specs", "material", "serial", "lines"):
                ocr.pop(k, None)
            ocr.update(parse_label(raw, rec.get("kind", "coin"), declared))
            rec["check"] = check_against_declared(raw, declared)
            n += 1
        save()
        print(f"已重新解析 {n} 条 → {out_path}")
        return

    todo = []
    for e in entries:
        old = existing.get(e["rel"])
        if not args.force and old and old.get("ocr", {}).get("raw") and not old.get("ocr", {}).get("error"):
            continue
        todo.append(e)
    if args.limit > 0:
        todo = todo[: args.limit]

    print(f"待处理 {len(todo)} 张（符合条件共 {len(entries)} 张，跳过已完成 {len(entries) - len(todo)} 张）")
    if args.dry_run:
        for i, e in enumerate(todo, 1):
            print(f"  {i:>3}. [{e['kind']}] {e['rel']}  ({e['company']} {e['grade']} {e['copyId']})")
        return
    if not todo:
        print("没有需要处理的图片。")
        return

    import torch
    from transformers import AutoModel, AutoTokenizer

    t0 = time.time()
    tokenizer = AutoTokenizer.from_pretrained(str(MODEL_DIR), trust_remote_code=True, local_files_only=True)
    model = AutoModel.from_pretrained(
        str(MODEL_DIR), trust_remote_code=True, use_safetensors=True, local_files_only=True,
        torch_dtype=torch.bfloat16, _attn_implementation="eager",
    ).eval().cuda()
    print(f"[load] {time.time() - t0:.1f}s，显存 {torch.cuda.memory_allocated() / 1e9:.2f} GB", flush=True)

    tmp_out = HERE / "tmp_out"
    ok = errs = 0
    for i, e in enumerate(todo, 1):
        img = REPO_ROOT / e["rel"]
        t1 = time.time()
        err = ""
        raw = ""
        try:
            out = model.infer(
                tokenizer, prompt=PROMPT_FREE, image_file=str(img),
                output_path=str(tmp_out), **GUNDAM, eval_mode=True,
            )
            raw = clean_output(out)
        except Exception as ex:
            err = f"{type(ex).__name__}: {ex}"
            torch.cuda.empty_cache()
        dt = round(time.time() - t1, 2)
        declared = {
            "company": e["company"], "grade": e["grade"],
            "copyId": e["copyId"], "condition": e["condition"],
            "series": e["series"], "variety": e["variety"], "dataFile": e["dataFile"],
        }
        ocr = {"raw": raw, "seconds": dt, "error": err}
        if raw:
            ocr.update(parse_label(raw, e["kind"], declared))
        rec = {
            "rel": e["rel"],
            "img": e["img"],
            "kind": e["kind"],
            "copyId": e["copyId"],
            "declared": declared,
            "ocr": ocr,
            "check": check_against_declared(raw, declared) if raw else {},
        }
        existing[e["rel"]] = rec
        save()
        if err:
            errs += 1
            print(f"[{i}/{len(todo)}] {img.name}  {dt}s  ERROR {err}", flush=True)
        else:
            ok += 1
            ck = rec["check"]
            marks = "".join("✓" if ck.get(k) else ("·" if ck.get(k) is None else "✗") for k in ("company", "grade", "cert"))
            print(f"[{i}/{len(todo)}] {img.name}  {dt}s  {ocr.get('company') or '-'} {ocr.get('grade') or '-'} "
                  f"{ocr.get('cert') or '-'}  [{marks}]", flush=True)

    print(f"\n完成：成功 {ok}，失败 {errs}；输出 {out_path}")
    peak = torch.cuda.max_memory_allocated() / 1e9
    print(f"显存峰值 {peak:.2f} GB")


if __name__ == "__main__":
    main()
