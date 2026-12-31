import numpy as np,pickle
from scipy.optimize import least_squares
from numba import njit
from phys import *
from ascent import *
MS0=MS_DRY+PS+PAY
@njit(cache=True)
def ship_acc(t,r,v,m,az,a,b,k,yaw,out):
    e,n,u=enu(r); 
    d=e*np.sin(az)+n*np.cos(az); d=v-u*(v*u).sum(); d/=np.sqrt((d*d).sum()); c=np.array([d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]])
    tau=(t-140)/348; tn=a+b*tau; ax=d+u*tn+c*yaw; ax/=np.sqrt((ax*ax).sum())
    T=0.;md=0.
    if t>=140:
        kk=k*min(1.,.4+(t-140)/4)
        if t>470: kk*=1-.35*(t-470)/18      # throttle down before SECO
        T=(3*278+3*275)*9806.65*kk; md=T/(362*9.80665)
    h=np.sqrt((r*r).sum())-RE; V=np.sqrt((v*v).sum()); q=.5*rho(h)*V*V
    if out is not None: out[0]=q;out[1]=T/m;out[2]=V/cs(h);out[3]=T/((3*278+3*275)*9806.65);out[4:7]=ax
    return grav(r,v)+ax*T/m-v/V*q*.25*63.6/m,md
@njit(cache=True)
def ship(r,v,az,a,b,k,yaw,t0,dt,N,m,save):
    t=t0;o=np.zeros(7)
    for i in range(N+1):
        ship_acc(t,r,v,m,az,a,b,k,yaw,o); save[i,0]=t;save[i,1:4]=r;save[i,4:7]=v;save[i,7]=m;save[i,8:15]=o
        if i==N:break
        a1,md=ship_acc(t,r,v,m,az,a,b,k,yaw,None);a2,_=ship_acc(t+dt/2,r+v*dt/2,v+a1*dt/2,m,az,a,b,k,yaw,None);a3,_=ship_acc(t+dt/2,r+v*dt/2+a1*dt*dt/4,v+a2*dt/2,m,az,a,b,k,yaw,None);a4,_=ship_acc(t+dt,r+v*dt+a2*dt*dt/2,v+a3*dt,m,az,a,b,k,yaw,None)
        r=r+v*dt+(a1+a2+a3)*dt*dt/6;v=v+(a1+2*a2+2*a3+a4)*dt/6;m-=md*dt;t+=dt
    return save
@njit(cache=True)
def stage_gap(r,v,m,dt,N,save):  # 138-140 five centre engines, stacked
    t=138.;o=np.zeros(7)
    for i in range(N+1):
        V=np.sqrt((v*v).sum());ax=v/V;T=5*.5*280*9806.65; save[i,0]=t;save[i,1:4]=r;save[i,4:7]=v;save[i,7]=m
        h=np.sqrt((r*r).sum())-RE;save[i,8]=.5*rho(h)*V*V;save[i,9]=T/m;save[i,10]=V/cs(h);save[i,11]=.5;save[i,12:15]=ax
        if i==N:break
        a=grav(r,v)+ax*T/m; r=r+v*dt+a*dt*dt/2; v=v+a*dt; m-=T/(350*9.80665)*dt; t+=dt
    return save
def coast(t,r,v,t1):  # two-body from ECEF state
    R,V=e2i(t,r,v); el=elements(R,V); return el
def ship_state(p,s1,az):
    a,b,k,yaw=p; dt=.25;N=int(round(348/dt)); g=s1; return ship(g[1:4]+72.3*g[12:15],g[4:7].copy(),az,a,b,k,yaw,140.,dt,N,MS0,np.zeros((N+1,15)))
def kep(el,dt): return orbit(el,dt)
def solve_ship(kick,az,tb,secoalt):
    s=run1(az,kick,tb[0],tb[1]); x=s[-1]; g=stage_gap(x[1:4].copy(),x[4:7].copy(),x[7],.25,8,np.zeros((9,15)))
    def f(p):
        S=ship_state(p,g[-1],az); y=S[-1]; R,V=e2i(488,y[1:4],y[4:7]); el=elements(R,V)
        r1,v1=kep(el,1556-488.); h1=np.linalg.norm(r1)-RE; vr=v1@r1/np.linalg.norm(r1)
        return [(h1-271e3)/1e3,(vr-0)/2,(np.degrees(el['i'])-30.5)*50,(np.linalg.norm(y[1:4])-RE-secoalt)/1e3]
    best=None
    for g0 in ([.35,-.35,.93,0.],[.6,-.6,.95,0.],[.2,-.1,.9,0]):
        q=least_squares(f,g0,x_scale=[.1,.1,.02,.02]); 
        if best is None or q.cost<best.cost: best=q
    return best,s,g
if __name__=='__main__':
    for kd in (3.0,3.4,3.8):
      for sa in (150e3,165e3):
        q,s,g=solve_ship(np.radians(kd),np.radians(109),(.75,.9),sa); S=ship_state(q.x,g[-1],np.radians(109)); y=S[-1];R,V=e2i(488,y[1:4],y[4:7]);el=elements(R,V)
        x=s[-1]; h=np.linalg.norm(S[:,1:4],axis=1)-RE
        print(kd,sa,'cost',round(q.cost,3),q.x.round(3),'v',np.linalg.norm(y[4:7])*3.6,'m',y[7]-MS0+PS,'perigee',el['a']*(1-el['e'])-RE,'apo',el['a']*(1+el['e'])-RE,'i',np.degrees(el['i']),'hmax',h.max(),'g',S[:,9].max()/9.8)
