---
title: Defect recognition
nav: Defect recognition
kicker: Measurement 03
lede: A fine-tuned DINOv2 vision transformer screens elevator components for wear, corrosion, deformation, and rope damage right on Node 2.
meta: DINOv2 ViT-S/14 · 8 classes · RKNN / ONNX / OpenCV
---

## Classifier {#classifier}

Defect screening uses a fine-tuned DINOv2 ViT-S/14 vision transformer (`vit_small_patch14_dinov2.lvd142m`) running on Node 2. Input frames resize straight to 224×224 without center cropping so edge bolts, guide-shoe clips, and rail edges stay inside the frame.

Input normalization and the final softmax layer are built directly into the exported ONNX graph (`models/elevator_defects.onnx`) to avoid preprocessing drift across runtimes. Even with that in place, `DefectDetector._to_probs()` checks `float64` simplex normalization against `.model_card.json`'s `"output"` field (`"probabilities"` or `"logits"`, with a `±2e-3` gate when unannotated) so FP16 quantization jitter or all-positive logits cannot skew `1 − P(normal)`, a bug first caught by Hypothesis property testing.

::: note 1
baking normalization and softmax into the model avoids preprocessing drift, while float64 simplex checks catch FP16 quantization skew across NPU and CPU runtimes
:::

The overall anomaly score is `1 − P(normal)`. Once it reaches `anomaly_threshold` (default `0.5`, read from the model card or config), the frame is flagged `abnormal` and the seven defect classes are ranked. If the top defect holds less than `confidence_threshold` (`0.5`) of the anomaly probability (`P(top) / (1 − P(normal)) < 0.5`), the detector outputs **undetermined** instead of guessing a class.

[[figure:defect-lab]]

## Eight classes {#eight-classes}

The model sorts each frame into one normal class and seven defect categories. Training counts come from the 223 human-reviewed field photos listed in `models/elevator_defects.model_card.json`. Having only 8 spacing photos next to 35 rust photos is the main reason macro-F1 sits well below binary anomaly AUROC.

| Class identifier | Samples | Visual description | Typical inspection focus |
|---|---:|---|---|
| normal | 103 | Clean or properly maintained component | Post-repair tickets, healthy rails and brackets |
| rust_corrosion | 35 | Oxidation, surface scaling, pitting | Guide-rail bases, bracket steelwork |
| oil_dirt | 24 | Heavy sludge buildup, debris, foreign matter | Rail bases, pit and sill crevices |
| wire_rope_damage | 22 | Broken wire strands, crown abrasion, necking | Suspension and governor wire ropes |
| deformation_crack_aging | 12 | Bent flanges, fatigue cracks, brittle rubber | Rail joints, mounting brackets, dampers |
| missing_loose_part | 10 | Missing fasteners, backed-out bolts, loose clips | Fishplate bolts, guide-clip assemblies |
| wear | 9 | Localized metal loss, scoring, stepped wear | Rail working faces, guide-shoe liners |
| clearance_engagement | 8 | Wrong mechanical spacing or misalignment | Guide-shoe clearance, interlocks, door sills |

[[figure:defect-gallery]]

The gallery above shows one real training photo per class, resized to 900 px from maintenance archives. Service watermarks, timestamps, and red markup circles were scrubbed from the cleaned copies so the network could not memorize ticket marks; final training runs 60 epochs on cleaned copies followed by 20 epochs with the original photos included (`EMA` weights).

## Metrics {#metrics}

All 223 photos (103 normal, 120 defect) were reviewed by hand, throwing out electrical faults, control cabinets, paper forms, and normal rail-face grease film. Normal examples came from post-repair checks across 139 maintenance tickets and clean shaft surveys so backgrounds match real hoistways.

Generalization was tested with **grouped 5-fold cross-validation**, putting near-duplicates, before-and-after repair pairs from the same ticket, and photos from the same site visit into the same fold so a model cannot score high just by recognizing a shaft wall.

::: note 2
grouped cross-validation keeps before-and-after repair pairs in the same fold so recognizing a shaft background cannot inflate validation scores
:::

Frozen DINOv2 ViT-S/14 features with a logistic-regression head gave the cross-validated lower bound logged in `models/elevator_defects.model_card.json`:

| Metric (grouped 5-fold CV lower bound) | Value | Scope |
|---|---:|---|
| Normal vs anomaly AUROC | 0.93 | Binary screening separation |
| Defect recall at 90% normal specificity | 0.817 | Operating point sensitivity |
| Overall 8-class top-1 accuracy | 0.637 | All 8 classes combined |
| Defect-type top-1 accuracy | 0.592 | Specific defect class among anomalies |
| Macro-F1 (8 classes) | 0.481 | Weighted equally across rare classes (8–12 samples) |

With 223 photos spread over eight classes, error bars are wide. The model card also records a training-set sanity check (`100%` top-1 on both ONNX Runtime and OpenCV DNN, max normal anomaly `0.338`, min defect anomaly `0.859`), noting plainly that training recall only verifies runtime parity, not accuracy in a new shaft.

## Running it {#running-it}

`rail_measure/spatial/defect_detection.py` (`backend: auto`) picks the first working backend in order:

1. **RKNN (RK3588 NPU)**: loads `models/elevator_defects.rknn` (FP16 by default) and feeds `uint8 NHWC` batches straight into the NPU without host `float32` NCHW conversion.
2. **ONNX Runtime (CPU)**: defaults to `threads: 2` so CPU time stays free for concurrent 800P stereo depth and MJPEG streaming.
3. **OpenCV DNN**: zero-dependency fallback, cross-checked against ONNX Runtime in automated tests.

Optional flags trade speed for recall: `tta: hflip` averages original and flipped views (2× work), and `wide_frame_crops: true` checks the full frame plus left and right square crops on wide shots, returning the **most suspicious view (`argmin P(normal)`)** (3× work).

During live auto-detection on Cart B (every 2 s by default), exponential smoothing (`temporal_smoothing: 0.5`, resetting after a 10 s pause) damps single-frame lighting flicker while staying on the probability simplex. Manual single checks and batch photo uploads (`/api/defects/detect_image`, up to 30 MB per file with pre-decode header guards capping `≤ 4096×4096` and `≤ 16.77M` pixels) skip smoothing and run even with no camera plugged in. Saved findings build up as **multi-defect session records** (`session.defects`), with evidence images (`defect_result_*`, `defect_upload_*`) pinned against cleanup and folded into the offline Markdown reports.
