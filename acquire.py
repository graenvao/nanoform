"""Fetch only intersecting Zarr v2 chunks for CellMap crop162."""
import concurrent.futures as futures
import hashlib
import itertools
import json
from pathlib import Path
import time

import numpy as np
import requests
import zarr

ROOT = "https://janelia-cosem-datasets.s3.amazonaws.com/jrc_mus-kidney/jrc_mus-kidney.zarr/recon-1/"
GT = "labels/groundtruth/crop162/"
EM = "em/fibsem-uint8/"
CACHE = Path(".cache/crop162")
NAMES = dict(mito="Mitochondria", er="Endoplasmic reticulum", mt="Microtubules",
             pm="Plasma membrane", endo="Endosomes", ves="Vesicles", ne="Nuclear envelope")


def fetch(key):
    path = CACHE / key
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        for attempt in range(4):
            try:
                response = requests.get(ROOT + key, timeout=30)
                # Sparse Zarr arrays omit chunks containing only fill values.
                if key.startswith(GT) and key[-1].isdigit() and response.status_code == 404 and b"NoSuchKey" in response.content:
                    return None
                response.raise_for_status()
                path.write_bytes(response.content)
                break
            except requests.RequestException:
                if attempt == 3:
                    raise
                time.sleep(2**attempt)
    return path


def read(prefix, start, size, pitch, origin):
    group = json.loads(fetch(prefix+".zattrs").read_text())["multiscales"][0]
    assert [(a["name"],a["unit"]) for a in group["axes"]] == [(a,"nanometer") for a in "zyx"]
    level = group["datasets"][0]
    assert level["path"] == "s0"
    scale, trans = level["coordinateTransformations"]
    assert scale["scale"] == [pitch]*3 and trans["translation"] == origin
    key = prefix+"s0/"
    info = json.loads(fetch(key+".zarray").read_text())
    assert info["dimension_separator"] == "/"
    stop = start + size
    indices = [range(a//c, (b-1)//c+1) for a,b,c in zip(start,stop,info["chunks"])]
    keys = [key+"/".join(map(str,i)) for i in itertools.product(*indices)]
    with futures.ThreadPoolExecutor(12) as pool:
        list(pool.map(fetch,keys))
    arr = zarr.open_array(str(CACHE / key), mode="r")[tuple(map(slice,start,stop))]
    assert arr.shape == (size,)*3
    print(prefix,arr.min(),arr.max(),flush=True)
    return arr


def main():
    origin = [84398,56814,38142]
    start = (np.array(origin)+2)//8
    assert (8*start-2 == origin).all()
    em = read(EM,start,100,8,[0]*3)
    assert em.dtype == np.uint8 and em.std() > 0
    for axis in range(3):
        em = em.repeat(2,axis)
    masks = {}
    for name in NAMES:
        prefix = GT+name+"/"
        ann = json.loads(fetch(prefix+"s0/.zattrs").read_text())["cellmap"]["annotation"]
        a = read(prefix,np.zeros(3,dtype=int),200,4,origin)
        enc = ann["annotation_type"]["encoding"]
        assert ann["class_name"] == name and not np.any(a == enc["unknown"])
        masks[name] = a != enc["absent"]
        assert masks[name].sum() == a.size - ann["complement_counts"]["absent"] > 0
    meta = dict(names=NAMES, synthetic=False, source=ROOT+GT, emSource=ROOT+EM,
                collection="jrc_mus-kidney",crop=162,originZYX=origin,emStartZYX=start.tolist(),
                emSpacingNm=8,emResampling="Nearest ×2",alignment="recon-1")
    meta["sha256"] = {k:hashlib.sha256(v.tobytes()).hexdigest() for k,v in dict(em=em,**masks).items()}
    reference = json.loads(Path(__file__).with_name("source-hashes.json").read_text())
    if reference != meta["sha256"]:
        raise ValueError("Decoded arrays differ from reference. Inspect cache and upstream data version.")
    np.savez_compressed("input.npz",em=em,spacing=[4.,4.,4.],meta=json.dumps(meta),**masks)


if __name__ == "__main__":
    main()
