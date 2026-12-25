import numpy as np, cv2, glob, random
rng=np.random.default_rng(7); random.seed(7)
W,H=900,1800
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
def noise(sx,sy,w=W,h=H):
    n=rng.standard_normal((h,w)).astype(np.float32); n=cv2.GaussianBlur(n,(0,0),sigmaX=sx,sigmaY=sy); return (n-n.mean())/n.std()
def fractal(s): return noise(s,s)+.5*noise(s/2,s/2)+.25*noise(s/4,s/4)
def shade(h,alb,spec,gloss,light=(450,-120,420),amb=.05,power=1.0,fall=900):
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8
    n=np.dstack([-gx,-gy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    L=np.dstack([light[0]-xx,light[1]-yy,light[2]-h]); d=np.linalg.norm(L,axis=2); L/=d[...,None]
    V=np.dstack([(450-xx)/2600,(700-yy)/2600,np.ones_like(h)]); V/=np.linalg.norm(V,axis=2,keepdims=True)
    Hv=L+V; Hv/=np.linalg.norm(Hv,axis=2,keepdims=True)
    dif=np.clip((n*L).sum(2),0,1); sp=np.clip((n*Hv).sum(2),0,1)**gloss
    att=power*3.0/(1+(d/fall)**2.2)
    ao=np.clip(1-(cv2.GaussianBlur(h,(0,0),9)-h)*.07,.35,1.08)
    # shadow: march toward the light a little way
    sh=np.zeros_like(h)
    for k in range(1,15):
        s=k*2.2; dx=(L[...,0]/np.maximum(L[...,2],.12)); dy=(L[...,1]/np.maximum(L[...,2],.12)); m=np.maximum(np.hypot(dx,dy),1e-3)
        hh=cv2.remap(h,xx+dx/m*s,yy+dy/m*s,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        sh=np.maximum(sh,np.clip((hh-(h+s/m))/2.5,0,1))
    sh=cv2.GaussianBlur(sh,(0,0),1.4)
    warm=np.array([1.0,.80,.55],np.float32); cool=np.array([.55,.75,1.0],np.float32)
    lit=(dif*att*(1-.85*sh))[...,None]*warm+amb*ao[...,None]*cool
    return alb*lit*ao[...,None]+(spec*sp*att*(1-sh))[...,None]*warm
def rrect(x0,y0,x1,y1,r):
    cx,cy=(x0+x1)/2,(y0+y1)/2; qx=np.abs(xx-cx)-(x1-x0)/2+r; qy=np.abs(yy-cy)-(y1-y0)/2+r
    return np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
sm=lambda d,w=3.:np.clip(.5-d/w,0,1)
def out(name,rgb,a=None,q=88):
    rgb=np.clip(rgb,0,None); rgb=rgb/(1+rgb*.35); s=(np.clip(rgb,0,1)**(1/2.2)*255).astype(np.uint8)[...,::-1]
    if a is None: cv2.imwrite(name+'.webp',s,[cv2.IMWRITE_WEBP_QUALITY,q])
    else: cv2.imwrite(name+'.webp',np.dstack([s,(np.clip(a,0,1)*255).astype(np.uint8)]),[cv2.IMWRITE_WEBP_QUALITY,q])
col=lambda *c:np.array(c,np.float32)
# ---------- brick wall with stone-black frame
bw,bh=150,50; row=np.floor(yy/bh); off=(row%2)*bw/2; bx=np.floor((xx+off)/bw)
wob=noise(6,6)*1.2
u=(xx+off)%bw+wob; v=yy%bh+noise(8,5)*1.2
e=np.minimum(np.minimum(u,bw-u),np.minimum(v,bh-v)); br=np.clip((e-4)/5,0,1)
idx=(row*37+bx*17).astype(int)%97; tone=rng.uniform(.55,1.25,97).astype(np.float32)[idx]; tilt=rng.uniform(-3,3,97).astype(np.float32)[idx]
h=br*(12+tilt)+fractal(5)*1.2*br+noise(1.2,1.2)*.8
alb=(col(.20,.072,.048)*tone[...,None])*br[...,None]+col(.10,.09,.08)*(1-br[...,None]); alb*=np.clip(1+.16*fractal(22),.4,1.6)[...,None]
fr=rrect(78,178,822,2000,10); f=sm(fr); fi=rrect(120,220,780,2000,4)
h=h*(1-f)+f*(30+np.clip(-fr,0,10)*1.2-np.clip(6-np.abs(-fr-22),0,6)*1.0)+noise(2,30)*.35*f
alb=alb*(1-f[...,None])+col(.028,.024,.021)*f[...,None]
c=shade(h,alb,.05+.10*f,26,power=1.25,amb=.035)
hole=sm(fi,2); out("wall",c*.62,1-hole)
# ---------- door leaf (660 x 1580 at 120,220)
g=np.zeros((H,W),np.float32); pw=132; px=(xx-120)%pw; pi=np.floor((xx-120)/pw).astype(int)
groove=np.clip(np.minimum(px,pw-px)/5,0,1)
grain=np.zeros_like(g)
for i in range(-1,6):
    m=pi==i; grain[m]=(noise(1.6,70)+.6*noise(4,140))[m]
h=groove*9+grain*.8; wear=np.clip(fractal(16)*.5+grain*.35-.95,0,1)*.8
ptone=np.array([.9,1.08,.95,1.12,.98,1,1],np.float32)[pi]
alb=col(.030,.050,.042)*ptone[...,None]*(1+.10*grain[...,None]); alb=alb*(1-wear[...,None])+col(.13,.075,.04)*wear[...,None]; alb*=np.clip(groove,.2,1)[...,None]
spec=.10*(1-wear)*groove; metal=np.zeros_like(h)
def plate(d,hgt,bev=6):
    return sm(d,2), hgt+np.clip(-d,0,bev)*1.0
# iron straps
for y in (330,1210,1600):
    d=rrect(120,y-37,752,y+37,16); m,hh=plate(d,16); h=h*(1-m)+m*(hh+fractal(4)*.7)
    alb=alb*(1-m[...,None])+col(.040,.036,.033)*m[...,None]; spec=spec*(1-m)+.42*m; metal=np.maximum(metal,m)
    for x in range(165,745,96):
        r=np.hypot(xx-x,yy-y); s=np.sqrt(np.clip(15**2-r**2,0,None)); h=h+s*1.0
# brass slot frame
d=rrect(230,560,670,764,18); m,hh=plate(d,20,8); inner=rrect(280,610,620,714,6)
lip=np.clip(9-np.abs(inner-9),0,9)*1.1
hb=hh+lip+fractal(3)*.35
h=h*(1-m)+m*hb; B=col(.52,.30,.095); tar=np.clip(.75+.22*fractal(14),.35,1.2)
alb=alb*(1-m[...,None])+(B*.62*tar[...,None])*m[...,None]; spec=spec*(1-m)+.95*tar*m
for x in (255,645):
    for y in (585,739):
        r=np.hypot(xx-x,yy-y); s=np.sqrt(np.clip(11**2-r**2,0,None)); h+=s; slot=(np.abs((xx-x)*.7+(yy-y)*.7)<1.8)&(r<9); h-=slot*4
# knocker back plate
r=np.hypot(xx-450,(yy-960)); m=sm(r-50,2); h=h*(1-m)+m*(20+np.clip(50-r,0,8)-np.clip(4-np.abs(r-36),0,4)); alb=alb*(1-m[...,None])+(B*.62*tar[...,None])*m[...,None]; spec=spec*(1-m)+.95*tar*m
r2=np.hypot(xx-450,yy-1128); m=sm(r2-20,2); h=h*(1-m)+m*(18+np.sqrt(np.clip(400-r2**2,0,None))*.5); alb=alb*(1-m[...,None])+(B*.6)*m[...,None]; spec=spec*(1-m)+.9*m
c=shade(h,alb,spec,38,power=1.35,amb=.045)
lin=rrect(120,220,780,2000,3); a=sm(lin,2)*(1-sm(inner,2)); 
edge=np.clip(np.minimum(xx-120,780-xx)/60,0,1); top=np.clip((yy-220)/70,0,1); c*=.8*(.35+.65*edge*top)[...,None]
out('door',c[220:1800,120:780],a[220:1800,120:780])
# ---------- knocker ring sprite (pivot 450,960)
R=np.hypot(xx-450,yy-1040); t=np.abs(R-78); wd=13+5*np.clip((yy-1040)/78,0,1); hs=np.sqrt(np.clip(wd**2-t**2,0,None)); m=sm(t-wd,2)
r3=np.hypot(xx-450,yy-962); b=np.sqrt(np.clip(27**2-r3**2,0,None)); mb=sm(r3-27,2); hh=np.maximum(hs+20,(b+26)*mb); a=np.maximum(m,mb)
c=shade(hh*1.0,(B*.7*tar[...,None]),1.1*np.ones_like(h),46,power=1.5,amb=.05); out('ring',c[920:1150,340:560],a[920:1150,340:560])
# ---------- shutter (356 x 120)
h=fractal(3)*.3+noise(30,1.0)*.35; d=rrect(300,640,360,684,10); h+=sm(d,2)*(10+np.clip(-d,0,8))
c=shade(h,np.ones((H,W,1),np.float32)*col(.05,.045,.04),.35*np.ones_like(h),30,power=1.2,amb=.05); c*=np.clip((yy-600)/40,.25,1)[...,None]; out('shutter',c[602:722,272:628])
# ---------- room behind the door
room=np.zeros((H,W,3),np.float32)
gl=np.zeros((H,W),np.float32)
shelves=[560,900,1240,1580]
for s in shelves:
    gl+=np.exp(-((yy-(s-300))/150)**2)*(yy>s-335)*(yy<s)
v=np.clip(1-((xx-450)/620)**2,0,1)
room=col(.10,.045,.016)+col(.95,.46,.14)*(gl*v*.55)[...,None]; room*=np.clip(1+.05*noise(2,60),.6,1.4)[...,None]
srgb=(np.clip(room/(1+room*.35),0,1)**(1/2.2)*255)
fs=['old-forester-1870','bookers-bourbon','old-forester-1910','herradura-anejo','old-forester-1920','old-forester-1897-bottled-in-bond','barr-hill-tom-cat','kasama-7-year','don-fulano-anejo','ron-batran-12','monkey-47-schwarzwald-dry-gin','adictivo-reposado','bombay-sapphire-london-dry-gin','mijenta-blanco','citadelle-original','st-george-botanivore-gin','terralta-reposado','glendalough-rose-gin','nolets-silver','granja-mezcal','zumbador-anejo','gray-whale-gin','boatyard-double-gin','lalo-blanco','herradura-reposado','el-luchador-reposado','fosforo-mezcal','tanqueray-london-dry','gin-mare-mediterranean-gin','skelly-reposado','milagro-reposado','agavales-reposado','sipsmith-london-dry-gin']
it=iter(fs)
def cut(f):
    im=cv2.imread(f'ph/{f}.jpg'); hh,ww=im.shape[:2]; m=np.zeros((hh+2,ww+2),np.uint8)
    for p in [(2,2),(ww-3,2),(2,hh-3),(ww-3,hh-3),(ww//2,2)]: cv2.floodFill(im.copy(),m,p,0,(7,)*3,(7,)*3,4|cv2.FLOODFILL_MASK_ONLY|cv2.FLOODFILL_FIXED_RANGE|(255<<8))
    a=255-m[1:-1,1:-1]; a=cv2.morphologyEx(a,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); n,l,st,_=cv2.connectedComponentsWithStats(a); k=1+np.argmax(st[1:,4]); a=np.where(l==k,255,0).astype(np.uint8); a=cv2.erode(a,np.ones((3,3),np.uint8)); a=cv2.GaussianBlur(a,(0,0),1.2)
    x,y,w,hz=st[k,:4]; return im[y:y+hz,x:x+w,::-1].astype(np.float32),a[y:y+hz,x:x+w].astype(np.float32)/255
for s in shelves:
    x=95
    while x<800:
        try:f=next(it)
        except StopIteration: break
        im,a=cut(f); H2=int(random.uniform(232,276)); k=H2/im.shape[0]; w2=int(im.shape[1]*k); im=cv2.resize(im,(w2,H2),interpolation=cv2.INTER_AREA); a=cv2.resize(a,(w2,H2),interpolation=cv2.INTER_AREA)
        if x+w2>860: break
        y0=s-H2; rim=np.linspace(1.12,.62,H2)[:,None,None]
        im=im*rim*np.array([1.10,.90,.68]); R0=srgb[y0:s,x:x+w2]; srgb[y0:s,x:x+w2]=R0*(1-a[...,None])+im*a[...,None]; x+=w2+7
    srgb[s:s+26]=np.array([92,56,28])*np.linspace(1.15,.55,26)[:,None,None]*(.6+.4*v[s:s+26,:,None]); srgb[s+26:s+60]*=np.linspace(.25,1,34)[:,None,None]
srgb*=np.clip(1.05-((xx-450)/640)**2-((yy-900)/1250)**2,.15,1)[...,None]
cv2.imwrite('room.webp',np.clip(srgb,0,255).astype(np.uint8)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,84])
# preview
def rd(n): return cv2.imread(n+'.webp',-1).astype(np.float32)
def over(b,t,x,y):
    a=t[...,3:]/255; h_,w_=t.shape[:2]; b[y:y+h_,x:x+w_]=b[y:y+h_,x:x+w_]*(1-a)+t[...,:3]*a
rm=rd('room')[...,:3].copy(); p=rm.copy(); p[602:722,272:628]=rd('shutter')[...,:3]; over(p,rd('door'),120,220); over(p,rd('ring'),340,920); over(p,rd('wall'),0,0)
q=rm.copy(); over(q,rd('wall'),0,0)
cv2.imwrite('prev.png',cv2.resize(np.hstack([p,q]),None,fx=.55,fy=.55,interpolation=cv2.INTER_AREA))
