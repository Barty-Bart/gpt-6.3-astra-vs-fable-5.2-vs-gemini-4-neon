"""Stereo mix and two-pass EBU R128 loudness normalization."""
import subprocess as sp,json,re
from pathlib import Path
def run(*args):
    p=sp.run(['ffmpeg','-hide_banner','-nostats','-y',*args],stdout=sp.PIPE,stderr=sp.PIPE,text=True)
    if p.returncode:raise RuntimeError(p.stderr)
    return p.stderr
run('-i','build/speech.wav','-i','build/effects.wav','-i','build/score.wav',
    '-filter_complex','[0:a]highpass=f=75,acompressor=threshold=0.103:ratio=2.65:attack=3:release=85:makeup=1.20,pan=stereo|c0=c0|c1=c0[vo];'
    '[vo][1:a][2:a]amix=inputs=3:weights=1 1.25 1:normalize=0,alimiter=limit=0.55:attack=5:release=90:level=false:latency=1[mix]',
    '-map','[mix]','-c:a','pcm_f32le','build/raw.wav')
base='loudnorm=I=-16:LRA=7:TP=-1.65:print_format=json'
def stats(log):return json.loads(re.findall(r'\{[^{}]*"input_i"[^{}]*\}',log)[-1])
m=stats(run('-i','build/raw.wav','-af',base,'-f','null','-'))
flt=base+':linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}'.format(**m)
result=stats(run('-i','build/raw.wav','-af',flt+',aresample=48000,apad=whole_len=1440000,atrim=end_sample=1440000','-c:a','pcm_s24le','build/master.wav'))
Path('build/mix.json').write_text(json.dumps(result,indent=2))
print(result)
