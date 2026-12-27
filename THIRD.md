# Optional acquisition target • mouse liver crop132

**Status**  This is an acquisition recipe. The third sample is not included in the viewer. A cloud gateway returned HTTP 503 while retrieving annotation metadata. A local synthetic smoke test passed for the sharded Zarr 3 and Zarr 2 readers. Real masks, crop alignment, checksums and rendering remain unverified. Do not infer measurements from the metadata alone.

## Provenance and rights

- FIB-SEM Technology Group, CellMap Project Team, Davis Bennett, Wei-Ping Li, Song Pang et al. [Reference isotropic 3D electron microscopy data of mouse liver tissue](https://doi.org/10.25378/janelia.16913047.v2). [DataCite metadata and rights](https://api.datacite.org/dois/10.25378/janelia.16913047.v2).
- CellMap Project Team, Rebecca Arruda, Davis Bennett, Nora Forknall, Woohyun Park et al. [Manual organelle segmentations of mouse liver crop132](https://doi.org/10.25378/janelia.24247078.v1). Primary annotator Woohyun Park. [DataCite metadata and rights](https://api.datacite.org/dois/10.25378/janelia.24247078.v1).
- Both Janelia records specify [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain credit, license, links and a description of changes for any redistribution. The conversion selects a subvolume, merges instances into binary masks for six classes, and derives surfaces and geometric summaries. No endorsement is implied.

The [CellMap Challenge training manifest](https://github.com/janelia-cellmap/cellmap-segmentation-challenge/blob/main/src/cellmap_segmentation_challenge/utils/manifest.csv) identifies crop132 in `jrc_mus-liver/jrc_mus-liver.zarr/recon-1`. The annotation record describes a 1.6 µm cube sampled at 8 nm, with ZYX offset (35544, 45728, 26576) nm. The reader checks these coordinates against OME metadata before combining the masks and EM. This tissue crop cannot represent a whole cell. Labels may overlap, particularly ER and nuclear envelope.

## Reproduction

The liver annotation store uses Zarr 3 while the original project environment uses Zarr 2. Install its separate reader dependencies locally. Run in the project root with the main Python environment active.

```sh
python -m pip install --target .cache/liver-deps 'zarr==3.1.5'
PYTHONPATH=.cache/liver-deps python acquire_third.py
python pipeline.py --input third.npz --out public/data/third
python -m unittest -v
```

The script requests only intersecting shards or chunks for mitochondria, ER, vesicles, peroxisomes, nuclear envelope, endosomes and EM. It rejects unknown labels and checks foreground totals against annotation metadata. The first successful acquisition records checksums in `third-hashes.json` for subsequent comparison. These are locally computed hashes. Review the manifest, EM alignment, mask overlaps and mesh errors before registering the sample in the interface.

## v3 availability check

The cloud gateway returned HTTP 503 with an upstream connection failure for the [CellMap Zarr metadata](https://janelia-cosem-datasets.s3.amazonaws.com/jrc_mus-liver/jrc_mus-liver.zarr/recon-1/labels/groundtruth/crop132/mito/zarr.json) and both alternative Figshare file indexes for [labels](https://api.figshare.com/v2/articles/24247078/files) and [EM](https://api.figshare.com/v2/articles/16913047/files). This describes access from this build environment and does not establish that the datasets are unavailable elsewhere. The liver cache contained no files. No third sample or derived assets were generated.
