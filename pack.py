"""Pack the built project, excluding environment-specific files."""
from pathlib import Path
import json,zipfile
root=Path(__file__).resolve().parent
for compact in (True,False):
    name='Nanoform-Workstation-Compact' if compact else 'Nanoform-Workstation-Source'
    with zipfile.ZipFile(root.parent/(name+'.zip'),'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as z:
        for path in sorted(root.iterdir()):
            if path.is_dir() and path.name not in ('dist','licenses','research'): continue
            if path.is_file() and path.suffix not in (".md",".py",".json",".js",".mjs",".html",".css",".npz",".txt") and path.name!=".gitignore":continue
            if compact and path.name not in ('dist','licenses','README.md','METHODS.md','SOURCE.md','COS.md','THIRD.md','REPORT.md','SCENE.md'): continue
            for f in sorted(path.rglob('*')) if path.is_dir() else [path]:
                if not f.is_file():continue
                rel=f.relative_to(root)
                if compact and ('demo' in rel.parts or f.name.endswith('-1.bin')):continue
                b=f.read_bytes()
                if compact and rel.parts[:2]==('dist','data') and f.name=='manifest.json':
                    m=json.loads(b)
                    m['compact']=True
                    b=json.dumps(m,separators=(',',':')).encode()
                z.writestr(name+'/'+str(rel),b)
    print(name,round(Path(z.filename).stat().st_size/2**20,3),'MiB')
