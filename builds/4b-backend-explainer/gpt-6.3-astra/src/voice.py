"""Optional local synthesis. One performance per line, no network at inference."""
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
kit = Path('build/tts')
tts = Kokoro(str(kit/'kokoro-v1.0.onnx'), str(kit/'voices-v1.0.bin'))
total = 0
for i,line in enumerate(Path('script.txt').read_text().strip().splitlines()):
    line=line.replace('DNS','D N S').replace('CDN','C D N').replace('API','A P I').replace('async','ay-sync').replace('backend','back end')
    line=tts.tokenizer.phonemize(line,'en-us').replace('ˈaɪsˈɪŋk','ˈeɪsˌɪŋk')
    print(line,flush=True)
    wav,rate=tts.create(line,voice='af_heart',speed=0.95,is_phonemes=True,lang='en-us')
    active=np.nonzero(abs(wav)>.009)[0]
    wav=wav[max(0,active[0]-720):active[-1]+1600]
    total+=len(wav)/rate
    sf.write(f'assets/voice/{i}.wav',wav,rate)
    print(i,len(wav)/rate,total,flush=True)
