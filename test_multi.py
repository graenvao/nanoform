from pathlib import Path
from unittest import TestCase
import hashlib,json
import numpy as np
from enrich import sensitivity

class MultipleSamples(TestCase):
    def test_single_voxel(self):
        a=np.zeros((5,5,5),bool)
        a[2,2,2]=True
        self.assertEqual(sensitivity(a),[0,100*7/125])

    def test_samples(self):
        for key,file in [('crop162','input.npz'),('cos','cos.npz')]:
            with self.subTest(key=key),np.load(file) as a:
                folder=Path('public/data')/key
                m=json.loads((folder/'manifest.json').read_text())
                self.assertFalse(m['meta']['synthetic'])
                digest=hashlib.sha256()
                for z in range(0,m['shape'][0],16):
                    digest.update((folder/f'z{z}.bin').read_bytes())
                self.assertEqual(digest.hexdigest(),m['meta']['sha256']['em'])
                packed=np.frombuffer(b''.join((folder/f'm{z}.bin').read_bytes() for z in range(0,m['shape'][0],16)),np.uint8).reshape(m['shape'])
                for l in m['layers']:
                    mask=a[l['id']].astype(bool)
                    self.assertEqual(hashlib.sha256(mask.tobytes()).hexdigest(),m['meta']['sha256'][l['id']])
                    self.assertEqual(int(mask.sum()),l['voxels'])
                    self.assertTrue(np.array_equal(mask,(packed & (1<<m['maskBits'].index(l['id'])))>0))
                    lower,upper=l['sensitivityPct']
                    self.assertLessEqual(lower,100*mask.mean())
                    self.assertGreaterEqual(upper,100*mask.mean())
