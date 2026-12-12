"""Render dry speech, stereo foley and an original, quiet electric-key score at 48 kHz."""
from timing import starts,lengths,lines,cue as c,speed
import numpy as np
from scipy import signal
import soundfile as sf
from pathlib import Path
import json
R=48000; N=30*R
vox=np.zeros(N)
fx=np.zeros((N,2))
music=np.zeros_like(fx)
rng=np.random.default_rng(4399)
tau=np.pi*2

def add(bus,when,x,gain,pan=0):
    a=round(when*R)
    size=min(len(x),N-a)
    stereo=np.asarray(pan)+np.zeros(len(x))
    amp=(stereo[:size]+1)*np.pi*.25
    bus[a:a+size]+=gain*x[:size,None]*np.stack([np.cos(amp),np.sin(amp)],axis=1)
def norm(x):return x/max(1.e-8,np.max(abs(x)))
def sec(dur):return np.arange(round(dur*R))/R
def stamp(s):
    ms=round(s*1000)
    return f'00:00:{ms//1000:02},{ms%1000:03}'
events=[]
sub=[]
def caption(line):
    if len(line)<=38:return line
    # Prefer sentence boundaries, then balance line lengths within the safe width.
    breaks=[j for j,c in enumerate(line) if c==' ' and max(j,len(line)-j-1)<=38]
    at=min(breaks,key=lambda j:(line[j-1] not in '.?!',abs(len(line)-2*j)))
    return line[:at]+'\n'+line[at+1:]
for i,(at,dur) in enumerate(zip(starts,lengths)):
    y,sr=sf.read(f'assets/voice/{i}.wav')
    y=signal.resample(y,round(dur*speed*R))
    # Speech consistency, short tail fades, a clean center channel.
    y*=.083/np.sqrt(np.mean(y**2))
    y[:210]*=np.linspace(0,1,210)
    y[-800:]*=np.linspace(1,0,800)
    a=round(at*R)
    vox[a:a+len(y)]=y
    words=caption(lines[i])
    sub.append(f'{i+1}\n{stamp(at)} --> {stamp(at+dur*speed)}\n{words}\n')
Path('narration.srt').write_text('\n'.join(sub))
def one(name,at,g=.085,pitch=1,pan=0):
    events.append(dict(asset=name,at=at,frame=round(at*30),pan=pan,pitch=pitch))
    x,sr=sf.read(f'assets/sfx/{name}.ogg')
    if x.ndim==2:x=x.mean(axis=1)
    x=signal.resample(x,int(len(x)*R/(pitch*sr)))
    add(fx,at,norm(x),g,pan)
def breeze(mid,dur,vol=.052,direction=1):
    t=sec(dur)
    def air(lo,hi):
        sig=signal.sosfilt(signal.butter(3,[lo,hi],btype='band',fs=R,output='sos'),rng.normal(size=len(t)))
        return norm(sig)
    u=t/dur
    noise=air(145,630)+.37*air(1000,3300)*np.sin(np.pi*u)**3
    x=noise*np.sin(u*np.pi)**3+np.sin(tau*(158*t-40*t*u))*.111*np.sin(u*np.pi)**6
    add(fx,mid-dur*.5,x,vol,direction*(u-.5)*1.45)
def note(bus,at,midi,dur,vol,pan=0,attack=.006,bell=.17):
    t=sec(dur)
    hz=440*2**((midi-69)/12)
    phase=t*tau*hz
    body=np.sin(phase+bell*np.exp(-15*t)*np.sin(phase*3.001))
    x=body+.175*np.sin(2.004*phase)*np.exp(-6*t)+bell*.66*np.sin(4.013*phase)*np.exp(-14*t)
    x*=np.minimum(1,t/attack)**1.3*np.exp(-4.8*t/dur)*np.minimum(1,(dur-t)*18)
    add(bus,at,x,vol,pan)
# Each station uses the exact travel interval consumed by packet() in Three.js.
one('click_004',c['click'],.22,.69,.39)
one('tick_002',c['click']+.077,.14,.77,.39)
one('pluck_001',c['click'],.074,.63,.35)
for i,(key,(a,b)) in enumerate(c['hops'].items()):
    direction=-1 if key in ('address','miss') else 1
    # Shorter, lighter sounds distinguish address resolution from price data.
    vol=.71 if i<2 else 1
    breeze((a+b)*.5,(b-a)*.84,.082*vol,direction)
    one('select_002',a,.086*vol,.86+.07*(i%3),-.37*direction)
    one('drop_002',b,.129*vol,1+i%3*.147,.33*direction)
    note(fx,b,[69,74,76,66,69,71,57,62][i],.388,.021,.24*direction)
one('switch_002',c['dns']+.554,.095,.99,.37)
one('tick_002',c['dns']+1.028,.119,.774,.35)
for i in range(3):
    one('tick_002',c['cdn']-.1+.157*i,.101,.745+.24*i,-.15)
    one('click_004',c['check']-.025+i*.127,.112,.61+i*.091,.18)
for j,at in enumerate([c['lb']+.315,c['lb']+.54,c['hops']['choose'][0]]):
    one('tick_002',at,.125,1.14-.135*j,-.24)
one('pluck_001',c['miss'],.149,.694,.31)
note(fx,c['miss']-.037,61,.42,.036)
note(fx,c['miss']+.071,57,.55,.037)
one('scroll_003',c['read'],.069,.85,.26)
one('confirmation_001',c['found'],.062,1.04,.22)
release,api=c['readback']
breeze(.5*(release+api),api-release,.103,-1)
one('select_002',release,.103,.84,.38)
one('drop_002',api,.146,1.13,-.31)
breeze(c['split']+.301,.648,.066,-1)
one('drop_002',c['drop'],.162,.86,.52)
for start in c['feed']:
    for j in range(5):one('tick_002',start+.142*j,.076,.78+.055*j,.56)
    one('click_004',start+.703,.12,.88,.68)
one('switch_002',c['worker']-.194,.11,1.16,.62)
one('tick_002',c['worker']+.324,.136,.74,.62)
breeze(c['fly']+.48,1.06,.092,-1)
breeze(c['fly']+1.391,1.61,.11,-1)
for j in range(4):one('select_002',c['fly']+.531+j*.282,.059,.721+j*.125,-.35-j*.071)
one('confirmation_001',c['price'],.09,.88,-.49)
one('click_004',c['price'],.132,.85,-.49)
for i,m in enumerate([74,78,81]):note(fx,c['price']+.088*i,m,.77,.032,-.54+.16*i)
breeze(c['merge']+.333,.75,.066,1)
one('pluck_001',c['close'],.12,.787,-.22)
one('pluck_001',c['logLater']-.161,.105,1.176,.3)
note(fx,c['logLater']-.161,74,1.55,.027,.27,.014)
Path('build/foley.json').write_text(json.dumps(sorted(events,key=lambda k:k['at']),indent=2))
# Original 96 BPM bed. Warm, soft FM keys, with small off-beat accents.
for bar,ch in enumerate([[38,54,57,61,64],[33,52,57,59,64],[35,54,57,62,66],[31,50,54,57,59],
                         [38,54,57,61,64],[33,52,57,59,64],[35,54,57,62,66],[31,50,54,57,59],
                         [40,55,59,62,66],[33,52,57,61,64],[31,54,57,59,62],[38,54,57,61,64]]):
    start=bar*2.5+.046
    note(music,start,ch[0],3.09,.033,0,.028)
    for k,m in enumerate(ch[1:]):note(music,start+k*.037,m,3.91,.014,(-1)**k*.39,.041)
    if bar<11:
        for j,step in enumerate([0,1.5,2.5,3]):
            note(music,start+step*.625,ch[[3,1,2,4][j]]+12,.75,[.015,.016,.009,.014][j],.43*(-1)**j)
        for step in [0,2]:
            t=sec(.236)
            add(music,start+step*.625,np.sin(tau*(51*t-1.48*np.exp(-t*38)))*np.exp(-t*19)*np.minimum(t*400,1),.022)
    else:
        for j,m in enumerate([69,74,78,81]):
            note(music,start+.162*j,m,2.11,.033,(-1)**j*.21,.011)
# Early reflections for the stereo layers only.
for bus in [fx,music]:
    dry=bus.copy()
    for lag,amp in [(.052,.113),(.088,.079),(.157,.064),(.218,.046),(.377,.026)]:
        bus[round(lag*R):]+=dry[:-round(lag*R),::-1]*amp
    bus[-R//2:]*=np.linspace(1,0,R//2)[:,None]
for name,x in [('speech',vox),('effects',fx),('score',music)]:
    print(name,'RMS / peak in dBFS',20*np.log10(np.array([np.mean(x*x)**.5,np.max(abs(x))])))
    sf.write('build/'+name+'.wav',x,R,subtype='PCM_24')
