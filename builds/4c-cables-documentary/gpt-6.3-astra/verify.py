"""Decode the deliverable and check image sequences, pacing and audio alignment."""
import numpy as np, json, subprocess, re
from scipy.signal import correlate,correlation_lags
from pathlib import Path
from PIL import Image,ImageDraw
import soundfile as sf
def run(args):
    return subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
f='out.mp4'
probe=json.loads(run(['ffprobe','-v','error','-show_streams','-of','json',f]).stdout)
v,a=probe['streams']
assert (v['codec_name'],v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames']))==('h264',1920,1080,'30/1',900)
assert (a['codec_name'],a['channels'],a['sample_rate'])==('aac',2,'48000')
assert all(float(i['duration'])==30 and float(i['start_time'])==0 for i in [v,a])
ff=['ffmpeg','-v','error','-xerror','-i',f]
raw=run(ff+['-an','-vf','scale=480:270','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
frames=np.frombuffer(raw,'uint8').reshape(900,270,480,3)
small=frames[:,::4,::4,:].astype('float32')
std=small.std((1,2,3))
diff=np.abs(np.diff(small,axis=0)).mean((1,2,3))
script=Path('script.txt').read_text().split()
captions=[line for line in Path('out.srt').read_text().splitlines() if line and line[0].isalpha()]
assert ' '.join(captions).split()==script
assert 65<=len(script)<=80
print(len(script),'spoken words match the sidecar subtitles')
print('decoded frames',len(frames),'minimum contrast',std.min(),'min/median/max frame delta',diff.min(),np.median(diff),diff.max())
print('largest frame changes occur at',[round((int(i)+1)/30,2) for i in np.argsort(diff)[-12:]])
# Ensure the splice iris has fully cleared, including when the globe recedes.
corners=np.array([frames[743:,ys,xs].mean((1,2,3)) for ys in (slice(0,14),slice(-14,None)) for xs in (slice(0,14),slice(-14,None))])
print('Minimum closing corner brightness', round(float(corners.min()),1))
assert corners.min()>175
assert std.min()>12 and diff.min()>.02
out=Path('checks')
out.mkdir(exist_ok=True)
def sheet(indices,file,cols):
    im=Image.new('RGB',(480*cols,270*((len(indices)+cols-1)//cols)))
    for j,i in enumerate(indices):
        part=Image.fromarray(frames[i])
        draw=ImageDraw.Draw(part)
        draw.text((6,4),f'{i/30:05.2f}',stroke_width=2,stroke_fill='black',fill='white')
        im.paste(part,(480*(j%cols),270*(j//cols)))
    im.save(out/file,quality=94)
sheet([0,30,75,117,160,183,210,256,281,320,362,411,456,500,525,561,622,648,700,734,755,788,837,899],'storyboard.jpg',4)
sheet([31,40,46,57,103,141,146,151,192,208,218,224,296,299,300,370,409,424,429,435,440,447,509,510,558,568,592,599,607,612,663,672,690,710,720,730,736,758,810,898],'transitions.jpg',4)
decoded=np.frombuffer(run(ff+['-vn','-ac','1','-ar','24000','-f','f32le','-']).stdout,dtype='<f4')
master,_=sf.read('assets/voice.wav')
for take in json.load(open('assets/cues.json')):
    l,h=[int(24000*take[x]) for x in ('start','end')]
    x,y=decoded[l:h],master[l:h]
    lag=correlation_lags(len(x),len(y))[correlate(x,y,method='fft').argmax()]
    print(take['line'],f'lag {lag/24:.1f} ms, correlation {np.corrcoef(x,y)[0,1]:.2f}')
    assert abs(lag)<=24 and np.corrcoef(x,y)[0,1]>.74
loud=run(['ffmpeg','-hide_banner','-i',f,'-vn','-af','loudnorm=I=-16:TP=-1.8:LRA=8:print_format=json','-f','null','-'])
data=json.loads(re.search(r'\{[^{}]+\}',loud.stderr.decode()).group())
assert abs(float(data['input_i'])+16)<1 and float(data['input_tp'])<-1
print('Integrated LUFS',data['input_i'],'True peak dBTP',data['input_tp'])
(out/'metrics.json').write_text(json.dumps(dict(video=v,audio=a,mix=data,minimum_frame_contrast=float(std.min()),median_frame_delta=float(np.median(diff))),indent=2))
