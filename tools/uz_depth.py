"""Depth of the five views, built as geometry over the photographs (white near, black sky).
Points are shares of the picture. Things are laid from far to near; a facade is a plane between two edges,
minarets and domes are round, arches are recessed. Behind every edge a back plate is filled in.

    python tools/uz_depth.py <folder> registan night khiva zinda chimgan

<folder>/src holds the photographs as they were before this script touched them:
    git show a4611c2:public/photos/uz/registan.webp > <folder>/src/registan.webp
It writes public/photos/uz/<name>.webp (the sky cleaned along the outlines), <name>-d.webp (depth, depth of the back
plate, edges, one above the other), <name>-b.webp (the back plate), and pictures for checking into <folder>.
Needs numpy, scipy and Pillow."""
import sys, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
SRC="public/photos/uz/"; ORIG=sys.argv[1]+"/src/"; W=1600; OUT=1600
class Scene:
    def __init__(s,name):
        s.name=name; im=Image.open(ORIG+name+".webp").convert("RGB"); s.photo=im
        s.H=round(W*im.height/im.width); s.im=im.resize((W,s.H),Image.LANCZOS); s.rgb=np.asarray(s.im).astype(float)
        Y,X=np.mgrid[0:s.H,0:W]; s.X=(X+.5)/W; s.Y=(Y+.5)/s.H; s.d=np.zeros((s.H,W)); s.lines=[]; s.known=np.zeros((s.H,W),bool); s.first=True
    def poly(s,pts,show=True):
        k=3; m=Image.new("L",(W*k,s.H*k)); ImageDraw.Draw(m).polygon([(x*W*k,y*s.H*k) for x,y in pts],fill=255)
        if show: s.lines.append(pts)
        return np.asarray(m.resize((W,s.H),Image.BOX))>127
    def sky(s,seeds,tol,close=5):
        a=nd.gaussian_filter(s.rgb,(1.3,1.3,0)); g=sum(np.hypot(nd.sobel(a[...,c],0),nd.sobel(a[...,c],1)) for c in range(3))/3
        lab,_=nd.label(g<tol); ids={lab[int(y*s.H),int(x*W)] for x,y in seeds}-{0}; m=np.isin(lab,list(ids))
        m=np.pad(m,30,mode="edge"); m=nd.binary_closing(m,iterations=close); m=nd.binary_dilation(m,iterations=3)[30:-30,30:-30]
        return m
    def put(s,m,v):
        v=np.broadcast_to(v,s.d.shape); s.d[m]=v[m]
        if s.first: s.solid=m.copy(); s.first=False      # the first call is everything that is not sky, still without a shape
        else: s.known|=m
    def line(s,a,b,y): return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])
    def facade(s,m,l,r,dl,dr):
        """plane between two (slanted) edges, each a pair of points"""
        xl=s.line(*l,s.Y); xr=s.line(*r,s.Y); u=(s.X-xl)/(xr-xl); s.put(m,dl+(dr-dl)*np.clip(u,-.3,1.3))
    def extent(s,m):
        any_=m.any(1); l=np.where(any_,m.argmax(1),0); r=np.where(any_,W-1-m[:,::-1].argmax(1),1)
        l=nd.gaussian_filter1d(l.astype(float),2); r=nd.gaussian_filter1d(r.astype(float),2); return l[:,None],np.maximum(r,l+1)[:,None]
    def round(s,m,base,bulge,top=0):
        """a tower or a dome: round across; `top` rounds it off upwards as well (share of the height)"""
        l,r=s.extent(m); x=np.arange(W)[None]; u=np.clip((x-l)/(r-l)*2-1,-1,1); z=np.sqrt(np.maximum(0,1-u*u))
        if top:
            w=(r-l)/(r-l).max(); z=z*np.sqrt(np.clip(w,0,1))
        s.put(m,base+bulge*z)
    def niche(s,pts,rec,soft_l,soft_r,soft_t=.02):
        """an arch: goes in quickly on the hidden side and slowly along the wall we see"""
        # a side is either a clean edge that hides the depth behind it, or a slope gentle enough to be seen as a wall
        side=lambda v: .0012 if v<=rec*.11 else max(v,rec*.16)
        soft_l,soft_r,soft_t=side(soft_l),side(soft_r),max(soft_t,rec*.16)
        m=s.poly(pts); l,r=s.extent(m); x=np.arange(W)[None]
        a=np.clip((x-l)/(soft_l*W),0,1); b=np.clip((r-x)/(soft_r*W),0,1)
        top=min(p[1] for p in pts); t=nd.distance_transform_edt(np.pad(m,1)[1:-1,1:-1]|(s.Y>max(p[1] for p in pts)-.004))/(soft_t*W)
        k=np.minimum(np.minimum(a,b),np.clip(t,0,1))
        if rec>.1: k=k*np.clip((max(p[1] for p in pts)-s.Y)*s.H/(rec*.16*W),0,1)   # the floor comes forward to the threshold
        s.d=np.where(m,s.d-rec*k,s.d)
    def ground(s,m,stops):
        ys,ds=zip(*stops); s.put(m,np.interp(s.Y,ys,ds))
    def small(s,xs,w,y0,y1,rec):
        for x in xs:
            h=(y1-y0); s.niche([(x,y0),(x+w*.35,y0+h*.13),(x+w/2,y0+h*.32),(x+w/2,y1),(x-w/2,y1),(x-w/2,y0+h*.32),(x-w*.35,y0+h*.13)],rec,.002,.002,.002)
    def dark(s,box,lum,grow=1,least=60):
        x0,y0,x1,y1=box; g=nd.gaussian_filter(s.rgb.mean(2),1); m=(g<lum)&(s.X>x0)&(s.X<x1)&(s.Y>y0)&(s.Y<y1)
        m=nd.binary_closing(m,iterations=3); m=nd.binary_opening(m,iterations=1); lab,n=nd.label(m); c=nd.sum(m,lab,range(n+1)); m=np.isin(lab,np.where(c>least)[0])&(lab>0)
        return nd.binary_dilation(m,iterations=grow)
    def save(s,smooth=1.0):
        # narrow strips between an outline and the sky belong to the thing beside them
        loose=s.solid&~s.known; wide=nd.binary_dilation(nd.binary_erosion(loose,iterations=7),iterations=9)&loose; strip=loose&~wide
        jy,jx=nd.distance_transform_edt(~s.known,return_distances=False,return_indices=True); s.d=np.where(strip,s.d[jy,jx],s.d)
        d=np.clip(s.d,0,1)
        # soften inside the surfaces, never across an edge
        for _ in range(3):
            b=nd.uniform_filter(d,5); d=np.where((nd.maximum_filter(d,7)-nd.minimum_filter(d,7))<.035,b,d)
        h=round(OUT*s.H/W); q=np.asarray(Image.fromarray(d.astype("float32")).resize((OUT,h),Image.NEAREST)).astype(float)
        q=nd.median_filter(q,9); q=nd.maximum_filter(q,size=9)   # the pale rim of an edge belongs to the near thing
        # sharpening left a pale rim in the sky along every outline; when the thing moves aside it would stay as a ghost,
        # so the sky there is taken from a little further off
        P=np.asarray(s.photo).astype(float); PH,PW=P.shape[:2]; big=np.asarray(Image.fromarray((q>.02).astype("uint8")*255).resize((PW,PH),Image.NEAREST))>0
        r0=nd.distance_transform_edt(~big); rim=(r0>0)&(r0<20); r,(jy,jx)=nd.distance_transform_edt(rim|big,return_indices=True); py,px=np.mgrid[0:PH,0:PW]
        fy=np.clip(2*jy-py,0,PH-1); fx=np.clip(2*jx-px,0,PW-1); ok=r0[fy,fx]>=20; fy=np.where(ok,fy,jy); fx=np.where(ok,fx,jx); F=P[fy,fx]; w=((r0>0)).astype(float)
        sw=((r0>0)&~rim).astype(float); wide=np.stack([nd.gaussian_filter(P[...,c]*sw,12)/(nd.gaussian_filter(sw,12)+1e-3) for c in range(3)],-1); has=(nd.gaussian_filter(sw,12)>.02)[...,None]
        F=np.where(has,F*.35+wide*.65,F); k=np.clip((20-r0)/7,0,1)[...,None]; P=np.where(rim[...,None],P*(1-k)+F*k,P); s.photo=Image.fromarray(np.clip(P,0,255).astype("uint8"))
        s.photo.save(SRC+s.name+".webp",quality=82,method=6)
        # the back plate: for every point, the nearest place that lies clearly deeper, so across the nearest edge
        rgb=np.asarray(s.photo.resize((OUT,h),Image.LANCZOS)).astype(float); yy,xx=np.mgrid[0:h,0:OUT]
        far=np.full(q.shape,999.); iy=yy.copy(); ix=xx.copy(); step=.04
        for t in np.arange(0,1.,step):
            here=(q>=t+step)&(q<t+2*step)
            low=nd.binary_erosion(q<t+.004,iterations=4,border_value=1)
            if not here.any() or not low.any(): continue
            r,(jy,jx)=nd.distance_transform_edt(~low,return_indices=True); far[here]=r[here]; iy[here]=jy[here]; ix[here]=jx[here]
        cover=far<86; base=q[iy,ix]
        # the picture is mirrored over the edge, and gets softer the deeper it goes under
        my=np.clip(2*iy-yy,0,h-1); mx=np.clip(2*ix-xx,0,OUT-1); ok=np.abs(q[my,mx]-base)<.045; my=np.where(ok,my,iy); mx=np.where(ok,mx,ix)
        fill=np.where(cover[...,None],rgb[my,mx],rgb); w=cover.astype(float)
        soft=np.stack([nd.gaussian_filter(fill[...,c]*w,4)/(nd.gaussian_filter(w,4)+1e-4) for c in range(3)],-1); k=np.clip(far/24,.15,.85)[...,None]
        flat=np.stack([nd.gaussian_filter(rgb[...,c],14) for c in range(3)],-1); near=nd.binary_dilation(cover,iterations=14); plate=np.where(cover[...,None],fill*(1-k)+soft*k,np.where(near[...,None],rgb,flat))
        back=np.where(cover,np.minimum(base,q),q)
        # where there really is an edge, and not a slope: only there the picture may be looked past
        jump=(nd.maximum_filter(q,3)-nd.minimum_filter(q,3))>.03; lab,n=nd.label(jump,np.ones((3,3))); jump=np.isin(lab,np.where(nd.sum(jump,lab,range(n+1))>24)[0])&(lab>0)
        cliff=nd.gaussian_filter(nd.binary_dilation(jump,iterations=6).astype(float),1)
        Image.fromarray((np.concatenate([q,back,cliff])*255+.5).astype("uint8")).save(SRC+s.name+"-d.webp",quality=92,method=6)
        Image.fromarray(np.clip(plate,0,255).astype("uint8")).save(SRC+s.name+"-b.webp",quality=62,method=6)
        # for looking at: outlines over the photo, the depth, the plate
        o=s.im.copy(); dr=ImageDraw.Draw(o)
        e=(nd.maximum_filter(d,3)-nd.minimum_filter(d,3))>.03; a=np.asarray(o).copy(); a[e]=(255,40,90); o=Image.fromarray(a)
        o.save(S+f"/o_{s.name}.jpg",quality=86); Image.fromarray((q*255).astype("uint8")).save(S+f"/d_{s.name}.png"); Image.fromarray(np.clip(plate,0,255).astype("uint8")).save(S+f"/p_{s.name}.jpg",quality=85)
S=sys.argv[1]
def registan():
    s=Scene("registan"); sky=s.sky([(.5,.1),(.45,.4),(.68,.4),(.33,.3),(.65,.7),(.34,.7),(.72,.75),(.46,.72),(.3,.62),(.95,.2)],22); s.put(~sky,.27); P=s.poly
    b=np.interp(s.X,[0,.1,.28,.322,.37,.68,.735,.76,.79,.94,1],[.80,.78,.47,.42,.28,.28,.41,.45,.50,.78,.74]); y0=np.interp(s.X,[0,.28,.33,.72,.79,1],[.914,.905,.893,.893,.898,.908])
    s.put(s.Y>y0,b+(1-b)*np.clip((s.Y-y0)/(1-y0),0,1)**.6)
    # Tilla-Kari, far
    dome=P([(.4035,.765),(.4035,.72),(.41,.70),(.42,.685),(.4305,.6765),(.44,.684),(.448,.70),(.4525,.72),(.4515,.765)]); s.round(dome,.215,.035,1)
    s.put(P([(.384,.768),(.476,.768),(.476,.893),(.32,.893),(.322,.86),(.34,.835),(.366,.83)]),.26); s.put(P([(.6035,.765),(.694,.765),(.694,.893),(.6035,.893)]),.26)
    s.small([.3955,.4185,.441,.4635,.6175,.64,.6625,.685],.016,.784,.828,.014); s.small([.3955,.4185,.441,.4635,.6175,.64,.6625,.685],.016,.84,.88,.014)
    s.round(P([(.3685,.745),(.373,.733),(.378,.728),(.383,.733),(.3865,.745),(.385,.80),(.382,.88),(.366,.88),(.3675,.80)]),.262,.02); s.round(P([(.692,.745),(.695,.735),(.70,.728),(.705,.735),(.7085,.745),(.7095,.80),(.712,.872),(.694,.872)]),.262,.02)
    s.put(P([(.4775,.667),(.603,.667),(.603,.893),(.4765,.893)]),.29)
    s.niche([(.5405,.712),(.553,.722),(.564,.736),(.571,.755),(.5725,.775),(.5725,.882),(.5065,.882),(.507,.775),(.5095,.755),(.516,.736),(.527,.722)],.07,.018,.018,.012)
    # Ulugbek, left
    s.put(P([(0,.50),(.064,.555),(.034,.875),(0,.90)])&~sky,.74)
    s.facade(P([(.066,.24),(.128,.235),(.04,.90),(0,.90),(0,.49),(.02,.505)])&~sky,((.068,.245),(-.05,.9)),((.118,.24),(.034,.85)),.62,.80)
    s.put(P([(.0,.505),(.0625,.553),(.034,.86),(0,.86)])&~sky,.72)
    s.put(P([(.29,.715),(.316,.705),(.31,.90),(.28,.90)]),.44)
    f=P([(.114,.236),(.145,.25),(.187,.32),(.3125,.512),(.3115,.53),(.3075,.60),(.2945,.72),(.2835,.80),(.284,.908),(0,.915),(0,.865),(.034,.852),(.0625,.553)])&~sky
    s.facade(f,((.118,.24),(.036,.85)),((.3115,.515),(.279,.90)),.80,.47)
    s.d=np.where(f,s.d+.035*np.sqrt(np.clip(1-((s.X-s.line((.1295,.24),(.047,.85),s.Y))/.0125)**2,0,1)),s.d)
    s.niche([(.2385,.482),(.225,.4855),(.20,.4965),(.18,.525),(.166,.562),(.158,.64),(.147,.74),(.139,.82),(.133,.893),(.2465,.893),(.2535,.82),(.2625,.70),(.2665,.63),(.2635,.57),(.253,.52)],.24,.02,.055,.02)
    s.small([.0955],.03,.665,.82,.012)
    s.round(P([(.3115,.536),(.3415,.536),(.3385,.553),(.3355,.565),(.3345,.60),(.3305,.70),(.3265,.80),(.3225,.90),(.299,.90),(.303,.82),(.3085,.70),(.313,.60),(.3165,.565),(.314,.553)]),.40,.04)
    s.round(P([(-.03,0),(.0425,0),(.0415,.035),(.0345,.048),(.0185,.063),(.012,.10),(.002,.135),(-.03,.2)])&~sky,.88,.06)
    # Sher-Dor, right
    s.round(P([(.945,.44),(.9485,.385),(.955,.35),(.968,.32),(.99,.285),(1.03,.27),(1.03,.55),(.962,.53)])&~sky,.56,.05)
    s.put(P([(.742,.722),(.765,.70),(.765,.87),(.747,.87)]),.45)
    s.facade(P([(.885,.225),(.912,.228),(.9165,.272),(.9385,.274),(.945,.35),(.952,.44),(.966,.54),(1,.52),(1,.87),(.94,.87)])&~sky,((.888,.235),(.942,.795)),((.94,.275),(1.0,.8)),.75,.60)
    s.put(P([(.9295,.548),(1,.475),(1,.87),(.94,.87)])&~sky,.70)
    f=P([(.7445,.498),(.758,.475),(.87,.236),(.89,.228),(.9295,.55),(.945,.79),(.95,.87),(.757,.87),(.7575,.72),(.751,.60)])&~sky
    s.facade(f,((.746,.50),(.761,.86)),((.888,.235),(.942,.795)),.44,.77)
    s.d=np.where(f,s.d+.035*np.sqrt(np.clip(1-((s.X-s.line((.880,.235),(.934,.795),s.Y))/.0115)**2,0,1)),s.d)
    s.niche([(.8025,.502),(.793,.525),(.785,.555),(.7805,.60),(.781,.66),(.7845,.75),(.790,.86),(.8735,.86),(.8685,.76),(.8605,.67),(.852,.585),(.8465,.55),(.836,.525),(.822,.509)],.20,.055,.018,.02)
    s.round(P([(.7115,.557),(.738,.553),(.735,.575),(.7365,.62),(.7425,.67),(.7475,.71),(.7435,.72),(.7455,.80),(.7485,.872),(.7315,.872),(.728,.78),(.7235,.68),(.719,.60),(.7175,.58)]),.40,.04)
    s.put(P([(.79,.885),(.815,.862),(1,.853),(1,.910),(.79,.90)]),np.interp(s.X,[.79,.94,1],[.50,.78,.74]))
    s.round(P([(.9505,.105),(.9535,.082),(.966,.06),(.985,.038),(1.04,.02),(1.04,.40),(.9965,.36),(.985,.24),(.9745,.155),(.9685,.125),(.957,.115)])&~sky,.88,.07)
    s.save()
def night():
    s=Scene("night"); sky=s.sky([(.5,.1),(.5,.4),(.1,.2),(.95,.1),(.33,.55),(.65,.55),(.42,.5),(.1,.5),(.97,.35),(.316,.62),(.69,.62),(.62,.6)],24); s.put(~sky,.28); P=s.poly
    b=np.interp(s.X,[0,.17,.205,.288,.315,.69,.7215,.80,.88,1],[.73,.72,.64,.46,.29,.29,.46,.66,.67,.67]); y0=np.interp(s.X,[0,.2,.288,.32,.69,.72,.80,.88,1],[.835,.812,.783,.752,.752,.768,.79,.80,.81])
    s.put(s.Y>y0,b+(1-b)*np.clip((s.Y-y0)/(1-y0),0,1)**.6)
    s.round(P([(.3425,.645),(.3425,.58),(.347,.555),(.357,.537),(.3715,.519),(.386,.537),(.3955,.555),(.3985,.58),(.3985,.645)]),.225,.035,1)
    s.put(P([(.34,.643),(.441,.643),(.441,.757),(.324,.757)]),.27); s.put(P([(.5785,.643),(.678,.643),(.678,.757),(.5785,.757)]),.27)
    s.small([.3545,.3785,.4025,.427,.589,.614,.638,.662],.0175,.659,.702,.014); s.small([.3545,.3785,.589],.0175,.716,.755,.014)
    s.round(P([(.3245,.62),(.327,.606),(.333,.60),(.339,.606),(.3415,.62),(.3415,.70),(.324,.70)]),.272,.02); s.round(P([(.6765,.615),(.679,.607),(.685,.60),(.691,.607),(.6935,.615),(.694,.75),(.678,.75)]),.272,.02)
    s.put(P([(.441,.538),(.5785,.538),(.5785,.757),(.441,.757)]),.30)
    s.niche([(.508,.583),(.522,.593),(.533,.608),(.540,.63),(.542,.655),(.542,.757),(.4745,.757),(.4745,.655),(.477,.63),(.484,.608),(.495,.593)],.08,.018,.018,.012)
    # left
    s.round(P([(.062,.582),(.075,.562),(.085,.542),(.10,.527),(.1175,.518),(.14,.53),(.15,.582)])&~sky,.56,.05,1)
    s.put(P([(-.01,.575),(.14,.57),(.14,.832),(-.01,.835)])&~sky,.73)
    s.facade(P([(.174,.343),(.213,.342),(.206,.815),(.17,.825)])&~sky,((.176,.345),(.17,.82)),((.213,.345),(.206,.81)),.54,.63)
    s.put(P([(.1735,.57),(.199,.578),(.198,.80),(.21,.815),(.17,.825)]),.68)
    f=P([(.202,.342),(.223,.342),(.241,.37),(.2935,.436),(.2905,.60),(.288,.782),(.234,.805),(.207,.812),(.198,.79)])&~sky
    s.facade(f,((.208,.345),(.200,.81)),((.2935,.44),(.288,.78)),.64,.45)
    s.niche([(.2595,.459),(.251,.482),(.242,.515),(.2365,.555),(.2345,.64),(.232,.74),(.2305,.795),(.2665,.785),(.2695,.72),(.2725,.62),(.2725,.575),(.2705,.535),(.2665,.495)],.15,.006,.024,.012)
    s.round(P([(.2915,.437),(.311,.437),(.3085,.45),(.305,.46),(.3065,.60),(.3075,.765),(.2905,.765),(.2925,.46)]),.42,.035)
    s.round(P([(.1355,.243),(.15,.234),(.172,.234),(.192,.252),(.187,.268),(.1795,.285),(.1785,.33),(.1765,.45),(.1745,.60),(.1725,.72),(.172,.834),(.1235,.834),(.128,.765),(.128,.725),(.135,.60),(.1405,.45),(.1455,.335),(.147,.285),(.1395,.268)]),.72,.08)
    # right
    s.round(P([(.8605,.41),(.8665,.385),(.8765,.366),(.887,.385),(.902,.395),(.916,.418),(.9245,.445),(.926,.47),(.923,.50),(.9245,.56),(.866,.56),(.863,.50)]),.58,.06)
    s.put(P([(.865,.553),(.9465,.55),(.9465,.572),(1.01,.575),(1.01,.81),(.87,.80)])&~sky,.67)
    s.facade(P([(.788,.31),(.829,.313),(.834,.795),(.797,.79)])&~sky,((.79,.315),(.80,.79)),((.828,.315),(.834,.79)),.65,.57)
    s.put(P([(.80,.577),(.829,.56),(.833,.795),(.80,.79)]),.655)
    f=P([(.7205,.418),(.79,.312),(.7955,.312),(.8005,.60),(.8015,.79),(.778,.792),(.7215,.772)])&~sky
    s.facade(f,((.7215,.42),(.7225,.77)),((.793,.315),(.801,.785)),.45,.66)
    s.niche([(.753,.472),(.747,.495),(.742,.53),(.739,.575),(.7395,.65),(.7415,.77),(.7775,.784),(.777,.70),(.776,.61),(.7755,.57),(.7705,.525),(.7625,.491)],.15,.024,.006,.012)
    s.round(P([(.6925,.452),(.7215,.452),(.7185,.465),(.715,.478),(.7175,.56),(.7215,.70),(.7215,.768),(.7005,.766),(.7005,.65),(.6985,.53),(.6985,.478),(.695,.465)]),.42,.035)
    s.round(P([(.8155,.296),(.822,.283),(.84,.275),(.858,.281),(.8635,.292),(.859,.312),(.8555,.325),(.8575,.39),(.8625,.48),(.868,.58),(.8735,.67),(.879,.74),(.881,.799),(.8315,.799),(.8305,.70),(.8295,.58),(.828,.45),(.826,.325),(.8195,.312)]),.65,.08)
    s.save()
def khiva():
    s=Scene("khiva"); sky=s.sky([(.5,.1),(.1,.3),(.9,.3),(.55,.4),(.3,.4),(.8,.4)],20); s.put(~sky,.1); P=s.poly
    s.ground((s.Y>.462)&~sky,[(.462,.10),(.50,.13),(.555,.20),(.65,.33),(.75,.46),(.85,.60),(1,.78)])
    s.put(P([(.047,.453),(.121,.451),(.122,.565),(.05,.572)]),.23); s.niche([(.086,.488),(.098,.505),(.1055,.525),(.1055,.565),(.0635,.57),(.0635,.525),(.072,.505)],.05,.008,.008,.006)
    s.round(P([(.76,.505),(.763,.48),(.775,.458),(.793,.448),(.81,.458),(.825,.475),(.83,.503)]),.23,.03,1)
    s.put(P([(.763,.505),(.84,.505),(.84,.588),(.763,.575)]),.26); s.put(P([(.95,.50),(1,.50),(1,.60),(.95,.60)]),.27)
    s.put(P([(.8385,.422),(.949,.4185),(.951,.46),(.957,.5),(.951,.602),(.8385,.592)]),.285)
    s.niche([(.894,.473),(.908,.487),(.9195,.51),(.9205,.594),(.8695,.588),(.8665,.51),(.879,.487)],.08,.012,.012,.008)
    s.round(P([(.6755,.352),(.70,.348),(.7505,.35),(.7545,.41),(.7605,.48),(.7645,.545),(.764,.573),(.715,.571),(.6655,.565),(.6665,.52),(.6695,.46),(.6725,.40)]),.27,.08)
    # the painted portico and the round well
    s.put(P([(.654,.61),(.68,.605),(.74,.60),(.945,.62),(.944,.70),(.923,.755),(.655,.72)]),.47)
    s.niche([(.687,.655),(.866,.665),(.866,.76),(.70,.79),(.687,.77)],.12,.012,.012,.008)
    s.round(P([(.5135,.765),(.522,.745),(.55,.733),(.592,.728),(.635,.735),(.665,.75),(.672,.77),(.668,.80),(.60,.82),(.56,.82),(.52,.795)]),.50,.04); s.niche([(.54,.757),(.56,.745),(.592,.742),(.622,.746),(.6415,.76),(.63,.777),(.60,.788),(.565,.782)],.09,.012,.012,.008)
    # the long wall on the left
    s.put(P([(.09,.635),(.335,.855),(.30,.87),(.145,.955),(.08,.83),(.08,.65)]),np.interp(s.X,[.08,.335],[.50,.66]))
    s.put(P([(0,.722),(.018,.725),(.026,.755),(.028,.79),(0,.795)]),.66); s.put(P([(0,.79),(.055,.785),(.065,.82),(.072,.868),(0,.88)]),.74)
    def merlons(rows,below):
        pts=[]
        for xl,xr,px,py,g in rows:
            h=.034; pts+=[(xl,g),(xl+.002,py+h),(px-(px-xl)*.45,py+h*.42),(px,py),(px+(xr-px)*.45,py+h*.42),(xr-.002,py+h),(xr,g)]
        return pts+below
    s.put(P(merlons([(.139,.177,.155,.879,.945),(.187,.230,.208,.859,.928),(.240,.283,.262,.849,.915),(.288,.329,.308,.844,.90),(.332,.371,.349,.819,.885),(.374,.412,.391,.810,.87),(.413,.451,.43,.800,.855),(.4505,.488,.468,.792,.84)],[(.52,.832),(.53,.835),(.145,.97)])),np.interp(s.X,[.14,.53],[.80,.64]))
    s.put(P([(.145,.955),(.53,.83),(.56,.85),(.30,1),(.13,1)]),np.interp(s.X,[.14,.53],[.82,.66]))
    near=[(.207,.273,.232,.944,1.0),(.2765,.341,.301,.917,.985),(.340,.400,.365,.894,.965),(.401,.4595,.425,.871,.955),(.456,.513,.48,.849,.935),(.505,.557,.53,.829,.915),(.559,.6085,.575,.815,.895),(.603,.654,.628,.803,.88),(.648,.6955,.668,.791,.865),(.6885,.735,.71,.781,.86),(.728,.771,.75,.771,.845),(.762,.806,.782,.763,.835),(.798,.8385,.818,.753,.83),(.830,.872,.846,.742,.812),(.865,.901,.882,.738,.80),(.902,.9495,.93,.751,.815),(.9525,1.01,.985,.769,.825)]
    s.put(P(merlons(near,[(1.01,1.02),(.20,1.02)])),np.interp(s.X,[.2,.9,1],[.88,.64,.66]))
    m=P([(.60,1.02),(.80,.905),(.885,.855),(1.02,.92),(1.02,1.02)]); s.put(m,np.interp(s.Y,[.85,1],[.64,1]))
    s.put(P([(0,.87),(.115,.858),(.133,.88),(.139,.93),(.145,1.02),(0,1.02)]),.95)
    s.save()
def zinda():
    s=Scene("zinda"); sky=s.sky([(.6,.1),(.7,.1),(.55,.3),(.72,.6)],34); s.put(~sky,.2); P=s.poly
    s.round(P([(.50,.50),(.53,.50),(.555,.475),(.5765,.458),(.581,.455),(.5785,.42),(.5845,.375),(.590,.42),(.588,.455),(.615,.472),(.645,.50),(.665,.54),(.685,.59),(.70,.65),(.708,.70),(.712,.77),(.74,.785),(.712,.82),(.70,.91),(.50,.91)]),.13,.07)
    s.round(P([(.683,.905),(.692,.865),(.71,.82),(.73,.79),(.75,.775),(.79,.775),(.79,1.01),(.73,1.01),(.733,.905)]),.22,.04)
    s.put(P([(.52,.908),(.7335,.905),(.7335,1.01),(.52,1.01)]),.33)
    R=P([(.7215,.217),(.76,.105),(.80,.0),(1.01,-.01),(1.01,1.01),(.7665,1.01),(.7605,.88),(.7525,.72),(.7445,.55),(.737,.40),(.7285,.25)])
    s.facade(R,((.7235,.215),(.764,1)),((1,.2),(1,1)),.52,.95)
    s.niche([(.791,.381),(.7845,.42),(.779,.48),(.775,.55),(.7755,.65),(.782,.80),(.7925,1.01),(.8545,1.01),(.846,.84),(.838,.70),(.829,.57),(.818,.47),(.805,.41)],.15,.006,.03,.012)
    s.niche([(.8895,.135),(.8815,.20),(.8765,.28),(.8765,.40),(.883,.60),(.90,1.01),(.945,1.01),(.932,.70),(.922,.45),(.9125,.26),(.90,.175)],.17,.006,.022,.012)
    L=P([(-.01,-.01),(.518,-.01),(.521,.25),(.5235,.55),(.527,.80),(.531,1.01),(-.01,1.01)]); s.put(L,np.interp(s.X,[0,.43,.455,.53],[.97,.86,.80,.58]))
    s.niche([(.243,.332),(.225,.345),(.20,.37),(.183,.405),(.1725,.45),(.169,.50),(.1695,1.02),(.317,1.02),(.316,.60),(.312,.50),(.303,.44),(.288,.395),(.265,.355)],.30,.012,.085,.02)
    s.put(P([(-.01,-.01),(.027,-.01),(.027,1.01),(-.01,1.01)]),1.)
    s.save()
def chimgan():
    s=Scene("chimgan"); sky=s.sky([(.5,.02),(.1,.05),(.9,.1)],15); g=nd.gaussian_filter(s.rgb.mean(2),14); g=(g-nd.gaussian_filter(g,90))/90
    s.put(~sky,np.interp(s.Y,[.1,.5,.60],[.08,.17,.22])+.05*np.clip(g,-1,1)*np.clip((.6-s.Y)/.1,0,1))
    edge=.60+.018*np.sin(s.X*37)+.012*np.sin(s.X*91+1); t=np.clip((s.Y-edge)/.035,0,1); t=t*t*(3-2*t); gr=np.interp(s.Y,[.60,.70,.72,1],[.40,.46,.52,1])
    s.d=np.where(sky,s.d,s.d*(1-t)+gr*t)
    h=[(.305,.588),(.322,.603),(.335,.604),(.345,.585),(.352,.563),(.362,.548),(.378,.538),(.40,.5355),(.425,.5355),(.445,.528),(.458,.529),(.48,.527),(.50,.5235),(.507,.522),(.5075,.515),(.5105,.511),(.5135,.52),(.5145,.527),(.521,.521),(.5255,.516),(.524,.53),(.5225,.537),(.5255,.57),(.5295,.595),(.5275,.608),(.522,.611),(.5165,.605),(.513,.59),(.505,.578),(.4985,.571),(.489,.58),(.479,.592),(.4715,.609),(.463,.622),(.4615,.632),(.4605,.67),(.4625,.70),(.4705,.7185),(.461,.7195),(.456,.71),(.4545,.67),(.452,.655),(.4465,.68),(.437,.70),(.429,.7135),(.427,.7205),(.4205,.719),(.424,.706),(.436,.69),(.443,.66),(.446,.624),(.425,.623),(.405,.617),(.4025,.635),(.3985,.655),(.396,.675),(.405,.70),(.415,.7185),(.4085,.7195),(.40,.70),(.3895,.678),(.384,.662),(.387,.645),(.385,.625),(.383,.614),(.377,.627),(.366,.655),(.361,.675),(.3585,.70),(.361,.718),(.352,.7185),(.352,.68),(.353,.655),(.3625,.622),(.3625,.60),(.36,.58),(.353,.595),(.341,.613),(.328,.617),(.315,.606)]
    m=P=s.poly(h); q=nd.distance_transform_edt(m); s.put(m,.50+.06*np.sqrt(np.clip(q/38,0,1)))
    s.save()
for n in sys.argv[2:]: globals()[n]()
