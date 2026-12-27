# Frozen MitoBench 03 · transfer evaluation

**Decision.** The unit checkpoint at 0.75 does not support a general mitochondrial segmentation claim. Retain the outputs as an error-analysis case study. The kidney score is a historical spatial check. HeLa is the only independent source in this evaluation and was not used for model or threshold selection.

| Region | Dice | IoU | Precision | Recall | All-positive Dice | Model minus baseline |
|---|---:|---:|---:|---:|---:|---:|
| Kidney 162, Z 160–199 | 0.64618 | 0.47730 | 61.317% | 68.295% | 0.12771 | +0.51847 |
| COS-7 234, Y 160–199 | 0.00413 | 0.00207 | 19.777% | 0.209% | 0.07157 | −0.06744 |
| HeLa, external 256³ | 0.06527 | 0.03373 | 52.898% | 3.478% | 0.12226 | −0.05699 |

| Region | True positive | False positive | False negative | True negative | GT fraction | Predicted fraction |
|---|---:|---:|---:|---:|---:|---:|
| Kidney | 74,534 | 47,021 | 34,602 | 1,448,843 | 6.821% | 7.597% |
| COS-7 | 124 | 503 | 59,261 | 1,540,112 | 3.712% | 0.039% |
| HeLa | 37,991 | 33,829 | 1,054,358 | 15,651,038 | 6.511% | 0.428% |

All-negative Dice, IoU and recall are 0 throughout. All-negative precision is undefined. All-positive recall is 1 and its precision and IoU equal the annotation fraction. The two weaker regions exhibit substantial under-detection. On HeLa, about half the predicted positives are correct but the model misses more than 96% of annotated voxels. The all-positive comparison is a diagnostic floor, not a useful segmentation. Voxels are spatially correlated. These three volumes cannot establish population-level performance or isolate the cause of failure.

## Integrity and scope

- Frozen SHA-256 `4eafdcd8a166a1567cb4cfb8cbc22e93dcf7b02134919890d0511677fb324481`. No model updates, threshold search or additional test-time variants. The T4 internal selection masks replayed on CPU with zero mismatches over 2,112,000 voxels. Internal replay is separate from evaluation.
- Preprocessing used recorded training statistics verified against the original fitting boxes. (Mean, population SD) in grayscale units were (132.642872, 22.555177) for kidney and (128.966743, 14.758848) for COS-7. For HeLa the pooled values were (130.402731, 18.294209), derived solely from 2,560,000 and 3,993,600 fitting voxels respectively. Native 15 nm vs 4 nm changes physical context by 3.75× per axis. No interpolation, intensity matching or use of HeLa-derived normalization. See PROTOCOL.md.
- Single-threaded NumPy CPU inference took 4.84 s, 4.84 s and 66.16 s respectively excluding loading, internal replay, scoring and writing. No GPU was required. Near-threshold floating-point differences on other backends are possible. Smallest observed probability margins are recorded in report.json.
- The verifier independently checked all 19,977,216 evaluated EM intensities, ground-truth labels, encoded errors, mask hashes, shapes, origins, pitch, confusion counts and both constant baselines. Source files are in the reproduction bundle. Use the atlas archive to inspect predictions. The standalone viewer is an integration artifact, not a deployment.
