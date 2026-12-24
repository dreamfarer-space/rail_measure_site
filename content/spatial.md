---
title: Spatial measurement
nav: Spatial measurement
kicker: Measurement 02
lede: 800P stereo depth and calibrated inertial gravity vectors measure hoistway spans, car-top clearances, and shaft cross-sections without contact.
meta: 800P stereo · 200–12000 mm · IR flood · IMU leveled
---

## Depth {#depth}

Spatial checks run on Node 2 using an OAK-D Pro W stereo camera with a built-in inertial measurement unit (IMU). Production settings (`configs/config.pi-spatial-defect.json`) run the stereo pair at **800P** for 16:9 aligned `1280×720` depth (`200–12000 mm` working range) under **800 mA uniform IR flood illumination** (`ir_flood_ma: 800`, `ir_dot_projector_ma: 0` by default). Uniform flood lights dark shafts without creating periodic speckle aliasing on smooth or mid-range walls, while the dot projector stays wired and configurable if needed. Motion streams use calibrated IMU output (`imu_calibrated: true`), taking BNO086 calibrated accel and gyro data with automatic BMI270 RAW fallback.

Cart B carries the camera on a two-servo head. Servo 5 turns a disc on four standoffs through 0–180°; servo 6, lying on that disc, tilts a U-bracket through 45–135°, and the camera hangs at the bracket's end with its heatsink to the back. At 90° and 90° it looks straight out into the shaft; tilting toward 45° looks down at the car top below.

[[figure:cart-b]]

Live video goes out through an on-device **hardware MJPEG encoder** (`overlay=0` by default, capped at 8 clients with a 30 s idle timeout), while the browser draws SVG measurement overlays locally and watches for stale polls. Freshness gates use monotonic host clocks (`time.monotonic()`): if depth or RGB frames are older than `2.0 s`, snapshot, evidence, and shaft endpoints return HTTP 503 Service Unavailable instead of measuring an old scene.

## Two points {#two-points}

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

## Clearance {#clearance}

Overhead clearance above an elevator car top keeps technicians out of pinch zones under beams and shaft ceilings. The operator drags a blue reference box over the flat car-top standing deck and an orange upper box over the overhead structure (`car_top.py`).

1. **RANSAC + IMU plane leveling**: the reference box needs at least `150` valid points, `≥ 60%` RANSAC inliers (`15 mm` threshold), `RMS ≤ 12 mm`, and tilt `≤ 10°` from gravity. When IMU gravity is valid, the reference plane snaps to true level (`n = up`, `c = median(inliers · up)`), stopping minor floor depth noise from tilting projections across the upper box.
2. **3×3 spatial neighborhood support**: before scoring overhead height, `_spatial_support_grid()` drops isolated flying pixels that have fewer than `2` agreeing 3×3 neighbors within `max(60 mm, 5% · Z)`, removing stray spikes while keeping narrow pipes and brackets.
3. **6×8 grid scoring**: every cell needs `≥ 30%` valid depth and at least **`min_cell_above_points = 5`** supported points above the `30 mm` surface margin, or it stays **`unknown`**. Measured cells report the 5th percentile of vertical heights above the reference plane. Cells whose valid depth sits entirely below `30 mm` are marked `excluded` and raise a warning to check flush obstructions with a straightedge.
4. **Multi-frame aggregation (`5 Hz`, `3 s` window)**: cells lock by majority vote (`≥ 50%` of valid frames), per-cell MAD outlier removal (`max(3·MAD, 15 mm)`), and median height, requiring `≥ 50%` known cells, `< 3` trailing invalid frames, and bounded minimum-clearance jitter.

Unknown cells (caused by glare, glass, thin hoist ropes, occlusion, or `< 5` supported pixels) are never treated as clear space, and a warning fires whenever the lowest cell borders an unknown cell.

::: note 1
cells with sparse depth or fewer than five spatially supported overhead points stay unknown so missing depth is never read as safe clearance
:::

[[figure:spatial-clear]]

## Evidence {#evidence}

Confirming a two-point or clearance reading freezes it in the UI so live depth jitter cannot overwrite it, captures an annotated frame, and (for car-top clearance) writes four local evidence files on Node 2:

| Evidence file | Format | Primary visual and numerical content |
|---|---|---|
| Top view (`car_top_*_plan.png`) | PNG | Orthographic gravity-aligned plan: blue reference deck, red-to-green obstacle contours, crosshair on lowest point |
| Clearance profile (`*_section.png`) | PNG | Elevation cross-section of lowest overhead height with diagonal hatching on unknown columns |
| Point cloud (`.ply`) | Binary PLY | Full undistorted 3D scene points in real physical coordinates |
| Quality log (`.json`) | JSON | Calibration metadata, IMU extrinsics status, fused numbers, and every per-frame window result |

Evidence bundles referenced by a saved session are **pinned** so the 30-day / 2 GB cleanup skips them. Unreferenced bundles are deleted together as atomic sibling sets; if pinned files plus a new export exceed the disk quota, the new export rolls back cleanly with HTTP 507.

## Shaft station {#shaft-station}

Because Cart A carries the laser rangefinder and Cart B carries the gimbal camera separately on the same rail, Cart B cannot treat Cart A's laser height directly as its own elevation. Before each station sweep, the operator takes a **Cart B height fix** (`rail_measure/geometry/cart_height.py`) using one of three methods:

- **Cart A ArUco marker (primary)**: tilt down to view the 120 mm `DICT_4X4_50` ID 7 marker on Cart A (`laser_height + laser_to_marker_m + Δz_pivot_to_marker`, cross-checked against PnP within `30 mm`).
- **Pit floor**: near the pit, tilt down to the floor within `5.0 m` (`pit_floor_elevation_m + Δz_pivot_to_floor`).
- **Shaft ceiling / top slab**: near the top, tilt up to the slab within `5.0 m` (`top_elevation_m − Δz_top_to_pivot`).

Height fixes use generation-CAS invalidation: a fix expires after `300 s`, whenever Cart A's laser shifts more than `0.01 m` (`10 mm`), or whenever the operator moves Cart B vertically. In-flight sweeps discard if the generation counter changes mid-capture.

Once fixed, a 20 s 360° gimbal sweep begins with `1.0 s` still to measure gyroscope zero-bias. Frames faster than `max_gyro_dps = 8°/s` are dropped, and points inside a `±0.25 m` horizontal slab (`0.3–4.0 m` range) fit vertical wall planes (`±10°` tolerance) plus wall protrusions `> 50 mm`. Multi-station sweeps intersect every station's half-planes in `shaft_geometry.py` to find the **full-height inscribed clearance envelope** and wall-deviation profile against the lowest station (default `±25 mm` reference band). Retired door-opening and level modes (modes 5 and 6) remain read-only for older sessions.

[[figure:shaft-station]]
