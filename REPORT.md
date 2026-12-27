# Historical geometry report · NANOFORM multi-sample verification

## Mitochondrial mask geometry

Both crops are 0.512 µm³ (200³ aligned voxels, 4 nm spacing). Values describe the included mask within each box. They cannot support conclusions about the cell types or mitochondrial function.

| Metric | Mouse kidney 162 | COS-7 234 |
|---|---:|---:|
| Fraction of crop (%) | 7.4939 | 1.8628 |
| After one erosion (%) | 6.9428 | 1.6308 |
| After one dilation (%) | 7.9736 | 1.9603 |
| Capped area per crop volume (µm⁻¹) | 1.7635 | 0.6595 |
| Capped area per mitochondrial volume (µm⁻¹) | 23.5326 | 35.4047 |

COS-7 contains only part of a mitochondrion at the crop margin. Its area includes flat artificial caps. At 4 nm its measured mask volume is 0.45% below the 2 nm source count estimate. The two samples differ in native EM pitch, annotation pyramid level and field selection. Neither sampling variability nor annotator variability is estimated.

## Build checks

- Vite 8.4.6 production build completed. The main JS bundle is about 605 kB minified or 156 kB gzip. Vite warned about a chunk above 500 kB.
- All ten Python tests passed, including analytical shapes, mask byte hashes, aligned EM reassembly, round-trip mask bit checks, mesh indices and threshold monotonicity. scikit-image emitted NumPy shape deprecation warnings.
- Chromium with software WebGL passed the Playwright workflow against Vite preview and the unpacked compact static build. Desktop viewport 1440 × 900 and narrow viewport 390 × 844. Tests exercised layer isolation, cut and Z controls, threshold pair count, JSON and CSV downloads, source diagnostics, sample navigation, contour pixel changes, single-class proximity notice, comparison CSV and retry after simulated comparison failure. Simulated slice and manifest failures displayed recovery messages. No physical phone was tested.
- Cloud CPU geometry pipeline times recorded in manifests were 9.831 s for kidney and 0.418 s for COS-7. These exclude network and enrichment. Kidney has 198,970 coarse and 815,962 fine triangles. COS-7 has 10,366 and 32,086. COS-7 mesh volume deviation is −0.058% at both levels, with no measured change in total area from reference and zero edges failing two-face incidence. See METHODS.md for kidney errors.

## Loading benchmark

Elapsed milliseconds from navigation until both renderer status and the first enabled slice enlargement control were observed. Chromium 156.0.8078.79, headless, SwiftShader enabled, 1280 × 800, fresh browser contexts, same browser process, local loopback. Run bench.mjs with URL set as in README. These are readiness timings, not reliable estimates of network latency, frame rate or time to final fine detail. Server implementations differ. Three trials per case are descriptive only.

| Build and server | Crop | Runs (ms) | Median (ms) |
|---|---|---|---:|
| Atlas via Vite | 162 | 2472, 2137, 2102 | 2137 |
| Atlas via Vite | 234 | 981, 885, 904 | 904 |
| Compact via Python | 162 | 1619, 1556, 1498 | 1556 |
| Compact via Python | 234 | 911, 897, 985 | 911 |

Additional COS-7 classes and liver crop 132 were blocked by HTTP 503. No incomplete masks or estimated values stand in for these missing sources. See THIRD.md for an unverified acquisition recipe.

## Volume 03 checks

Both builds passed the entry-page workflow, mesh-to-slice Shift-click, slice-to-mesh cursor, camera changes, threshold and heatmap controls, matrix filtering, CSV exports, profile and mobile comparison. The compact build also passed a separate mobile test of endosome peak navigation and spatial matrix width. Desktop and narrow screenshots were visually inspected. See SCENE.md for measured coordinate checks. New Python cases covered diagonal separation, edge counting, exact histogram edges, directional counts and coincident centers. The JavaScript matrix test checked 101 thresholds including clamped endpoints.

For kidney at 16 nm there are 12 qualifying unordered class pairs and 24 directed rows with a positive count. There are 3,313 mitochondrial boundary centers near ER out of 44,086, versus 3,396 ER centers near mitochondria out of 110,740. The kidney endosome mask produced 11 face-connected regions, of which 7 touch the crop boundary. The mitochondrial mask in each sample produced one region touching the boundary. These are per-mask observations.

The cloud gateway returned HTTP 503 for the missing COS-7 ER chunk er/s1/1/0/2, the Janelia file link in its Figshare record and the liver endpoints in THIRD.md. An independent EMPIAR metadata request at https://www.ebi.ac.uk/empiar/api/entry/10094/ also returned HTTP 503. No licensing or annotation suitability was established for that fallback, and no part of it is used. No incomplete masks were added.
