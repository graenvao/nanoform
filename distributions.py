"""Descriptive component and depth measurements on the native analysis grid."""
import numpy as np
from scipy.ndimage import label

def describe(mask, spacing):
    labels, n = label(mask)
    counts = np.bincount(labels.ravel())[1:]
    clipped = np.zeros(n + 1, bool)
    for axis in range(3):
        clipped[np.unique(np.take(labels,[0,-1],axis=axis))]=True
    volumes=counts * np.prod(spacing)
    edges=np.array([0,1e3,1e4,1e5,1e6,1e7,np.inf])
    return dict(components=n, clipped=int(clipped[1:].sum()),
                bins=np.histogram(volumes,edges)[0].tolist(),
                quartilesNm3=np.percentile(volumes,[25,50,75]).tolist(),
                depthVoxels=np.count_nonzero(mask,axis=(1,2)).tolist())
