"""Transcribe a decoded mix locally. No prompts or scripted text reach Whisper."""
from pathlib import Path
import subprocess,json,sys,os
import numpy as np
from faster_whisper import WhisperModel
model=WhisperModel("small.en",device="cpu",compute_type="float32",cpu_threads=6,local_files_only=os.environ.get("ASR_DOWNLOAD")!="1")
for name in sys.argv[1:] or ['out.mp4']:
    samples=np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',name,'-vn','-ac','1','-ar','16000','-f','f32le','-']),dtype='float32').copy()
    segments,_=model.transcribe(samples,language='en',beam_size=5,word_timestamps=True)
    words=[dict(word=w.word.strip(),start=w.start,end=w.end,confidence=round(w.probability,3)) for s in segments for w in s.words]
    print(name, ' '.join(w['word'] for w in words))
    print([w for w in words if w['confidence']<.65])
    (Path(name).parent if name!='out.mp4' else Path('checks')).joinpath('transcript.json').write_text(json.dumps(words,indent=2))
    if name=='out.mp4':
        import re
        def plain(s):
            s=re.sub(r"\s+"," ",s.lower()).replace("99 %","99%").replace("1 .4","1.4")
            for orig,expanded in [('99%','ninety-nine percent'),('1.4','one point four'),('kilometers','kilometres'),('fiber','fibre')]:
                s=s.replace(orig,expanded)
            return re.findall('[a-z]+',s)
        reference=plain(Path('script.txt').read_text())
        heard=plain(' '.join(w['word'] for w in words))
        assert heard==reference, "Review checks/transcript.json against script.txt"
        print('Independent transcription matches the script after normalising numbers, punctuation and regional spelling.')
