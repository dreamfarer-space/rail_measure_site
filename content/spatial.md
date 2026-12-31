---
title: Spatial measurement
nav: Spatial measurement
kicker: Measurement 02
lede: Cart B checks for a refuge space above the car or measures the distance between two points. Both modes run entirely on Node 2.
meta: 800P stereo · IMU · 50 mm plan grid
---

## Mode 1 · Car-top refuge space {#clearance}

Select the standing surface first, then the overhead area. The software fits the deck plane, uses gravity to measure vertical clearance and searches for space to fit a three-dimensional box.

Change the box or lower the ceiling in this simulation. The dark strip represents a fixed obstruction. Turn on the striped blind area to see what happens when the camera loses depth.

[[figure:refuge]]

The example uses a flat deck and 50 mm cells at a single position. It omits travel allowances and sensor noise. The green outline marks a possible placement. Only a qualified inspector can confirm compliance.

::: note 1
A blind area matters only if it blocks every otherwise feasible placement. A fully observed box can still fit elsewhere.
:::

### How the search works

The two upright presets use 500 × 700 × 1000 mm for crouching and 400 × 500 × 2000 mm for standing. The older 500 × 600 × 800 mm preset allows any face down. The operator can also enter custom dimensions from 100 to 5000 mm per side.

The field software measures the continuous standing area and its largest inscribed rectangle. It can subtract remaining upward travel and a dynamic allowance of `35v²` mm for rated speed `v` in m/s. Without those inputs the result describes the current stationary position.

- **Pass** — a box fits entirely inside measured space.
- **Review** — a box could fit only if unknown cells prove clear.
- **Fail** — the measured dimensions rule out a fit even if the unseen cells were clear.

## Depth and coverage {#depth}

The OAK-D Pro W uses 800P stereo, with a configured range of 200–12000 mm and 800 mA of uniform infrared flood illumination. The dot projector is off by default. Aim the pan-tilt head to inspect a different part of the shaft.

[[figure:cart-b]]

A RANSAC fit estimates the reference plane. A 3 × 3 neighborhood check removes isolated depth spikes. The coarse image grid below explains the depth samples. The separate metric grid above determines where a box fits.

[[figure:spatial-clear]]

## Mode 2 · Two-point distance {#two-points}

To measure spans between shaft features (rail brackets, sill gaps, or cable clearances), the operator stops Cart B and picks two points (P1 and P2) on flat, textured surfaces. Endpoints drag directly or nudge by 1 px (`Shift` for 5 px) under a 4× corner loupe; moving either point bumps `roi_version` and starts a new sample window.

Each DepthAI spatial packet matches by sequence number or device timestamp (`≤ 50 ms` skew) to its exact host depth frame (`_match_depth_for_spatial`). A point is dropped if its 5×5 host ROI is sparse (`< 6` valid pixels or `< 30%` valid ratio), straddles an object edge (`P90 − P10 > max(60 mm, 5% · Z)`), or lacks matched host quality (`quality_unknown`). Three bad frames in a row at the window tail pull `ready` back to false.

Over the 10-frame averaging window (`≥ 5` valid frames and `≥ 70%` valid ratio), `rail_measure/spatial/spatial_measurement.py` runs an **adaptive distance-scaled odd-unbiased MAD filter** (`min(3 · σ_limit, 4 · σ_mad)` when `≥ 6` frames), undistorts P1 and P2 rays using calibrated intrinsics (`perspective` or `fisheye`), and merges surviving 3D points with **joint Huber weights (`δ = 1.345`)**. Applying one scalar weight per frame to `(x, y, z)` together keeps ray geometry coupled while damping spikes near the outlier cutoff.

When calibrated IMU extrinsics pass proper-rotation validation (`det = +1`) and the gimbal is still, the fused vector splits along gravity into a vertical height difference (P2 higher is positive) and a horizontal span. If the IMU is off, moving, or uncalibrated, Node 2 refuses to guess and outputs `—` rather than pretending image-Y is up.

[[figure:spatial-two]]

| Measurement output | Geometric basis | Quality gate | Operator adjustment |
|---|---|---|---|
| 3D distance | Huber-weighted 3D points along undistorted rays | Adaptive MAD + Z σ ≤ max(20 mm, 2% · Z) | Drag or 1 px / 5 px nudge + 4× loupe |
| Vertical difference | Dot product along validated IMU gravity vector | Fail-closed when IMU missing or gimbal moving | Insensitive to camera pitch/roll |
| Horizontal projection | Component perpendicular to IMU gravity | Same fail-closed IMU gate | Independent of mounting tilt |

## Evidence {#evidence}

Confirm a reading to freeze it and capture an annotated snapshot. For a car-top record, identify the lowest obstruction and mark any additional hazards on the grid. Node 2 saves four evidence files.

| Evidence file | Format | Primary visual and numerical content |
|---|---|---|
| Top view (`car_top_*_plan.png`) | PNG | Orthographic gravity-aligned plan: blue reference deck, red-to-green obstacle contours, crosshair on lowest point |
| Clearance profile (`*_section.png`) | PNG | Elevation cross-section of lowest overhead height with diagonal hatching on unknown columns |
| Point cloud (`.ply`) | Binary PLY | Full undistorted 3D scene points in real physical coordinates |
| Quality log (`.json`) | JSON | Calibration metadata, IMU extrinsics status, fused numbers, and every per-frame window result |

Download any evidence needed for longer retention. The local file store has a cleanup policy.

## Historical sessions {#shaft-station}

Older sessions can still show a shaft summary. Live station capture and Cart B height fixes have been retired. The archived example below explains the geometry of saved surveys.

[[figure:shaft-station]]
