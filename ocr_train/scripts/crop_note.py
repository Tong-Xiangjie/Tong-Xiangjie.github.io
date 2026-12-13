# -*- coding: utf-8 -*-
"""
crop_note.py —— 从评级盒照片中裁出「纸币/硬币本体」

背景：藏品图多是评级公司官网图，画面 = 深色背景 + 透明塑料壳 +
      浅色标签条 + 中间的票面。标签条上印着面额/年份/冠号，
      不属于票面内容，会被 OCR 识别并污染训练标签。

思路（不假设标签条在哪一侧）：
  1. 取「亮」像素（V > 170）做连通域 —— 标签条和票面的底色都比外壳/背景亮，
     由此得到"票面大概在哪"（ROI）。
  2. 标签条一定是「细长条」：长宽比 ≥ 3.2 且厚度 ≤ 图的 35%；
     票面是「紧凑矩形」：长宽比 ≤ 3.2、面积 ≥ 4%。
  3. 倾斜角：对 ROI 内的强梯度点做角度扫描，取 x/y 投影最集中的角度
     （= 票面边框最横平竖直）。对满版纯色、塑料壳反光都不敏感。
  4. 紧致边框：把「印刷纹理」点（灰度减均值后的高频）按该角度旋转，
     取 0.3%~99.7% 分位当纸面范围 —— 塑料边、标签条、空白都会被排除。
  5. 都没找到就用整图（裸票扫描图）。

用法：
  # 每个来源文件抽 1 张，生成对比预览
  python scripts/crop_note.py --sample 1 --viz

  # 处理指定图片
  python scripts/crop_note.py --images a.jpg,b.jpg --out data/note_crops
"""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
META_PATH = ROOT / 'data' / 'processed' / 'meta.json'


def _bright_components(bgr, v_thresh=170, ksize=21, min_area=0.012):
    """近白/亮连通域，返回 [(面积占比, (x1,y1,x2,y2)), ...]，按面积降序。"""
    h, w = bgr.shape[:2]
    V = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)[:, :, 2]
    m = (V > v_thresh).astype(np.uint8) * 255
    m = cv2.morphologyEx(
        m, cv2.MORPH_CLOSE,
        cv2.getStructuringElement(cv2.MORPH_RECT, (ksize, ksize)), iterations=1)

    n, _, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    out = []
    for i in range(1, n):
        x, y, bw, bh, area = (int(v) for v in stats[i])
        if area < w * h * min_area:
            continue
        out.append((area / float(w * h), (x, y, x + bw, y + bh)))
    out.sort(key=lambda t: -t[0])
    return out


def _ar(box):
    x1, y1, x2, y2 = box
    bw, bh = x2 - x1, y2 - y1
    return max(bw, bh) / float(max(1, min(bw, bh)))


def _is_strip(box, w, h, ar_min=3.2, thick_max=0.35):
    """细长条：标签条 / 外壳边条"""
    x1, y1, x2, y2 = box
    bw, bh = x2 - x1, y2 - y1
    if _ar(box) < ar_min:
        return False
    return (bh if bw >= bh else bw) <= (h if bw >= bh else w) * thick_max


def _is_note(box, w, h, area_min=0.04, ar_max=3.2):
    """紧凑矩形：票面本体 / 硬币"""
    x1, y1, x2, y2 = box
    if (x2 - x1) * (y2 - y1) < w * h * area_min:
        return False
    return _ar(box) <= ar_max


def _merge_aligned(main, others, w, h, gap=0.04):
    """
    把与主块「同向对齐、彼此相接」的紧凑块并进来。
    防止票面被中间的深色横带（折痕、联体钞分割线）切成分片。
    """
    x1, y1, x2, y2 = main
    changed = True
    while changed:
        changed = False
        for b in others:
            if b is None:
                continue
            bx1, by1, bx2, by2 = b
            ov = min(x2, bx2) - max(x1, bx1)
            ovw = ov / float(max(1, min(x2 - x1, bx2 - bx1)))
            vgap = max(y1, by1) - min(y2, by2)
            ovv = (min(y2, by2) - max(y1, by1)) / float(
                max(1, min(y2 - y1, by2 - by1)))
            hgap = max(x1, bx1) - min(x2, bx2)
            aligned_v = ovw > 0.6 and 0 <= vgap <= h * gap
            aligned_h = ovv > 0.6 and 0 <= hgap <= w * gap
            if aligned_v or aligned_h:
                x1, y1 = min(x1, bx1), min(y1, by1)
                x2, y2 = max(x2, bx2), max(y2, by2)
                changed = True
        if changed and _ar((x1, y1, x2, y2)) > 3.5:
            return main        # 合并后形状不对，撤销
    return (x1, y1, x2, y2)


def find_note_bbox(bgr):
    """
    返回票面区域 (x1, y1, x2, y2)。
    找不到可信票面时返回整图（裸票扫描图本身就没有多余内容）。
    """
    r = find_note_rect(bgr)
    if r is None:
        return (0, 0, bgr.shape[1], bgr.shape[0])
    return (int(r['cx'] - r['w'] / 2), int(r['cy'] - r['h'] / 2),
            int(r['cx'] + r['w'] / 2), int(r['cy'] + r['h'] / 2))


def _line_intersect(l1, l2):
    """两条直线 (x0,y0,vx,vy) 的交点；平行返回 None"""
    x1, y1, vx1, vy1 = l1
    x2, y2, vx2, vy2 = l2
    den = vx1 * vy2 - vy1 * vx2
    if abs(den) < 1e-9:
        return None
    t = ((x2 - x1) * vy2 - (y2 - y1) * vx2) / den
    return np.array([x1 + t * vx1, y1 + t * vy1], np.float64)


def _quad_from_points(pts):
    """
    由「印刷纹理点」拟合票面的四个角（tl, tr, br, bl）。

    先取 x+y / x−y 的极值点当初始角点，再对四条边做带状区域内的鲁棒直线拟合，
    相邻边求交得到新角点，迭代三次。这样即使边被花纹干扰也能贴住纸边。
    """
    if pts is None or len(pts) < 80:
        return None
    px = pts.astype(np.float64)
    s = px[:, 0] + px[:, 1]
    d = px[:, 0] - px[:, 1]
    quad = np.array([px[np.argmin(s)], px[np.argmax(d)],
                     px[np.argmax(s)], px[np.argmin(d)]], np.float64)
    for _ in range(3):
        lines = []
        ok = True
        for k in range(4):
            a, b = quad[k], quad[(k + 1) % 4]
            v = b - a
            L = float(np.hypot(v[0], v[1]))
            if L < 8:
                ok = False
                break
            u = v / L
            nrm = np.array([-u[1], u[0]])
            dist = np.abs((px - a) @ nrm)
            t = (px - a) @ u
            sel = (dist < max(2.0, 0.02 * L)) & (t > -0.03 * L) & (t < 1.03 * L)
            if int(sel.sum()) < 20:
                ok = False
                break
            sub = px[sel].astype(np.float32)
            vx, vy, x0, y0 = cv2.fitLine(sub, cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
            lines.append((float(x0), float(y0), float(vx), float(vy)))
        if not ok:
            break
        new = []
        for k in range(4):
            p = _line_intersect(lines[(k - 1) % 4], lines[k])
            if p is None:
                ok = False
                break
            new.append(p)
        if not ok or len(new) != 4:
            break
        quad = np.array(new, np.float64)
    return quad


def _quad_ok(quad, W, H):
    """四角是否像个票面（凸、不太扁、面积合理）"""
    if quad is None or len(quad) != 4:
        return False
    if not np.all(np.isfinite(quad)):
        return False
    q = quad.astype(np.float32)
    area = abs(cv2.contourArea(q))
    if area < W * H * 0.03 or area > W * H * 0.97:
        return False
    if not cv2.isContourConvex(q.reshape(-1, 1, 2)):
        return False
    # 任一角过钝/过尖（<35° 或 >145°）说明拟合歪了
    for k in range(4):
        a, b, c = quad[(k - 1) % 4], quad[k], quad[(k + 1) % 4]
        v1, v2 = a - b, c - b
        n1, n2 = np.hypot(*v1), np.hypot(*v2)
        if n1 < 1 or n2 < 1:
            return False
        ang = np.degrees(np.arccos(np.clip((v1 @ v2) / (n1 * n2), -1, 1)))
        if ang < 35 or ang > 145:
            return False
    return True


def _bilinear(im, x, y):
    """双线性采样；越界返回 None"""
    H, W = im.shape[:2]
    if x < 0 or y < 0 or x > W - 1.001 or y > H - 1.001:
        return None
    x0, y0 = int(x), int(y)
    fx, fy = x - x0, y - y0
    return (im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x0 + 1] * fx * (1 - fy)
            + im[y0 + 1, x0] * (1 - fx) * fy + im[y0 + 1, x0 + 1] * fx * fy)


def _core_points(xs, ys):
    """
    只保留纹理点的「主块」：按行/列密度找被空行隔开的若干段，取点数最多的那段。

    塑料壳噪点和印花纹理常被形态学闭运算连成一块（票面 + 下方一条壳子），
    直接用全部点拟合四边会被拉成梯形。票面和壳子带之间通常有一条几乎为空的
    行（暗缝），按这个空档切开、只留票面那段就能去掉污染；没有空档（正常票面）
    则原样返回，不动。
    """
    if xs.size < 100:
        return xs, ys

    def main_run(vals, frac=0.12, mass_min=0.6):
        vals = np.asarray(vals, np.int64)
        lo, hi = int(vals.min()), int(vals.max())
        n = hi - lo + 1
        cnt = np.bincount(vals - lo, minlength=n).astype(np.float64)
        occ = cnt >= cnt.max() * frac
        if occ.all():
            return lo, hi
        runs = []
        s = None
        for i in range(n):
            if occ[i]:
                if s is None:
                    s = i
            elif s is not None:
                runs.append((s, i - 1))
                s = None
        if s is not None:
            runs.append((s, n - 1))
        if len(runs) <= 1:
            return lo, hi
        total = cnt.sum()
        mass, a, b = max(((cnt[x:y + 1].sum(), x, y) for x, y in runs), key=lambda t: t[0])
        if mass < total * mass_min:              # 主块不够占优，别切
            return lo, hi
        return lo + a, lo + b

    y0, y1 = main_run(ys)
    sel = (ys >= y0) & (ys <= y1)
    xs, ys = xs[sel], ys[sel]
    if xs.size < 100:
        return xs, ys
    x0, x1 = main_run(xs)
    sel = (xs >= x0) & (xs <= x1)
    return xs[sel], ys[sel]


def _expand_quad_to_paper(bgr, quad, bright_frac=0.72, min_band=5):
    """
    把「印刷纹理」四角外扩到纸边 —— 有白边的票面靠这一步才不会被切掉白边。

    纹理只存在于印刷图案上，白边没有高频，所以纹理拟合出的四角天然缩在图案边缘。
    这里对每条边沿外法线取灰度剖面（整条边 17 个采样点取中位数，局部花纹被压掉），
    然后在剖面上找「最外侧那段够厚的亮带」——亮带就是纸（白边），亮带外侧即纸边。
    印花→白边的跳变虽然也很亮，但它外面紧跟着还是同一个亮带，会被并进同一段里，
    不会被误当成纸边（这正是只找「最强跳变」时会切掉白边的原因）。
    位移就是整条边的平移，方向不变；纸本来就压到图案边时找不到外侧亮带，等于不动。
    """
    H, W = bgr.shape[:2]
    gray = cv2.GaussianBlur(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), (5, 5), 0).astype(np.float32)
    c0 = quad.mean(axis=0)
    lines = []
    for k in range(4):
        a, b = quad[k], quad[(k + 1) % 4]
        v = b - a
        L = float(np.hypot(*v))
        if L < 12:
            return quad
        n = np.array([-v[1], v[0]]) / L
        if np.dot(n, (a + b) / 2.0 - c0) < 0:
            n = -n                              # 指离票面中心的外法线
        D = int(np.clip(0.08 * min(W, H), 14, 0.25 * L))
        rows = []
        for t in np.linspace(0.10, 0.90, 17):
            p = a + v * t
            pr = np.full(D + 1, np.nan, np.float32)
            for d in range(D + 1):
                q = _bilinear(gray, p[0] + n[0] * d, p[1] + n[1] * d)
                if q is not None:
                    pr[d] = q
            if np.isnan(pr[:6]).any():
                continue
            rows.append(pr)
        if len(rows) < 6:
            lines.append(None)
            continue
        lv = np.nanmedian(np.vstack(rows), axis=0)
        lv = np.nan_to_num(lv, nan=-1.0)
        peak = float(lv.max())
        if peak < lv[0] + 20:            # 图案外面没有比图案更亮的纸，谈不上白边
            lines.append(None)
            continue
        bright = lv >= bright_frac * peak
        shift = 0.0
        d = D
        while d >= 0:
            if bright[d]:
                e = d
                while d >= 0 and bright[d]:
                    d -= 1
                if e >= D:
                    break                # 亮带一直延伸出去：分辨不出纸边，宁可不动
                if e - d >= min_band:    # 够厚的一段亮带 → 它就是白边
                    shift = float(e + 1)
                    break
            else:
                d -= 1
        if shift < 1.0:
            lines.append(None)
            continue
        a2 = a + n * shift
        vx, vy = v                           # 方向不变，只平移
        L2 = float(np.hypot(vx, vy))
        lines.append((float(a2[0]), float(a2[1]), float(vx / L2), float(vy / L2)))

    new = []
    for k in range(4):
        l1, l2 = lines[(k - 1) % 4], lines[k]
        if l1 is None or l2 is None:
            return quad                          # 邻边缺失时无法求交，整块放弃
        p = _line_intersect(l1, l2)
        if p is None:
            return quad
        new.append(p)
    return np.array(new, np.float64)


def _quad_sane(quad, ratio_hi=1.18):
    """
    近正面拍摄时对边长度差不会太大；差异过大说明拟合被污染成梯形了。
    """
    def L(a, b):
        return float(np.hypot(*(quad[b] - quad[a])))
    for a, b in ((L(0, 1), L(3, 2)), (L(0, 3), L(1, 2))):
        if max(a, b) > max(1e-6, min(a, b)) * ratio_hi:
            return False
    return True


def find_note_quad(bgr):
    """
    票面四角（原图坐标，顺序 tl, tr, br, bl）。找不到返回 None。

    做法：先用「印刷纹理块」定出票面大概在哪，取该块的全部纹理点，
    拟合四条边 → 交点即四角。透视拍摄（梯形）也能贴住。
    最后把四角外扩到纸边（白边票面必须有这一步）。
    """
    H, W = bgr.shape[:2]
    bbox = _note_blob_box(bgr)
    if bbox is None or (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) < W * H * 0.03:
        bbox = _bright_bbox(bgr)
    if bbox is None:
        return None
    x1, y1 = max(0, int(bbox[0])), max(0, int(bbox[1]))
    x2, y2 = min(W, int(bbox[2])), min(H, int(bbox[3]))
    if (x2 - x1) * (y2 - y1) > W * H * 0.95:
        return None                        # 裸票：本身就没多余内容
    roi = bgr[y1:y2, x1:x2]
    tp = _texture_points(roi, min_frac=0.04)
    if tp is None:
        return None
    xs, ys = tp
    xs = xs + x1
    ys = ys + y1
    cands = []
    for px, py in ((xs, ys), _core_points(xs, ys)):
        q = _quad_from_points(np.stack([px, py], axis=1))
        if q is not None and _quad_ok(q, W, H):
            cands.append(q)
    if not cands:
        return None
    if len(cands) == 1:
        quad = cands[0]
    else:
        # 两个候选：一个用全部纹理点，一个去掉连着的壳子噪点带。
        # 先排除被污染成梯形的，再取面积大的（切过的那份只会更小，不是真纸边）。
        sane = [q for q in cands if _quad_sane(q)]
        pool = sane if sane else cands
        area = lambda q: abs(cv2.contourArea(q.astype(np.float32)))
        quad = max(pool, key=area)
    grown = _expand_quad_to_paper(bgr, quad)
    if grown is not None and _quad_ok(grown, W, H):
        return grown
    return quad


def _quad_target(quad):
    """四角 → 目标矩形（保持长宽比，取对边较大值）"""
    def dist(a, b):
        return float(np.hypot(b[0] - a[0], b[1] - a[1]))
    w = max(dist(quad[0], quad[1]), dist(quad[3], quad[2]))
    h = max(dist(quad[0], quad[3]), dist(quad[1], quad[2]))
    return np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32), int(round(w)), int(round(h))


def note_view(bgr, rect=None):
    """
    透视校正 + 裁切。返回：
      img    —— 摆正后的票面
      quad   —— 原图里的四角（找不到票面时为 None）
      H      —— 3x3 单应（原图 → 摆正图）
      H_inv  —— 反过来
      rect   —— 四角的最小外接旋转矩形（兼容旧接口，用于显示/角度）
      angle  —— 上边相对水平的倾角（度，屏幕顺时针为正）
    兜底：找不到票面时 img 为整图。
    """
    if rect is not None:                   # 旧接口：显式给旋转矩形
        H, W = bgr.shape[:2]
        M = cv2.getRotationMatrix2D((rect['cx'], rect['cy']), rect['a'], 1.0)
        rot = cv2.warpAffine(bgr, M, (W, H), flags=cv2.INTER_CUBIC,
                             borderMode=cv2.BORDER_REPLICATE)
        x0 = max(0, int(round(rect['cx'] - rect['w'] / 2)))
        y0 = max(0, int(round(rect['cy'] - rect['h'] / 2)))
        crop = rot[y0:y0 + int(round(rect['h'])), x0:x0 + int(round(rect['w']))]
        if crop.size == 0:
            return {'img': bgr, 'quad': None, 'rect': None, 'H': None, 'H_inv': None,
                    'M': M, 'M_inv': cv2.invertAffineTransform(M), 'x0': x0, 'y0': y0,
                    'angle': rect['a']}
        return {'img': crop, 'quad': None, 'rect': rect, 'H': None, 'H_inv': None,
                'M': M, 'M_inv': cv2.invertAffineTransform(M), 'x0': x0, 'y0': y0,
                'angle': rect['a']}

    quad = find_note_quad(bgr)
    if quad is None:
        # 退化：整图
        H, W = bgr.shape[:2]
        (cx, cy), (rw, rh), ang = cv2.minAreaRect(
            np.array([[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]], np.float32))
        return {'img': bgr, 'quad': None, 'H': None, 'H_inv': None,
                'rect': None, 'M': None, 'M_inv': None, 'x0': 0, 'y0': 0, 'angle': 0.0}

    dst, w, h = _quad_target(quad)
    Hm = cv2.getPerspectiveTransform(quad.astype(np.float32), dst)
    img = cv2.warpPerspective(bgr, Hm, (max(1, w), max(1, h)),
                              flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    (cx, cy), (rw, rh), ang = cv2.minAreaRect(quad.astype(np.float32))
    top = quad[1] - quad[0]
    angle = float(np.degrees(np.arctan2(top[1], top[0])))
    while angle <= -90:
        angle += 180
    while angle > 90:
        angle -= 180
    return {'img': img, 'quad': quad, 'H': Hm, 'H_inv': np.linalg.inv(Hm),
            'rect': {'cx': float(cx), 'cy': float(cy), 'w': float(rw), 'h': float(rh),
                     'a': float(ang)},
            'M': None, 'M_inv': None, 'x0': 0, 'y0': 0, 'angle': angle}


def map_box_back(view, box):
    """
    把「摆正图」里的轴对齐框映射回原图，返回旋转矩形 {cx, cy, w, h, a}（a 为屏幕顺时针角度）。
    透视校正过就按单应映射，否则退回仿射/轴对齐。
    """
    x1, y1, x2, y2 = box
    if view.get('H_inv') is not None:
        Hi = np.asarray(view['H_inv'])
        src = np.array([[x1, y1, 1.0], [x2, y1, 1.0],
                        [x2, y2, 1.0], [x1, y2, 1.0]], np.float64)
        p = src @ Hi.T
        o = p[:, :2] / p[:, 2:3]
    elif view.get('rect') and view.get('M_inv') is not None:
        pts = np.array([[x1 + view['x0'], y1 + view['y0']],
                        [x2 + view['x0'], y1 + view['y0']],
                        [x2 + view['x0'], y2 + view['y0']],
                        [x1 + view['x0'], y2 + view['y0']]], dtype=np.float64)
        Mi = view['M_inv']
        o = np.stack([Mi[0, 0] * pts[:, 0] + Mi[0, 1] * pts[:, 1] + Mi[0, 2],
                      Mi[1, 0] * pts[:, 0] + Mi[1, 1] * pts[:, 1] + Mi[1, 2]], axis=1)
    else:
        return {'cx': (x1 + x2) / 2.0, 'cy': (y1 + y2) / 2.0,
                'w': float(x2 - x1), 'h': float(y2 - y1), 'a': 0.0}
    top = o[1] - o[0]
    ang = float(np.degrees(np.arctan2(top[1], top[0])))
    while ang <= -90:
        ang += 180
    while ang > 90:
        ang -= 180
    w = float(np.hypot(top[0], top[1]))
    side = o[3] - o[0]
    h = float(np.hypot(side[0], side[1]))
    cx = float(o[:, 0].mean())
    cy = float(o[:, 1].mean())
    return {'cx': cx, 'cy': cy, 'w': w, 'h': h, 'a': ang}


def rect_bbox(r):
    """旋转矩形 → 轴对齐外接框（旧接口用）"""
    if not r:
        return None
    return [r['cx'] - r['w'] / 2, r['cy'] - r['h'] / 2,
            r['cx'] + r['w'] / 2, r['cy'] + r['h'] / 2]


def _texture_points(roi, min_frac=0.10):
    """
    纸面上的「印刷纹理」点（对颜色不敏感）。

    做法：灰度减去 9×9 均值得到高频分量，超过自适应阈值即为纹理。
    满版纯色（粉色港币）、空白塑料壳、标签条底纸的高频都很弱，只有雕版印刷
    的花纹/边框/文字会亮起来 —— 于是纹理范围 ≈ 纸面范围。
    """
    g = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    base = cv2.blur(g, (9, 9))
    hp = cv2.absdiff(g, base)
    t = max(float(np.percentile(hp, 88)), 8.0)
    m = (hp > t).astype(np.uint8) * 255
    k = max(3, int(roi.shape[1] * 0.012)) | 1
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE,
                         cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n < 2:
        return None
    i = max(range(1, n), key=lambda j: stats[j][4])
    if stats[i][4] < roi.shape[0] * roi.shape[1] * min_frac:
        return None
    ys, xs = np.where(lab == i)
    if xs.size > 400000:
        step = max(1, xs.size // 400000)
        xs, ys = xs[::step], ys[::step]
    return xs.astype(np.float64), ys.astype(np.float64)


def _edge_points(roi, max_side=900, keep=25000):
    """梯度强的点，用于角度扫描（会先降采样，够用）"""
    g = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    s = min(1.0, max_side / float(max(h, w)))
    if s < 1.0:
        g = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    g = cv2.GaussianBlur(g, (3, 3), 0)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    mag = cv2.magnitude(gx, gy)
    thr = max(float(np.percentile(mag, 92)), 1e-6)
    ys, xs = np.where(mag > thr)
    if xs.size > keep:
        idx = np.linspace(0, xs.size - 1, keep).astype(np.int64)
        xs, ys = xs[idx], ys[idx]
    return xs.astype(np.float64), ys.astype(np.float64)


def _proj_score(xs, ys, deg):
    """把点按 deg 旋转后，统计 x/y 投影的集中度（越大越"横平竖直"）"""
    r = np.radians(deg)
    c, s = np.cos(r), np.sin(r)
    u = xs * c + ys * s
    v = -xs * s + ys * c
    hu = np.bincount((u - u.min()).astype(np.int64), minlength=int(u.max() - u.min()) + 2)
    hv = np.bincount((v - v.min()).astype(np.int64), minlength=int(v.max() - v.min()) + 2)
    return float((hu.astype(np.float64) ** 2).sum() + (hv.astype(np.float64) ** 2).sum())


def _sweep_tilt(xs, ys, span=8.0, step=0.25, fine_span=0.35, fine_step=0.05):
    """
    角度扫描：让边缘点的 x/y 投影最集中（=票面边框最横平竖直）的那个角度。
    比「对色块求最小外接矩形」稳得多：满版纯色、光照不均都不会骗到它。
    """
    if xs.size < 50:
        return 0.0
    best, ba = -1.0, 0.0
    for d in np.arange(-span, span + 1e-9, step):
        sc = _proj_score(xs, ys, d)
        if sc > best:
            best, ba = sc, float(d)
    best2, ba2 = -1.0, ba
    for d in np.arange(ba - fine_span, ba + fine_span + 1e-9, fine_step):
        sc = _proj_score(xs, ys, d)
        if sc > best2:
            best2, ba2 = sc, float(d)
    return ba2


def _texture_mask(gray, k_frac=0.012, pct=88, min_thr=8.0):
    """印刷纹理（高频）二值掩膜：灰度减去 9×9 均值。"""
    base = cv2.blur(gray, (9, 9))
    hp = cv2.absdiff(gray, base)
    t = max(float(np.percentile(hp, pct)), min_thr)
    m = (hp > t).astype(np.uint8) * 255
    k = max(3, int(gray.shape[1] * k_frac)) | 1
    return cv2.morphologyEx(m, cv2.MORPH_CLOSE,
                            cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))


def _note_blob_box(bgr, max_side=1000, min_frac=0.04, fill_min=0.55, ar_max=3.6):
    """
    只看「印刷纹理」，直接找票面 —— 不假设票面比背景亮。

    评级壳的塑料边有浮雕花纹，也是纹理，但它是一条空心环：环的外接框里
    只有一小部分是纹理（填充率低）；票面是实心矩形（填充率高）。
    所以按 面积 × 填充率² 打分，取最高的一块。找不到返回 None。
    """
    H, W = bgr.shape[:2]
    s = min(1.0, max_side / float(max(H, W)))
    if s < 1.0:
        g = cv2.resize(bgr, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        g = cv2.cvtColor(g, cv2.COLOR_BGR2GRAY)
    else:
        g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    m = _texture_mask(g)
    n, _, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    best, best_sc = None, 0.0
    for i in range(1, n):
        x, y, bw, bh, area = (int(v) for v in stats[i])
        if area < w * h * min_frac or bw < 24 or bh < 24:
            continue
        if max(bw, bh) / float(min(bw, bh)) > ar_max:
            continue
        fill = area / float(bw * bh)
        if fill < fill_min:
            continue
        sc = area * fill * fill
        if sc > best_sc:
            best_sc, best = sc, (x, y, x + bw, y + bh)
    if best is None:
        return None
    k = 1.0 / s
    x1, y1, x2, y2 = [int(round(v * k)) for v in best]
    return (max(0, x1), max(0, y1), min(W, x2), min(H, y2))


def _bright_bbox(bgr):
    """旧版亮块逻辑：票面/标签条都比外壳亮时的兜底。"""
    H, W = bgr.shape[:2]
    comps = _bright_components(bgr)
    if not comps:
        return None
    notes = [b for r, b in comps if _is_note(b, W, H)]
    strips = [b for r, b in comps if _is_strip(b, W, H)]
    if notes and (notes[0][2] - notes[0][0]) * (notes[0][3] - notes[0][1]) >= W * H * 0.12:
        return _merge_aligned(notes[0], notes[1:], W, H)
    if strips:
        x1, y1, x2, y2 = 0, 0, W, H
        for bx1, by1, bx2, by2 in strips:
            bw, bh = bx2 - bx1, by2 - by1
            if bw >= bh:
                if (by1 + by2) / 2 < H / 2:
                    y1 = max(y1, by2)
                else:
                    y2 = min(y2, by1)
            else:
                if (bx1 + bx2) / 2 < W / 2:
                    x1 = max(x1, bx2)
                else:
                    x2 = min(x2, bx1)
        if x2 - x1 > W * 0.3 and y2 - y1 > H * 0.3:
            return (x1, y1, x2, y2)
    return None


def find_note_rect(bgr):
    """
    票面旋转矩形 {cx, cy, w, h, a}（a 为屏幕顺时针倾斜角，找不到可信票面返回 None）。

    三步：
      1. 印刷纹理块定位「票面大概在哪」（ROI）：实心、高填充率的那块；
         纹理不够可靠时退回旧的亮块逻辑
      2. ROI 内用边缘点做角度扫描，得到高精度倾斜角
      3. 用印刷纹理点在该角度下标定纸面的紧致范围
    """
    H, W = bgr.shape[:2]
    bbox = _note_blob_box(bgr)
    if bbox is None or (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) < W * H * 0.03:
        bbox = _bright_bbox(bgr)
    if bbox is None:
        return None
    x1, y1 = max(0, int(bbox[0])), max(0, int(bbox[1]))
    x2, y2 = min(W, int(bbox[2])), min(H, int(bbox[3]))
    if (x2 - x1) * (y2 - y1) > W * H * 0.90:
        return None                       # 几乎覆盖全图：裸票，不用裁
    roi = bgr[y1:y2, x1:x2]

    exs, eys = _edge_points(roi)
    a = _sweep_tilt(exs, eys)

    tp = _texture_points(roi)
    if tp is None:
        # 纹理太稀（空白票/曝光过度）：退回亮块外形
        r = cv2.minAreaRect(np.array([[[0, 0]], [[roi.shape[1] - 1, 0]],
                                      [[roi.shape[1] - 1, roi.shape[0] - 1]],
                                      [[0, roi.shape[0] - 1]]], dtype=np.int32))
        (cx, cy), (rw, rh), _ = r
        w, h = max(rw, rh), min(rw, rh)
        if roi.shape[0] > roi.shape[1]:
            w, h = min(rw, rh), max(rw, rh)
    else:
        px, py = tp
        rad = np.radians(a)
        c, s = np.cos(rad), np.sin(rad)
        u = px * c + py * s
        v = -px * s + py * c
        u1, u2 = np.percentile(u, [0.3, 99.7])
        v1, v2 = np.percentile(v, [0.3, 99.7])
        cx, cy = (u1 + u2) / 2 * c - (v1 + v2) / 2 * s, (u1 + u2) / 2 * s + (v1 + v2) / 2 * c
        w, h = (u2 - u1) * 1.02, (v2 - v1) * 1.02     # 印刷区比纸面小一圈

    out = {'cx': float(cx + x1), 'cy': float(cy + y1), 'w': float(w), 'h': float(h),
           'a': float(a)}
    out['w'] = min(out['w'], float(W))
    out['h'] = min(out['h'], float(H))
    out['cx'] = min(max(out['cx'], out['w'] / 2), W - out['w'] / 2)
    out['cy'] = min(max(out['cy'], out['h'] / 2), H - out['h'] / 2)
    return out


def crop_note(path, out_path=None):
    """
    读取图片并裁出纸币区域。
    返回 (bbox, 是否未真正裁切, 输出路径)
    """
    data = np.fromfile(str(path), dtype=np.uint8)      # 兼容中文路径
    bgr = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if bgr is None:
        return None, True, None
    h, w = bgr.shape[:2]

    bbox = list(find_note_bbox(bgr))
    no_crop = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) > w * h * 0.90
    if no_crop:
        # 几乎覆盖全图 → 本身已是裸票，不裁
        bbox = [0, 0, w, h]

    x1, y1, x2, y2 = bbox
    cropped = bgr[y1:y2, x1:x2]

    if out_path:
        out_path = Path(out_path)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        ext = out_path.suffix or '.jpg'
        ok, buf = cv2.imencode(ext, cropped, [int(cv2.IMWRITE_JPEG_QUALITY), 95])
        if ok:
            buf.tofile(str(out_path))
    return bbox, no_crop, out_path


def make_viz(src_bgr, bbox, out_path, max_w=520):
    """左边原图（画红框），右边裁切结果，拼成一张对比图。"""
    x1, y1, x2, y2 = bbox
    left = src_bgr.copy()
    cv2.rectangle(left, (x1, y1), (x2, y2), (0, 0, 255), max(2, left.shape[1] // 400))
    right = src_bgr[y1:y2, x1:x2]

    def fit(im):
        hh, ww = im.shape[:2]
        s = max_w / float(ww)
        return cv2.resize(im, (max_w, int(hh * s)))

    L, R = fit(left), fit(right)
    H = max(L.shape[0], R.shape[0])
    canvas = np.full((H, max_w * 2 + 12, 3), 255, np.uint8)
    canvas[:L.shape[0], :max_w] = L
    canvas[:R.shape[0], max_w + 12:] = R
    ok, buf = cv2.imencode('.jpg', canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    if ok:
        Path(out_path).parent.mkdir(parents=True, exist_ok=True)
        buf.tofile(str(Path(out_path)))


def pick_samples(per_cat=1):
    meta = json.loads(META_PATH.read_text(encoding='utf-8'))
    seen, out = {}, []
    for r in meta:
        f = r.get('dataFile')
        if not f:
            continue
        if seen.get(f, 0) >= per_cat:
            continue
        p = r.get('img1_local')
        if not p:
            continue
        abs_p = Path(p) if Path(p).is_absolute() else (ROOT / p)
        if abs_p.exists():
            out.append((f, abs_p))
            seen[f] = seen.get(f, 0) + 1
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sample', type=int, default=0, help='每个来源文件抽 N 张')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--images', default='')
    ap.add_argument('--out', default=str(ROOT / 'data' / 'note_crops'))
    ap.add_argument('--viz', action='store_true')
    args = ap.parse_args()

    out_dir = Path(args.out)
    viz_dir = out_dir / '_preview'

    jobs = []
    if args.images:
        for p in args.images.split(','):
            p = p.strip()
            if p:
                jobs.append((Path(p).stem, Path(p)))
    if args.sample:
        jobs += pick_samples(args.sample)
    if args.limit:
        jobs = jobs[:args.limit]
    if not jobs:
        jobs = pick_samples(1)

    print(f'待处理 {len(jobs)} 张')
    cropped = 0
    whole = []
    for name, p in jobs:
        data = np.fromfile(str(p), dtype=np.uint8)
        bgr = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if bgr is None:
            print(f'  [SKIP] 读不了: {p}')
            continue
        h, w = bgr.shape[:2]
        bbox, no_crop, _ = crop_note(p, out_dir / f'{name}.jpg')
        x1, y1, x2, y2 = bbox
        ratio = (x2 - x1) * (y2 - y1) / float(w * h)
        if no_crop:
            whole.append(name)
        else:
            cropped += 1
        if args.viz:
            make_viz(bgr, bbox, viz_dir / f'{name}.jpg')
        print(f'  {name}: {w}x{h} -> 区域({x1},{y1})-({x2},{y2}) '
              f'占图 {ratio*100:.0f}%{"  [整图]" if no_crop else ""}')

    print()
    print(f'✅ 裁出票面 {cropped} 张 / 整图保留 {len(whole)} 张')
    if whole:
        print(f'   整图: {whole[:6]}')
    if args.viz:
        print(f'对比图: {viz_dir}')


if __name__ == '__main__':
    main()
