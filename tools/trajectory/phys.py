import numpy as np
from numba import njit
MU=3.986004418e14; RE=6378137.0; W=7.2921159e-5; J2=1.08262668e-3; G0=9.80665
LAT,LON=np.radians(25.99667),np.radians(-97.15770)
# US Std Atm 1976 (km, kg/m3) + thermosphere, log-interp
_h=np.array([0,1,2,3,4,5,6,8,10,12,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,100,105,110,120,130,150,180,200,250,300,500.])*1e3
_r=np.log(np.array([1.225,1.112,1.007,.9093,.8194,.7364,.6601,.5258,.4135,.3119,.1948,.08891,.04008,.01841,8.463e-3,3.996e-3,1.966e-3,1.027e-3,5.681e-4,3.097e-4,1.632e-4,8.283e-5,3.992e-5,1.846e-5,8.220e-6,3.416e-6,1.393e-6,5.604e-7,2.325e-7,9.708e-8,2.222e-8,8.152e-9,2.076e-9,5.194e-10,2.541e-10,6.073e-11,1.916e-11,5e-13]))
_c=np.array([340.3,336.4,332.5,328.6,324.6,320.5,316.5,308.1,299.5,295.1,295.1,295.1,298.4,301.7,308.3,317.2,325.8,329.8,326.7,315.1,304.0,297.1,289.4,282.5,276.,274.,276.,280.,290,300,350,400,450,500,520,550,560,600.])
@njit(cache=True)
def rho(h): return np.exp(np.interp(h,_h,_r)) if h<5e5 else 0.
@njit(cache=True)
def cs(h): return np.interp(h,_h,_c)
@njit(cache=True)
def grav(r,v):
    R=np.sqrt(r[0]**2+r[1]**2+r[2]**2); k=-MU/R**3
    # rotating frame (ECEF)
    return np.array([k*r[0]+2*W*v[1]+W*W*r[0],k*r[1]-2*W*v[0]+W*W*r[1],k*r[2]])
@njit(cache=True)
def enu(r):
    u=r/np.sqrt((r*r).sum()); e=np.array([-u[1],u[0],0.]); e/=np.sqrt((e*e).sum())
    n=np.array([u[1]*e[2]-u[2]*e[1],u[2]*e[0]-u[0]*e[2],u[0]*e[1]-u[1]*e[0]]); return e,n,u
def llh2r(lat,lon,h=0.): return (RE+h)*np.array([np.cos(lat)*np.cos(lon),np.cos(lat)*np.sin(lon),np.sin(lat)])
def r2ll(r): return np.arcsin(r[2]/np.linalg.norm(r)),np.arctan2(r[1],r[0])
SITE=llh2r(LAT,LON,0.)
def e2i(t,r,v):  # ECEF->ECI (aligned at t=0)
    c,s=np.cos(W*t),np.sin(W*t); M=np.array([[c,-s,0],[s,c,0],[0,0,1]])
    return M@r, M@(v+np.array([-W*r[1],W*r[0],0]))
def i2e(t,r,v):
    c,s=np.cos(W*t),np.sin(W*t); M=np.array([[c,s,0],[-s,c,0],[0,0,1]]); r=M@r
    return r, M@v-np.array([-W*r[1],W*r[0],0])
def elements(r,v):
    h=np.cross(r,v);H=np.linalg.norm(h);R=np.linalg.norm(r);e=np.cross(v,h)/MU-r/R;E=np.linalg.norm(e)
    a=1/(2/R-v@v/MU);i=np.arccos(h[2]/H);O=np.arctan2(h[0],-h[1]);n=np.array([np.cos(O),np.sin(O),0]);m=np.cross(h/H,n)
    w=np.arctan2(e@m,e@n);u=np.arctan2(r@m,r@n);nu=u-w;Ea=2*np.arctan(np.sqrt((1-E)/(1+E))*np.tan(nu/2));M=Ea-E*np.sin(Ea)
    return dict(a=a,e=E,i=i,O=O,w=w,M=M)
def orbit(el,dt):
    a,e,i=el['a'],el['e'],el['i'];n=np.sqrt(MU/a**3);p=a*(1-e*e);k=1.5*J2*(RE/p)**2*n
    O=el['O']-k*np.cos(i)*dt; w=el['w']+k*(2-2.5*np.sin(i)**2)*dt; M=el['M']+(n+k*np.sqrt(1-e*e)*(1-1.5*np.sin(i)**2))*dt
    E=M
    for _ in range(12): E=E-(E-e*np.sin(E)-M)/(1-e*np.cos(E))
    P=np.array([np.cos(w)*np.cos(O)-np.sin(w)*np.cos(i)*np.sin(O),np.cos(w)*np.sin(O)+np.sin(w)*np.cos(i)*np.cos(O),np.sin(w)*np.sin(i)])
    Q=np.array([-np.sin(w)*np.cos(O)-np.cos(w)*np.cos(i)*np.sin(O),-np.sin(w)*np.sin(O)+np.cos(w)*np.cos(i)*np.cos(O),np.cos(w)*np.sin(i)])
    b=np.sqrt(1-e*e); r=a*((np.cos(E)-e)*P+b*np.sin(E)*Q); v=a*n/(1-e*np.cos(E))*(-np.sin(E)*P+b*np.cos(E)*Q)
    return r,v
