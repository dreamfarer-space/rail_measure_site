---
title: Verticality
nav: Verticality
kicker: Measurement 01
lede: Optical plumb-line tracking measures elevator guide-rail verticality by projecting a stationary laser beam onto a traveling target paper observed from behind by a calibrated camera.
meta: 0.5 s window · 0.256557 mm/px · ±2.0 mm default
---

## Principle {#principle}

A laser emitter is rigidly mounted at the top of the elevator hoistway, directing a plumb beam downward along the guide rail. Cart A clamps onto the rail with two timing-belt tracks and descends along it. Mounted on Cart A is a green acrylic plate faced with white target paper that intercepts the beam, while an OAK-D Pro W camera sits behind the acrylic with a green narrowband filter to image the transmitted spot. A downward-facing USB laser rangefinder continuously reports height.

Because the plumb beam stays fixed in space, any physical bend or joint step in the guide rail translates the cart and target paper sideways relative to the beam. Measuring the transmitted spot's displacement on the target plate directly quantifies horizontal rail deviation at each height.

The inspection begins by setting a reference datum (the worked example below sets it at 20 m) and recording stops on the way down. The system computes horizontal displacement vectors (dX and dY) relative to the datum and flags any stop exceeding the configurable screening tolerance—**±2.0 mm** per axis by default (synced across Node 2 and the UI via `/api/config`, with explicit `0.0 mm` preserved).

[[figure:principle]]

## What the camera sees {#what-the-camera-sees}

The OAK-D Pro W IMX378 camera operates in 1080P sensor mode delivering a 640×480 preview at 30 fps under locked manual exposure (`3000 µs`, ISO 100), fixed white balance (`5500 K`), and disabled sharpening and luma denoise. When the green laser strikes the paper, it forms a bright core—often saturated—surrounded by a diffused green scattering halo.

Instead of a global paper median (which breaks under lighting gradients or dark shaft margins), `rail_measure/verticality/spot_detection.py` estimates a **local background map** via 4× downsampled morphological opening with 3×3 median smoothing, residual-median bias compensation, and exact `uint8` histogram MAD noise estimation.

Subpixel centroid localization uses **white-balance-compensated chroma net weights** (`G − gain · 0.5(R + B)`) rather than raw intensity or binary contours. The multiplicative gain is estimated from clean, unsaturated bright background pixels (excluding dark ArUco marker ink and near-saturated glare), while saturated core pixels are floor-clamped to the 95th percentile of unsaturated core chroma so the beam center is never hollowed out. Only the 8-connected weighted component attached to the core contributes. When lens distortion calibration (`eeprom` or `charuco`) is active, active pixels are undistorted in batch, weighted by their local **area Jacobian `|det J|`** in undistorted space, and projected back.

::: note 1
chroma-gain weighting cancels white glare and dark ArUco ink bias, while core floor-clamping keeps saturated beam centers intact and area-Jacobian weighting removes wide-angle centroid skew
:::

[[figure:spotlab]]

On the left is the synthetic 640×480 camera frame with a magnified 3× core and green row profile; try switching the paper scene to *ArUco ink + warm WB* or *Dark shaft edge*. On the right is a replica of the operator panel's target view (`VerticalityPanel.tsx`) and **inline exposure bar** (`VerticalityExposureControl.tsx`, stepping by 1.4× and auto-highlighting when overexposed). Both sides run a JavaScript port of `detect_spot()`; click *Exp −* to unsaturate the core or drag the spot onto the frame or dark paper edge to watch it lock out as `clipped`.

## Quality gates {#quality-gates}

Every candidate must pass geometric and radiometric gates configured under `verticality.detection.*`: area (`4–6000 px`), aspect ratio (`≤ 3.0`), fill ratio (`≥ 0.3`), green excess (`≥ 10`), and halo count. On clean synthetic frames, 20 unsaturated frames yield 0.046 px RMS error and 20 saturated frames yield 0.016 px RMS—yet synthetic adversarial probes in Issues #20 and #25, followed by field-edge hardening in PRs #50 and #89, exposed failure modes that now have dedicated gates:

- **Saturated white reflections (#20)**: a 20×20 px pure white block previously bypassed colour checks. Candidates now require at least `min_halo_px = 8` unsaturated green pixels.
- **Lost-track glare capture (#20)**: after tracking loss, a distant bright reflection could hijack the centroid. Tracking now prefers candidates within `track_gate_px = 40 px`, and rejects un-tracked multi-candidate frames when the runner-up exceeds `max_competing_ratio = 0.5` (`ambiguous`).
- **Frame and dark paper-edge clipping (#20 & #50)**: a spot truncated at `x = 2 px` biased inward by 1.92 px, and a spot falling off the white paper into the dark hoistway biased inward even far from the pixel border. `_is_spot_clipped()` marks a spot `clipped` if weighted pixels touch the frame/ROI border **or** if ≥18% of its 1-px dilated perimeter ring abuts a steep dark drop (`> max(40, 1.5·threshold)`).
- **Attached secondary halo (#20)**: a half-strength halo 8 px beside the beam merges into one connected component and pulls the centroid by ~2.43 px. `max_elongation` exists to catch stretched spots but stays disabled (`null`) by default because real lasers can be slightly elliptical; this bias remains documented under Limits.
- **Moving cart & sub-floor glitches (#20, #25, #89)**: window averaging enforces stillness, outlier caps, minimum time span, drift rate, and second-stage Tukey biweight estimation.

Saturation above `max_saturated_frac = 0.2` raises an overexposure alert and expands the inline `Exp − / +` control, while keeping a valid-halo spot usable. Measurement readiness in the UI is aligned with spot quality and live window stability so unusable frames never silently feed a record.

Each tab below rebuilds one real probe from #20, #25, #50, or #89 and runs it through the ported pipeline before and after the fix.

[[figure:quality]]

## Averaging {#averaging}

Setting a datum or recording a stop averages usable spots over a 0.5 s window (`average_window_sec`) in `rail_measure/verticality/spot_filter.py`:

1. **First-stage MAD outlier cull**: rejects frames outside `median ± 3.5 · max(MAD, 0.5 px)`. At least `5` samples (`average_min_samples`) must survive.
2. **Outlier fraction cap (#25)**: if more than `15%` of frames are rejected (more than 2 in a 15-frame window), the measurement is refused as `outliers`. This catches 10 Hz / 30 fps harmonic aliasing where 10 frames sat on 318 px (forcing MAD to zero) and 5 peak frames at 324 px were silently culled—previously fabricating a zero-variance reading biased by −0.513 mm (26% pass rate across 500 trials).
3. **Minimum span & stillness (#20 & #89)**: refuses windows shorter than `average_min_span_sec = 0.10 s` (`short_span`), windows with statistically significant (`t > 3.0`) linear drift exceeding `2.0 px` **or drift rate exceeding `3.5 px/s`** (`drift`), and windows whose per-axis standard deviation exceeds `2.5 px` (`jitter`).
4. **Second-stage Tukey biweight mean (#89)**: when the window is quiet (`1.4826 · MAD < 0.5 px`), a Tukey biweight estimator (`c = 4.685`, `outlier_fine_mad_floor_px = 0.20 px`) assigns zero weight to sub-floor micro-glitches (1.0–1.7 px) that fall inside the 1.75 px first-stage band, while reverting to the unbiased arithmetic mean under genuine periodic vibration.

## Calibration {#calibration}

Pixel-to-millimetre conversion and lens undistortion are managed by `CalibrationStore`, an atomic thread-safe snapshot store under `verticality_calibrations/` (`active.json` + timestamped record JSONs). Switching calibration records or completing new lens intrinsics atomically clears `ref_point` so the datum always matches the active coordinate frame.

| Calibration mode | Transformation | Tilt, roll, and focus handling |
|---|---|---|
| Target-plane + ChArUco record | Iterative undistort (`≤ 100` iters) + robust planar homography | Absorbs paper tilt & roll; locks calibrated `lens_position` |
| Uncalibrated default | EEPROM undistort (or none) + `0.256557 mm/px` | No tilt/roll correction; warns operator |

- **Robust ChArUco lens calibration (#89)**: captures at least 20 tilted views (`min_view_shift_px = 8.0`, 4×3 coverage grid, `DICT_5X5_100`), then runs up to three rounds of per-view MAD outlier pruning and refitting (`max_rms_px = 1.0`). Iterative undistortion runs to `1e-9` tolerance (avoiding OpenCV's default 5-iteration ~0.4 px mid-frame residual on wide-angle lenses).
- **Robust target homography (#89)**: temporarily switches to calibration exposure (`20000 µs`, ISO 400), detects at least 3 of 4 corner ArUco markers (`DICT_4X4_50`, 15 mm), and fits planar homography via **RANSAC + MAD residual inlier filtering + OLS refinement** (`max_rms_mm = 0.3`), followed by `axis_rotation_deg` alignment.
- **Focus lock & mismatch guard (#96)**: on startup, `build_camera_pipeline()` locks manual focus to the active record's saved `lens_position` rather than triggering autofocus. Per-frame `getLensPosition()` checks flag `focus_mismatch` and revoke `calibrated` status if focus ever diverges from the calibrated lens position.

In wide-angle simulation (#25), ChArUco calibration cut maximum undistortion error inside the covered board area from 1.27 px to 0.54 px, while points extrapolated outside covered corners still reached 22.95 px despite a 0.355 px reprojection RMS—so the laser spot should always stay inside the covered calibration region.

## Limits {#limits}

The default ±2.0 mm screening box is an operational field guide, not a certified national-standard tolerance judgment for a given guide-rail model and test method. Official acceptance remains the responsibility of a licensed inspector.

Window stillness confirms short-term mechanical steadiness, not absolute truth: systematic optical biases—such as an attached asymmetric halo within one spot radius, uncalibrated extrapolated lens corners, or green-tinted white reflections behind a narrowband filter—are repeatable across frames and cannot be removed by temporal averaging.

::: note 2
temporal stillness verifies that the cart is motionless, not that optical or extrapolation biases are absent
:::
