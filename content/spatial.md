---
title: Spatial measurement
nav: Spatial measurement
kicker: Measurement 02
lede: Active 800P stereo depth, calibrated inertial gravity vectors, and robust coordinate fusion quantify hoistway dimensions, car-top clearances, and shaft envelopes without contact.
meta: 800P stereo · 200–12000 mm · IR flood · IMU leveled
---

## Depth {#depth}

Spatial measurement runs on Node 2 using an OAK-D Pro W stereo camera with an integrated inertial measurement unit (IMU). Production configuration (`configs/config.pi-spatial-defect.json`) runs the stereo pair at **800P** producing 16:9 aligned `1280×720` depth (`200–12000 mm` working envelope), **uniform IR flood illumination** (`ir_flood_ma: 800`, `ir_dot_projector_ma: 0`) to illuminate dark hoistways without introducing periodic speckle-aliasing mismatches on smooth or mid-range planes (the IR dot projector remains hardware-capable and configurable), and **calibrated IMU streams** (`imu_calibrated: true`, preferring BNO086 calibrated accelerometer/gyroscope with automatic RAW fallback on BMI270).

Cart B carries the camera on a two-servo head. Servo 5 pans the turntable through 0–180°; servo 6 tilts the U-bracket through 45–135°. At 90° / 90° it looks straight out across the shaft; tilting toward 45° brings the car top below into view.

[[figure:cart-b]]

Live video streams through an on-device **hardware MJPEG encoder** (`overlay=0` by default, capped at 8 concurrent clients with a 30 s idle timeout), while the browser draws responsive SVG measurement overlays client-side with a poll-staleness guard. Every freshness gate uses monotonic host timestamps (`time.monotonic()`): if depth or RGB frames are older than `2.0 s`, snapshot, evidence, and shaft endpoints return HTTP 503 Service Unavailable rather than operating on stale scenes.

## Two points {#two-points}

To measure separations between structural features—rail brackets, sill gaps, or equipment offsets—the operator stops Cart B and picks two points (P1 and P2) on flat, textured surfaces. Endpoints can be dragged directly or nudged by 1 px (`Shift` for 5 px) under a 4× corner loupe; any endpoint move increments `roi_version` and starts a fresh sampling window.

Each DepthAI spatial packet is matched by sequence number or device timestamp (`≤ 50 ms` skew) to its exact host depth frame (`_match_depth_for_spatial`). A point is rejected if the host ROI is sparse (`< 6` device pixels or `< 30%` valid ratio), straddles an object edge (`P90 − P10 > max(60 mm, 5% · Z)`), or lacks matched host quality (`quality_unknown`). Three consecutive invalid frames at the window tail immediately withdraw `ready`.

Across the 10-frame averaging window (`≥ 5` valid frames and `≥ 70%` valid ratio), `rail_measure/spatial/spatial_measurement.py` applies an **adaptive distance-scaled odd-unbiased MAD outlier filter** (`min(3 · σ_limit, 4 · σ_mad)` when `≥ 6` frames), undistorts P1/P2 camera rays through calibrated intrinsics (`perspective` or `fisheye`), and fuses surviving 3D coordinates with **Huber weights (`δ = 1.345`)**—applying one scalar weight per frame to `(x, y, z)` jointly so ray geometry stays coupled while edge-of-threshold depth spikes lose leverage.

When calibrated IMU extrinsics pass proper-rotation validation (`det = +1`) and the gimbal is stationary, the fused vector splits along true gravity into a vertical height difference (P2 higher is positive) and a horizontal projection. If the IMU is disabled, moving, or uncalibrated, Node 2 fails closed and reports `—` rather than pretending image-Y is vertical.

[[figure:spatial-two]]

| Measurement output | Geometric basis | Quality gate | Operator adjustment |
|---|---|---|---|
| 3D distance | Huber-fused 3D coordinates along undistorted rays | Adaptive MAD + Z σ ≤ max(20 mm, 2% · Z) | Drag or 1 px / 5 px nudge + 4× loupe |
| Vertical difference | Dot product along validated IMU gravity vector | Fail-closed when IMU missing or gimbal moving | Insensitive to camera pitch/roll |
| Horizontal projection | Orthogonal complement to IMU gravity | Same fail-closed IMU gate | Independent of mounting tilt |

## Clearance {#clearance}

Verifying overhead clearance above an elevator car top protects maintenance personnel from crushing hazards beneath beams and shaft ceilings. The operator drags a blue reference box over the flat car-top standing surface and an orange upper box over the overhead structure (`car_top.py`).

1. **RANSAC + IMU plane leveling**: samples inside the reference box must yield at least `150` valid points, `≥ 60%` RANSAC inliers (`15 mm` threshold), `RMS ≤ 12 mm`, and tilt `≤ 10°` relative to gravity. When IMU gravity is valid, the reference plane is snapped to true level (`n = up`, `c = median(inliers · up)`), preventing slight surface noise from tilting the clearance projection across the upper box.
2. **3×3 spatial neighborhood support**: before scoring overhead pixels, `_spatial_support_grid()` rejects isolated flying depth pixels that lack at least `2` agreeing 3×3 neighbors within `max(60 mm, 5% · Z)`—eliminating stray spikes while preserving narrow pipes and brackets.
3. **Hardened 6×8 grid scoring**: each cell requires `≥ 30%` valid depth and at least **`min_cell_above_points = 5`** supported points above the `30 mm` surface margin; otherwise it stays **`unknown`**. Measured cells report the 5th percentile of vertical heights above the reference plane. Cells with valid depth entirely below `30 mm` are marked `excluded` and trigger an explicit warning to verify flush protrusions with a straightedge.
4. **Multi-frame aggregation (`5 Hz`, `3 s` window)**: cells are finalized by majority vote (`≥ 50%` of valid frames), per-cell MAD outlier culling (`max(3·MAD, 15 mm)`), and median height, requiring `≥ 50%` known cells, `< 3` trailing invalid frames, and bounded minimum-clearance jitter.

Unknown cells—from glare, glass, thin hoist ropes, occlusion, or `< 5` supported pixels—are never treated as clear space, and a warning flags whenever the lowest cell borders an unknown cell.

::: note 1
cells with sparse depth or fewer than five spatially supported overhead points stay unknown so missing depth is never misread as safe overhead clearance
:::

[[figure:spatial-clear]]

## Evidence {#evidence}

Confirming a two-point or clearance reading freezes it in the UI so live depth fluctuations cannot overwrite it, captures an annotated snapshot, and—for car-top clearance—compiles four local evidence files on Node 2:

| Evidence file | Format | Primary visual and numerical content |
|---|---|---|
| Top view (`car_top_*_plan.png`) | PNG | Orthographic gravity-aligned plan: blue reference surface, red-to-green obstacle contours, lowest-point crosshair |
| Clearance profile (`*_section.png`) | PNG | Elevation cross-section of lowest overhead height with diagonal hatching over unknown columns |
| Point cloud (`.ply`) | Binary PLY | Full undistorted 3D scene points preserving true physical coordinates |
| Quality log (`.json`) | JSON | Calibration metadata, IMU extrinsics status, fused metrics, and every per-frame window result |

Evidence bundles referenced by any saved session are **pinned** so the 30-day / 2 GB retention cleanup never evicts them; unreferenced bundles are cleaned as atomic sibling sets, and if pinned data plus a new export exceeds the quota, the new files are rolled back cleanly with HTTP 507.

## Shaft station {#shaft-station}

Because Cart A carries the laser rangefinder and Cart B carries the gimbal camera independently on the same rail, Cart B cannot read Cart A's laser directly as its own elevation. Before each station sweep, the operator performs a **Cart B height fix** (`rail_measure/geometry/cart_height.py`) via one of three methods:

- **Cart A ArUco marker (primary)**: tilt down to view the 120 mm `DICT_4X4_50` ID 7 marker on Cart A (`laser_height + laser_to_marker_m + Δz_pivot_to_marker`, cross-checked against PnP within `30 mm`).
- **Pit floor**: near the bottom, tilt down to the floor within `5.0 m` (`pit_floor_elevation_m + Δz_pivot_to_floor`).
- **Shaft ceiling / top slab**: near the top, tilt up to the ceiling within `5.0 m` (`top_elevation_m − Δz_top_to_pivot`).

Height fixes are guarded by generation-CAS invalidation: a fix expires after `300 s`, whenever Cart A's laser shifts more than `0.01 m`, or whenever the operator drives Cart B vertically (in-flight measurements are discarded if the generation counter changes during computation).

Once leveled, a 20 s 360° gimbal sweep begins with `1.0 s` stationary for gyroscope zero-bias estimation; frames exceeding `max_gyro_dps = 8°/s` are dropped, and points inside a `±0.25 m` horizontal slab (`0.3–4.0 m` range) fit vertical wall planes (`±10°` tolerance) plus wall protrusions `> 50 mm`. Multi-station sweeps intersect all station half-planes to compute the **full-height minimum clearance envelope** (largest axis-aligned inscribed rectangle) and wall-deviation profiles relative to the lowest station (default `±25 mm` reference band). Legacy door-opening and level modes (modes 5 and 6) are retired; existing records in older sessions remain read-only.

[[figure:shaft-station]]

## Limits {#limits}

A shaft cross-section is not usable car-top refuge area, and total top-floor height is not car-top overhead clearance. Wall deviations are measured relative to each station's gimbal pivot and include Cart B's own lateral rail sway; Cart A's verticality log cannot be used to correct Cart B's horizontal offset.

Stereo depth uncertainty scales roughly with distance squared, so long-range measurements carry far larger error than 1–2 m spans. Car-top clearances reflect static geometry at the current stationary car position—not buffer compression or counterweight overtravel. Critical hoistway dimensions must always be verified with a calibrated steel tape or laser distance meter before regulatory sign-off.

::: note 2
stereo depth error scales quadratically with range, requiring independent tape or laser verification for critical long-range clearances
:::
