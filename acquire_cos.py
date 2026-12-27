"""Fetch only intersecting Zarr v2 chunks for CellMap crop234."""
import concurrent.futures as futures
import hashlib
import itertools
import json
from pathlib import Path
import time

import numpy as np
import requests
import zarr

ROOT = "https://janelia-cosem-datasets.s3.amazonaws.com/jrc_cos7-1a/jrc_cos7-1a.zarr/recon-1/"
GT = "labels/groundtruth/crop234/"
EM = "em/fibsem-uint8/"
CACHE = Path(".cache/crop234")
NAMES = dict(mito="Mitochondria")


# Ten stored chunks and 54 explicit S3 NoSuchKey responses in the original
# acquisition. Pin the sparse layout and verify all decoded bytes below.
STORED = ['2/1/0', '2/2/0', '2/2/1', '2/3/0', '3/1/0', '3/1/1', '3/2/0', '3/2/1', '3/3/0', '3/3/1']


def fetch(key):
    path = CACHE / key
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        for attempt in range(8):
            try:
                response = requests.get(ROOT + key, timeout=30)
                response.raise_for_status()
                path.write_bytes(response.content)
                break
            except requests.RequestException:
                if attempt == 7:
                    raise
                time.sleep(min(20,2**attempt))
    return path


def read(prefix, start, size, pitch, origin):
    group = json.loads(fetch(prefix+".zattrs").read_text())["multiscales"][0]
    assert [(a["name"],a["unit"]) for a in group["axes"]] == [(a,"nanometer") for a in "zyx"]
    index = int(prefix.startswith(GT))
    level = group["datasets"][index]
    assert level["path"] == f"s{index}"
    scale, trans = level["coordinateTransformations"]
    assert scale["scale"] == [pitch]*3 and trans["translation"] == origin
    key = prefix+level["path"]+"/"
    info = json.loads(fetch(key+".zarray").read_text())
    assert info["dimension_separator"] == "/"
    stop = start + size
    indices = [range(a//c, (b-1)//c+1) for a,b,c in zip(start,stop,info["chunks"])]
    keys = [key+"/".join(map(str,i)) for i in itertools.product(*indices)]
    if prefix.startswith(GT):
        assert info["shape"] == [200]*3 and info["chunks"] == [64]*3 and info["fill_value"] == 0
        keys = [key + suffix for suffix in STORED]
    with futures.ThreadPoolExecutor(6) as pool:
        list(pool.map(fetch,keys))
    arr = zarr.open_array(str(CACHE / key), mode="r")[tuple(map(slice,start,stop))]
    assert arr.shape == (size,)*3
    print(prefix,arr.min(),arr.max(),flush=True)
    return arr


def main():
    origin = [2761,5161,10671]
    start = (np.array(origin)-1)//2
    assert (2*start+1 == origin).all()
    raw = read(EM,start,400,2,[0]*3)
    assert raw.dtype == np.uint8 and raw.std() > 0
    em = np.rint(raw.reshape(200,2,200,2,200,2).mean(axis=(1,3,5))).astype(np.uint8)
    masks = {}
    for name in NAMES:
        prefix = GT+name+"/"
        ann = json.loads(fetch(prefix+".zattrs").read_text())["cellmap"]["annotation"]
        a = read(prefix,np.zeros(3,dtype=int),200,4,origin)
        enc = ann["annotation_type"]["encoding"]
        assert ann["class_name"] == name and not np.any(a == enc["unknown"])
        assert enc == {"absent":0, "unknown":255} and np.array_equal(np.unique(a),[0,1])
        masks[name] = a != enc["absent"]
        assert masks[name].sum() == 149022
        assert masks[name].any() and not masks[name].all()
        print(name,masks[name].sum(),flush=True)
    meta = dict(names=NAMES, synthetic=False, source=ROOT+GT, emSource=ROOT+EM,
                collection="jrc_cos7-1a",crop=234,originZYX=origin,emStartZYX=start.tolist(),
                emSpacingNm=2,emResampling="2×2×2 mean",alignment="recon-1",
                labelLevel="s1",emLevel="s0",labelNativeSpacingNm=2,
                license="https://creativecommons.org/licenses/by/4.0/",
                attribution="CellMap Project Team et al. (2024), Janelia Research Campus",
                labelDOI="10.25378/janelia.24256111.v1",emDOI="10.25378/janelia.24943716.v1")
    meta["sha256"] = {k:hashlib.sha256(v.tobytes()).hexdigest() for k,v in dict(em=em,**masks).items()}
    meta["nativeEmSha256"] = hashlib.sha256(raw.tobytes()).hexdigest()
    hashes = dict(**meta["sha256"],nativeEm=meta["nativeEmSha256"])
    reference = json.loads(Path(__file__).with_name("cos-hashes.json").read_text())
    if hashes != reference:
        raise ValueError("Decoded arrays differ from reference. Check cache or source version.")
    np.savez_compressed("cos.npz",em=em,spacing=[4.,4.,4.],meta=json.dumps(meta),**masks)


if __name__ == "__main__":
    main()
