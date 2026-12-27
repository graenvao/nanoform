"""Run with python -m unittest -v after generating assets."""
import hashlib
import json
from pathlib import Path
import unittest

import numpy as np

from pipeline import analyze, metrics, surface


class Geometry(unittest.TestCase):
    def test_points(self):
        a = np.zeros((5,5,5),bool)
        b = np.zeros_like(a)
        a[0,0,0] = b[1,2,3] = True
        _, d, pairs = analyze(dict(a=a,b=b),[8,3,4])
        self.assertAlmostEqual(pairs[0]['min'],np.sqrt(244))
        self.assertAlmostEqual(d['a'][0],np.sqrt(244))
        self.assertEqual(pairs[0]['counts'][15:17],[0,1])

    def test_parallel_sheets(self):
        a = np.zeros((5,5,5),bool)
        b = np.zeros_like(a)
        a[0] = b[2] = True
        _, _, pairs = analyze(dict(a=a,b=b),[4]*3)
        self.assertEqual(pairs[0]['reverse'][7:9],[0,25])

    def test_sphere(self):
        z,y,x = np.ogrid[-32:33,-32:33,-32:33]
        m = x*x+y*y+z*z <= 30**2
        v,f = surface(m,np.array([4]*3))
        stats = metrics(v,f)
        self.assertEqual(stats['irregularEdges'],0)
        self.assertLess(abs(stats['meshVolume']/(4*np.pi*120**3/3)-1),.01)
        self.assertLess(abs(stats['area']/(4*np.pi*120**2)-1),.12)

    def test_assets(self):
        files = sorted(Path('public/data').glob('*/manifest.json'))
        self.assertTrue(files)
        for path in files:
            with self.subTest(sample=path.parent):
                data = json.loads(path.read_text())
                z,y,x = data['shape']
                if path.parent.name == 'crop162':
                    self.assertEqual(data['spacing'],[4,4,4])
                    self.assertEqual(data['shape'],[200,200,200])
                    self.assertEqual(data['meta']['emSpacingNm'],8)
                    expected = json.loads(Path('source-hashes.json').read_text())
                    self.assertEqual(expected,data['meta']['sha256'])
                    digest = hashlib.sha256()
                    for i in range(0,z,16):
                        digest.update((path.parent/f'z{i}.bin').read_bytes())
                    self.assertEqual(digest.hexdigest(),expected['em'])
                for i in range(0,z,16):
                    self.assertEqual((path.parent/f'z{i}.bin').stat().st_size,min(z-i,16)*y*x)
                sizes = {}
                for layer in data['layers']:
                    key = layer['id']
                    sizes[key] = layer['boundary']
                    self.assertEqual(layer['volume'],layer['voxels']*np.prod(data['spacing']))
                    self.assertEqual(layer['reference']['irregularEdges'],0)
                    for j,lod in enumerate(layer['lods']):
                        raw = (path.parent/f'{key}-{j}.bin').read_bytes()
                        n,k = map(int,np.frombuffer(raw,'<u4',count=2))
                        self.assertEqual(len(raw),8+16*n+4*k)
                        self.assertEqual(k,lod['triangles']*3)
                        self.assertLess(np.frombuffer(raw,'<u4',offset=8+16*n).max(),n)
                        self.assertTrue(np.isfinite(np.frombuffer(raw,'<f4',offset=8,count=n*4)).all())
                        self.assertEqual(lod['irregularEdges'],0)
                self.assertEqual(len(data['pairs']),len(sizes)*(len(sizes)-1)//2)
                for pair in data['pairs']:
                    for name, key in [('counts','a'),('reverse','b')]:
                        values = pair[name]
                        self.assertEqual(len(values),101)
                        self.assertEqual(sorted(values),values)
                        self.assertLessEqual(values[-1],sizes[pair[key]])
                        self.assertEqual(np.flatnonzero(values).tolist(),
                                         list(range(int(np.ceil(pair['min'])),101)))


if __name__=='__main__':
    unittest.main()
