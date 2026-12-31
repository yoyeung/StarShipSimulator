import numpy as np,pickle
from scipy.optimize import least_squares,brentq
from phys import *
def vnb(R,V):
    t=V/np.linalg.norm(V);w=np.cross(R,V);w/=np.linalg.norm(w);return t,np.cross(w,t),w
def burn(R,V,dvt,dvn,T,t0,prof=lambda s:1.):
    # finite burn, constant accel along (t,n) ; returns state after T + samples
    dt=.25;N=int(round(T/dt));o=[]
    A=np.hypot(dvt,dvn)/T
    for i in range(N+1):
        t,n,w=vnb(R,V);ax=(t*dvt+n*dvn)/np.hypot(dvt,dvn);o.append((t0+i*dt,R.copy(),V.copy(),ax.copy(),A))
        if i==N:break
        g=lambda r:-MU*r/np.linalg.norm(r)**3
        a1=g(R)+ax*A;Rm=R+V*dt/2+a1*dt*dt/8;a2=g(Rm)+ax*A;R=R+V*dt+a2*dt*dt/2;V=V+a2*dt
    return R,V,o
def insert(D,alt_a,per):
    y=D['ship'][-1];R,V=e2i(488,y[1:4],y[4:7]);el0=elements(R,V);R,V=orbit(el0,1556-488.)
    def f(p):
        r,v,_=burn(R,V,p[0],p[1],20.,1556.);e=elements(r,v);return [(e['a']-RE-alt_a)/1e3,(e['a']*(1-e['e'])-RE-per)/1e3]
    best=None
    for g0 in ([95.,3.],[95.,-3.],[100,15.],[100,-15]):
        q=least_squares(f,g0)
        if q.cost<1e-6 and (best is None or np.hypot(*q.x)<np.hypot(*best.x)): best=q
    r,v,o=burn(R,V,*best.x,20.,1556.);return el0,elements(r,v),best.x,o
def deorbit(el,alt=100e3):
    R,V=orbit(el,77727-1576.)
    def h(dv):
        r,v,_=burn(R,V,-dv,0,10.,77727.);e=elements(r,v);r,v=orbit(e,79801-77737.);return np.linalg.norm(r)-RE-alt
    dv=brentq(h,20,250);r,v,o=burn(R,V,-dv,0,10.,77727.);return dv,elements(r,v),o
if __name__=='__main__':
    D=pickle.load(open('stage1.pkl','rb'))
    for aa in (268e3,270e3,272e3):
        el0,el,dv,o=insert(D,aa,264e3); d,eld,od=deorbit(el)
        print(aa,'ins dv',dv,'deorbit dv',d,'i',np.degrees(eld['i']))
        for dt in (0,300,600,900,1100,1310):
            r,v=orbit(eld,79801-77737.+dt);r,v=i2e(79801+dt,r,v);la,lo=np.degrees(r2ll(r));print('   +%d lat %.2f lon %.2f alt %.0f v %.0f'%(dt,la,lo,(np.linalg.norm(r)-RE)/1e3,np.linalg.norm(v)*3.6))
