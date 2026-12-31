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

A green halo helps identify the spot. Inside the selected component, each pixel gets a weight of `max(0, G − local background − threshold / 2)`. The detector keeps the strongest connected region touching the core, then averages its pixel coordinates with those weights.

::: note 1
Lens correction and the target-plane transform apply to the resulting point. The bright center still contributes when it saturates.
:::

[[figure:spotlab]]

Try *Dark shaft edge*, then drag the spot across the edge of the paper. Watch the quality label change to `clipped`. Reduce exposure with the minus button to see the bright core shrink.

## Quality gates {#quality-gates}

Each tab replays a synthetic test with an earlier detector and the current rules. A frame can remain visible for tracking even when it cannot contribute to a reading.

[[figure:quality]]

- **White reflections** lack the eight unsaturated green halo pixels needed for a candidate.
- **Competing spots** make the result ambiguous if tracking has no recent lock and the runner-up exceeds half the leading energy.
- **Clipped spots** move the center inward. The detector checks both the image boundary and a dark drop around the paper edge.
- **Attached halos** can still pull the center sideways. The optional elongation check is off by default.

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
- **Focus tolerance**. The camera reuses its saved lens position at startup and on reconnect. A difference beyond the default ±2 steps triggers a warning to check focus. Minor readback variation no longer blocks a reading.

In wide-angle simulation (#25), ChArUco calibration cut max undistortion error inside the covered board area from 1.27 px to 0.54 px, while points extrapolated outside the covered corners still hit 22.95 px even with a 0.355 px reprojection RMS. Keep the laser spot inside the calibrated area.
