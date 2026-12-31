import numpy as np,pickle,sys
from numba import njit
from scipy.optimize import least_squares
from phys import *
from orb import *
TK=np.array([0,150,280,400,500,600,680,760,840,920,1000,1060,1110,1150,1190,1230,1270,1310.]);K=len(TK)
BM=np.array([.8,1.3,3.]);BV=np.array([430.,360.,300.])
@njit(cache=True)
def ac(t,r,v,tk,u,w,o):
    R=np.sqrt((r*r).sum());h=R-RE;V=np.sqrt((v*v).sum());up=r/R;vh=v/V;M=V/cs(h);q=.5*rho(h)*V*V;D=q/np.interp(M,BM,BV)
    L=up-vh*(up*vh).sum();L/=np.sqrt((L*L).sum());s=np.array([vh[1]*up[2]-vh[2]*up[1],vh[2]*up[0]-vh[0]*up[2],vh[0]*up[1]-vh[1]*up[0]]);s/=np.sqrt((s*s).sum())
    uu=np.interp(t,tk,u);ww=np.interp(t,tk,w)
    if o is not None:o[0]=h;o[1]=V;o[2]=M;o[3]=q;o[4]=D;o[5]=uu;o[6]=ww
    return grav(r,v)+D*(L*uu+s*ww-vh)
@njit(cache=True)
def fly3(r,v,tk,u,w,dt,N,S):
    o=np.zeros(7)
    for i in range(N+1):
        t=i*dt;ac(t,r,v,tk,u,w,o);S[i,0]=t;S[i,1:4]=r;S[i,4:7]=v;S[i,7:14]=o
        if i==N:break
        a1=ac(t,r,v,tk,u,w,None);a2=ac(t+dt/2,r+v*dt/2,v+a1*dt/2,tk,u,w,None);r=r+v*dt+a1*dt*dt/2;v=v+a2*dt
    return S
def solve3(D,aa,u0=None,nf=40):
    el0,el,dv,o=insert(D,aa,264e3);d,eld,od=deorbit(el);r0,v0=orbit(eld,79801-77737.);r0,v0=i2e(79801,r0,v0)
    e,n,uu=enu(SITE);tgt=SITE*(1+830/RE)+e*170+n*30;dt=.5;N=2620
    run=lambda p:fly3(r0.copy(),v0.copy(),TK,p[:K].copy(),p[K:].copy(),dt,N,np.zeros((N+1,14)))
    wps=[(26.36,-97.24,3.),(26.15,-97.06,2.),(26.75,-98.5,8.),(27.35,-101.5,25.)]
    W3=[(llh2r(np.radians(a),np.radians(b))/RE,s) for a,b,s in wps]
    def f(p):
        X=run(p);x=X[-1];dl=x[1:4]-tgt;U=X[:,1:4]/np.linalg.norm(X[:,1:4],axis=1)[:,None];ve=x[4:7]
        res=[dl@e/200,dl@n/200,dl@uu/60,(ve@e+15)/10,(ve@n)/10,(np.interp(1146,X[:,0],X[:,9])-1.3)*2,(np.interp(1186,X[:,0],X[:,9])-.9)*4]
        for a,s in W3: dd=((U-a)**2).sum(1);j=dd.argmin();res.append(np.sqrt(dd[j]+1e-12)*RE/1e3/s)
        u,w=p[:K],p[K:]
        return np.r_[res,np.diff(u,2)*1.2,np.diff(w,2)*.8,np.maximum(0,np.hypot(u,w)-.45)*12,(u-.2)*.08,w*.08,np.maximum(0,X[::40,11]-28)*.05,np.maximum(0,np.gradient(X[::40,7]))/2000,np.maximum(0,-np.diff(u)-0.3)]
    if u0 is None: u0=np.r_[np.full(K,.2),np.zeros(K)]
    q=least_squares(f,u0,max_nfev=nf,x_scale=.1);X=run(q.x)
    x=X[-1];dl=x[1:4]-tgt;print('a',aa,'cost %.3f'%q.cost,'miss',(dl@e).round(),(dl@n).round(),(dl@uu).round(),'v %.1f'%x[8],'vE %.0f vN %.0f'%(x[4:7]@e,x[4:7]@n),'M %.2f %.2f'%(X[2292,9],X[2372,9]),'gmax %.2f'%(X[:,11].max()/9.8),'ld',np.hypot(q.x[:K],q.x[K:]).max().round(2));print('  u',q.x[:K].round(2));print('  w',q.x[K:].round(2))
    return q,X,dict(el0=el0,el=el,eld=eld,ins=o,deo=od,insdv=dv,dv=d)
if __name__=='__main__':
    D=pickle.load(open('stage1.pkl','rb'));aa=float(sys.argv[1]) if len(sys.argv)>1 else 269500.
    q,X,O=solve3(D,aa);pickle.dump((q.x,X,O),open('stage2.pkl','wb'))
    print(' '.join('%d:%.2f,%.2f,%.0fkm,M%.1f'%((X[i,0],)+tuple(np.degrees(r2ll(X[i,1:4])))+(X[i,7]/1e3,X[i,9])) for i in range(0,2621,160)))
