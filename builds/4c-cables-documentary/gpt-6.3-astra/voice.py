"""Expose Kokoro's own phoneme duration stream, then perform a nine-take edit."""
from pathlib import Path
import json, onnx, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from scipy.signal import butter,sosfilt,resample_poly
out=Path("build")
out.mkdir(exist_ok=True)
model=out/'timed.onnx'
if not model.exists():
    g=onnx.load('models/kokoro-v1.0.onnx')
    for node in g.graph.node:
        if node.name=='/encoder/Gather':
            g.graph.node.append(onnx.helper.make_node('Identity',[node.output[0]],['duration']))
            g.graph.output.append(onnx.helper.make_tensor_value_info('duration',onnx.TensorProto.INT64,[None]))
            break
    onnx.save(g,model)
    del g
k=Kokoro(str(model),'models/voices-v1.0.bin')
sr=24000
voice=k.get_voice_style('bm_george')
tracks=np.zeros(sr*30)
takes=[]
windows=[(.06,1.87),(2.01,6.28),(6.49,9.77),(10.01,12.29),(12.49,16.86),(17.09,19.51),(19.85,23.92),(24.4,26.11),(26.61,29.46)]
for text,(a,b) in zip(Path('script.txt').read_text().splitlines(),windows):
    phon=k.tokenizer.phonemize(text,'en-gb')
    ids=k.tokenizer.tokenize(phon)
    style=k._style_for(voice,len(ids))
    speed=1.0
    for attempt in range(4):
        y,d=k._infer(ids,style,speed)
        nz=np.where(abs(y)>max(abs(y))*.005)[0]
        h=max(0,nz[0]-600)
        z=min(len(y),nz[-1]+900)
        ratio=(z-h)/sr/(b-a)
        if .95<ratio<1.015 or attempt==3:break
        speed=np.clip(speed*ratio**.94,.84,1.24)
    edges=np.cumsum(d)*len(y)/sum(d)
    x=y[h:z].astype('float64')
    x=sosfilt(butter(2,68,'highpass',fs=sr,output='sos'),x)
    size=len(x)
    if ratio>1.02:
        x=resample_poly(x,1000,round(ratio*1000))
    x[:300]*=np.linspace(0,1,300)
    x[-540:]*=np.linspace(1,0,540)
    x*=.104/np.sqrt(np.mean(x**2))
    tracks[round(a*sr):round(a*sr)+len(x)]+=x
    tim=[(s,round(float(a+(p-h)/sr*len(x)/size),3)) for s,p in zip(phon,edges)]
    print(text,round(speed,3),ratio,round(len(x)/sr,2),len(ids),len(d),flush=True)
    print(' '.join(str(t)+' '+phon[i:].split(' ')[0] for i,(s,t) in enumerate(tim) if i==0 or phon[i-1]==' '),flush=True)
    takes.append(dict(line=text,start=a,end=round(a+len(x)/sr,3),phonemes=tim))
sf.write('assets/voice.wav',tracks,sr,subtype='PCM_24')
Path('assets/cues.json').write_text(json.dumps(takes,ensure_ascii=False,indent=1))
