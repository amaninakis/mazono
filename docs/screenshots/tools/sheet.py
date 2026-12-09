import sys
from PIL import Image
def sheet(files, out, h, bg=(246,241,231)):
    ims=[Image.open(f).convert('RGBA') for f in files]
    ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
    W=sum(i.width for i in ims)+10*(len(ims)-1)
    s=Image.new('RGB',(W,h),bg); x=0
    for i in ims: s.paste(i,(x,0),i); x+=i.width+10
    s.save(out)
if __name__=='__main__':
    out=sys.argv[1]; h=int(sys.argv[2]); sheet(sys.argv[3:],out,h)
