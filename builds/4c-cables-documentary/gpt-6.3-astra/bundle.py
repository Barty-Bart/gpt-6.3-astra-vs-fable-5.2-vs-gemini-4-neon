"""Build the small source-only distribution including the cached voice and QC."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from hashlib import sha256
import re
files=['.gitignore','script.txt','out.srt','CREDITS.md','README.md','REVIEW.md','LICENSE','index.html','film.js','optic.js','render.mjs','voice.py','fetch_models.py','mix.py','verify.py','speechcheck.py','bundle.py','make.sh','encode.sh','package.json','package-lock.json','requirements.txt','checks/report.txt','checks/metrics.json','checks/storyboard.jpg','checks/transitions.jpg','checks/transcript.json','assets/voice.wav','assets/cues.json']
files.extend(str(p) for p in sorted(Path('licenses').glob('*.txt')))
for doc in ['README.md','CREDITS.md','REVIEW.md']:
    for link in re.findall(r'\]\(([^)]+)\)',Path(doc).read_text()):
        if not link.startswith('https'):assert Path(link).exists(),link
with ZipFile('source.zip','w',compression=ZIP_DEFLATED) as z:
    for f in files:z.write(f)
with ZipFile('source.zip') as z:assert z.testzip() is None
with open('SHA256SUMS','w') as f:
    for file in ['out.mp4','source.zip','out.srt']:
        f.write(sha256(Path(file).read_bytes()).hexdigest()+'  '+file+'\n')
