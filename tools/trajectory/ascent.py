import numpy as np,sys
from numba import njit
from scipy.optimize import least_squares
from phys import *
from phys import _h
TF=9806.65
A=63.6
MB_DRY,PB,MS_DRY,PS,PAY=275e3,3650e3,165e3,1600e3,48e3
@njit(cache=True)
def cd(M):
    return np.interp(M,np.array([0,.6,.9,1.1,1.4,2,3,5,10.]),np.array([.26,.27,.36,.50,.46,.36,.28,.22,.20]))
@njit(cache=True)
def thr(t,a,b):   # booster throttle profile
    return np.interp(t,np.array([0.,30,48,62,74,118,138]),np.array([1.,1.,a,a,b,b,b*.8]))
@njit(cache=True)
def acc1(t,r,v,m,az,kick,a,b,out):
    e,n,u=enu(r); d=e*np.sin(az)+n*np.cos(az); h=np.sqrt((r*r).sum())-RE; V=np.sqrt((v*v).sum()); ro=rho(h);M=V/cs(h)
    if t<8: ax=u.copy()
    else:
        k=kick*min((t-8)/10,1.); ax=u*np.cos(k)+d*np.sin(k)
        if t>20:
            g=min((t-20)/6,1.); ax=ax*(1-g)+v/V*g; ax/=np.sqrt((ax*ax).sum())
    k=thr(t,a,b); p=np.exp(-h/7600.)
    T=33*k*(280-30*p)*TF; md=33*250*1e3*k/327.
    q=.5*ro*V*V
    ac=grav(r,v)+ax*T/m-(v/V*q*cd(M)*A/m if V>.1 else v*0)
    if out is not None:
        out[0]=q;out[1]=T/m;out[2]=M;out[3]=k; out[4:7]=ax
    return ac,md
@njit(cache=True)
def boost(az,kick,a,b,r0,dt,save,N):
    r=r0.copy();v=np.zeros(3);m=275e3+3650e3+165e3+1600e3+48e3; t=0.; o=np.zeros(7)
    for i in range(N+1):
        acc1(t,r,v,m,az,kick,a,b,o)
        save[i,0]=t;save[i,1:4]=r;save[i,4:7]=v;save[i,7]=m;save[i,8:15]=o
        if i==N: break
        a1,md=acc1(t,r,v,m,az,kick,a,b,None); a2,_=acc1(t+dt/2,r+v*dt/2,v+a1*dt/2,m-md*dt/2,az,kick,a,b,None)
        a3,_=acc1(t+dt/2,r+v*dt/2+a1*dt*dt/4,v+a2*dt/2,m-md*dt/2,az,kick,a,b,None); a4,md=acc1(t+dt,r+v*dt+a2*dt*dt/2,v+a3*dt,m-md*dt,az,kick,a,b,None)
        r=r+v*dt+(a1+a2+a3)*dt*dt/6; v=v+(a1+2*a2+2*a3+a4)*dt/6; m-=md*dt; t+=dt
    return save
def run1(az,kick,a,b,dt=.25,T=138.):
    N=int(round(T/dt)); return boost(az,kick,a,b,SITE*(1+20/RE),dt,np.zeros((N+1,15)),N)
if __name__=='__main__':
    for kick in (3,4.5,6,8):
        s=run1(np.radians(109),np.radians(kick),.75,.9); x=s[-1]; r,v=x[1:4],x[4:7]; e,n,u=enu(r)
        iq=s[:,8].argmax(); print(kick,'alt',np.linalg.norm(r)-RE,'v',np.linalg.norm(v)*3.6,'gam',np.degrees(np.arcsin(v@u/np.linalg.norm(v))),'mB res',x[7]-275e3-1813e3,'maxq',s[iq,0],s[iq,8],'g',s[:,9].max()/9.81, 'dr',RE*np.arccos(r@SITE/np.linalg.norm(r)/np.linalg.norm(SITE))/1e3)
