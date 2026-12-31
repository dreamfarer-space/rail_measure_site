---
title: Defect recognition
nav: Defect recognition
kicker: Measurement 03
lede: A fine-tuned DINOv2 vision transformer screens elevator components for wear, corrosion, deformation, and rope damage right on Node 2.
meta: DINOv2 ViT-S/14 · 8 classes · RKNN / ONNX / OpenCV
---

## Classifier {#classifier}

Use a camera frame or upload photos for local processing on Node 2. Each image gets a whole-frame score. The classifier cannot locate a fault or rule out defects outside its training set. An inspector reviews each result.

The anomaly score is `1 − P(normal)`. At the default threshold of 0.5 the model flags the frame for review. If the leading defect accounts for less than half the anomaly score, the suggested type is **undetermined**.

::: note 1
The model resizes the entire frame to 224 × 224 so components near the edges remain visible.
:::

[[figure:defect-lab]]

## Eight classes {#eight-classes}

The model sorts each frame into one normal class and seven defect categories. The gallery below shows one reviewed field photograph per class.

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

## Metrics {#metrics}

The dataset includes 103 normal and 120 defect photos. Grouped five-fold validation keeps near-duplicates, before-and-after repairs and photos from one visit together.

::: note 2
Some classes have only eight or nine photos. Treat the estimates as preliminary.
:::

These estimates use frozen DINOv2 features and a logistic regression head. Accuracy on new sites can vary.

| Metric (grouped 5-fold CV) | Value | Scope |
|---|---:|---|
| Normal vs anomaly AUROC | 0.93 | Binary screening separation |
| Defect recall at 90% normal specificity | 0.817 | Operating point sensitivity |
| Overall 8-class top-1 accuracy | 0.637 | All 8 classes combined |
| Defect-type top-1 accuracy | 0.592 | Specific defect class among anomalies |
| Macro-F1 (8 classes) | 0.481 | Weighted equally across rare classes (8–12 samples) |

## Running it {#running-it}

`rail_measure/spatial/defect_detection.py` (`backend: auto`) picks the first working backend in order:

1. **RKNN (RK3588 NPU)**: loads `models/elevator_defects.rknn` (FP16 by default) and feeds `uint8 NHWC` batches straight into the NPU without host `float32` NCHW conversion.
2. **ONNX Runtime (CPU)**: defaults to `threads: 2` so CPU time stays free for concurrent 800P stereo depth and MJPEG streaming.
3. **OpenCV DNN**: zero-dependency fallback, cross-checked against ONNX Runtime in automated tests.

Live detection averages scores over time to reduce flicker. Single checks and uploaded photos skip smoothing. Optional wide-frame screening compares the full image with left and right crops and keeps the most suspicious result.

Operators can record several findings from a single inspection. Each saved record links the evidence image to the session for later review.
