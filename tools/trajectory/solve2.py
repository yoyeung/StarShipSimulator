import numpy as np,pickle
from scipy.optimize import least_squares
from numba import njit
from phys import *
from ascent import *
from solve1 import *
AZ=np.radians(109);KICK=np.radians(3.3);TB=(.80,.97)
# ---------- booster return
@njit(cache=True)
def nB(t): # engines lit
    if t<145: return 5
    if t<171: return 33
    if t<182: return 13
    return 0
@njit(cache=True)
def b_acc(t,r,v,m,p,site,out):
    k,al,da=p[0],p[1],p[2]; e,n,u=enu(r); V=np.sqrt((v*v).sum());h=np.sqrt((r*r).sum())-RE
    to=site-r; to=to-u*(to*u).sum(); to/=np.sqrt((to*to).sum()); c=np.array([to[1]*u[2]-to[2]*u[1],to[2]*u[0]-to[0]*u[2],to[0]*u[1]-to[1]*u[0]])
    ret=to*np.cos(al)+u*np.sin(al)+c*da
    vh=v/V; T=0.;kk=0.
    if t<145:   # flip: centre engines steer from prograde to boostback attitude
        s=(t-140)/5; s=s*s*(3-2*s); ang=s*np.pi*.97
        w=u-vh*(vh*u).sum(); w/=np.sqrt((w*w).sum()); ax=vh*np.cos(ang)+w*np.sin(ang); kk=.35
    elif t<182:
        ax=ret; kk=k*min(1.,.45+(t-145)/3)
        if t>171: kk=max(k,.75)
        if t>180: kk*=1-.6*(t-180)/2
    else: ax=-vh
    ax=ax/np.sqrt((ax*ax).sum()); T=nB(t)*kk*280*9806.65; md=T/(350*9.80665)
    q=.5*rho(h)*V*V; Cd=np.interp(V/cs(h),np.array([0,.8,1.2,2.,4.]),np.array([1.1,1.35,1.95,1.85,1.7])) if t>182 else .5
    D=v/V*q*Cd*78/m
    if t>200:   # small body lift from grid fins steers onto the pad
        D=D-c*(q*72/m*p[3])
    if out is not None: out[0]=q;out[1]=np.sqrt(((ax*T/m-D)**2).sum());out[2]=V/cs(h);out[3]=kk;out[4:7]=ax
    return grav(r,v)+ax*T/m-D,md
@njit(cache=True)
def booster(r,v,m,p,site,dt,N,save):
    t=140.;o=np.zeros(7)
    for i in range(N+1):
        b_acc(t,r,v,m,p,site,o);save[i,0]=t;save[i,1:4]=r;save[i,4:7]=v;save[i,7]=m;save[i,8:15]=o
        if i==N:break
        a1,md=b_acc(t,r,v,m,p,site,None);a2,_=b_acc(t+dt/2,r+v*dt/2,v+a1*dt/2,m,p,site,None);a3,_=b_acc(t+dt/2,r+v*dt/2+a1*dt*dt/4,v+a2*dt/2,m,p,site,None);a4,_=b_acc(t+dt,r+v*dt+a2*dt*dt/2,v+a3*dt,m,p,site,None)
        r=r+v*dt+(a1+a2+a3)*dt*dt/6;v=v+(a1+2*a2+2*a3+a4)*dt/6;m-=md*dt;t+=dt
    return save
if __name__=='__main__':
    q,s,g=solve_ship(KICK,AZ,TB,155e3)
    x=s[-1];print('MECO alt',np.linalg.norm(x[1:4])-RE,'v',np.linalg.norm(x[4:7])*3.6,'maxq t',s[s[:,8].argmax(),0],s[:,8].max(),'yaw',q.x)
    mb=g[-1,7]-MS0; e,n,u=enu(SITE); H=2150.
    aim=SITE*(1+H/RE)+e*850-n*380
    dt=.25;N=int((364-140)/dt)
    run=lambda p:booster(g[-1,1:4].copy(),g[-1,4:7].copy(),mb,np.array([p[0],p[1],p[2],0.]),SITE,dt,N,np.zeros((N+1,15)))
    def f(p):
        y=run(p)[-1];d=y[1:4]-aim; return [d@e/100,d@n/100,d@u/100]
    B=least_squares(f,[.5,.1,0],x_scale=[.05,.1,.02]); S=run(B.x);y=S[-1]
    h=np.linalg.norm(S[:,1:4],axis=1)-RE; eb,nb,ub=enu(y[1:4])
    print('booster',B.cost,B.x,'mass start',mb-275e3,'prop at LB',y[7]-275e3,'v',np.linalg.norm(y[4:7]),'venu',y[4:7]@eb,y[4:7]@nb,y[4:7]@ub,'apogee',h.max(),S[h.argmax(),0],'g',S[:,9].max()/9.8,'M',S[:,10].max())
    pickle.dump(dict(q=q.x,asc=s,gap=g,ship=ship_state(q.x,g[-1],AZ),boo=S,mb=mb),open('stage1.pkl','wb'))
