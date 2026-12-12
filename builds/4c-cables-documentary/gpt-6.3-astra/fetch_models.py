"""Fetch the exact two free model files needed to regenerate the voice master."""
from pathlib import Path
from hashlib import sha256
import subprocess
root=Path('models')
root.mkdir(exist_ok=True)
source='https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
def matches(path,digest):
    if not path.is_file(): return False
    h=sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(1048576),b''):h.update(block)
    return h.hexdigest()==digest
for name,digest in [
    ('kokoro-v1.0.onnx','7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5'),
    ('voices-v1.0.bin','bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d')]:
    dest=root/name
    if not matches(dest,digest):
        partial=root/(name+'.part')
        subprocess.run(['curl','-fL','--retry','4',source+name,'-o',str(partial)],check=True)
        if not matches(partial,digest):raise RuntimeError('SHA-256 mismatch for '+name)
        partial.replace(dest)
    print('Verified',name)
