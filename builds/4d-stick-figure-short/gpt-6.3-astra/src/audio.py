"""Render original stereo Foley and a few pitched accents. No samples."""
from pathlib import Path
import json,subprocess,re
import numpy as np
from scipy.signal import butter,sosfilt
import soundfile as sf
R=48000
rng=np.random.default_rng(225)
tau=2*np.pi
words=json.load(open('assets/words.json'))
def cue(i):return words[i][1]
def secs(beat):return beat+.032
def axis(d):return np.arange(int(d*R))/R
def norm(a):return a/max(abs(a))
def osc(f):return np.sin(tau*np.cumsum(f)/R)
def noise(t,lo,hi):
    return norm(sosfilt(butter(2,[lo,hi],btype='bandpass',fs=R,output='sos'),rng.normal(size=len(t))))
def smooth(a):return .5-.5*np.cos(np.pi*np.clip(a,0,1))
def run(*args):
    p=subprocess.run(['ffmpeg','-loglevel','info','-nostats','-y',*args],check=True,capture_output=True,text=True)
    return p.stderr
Path('build').mkdir(exist_ok=True)
run('-i','assets/voice.mp3','-af','highpass=f=75,equalizer=f=3100:t=q:w=1:g=1.5,acompressor=threshold=0.115:ratio=2.2:attack=8:release=95:makeup=1.6','-ar',str(R),'-c:a','pcm_f32le','build/dialog.wav')
vo,_=sf.read('build/dialog.wav')
vo=np.pad(vo,(0,25*R-len(vo)))
fx=np.zeros((len(vo),2))
def hit(beat,a,db,pan=0):
    start=round(secs(beat)*R)
    x=norm(a)*10**(db/20)
    tn=axis(len(a)/R+.001)[:len(a)]
    x*=smooth(tn/.0013)*smooth((len(a)/R-tn)/.013)
    pos=np.clip(pan+tn*0,-.95,.95)
    stereo=x[:,None]*np.sqrt(np.stack([1-pos,1+pos],1))
    if start<0:stereo=stereo[-start:];start=0
    n=min(len(stereo),len(fx)-start)
    if n>0:fx[start:start+n]+=stereo[:n]
def pop(b,f=500,db=-19,p=0):
    t=axis(.148)
    phase=tau*f*(1.43*t+.11*.023*(np.exp(-t/.023)-1)-.026*(1-np.exp(-t/.032)))
    a=(np.sin(phase)+.2*np.sin(phase*2))*np.exp(-t*38)
    hit(b,a,db,p)
def thump(b,db=-15,f=78):
    t=axis(.32)
    hit(b,osc(f+139*np.exp(-t*55))*np.exp(-t*18)+.68*noise(t,220,2800)*np.exp(-t*58),db)
def bell(b,f,db=-22,d=.83,p=0):
    t=axis(d)
    x=sum(g*np.sin(tau*t*f*k)*np.exp(-6*k**.45*t/d) for g,k in [(1,1),(.23,2.008),(.21,3.34),(.14,4.01)])
    hit(b,x*smooth(t/.004),db,p)
    hit(b+.106,x,db-14,-p)
def sweep(b,d=.27,db=-20,r=1):
    t=axis(d)
    u=t/d
    wind=noise(t,270,1540)*(1-u)+noise(t,980,5300)*u*.6+noise(t,70,340)*.86
    hit(b,wind*np.sin(np.pi*u)**2.8,db,(u-.5)*r*1.5)
def marker(b,d=.2,db=-21,p=0,f=1150):
    t=axis(d)
    speed=.58+.28*np.sin(t*93)+.10*np.sin(t*373)
    pressure=smooth(t/.012)*smooth((d-t)/.021)*(.7+.3*np.cos(12*t/d))
    rubber=osc(f*(1+.24*speed+.14*np.sin(37*t)))*.18
    hit(b,pressure*(speed*noise(t,900,5800)+rubber+.74*noise(t,400,1070)),db,p)
def key(b,f,p,db=-23):
    t=axis(.078)
    x=1.4*noise(t,1550,6800)+np.sin(tau*t*f)+.47*np.sin(tau*t*f*2.72)
    hit(b,x*np.exp(-t*105),db,p)
    hit(b+.025,x*np.exp(-t*131),db-5,p)
def boing(b,hz,d,db):
    t=axis(d)
    hit(b,osc(hz*(.7+1.24*t/d+.08*np.sin(t*52)))*np.sin(np.pi*t/d)**1.25,db,.08)
def roll(b,d,db):
    t=axis(d);u=t/d
    grit=noise(t,210,790)*.61+noise(t,1020,3600)*.33+noise(t,67,162)
    hit(b,grit*(.61-.33*np.sin(t*33+17*t*t))*smooth(u/.15)*smooth((1-u)/.12),db,u*.8-.4)
    for z in np.sqrt(np.arange(1,23)/24):
        key(b+d*z,180+130*z,z*.68-.34,db-8+rng.uniform(-3,1))
# The first pop is the title. The factor jumps off the boulder on 'ten'.
pop(-.025,330,-16)
marker(cue(1)-.032,.157,-23,-.18)
sweep(cue(2)-.107,.31,-18,-.74)
thump(cue(2)+.102,-17,105)
key(cue(3)-.011,620,.31,-22)
thump(cue(4),-14,81)
roll(cue(4)+.052,.53,-23)
boing(cue(5)-.068,332,.2,-22)
marker(cue(5),.179,-21)
# Swishes peak at scene cuts. Allow the pencil sounds to come through.
for j,i in enumerate([6,20,24,35,48,57]):
    sweep(cue(i)-.207,.296,-19,(-1)**j)
for j in range(6):
    b=cue(6)+.01+j*.109
    key(b,470-49*j,.25,-22)
    sweep(b-.045,.116,-24,.42)
thump(cue(10)+.022,-17,77)
marker(cue(10),.19,-24)
pop(cue(11),380,-23,-.13)
pop(cue(13)-.019,532,-19,.12)
marker(cue(13)+.014,cue(15)-cue(13)-.02,-22,.1,870)
thump(cue(19)-.013,-18,146)
marker(cue(18),.29,-23)
bell(cue(19)+.044,880,-24,.4,.18)
# Bulb, slicing impact, scattered sheets and a small landing.
bell(cue(22)-.018,1318.51,-17,.97,.19)
bell(cue(22)+.103,1975.53,-24,.68,.27)
marker(cue(23)-.075,.21,-23)
pop(cue(24)-.035,350,-21,-.18)
sweep(cue(26)-.178,.314,-15)
marker(cue(26)-.039,.184,-18,.25,1760)
thump(cue(26)+.032,-16,94)
for j in range(5):
    key(cue(26)+.108+j*.061,540+j*60,.53-j*.24,-22-j)
pop(cue(28)-.102,700,-19,.19)
boing(cue(29)-.214,430,.389,-23)
marker(cue(33)-.048,.249,-23)
thump(cue(33)+.034,-16,124)
bell(cue(34),987.77,-22,.8,.1)
# Every character reveal in the first and second sentence has a matching key.
def type_run(start,finish,count,db):
    for j in range(count):
        at=start+(j+1)*(finish-start)/count
        key(at,rng.uniform(450,793),rng.uniform(-.21,.31),db+rng.uniform(-2,2))
for j in range(5):
    sweep(cue(35)-.063+j*.148,.14,-24,.52)
    key(cue(35)+.012+j*.148,343+j*49,-.19+j*.17,-25)
marker(cue(38),.219,-24)
for i in range(2):marker(cue(39)-.12+i*.11,.154,-17,.19,455-i*90)
thump(cue(39)-.019,-17,111)
pop(cue(40)-.119,520,-20)
type_run(cue(40)-.024,cue(42)+.038,6,-22)
type_run(cue(42)+.025,cue(43)+.414,7,-21)
marker(cue(43)+.412,.159,-22,.28)
bell(cue(43)+.536,1046.5,-20,.64,.2)
pop(cue(46)-.117,586,-22,-.23)
marker(cue(46),.184,-22)
# Snow gains speed, then the second sentence appears inside the rolling ball.
roll(cue(48)-.017,cue(57)-cue(48)-.061,-21)
marker(cue(51)-.052,.21,-21)
pop(cue(53),378,-22,-.11)
on=cue(54)-.21
pop(on+.064,635,-20,.22)
type_run(on+.08,on+.424,6,-25)
type_run(on+.407,on+.626,4,-24)
bell(on+.79,1318.51,-22,.66,.28)
marker(cue(56)-.046,.208,-22)
thump(cue(57)+.036,-17,115)
pop(cue(59),560,-22)
sweep(cue(60)-.214,.231,-20)
for j,(dt,f) in enumerate([(0,659.25),(.123,830.61),(.26,987.77),(.498,1318.51)]):
    bell(cue(60)+dt,f,-19 if j==3 else -22,1.27,-.29+j*.18)
for j in range(10):
    key(cue(60)+.11+j*.047,rng.uniform(1150,1950),rng.uniform(-.7,.7),-29)
fx*=smooth((25-np.arange(len(vo))/R)/.21)[:,None]
sf.write('build/foley.wav',fx,R,subtype='FLOAT')
premix=vo[:,None]+fx
print('dialogue RMS, effects RMS, premix peak in dBFS',20*np.log10([np.mean(vo**2)**.5,np.mean(fx**2)**.5,abs(premix).max()]))
sf.write('build/premix.wav',premix,R,subtype='FLOAT')
base='loudnorm=I=-15:TP=-1.6:LRA=7:print_format=json'
args=['-i','build/premix.wav','-af']
first=run(*args,base,'-f','null','-')
levels=json.loads(re.search(r'\{[^{}]*"input_i".*?\}',first,re.S)[0])
second=base+':linear=true'+''.join(':measured_'+k+'='+levels['input_'+k.lower()] for k in ['I','LRA','TP','thresh'])+':offset='+levels['target_offset']
log=run(*args,second,'-ar',str(R),'-c:a','pcm_s24le','build/mix.wav')
Path('build/loudness.txt').write_text(log)
print(log[log.rfind('{'):])
