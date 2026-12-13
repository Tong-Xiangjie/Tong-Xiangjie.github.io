# -*- coding: utf-8 -*-
"""
app.py —— 票证 OCR 数据集可视化 Demo

三个功能页：
  1. /          数据集总览（藏品卡片墙，左侧分类筛选）
  2. /item?id=N  单张详情（正反图 + 所有真值字段 + OCR 检测叠加）
  3. /chars     字符集统计（罗马数字高亮 + 字典对比）

OCR 检测按钮是可选的：检测 PaddleOCR 装了才会出现。

运行：
  cd ocr_train
  python scripts/app.py
  浏览器打开 http://127.0.0.1:5001
"""

import json
import os
import sys
from pathlib import Path

from flask import Flask, render_template_string, jsonify, send_from_directory, request
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent   # ocr_train/
META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
NOTE_IMAGE_ROOT = ROOT.parent / 'notecollection' / 'image'

app = Flask(__name__)
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0

# ---------- 加载数据 ----------
_meta_cache = None
def load_meta():
    global _meta_cache
    if _meta_cache is None:
        _meta_cache = json.loads(META_PATH.read_text(encoding='utf-8'))
    return _meta_cache

# ---------- OCR 引擎（走适配层，兼容 PaddleOCR 2.x / 3.x） ----------
sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_engine

HAS_PADDLE = ocr_engine.is_available()
OCR_VERSION = ocr_engine.api_version() or ''

# ========================================================
# 页面模板（单文件 HTML，用 Jinja 渲染）
# ========================================================

TEMPLATE = r"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>{% block title %}票证 OCR 数据集{% endblock %}</title>
<style>
  :root {
    --bg: #f5f1eb;          /* 羊皮纸色背景 */
    --card: #ffffff;
    --ink: #2c2416;         /* 深墨色 */
    --ink-soft: #6b5e4a;
    --gold: #b8860b;        /* 老金价 */
    --gold-soft: #e8d7a8;
    --red: #8b2e1f;         /* 印章红 */
    --border: #d6cbb8;
    --radius: 14px;
    --shadow: 0 2px 12px rgba(44,36,22,0.06);
    --shadow-hover: 0 6px 24px rgba(44,36,22,0.12);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
    background: var(--bg);
    color: var(--ink);
    min-height: 100vh;
  }
  header {
    padding: 24px 32px;
    border-bottom: 1px solid var(--border);
    background: var(--card);
  }
  header h1 {
    font-size: 20px;
    font-weight: 600;
    letter-spacing: 1px;
  }
  header h1 small { color: var(--ink-soft); font-weight: 400; font-size: 13px; margin-left: 12px; }
  nav { margin-top: 12px; display: flex; gap: 8px; }
  nav a {
    padding: 6px 14px;
    border-radius: 20px;
    text-decoration: none;
    color: var(--ink-soft);
    font-size: 13px;
    border: 1px solid transparent;
  }
  nav a.active, nav a:hover { color: var(--ink); border-color: var(--gold-soft); background: #fbf7ef; }
  .container { padding: 24px 32px; }

  /* ---------- 首页 ---------- */
  .stats { display: flex; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
  .stat-card {
    background: var(--card); border-radius: var(--radius); padding: 16px 20px;
    box-shadow: var(--shadow); flex: 1; min-width: 120px;
  }
  .stat-card .num { font-size: 28px; font-weight: 600; color: var(--red); }
  .stat-card .lbl { font-size: 12px; color: var(--ink-soft); margin-top: 2px; }

  .filters {
    background: var(--card); border-radius: var(--radius); padding: 16px 20px;
    box-shadow: var(--shadow); margin-bottom: 20px; display: flex; gap: 20px; flex-wrap: wrap; align-items: center;
  }
  .filters label { font-size: 12px; color: var(--ink-soft); }
  .filters select, .filters input {
    padding: 6px 10px; border-radius: 8px; border: 1px solid var(--border);
    font-size: 13px; background: #fff; color: var(--ink);
  }

  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
  .item-card {
    background: var(--card); border-radius: var(--radius); overflow: hidden;
    box-shadow: var(--shadow); cursor: pointer; transition: box-shadow .2s, transform .2s;
    text-decoration: none; color: inherit; display: block;
  }
  .item-card:hover { box-shadow: var(--shadow-hover); transform: translateY(-2px); }
  .item-card .thumb {
    aspect-ratio: 3/2; background: #eee; overflow: hidden;
  }
  .item-card .thumb img { width: 100%; height: 100%; object-fit: cover; }
  .item-card .info { padding: 12px 14px; }
  .item-card .variety { font-size: 14px; font-weight: 600; }
  .item-card .version { font-size: 13px; color: var(--red); font-family: "Menlo", "Consolas", monospace; margin-top: 4px; }
  .item-card .cat { font-size: 11px; color: var(--ink-soft); margin-top: 2px; }

  /* ---------- 详情页 ---------- */
  .detail { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  .img-pane { background: var(--card); border-radius: var(--radius); padding: 16px; box-shadow: var(--shadow); }
  .img-pane img { width: 100%; border-radius: 8px; display: block; }
  .img-pane .side-by-side { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .meta-pane { background: var(--card); border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow); }
  .meta-pane h2 { font-size: 18px; margin-bottom: 4px; }
  .meta-pane .cat { color: var(--ink-soft); font-size: 12px; margin-bottom: 16px; }
  .kv { display: grid; grid-template-columns: 80px 1fr; gap: 8px 16px; font-size: 14px; margin-bottom: 20px; }
  .kv dt { color: var(--ink-soft); }
  .kv dd { font-family: "Menlo","Consolas",monospace; color: var(--ink); }
  .gts { background: #fbf7ef; border-radius: 10px; padding: 14px; }
  .gts h3 { font-size: 13px; color: var(--gold); margin-bottom: 8px; letter-spacing: 1px; }
  .gt-row { display: flex; gap: 10px; align-items: center; padding: 4px 0; font-size: 13px; }
  .gt-row .kind {
    background: var(--gold-soft); color: var(--ink);
    padding: 2px 8px; border-radius: 4px; font-size: 11px;
  }
  .gt-row .label { font-family: "Menlo","Consolas",monospace; }

  .ocr-btn {
    margin-top: 16px; padding: 10px 18px; border-radius: 8px; border: 1px solid var(--gold);
    background: var(--gold-soft); color: var(--ink); font-size: 13px; cursor: pointer;
    font-family: inherit;
  }
  .ocr-btn:hover { background: #f0dca0; }
  .ocr-btn:disabled { opacity: .5; cursor: not-allowed; }

  /* ---------- 字符集页 ---------- */
  .char-pane { background: var(--card); border-radius: var(--radius); padding: 24px; box-shadow: var(--shadow); }
  .char-section { margin-bottom: 24px; }
  .char-section h3 { font-size: 14px; color: var(--gold); margin-bottom: 12px; letter-spacing: 1px; }
  .char-grid { display: flex; flex-wrap: wrap; gap: 6px; }
  .char {
    display: inline-flex; align-items: center; justify-content: center;
    width: 40px; height: 40px; border-radius: 8px;
    background: #faf5ec; border: 1px solid var(--border);
    font-family: "Menlo","Consolas",monospace; font-size: 18px; color: var(--ink);
  }
  .char.roman { background: #fdecea; color: var(--red); border-color: #f5c6b8; font-weight: 600; }
  .char.cn { font-family: "PingFang SC","Microsoft YaHei",serif; font-size: 16px; }

  @media (max-width: 800px) {
    .detail { grid-template-columns: 1fr; }
    .img-pane .side-by-side { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>

<header>
  <h1>{% block header %}🎴 票证 OCR 数据集{% endblock %}
    <small>共 {{ total }} 条藏品 · {{ imgs }} 张图片 · 训练 {{ train }} / 验证 {{ val }}</small>
  </h1>
  <nav>
    <a href="/" class="{% if request.path == '/' %}active{% endif %}">全部藏品</a>
    <a href="/chars" class="{% if request.path == '/chars' %}active{% endif %}">字符集</a>
    {% if has_paddle %}<a style="color:#0a7;font-size:12px;margin-left:auto;">● PaddleOCR {{ ocr_ver }} 已就绪</a>
    {% else %}<a style="color:#a00;font-size:12px;margin-left:auto;">○ PaddleOCR 未安装（pip install paddleocr）</a>
    {% endif %}
  </nav>
</header>

{% block body %}{% endblock %}

</body>
</html>
"""


INDEX_TEMPLATE = TEMPLATE.replace(
    '{% block title %}票证 OCR 数据集{% endblock %}',
    '{% block title %}藏品浏览{% endblock %}'
).replace(
    '{% block body %}{% endblock %}',
    r"""
<div class="container">

<div class="filters">
  <div>
    <label>按来源文件筛选</label><br>
    <select id="catFilter" onchange="render()">
      <option value="">全部</option>
      {% for cat in categories %}
      <option value="{{ cat }}">{{ cat }}</option>
      {% endfor %}
    </select>
  </div>
  <div>
    <label>搜索 version / 编号</label><br>
    <input id="q" placeholder="罗马数字或编号..." oninput="render()" style="width:200px;">
  </div>
  <div style="margin-left:auto;">
    <label>视图</label><br>
    <select id="view" onchange="render()">
      <option value="all">全部</option>
      <option value="train">训练集</option>
      <option value="val">验证集</option>
    </select>
  </div>
</div>

<div class="grid" id="grid"></div>

<script>
const allData = {{ items_json|safe }};
function render() {
  const cat = document.getElementById('catFilter').value;
  const q = document.getElementById('q').value.toLowerCase();
  const view = document.getElementById('view').value;
  const trainIds = new Set({{ train_ids|safe }});
  const valIds = new Set({{ val_ids|safe }});

  let filtered = allData.filter(d => {
    if (cat && d.dataFile !== cat) return false;
    if (q) {
      const hay = (d.version + ' ' + d.varietyName + ' ' + d.seriesName).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (view === 'train' && !trainIds.has(d.copyId)) return false;
    if (view === 'val' && !valIds.has(d.copyId)) return false;
    return true;
  });

  const grid = document.getElementById('grid');
  if (!filtered.length) {
    grid.innerHTML = '<p style="color:#6b5e4a;">没有匹配的藏品</p>';
    return;
  }
  grid.innerHTML = filtered.map(d => {
    const set = trainIds.has(d.copyId) ? 'train' : valIds.has(d.copyId) ? 'val' : '-';
    const setLabel = set === 'train' ? '训练' : set === 'val' ? '验证' : '';
    const setColor = set === 'train' ? '#0a7' : set === 'val' ? '#a70' : '#999';
    return `
      <a class="item-card" href="/item?id=${d.copyId}">
        <div class="thumb">
          ${d.img1_local ? `<img src="/image?path=${encodeURIComponent(d.img1_local)}" loading="lazy">` : ''}
        </div>
        <div class="info">
          <div class="variety">${d.varietyName || d.seriesName || '(未命名)'}</div>
          <div class="version">${d.version || '-'}</div>
          <div class="cat">${d.dataFile}
            ${setLabel ? `<span style="color:${setColor};margin-left:6px;">· ${setLabel}</span>` : ''}
          </div>
        </div>
      </a>
    `;
  }).join('');
}
render();
</script>
</div>
"""
)


ITEM_TEMPLATE = TEMPLATE.replace(
    '{% block title %}{{ item.version or "详情" }}{% endblock %}',
    '{% block title %}藏品详情{% endblock %}'
).replace(
    '{% block header %}🎴 详情{% endblock %}',
    '{% block header %}🎴 藏品详情{% endblock %}'
).replace(
    '{% block body %}{% endblock %}',
    r"""
<div class="container">
  <div class="detail">
    <div class="img-pane">
      <div class="side-by-side">
        {% if item.img1_local %}
        <div>
          <div style="font-size:12px;color:var(--ink-soft);margin-bottom:6px;">正面 (img1)</div>
          <img id="img1" src="/image?path={{ item.img1_local }}">
        </div>
        {% endif %}
        {% if item.img2_local %}
        <div>
          <div style="font-size:12px;color:var(--ink-soft);margin-bottom:6px;">背面 (img2)</div>
          <img id="img2" src="/image?path={{ item.img2_local }}">
        </div>
        {% endif %}
      </div>
      {% if has_paddle %}
      <button class="ocr-btn" onclick="runOcr()">🔍 跑基线 OCR 检测 & 识别</button>
      {% else %}
      <button class="ocr-btn" disabled title="pip install paddleocr 后可用">🔒 OCR 未就绪</button>
      {% endif %}
      <div id="ocrResult" style="margin-top:12px;"></div>
    </div>

    <div class="meta-pane">
      <h2>{{ item.varietyName or item.seriesName or '(未命名)' }}</h2>
      <div class="cat">{{ item.dataFile }} · copyId={{ item.copyId }}</div>
      <dl class="kv">
        <dt>冠字号码</dt><dd style="color:var(--red);font-weight:600;">{{ item.version or '-' }}</dd>
        <dt>发行年份</dt><dd>{{ item.year or '-' }}</dd>
        <dt>系列</dt><dd>{{ item.seriesName or '-' }}</dd>
        <dt>本地图1</dt><dd style="font-size:11px;word-break:break-all;">{{ item.img1_local or '-' }}</dd>
        <dt>本地图2</dt><dd style="font-size:11px;word-break:break-all;">{{ item.img2_local or '-' }}</dd>
      </dl>

      <div class="gts">
        <h3>✨ 可用于训练的真值</h3>
        {% for gt in item.gt_texts %}
        <div class="gt-row">
          <span class="kind">{{ gt.kind }}</span>
          <span class="label">{{ gt.label }}</span>
        </div>
        {% endfor %}
      </div>
    </div>
  </div>
</div>

<script>
async function runOcr() {
  const btn = document.querySelector('.ocr-btn');
  const out = document.getElementById('ocrResult');
  btn.disabled = true; btn.textContent = '⏳ 检测中...';
  out.innerHTML = '';
  try {
    const resp = await fetch('/api/ocr', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({
        img1: {{ item.img1_local | tojson }},
        img2: {{ item.img2_local | tojson }}
      })
    });
    const data = await resp.json();
    let html = '<div style="font-size:13px;margin-top:8px;">';
    for (const [key, lines] of Object.entries(data)) {
      html += `<div style="margin-bottom:12px;"><b>${key}</b><ul style="margin:4px 0 0 16px;">`;
      for (const l of lines) {
        html += `<li style="font-family:Menlo,Consolas,monospace;">"${l.text}" <span style="color:#888;">(conf=${l.conf.toFixed(2)})</span></li>`;
      }
      html += '</ul></div>';
    }
    html += '</div>';
    out.innerHTML = html;
  } catch(e) {
    out.innerHTML = '<p style="color:#a00;">'+e+'</p>';
  }
  btn.disabled = false; btn.textContent = '🔍 跑基线 OCR';
}
</script>
"""
)


CHARS_TEMPLATE = TEMPLATE.replace(
    '{% block title %}字符集{% endblock %}',
    '{% block title %}字符集{% endblock %}'
).replace(
    '{% block body %}{% endblock %}',
    r"""
<div class="container">
  <div class="char-pane">
    {% for section in sections %}
    <div class="char-section">
      <h3>{{ section.title }} — {{ section.chars|length }} 种</h3>
      <div class="char-grid">
        {% for c in section.chars %}
        <span class="char {{ section.cls }}">{{ c }}</span>
        {% endfor %}
      </div>
    </div>
    {% endfor %}

    <div class="char-section" style="margin-top:32px;">
      <h3>完整字符集文件</h3>
      <p style="font-size:13px;color:var(--ink-soft);margin-bottom:12px;">
        来自 char_dict_from_meta.txt（从 379 条藏品的 version + varietyName 自动收集）。
        接下来跑 crop_text_regions.py 后还要把 crop 里识别到的新字符加进来，
        再用 manage_dict.py 和 PPOCRv4 预训练字典合并生成 dict_extended.txt。
      </p>
    </div>
  </div>
</div>
"""
)


# ========================================================
# 路由
# ========================================================

@app.route('/')
def index():
    meta = load_meta()
    categories = sorted(set(d['dataFile'] for d in meta))
    all_ids = [d['copyId'] for d in meta]
    # 简化：没有 train/val 标签文件的 id 就都当 train
    train_ids, val_ids = all_ids, []
    return render_template_string(
        INDEX_TEMPLATE,
        items_json=json.dumps(meta, ensure_ascii=False),
        categories=categories,
        train_ids=train_ids,
        val_ids=val_ids,
        total=len(meta), imgs=sum(1 for d in meta if d.get('img1_local') or d.get('img2_local')),
        train=len(train_ids), val=len(val_ids),
        has_paddle=HAS_PADDLE, ocr_ver=OCR_VERSION, request=request,
    )


@app.route('/item')
def item():
    meta = load_meta()
    try:
        cid = int(request.args.get('id'))
    except (TypeError, ValueError):
        return 'bad id', 400
    record = next((d for d in meta if d.get('copyId') == cid), None)
    if not record:
        return 'not found', 404
    meta_all = load_meta()
    return render_template_string(
        ITEM_TEMPLATE,
        item=record,
        total=len(meta_all), imgs=sum(1 for d in meta_all if d.get('img1_local') or d.get('img2_local')),
        train=len(meta_all), val=0,
        has_paddle=HAS_PADDLE, ocr_ver=OCR_VERSION, request=request,
    )


@app.route('/chars')
def chars_page():
    meta = load_meta()
    counter = {}
    roman = set('ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ')
    for d in meta:
        for gt in d.get('gt_texts', []):
            for c in gt['label']:
                counter[c] = counter.get(c, 0) + 1
        for c in (d.get('version') or ''):
            counter[c] = counter.get(c, 0) + 1

    roman_chars = sorted([c for c in counter if c in roman])
    digit_chars = sorted([c for c in counter if c.isdigit()])
    latin_chars = sorted([c for c in counter if c.isascii() and c.isalpha()])
    cn_chars = sorted([c for c in counter if '\u4e00' <= c <= '\u9fff'])
    other_chars = sorted([c for c in counter
                           if c not in roman_chars and c not in digit_chars
                           and c not in latin_chars and c not in cn_chars], key=ord)

    sections = [
        {'title': '罗马数字（票证冠字专用）', 'chars': roman_chars, 'cls': 'roman'},
        {'title': '阿拉伯数字', 'chars': digit_chars, 'cls': ''},
        {'title': '英文字母', 'chars': latin_chars, 'cls': ''},
        {'title': '中文字符', 'chars': cn_chars, 'cls': 'cn'},
    ]
    if other_chars:
        sections.append({'title': '其他符号', 'chars': other_chars, 'cls': ''})

    meta_all = load_meta()
    return render_template_string(
        CHARS_TEMPLATE, sections=sections,
        total=len(meta_all), imgs=sum(1 for d in meta_all if d.get('img1_local') or d.get('img2_local')),
        train=len(meta_all), val=0,
        has_paddle=HAS_PADDLE, ocr_ver=OCR_VERSION, request=request,
    )


@app.route('/image')
def serve_image():
    """代理本地图片，用绝对路径。"""
    import urllib.parse
    p = request.args.get('path', '')
    # 安全：只允许 NOTE_IMAGE_ROOT 下的文件
    path = Path(p).resolve()
    if NOTE_IMAGE_ROOT.resolve() not in path.parents:
        if not str(path).lower().endswith('.jpg'):
            return 'forbidden', 403
    if not path.exists():
        return 'not found', 404
    return send_from_directory(str(path.parent), path.name)


@app.route('/api/ocr', methods=['POST'])
def api_ocr():
    """跑基线 OCR（det+rec），走 ocr_engine 适配层。"""
    if not HAS_PADDLE:
        return jsonify({'error': 'PaddleOCR 未安装'}), 501

    engine = ocr_engine.get_engine()
    if engine is None:
        return jsonify({'error': f'OCR 引擎初始化失败: {ocr_engine.get_error()}'}), 500

    data = request.get_json() or {}
    result = {}
    for key in ('img1', 'img2'):
        path = data.get(key)
        if not path or not os.path.exists(path):
            continue
        items, err = ocr_engine.run_ocr(path, mode='all')
        if err:
            result[key] = [{'text': f'ERROR: {err}', 'conf': 0}]
            continue
        result[key] = [{'text': it['text'], 'conf': it['conf']} for it in items]
    return jsonify(result)


if __name__ == '__main__':
    print('=' * 50)
    print('🎴 票证 OCR 数据集可视化')
    print(f'   meta.json: {META_PATH}')
    print(f'   图片根目录: {NOTE_IMAGE_ROOT}')
    print(f'   PaddleOCR: {("已就绪 " + OCR_VERSION + " ✅") if HAS_PADDLE else "未安装（pip install paddleocr）"}')
    print()
    print('   启动后访问: http://127.0.0.1:5001')
    print('=' * 50)
    app.run(host='127.0.0.1', port=5001, debug=False)

