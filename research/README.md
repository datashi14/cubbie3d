# CPU-first precision geometry research

Track progress in [issue #10](https://github.com/datashi14/cubbie3d/issues/10).

Status: proposed experiments; no physical accuracy claims. Existing ObjectScan remains the control. Track this programme alongside the physical validation tasks in [roadmap](../docs/ROADMAP.md) and [ObjectScan](../docs/object-scan.md).

## Objective
Determine whether ordinary iOS/Android RGB photographs and commodity CPU processing can recover visible manufactured geometry accurately enough for non-safety-critical workshop fits. No mandatory GPU, LiDAR, cloud or proprietary scanner. A measured reference is permitted. Unobserved cavities must be flagged, not hallucinated.

## Research leads (not evidence that our workflow works)
- [Mesoscopic Photogrammetry With an Unstabilized Phone Camera (CVPR 2021)](https://openaccess.thecvf.com/content/CVPR2021/papers/Zhou_Mesoscopic_Photogrammetry_With_an_Unstabilized_Phone_Camera_CVPR_2021_paper.pdf): camera and surface estimation; verify transfer to general objects and CPU runtime.
- [Point2CAD (CVPR 2024)](https://openaccess.thecvf.com/content/CVPR2024/papers/Liu_Point2CAD_Reverse_Engineering_CAD_Models_from_3D_Point_Clouds_CVPR_2024_paper.pdf): surface fitting and topology; investigate classical CPU alternatives to learned components.
- [Smartphone geometric accuracy study (2024)](https://doi.org/10.5194/isprs-archives-XLVIII-2-W8-2024-211-2024): compare conditions and reference methods.
- [Smartphone photogrammetry calibration (2023)](https://www.mdpi.com/1424-8220/23/2/728): test lens calibration independently.
- [OpenMVS](https://github.com/cdcseacave/openMVS): candidate dense reconstruction; verify actual CPU path, licensing, resource use before adoption.

## Backlog and dependency order
| ID | Investigation | Gate |
|---|---|---|
| RES-001 | Freeze datasets, metrology, baseline | Reproducible control and independent reference measurements |
| RES-002 | Camera calibration | Holdout accuracy improvement |
| RES-003 | Sparse vs CPU dense reconstruction | Accuracy, coverage and runtime comparison |
| RES-004 | Robust plane, circle, cylinder, cavity fitting | Synthetic truth, then physical holdout |
| RES-005 | Parametric reconstruction and constraints | Valid solids, reject unjustified priors |
| RES-006 | Single vs multiple scale references | Independent dimensions, not calibration distances |
| RES-007 | Interaction/confounding experiments | Factorial effects and repeatability |
| RES-008 | CPU time and peak memory | Identical hardware and thread budget |
| RES-009 | Manufacturing compensation | Separate printer bias from scanning bias |
| RES-010 | Uncertainty and reliability gates | Empirical interval coverage and failure reporting |

## Experiment matrix
Use immutable identical images and predetermined metrics for paired algorithm comparisons. Each isolated arm changes only the named factor relative to E00; freeze configurations before opening the holdout. Use E00/E01/E02/E06 as a 2x2 factorial for calibration and dense reconstruction; use E00/E02/E03/E07 for the dense/fitting interaction.
| ID | Arm |
|---|---|
| E00 | Current CPU COLMAP sparse and manual single-scale baseline |
| E01 | Precalibrated camera only |
| E02 | CPU dense reconstruction only |
| E03 | Constrained primitive fitting only |
| E04 | Outlier removal only |
| E05 | Multiple scale references only |
| E06 | E01 + E02 |
| E07 | E02 + E03 |
| E08 | E01 + E02 + E03 (after isolated effects; add other validated factors in separate arms) |

E08 is an integration arm, not a complete three-factor factorial; add missing two-factor and three-factor combinations if estimating all interactions. Compare interaction using difference-of-differences, e.g. (E06-E01)-(E02-E00) in paired errors. Report negative and null results as well as winners. No post-hoc holdout tuning.

## Physical experiment protocol
1. Reference objects: flat block, cylindrical bore, stepped recess, hole gauge, woodworking joint. Include challenging reflective/low-texture surfaces and inaccessible recesses as explicit failure cases. Measure fabricated objects rather than assuming CAD nominal size. Use suitable checked instruments, recording resolution, uncertainty, temperature and operator; independent bore gauges/pin gauges where appropriate.
2. Separate development, calibration and locked holdout by physical object identity; never split only by photo. Use one or more permitted scale references distinct from evaluation features. Hide reference truth from fitting code and operators selecting parameters. Keep raw images immutable; hash manifest and input files.
3. Repeat independent captures (initial pilot: at least three per object/device), multiple devices, conditions and operators where possible. Pair algorithm runs on the same captures; randomize run order and block by device/object/lighting. Repeat timing after documented warmup. Report sample size and avoid treating correlated photos or dimensions as independent replicates.
4. Record commit, dependency versions, configuration, seed, CPU, thread count, RAM, wall time, peak RSS, reference instrument and capture ID. Keep intermediate outputs isolated by experiment and input hash; never reuse fitted calibration from holdout or cached output across variants.
5. Measure signed error, absolute error, bias, MAE, RMSE, maximum error, proportion within application tolerance, capture repeatability, fit residuals, coverage and reconstruction failure rate. A low residual does not establish accuracy. Include failed captures in denominators; report missing features separately, not as zero error.
6. Print a benign workshop adapter and test fit only after independently validating scan dimensions. Measure as-printed geometry and compare against designed geometry separately; compensate printer bias using a separate calibration set.

## Mathematical investigation
Plane: minimize robust signed point-to-plane residual with unit normal. Cylinder: minimize robust radial distance residual with normalized axis and positive radius; assess angular/axial coverage and parameter identifiability. Compare robust loss and outlier handling independently. Fit observed inner and outer surfaces separately; never infer hidden depth as measured. Use synthetic known geometry, noise/outliers and visibility masks before physical datasets. Verify unit conversions, rigid transforms, degenerate inputs and mesh validity. Use existing numerical libraries where justified rather than claiming a new geometry kernel.

## Provisional targets (not demonstrated)
External and visible bore dimensions ±0.5 mm; fitted component ±0.2 mm as a stretch goal; under five minutes CPU runtime on a documented reference machine. Before promotion, define per-feature acceptance criteria and sufficient independent holdout sample sizes; report confidence intervals on pass rates and error, systematic bias, failure rate and uncertainty calibration. Do not relax criteria after viewing holdout. If uncertainty exceeds tolerance or geometry is unobservable, label approximate or require direct measurement. No certification claim.

## Decision record
Each run records hypothesis, arm, data/config hashes, environment, counts, metrics, failure modes, limitations, and decision (pending / reject / refine / promote). Promotion requires independently measured holdout evidence, reproducibility, regression checks and review. Keep all production changes separate until then.
