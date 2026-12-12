"""Bundle just the inputs, project documentation and regeneration tools."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
files=[*Path('src').glob('*.*'),*Path('assets').rglob('*')]
files.extend(map(Path,['render.sh','package.json','package-lock.json','requirements.txt','README.md',
                        'REVIEW.md','CREDITS.md','script.txt','narration.srt','.gitignore']))
with ZipFile('source.zip','w',compression=ZIP_DEFLATED,compresslevel=7) as archive:
    for p in sorted(files):
        if p.is_file():archive.write(p)
with ZipFile('source.zip') as archive:
    assert archive.testzip() is None
    for p in files:
        if p.is_file():assert archive.read(str(p))==p.read_bytes()
    print('Checked',len(archive.namelist()),'files in source.zip')
