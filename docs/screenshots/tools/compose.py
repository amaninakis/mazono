import math, sys
from PIL import Image, ImageDraw, ImageFilter
CANVAS=(3200,1500)
def background(dark, size=CANVAS):
    w,h=size; ss=2
    bg=(23,17,26) if dark else (246,241,231)
    hill=(37,48,28) if dark else (220,229,196)
    im=Image.new('RGB',(w*ss,h*ss),bg); d=ImageDraw.Draw(im)
    base=h*0.80*ss; amp=40*ss; length=1300*ss
    pts=[(x, base+amp*math.sin(2*math.pi*x/length)) for x in range(0,w*ss+1,6)]
    d.polygon(pts+[(w*ss,h*ss),(0,h*ss)], fill=hill)
    # a second, slightly darker/longer wave behind (like the icon)
    return im.resize((w,h), Image.LANCZOS)
def trim(im):
    return im.crop(im.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox())
def fit(path, height=None, width=None):
    im=Image.open(path).convert('RGBA')
    r=(height/im.height) if height else (width/im.width)
    return im.resize((int(im.width*r),int(im.height*r)), Image.LANCZOS)
def hero(out, dark, scheme, lang, scenes, order=None, dims=None):
    tag=f'{lang}-{scheme}'
    bg=background(dark)
    P=lambda dev,scene: f'framed/{tag}-{dev}-{scene}.png'
    cfg=[ # device, scene key, kind, size, x(center), bottom y
      ('desktop', scenes['desktop'], dict(width=2050), 1720, 1350),
      ('ipad',    scenes['ipad'],    dict(height=1080), 2790, 1440),
      ('android', scenes['android'], dict(height=1180), 390,  1440),
      ('iphone',  scenes['iphone'],  dict(height=1340), 770,  1480),
    ]
    for dev,scene,sz,cx,by in cfg:
        im=fit(P(dev,scene),**sz)
        bg.paste(im,(int(cx-im.width/2),int(by-im.height)),im)
    bg.save(out, optimize=True)
if __name__=='__main__':
    hero('hero-light-en.png', False,'light','en',dict(desktop='reports',ipad='oil',android='log',iphone='home'))
