# -*- coding: utf-8 -*-
"""
build_static_demo.py —— 生成纯静态的 demo.html（不开服务器）

把每张藏品的「票面框 + 冠号框 + 冠号文本」预先算好，内联进 HTML，
浏览器双击打开就能点。图片用相对路径引用仓库原图，裁切效果用
CSS overflow 偏移实现，不额外生成图片文件。

配色：蓝框＝票面/硬币（裁切用），红框＝冠号。

用法：python scripts/build_static_demo.py
输出：ocr_train/demo.html
"""

import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
REPO = ROOT.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import crop_coin as CC                     # noqa: E402
import crop_note as CN                     # noqa: E402
import serial_detect as SD                 # noqa: E402

META_PATH = ROOT / 'data' / 'processed' / 'meta.json'
REC_PATH = ROOT / 'data' / 'serial_dataset' / 'records.jsonl'
COIN_ROOT = REPO / 'coincollection' / 'image'
OUT = ROOT / 'demo.html'


def read(p):
    return cv2.imdecode(np.fromfile(str(p), dtype=np.uint8), cv2.IMREAD_COLOR)


def rel(p):
    return os.path.relpath(str(p), str(ROOT)).replace('\\', '/')


def verdict(norm, gt):
    if not gt:
        return '未比对（无真值）', ''
    mt = SD._match_score(norm, SD.split_expected(gt))
    if mt is None:
        return '未比对', ''
    if mt >= 1.0:
        return '与真值一致', 'ok'
    if mt >= 0.9:
        return '与真值部分一致（连体钞区间 / 真值分两段）', 'ok'
    if mt >= 0.85:
        return '差 1 个字符，需复核', 'gray'
    return '与真值不一致', 'bad'


def build_notes():
    meta = json.loads(META_PATH.read_text(encoding='utf-8'))
    recs = []
    if REC_PATH.exists():
        recs = [json.loads(l) for l in REC_PATH.read_text(encoding='utf-8').splitlines()
                if l.strip()]
    by_cid = {}
    for r in recs:
        by_cid.setdefault(str(r.get('copyId')), []).append(r)

    items = []
    for r in meta:
        cid = str(r.get('copyId'))
        imgs = []
        for k in ('img1_local', 'img2_local'):
            p = r.get(k)
            if not p:
                continue
            ap = Path(p) if Path(p).is_absolute() else (ROOT / p)
            ap = ap.resolve()
            if not ap.exists():
                continue
            bgr = read(ap)
            if bgr is None:
                continue
            h, w = bgr.shape[:2]
            x1, y1, x2, y2 = CN.find_note_bbox(bgr)
            imgs.append({'src': rel(ap), 'w': w, 'h': h,
                         'box': [int(x1), int(y1), int(x2), int(y2)], 'serials': []})
        if not imgs:
            continue

        # 把已算好的冠号结果挂回对应图片（一张票面可能有两组）
        for rec in by_cid.get(cid, []):
            name = rec.get('img') or ''
            hit = next((im for im in imgs if Path(im['src']).name == name), None)
            if hit is None:
                continue
            serials = rec.get('serials')
            if not serials:
                serials = [{'text': rec.get('text') or '', 'conf': rec.get('conf'),
                            'box': rec.get('box'), 'status': rec.get('status')}]
            for s in serials:
                if not s.get('box'):
                    continue
                txt = s.get('text') or ''
                v, cls = verdict(s.get('norm') or SD.norm_serial(txt), r.get('version'))
                hit['serials'].append({'text': txt, 'conf': s.get('conf'),
                                       'box': [int(x) for x in s['box']],
                                       'verdict': v, 'cls': cls,
                                       'status': s.get('status'),
                                       'source': s.get('source') or 'ocr'})

        items.append({'cid': cid, 'gt': r.get('version') or '',
                      'name': r.get('varietyName') or '',
                      'file': r.get('dataFile') or '', 'kind': 'note', 'imgs': imgs})
    return items


def build_coins():
    items = []
    for p in sorted(COIN_ROOT.rglob('*.jpg')):
        if 'thumb' in [x.lower() for x in p.parts] or '26852948' in p.name:
            continue
        bgr = read(p)
        if bgr is None:
            continue
        h, w = bgr.shape[:2]
        x1, y1, x2, y2 = CC.find_coin_bbox(bgr)
        items.append({'cid': p.stem, 'gt': '', 'name': p.parent.name, 'file': '',
                      'kind': 'coin',
                      'imgs': [{'src': rel(p), 'w': w, 'h': h,
                                'box': [int(x1), int(y1), int(x2), int(y2)],
                                'serials': []}]})
    return items


HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>票证 OCR 模型演示</title>
<style>
body{background:#fff;color:#000;font-family:"Times New Roman","SimSun",serif;
     font-size:14px;margin:14px 22px}
h1{font-size:20px;margin:0 0 4px}
h2{font-size:16px;margin:16px 0 6px}
a{color:#00c;text-decoration:underline;cursor:pointer}
a:visited{color:#609}
hr{border:0;border-top:1px solid #999;margin:10px 0}
table{border-collapse:collapse;font-size:14px}
td,th{border:1px solid #999;padding:3px 8px;vertical-align:top}
th{background:#eee;text-align:left}
.small{font-size:12px;color:#555}
.mono{font-family:"Courier New",monospace}
.ok{color:#060;font-weight:bold}
.bad{color:#c00;font-weight:bold}
.gray{color:#555}
.big{font-family:"Courier New",monospace;font-size:20px;font-weight:bold;background:#ffc}
img{border:1px solid #999}
.pic{position:relative;display:inline-block;line-height:0;border:1px solid #999}
.pic img{display:block;border:0}
.bf{border:2px solid #0000cc;box-sizing:border-box}   /* 蓝：票面/硬币 */
.rf{border:2px solid #cc0000;box-sizing:border-box}   /* 红：冠号 */
.crop{position:relative;overflow:hidden;border:1px solid #999;background:#2b2b2b}
.crop img{position:absolute;border:0}
input[type=text]{border:1px solid #777;font-size:14px}
select{font-size:14px}
</style></head><body>

<h1>票证 OCR 模型演示</h1>
<p class="small">静态页面（无需服务器）。每张藏品都已预跑：裁出票面 → 定位冠号 → 识别。
<span style="color:#00c">蓝框＝票面/硬币裁切范围</span>，
<span style="color:#c00">红框＝冠号位置</span>。</p>

<form onsubmit="return false" style="margin:8px 0">
  搜索：<input type="text" id="q" size="26" placeholder="冠号 / 名称 / copyId" oninput="renderList()">
  范围：<select id="kind" onchange="renderList()">
    <option value="note">纸币</option>
    <option value="coin">硬币</option>
    <option value="all">全部</option>
  </select>
  只看：<select id="f" onchange="renderList()">
    <option value="">全部</option>
    <option value="hit">有识别结果</option>
    <option value="miss">未识别</option>
  </select>
  <span class="small" id="cnt" style="margin-left:10px"></span>
</form>

<table id="list"><thead><tr>
  <th>编号</th><th>真值冠号</th><th>识别</th><th>名称</th><th>来源</th>
</tr></thead><tbody></tbody></table>

<div id="detail"></div>

<hr>
<p class="small">数据由 build_static_demo.py 预生成 · 冠号识别 = PaddleOCR + 票面裁切 + 规则校验</p>

<script>
const DATA = __DATA__;

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;');}
function firstSerial(d){
  for(const im of d.imgs){ if(im.serials && im.serials.length) return im.serials[0]; }
  return null;
}
function renderList(){
  const q=document.getElementById('q').value.trim().toLowerCase();
  const kind=document.getElementById('kind').value;
  const f=document.getElementById('f').value;
  let rows=[], n=0;
  for(const d of DATA){
    if(kind!=='all' && d.kind!==kind) continue;
    if(q){
      const hay=(d.cid+' '+d.gt+' '+d.name+' '+d.file).toLowerCase();
      if(!hay.includes(q)) continue;
    }
    const s=firstSerial(d);
    if(f==='hit' && !s) continue;
    if(f==='miss' && s) continue;
    n++;
    rows.push('<tr><td><a onclick="show(\''+d.cid+'\')">'+esc(d.cid)+'</a></td>'+
      '<td class="mono">'+esc(d.gt||'—')+'</td>'+
      '<td class="mono">'+(s?esc(s.text):'<span class="small">未识别</span>')+'</td>'+
      '<td>'+esc(d.name)+'</td><td class="small">'+esc(d.file||d.name)+'</td></tr>');
    if(rows.length>=150) break;
  }
  document.querySelector('#list tbody').innerHTML=rows.join('')||'<tr><td colspan=5 class="small">没有匹配</td></tr>';
  document.getElementById('cnt').textContent='共 '+n+' 条，显示 '+rows.length+' 条';
}

function pic(src,w,h,boxes,dispW){
  const k=dispW/w;
  let html='<div class="pic" style="width:'+dispW+'px">'+
           '<img src="'+src+'" style="width:'+dispW+'px">';
  for(const b of boxes){
    const st='left:'+(b.box[0]*k)+'px;top:'+(b.box[1]*k)+'px;width:'+
             ((b.box[2]-b.box[0])*k)+'px;height:'+((b.box[3]-b.box[1])*k)+
             'px;position:absolute';
    html+='<div class="'+b.cls+'" style="'+st+'"></div>';
  }
  return html+'</div>';
}

function cropDiv(src,w,h,box,maxW,pad){
  pad=pad||0;
  const bw=Math.max(1,box[2]-box[0]), bh=Math.max(1,box[3]-box[1]);
  const x0=Math.max(0,box[0]-bw*pad), y0=Math.max(0,box[1]-bh*pad*2.2);
  const x2=Math.min(w,box[2]+bw*pad), y2=Math.min(h,box[3]+bh*pad*2.2);
  const cw=x2-x0, ch=y2-y0;
  const s=Math.min(maxW/cw, 420/ch);
  const W=Math.round(cw*s), H=Math.round(ch*s);
  return '<div class="crop" style="width:'+W+'px;height:'+H+'px">'+
         '<img src="'+src+'" style="width:'+Math.round(w*s)+'px;left:'+Math.round(-x0*s)+
         'px;top:'+Math.round(-y0*s)+'px"></div>';
}

function show(cid){
  const d=DATA.find(x=>x.cid===cid); if(!d) return;
  let head='<h2>'+esc(cid)+'　<span class="small">'+esc(d.name)+'</span></h2>';
  head+='<table><tr><th>真值冠号</th><td class="mono">'+esc(d.gt||'—')+'</td></tr></table>';
  let body='';
  for(const im of d.imgs){
    const serials=im.serials||[];
    let t='<h2>'+esc(im.src.split('/').pop())+'</h2><table>';
    if(d.kind==='note'){
      if(serials.length){
        serials.forEach((s,i)=>{
          t+='<tr><th>'+(serials.length>1?'冠号'+(i+1):'识别冠号')+'</th><td class="big">'+
             esc(s.text)+(s.source==='vision'?' <span class="small">（视觉复核）</span>':'')+'</td></tr>'+
             '<tr><th>　置信度</th><td>'+s.conf+'　<span class="'+s.cls+'">'+esc(s.verdict)+'</span></td></tr>'+
             '<tr><th>　方框</th><td class="mono">'+JSON.stringify(s.box)+'</td></tr>';
        });
      }else{
        t+='<tr><th>识别冠号</th><td class="small">本面未找到冠号（多数券冠号只印在正面）</td></tr>';
      }
    }
    t+='</table>';

    let boxes=[{box:im.box,cls:'bf'}];
    serials.forEach(s=>boxes.push({box:s.box,cls:'rf'}));
    let nbox=pic(im.src,im.w,im.h,boxes,520);
    let note=cropDiv(im.src,im.w,im.h,im.box,520,0.02);
    let r='<table><tr><td>'+nbox+'<div class="small">原图：<span style="color:#00c">蓝框＝'+
          (d.kind==='coin'?'硬币':'票面')+'</span>'+
          (serials.length?'　<span style="color:#c00">红框＝冠号</span>':'')+'</div></td>'+
          '<td>'+note+'<div class="small">裁切结果</div></td>';
    if(serials.length){
      serials.slice(0,2).forEach((s,i)=>{
        r+='<td>'+cropDiv(im.src,im.w,im.h,s.box,420,0.05)+
           '<div class="small">'+(serials.length>1?'冠号'+(i+1)+'放大':'冠号放大')+'</div></td>';
      });
    }
    r+='</tr></table>';
    body+=t+r;
  }
  document.getElementById('detail').innerHTML='<hr>'+head+body+
    '<p><a onclick="document.getElementById(\'detail\').innerHTML=\'\'">收起</a></p>';
  window.scrollTo(0, document.getElementById('detail').offsetTop-40);
}

renderList();
</script>
</body></html>
"""


def main():
    notes = build_notes()
    coins = build_coins()
    data = notes + coins
    html = HTML.replace('__DATA__', json.dumps(data, ensure_ascii=False))
    OUT.write_text(html, encoding='utf-8')
    hit = sum(1 for d in notes if any(im['serials'] for im in d['imgs']))
    print(f'纸币 {len(notes)} 条（有冠号结果 {hit}）· 硬币 {len(coins)} 条')
    print(f'输出 {OUT}  ({OUT.stat().st_size/1024:.0f} KB)')


if __name__ == '__main__':
    main()
