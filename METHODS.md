# Geometry and reproducibility

See [SOURCE.md](SOURCE.md) for data attribution, calibration and acquisition. From the project directory, after installing the Python dependencies, run the following.

```sh
python acquire.py
python pipeline.py --out public/data/crop162
python pipeline.py --phantom --out public/data/demo
python -m unittest -v
```

The optional demo is entirely synthetic. Its seeded noise and mathematical shapes exercise the renderer without representing any specimen. For a separate sample, pass `--input sample.npz --out public/data/sample` with a common ZYX grid of uint8 `em`, nonempty 0/1 masks keyed by short class IDs, a three-element vector `spacing` in nm, and a scalar JSON string `meta` containing a boolean `synthetic`, class `names` mapping and source details. Use a fresh output directory for grids of different sizes.

## Meaning of the measurements

- Volume per class equals foreground count times voxel volume. Surface area comes from the unsimplified 0.5 isosurface of the binary mask (Lewiner marching cubes). Zero padding adds artificial caps at the six crop faces. Area includes these caps and depends on digitization and segmentation. Objects truncated by the crop are incomplete. Aggregation loses instance identities and internal boundaries.
- A boundary voxel lies inside a class and has at least one of its six face neighbors outside, including exterior padding. For each target class B, a SciPy Euclidean distance transform sampled in physical units computes nearest B boundary-center distances at every A boundary center. The graph uses the minimum per pair. `counts[t]` records how many A centers lie within t nm of B. `reverse[t]` measures B toward A. These are counts of centers, with no correction for surface orientation. Two face-adjacent centers on this grid are 4 nm apart even when their voxel boxes touch.
- Mesh vertices sample the nearest center of their own boundary and carry its minimum distance to any other class. Interpolation, decimation and nearest-center ties make the heatmap approximate. Mesh clipping and visibility do not recompute statistics. Distances concern the sampled crop alone. Spatial proximity cannot establish binding, contact, communication or causality.
- In this crop, all 492,650 nuclear envelope voxels also belong to the ER mask. The raw classes retain this overlap. Their minimum distance is zero and their volumes cannot be added to obtain a union. Shared surfaces can coincide in the viewer.
- Mesh coordinates use XYZ in nm relative to the first voxel center. Little-endian files contain two uint32 values (vertex and index counts), float32 XYZ triples, one float32 distance per vertex and uint32 triangle indices. EM files contain up to 16 consecutive uint8 planes in C order. `z16.bin` starts at aligned plane 16.

## Crop 162 measurements

One cloud CPU run took 9.831 s from array decoding through analysis and binary writes, excluding network acquisition and manifest serialization. Timings vary. Quadric simplification starts at 21% and 65% of faces with initial targets capped at 52,000 and 180,000 per class, and a floor of 2,000 for larger meshes. The budget grows if edges fail the two-face incidence check.

| Mesh | Total triangles | Max absolute area change vs full mesh | Max absolute signed mesh volume deviation vs voxel volume |
|---|---:|---:|---:|
| Coarse | 198,970 | 0.5833% | 1.112% |
| Fine | 815,962 | <0.0001% | 0.904% |

All reference and display meshes passed the edge-incidence check. This does not guarantee absence of self-intersections or preservation of topology, small components or local geometry. Signed volumes use oriented triangles with the origin as tetrahedral apex. Full per-class diagnostics are in the manifest. These compare numerical representations of the same labels and cannot validate the annotations biologically.

| Threshold (nm) | Qualifying class pairs of 21 | Mitochondrial boundary centers near ER of 44,086 | ER boundary centers near mitochondria of 110,740 |
|---:|---:|---:|---:|
| 0 | 1 | 0 | 0 |
| 8 | 10 | 6 | 6 |
| 16 | 12 | 3,313 | 3,396 |
| 32 | 17 | 11,131 | 12,234 |
| 64 | 20 | 23,143 | 36,917 |
| 100 | 21 | 33,635 | 57,745 |

Automated tests cover anisotropic point separation, parallel planes, a discretized sphere (volume tolerance 1%, area tolerance 12% for voxel stair steps), calibration, EM chunk reassembly checksum, mesh buffer sizes and indexing, finite attributes, edge-incidence diagnostics and monotonic threshold counts. Regenerating data with a different library version may change mesh simplification or tie resolution.

## Multi-sample analysis

Run the full sequence in README.md, including enrich.py after generating both biological samples. In the single-class COS-7 volume the mesh distance slot contains 101, a reserved out-of-slider sentinel. No distance or graph is reported. The manifest has no pairs. The viewer blocks heatmap mode for single-class inputs.

Each mZ.bin stores unsigned 8-bit annotation bits for the same 16-slice range as zZ.bin, bit zero first in manifest.maskBits order. Bits preserve overlapping labels independently. mid.png is a lossless aligned slice at floor(depth / 2). Both thumbnail frames show the same physical area for these two cubes. No attempt is made to register the specimens to one another.

Compare computes crop volume C as the product of physical side lengths. Given mask volume V in nm³ and capped area S in nm², the metrics are 100 V/C (%), 1000 S/C (µm⁻¹) and 1000 S/V (µm⁻¹). The two sensitivity rows repeat the first metric after one binary erosion or dilation with a six-connected cross including its center. Outside the crop is false. Dilation stops at the crop and erosion shrinks artificial cut faces. The resulting range measures a deterministic perturbation of this mask. It does not bound all errors or represent replicates. Source preparation, label resolution, manual annotation and arbitrary sample location remain confounded.

## Volume 03 · spatial matrix and distributions

The matrix expands each unordered pair into two directions. For source A and target B it reports the minimum Euclidean separation and the fraction of A boundary centers at or below the chosen distance from B boundary centers. Rows can be restricted to one source and to nonzero counts, then ordered by minimum, count or fraction. Filtering never changes the denominator. CSV includes the displayed rows plus counts and fractions at the threshold and fractions at ±4 nm, clamped to 0–100 nm. The network counts each unordered pair once. The sensitivity plot recomputes that count at every integer threshold. The nearest-class heatmap includes hidden classes and is independent of matrix filters.

Each mask is labeled with SciPy's default 3D six-neighbor connectivity. A face-connected component is a descriptive region. Counts cannot be interpreted as organelle counts. A component touching any of the six crop faces is marked once. Volumes use voxel counts times physical voxel volume. Histogram bins are left-inclusive at 0, 10³, 10⁴, 10⁵, 10⁶ and 10⁷ nm³. Quartiles use linear percentile interpolation. Depth profiles count class voxels per XY plane. The first maximum is used for ties. These analyses use all voxels regardless of camera clipping.

See SCENE.md for orthographic projection and the synthetic rendering check. The probe shows aligned uint8 intensity and all included labels at one voxel even if the corresponding surfaces are hidden. The projected marker is visible through occluders. A mesh click rounds the interpolated surface position to a voxel center, which can land outside a mask. Empty coverage cannot establish biological absence.
