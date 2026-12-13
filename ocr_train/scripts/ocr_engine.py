# -*- coding: utf-8 -*-
"""
ocr_engine.py —— PaddleOCR 调用适配层

PaddleOCR 2.x 和 3.x 的 API 差异很大：
  2.x:  ocr.ocr(img, det=True, rec=True, cls=False)
        → [[ [box, (text, conf)], ... ]]
        PaddleOCR(use_angle_cls=..., show_log=..., lang='ch')
  3.x:  ocr.predict(img)
        → [Result(dict-like), ...]，含 rec_text / rec_score / rec_polys
        PaddleOCR(lang='ch', use_textline_orientation=...)
        不再接受 show_log / use_angle_cls / det / rec 参数

本模块统一两套 API，对外只暴露三个函数：
  is_available()            → bool
  get_engine()              → 单例引擎（失败返回 None）
  run_ocr(path, mode)       → [{'text','conf','box'}]，mode='all'|'det'|'rec'
"""

import logging
import os
import sys
import traceback

# Paddle 的日志很吵（C++ glog + paddlex logger），先压掉
os.environ.setdefault('GLOG_minloglevel', '3')
os.environ.setdefault('FLAGS_minloglevel', '3')
logging.getLogger('paddlex').setLevel(logging.ERROR)
logging.getLogger('paddle').setLevel(logging.ERROR)

_engine = None
_engine_error = None
_api = None          # 'v2' | 'v3'
_tried = False


def _detect_api():
    """判断装的是 PaddleOCR 2.x 还是 3.x。"""
    try:
        import paddleocr
    except ImportError as e:
        return None, f'paddleocr 未安装: {e}'

    version = getattr(paddleocr, '__version__', '0.0.0')
    try:
        major = int(str(version).split('.')[0])
    except (ValueError, IndexError):
        major = 2
    return ('v3' if major >= 3 else 'v2'), version


def is_available() -> bool:
    global _tried, _api, _engine_error
    if not _tried:
        _api, _engine_error = _detect_api()
        _tried = True
    return _api is not None


def api_version():
    return _api


def get_engine():
    """初始化并缓存引擎。失败时把错误信息存在 _engine_error，返回 None。"""
    global _engine, _engine_error

    if _engine is not None:
        return _engine
    if not is_available():
        return None

    try:
        from paddleocr import PaddleOCR
    except ImportError as e:
        _engine_error = f'import 失败: {e}'
        return None

    try:
        if _api == 'v3':
            # 3.x：必须关掉文档矫正/方向分类。
            # 开启时检测框坐标属于「矫正后」图像坐标系，与原图有整体平移，
            # 会导致冠号方框严重偏移（实测同一行可漂移 200+ 像素）。
            try:
                _engine = PaddleOCR(lang='ch',
                                    use_doc_orientation_classify=False,
                                    use_doc_unwarping=False,
                                    # 竖排冠号（冬奥钞一类）靠它才认得出来；
                                    # 它只旋转送进识别模型的裁图，不动检测框坐标
                                    use_textline_orientation=True)
            except TypeError:
                _engine = PaddleOCR(lang='ch')
        else:
            # 2.x：显式关掉不需要的分支，减少资源占用
            _engine = PaddleOCR(use_angle_cls=False, lang='ch', show_log=False)
        return _engine
    except Exception as e:
        _engine_error = f'{type(e).__name__}: {e}'
        traceback.print_exc(file=sys.stderr)
        return None


def get_error():
    return _engine_error


def _normalize_v3_result(results):
    """把 3.x 的 Result 对象转成统一的 [{'text','conf','box'}]。"""
    out = []
    for res in results or []:
        # 3.x 的 Result 支持 dict 式访问，也可能有 .json 属性
        try:
            data = res if isinstance(res, dict) else getattr(res, 'json', None)
        except Exception:
            data = None

        if data is None:
            continue

        # Result 的结构通常是 {'res': {'rec_texts': [...], 'rec_scores': [...], 'rec_polys': [...]}}
        payload = data.get('res', data) if isinstance(data, dict) else {}

        texts = payload.get('rec_texts') or []
        scores = payload.get('rec_scores') or []
        polys = payload.get('rec_polys') or payload.get('dt_polys') or []

        for i, text in enumerate(texts):
            conf = float(scores[i]) if i < len(scores) else 0.0
            box = polys[i] if i < len(polys) else None
            out.append({'text': text, 'conf': conf, 'box': _box_to_bbox(box)})
    return out


def _box_to_bbox(box):
    """多边形/数组 → [x1, y1, x2, y2]"""
    if box is None:
        return None
    try:
        pts = list(box)
        xs = [float(p[0]) for p in pts]
        ys = [float(p[1]) for p in pts]
        return [int(min(xs)), int(min(ys)), int(max(xs)), int(max(ys))]
    except Exception:
        return None


def _normalize_v2_result(results):
    """2.x: [[ [box, (text, conf)], ... ]]"""
    out = []
    if not results or not results[0]:
        return out
    for item in results[0]:
        try:
            box = item[0]
            text = item[1][0]
            conf = float(item[1][1])
        except (IndexError, TypeError):
            continue
        out.append({'text': text, 'conf': conf, 'box': _box_to_bbox(box)})
    return out


def run_ocr(img_path, mode='all'):
    """
    跑一次 OCR。
      mode='all' → 检测 + 识别
      mode='det' → 只检测（text 为空，只给 box）
      mode='rec' → 只识别（假设整图是一个文本行）
    返回 (list, error_msg)
    """
    engine = get_engine()
    if engine is None:
        return [], get_error() or 'OCR 引擎不可用'

    try:
        if _api == 'v3':
            results = engine.predict(img_path)
            items = _normalize_v3_result(results)
            if mode == 'det':
                for it in items:
                    it['text'] = ''
                    it['conf'] = 0.0
            return items, None

        # 2.x
        kwargs = dict(det=(mode in ('all', 'det')),
                      rec=(mode in ('all', 'rec')),
                      cls=False)
        results = engine.ocr(img_path, **kwargs)
        items = _normalize_v2_result(results) if mode != 'rec' else None

        if mode == 'rec':
            # 2.x 的 rec-only 返回是 [[(text, conf)]]
            out = []
            if results and results[0]:
                for line in results[0]:
                    try:
                        out.append({'text': line[0], 'conf': float(line[1]), 'box': None})
                    except (IndexError, TypeError):
                        continue
            return out, None

        return items or [], None

    except Exception as e:
        msg = f'{type(e).__name__}: {e}'
        traceback.print_exc(file=sys.stderr)
        return [], msg


def run_det_only(img_path):
    """只做检测，不识别。返回 (boxes, error)。用于切图。"""
    items, err = run_ocr(img_path, mode='det')
    if err:
        return [], err
    return [it['box'] for it in items if it.get('box')], None
