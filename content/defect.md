---
title: Defect recognition
nav: Defect recognition
kicker: Measurement 03
lede: A fine-tuned DINOv2 vision transformer screens elevator components for mechanical wear, corrosion, deformation, and rope damage directly on edge compute.
meta: DINOv2 ViT-S/14 · 8 classes · RKNN / ONNX / OpenCV
---

## Classifier {#classifier}

Defect screening runs a fine-tuned DINOv2 ViT-S/14 vision transformer (`vit_small_patch14_dinov2.lvd142m`) on Node 2. Frames are resized directly to 224×224 without center cropping so peripheral bolts, guide-shoe clips, and rail edges stay inside the receptive field.

Input normalization and final softmax are embedded inside the exported ONNX graph (`models/elevator_defects.onnx`), reducing preprocessing drift across runtimes. Even so, `DefectDetector._to_probs()` enforces strict `float64` simplex normalization driven by `.model_card.json`'s `"output"` field (`"probabilities"` vs `"logits"`, with a tight `±2e-3` gate when unannotated)—preventing FP16 quantization jitter or all-positive logits from distorting `1 − P(normal)` (a bug first caught by Hypothesis property testing).

::: note 1
embedding normalization and softmax removes preprocessing drift, while float64 simplex validation guards against FP16 quantization bias across NPU and CPU backends
:::

An image's overall anomaly score is `1 − P(normal)`. When it meets or exceeds `anomaly_threshold` (default `0.5`, read from the model card or config), the frame is flagged `abnormal` and defect classes are ranked among the seven non-normal categories. If the top defect class accounts for less than `confidence_threshold` (`0.5`) of the anomaly mass (`P(top) / (1 − P(normal)) < 0.5`), the verdict is flagged **undetermined** rather than guessing a specific defect type.

[[figure:defect-lab]]

## Eight classes {#eight-classes}

The model classifies each frame into one normal class and seven inspection defect categories. Training counts reflect the 223 human-reviewed field photographs recorded in `models/elevator_defects.model_card.json`—the pronounced class imbalance (from 8 spacing samples to 35 rust samples) directly explains why macro-F1 sits well below binary anomaly AUROC.

| Class identifier | Samples | Visual description | Typical inspection focus |
|---|---:|---|---|
| normal | 103 | Clean or properly maintained component | Post-repair tickets, healthy rails and brackets |
| rust_corrosion | 35 | Oxidation, surface scaling, pitting | Guide-rail bases, bracket steelwork |
| oil_dirt | 24 | Heavy sludge accumulation, debris, foreign matter | Rail bases, pit and sill crevices |
| wire_rope_damage | 22 | Broken wire strands, crown abrasion, necking | Suspension and governor wire ropes |
| deformation_crack_aging | 12 | Bent flanges, fatigue cracks, brittle rubber | Rail joints, mounting brackets, dampers |
| missing_loose_part | 10 | Missing fasteners, backed-out bolts, loose clips | Fishplate bolts, guide-clip assemblies |
| wear | 9 | Localized metal loss, scoring, stepped wear | Rail working faces, guide-shoe liners |
| clearance_engagement | 8 | Improper mechanical spacing or misalignment | Guide-shoe clearance, interlocks, door sills |

[[figure:defect-gallery]]

The gallery above shows one real training photograph per class, resized to 900 px from field maintenance archives. Service watermarks, timestamps, and red annotation circles were scrubbed from the cleaned training copies so the backbone could not shortcut on ticket markings; final fine-tuning runs 60 epochs on cleaned copies followed by 20 epochs with supplied originals included (`EMA` weights).

## Metrics {#metrics}

All 223 photographs (103 normal, 120 defect) were reviewed individually—excluding electrical faults, control panels, paper forms, and normal rail-face lubrication film. Normal examples came from post-repair verification photographs in 139 maintenance tickets and clean hoistway surveys so backgrounds match real elevator shafts.

Generalization was estimated using **grouped 5-fold cross-validation**, locking near-duplicates, before-and-after repair pairs from the same ticket, and photos from the same visit into a single fold to eliminate visual leakage.

::: note 2
grouped cross-validation keeps before-and-after repair photo pairs in the same fold so background memorization cannot inflate validation scores
:::

Frozen DINOv2 ViT-S/14 features with a logistic-regression head established the cross-validated lower bound recorded in `models/elevator_defects.model_card.json`:

| Metric (grouped 5-fold CV lower bound) | Value | Scope |
|---|---:|---|
| Normal vs anomaly AUROC | 0.93 | Binary screening separation |
| Defect recall at 90% normal specificity | 0.817 | Operating point sensitivity |
| Overall 8-class top-1 accuracy | 0.637 | All 8 classes combined |
| Defect-type top-1 accuracy | 0.592 | Specific defect class among anomalies |
| Macro-F1 (8 classes) | 0.481 | Sensitive to rare classes (8–12 samples) |

With only 223 images across eight classes, statistical error bars remain wide. The model card also logs a training-set sanity check (`100%` top-1 across ONNX Runtime and OpenCV DNN, max normal anomaly `0.338`, min defect anomaly `0.859`), explicitly noting that training-photo recall measures runtime parity rather than unseen-site generalization.

## Running it {#running-it}

`rail_measure/spatial/defect_detection.py` loads the first available inference backend in strict priority order (`backend: auto`):

1. **RKNN (RK3588 NPU)**: runs `models/elevator_defects.rknn` (FP16 by default) and feeds `uint8 NHWC` batches directly into the NPU without host `float32` NCHW conversion overhead.
2. **ONNX Runtime (CPU)**: defaults to `threads: 2`, leaving CPU headroom for concurrent 800P stereo depth and MJPEG streaming.
3. **OpenCV DNN**: zero-extra-dependency fallback, cross-checked against ONNX Runtime in automated tests.

Optional inference modes trade latency for recall: `tta: hflip` averages original and horizontally flipped views (2× cost), and `wide_frame_crops: true` evaluates the full frame plus left and right square crops on wide imagery, returning the **most suspicious view (`argmin P(normal)`)** (3× cost).

During live auto-detection from Cart B (default every 2 s), exponential temporal smoothing (`temporal_smoothing: 0.5`, resetting after a 10 s gap) suppresses single-frame lighting flicker while preserving the probability simplex. Manual single-frame checks and multi-photo batch uploads (`/api/defects/detect_image`, up to 30 MB per file with pre-decode header guards enforcing `≤ 4096×4096` and `≤ 16.77M` pixels) bypass temporal smoothing and work without a camera attached. All detections accumulate as **multi-defect session records** (`session.defects`) with persisted evidence images (`defect_result_*`, `defect_upload_*`) pinned against cleanup and summarized into the offline Markdown screening reports.

## Limits {#limits}

The classifier is a whole-frame screener (`localization_boxes_available: false`): it never draws bounding boxes or pixel masks around a defect. An alert only signals that something in the frame warrants direct inspection.

The network knows only the eight classes in its training set; novel hardware, electrical faults, or uncataloged failure modes will either fall into `undetermined` or pass unnoticed. Above all, a `normal` verdict is never regulatory acceptance: every hoistway component still requires direct visual inspection and sign-off by a licensed inspector.
