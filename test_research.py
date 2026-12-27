import unittest
import numpy as np
from distributions import describe
from pipeline import analyze

class Research(unittest.TestCase):
    def test_diagonal_and_clipping(self):
        a=np.zeros((7,7,7),bool)
        a[0,0,0]=a[1,1,1]=True
        a[3:5,3:5,3:5]=True
        d=describe(a,[2,4,8])
        self.assertEqual((d['components'],d['clipped']),(3,1))
        self.assertEqual(d['depthVoxels'],[1,1,0,4,4,0,0])
        self.assertEqual(d['quartilesNm3'],[64,64,288])
    def test_exact_bins(self):
        a=np.zeros((8,8,8),bool); a[1,1,1]=True; a[4,4:6,1:6]=True
        self.assertEqual(describe(a,[10]*3)['bins'],[0,1,1,0,0,0])
    def test_directed_proximity(self):
        a=np.zeros((7,7,7),bool); b=a.copy()
        a[1,1,1]=a[1,1,3]=True; b[1,1,2]=True
        _,_,pairs=analyze(dict(a=a,b=b),[2,4,8])
        p=pairs[0]
        self.assertEqual(p['min'],8)
        self.assertEqual(p['counts'][7:9],[0,2])
        self.assertEqual(p['reverse'][7:9],[0,1])
    def test_coincident_centers(self):
        a=np.zeros((3,3,3),bool); a[1,1,1]=True
        _,_,pairs=analyze(dict(a=a,b=a.copy()),[4]*3)
        self.assertEqual(pairs[0]['counts'][0],1)
