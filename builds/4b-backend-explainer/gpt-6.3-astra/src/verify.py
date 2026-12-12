"""Check the encoded container, all decoded frames, voice alignment and loudness."""
from pathlib import Path
import subprocess as sp,json
import numpy as np
from scipy.signal import correlate,sosfilt,butter
import soundfile as sf
from timing import starts,lines,cue
def read(*args):
    return sp.check_output(args)
report=json.loads(read('ffprobe','-v','error','-show_streams','-show_format','-of','json','out.mp4'))
v,a=report['streams']
assert (v['width'],v['height'],v['codec_name'],v['pix_fmt'])==(1920,1080,'h264','yuv420p')
assert v['r_frame_rate']==v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==900
assert a['codec_name']=='aac' and a['channels']==2 and a['sample_rate']=='48000'
for stream in [v,a,report['format']]:
    assert abs(float(stream['duration'])-30)<.001 and float(stream['start_time'])==0
def decode(*opts):
    return read('ffmpeg','-v','error','-i','out.mp4',*opts,'-')
frames=np.frombuffer(decode('-an','-vf','scale=160:90','-pix_fmt','gray','-f','rawvideo'),np.uint8).reshape((-1,90,160)).astype(np.int16)
assert len(frames)==900
delta=np.abs(frames[1:]-frames[:-1]).mean(axis=(1,2))
contrast=frames.std(axis=(1,2))
print('Decoded frames',len(frames),'minimum inter-frame difference',delta.min(),'minimum contrast',contrast.min())
assert contrast.min()>10 and delta.min()>0
stereo=np.frombuffer(decode('-vn','-ac','2','-ar','48000','-f','f32le'),np.float32).reshape(-1,2)
pcm=stereo.mean(axis=1)
assert abs(len(pcm)-1440000)<=1024
pts=json.loads(read('ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=pts_time','-of','json','out.mp4'))
pts=np.array([float(frame['pts_time']) for frame in pts['frames']])
assert np.max(np.abs(pts-np.arange(900)/30))<1e-6
voice,r=sf.read('build/speech.wav')
checks=[]
for i,t in enumerate(starts):
    start=int(t*r); end=int((starts[i+1] if i+1<len(starts) else 30)*r)
    x=voice[start:end]; y=pcm[start:end]
    xc=correlate(y,x,mode='full')/(np.linalg.norm(x)*np.linalg.norm(y))
    lag=(int(xc.argmax())-len(x)+1)/r
    checks.append(dict(start=t,lag=lag,correlation=float(xc.max()),line=lines[i]))
    print(i+1,'shift (ms)',round(lag*1000,2),'correlation',round(xc.max(),4))
    assert abs(lag)<1/30 and xc.max()>.8
# The centered voice cancels in the L-R signal. Look for each transient from
# the effects stem in the actual AAC, rejecting a shifted or missing mix.
events=json.loads(Path('build/foley.json').read_text())
fx,_=sf.read('build/effects.wav')
def side(x):
    return sosfilt(butter(3,550,fs=r,btype='highpass',output='sos'),x[:,0]-x[:,1])
reference=side(fx)
heard=side(stereo)
tested=[]
for e in events:
    pos=round(e['at']*r)
    lo,hi=pos-240,pos+round(.099*r)
    ref=reference[lo:hi]
    sample=heard[lo-2000:hi+2000]
    peaks=correlate(sample,ref,mode='valid')
    lag=int(peaks.argmax())-2000
    found=heard[lo+lag:hi+lag]
    score=np.dot(ref,found)/(np.linalg.norm(ref)*np.linalg.norm(found))
    tested.append(dict(**e,lag_samples=lag,correlation=round(float(score),4)))
for name,at in [('click',cue['click']),('price',cue['price']),('drop',cue['drop']),
                ('worker',cue['worker']-.194),('close',cue['close']),('logLater',cue['logLater']-.161),
                *[(k,v[1]) for k,v in cue['hops'].items()]]:
    assert any(abs(e['at']-at)<.0001 and abs(e['lag_samples'])<r/30 and e['correlation']>.22 for e in tested),name
print('Foley checks',len(tested),'largest shift (samples)',max(abs(e['lag_samples']) for e in tested),
      'minimum correlation',min(e['correlation'] for e in tested))
assert all(abs(e['lag_samples'])<r/30 and e['correlation']>.22 for e in tested)
report['foley']=tested
report['max_pts_error']=float(np.max(np.abs(pts-np.arange(900)/30)))
log=sp.run(['ffmpeg','-hide_banner','-nostats','-i','out.mp4','-vn','-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True,check=True).stderr
loud=json.loads(log[log.rfind('{'):log.rfind('}')+1])
print('Integrated LUFS',loud['input_i'],'true peak dBTP',loud['input_tp'])
assert -18<float(loud['input_i'])<-14 and float(loud['input_tp'])<-.4
report.update(loudness=loud,alignment=checks,minimum_frame_difference=float(delta.min()))
Path('build/verification.json').write_text(json.dumps(report,indent=2))
Path('keyframes').mkdir(exist_ok=True)
for t in (0,5,8,10,12,15,16,19,20,22,23,25,26,29):
    sp.run(['ffmpeg','-loglevel','error','-y','-ss',str(t),'-i','out.mp4','-frames:v','1',f'keyframes/{t:02}s.png'],check=True)
