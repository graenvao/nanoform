"""Compute mask perturbations and central EM thumbnails after pipeline.py."""
from distributions import describe
import json
from pathlib import Path
from itertools import combinations
import numpy as np
from PIL import Image
from scipy.ndimage import binary_erosion, binary_dilation

def sensitivity(mask):
    return [100*np.count_nonzero(f(mask))/mask.size for f in (binary_erosion,binary_dilation)]

def enrich(key, path):
    folder=Path('public/data') / key
    file=folder/'manifest.json'
    m=json.loads(file.read_text())
    with np.load(path) as data:
        em=data['em']
        assert list(em.shape)==m['shape'] and json.loads(str(data['meta']))['sha256']==m['meta']['sha256']
        Image.fromarray(em[len(em)//2]).save(folder/'mid.png')
        masks={}
        for layer in m['layers']:
            name=layer['id']
            mask=masks[name]=data[name].astype(bool)
            assert mask.sum()==layer['voxels']
            layer['sensitivityPct']=sensitivity(mask)
            layer["distribution"]=describe(mask,m["spacing"])
        assert len(masks)<=8
        packed=np.zeros_like(em,dtype=np.uint8)
        for bit,mask in enumerate(masks.values()):
            packed |= mask.astype(np.uint8)<<bit
        for z in range(0,len(em),16):
            packed[z:z+16].tofile(folder/f'm{z}.bin')
        m['maskBits']=list(masks)
        m['overlaps']=[dict(a=a,b=b,voxels=int(count)) for a,b in combinations(masks,2)
                       if (count:=np.count_nonzero(masks[a]&masks[b]))]
    print(key,m['overlaps'])
    file.write_text(json.dumps(m,indent=2))

if __name__=='__main__':
    for key,path in [('crop162','input.npz'),('cos','cos.npz')]:
        enrich(key,path)
