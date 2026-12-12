"""Original 48 kHz stereo score and foley. Times are seconds from picture start."""
import numpy as np, soundfile as sf, json, subprocess, re
from pathlib import Path
from scipy.signal import sosfilt,butter,resample_poly,fftconvolve
from scipy.ndimage import uniform_filter1d
Path('build').mkdir(exist_ok=True)
rng=np.random.default_rng(1729)
fs=48000
N=30*fs
tau=2*np.pi
dry=np.zeros((N,2))
bed=dry.copy()
def time(d):return np.arange(round(d*fs))/fs
def soft(t):return np.sin(np.clip(t,0,1)*np.pi/2)**2
def amp(db):return 10**(db/20)
def envelope(t,a,d):return soft(t/a)*np.exp(-t/d)*soft((t[-1]-t)/.015)
def bp(x,lo,hi):return sosfilt(butter(3,[lo,hi],fs=fs,btype='band',output='sos'),x)
def noise(t,lo,hi):
    x=bp(rng.normal(size=len(t)),lo,hi)
    return x/x.std()
def add(t,x,db,pan=0,dst=dry):
    i=round(t*fs);n=min(len(x),N-i)
    if n<1:return
    x=x*amp(db)
    dst[i:i+n]+=x[:n,None]*np.sqrt([1-pan,1+pan])
def note(f,at,dur,db,pan=0,attack=.005,dst=bed):
    t=time(dur)
    sound=0
    for harm,w in [(1,1),(2.001,.28),(3.015,.09),(5.08,.04)]:
        sound+=w*np.sin(tau*harm*f*t)*envelope(t,attack,dur/(3.5*harm**.65))
    add(at,sound,db,pan,dst)
def wash(at,dur,db,p):
    t=time(dur)
    win=np.sin(np.pi*t/dur)**3
    pitch=130-80*t/dur
    x=noise(t,90,650)+.16*noise(t,2000,4000)+np.sin(tau*np.cumsum(pitch)/fs)
    add(at,win*x,db,p)
def tick(at,f,db,p=0):
    t=time(.18)
    x=noise(t,1150,8900)*envelope(t,.001,.007)+1.9*np.sin(tau*f*t)*envelope(t,.001,.028)
    add(at,x,db,p)
def paper(at,dur,p):
    t=time(dur)
    rubbing=noise(t,570,3800)*np.sin(np.pi*t/dur)**.6*(.6+.21*noise(t,4,56))
    add(at,rubbing,-34,p)
    for i in range(16):
        tt=time(.026)
        add(at+float(rng.uniform(0,dur)),noise(tt,900,6500)*envelope(tt,.0006,.0037),rng.uniform(-49,-32),p)
def sonar(at,f,db,pan):
    t=time(1.36)
    for i in range(3):
        x=np.sin(tau*f*(t+.0017*np.exp(-80*t)))*envelope(t,.009,.34)
        add(at+.213*i,x,db-i*8,(-1)**i*pan)
def sub(at,db):
    t=time(.89)
    add(at,np.sin(tau*(52*t-1.28*np.exp(-t*23)))*envelope(t,.008,.225),db)
# Slowly moving bowed chords with a four-note felt-key motif
for i,(start,dur,chord) in enumerate([
    (0,5.9,[73.42,146.83,220,329.63]),(4.68,6.6,[58.27,146.83,174.61,261.63]),
    (9.74,5.25,[65.41,130.81,196,293.66]),(13.19,4.9,[73.42,146.83,220,349.23]),
    (16.8,4.05,[55,110,164.81,233.08]),(19.58,5.7,[58.27,116.54,174.61,293.66]),
    (24.02,6,[73.42,146.83,220,329.63,440])]):
    t=time(dur)
    for j,f in enumerate(chord):
        for p in (-.66,.66):
            phase=tau*(f*rng.uniform(.9988,1.0012)*t+.08*np.sin(tau*.29*t+rng.random()*6))
            x=(np.sin(phase)+.19*np.sin(phase*2.003)+.075*np.sin(phase*3.005))
            x*=soft(t/.64)*soft((dur-t)/1.5)*(.82+.16*np.cos(tau*t*.41+j))
            add(start,x,-36.5-2*j,p,bed)
    if i!=4:
        for k,j in enumerate([2,3,1,2,3,2,1,3]):
            if .575*k>dur-1.05:break
            note(chord[j]*2**(k%3==1),start+.23+.575*k,1.48,-35-(k%3)*2,(-1)**k*.49)
for at in [1.55,3.54,4.88,7.48,10,12.54,14.52,15.83,17.01,18.59,20.01,22.99,24.23,26.74]:
    sub(at,-24 if at in (1.55,18.59,24.23) else -30)
# Hydrophone ambience, wax pencil strokes and torn-page change
for p in (-.8,.8):
    t=time(30)
    win=np.interp(t,[0,.91,1.72,4.61,5.04,16.84,17.04,23.98,24.43,30],[0,0,1,1,.13,.09,1,.85,0,0])
    add(0,win*(noise(t,60,229)+.12*noise(t,410,1500)),-40,p,bed)
paper(.68,.146,.31);paper(.839,.16,.43)
wash(1.06,.94,-30,.05);sonar(1.948,587.33,-32,-.36)
for at in [4.83]:
    wash(at-.29,.58,-33,.01);paper(at-.16,.29,-.24);tick(at+.12,290,-35,.35)
for at,f,p in [(4.94,440,-.55),(6.12,659,.55),(6.46,523,-.3),(7.58,783,.15),(8.47,880,.46)]:
    sonar(at,f,-37,p)
wash(6.18,1.69,-38,.1)
wash(9.55,.55,-32,-.18);tick(10,162,-31,-.24)
tick(7.47,208,-29,-.35)
for i,at in enumerate([10.77,11.04,11.53,12.46]):
    tick(at,352+110*i,-33,-.26);tick(at+.043,731,-40,.26)
    wash(at-.18,.52,-41,0)
# Magnification sweep and a tuned triad as the channels appear.
wash(13.86,.84,-36,.21)
for i,at in enumerate([13.09,13.57,14.28,14.53,14.78,16.51]):
    sonar(at,[880,659,440,554.37,659.26,880][i],-40 if i<2 else -36,[-.4,.5,-.55,0,.55,.3][i])
    wash(at-.12,.42,-43,.42)
# Splash, anchor-chain chatter, fracture, recovery motor, splice contact
wash(16.77,.46,-30,.24)
for i in range(13):
    a=17.03+.112*i+rng.uniform(0,.045)
    tick(a,rng.uniform(350,710),-38,.42)
    note(rng.choice([747,1124,910]),a+.04,.24,-40,.31,.002,dry)
t=time(1.4)
add(17.19,(noise(t,108,411)+.3*noise(t,1100,2400))*soft(t/.7)*soft((1.4-t)/.12),-37,.36)
t=time(.5)
add(18.57,(noise(t,140,1850)+.36*noise(t,3000,7400))*envelope(t,.001,.043),-22,.3)
tick(18.59,175,-23,.15);tick(18.64,478,-31,-.34)
for i in range(6):note(1080+67*i,18.68+i*.096,.3,-43,.23,.017,dry)
# Slow the ratchet at both ends of the lift.
wash(19.33,1.18,-32,.13)
for i in range(16):tick(20.54+1.91*np.arccos(1-2*(i+.5)/16)/np.pi,250+(i%3)*60,-41,-.32)
t=time(1.95)
add(20.57,(np.sin(tau*(115*t+14*t*t))+.38*noise(t,115,720))*soft(t/.43)*soft((1.95-t)/.34),-36,-.35)
tick(22.64,645,-34,.26);tick(23.07,334,-27,.5);sonar(23.39,880,-33,.44)
wash(23.68,1.19,-35,0)
for j,at in enumerate([24.49,25.35,26.69,27.48,28.81]):
    note([293.66,440,587.33,659.26,880][j],at,2.5,-31-j,-.38+.18*j,.02)
# Small diffuse tails. Use speech envelope to duck the score, not the transient cues.
v,sr=sf.read('assets/voice.wav')
v=resample_poly(v,fs//sr,1)
level=np.sqrt(abs(uniform_filter1d(v*v,round(.046*fs))))
v*=np.minimum(1.19,(.094/np.maximum(.002,level))**.5)
v=v-.14*bp(v,5600,10600)+.035*bp(v,160,350)
duck=uniform_filter1d(np.clip(level/.055,0,1),round(.25*fs))
bed*=1.14-.38*duck[:,None]
mix=dry+bed+v[:,None]
for ch in range(2):
    t=time(.82)
    ir=noise(t,250,5500)*np.exp(-9*t)*soft((t-.023)/.026)
    ir/=np.linalg.norm(ir)
    mix[:,ch]+=fftconvolve(v*.044+dry[:,ch]*.18+bed[:,ch]*.3,ir)[:N]
mix*=soft((30-time(30))/.46)[:,None]*soft(time(30)/.03)[:,None]
for name,y in [('voice',v),('foley',dry),('music',bed),('combined',mix)]:
    print(name,'rms / peak dB',20*np.log10([np.mean(y*y)**.5,abs(y).max()]))
sf.write('build/premix.wav',mix,fs,subtype='FLOAT')
args=['ffmpeg','-hide_banner','-y','-i','build/premix.wav','-af']
ln='loudnorm=I=-16:TP=-1.8:LRA=8:print_format=json'
r=subprocess.run(args+[ln,'-f','null','-'],capture_output=True,text=True,check=True)
data=json.loads(re.search(r'\{[^{}]+\}',r.stderr).group())
ln+=':linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}'.format(**data)
r=subprocess.run(args+[ln,'-ar','48000','-c:a','pcm_s24le','build/mix.wav'],capture_output=True,text=True,check=True)
print(r.stderr[-420:])
