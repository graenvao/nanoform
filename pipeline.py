"""Build NANOFORM static assets. Run with --phantom for the geometric test case."""
import argparse
import json
import re
import time
from itertools import combinations
from pathlib import Path

import fast_simplification
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes, mesh_surface_area


def phantom():
    n = 160
    z, y, x = np.ogrid[:n, :n, :n]
    z, y, x = z - 80, y - 80, x - 80
    t = np.linspace(0, 2 * np.pi, 1800, endpoint=False)

    def tube(r, angle, height, width):
        seed = np.ones((n,) * 3, bool)
        path = np.array([height, r * np.sin(angle), r * np.cos(angle)])
        seed[tuple(np.rint(path + 80).astype(int))] = False
        return ndi.distance_transform_edt(seed) < width

    knot = tube(43 + 16*np.cos(3*t), 2*t, 21*np.sin(3*t), 9)
    orbit = tube(38 + 16*np.cos(3*t), 2*t, 21*np.sin(3*t)+16, 4)
    beads = tube(70, t[::60], 17*np.cos(3*t[::60]), 4.8)
    core = (x/15)**2 + (y/15)**2 + (z/33)**2 < 1
    masks = dict(knot=knot, orbit=orbit & ~knot, beads=beads & ~knot & ~orbit,
                 core=core & ~knot & ~orbit)
    names = dict(knot='Trefoil', orbit='Filament', beads='Satellites', core='Ellipsoid')
    intensity = np.random.default_rng(1).normal(48, 12, knot.shape)
    for i, mask in enumerate(masks.values()):
        intensity += (65+25*i)*mask + 40*(mask ^ ndi.binary_erosion(mask))
    return dict(**masks, em=intensity.clip(0,255).astype('u1'), spacing=np.full(3,4),
                meta=json.dumps(dict(synthetic=True, title='Trefoil phantom', names=names,
                                     source='NANOFORM geometric test fixture • synthetic intensity')))


def boundary(mask):
    return mask ^ ndi.binary_erosion(mask)


def cumulative(values):
    return np.bincount(np.ceil(values[values <= 100]).astype(int), minlength=101).cumsum().tolist()


def analyze(masks, spacing):
    edges = {i: boundary(m) for i,m in masks.items()}
    nearest = {i: np.full(e.sum(), np.inf) for i,e in edges.items()}
    directed = {}
    if len(masks)==1:
        # Reserved sentinel outside supported threshold range. No proximity available.
        next(iter(nearest.values())).fill(101)
        return edges,nearest,[]
    for target, e in edges.items():
        field = ndi.distance_transform_edt(~e, sampling=spacing)
        for source, q in edges.items():
            if source != target:
                d = field[q]
                directed[source,target] = (float(d.min()), cumulative(d))
                np.minimum(nearest[source], d, out=nearest[source])
        del field
    pairs = [dict(a=a, b=b, min=directed[a,b][0], counts=directed[a,b][1],
                  reverse=directed[b,a][1]) for a,b in combinations(edges,2)]
    return edges, nearest, pairs


def surface(mask, spacing):
    v, f, _, _ = marching_cubes(np.pad(mask,1), 0.5, spacing=spacing,
                               allow_degenerate=False)
    # ZYX to XYZ reflects winding. Default descent normals then face outward.
    return np.ascontiguousarray((v-spacing)[:,::-1]), np.ascontiguousarray(f,dtype=np.int32)


def metrics(v, f):
    a,b,c = v[f].transpose(1,0,2)
    volume = np.einsum('ij,ij->', a, np.cross(b,c)) / 6
    edges = np.concatenate((f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]))
    edges.sort(axis=1)
    _, multiplicity = np.unique(edges[:,0].astype('int64')*len(v)+edges[:,1],return_counts=True)
    return dict(area=float(mesh_surface_area(v,f)), meshVolume=float(volume),
                triangles=len(f), irregularEdges=int((multiplicity != 2).sum()))


def write_layer(folder, key, mask, spacing, edge, nearest, name):
    v,f = surface(mask,spacing)
    base = metrics(v,f)
    volume = float(mask.sum() * spacing.prod())
    tree = cKDTree((np.argwhere(edge)*spacing)[:,::-1])
    lods = []
    for level, (fraction, cap) in enumerate(((0.21,52000),(0.65,180000))):
        budget = max(2000,min(cap,int(len(f)*fraction)))
        while True:
            p,t = (fast_simplification.simplify(v,f,target_count=budget)
                   if budget < len(f) else (v,f))
            report = metrics(p,t)
            if not report["irregularEdges"] or budget >= len(f):
                break
            budget = int(budget*1.45)
        p = p.astype('<f4')
        t = t.astype('<u4')
        assert np.isfinite(p).all() and t.max()<len(p)
        d = nearest[tree.query(p)[1]]
        with (folder/f'{key}-{level}.bin').open('wb') as out:
            np.array([len(p),t.size],'<u4').tofile(out)
            p.tofile(out)
            d.astype('<f4').tofile(out)
            t.tofile(out)
        report = metrics(p.astype(float),t)
        report.update(areaErrorPct=100*(report['area']/base['area']-1),
                      volumeErrorPct=100*(report['meshVolume']/volume-1))
        lods.append(report)
    return dict(id=key, name=name, volume=volume, area=base['area'], voxels=int(mask.sum()),
                boundary=int(edge.sum()), reference=base, lods=lods)


def build(data, folder):
    start = time.perf_counter()
    spacing = np.array(data['spacing'],float)
    em = data['em']
    meta = json.loads(str(data['meta']))
    if (spacing.shape != (3,) or not np.isfinite(spacing).all() or (spacing<=0).any()
        or em.ndim != 3 or em.dtype != np.uint8 or type(meta.get('synthetic')) is not bool):
        raise ValueError('Invalid spacing, intensity or provenance')
    masks = {}
    for key in data:
        if key in ('em','meta','spacing'):
            continue
        m = data[key]
        if (not re.fullmatch('[A-Za-z0-9_-]+',key) or m.shape!=em.shape
            or not m.any() or not ((m==0)|(m==1)).all()):
            raise ValueError(f'Invalid binary mask {key}')
        masks[key] = m.astype(bool)
    if not masks:
        raise ValueError('At least one mask required')
    folder.mkdir(parents=True,exist_ok=True)
    for i in range(0,len(em),16):
        em[i:i+16].tofile(folder/f'z{i}.bin')
    edges,nearest,pairs = analyze(masks,spacing)
    layers = [write_layer(folder,key,m,spacing,edges[key],nearest[key],
                          meta.get('names',{}).get(key,key)) for key,m in masks.items()]
    report = dict(shape=list(em.shape),spacing=spacing.tolist(),meta=meta,layers=layers,
                  pairs=pairs,elapsedSeconds=round(time.perf_counter()-start,3))
    (folder/'manifest.json').write_text(json.dumps(report,indent=2,allow_nan=False))
    print(meta.get("title", "Crop"),report['elapsedSeconds'],'s')
    for layer in layers:
        print(layer['id'],layer['reference'],layer['lods'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--phantom',action='store_true')
    parser.add_argument('--input',type=Path,default=Path('input.npz'))
    parser.add_argument('--out',type=Path)
    args = parser.parse_args()
    if not args.out:
        args.out = Path('public/data') / ('demo' if args.phantom else 'crop162')
    if args.phantom:
        build(phantom(),args.out)
    else:
        with np.load(args.input,allow_pickle=False) as archive:
            build(archive,args.out)
