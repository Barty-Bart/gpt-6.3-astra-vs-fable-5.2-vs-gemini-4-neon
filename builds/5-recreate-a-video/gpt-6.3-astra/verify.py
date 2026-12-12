"""One quick decode and sound check for the opening."""
import json, subprocess, re
info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json','out.mp4']))
v,a=info['streams']
assert (v['codec_name'],v['width'],v['height'],v['r_frame_rate'],v['nb_frames'])==('h264',1920,1080,'24/1','540')
assert a['codec_name']=='aac' and a['channels']==2 and float(a['duration'])==float(v['duration'])==22.5
result=subprocess.run(['ffmpeg','-xerror','-hide_banner','-nostats','-i','out.mp4','-map','0:v','-map','0:a','-af','volumedetect','-f','null','-'],check=True,capture_output=True,text=True)
level=float(re.search(r'mean_volume: ([-.\d]+)',result.stderr)[1])
assert level > -60
print('Decoded 540 frames, 1920 × 1080 at 24 fps, 22.500 s, stereo AAC. Mean audio level',level,'dBFS.')
