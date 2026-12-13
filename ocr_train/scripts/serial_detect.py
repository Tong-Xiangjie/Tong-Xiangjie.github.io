# -*- coding: utf-8 -*-
"""
serial_detect.py —— 冠字号定位：找出票面上的编号行并给出方框

流程：
  1. crop_note 先裁出票面（排除评级标签条，避免把标签上的号码当成冠号）
  2. 对票面跑 PaddleOCR 检测+识别
  3. 规则打分挑出「最像冠号」的那一行
     - 冠号形态：字母/罗马数字 + 5~9 位数字（如 J037241561、ⅣⅩ148437）
     - 若已知真值（version），按编辑距离严格匹配，避免误标
  4. 方框坐标映射回原图坐标系

对外接口：
  norm_serial(s)                      规范化（罗马数字 → ASCII、去符号、大写）
  levenshtein(a, b)                   编辑距离
  serial_candidates(bgr)              → [{'text','conf','box','norm','score'}]（原图坐标）
  select_groups(cands, expected)      → 要展示的若干组（一张票面可能两组冠号）
  locate_serial(bgr, expected=None)   → 最佳候选 / None

命令行：
  python scripts/serial_detect.py --images a.jpg,b.jpg --viz
  python scripts/serial_detect.py --sample 6
"""

import argparse
import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crop_note as CN
import ocr_engine

ROOT = Path(__file__).resolve().parent.parent
META_PATH = ROOT / 'data' / 'processed' / 'meta.json'

# 罗马数字（Unicode）→ ASCII
_ROMAN = {
    'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI',
    'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X', 'Ⅺ': 'XI', 'Ⅻ': 'XII',
    'ⅰ': 'i', 'ⅱ': 'ii', 'ⅲ': 'iii', 'ⅳ': 'iv', 'ⅴ': 'v', 'ⅵ': 'vi',
    'ⅶ': 'vii', 'ⅷ': 'viii', 'ⅸ': 'ix', 'ⅹ': 'x',
}

_DIGITS = re.compile(r'\d')
_MIXED = re.compile(r'^[A-Z]{1,6}\d{5,9}$')      # J037241561 / DQ67898397
_MIXED_LOOSE = re.compile(r'^([0-9A-Z]{1,7}?)(\d{5,9})$')   # 允许 0/O 混淆：0X12345659
_ROMAN_LIKE = re.compile(r'^[IVX]{1,5}\d{4,9}$')  # IVX148437
_PURE = re.compile(r'^\d{6,9}$')                  # 少数只有数字
_CJK = re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]')


def norm_serial(s):
    """罗马数字转 ASCII、去掉分隔符、统一大写。"""
    if not s:
        return ''
    out = []
    for ch in s:
        out.append(_ROMAN.get(ch, ch))
    s = ''.join(out).upper()
    return re.sub(r'[^0-9A-Z]', '', s)


def levenshtein(a, b):
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def _shape_score(norm):
    """形态分：越像冠号越高（0~1）。"""
    if not norm or len(norm) < 6 or len(norm) > 14:
        return 0.0
    nd = len(_DIGITS.findall(norm))
    if nd < 5:
        return 0.0
    if _MIXED.match(norm):
        return 1.0
    if _ROMAN_LIKE.match(norm):
        return 0.95
    if _PURE.match(norm):
        return 0.55                       # 只有数字，容易和年份/面额混
    if not _CJK.search(norm):
        m = _MIXED_LOOSE.match(norm)
        # 字母前缀 + 数字尾（前缀允许出现 0，OCR 常把 O 读成 0）
        if m and re.search(r'[A-Z]', m.group(1)):
            return 1.0
    return 0.3


def _match_score(cand_norm, expected_norms):
    """与真值比较。
    1.0  完全一致
    0.9  前缀/后缀关系 —— 真值常写连体钞的区间（如 J037241561-70，
         票面上只印 J037241561），或两段式真值只认出其中一段
    0.85/0.55  差 1 / 2 位
    expected_norms 是列表（真值可能写成「ZA000000 17458」两段）。"""
    if not expected_norms:
        return None
    best = 0.0
    for e in expected_norms:
        if cand_norm == e:
            best = max(best, 1.0)
            continue
        short, long_ = sorted((cand_norm, e), key=len)
        if len(short) >= 6 and long_.startswith(short):
            best = max(best, 0.9)
            continue
        d = levenshtein(cand_norm, e)
        s = 0.85 if d == 1 else 0.55 if d == 2 else 0.0
        best = max(best, s)
    return best


def split_expected(expected):
    """真值可能含多段（如「ZA000000 17458」），拆成若干规范串。"""
    if not expected:
        return []
    parts = re.split(r'[\s/,;|]+', str(expected))
    out = [norm_serial(p) for p in parts]
    return [p for p in out if p]


def serial_candidates(bgr, expected=None):
    """
    在整图里找冠号候选（内部会先去斜、裁出票面）。
    返回按可信度降序的列表，每个候选带：
      box       原图坐标的轴对齐外接框 [x1,y1,x2,y2]（兼容旧接口）
      rect      原图坐标的旋转矩形 {cx,cy,w,h,a}（a 为屏幕顺时针角度）
      box_note  摆正后票面图里的轴对齐框（裁训练样本用）
      note      票面旋转矩形
    """
    view = CN.note_view(bgr)
    note = view['img']
    if note.size == 0:
        return []

    # 竖版票面（如冬奥钞）再转一次，让文字横过来
    rot = note.shape[0] > note.shape[1] * 1.15
    work = cv2.rotate(note, cv2.ROTATE_90_CLOCKWISE) if rot else note
    nh = note.shape[0]

    items, err = ocr_engine.run_ocr(work, mode='all')
    if err or not items:
        return []

    expected_norms = split_expected(expected)
    out = []
    for it in items:
        box = it.get('box')
        if not box:
            continue
        if rot:
            box = [box[1], nh - 1 - box[2], box[3], nh - 1 - box[0]]
        text = it.get('text') or ''
        n = norm_serial(text)
        shape = _shape_score(n)
        mt = _match_score(n, expected_norms)
        # 冠号里不会出现汉字（标签上的「毛泽东1893-1976」之类不是冠号）
        if _CJK.search(text) and mt != 1.0:
            continue
        # 形态不像冠号、但和真值完全一致的（如两段真值里的 5 位「17458」）仍保留
        if shape <= 0 and mt != 1.0:
            continue
        if mt is None:
            score = 0.5 * shape + 0.5 * float(it.get('conf') or 0.0)
            status = 'auto' if shape >= 0.9 else 'review'
        else:
            score = 0.75 * mt + 0.15 * shape + 0.10 * float(it.get('conf') or 0.0)
            # 完全一致或前后缀关系算可信；差 1 位（O/0、I/1 混淆）进人工复核
            status = 'auto' if mt >= 0.9 else 'review'
        if mt == 0.0:
            continue                       # 与真值相差太大，直接丢掉
        rect = CN.map_box_back(view, box)
        out.append({
            'text': text,
            'norm': n,
            'conf': round(float(it.get('conf') or 0.0), 4),
            'box': [round(v, 1) for v in CN.rect_bbox(rect)],
            'rect': {k: round(v, 2) for k, v in rect.items()},
            'box_note': [int(v) for v in box],
            'note': view['rect'],
            'score': round(score, 4),
            'status': status,
        })
    out.sort(key=lambda d: -d['score'])
    return out


def _iou(a, b):
    ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
    ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
    iw, ih = max(0, ix2 - ix1), max(0, iy2 - iy1)
    inter = iw * ih
    if not inter:
        return 0.0
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / float(ua) if ua > 0 else 0.0


def select_groups(cands, expected=None, max_n=3):
    """从候选里挑出要展示的冠号组。

    一张票面上可能印两组冠号（同号印两处，或两段不同的号），
    所以不能只留最高分那一个。保留规则：
      - 最高分必留
      - 与最高分同号（同号印在两处）
      - 与真值某一段高置信一致（两段式真值的另一段）
      - 形态非常像冠号且置信度很高（另一处的号被识别成略有差异的串）
    与已选框重叠率 > 0.3 的视为同一个框丢掉，最多 max_n 组。
    """
    if not cands:
        return []
    expected_norms = split_expected(expected)
    keep = [cands[0]]
    for c in cands[1:]:
        if len(keep) >= max_n:
            break
        if any(_iou(c['box'], k['box']) > 0.3 for k in keep):
            continue
        same = c['norm'] == keep[0]['norm']
        mt = _match_score(c['norm'], expected_norms)
        strong = _shape_score(c['norm']) >= 1.0 and float(c['conf']) >= 0.95
        if same or (mt is not None and mt >= 0.9) or strong:
            keep.append(c)
    return keep


def locate_serial(bgr, expected=None):
    """返回最佳冠号候选；没有就返回 None。"""
    cands = serial_candidates(bgr, expected)
    if not cands:
        return None
    return cands[0]


_LABEL_SN = re.compile(
    r'(?:S\s*/\s*N|S\s*N|冠\s*号|Serial(?:\s*No\.?)?|Cert(?:ificate)?\s*#?)\s*[:：]?\s*'
    r'([0-9A-Za-z][0-9A-Za-z\-]{3,})', re.I)


def label_candidates(bgr, band=0.30, max_w=2000):
    """
    从评级标签条上读「冠号 / S/N」—— 票面印的号太小、det 检不到时的兜底。

    只认标签上带 S/N、冠号 这类前缀的号，避免把评级证书号（如 2132896-006）
    当成冠号。标签一般贴在顶部，所以只扫上面 30% 的一条。
    """
    H, W = bgr.shape[:2]
    top = bgr[:max(1, int(H * band))]
    if top.shape[1] > max_w:
        k = max_w / float(top.shape[1])
        top = cv2.resize(top, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    items, err = ocr_engine.run_ocr(top, mode='all')
    if err:
        return []
    out = []
    for it in items:
        text = it.get('text') or ''
        m = _LABEL_SN.search(text)
        if not m:
            continue
        n = norm_serial(m.group(1))
        if _shape_score(n) < 0.5:
            continue
        out.append({
            'text': m.group(1),
            'norm': n,
            'conf': round(float(it.get('conf') or 0.0), 4),
            'box': None,
            'rect': None,
            'box_note': None,
            'note': None,
            'score': round(0.5 * _shape_score(n) + 0.5 * float(it.get('conf') or 0.0), 4),
            'status': 'label',
            'source_text': text,
        })
    out.sort(key=lambda d: -d['score'])
    return out


def draw_result(bgr, cand, expected=None, out_path=None):
    """把冠号方框画在原图上，便于人工复核。"""
    vis = bgr.copy()
    thick = max(2, vis.shape[1] // 500)
    if cand:
        x1, y1, x2, y2 = cand['box']
        cv2.rectangle(vis, (x1, y1), (x2, y2), (0, 0, 255), thick)
        label = f"{cand['text']}  {cand['score']:.2f}"
        ty = max(18, y1 - 6)
        cv2.putText(vis, label, (x1, ty), cv2.FONT_HERSHEY_SIMPLEX,
                    max(0.5, vis.shape[1] / 2400), (0, 0, 255), thick, cv2.LINE_AA)
    if expected:
        cv2.putText(vis, f'GT: {expected}', (8, vis.shape[0] - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, max(0.5, vis.shape[1] / 2400),
                    (0, 160, 0), thick, cv2.LINE_AA)
    if out_path:
        Path(out_path).parent.mkdir(parents=True, exist_ok=True)
        ok, buf = cv2.imencode(Path(out_path).suffix or '.jpg', vis,
                               [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        if ok:
            buf.tofile(str(out_path))
    return vis


def _pick_images(n):
    meta = json.loads(META_PATH.read_text(encoding='utf-8'))
    picked, seen = [], set()
    for r in meta:
        f = r.get('dataFile')
        p = r.get('img1_local')
        if not f or not p or f in seen:
            continue
        ap = Path(p) if Path(p).is_absolute() else (ROOT / p)
        if ap.exists():
            picked.append((ap, r.get('version'), r.get('copyId')))
            seen.add(f)
    return picked[:n] if n else picked


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--images', default='')
    ap.add_argument('--sample', type=int, default=0, help='每个来源文件抽 1 张')
    ap.add_argument('--viz-dir', default=str(ROOT / 'data' / 'serial_viz'))
    ap.add_argument('--json', action='store_true', help='只输出 JSON 结果，便于外部调用')
    args = ap.parse_args()

    jobs = []
    if args.images:
        for p in args.images.split(','):
            p = p.strip()
            if p:
                jobs.append((Path(p), None, None))
    elif args.sample:
        jobs = _pick_images(args.sample)
    if not jobs:
        jobs = _pick_images(4)

    if not ocr_engine.is_available():
        print(f'OCR 不可用: {ocr_engine.get_error()}')
        return

    print(f'待处理 {len(jobs)} 张')
    results = []
    for p, gt, cid in jobs:
        bgr = cv2.imdecode(np.fromfile(str(p), dtype=np.uint8), cv2.IMREAD_COLOR)
        if bgr is None:
            print(f'  [SKIP] 读不了 {p}')
            continue
        cands = serial_candidates(bgr, gt)
        best = cands[0] if cands else None
        results.append({'image': str(p), 'expected': gt,
                        'text': best['text'] if best else None,
                        'box': best['box'] if best else None,
                        'conf': best['conf'] if best else None,
                        'status': best['status'] if best else 'miss'})
        if args.json:
            continue
        if best:
            print(f'  {p.name}  真值={gt}  →  {best["text"]}  '
                  f'conf={best["conf"]:.2f} score={best["score"]:.2f} [{best["status"]}]  '
                  f'box={best["box"]}')
            if len(cands) > 1:
                print(f'      其它候选: {[c["text"] for c in cands[1:4]]}')
        else:
            print(f'  {p.name}  真值={gt}  →  未找到冠号')
        draw_result(bgr, best, gt, Path(args.viz_dir) / f'{p.stem}.jpg')
    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
    else:
        print(f'\n方框图: {args.viz_dir}')


if __name__ == '__main__':
    main()
