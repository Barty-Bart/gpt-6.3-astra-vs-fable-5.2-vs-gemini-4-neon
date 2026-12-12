"""Diagnostic only. Downsample and measure whole shots without publishing source media."""
import subprocess as sp, numpy as np, sys
cuts=[0,2.5,9.6,22,24.4,27.35,29,31.6,35.55,39.3,42.75,46.33,49.04,51.83,54.45,58.0,61.25,68.45,74.66,80.4,85.25,90.6,94,97.34,102.38,105.3,110.79,114.21,117.4,122.2,124.16,126.25,129.41]
def decode(file):
 v=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',file,'-vf','scale=96:54:flags=area','-pix_fmt','rgb24','-f','rawvideo','-']),'u1').reshape(-1,54,96,3)
 a=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',file,'-vn','-ar','16000','-ac','2','-f','f32le','-']),'f').reshape(-1,2)
 return v,a
def collect(v,a):
 v=v.astype('f');g=v.mean(3);m=abs(g[1:]-g[:-1]).mean((1,2))
 def rms(x):return 20*np.log10(x.std()+1e-8)
 r=[]
 for s,e in zip(cuts,cuts[1:]):
  l,h=round(s*24),round(e*24)
  x=a[round(s*16000):round(e*16000)]
  r.append([*v[l:h].mean((0,1,2)),g[l:h].std(),m[l:h-1].mean(),rms(x),rms(x[:,0]-x[:,1])])
 return np.array(r)
if __name__=='__main__':
 files=sys.argv[1:] or ['reference.mp4','out.mp4']
 for j,file in enumerate(files):
  x,y=decode(file)
  d=collect(x,y)
  if j==0:first=d;continue
  print(file,'Shot    Reference RGB contrast motion / output RGB contrast motion / audio dB delta, side dB delta')
  for t,a,b in zip(cuts,first,d):
   print('%6.2f'%t,'%3d %3d %3d %3d %4.1f'%tuple(a[:5]),' |%3d %3d %3d %3d %4.1f'%tuple(b[:5]),' | %4.1f %4.1f'%tuple((b-a)[5:]))
