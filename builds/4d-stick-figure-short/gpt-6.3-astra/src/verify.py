"""Check encoded streams and extract a contact sheet from the MP4 itself."""
from pathlib import Path
import subprocess as sp,json
from PIL import Image,ImageDraw
import numpy as np
P=Path('build')
P.mkdir(exist_ok=True)
data=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json','out.mp4']))
v,a=data['streams']
assert (v['width'],v['height'],v['r_frame_rate'],v['codec_name'],int(v['nb_frames']))==(1080,1920,'30/1','h264',750)
assert a['codec_name']=='aac' and a['channels']==2 and int(a['sample_rate'])==48000
assert abs(float(data['format']['duration'])-25)<.02
print('Video and audio headers OK.')
frames=[0,20,55,82,121,155,210,252,277,300,325,354,410,433,469,490,525,567,588,617,644,677,715,749]
w=270;h=480
preview=Image.new('RGB',(6*w,4*h))
d=ImageDraw.Draw(preview)
proc=sp.Popen(['ffmpeg','-v','error','-xerror','-i','out.mp4','-vf',f'scale={w}:{h}:flags=lanczos','-pix_fmt','rgb24','-f','rawvideo','-'],stdout=sp.PIPE)
for f in range(750):
    rgb=proc.stdout.read(w*h*3)
    assert len(rgb)==w*h*3
    im=Image.frombytes('RGB',(w,h),rgb)
    pixels=np.asarray(im)
    mask=pixels[:,:,1]<185
    if np.sum(mask[:60,:]) or np.sum(mask[420:,:])>0:print('Extreme vertical mark',f)
    if f in frames:
        i=frames.index(f);x=i%6*w;y=i//6*h
        preview.paste(im,(x,y))
        d.rectangle((x,y,x+37,y+15),fill='black')
        d.text((x+1,y+1),str(f),fill='white')
        d.line((x,y,x,y+h),fill='#bebeb9')
assert proc.wait()==0
preview.save('build/review.jpg',quality=94)
levels=sp.run(['ffmpeg','-hide_banner','-nostats','-i','out.mp4','-af','loudnorm=print_format=json','-vn','-f','null','-'],capture_output=True,text=True,check=True).stderr
report=json.JSONDecoder().raw_decode(levels[levels.rfind('{'):])[0]
(P/'output-levels.json').write_text(json.dumps(report,indent=2))
assert -16.1<float(report['input_i'])<-13.9 and float(report['input_tp'])<-1
print('Encoded loudness',report['input_i'],'LUFS and true peak',report['input_tp'],'dBTP')
assert abs(float(a['duration'])-25)<.02

