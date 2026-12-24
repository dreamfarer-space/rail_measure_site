---
title: Verticality
nav: Verticality
kicker: Measurement 01
lede: Optical plumb-line tracking measures elevator guide-rail verticality by projecting a stationary laser beam onto a traveling target paper watched from behind by a calibrated camera.
meta: 0.5 s window · 0.256557 mm/px · ±2.0 mm default
---

## Principle {#principle}

A laser emitter clamps at the top of the hoistway and points a plumb beam straight down along the guide rail. Cart A grips the rail with two timing-belt tracks and rides down it. On Cart A, a green acrylic plate faced with white target paper catches the beam, while an OAK-D Pro W camera looks at the back of the acrylic through a green narrowband filter. A downward USB laser rangefinder reads height continuously.

Because the plumb beam stays still, any bend or joint step in the guide rail pushes Cart A and its target paper sideways across the beam. Tracking where the transmitted spot lands on the paper gives the horizontal rail offset at each height.

The run starts by recording a datum (the drawing below uses 20 m) and taking stops on the way down. From those readings, the software computes horizontal shifts (dX and dY) against the datum and flags any stop past the screening limit, which defaults to **±2.0 mm** per axis (synced between Node 2 and the UI via `/api/config`, with an explicit `0.0 mm` setting kept intact).

[[figure:principle]]

## What the camera sees {#what-the-camera-sees}

The OAK-D Pro W IMX378 runs in 1080P sensor mode and outputs a 640×480 preview at 30 fps under locked exposure (`3000 µs`, ISO 100), fixed white balance (`5500 K`), and sharpening and luma denoise turned off. Where the green laser hits the paper, it forms a bright, often clipped core inside a diffused green halo.

A global median over the whole frame breaks when shaft lighting is uneven or dark wall margins creep into view. Instead, `rail_measure/verticality/spot_detection.py` builds a **local background map** with a 4× downsampled morphological opening, 3×3 median smoothing, residual-median bias compensation, and exact `uint8` histogram MAD noise estimation.

For subpixel centering, it weights pixels by **white-balance-compensated chroma** (`G − gain · 0.5(R + B)`) instead of raw intensity or binary contours, because masking out a clipped core leaves an empty ring and throws away the brightest part of the beam. The gain comes from clean, unsaturated bright paper pixels (ignoring dark ArUco ink and near-clipped glare), and saturated core pixels are floor-clamped to the 95th percentile of unsaturated core chroma so the center stays solid. Only the 8-connected blob touching the core is kept. When lens calibration (`eeprom` or `charuco`) is active, those pixels are undistorted in batch, weighted by their local **area Jacobian `|det J|`** in undistorted space, and mapped back.

::: note 1
chroma-gain weighting cancels white glare and dark ArUco ink bias, core floor-clamping keeps clipped beam centers solid, and area-Jacobian weighting removes wide-angle centroid skew
:::

[[figure:spotlab]]

On the left is a synthetic 640×480 camera frame with a 3× core zoom and green row profile; try switching the paper scene to *ArUco ink + warm WB* or *Dark shaft edge*. On the right is a replica of the operator panel's target view (`VerticalityPanel.tsx`) and **inline exposure bar** (`VerticalityExposureControl.tsx`, stepping by 1.4× and lighting up when overexposed). Both sides run a JavaScript port of `detect_spot()`. Click *Exp −* to bring the core out of clipping, or drag the spot onto the frame border or dark paper edge to watch it lock out as `clipped`.

## Quality gates {#quality-gates}

Every spot candidate has to clear shape and color checks under `verticality.detection.*`: area (`4–6000 px`), aspect ratio (`≤ 3.0`), fill ratio (`≥ 0.3`), green excess (`≥ 10`), and halo count. On clean synthetic frames, 20 unsaturated frames land within 0.046 px RMS and 20 clipped frames within 0.016 px RMS. Synthetic tests in Issues #20 and #25, plus shaft-edge fixes in PRs #50 and #89, caught the real failure cases and added gates for each one:

- **Saturated white reflections (#20)**: a 20×20 px pure white block at `(309.5, 209.5)` used to slip past the green check because clipping skipped color filtering. Candidates now need at least `min_halo_px = 8` unsaturated green pixels.
- **Lost-track glare capture (#20)**: after losing lock, a bright white glint at `(479.5, 329.5)` could hijack the tracker. Tracking now prefers spots within `track_gate_px = 40 px`, and rejects un-tracked multi-spot frames when the runner-up exceeds `max_competing_ratio = 0.5` (`ambiguous`).
- **Frame and dark paper-edge clipping (#20 & #50)**: a spot cut off at `x = 2 px` pulled inward by 1.92 px (`0.74 px` at `x = 5 px`), and a spot sliding off the white paper onto dark shaft space pulled inward even far from the image edge. `_is_spot_clipped()` marks a spot `clipped` if weighted pixels touch the frame/ROI border or if `≥ 18%` of its 1-px dilated perimeter ring hits a steep dark drop (`> max(40, 1.5·threshold)`).
- **Attached secondary halo (#20)**: a half-strength halo 8 px to the side merges into one component and pulls the centroid by ~2.43 px (`322.4277` instead of `320`). `max_elongation` exists to catch stretched spots, though it stays off (`null`) by default because real lasers are slightly oval, leaving a close attached halo as a repeatable bias.
- **Moving cart & sub-floor glitches (#20, #25, #89)**: window averaging enforces stillness, outlier caps, minimum duration, drift rate, and a second-stage Tukey biweight average.

Saturation above `max_saturated_frac = 0.2` shows an overexposure alert and opens the inline `Exp − / +` bar while still letting a spot with a clean halo count. UI readiness tracks spot quality and live window stability so bad frames never slip into a saved stop.

Each tab below replays one probe from #20, #25, #50, or #89 through the ported detector before and after the fix.

[[figure:quality]]

## Averaging {#averaging}

Setting a datum or saving a stop averages usable spots over a 0.5 s window (`average_window_sec`) in `rail_measure/verticality/spot_filter.py`:

1. **First-stage MAD outlier cull**: drops frames outside `median ± 3.5 · max(MAD, 0.5 px)`. At least `5` frames (`average_min_samples`) have to survive.
2. **Outlier fraction cap (#25)**: if more than `15%` (`outlier_max_fraction`) of frames are dropped (more than 2 in a 15-frame window), the reading fails as `outliers`. This catches 10 Hz / 30 fps harmonic aliasing where 10 frames landed at 318 px (forcing MAD to zero) and 5 peak frames at 324 px got dropped silently, faking a zero-variance stop biased by −0.513 mm (passing 26% of 500 trials at 1.99 px RMS).
3. **Minimum span & stillness (#20 & #89)**: refuses windows shorter than `average_min_span_sec = 0.10 s` (`short_span`), statistically significant (`t > 3.0`) linear drift past `2.0 px` or drift rate past `3.5 px/s` (`drift`), and per-axis standard deviation past `2.5 px` (`jitter`).
4. **Second-stage Tukey biweight mean (#89)**: when the window is quiet (`1.4826 · MAD < 0.5 px`), a Tukey biweight estimator (`c = 4.685`, `outlier_fine_mad_floor_px = 0.20 px`) gives zero weight to small micro-glitches (1.0–1.7 px) that sit inside the 1.75 px first-stage band, while falling back to the plain arithmetic mean during real periodic shake.

## Calibration {#calibration}

Scale conversion and lens undistortion live in `CalibrationStore`, an atomic thread-safe snapshot store under `verticality_calibrations/` (`active.json` plus timestamped record files). Switching calibration records or saving new lens intrinsics clears `ref_point` at the same time so the datum never outlives its coordinate frame.

| Calibration mode | Transformation | Tilt, roll, and focus handling |
|---|---|---|
| Target-plane + ChArUco record | Iterative undistort (`≤ 100` iters) + planar homography | Absorbs paper tilt & roll; locks calibrated `lens_position` |
| Uncalibrated default | EEPROM undistort (or none) + `0.256557 mm/px` | No tilt/roll correction; warns operator |

- **3-round ChArUco lens calibration (#89)**: takes at least 20 tilted views (`min_view_shift_px = 8.0`, 4×3 coverage grid, `DICT_5X5_100`), then runs up to three rounds of per-view MAD pruning and refitting (`max_rms_px = 1.0`). Iterative undistortion runs down to `1e-9` tolerance, avoiding OpenCV's default 5-iteration ~0.4 px mid-frame residual on wide-angle lenses.
- **Target-plane homography (#89)**: switches to calibration exposure (`20000 µs`, ISO 400), detects at least 3 of 4 corner ArUco markers (`DICT_4X4_50`, 15 mm), and fits planar homography with RANSAC, MAD residual pruning, and OLS refinement (`max_rms_mm = 0.3`), followed by `axis_rotation_deg` alignment.
- **Focus lock & `focus_mismatch` guard (#96)**: on startup, `build_camera_pipeline()` locks manual focus to the active record's saved `lens_position` instead of running autofocus. Per-frame `getLensPosition()` checks flag `focus_mismatch` and revoke `calibrated` status if the lens ever moves off its calibrated stop.

In wide-angle simulation (#25), ChArUco calibration cut max undistortion error inside the covered board area from 1.27 px to 0.54 px, while points extrapolated outside the covered corners still hit 22.95 px even with a 0.355 px reprojection RMS. Keep the laser spot inside the calibrated area.
