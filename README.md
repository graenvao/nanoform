# NANOFORM · The architecture of a cell

**Research workstation · Revo**  
Explore registered electron micrographs and annotation geometry, then examine where a frozen 3D mitochondrial segmentation model failed. Start with the [live demo](https://graenvao.github.io/nanoform/), or use the [offline launch](#open-the-packaged-build). Choose Case study for the illustrated account.

![Kidney crop with aligned EM](dist/shots/atlas.webp)

## One question, three volumes

Would a model selected on two tiny CellMap crops transfer to a third specimen? In an independent HeLa benchmark volume the model missed **96.52%** of annotated mitochondrial voxels. Even assigning every voxel to mitochondria scored higher on Dice. The value of this instrument is the ability to locate and inspect those failures. It is unsuitable for clinical or automated biological decisions.

| Evaluation region | Dice | IoU | Recall | All-positive Dice |
|---|---:|---:|---:|---:|
| Mouse kidney 162 · Z 160–199 | .64618 | .47730 | 68.295% | .12771 |
| COS-7 234 · Y 160–199 | .00413 | .00207 | .209% | .07157 |
| HeLa · external 256³ | .06527 | .03373 | 3.478% | .12226 |

All-background Dice was zero throughout. Two matched 200-step Tesla T4 runs compared positive-class weights 1 and 6. Mean Dice on separate internal regions selected unit weighting and a shared threshold of .75. Frozen CPU replay matched all 2,112,000 internal mask voxels. Earlier experiments had already exposed the historical CellMap slabs. Only HeLa provides independent transfer evidence. One external subvolume cannot establish population performance. The 15 nm HeLa grid changes physical receptive field relative to 4 nm training. Training-pooled normalization also leaves potential contrast shift. This experiment cannot isolate causes.

![HeLa native-grid errors](dist/shots/hela.webp)

## Inspect a failure

Open HeLa from the home screen. Choose a voxel count to jump to an example. Cycle through EM, Ground truth, Prediction and Errors. Arrows move in the focused plane. Page Up and Page Down move between planes. Export JSON records the probe and fixed regional scores. HeLa has local coordinates and no 3D surface. Its native EM and merged labels derive from K. Narayan and R. W. Conrad, [EMPIAR-10982](https://doi.org/10.6019/EMPIAR-10982), [CC0](https://www.ebi.ac.uk/empiar/policies/). See the [spacing reference](https://pmc.ncbi.nlm.nih.gov/articles/PMC9883049/).

In either CellMap review choose Locate in 3D atlas. The slab offset is applied once. Expand Linked sections for XZ and YZ, then choose Model review. A probe outside the scored region opens the slab center, as explained in Inspect. Atlas meshes depict supplied annotations. Two bytes per evaluated voxel keep all three EM planes and exact binary outcomes available locally. The first array contains EM, the second encodes 2 × truth + prediction, both uint8 in ZYX order. Only the selected volume downloads. The heaviest request is 32 MiB for HeLa.

[GPU run](dist/frozen/t4.json) · [Frozen protocol](dist/frozen/PROTOCOL.md) · [Results](dist/frozen/RESULTS.md) · [Scores and hashes](dist/frozen/report.json)

## Engineering evidence

Chromium 156 on Cloud Linux with SwiftShader, localhost, 1280 × 800, three fresh contexts per crop. Median navigation to renderer status and enabled EM enlargement was 2,358 ms for kidney and 1,036 ms for COS-7. This measures initial readiness. Fine geometry streams separately. Screen-size tests emulate mobile layout on desktop. No physical phone or laptop GPU was tested.

Full source includes research/ with training inputs, Colab notebook and frozen reproduction ZIP. Unzip Nanoform-Frozen-Reproduction.zip into a separate directory. From there run Python verify.py with the absolute path to this build's dist/frozen directory, using the included Python dependencies. This independently checks the checkpoint and reconstructs all counts, scores and baselines from 19,977,216 voxels. Follow the nested README for inference. No training is needed to launch this workstation.

Source archives store shared assets once. Keep dist intact until npm run build or node restore.mjs copies its data, frozen and shots directories into public. These directories are committed release inputs; do not remove them before the first build. Compact omits fine surfaces, synthetic fixture and development files. Both editions preserve all evaluated voxels and scores.

## Geometry observatory

Choose Open 3D atlas or a sample on the opening screen. The wordmark returns home. The live model is the kidney crop. Focus the mesh and use arrows to rotate or plus and minus to zoom.

- **Probe** by clicking an EM pixel, Shift-clicking a mesh or enabling Probe before picking. The linked marker and XYZ coordinates track the aligned grid. Probe again to clear. XY, XZ and YZ orient the camera, while the image and cutting plane remain XY. See [camera notes](SCENE.md).
- **Proximity** on kidney includes a heatmap toggle, threshold sensitivity, a network and a sortable spatial matrix. Export the current matrix selection with neighboring threshold measurements.
- **Morphology** shows region-size histograms and depth profiles. Select a class and use Inspect peak to open its highest-occupancy section, or export all sections.
- **Methods** shows coverage, provenance, geometry diagnostics and limits. [Run report](REPORT.md) documents verification.

## Sample coverage

Explore Janelia CellMap mouse kidney crop 162 and interphase COS-7 crop 234. Both are 800 nm cubes at a working grid pitch of 4 nm. The kidney opens with six of seven classes visible because the nuclear envelope is entirely inside the ER mask. Only the mitochondrial mask is included for COS-7. Additional labels and the optional liver sample could not be retrieved after HTTP 503 responses. A missing mask is not evidence of absence.

**Compact** includes the offline viewer, coarse meshes, both EM volumes, contours, statistics, source credits and documentation. **Atlas** adds fine meshes, aligned inputs, code, tests, an optional synthetic fixture under Methods and acquisition recipes. The following launch command works in either package. Development and regeneration instructions apply to Atlas.

## Published demo and deployment

The static release uses relative asset URLs, so the same build works at a hosting subpath such as `/nanoform/` and at localhost. No GPU, API key, external runtime, or training is needed for the demo.

For the owner: create or use the public `graenvao/nanoform` repository, check all files into the default `main` branch (including the committed `dist/` research data; exclude only the ignored caches), then select **Settings → Pages → Build and deployment → Source → GitHub Actions**. The included workflow builds and verifies the artifact from source before deploying. If the source branch has a different name, update the workflow trigger. Check the successful deployment's URL and actually open the atlas and review views before reporting them live.

The release preserves the data licenses and citations in [SOURCE.md](SOURCE.md), [COS.md](COS.md), and [the frozen protocol](dist/frozen/PROTOCOL.md). Third-party browser code and fonts retain their notices in `licenses/` and in the served build. These dataset and dependency licenses do not grant a license to unrelated project code or branding.

## Open the packaged build

From the extracted directory containing this README, run the following with Python 3 and visit http://127.0.0.1:4173/ in a modern browser. All assets are local. Opening the HTML directly via file URLs will prevent data loading.

```sh
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Drag to orbit, wheel or pinch to zoom. Select a surface or layer name to isolate it, select again to restore the initial layers. Eye buttons toggle visibility. The scan icon recenters the camera. The Z slider moves the XY outline and the cutaway retains lower Z. The slice expands for inspection. Z is measured on the aligned grid. In kidney, 8 nm EM intensities repeat across pairs of planes. COS-7 uses aligned means of 2 nm EM voxels. The plane indicates position only.

In the kidney sample, Proximity colors each surface by approximate distance to the nearest other class, including hidden classes. Graph edges use the full boundary arrays. Set 16 nm to see 12 of 21 pairs qualify. Morphology reports capped mesh area and voxel volume per class. JSON includes full pair curves and view settings. CSV includes class measurements. Neither export includes a rendered image.

Click the sample name at upper left to switch volumes. Direct routes are /?sample=crop162 and /?sample=cos. Compare opens side-by-side measurements and CSV download. Select a metric to see every included class. Follow either central EM thumbnail to open that sample. Methods shows processing and mesh diagnostics. The COS-7 viewer starts at Z 184 because mitochondrial voxels occur at Z 163–199. The mesh is a fragment clipped at multiple crop faces. Initial camera magnification varies between crops.

Use Contours to overlay four-neighbor XY outlines of visible annotations. Outlines on image edges can be artificial. At overlap the last visible class in the list wins the color. To inspect one mask, isolate its layer. Turn contours off to return to the aligned grayscale array.

## Development and verification

Tested with Node 24, Python 3.12 and Chromium on Linux. Stop the Python server before starting Vite preview on the same port.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In a second shell run the following. Set CHROME to a Chromium executable if located elsewhere. The browser test writes temporary screenshots under /tmp. Three simulated network errors at the end are expected.

```sh
node test_matrix.mjs
URL=http://127.0.0.1:4173/ node test_peak.mjs
URL=http://127.0.0.1:4173/ npm test
URL=http://127.0.0.1:4173/ node integration.mjs
URL=http://127.0.0.1:4173/ node bench.mjs
```

For live development run `npm run dev`. The viewer uses JavaScript modules, Three.js, WebGL2 and an approximate coarse software fallback. No cloud GPU is required. The bundle includes a Vite size warning for Three.js. Larger acquisitions will require separate memory and rendering benchmarks.

## Data pipeline

The archive includes the aligned input.npz and cos.npz, so acquisition can be skipped. Running either acquisition script fetches bounded S3 chunks, compares decoded checksums and replaces the corresponding input. Leave Python assertions enabled.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python acquire.py     # optional network refresh
python acquire_cos.py # optional network refresh
python pipeline.py --out public/data/crop162
python pipeline.py --input cos.npz --out public/data/cos
python pipeline.py --phantom --out public/data/demo
python enrich.py
python -m unittest -v
npm run build
```

[Source and license](SOURCE.md) covers CC BY 4.0 attribution, both DOIs and calibration. [Methods](METHODS.md) documents the binary format, assumptions, measured errors and threshold sensitivity. See [COS-7](COS.md) for its own sources and [validation report](REPORT.md) for results. To extend the collection, update catalog.js, enrich.py, main.js color selection and test cases after validating new data. [Optional liver acquisition](THIRD.md) is unverified. Run `python pack.py` after the build to write the two archives in the parent folder. Third-party frontend licenses are in licenses/.

## Interpretation

In kidney the 4 nm label spacing is half the 8 nm EM spacing. Nearest-neighbor alignment adds no information. This crop truncates objects. Classes can overlap and flicker when coincident surfaces are shown together. Proximity measures boundary voxel center distances. It cannot identify molecular interactions. The pipeline tests check numerical behavior and file integrity. Independent biological validation and cross-device mobile GPU performance remain unverified.
