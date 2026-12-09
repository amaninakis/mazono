import base64, sys, io
from PIL import Image
from playwright.sync_api import sync_playwright
W='/home/claude/work'
SPEC = {  # css px of the viewport, status/bottom insets, dpr, bezel, radii
  'android': dict(w=412, h=869, top=28, bot=18, dpr=2.5, bz=11, ro=50, rs=40),
  'iphone':  dict(w=393, h=774, top=54, bot=24, dpr=3,   bz=11, ro=64, rs=53),
  'ipad':    dict(w=820, h=1136, top=24, bot=20, dpr=2,  bz=24, ro=46, rs=24),
  'desktop': dict(w=1440, h=900, top=0, bot=0, dpr=2,    bz=16, ro=22, rs=8),
}
def icons(color):
    return f'''<svg width="64" height="14" viewBox="0 0 64 14" fill="{color}">
<rect x="0" y="9" width="3" height="4" rx="1"/><rect x="5" y="6.5" width="3" height="6.5" rx="1"/><rect x="10" y="4" width="3" height="9" rx="1"/><rect x="15" y="1" width="3" height="12" rx="1"/>
<path d="M30 3.2c2.6 0 4.9 1 6.6 2.7l-1.3 1.3A7.6 7.6 0 0 0 30 5.1c-2.1 0-4 .8-5.3 2.1l-1.3-1.3A9.4 9.4 0 0 1 30 3.2zm0 3.7c1.5 0 2.8.6 3.8 1.5l-1.3 1.3a3.7 3.7 0 0 0-5 0l-1.3-1.3c1-.9 2.3-1.5 3.8-1.5zm0 3.6 1.5 1.6-1.5 1.5-1.5-1.5z"/>
<rect x="42" y="2" width="19" height="10" rx="3" fill="none" stroke="{color}" stroke-width="1" opacity=".6"/><rect x="43.6" y="3.6" width="13" height="6.8" rx="1.8"/><rect x="62" y="5" width="1.6" height="4" rx=".8" opacity=".6"/></svg>'''
def page(dev, b64, top_c, bot_c, dark):
    s=SPEC[dev]; w,h,top,bot,bz,ro,rs=s['w'],s['h'],s['top'],s['bot'],s['bz'],s['ro'],s['rs']
    ink='#f4eef2' if dark else '#2a1a26'
    pad=56
    status=''
    if dev!='desktop':
        tsize=15 if dev=='iphone' else 13
        if dev=='iphone':
            status=f'<div class="sb" style="height:{top}px;background:{top_c}"><span style="position:absolute;left:44px;top:19px;font:600 17px Inter;color:{ink}">8:42</span><div style="position:absolute;right:32px;top:21px">{icons(ink)}</div></div>'
        elif dev=='android':
            status=f'<div class="sb" style="height:{top}px;background:{top_c}"><span style="position:absolute;left:26px;top:5px;font:500 14px Inter;color:{ink}">8:42</span><div style="position:absolute;right:22px;top:7px;transform:scale(.9);transform-origin:right top">{icons(ink)}</div></div>'
        else:
            status=f'<div class="sb" style="height:{top}px;background:{top_c}"><span style="position:absolute;left:28px;top:4px;font:600 13px Inter;color:{ink}">8:42</span><div style="position:absolute;right:26px;top:5px;transform:scale(.85);transform-origin:right top">{icons(ink)}</div></div>'
    bar_w = {'iphone':134,'android':108,'ipad':160}.get(dev,0)
    bottom=''
    if bot:
        bottom=f'<div class="sb" style="height:{bot}px;background:{bot_c}"><div style="position:absolute;left:50%;bottom:{ 8 if dev=="iphone" else 6}px;width:{bar_w}px;height:5px;margin-left:-{bar_w//2}px;border-radius:3px;background:{ink};opacity:.85"></div></div>'
    sw, sh = w, top+h+bot
    body_w, body_h = sw+2*bz, sh+2*bz
    extras=''
    if dev=='iphone':
        extras=f'''<div class="btn" style="left:-3px;top:150px;width:4px;height:34px"></div><div class="btn" style="left:-3px;top:210px;width:4px;height:62px"></div><div class="btn" style="left:-3px;top:286px;width:4px;height:62px"></div><div class="btn" style="right:-3px;top:240px;width:4px;height:96px"></div>
<div style="position:absolute;left:50%;top:{bz+11}px;width:122px;height:35px;margin-left:-61px;border-radius:20px;background:#050506"></div>'''
        grad='linear-gradient(145deg,#6b6a6c,#2a292b 28%,#1b1b1d 70%,#555456)'
    elif dev=='android':
        extras=f'''<div class="btn" style="right:-3px;top:170px;width:4px;height:70px"></div><div class="btn" style="right:-3px;top:260px;width:4px;height:44px"></div>
<div style="position:absolute;left:50%;top:{bz+9}px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#050506;box-shadow:0 0 0 2px #15171a"></div>'''
        grad='linear-gradient(145deg,#4a4f55,#23272b 30%,#181b1e 70%,#40454a)'
    elif dev=='ipad':
        extras=f'''<div style="position:absolute;left:50%;top:{bz//2-4}px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:#0a0b0c;box-shadow:0 0 0 1.5px #1d1f21"></div>
<div class="btn" style="right:70px;top:-3px;width:46px;height:4px"></div>'''
        grad='linear-gradient(145deg,#6a6c70,#2e3033 30%,#222426 70%,#5a5c60)'
    else:
        extras=f'''<div style="position:absolute;left:50%;top:{bz//2-3}px;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:#0b0c0d;box-shadow:0 0 0 1.5px #202224"></div>'''
        grad='linear-gradient(160deg,#b9bcc1,#8f9298 40%,#a5a8ad)'
    lid_bot = bz+4 if dev=='desktop' else bz
    base_html=''
    total_h = body_h
    if dev=='desktop':
        bw=int(body_w*1.14)
        base_html=f'''<div style="position:relative;width:{bw}px;height:20px;margin:-2px auto 0;border-radius:2px 2px 26px 26px;background:linear-gradient(#d9dbde,#a9acb1 60%,#8e9197);box-shadow:0 1px 0 #f2f3f4 inset"><div style="position:absolute;left:50%;top:0;width:190px;height:9px;margin-left:-95px;border-radius:0 0 12px 12px;background:linear-gradient(#9a9da3,#c4c6ca)"></div></div>'''
        bodybg=f'background:#0d0e10;border:{bz-4}px solid #0d0e10;outline:3px solid #9a9da2;outline-offset:-3px'
        body_style=f'width:{sw}px;height:{sh}px;border-radius:{ro}px {ro}px 6px 6px;background:#0d0e10;padding:{bz}px {bz}px {lid_bot}px;box-sizing:content-box;box-shadow:0 0 0 2.5px #8e9197'
    else:
        body_style=f'width:{sw}px;height:{sh}px;border-radius:{ro}px;background:{grad};padding:{bz}px;box-sizing:content-box;box-shadow:0 0 0 1.5px #0a0a0a inset'
    html=f'''<html><head><style>
*{{margin:0;padding:0;box-sizing:border-box}} body{{background:transparent}}
#wrap{{display:inline-block;padding:{pad}px;}}
#dev{{position:relative;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 {'26px 34px' if dev!='desktop' else '30px 40px'} rgba(42,26,38,.28)) drop-shadow(0 4px 8px rgba(42,26,38,.18))}}
.body{{position:relative}}
.scr{{position:relative;width:{sw}px;height:{sh}px;border-radius:{rs}px;overflow:hidden;background:#000}}
.scr img{{display:block;width:{w}px;height:{h}px}}
.sb{{position:relative;width:100%}}
.btn{{position:absolute;background:#17181a;border-radius:2px}}
</style></head><body><div id="wrap"><div id="dev"><div class="body" style="{body_style}">
<div class="scr">{status}<img src="data:image/png;base64,{b64}">{bottom}</div>{extras}</div>{base_html}</div></div></body></html>'''
    return html

def row_gradient(im, y, d, w):
    runs=[]; prev=None
    for x in range(im.width):
        c=im.getpixel((x,y))
        if prev is None or max(abs(c[i]-prev[i]) for i in range(3))>6:
            runs.append([x,c]); prev=c
    if len(runs)==1: return '#%02x%02x%02x'%runs[0][1]
    stops=[]
    for k,(x,c) in enumerate(runs):
        x1=runs[k+1][0] if k+1<len(runs) else im.width
        col='#%02x%02x%02x'%c
        stops.append(f'{col} {x/d:.1f}px {x1/d:.1f}px')
    return 'linear-gradient(90deg,'+','.join(stops)+')'
def frame(dev, src, out, dark=False, browser=None):
    s=SPEC[dev]
    im=Image.open(src).convert('RGB')
    d=s['dpr']
    assert abs(im.width-s['w']*d)<2 and abs(im.height-s['h']*d)<2, (src, im.size)
    top_c=row_gradient(im,2,d,s['w']); bot_c=row_gradient(im,im.height-3,d,s['w'])
    b64=base64.b64encode(open(src,'rb').read()).decode()
    html=page(dev,b64,top_c,bot_c,dark)
    ctx=browser.new_context(viewport={'width':2400,'height':2400}, device_scale_factor=d)
    pg=ctx.new_page(); pg.set_content(html); pg.wait_for_timeout(300)
    pg.locator('#wrap').screenshot(path=out, omit_background=True)
    ctx.close()
