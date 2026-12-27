# Data attribution and calibration

Both datasets are released by Janelia Research Campus under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain attribution, links and a description of changes when redistributing. No endorsement is implied.

- CellMap Project Team, Rebecca Arruda, Davis Bennett, Nora Forknall, Woohyun Park, Alyson Petruncio et al. (2024). [Manual organelle segmentations of mouse kidney, crop162](https://doi.org/10.25378/janelia.24247258.v1). Primary annotator Alyson Petruncio. [Record and license](https://api.figshare.com/v2/articles/24247258).
- CellMap Project Team, FIB-SEM Technology Group, Davis Bennett, Michael J. Caplan, Wei-Ping Li, Song Pang et al. (2021). [Reference isotropic 3D electron microscopy data of mouse kidney tissue](https://doi.org/10.25378/janelia.16913035.v2). [Record and license](https://api.figshare.com/v2/articles/16913035).

The [CellMap Challenge](https://cellmapchallenge.janelia.org/) provides the [data index](https://janelia-cellmap.github.io/cellmap-segmentation-challenge/available_data.html) and [training manifest](https://github.com/janelia-cellmap/cellmap-segmentation-challenge/blob/main/src/cellmap_segmentation_challenge/utils/manifest.csv). Row 162 points to the [COSEM public bucket](https://registry.opendata.aws/janelia-cosem/) under `jrc_mus-kidney/jrc_mus-kidney.zarr/recon-1/`. NANOFORM uses level s0 for both `em/fibsem-uint8` and `labels/groundtruth/crop162`.

## Changes and checks

This 800 nm cube samples tissue. It cannot establish whole-cell shapes or abundance. We select seven classes, merge instance IDs within each class into one binary mask, generate colored meshes, and derive morphological and proximity measurements. Missing label chunks with explicit S3 NoSuchKey responses use the Zarr fill value. Unknown voxels are rejected and each foreground total must agree with source complement counts.

Axis order throughout ingestion is Z,Y,X. The 200³ label grid has 4 nm pitch and first voxel center (84398, 56814, 38142) nm. The original 100³ EM region has 8 nm pitch, starting at voxel (10550, 7102, 4768), center (84400, 56816, 38144) nm. Both grids therefore begin at the same physical boundary. Each native uint8 EM intensity is repeated twice along each axis to align the viewer with labels. This preserves values without adding resolution. Adjacent slices in the aligned grid can share the identical EM image.

Run `python acquire.py` from the project directory with Zarr 2, NumPy and requests. Reusable Zarr chunks go in `.cache/crop162`. The output `input.npz` contains aligned arrays plus metadata. The reference hashes in `source-hashes.json` cover decoded C-order bytes of aligned uint8 EM and Boolean masks from the first successful acquisition. They detect changes on subsequent runs and are local checksums, not signatures supplied by Janelia.

**Nested annotations.** In the acquired masks, all 492,650 voxels of the nuclear envelope (ne) are also included in the 577,726 voxels of the ER (er). Other pairs have no shared voxel. Raw class volumes cannot simply be added. A zero distance between these original classes reflects annotation overlap. Excluding ne from er leaves 85,076 ER voxels.
