# -*- coding: utf-8 -*-
"""
crop_coin.py —— 从评级盒照片中裁出硬币本体

硬币和纸币的难点不同：硬币盒整体都发亮，不能用「亮/不亮」区分。
硬币的特征是**雕刻纹理密**：塑料壳、托盘、背景都很光滑，
所以用 Canny 边缘密度做掩码，找纹理最密的紧凑块。

布局先验：标签条在顶部，硬币在下方居中的圆形窗口里。
所以在「标签条以下、左右留边」的窗口里找，比全图找稳得多。
异形币（方形/多边形）同样适用 —— 纹理块的外接矩形就是它的范围。

用法：
  python scripts/crop_coin.py --sample 9 --viz
  python scripts/crop_coin.py --all --out data/coin_crops
"""

import argparse
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
COIN_ROOT = ROOT.parent / 'coincollection' / 'image'

# 装帧盒里的那枚（京剧旦角），先忽略
SKIP_KEYWORDS = ('26852948',)

# 找硬币的先验窗口（相对于整图）
PRIOR = (0.10, 0.30, 0.90, 0.95)


def _rim_support(edges, cx, cy, r):
    """圆周上落在边缘上的比例 —— 硬币外圈是一整圈强边缘"""
    n = max(60, int(r * 3))
    th = np.linspace(0, 2 * np.pi, n, endpoint=False)
    xs = np.clip((cx + r * np.cos(th)).astype(int), 0, edges.shape[1] - 1)
    ys = np.clip((cy + r * np.sin(th)).astype(int), 0, edges.shape[0] - 1)
    hit = 0
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            hit += (edges[np.clip(ys + dy, 0, edges.shape[0] - 1),
                          np.clip(xs + dx, 0, edges.shape[1] - 1)] > 0)
    return float(np.clip(hit, 0, 1).mean())


def find_coin_bbox(bgr):
    """
    返回硬币区域 (x1, y1, x2, y2)。

    硬币直径恒为盒宽的 0.20~0.36（含异形币外接圆），据此做半径受限的圆检测：
    半径范围收紧后，外壳内圈（半径约 0.4 盒宽）会被直接排除。
    检测不到时退回「标签条以下」的居中窗口，保证硬币完整不被切掉。
    """
    h, w = bgr.shape[:2]
    s = 640.0 / max(h, w)
    small = cv2.resize(bgr, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else bgr
    sh, sw = small.shape[:2]
    gray = cv2.medianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), 5)
    edges = cv2.Canny(gray, 50, 130)

    cs = cv2.HoughCircles(gray, cv2.HOUGH_GRADIENT, dp=1.2,
                          minDist=min(sh, sw) * 0.08, param1=140, param2=42,
                          minRadius=max(8, int(sw * 0.10)),
                          maxRadius=max(12, int(sw * 0.19)))
    best = None
    if cs is not None:
        for x, y, r in cs[0]:
            if y < sh * 0.30:                     # 标签条区域里的圆都不要
                continue
            sup = _rim_support(edges, x, y, r)
            score = sup + 0.25 * (r / (sw * 0.19))
            if best is None or score > best[0]:
                best = (score, x, y, r, sup)
    if best is not None and best[4] >= 0.55:
        _, x, y, r, _ = best
        x, y, r = x / s, y / s, r / s
        pad = r * 0.06
        x1, y1 = int(max(0, x - r - pad)), int(max(0, y - r - pad))
        x2, y2 = int(min(w, x + r + pad)), int(min(h, y + r + pad))
        return (x1, y1, x2, y2)

    # 兜底：标签条以下的居中窗口（硬币必在其中）
    wx1, wy1 = int(w * 0.15), int(h * 0.33)
    wx2, wy2 = int(w * 0.85), int(h * 0.95)
    side = min(wx2 - wx1, wy2 - wy1)
    cx, cy = (wx1 + wx2) // 2, (wy1 + wy2) // 2
    return (cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)


def crop_coin(path, out_path=None):
    data = np.fromfile(str(path), dtype=np.uint8)
    bgr = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if bgr is None:
        return None, out_path
    x1, y1, x2, y2 = find_coin_bbox(bgr)
    cropped = bgr[y1:y2, x1:x2]
    if out_path:
        out_path = Path(out_path)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        ok, buf = cv2.imencode(out_path.suffix or '.jpg', cropped,
                               [int(cv2.IMWRITE_JPEG_QUALITY), 95])
        if ok:
            buf.tofile(str(out_path))
    return (x1, y1, x2, y2), out_path


def contact_sheet(items, out_path, cols=3, cell=320):
    """把多张（原图+框 / 裁切）拼成一张对比图，省得一张张看。"""
    rows = (len(items) + cols - 1) // cols
    canvas = np.full((rows * cell, cols * cell * 2, 3), 255, np.uint8)
    for i, (bgr, bbox, name) in enumerate(items):
        r, c = divmod(i, cols)
        x1, y1, x2, y2 = bbox
        left = bgr.copy()
        cv2.rectangle(left, (x1, y1), (x2, y2), (0, 0, 255), max(2, bgr.shape[1] // 300))
        right = bgr[y1:y2, x1:x2]

        def fit(im, s=cell):
            hh, ww = im.shape[:2]
            sc = min(s / float(ww), s / float(hh))
            im = cv2.resize(im, (max(1, int(ww * sc)), max(1, int(hh * sc))))
            pad = np.full((s, s, 3), 245, np.uint8)
            pad[:im.shape[0], :im.shape[1]] = im
            return pad

        y0 = r * cell
        canvas[y0:y0 + cell, c * cell * 2:c * cell * 2 + cell] = fit(left)
        canvas[y0:y0 + cell, c * cell * 2 + cell:c * cell * 2 + cell * 2] = fit(right)
        cv2.putText(canvas, name[:28], (c * cell * 2 + 4, y0 + cell - 6),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.4, (30, 30, 30), 1, cv2.LINE_AA)
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    ok, buf = cv2.imencode('.jpg', canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    if ok:
        buf.tofile(str(out_path))


def all_coin_images():
    out = []
    for p in sorted(COIN_ROOT.rglob('*.jpg')):
        if p.parent.name in ('thumb',):
            continue
        if any(k in p.name for k in SKIP_KEYWORDS):
            continue
        out.append(p)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sample', type=int, default=0, help='等间隔抽 N 张做预览')
    ap.add_argument('--all', action='store_true', help='处理全部')
    ap.add_argument('--images', default='')
    ap.add_argument('--out', default=str(ROOT / 'data' / 'coin_crops'))
    ap.add_argument('--viz', action='store_true')
    args = ap.parse_args()

    out_dir = Path(args.out)
    jobs = []
    if args.images:
        jobs = [Path(p.strip()) for p in args.images.split(',') if p.strip()]
    else:
        pool = all_coin_images()
        if args.sample:
            step = max(1, len(pool) // args.sample)
            jobs = pool[::step][:args.sample]
        if args.all:
            jobs = pool
    if not jobs:
        jobs = all_coin_images()[:9]

    print(f'待处理 {len(jobs)} 张')
    items = []
    for p in jobs:
        bgr = cv2.imdecode(np.fromfile(str(p), dtype=np.uint8), cv2.IMREAD_COLOR)
        if bgr is None:
            print(f'  [SKIP] 读不了: {p}')
            continue
        bbox, _ = crop_coin(p, out_dir / f'{p.parent.name}_{p.stem}.jpg')
        h, w = bgr.shape[:2]
        ratio = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) / float(w * h)
        print(f'  {p.parent.name}/{p.name}: {w}x{h} -> {bbox} 占图 {ratio*100:.0f}%')
        if args.viz:
            items.append((bgr, bbox, p.stem))
            if len(items) == 9:
                contact_sheet(items, out_dir / '_preview' / f'sheet_{len(jobs)}.jpg')
                items = []
    if args.viz and items:
        contact_sheet(items, out_dir / '_preview' / 'sheet_rest.jpg')
    if args.viz:
        print(f'对比图: {out_dir / "_preview"}')


if __name__ == '__main__':
    main()
