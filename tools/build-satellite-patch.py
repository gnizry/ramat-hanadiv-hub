# בונה את assets/satellite-patch.webp: טלאי מאורתופוטו 2025 שמכסה את העננים וצלליהם בתצלום הלוויין של Esri.
# האורתופוטו מוקטן בהחלקה (בלי הגרעיניות של אריחי השירות), צבעו מותאם ללוויין, והשוליים נמוגים.
# להריץ מחדש אם Esri מעדכנת את התצלום: python3 tools/build-satellite-patch.py (מתיקיית הריפו).
# P = מצולעי העננים, בפיקסלים של זום 16. הפלט: הפינות לעדכון ב-js/aerial.js, ותמונת לפני/אחרי ב-/tmp/sat-tiles.
import math,sys,os,concurrent.futures as cf,subprocess
from PIL import Image
S={'esri':'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}','ort':'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'}
def px(lat,lon,z):
    n=256*2**z;s=math.sin(math.radians(lat));return (lon+180)/360*n,(0.5-math.log((1+s)/(1-s))/(4*math.pi))*n
def get(src,z,x,y):
    p=f'/tmp/sat-tiles/{src}-{z}-{x}-{y}.jpg'
    if not os.path.exists(p): subprocess.run(['curl','-sf','-m','20','-o',p,S[src].format(z=z,x=x,y=y)])
    try: return Image.open(p).convert('RGBA')
    except Exception: return Image.new('RGBA',(256,256),(255,0,255,255))
def shot(src,lat,lon,z,w,h):
    cx,cy=px(lat,lon,z);x0,y0=int(cx-w/2),int(cy-h/2);im=Image.new('RGBA',(w,h),(255,0,255,255))
    T=[(x,y) for x in range(x0//256,(x0+w)//256+1) for y in range(y0//256,(y0+h)//256+1)]
    with cf.ThreadPoolExecutor(12) as e:
        for (x,y),t in zip(T,e.map(lambda a:get(src,z,*a),T)): im.paste(t,(x*256-x0,y*256-y0),t)
    return im.convert('RGB')
os.makedirs('/tmp/sat-tiles',exist_ok=True)
import numpy as np
from PIL import ImageDraw,ImageFilter
Image.MAX_IMAGE_PIXELS=None
cx,cy=px(32.5415,34.9445,16);ox,oy=int(cx-500),int(cy-500)   # ראשית e.png בפיקסלי z16
X0,Y0,X1,Y1=90,-60,680,860
P=[[(120,325),(190,315),(240,330),(240,215),(330,195),(425,240),(425,480),(425,590),(395,640),(410,740),(385,775),(330,800),(280,825),(215,815),(195,770),(105,755),(110,690),(150,620),(165,560),(200,500),(165,440)],
 [(405,40),(430,-40),(640,-40),(630,70),(560,130),(440,125)]]
def grab(src,z,f):
    k=2**(z-16);w,h=(X1-X0)*k,(Y1-Y0)*k;x0,y0=(ox+X0)*k,(oy+Y0)*k
    im=Image.new('RGBA',(w,h))
    T=[(x,y) for x in range(x0//256,(x0+w)//256+1) for y in range(y0//256,(y0+h)//256+1)]
    with cf.ThreadPoolExecutor(16) as e:
        for (x,y),t in zip(T,e.map(lambda a:get(src,z,*a),T)): im.paste(t,(x*256-x0,y*256-y0),t)
    return im.convert('RGB').resize(((X1-X0)*2,(Y1-Y0)*2),Image.LANCZOS)
o=np.asarray(grab('ort',19,4)).astype(float);s=np.asarray(grab('esri',17,1)).astype(float)
H,W=o.shape[:2];m=Image.new('L',(W,H));d=ImageDraw.Draw(m)
for p in P:d.polygon([((x-X0)*2,(y-Y0)*2) for x,y in p],fill=255)
bad=(o[...,0]>250)&(o[...,2]>250)&(o[...,1]<5)
wide=np.asarray(m.filter(ImageFilter.MaxFilter(41)))>0
ref=~wide&~bad
# התאמת צבע: לכל ערוץ, התפלגות האורתופוטו כמו של הלוויין בשטח שמסביב לעננים
def root(c,p):
    w,v=np.linalg.eigh(c);return v@np.diag(w**p)@v.T
A,B=o[ref],s[ref];ca,cb=np.cov(A.T),np.cov(B.T)
T=root(ca,-.5)@root(root(ca,.5)@cb@root(ca,.5),.5)@root(ca,-.5)
out=(o-A.mean(0))@T+B.mean(0)
# ממוצע עם התאמה לכל ערוץ בנפרד: בין אפור מדי לירוק מדי
q=np.linspace(0,100,257)
out=(out+np.dstack([np.interp(o[...,c],np.percentile(A[:,c],q)+np.arange(257)*1e-6,np.percentile(B[:,c],q)) for c in range(3)]))/2
a=np.asarray(m.filter(ImageFilter.GaussianBlur(16))).astype(float);a=np.where(bad,0,a)
rgba=np.dstack([out.clip(0,255),a]).astype('uint8');im=Image.fromarray(rgba,'RGBA')
box=im.getchannel('A').point(lambda v:255 if v>2 else 0).getbbox();im=im.crop(box)
im.save('assets/satellite-patch.webp',quality=80,alpha_quality=80,method=6)
n=256*2**17
def ll(x,y): return [round(x/n*360-180,6),round(math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n)))),6)]
gx,gy=(ox+X0)*2,(oy+Y0)*2;print(ll(gx+box[0],gy+box[1]),ll(gx+box[2],gy+box[3]),im.size,os.path.getsize('assets/satellite-patch.webp'))
b=Image.fromarray(s.astype('uint8'));r=b.copy();r.paste(im,box[:2],im);q=Image.new('RGB',(W*2,H));q.paste(b,(0,0));q.paste(r,(W,0));q.save('/tmp/sat-tiles/before-after.png')
