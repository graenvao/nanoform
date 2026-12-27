# COS-7 data attribution and registration

Interphase COS-7, CellMap Challenge crop234. Both sources are released by Janelia Research Campus under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain attribution, links, and descriptions of changes when sharing adaptations. No endorsement is implied.

- CellMap Project Team, Rebecca Arruda, Davis Bennett, Nora Forknall, Woohyun Park, Alyson Petruncio et al. (2024). [Manual organelle segmentations, interphase COS-7, crop234](https://doi.org/10.25378/janelia.24256111.v1). Primary annotator Alyson Petruncio. [Record and license](https://api.figshare.com/v2/articles/24256111).
- CellMap Project Team, Melanie Freeman, Harald Hess, David P. Hoffman, Andy Moore, H. Amalia Pasolli et al. (2024). [Reconstructed FIB-SEM of interphase COS-7](https://doi.org/10.25378/janelia.24943716.v1). [Record and license](https://api.figshare.com/v2/articles/24943716).

The [training manifest](https://github.com/janelia-cellmap/cellmap-segmentation-challenge/blob/main/src/cellmap_segmentation_challenge/utils/manifest.csv) links row 234 to the [COSEM bucket](https://registry.opendata.aws/janelia-cosem/) at `jrc_cos7-1a/jrc_cos7-1a.zarr/recon-1`. This is a subvolume of a cell. The source crop covers an 800 nm cube sampled at 2 nm, 400³ voxels, beginning at EM index (1380, 2580, 5335) in Z,Y,X order.

## Reproduction

Use the same environment as the kidney pipeline. Run from the project directory.

```sh
python acquire_cos.py
python pipeline.py --input cos.npz --out public/data/cos
```

The official label pyramid at `labels/groundtruth/crop234/<class>/s1` places the first 4 nm voxel center at (2761, 5161, 10671) nm. The global EM s1 grid is shifted by 2 nm in X relative to those labels. Instead, we average each aligned 2×2×2 block of native `em/fibsem-uint8/s0` intensities and round to nearest uint8 (ties to even). This places the first average at the same center as the labels. The displayed EM is downsampled. Thin structures, small objects and gaps can change or disappear at 4 nm. Measurements refer to that grid.

Class encodings come from each label group's metadata. Masks combine all instance IDs within each class. Unknown voxels are rejected. An explicit S3 NoSuchKey for a label chunk means the Zarr fill value applies. A connection failure is an error. Derived outputs include colored surfaces, measurements and proximity summaries.

## Scope and validation

Only the mitochondrial class is included. Inter-class proximity is unavailable. The upstream annotation includes other structures, but additional label downloads encountered HTTP 503. No partial masks were used. The mitochondrial object intersects crop boundaries. Its in-crop volume is not a whole-organelle measurement.

The initial acquisition enumerated all 64 mitochondrial chunk coordinates at s1. Ten stored chunks were decoded, and 54 explicitly absent keys gave zero-fill. The reproduction script pins these ten keys, checks group encoding (0 absent, 255 unknown), and verifies that only IDs 0 and 1 occur. The s1 array has no separate complement-count record. It contains 149,022 occupied voxels (9,537,408 nm³). Upstream s0 metadata reports 1,197,521 occupied voxels (9,580,168 nm³), based on the recorded absent and unknown counts. The s1 volume is 0.45% smaller. This measures resolution sensitivity, not annotation accuracy.

The script compares C-order bytes of the cropped native EM, averaged EM and Boolean mask against local SHA-256 references in `cos-hashes.json`. These are reproducibility checks, not signatures from the source. Regeneration from the populated cache matched these hashes.
