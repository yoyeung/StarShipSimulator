# Final fall, T+80990..81111: ground speed is only ~12 m/s, so "nose follows ground track" spins the ship through a full turn.
# Hold the heading instead: ease from the last meaningful heading to the one the landing flip starts from. Pitch and bank are kept.
import json,sys,numpy as np
src,dst=sys.argv[1:3];J=json.load(open(src));A=J['ship4'];u_=lambda v:v/np.linalg.norm(v);T0,T1=81020.,81111.
def fr(r): u=u_(r);e=u_(np.array([-u[1],u[0],0]));return e,np.cross(u,e),u
def parts(row):
    r,n,b=(np.array(row[i:i+3]) for i in(1,4,7));e,no,u=fr(r);n=u_(n);b=u_(b-n*(b@n));dn=u_(-u+n*(u@n));return e,no,u,np.arctan2(n@e,n@no),np.arcsin(n@u),np.arctan2(np.cross(dn,b)@n,dn@b)
rows=[r for r in A if T0<=r[0]<=T1];a0=parts(rows[0])[3];a1=parts(rows[-1])[3];d=(a1-a0+np.pi)%(2*np.pi)-np.pi
for row in rows[1:-1]:
    e,no,u,_,el,bk=parts(row);s=(row[0]-T0)/(T1-T0);s=s*s*(3-2*s);az=a0+d*s;n=np.cos(el)*(np.sin(az)*e+np.cos(az)*no)+np.sin(el)*u;dn=u_(-u+n*(u@n));b=dn*np.cos(bk)+np.cross(n,dn)*np.sin(bk)
    row[4:7]=[round(float(x),4) for x in n];row[7:10]=[round(float(x),4) for x in b]
json.dump(J,open(dst,'w'),separators=(',',':'));print('heading',np.degrees(a0)%360,'->',np.degrees(a1)%360,'change',np.degrees(d),'rows',len(rows))
