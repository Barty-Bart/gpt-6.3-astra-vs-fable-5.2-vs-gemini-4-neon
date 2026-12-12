"""Optional local check of the delivered AAC. See README for dependencies."""
import re,subprocess
from pathlib import Path
from pywhispercpp.model import Model
root=Path('build')
subprocess.run(['ffmpeg','-v','error','-y','-i','out.mp4','-vn','-ar','16000','-ac','1',str(root/'hear.wav')],check=True)
m=Model(str(root/'ggml-tiny.en.bin'),context_params={'use_gpu':False},n_threads=5,print_progress=False,print_realtime=False,print_timestamps=False,language='en')
segments=m.transcribe(str(root/'hear.wav'))
text=' '.join(s.text.strip() for s in segments)
(root/'transcript.txt').write_text(text+'\n')
print(text)
def words(s):return re.findall(r'[a-z0-9]+',s.lower())
expected=words(Path('script.txt').read_text())
print('Recognized',len(words(text)),'words. Script contains',len(expected))
if words(text)!=expected:raise SystemExit('Review differences between build/transcript.txt and script.txt')
