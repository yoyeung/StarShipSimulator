import json,pickle
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d as gf
from entry3 import *
D=pickle.load(open('stage1.pkl','rb'));u0,X,O=pickle.load(open('stage2.pkl','rb'))
unit=lambda x:x/np.linalg.norm(x)
R=lambda x,k:[round(float(v),k) for v in x]
E_,N_,U_=enu(SITE)
def land(p0,v0,base,T,t1,dt,hold):
    tgt=SITE*(1+base/RE);d=p0-tgt;x0,y0,z0=d@E_,d@N_,d@U_;vx,vy,vz=v0@E_,v0@N_,v0@U_;ts=np.arange(0,T+1e-9,dt)
    def z(v1):
        f=PchipInterpolator([0,hold,t1,t1+(T-t1)*.45,T-1.2,T],[vz,vz,-v1,-v1*.42,-v1*.07-.5,0]);F=f.antiderivative();return z0+F(ts)-F(0)
    v1=brentq(lambda v:z(v)[-1],1,200);zz=z(v1)
    def qu(x0,v0): 
        t=ts;return x0+v0*t+(-20*x0-12*v0*T)/(2*T**3)*t**3+(30*x0+16*v0*T)/(2*T**4)*t**4+(-12*x0-6*v0*T)/(2*T**5)*t**5
    x,y=qu(x0,vx),qu(y0,vy);pos=tgt+np.outer(x,E_)+np.outer(y,N_)+np.outer(zz,U_);vel=np.gradient(pos,dt,axis=0);acc=np.gradient(vel,dt,axis=0);acc=gf(acc,2,axis=0)
    print('land v1 %.1f'%v1,'off',R((x0,y0,z0),0),'amax %.1f'%np.linalg.norm(acc,axis=1).max(),'x',R((x.min(),x.max(),y.min(),y.max()),0));return ts,pos,vel,acc
def row(t,r,nose,bel,v,thr,prop,g,extra_h=None):
    h=np.linalg.norm(r)-RE;V=np.linalg.norm(v);return [round(t,2)]+R(r,2)+R(nose,4)+R(bel,4)+[round(h,1),round(V,2),round(V/cs(h),3),round(.5*rho(h)*V*V,1),round(float(g),2),round(float(thr),3),round(prop/1e3,1)]
def bel_of(nose,ref): return unit(ref-nose*(ref@nose))
smooth=lambda s:max(0,min(1,s))**2*(3-2*max(0,min(1,s)))
def slerp(a,b,s):
    a,b=unit(a),unit(b);w=np.arccos(np.clip(a@b,-1,1))
    if w<1e-5:return b
    return (np.sin((1-s)*w)*a+np.sin(s*w)*b)/np.sin(w)
az=np.radians(109);DR=E_*np.sin(az)+N_*np.cos(az)
MS=165e3+1600e3+48e3
# ----- booster / stack
B=[];tw=-DR   # belly (tiles) faces uprange? tiles point downrange-down side
for x in D['asc'][::2]: B.append(row(x[0],x[1:4],x[12:15],bel_of(x[12:15],DR),x[4:7],x[11],x[7]-275e3-MS,x[9]/9.81))
for x in D['gap'][2:-1:2]: B.append(row(x[0],x[1:4],x[12:15],bel_of(x[12:15],DR),x[4:7],x[11],x[7]-275e3-MS,x[9]/9.81))
Bo=D['boo'];last=None
for i,x in enumerate(Bo[::1]):
    t=x[0]
    if t>146 and i%2 and t<364: continue
    nose=x[12:15].copy()
    if 180<=t<=200:   # after boostback: swing to engines-first
        n0=Bo[np.searchsorted(Bo[:,0],180)][12:15];nose=slerp(n0,-unit(x[4:7]),smooth((t-180)/20))
    if t>340: nose=slerp(nose,unit(x[1:4]),.35*smooth((t-340)/24))
    ref=last if last is not None else DR; b=bel_of(nose,ref);last=b
    B.append(row(t,x[1:4],nose,b,x[4:7],x[11] if t<182 else 0,x[7]-275e3,x[9]/9.81))
y=Bo[-1];tb,pb,vb,ab=land(y[1:4],y[4:7],30.,25.,9.6,.25,.7);m=y[7];nose0=np.array(B[-1][4:7]);cum=0
for i in range(1,len(tb)):
    Th=ab[i]-grav(pb[i],vb[i]);T=np.linalg.norm(Th);m-=m*T/(340*9.81)*.25;ne=11 if tb[i]<9.6 else 2
    n=slerp(nose0,unit(unit(Th)*.35+U_*.65),smooth(tb[i]/3));
    if tb[i]>19: n=slerp(n,U_,smooth((tb[i]-19)/4))
    last=bel_of(n,last);B.append(row(364+tb[i],pb[i],n,last,vb[i],max(.4,min(1,m*T/(ne*2.6e6))),m-275e3,T/9.81))
print('booster landed prop',m-275e3)
# ----- ship ascent
S1=[]
for x in D['ship'][::2]: S1.append(row(x[0],x[1:4],x[12:15],bel_of(x[12:15],-unit(x[1:4])),x[4:7],x[11],x[7]-165e3-48e3,x[9]/9.81))
mS=D['ship'][-1,7];print('SECO prop',mS-213e3)
def erow(t,Ri,Vi,ax,a,m):
    r,v=i2e(t,Ri,Vi);rn,_=i2e(t,ax,ax*0);return row(t,r,unit(rn),bel_of(unit(rn),-unit(r)),v,.6,m,a/9.81)
S2=[];
for t,Ri,Vi,ax,A in O['ins'][::4]: S2.append(erow(t,Ri,Vi,ax,A,mS-213e3-(t-1556)*mS*A/(360*9.81)))
mI=mS-20*mS*np.hypot(*O['insdv'])/20/(360*9.81)-48e3
S3=[]
for t,Ri,Vi,ax,A in O['deo'][::4]: S3.append(erow(t,Ri,Vi,ax,A,mI-165e3-(t-77727)*mI*A/(360*9.81)))
mD=mI*(1-O['dv']/(360*9.81));print('prop at entry (before margin)',mD-165e3)
mE=mD
# ----- entry
S4=[];n=len(X);uu=gf(X[:,12],24);ww=gf(X[:,13],24);bank=np.arctan2(ww,np.maximum(uu,.1))
bank=gf(bank*np.clip(X[:,11]/.6,0,1),20);alp=np.radians(np.interp(X[:,9],[.5,1.2,3,30],[88,80,68,62]))
for i in range(0,n,2):
    v=unit(X[i,4:7]);up=unit(X[i,1:4]);L0=unit(up-v*(v@up));sd=unit(np.cross(v,up));c=np.cos(bank[i]);L=L0*c+sd*np.sin(bank[i]);a=alp[i]
    S4.append(row(79801+X[i,0],X[i,1:4],v*np.cos(a)+L*np.sin(a),v*np.sin(a)-L*np.cos(a),X[i,4:7],0,mE-165e3,X[i,11]/9.81*np.hypot(1,np.hypot(X[i,12],X[i,13]))))
x=X[-1];ts,ps,vs,as_=land(x[1:4],x[4:7],58.,18.,9.,.2,1.4);n0=np.array(S4[-1][4:7]);last=np.array(S4[-1][7:10]);ax_=unit(np.cross(n0,U_));m=mE
for i in range(1,len(ts)):
    t=ts[i];th=np.arccos(np.clip(n0@U_,-1,1))
    ang=th*np.interp(t,[0,.8,2,3.2,4.4,6,8,18],[0,.05,.45,.95,1.13,1.05,1.,1.]); 
    c,s_=np.cos(ang),np.sin(ang);nz=n0*c+np.cross(ax_,n0)*s_+ax_*(ax_@n0)*(1-c)
    Th=as_[i]-grav(ps[i],vs[i]);T=np.linalg.norm(Th);m-=m*T/(340*9.81)*.2;last=bel_of(nz,last)
    S4.append(row(81111+t,ps[i],nz,last,vs[i],max(.4,min(1,m*T/((3 if t<10 else 2)*2.6e6))),m-165e3,T/9.81))
print('ship landed prop',m-165e3)
el=lambda e:{k:float(v) for k,v in e.items()}
J=dict(cols='t x y z nx ny nz bx by bz h v mach q g thr prop'.split(),site=[25.99667,-97.15770],RE=RE,
 booster=B,ship1=S1,ship2=S2,ship3=S3,ship4=S4,
 el0=dict(el(O['el0']),t0=488),el1=dict(el(O['el']),t0=1576),el2=dict(el(O['eld']),t0=77737))
json.dump(J,open('stage3.json','w'),separators=(',',':'))
import os;print('size',os.path.getsize('stage3.json')/1e3,'KB',len(B),len(S1),len(S4))
for nme in('el1',):e=J[nme];print('orbit %.0f x %.0f km i %.2f'%((e['a']*(1-e['e'])-RE)/1e3,(e['a']*(1+e['e'])-RE)/1e3,np.degrees(e['i'])))
for nm in ('booster','ship1','ship4'):
    A=np.array(J[nm]);dt=np.diff(A[:,0]);sp=np.linalg.norm(np.diff(A[:,1:4],axis=0),axis=1)/dt;err=np.abs(sp-(A[1:,11]+A[:-1,11])/2);print(nm,'max speed inconsistency',err.max().round(1),'at',A[err.argmax(),0],'nose step max deg',np.degrees(np.arccos(np.clip((A[1:,4:7]*A[:-1,4:7]).sum(1),-1,1))).max().round(1))
    print('   ',[(int(A[k,0]),round(A[k,10]/1e3,1),round(A[k,11]*3.6)) for k in np.linspace(0,len(A)-1,12).astype(int)])
# ---- post: smooth flip attitude, roll-align for the catch arms
def post(key,rng,sig,talign,alignT):
    A=J[key];T=np.array([r[0] for r in A]);Nn=np.array([r[4:7] for r in A]);Bb=np.array([r[7:10] for r in A])
    if rng:
        t2=np.arange(rng[0]-6,rng[1]+6,.05);C=np.array([np.interp(t2,T,Nn[:,i]) for i in range(3)]).T;C=gf(C,sig/.05,axis=0)
        k=(T>rng[0])&(T<rng[1]);w=np.clip(np.minimum((T-rng[0])/1.,(rng[1]-T)/1.),0,1)[:,None]
        for i in np.where(k)[0]:
            c=np.array([np.interp(T[i],t2,C[:,j]) for j in range(3)]);Nn[i]=unit(Nn[i]*(1-w[i])+unit(c)*w[i])
    last=None
    for i in range(len(A)):
        b=bel_of(Nn[i],Bb[i] if (not rng or last is None or T[i]<rng[0]) else last)
        if T[i]>talign:
            tg=E_ if Bb[-1]@E_>0 else -E_;b=bel_of(Nn[i],slerp(b,tg,smooth((T[i]-talign)/alignT)))
        last=b;A[i][4:7]=R(Nn[i],4);A[i][7:10]=R(b,4)
post('booster',(139.8,152.),1.1,366.,12.);post('ship4',None,0,81114.,8.)
for k in('booster','ship4'):
    A=np.array(J[k]);print(k,'final belly E,N',R((A[-1,7:10]@E_,A[-1,7:10]@N_),2),'nose·up',round(A[-1,4:7]@U_,3),'roll step max',np.degrees(np.arccos(np.clip((A[1:,7:10]*A[:-1,7:10]).sum(1),-1,1))).max().round(1))
J['val']=dict(maxq=float(D['asc'][D['asc'][:,8].argmax(),0]),insdv=float(np.hypot(*O['insdv'])),dv=float(O['dv']))
json.dump(J,open('stage3.json','w'),separators=(',',':'))
