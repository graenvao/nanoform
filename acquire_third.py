"""Download Janelia liver crop132 using Zarr 3 (EM v2, annotations v3)."""
import hashlib
import itertools
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import time

import numpy as np
import requests
import zarr

ROOT = "https://janelia-cosem-datasets.s3.amazonaws.com/jrc_mus-liver/jrc_mus-liver.zarr/recon-1/"
GT = "labels/groundtruth/crop132/"
EM = "em/fibsem-uint8/"
CACHE = Path(".cache/crop132")
NAMES = dict(mito="Mitochondria", er="Endoplasmic reticulum", ves="Vesicles",
             perox="Peroxisomes", ne="Nuclear envelope", endo="Endosomes")


def fetch(key):
    path = CACHE / key
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        for attempt in range(5):
            try:
                response = requests.get(ROOT + key, timeout=45)
                if key.startswith(GT) and key[-1].isdigit() and response.status_code == 404 and b"NoSuchKey" in response.content:
                    return None
                response.raise_for_status()
                path.write_bytes(response.content)
                break
            except requests.RequestException:
                if attempt == 4:
                    raise
                time.sleep(2**attempt)
    return path


def read(prefix, origin):
    labels = prefix.startswith(GT)
    if labels:
        group = json.loads(fetch(prefix+'zarr.json').read_text())['attributes']['ome']
    else:
        group = json.loads(fetch(prefix+'.zattrs').read_text())
    level = group['multiscales'][0]
    assert [(a["name"],a["unit"]) for a in level["axes"]] == [(a,"nanometer") for a in "zyx"]
    assert level["datasets"][0]["path"] == "s0"
    scale, trans = level["datasets"][0]["coordinateTransformations"]
    assert scale["scale"] == [8]*3
    start = (origin - trans["translation"]) / 8
    assert (start == start.astype(int)).all() and (start >= 0).all()
    start = start.astype(int)
    key = prefix+"s0/"
    if labels:
        assert not start.any()
        info = json.loads(fetch(key+"zarr.json").read_text())
        assert info["shape"] == [200]*3 and info["chunk_key_encoding"]["name"] == "default"
        chunks = info["chunk_grid"]["configuration"]["chunk_shape"]
        base = key+"c/"
    else:
        info = json.loads(fetch(key+".zarray").read_text())
        assert info["dimension_separator"] == "/"
        chunks = info["chunks"]
        base = key
    stop = start + 200
    indices = [range(a//c, (b-1)//c+1) for a,b,c in zip(start,stop,chunks)]
    keys = [base+"/".join(map(str,i)) for i in itertools.product(*indices)]
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(fetch,keys))
    arr = zarr.open_array(str(CACHE / key),mode="r")[tuple(map(slice,start,stop))]
    assert arr.shape == (200,)*3
    print(prefix,arr.min(),arr.max(),flush=True)
    if labels:
        ann = info['attributes']['cellmap']['annotation']
        enc = ann["annotation_type"]["encoding"]
        assert ann["class_name"] == prefix.split('/')[-2] and not np.any(arr == enc["unknown"])
        mask = arr != enc["absent"]
        assert mask.sum() == arr.size - ann["complement_counts"]["absent"] > 0
        return mask
    assert arr.dtype == np.uint8 and arr.std() > 0
    return arr,start


def main():
    if zarr.__version__.split('.')[0] != '3':
        raise RuntimeError('Use Zarr 3 for this sample. See THIRD.md.')
    origin = np.array([35544,45728,26576])
    masks = {name:read(GT+name+'/',origin) for name in NAMES}
    em,start = read(EM,origin)
    meta = dict(names=NAMES,synthetic=False,source=ROOT+GT,emSource=ROOT+EM,
                collection="jrc_mus-liver",crop=132,originZYX=origin.tolist(),emStartZYX=start.tolist(),
                emSpacingNm=8,emResampling="Native",alignment="recon-1",
                labelDOI="10.25378/janelia.24247078.v1",emDOI="10.25378/janelia.16913047.v2",
                license="CC BY 4.0")
    meta["sha256"] = {k:hashlib.sha256(v.tobytes()).hexdigest() for k,v in dict(em=em,**masks).items()}
    path = Path(__file__).with_name("third-hashes.json")
    if path.exists():
        if json.loads(path.read_text()) != meta["sha256"]:
            raise ValueError("Decoded arrays differ from reference. Check upstream version.")
    else:
        path.write_text(json.dumps(meta["sha256"], indent=2)+'\n')
    np.savez_compressed("third.npz",em=em,spacing=[8.,8.,8.],meta=json.dumps(meta),**masks)


if __name__ == "__main__":
    main()
