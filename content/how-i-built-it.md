---
title: How I built it
nav: How I built it
kicker: Engineering notes
lede: Notes on building an offline inspection rig, breaking the early code with synthetic probes, proving state invariants with Z3 and TLA+, and making two-cart runs safe.
meta: Synthetic probes · Formal verification · Cart safety
---

## Starting point {#starting-point}

When I started rail_measure, I wanted to replace manual plumb wires and handwritten sheets with an offline tool that could ride the rails on its own. Sensing split across two carts on a standalone site LAN: Cart A carried a Raspberry Pi, an OAK-D Pro W camera, and a USB laser rangefinder for verticality, while Cart B carried a Lubancat RK3588 and an OAK-D Pro W on a pan-tilt gimbal for spatial measurements and defect screening.

The first synthetic tests looked too easy. On clean frames with a still Gaussian spot, subpixel centroid tracking gave 0.046 px RMS across 20 unsaturated frames and 0.016 px RMS across 20 saturated frames. On ideal test frames, finding a laser center looked finished on day one.

## First probes {#first-probes}

Debugging a vision pipeline halfway down a real elevator hoistway is slow, expensive, and dangerous. Before taking the hardware onto a rail, I wrote synthetic probes in Python to hit every stage of the pipeline with saturated metal glare, frame-edge clipping, dark paper margins, attached scattering halos, moving carts, and aliased rail vibration.

Those probes broke the first prototype fast. Textbook centroid and outlier formulas did not fail with gentle noise; they failed with large, repeatable biases that could make a bent guide rail look straight.

::: note 1
synthetic probes caught repeatable biases from glare, edge clipping, and harmonic aliasing before any shaft test
:::

## What broke {#what-broke}

The first probe suite (Issue #20) turned up five failure modes, later joined by dark paper edges (#50) and sub-floor glitches plus color background pull (#89, #96):

| Failure condition | Observed synthetic error | Root algorithmic cause | Shipped countermeasure |
|---|---|---|---|
| Saturated white block (#20) | Accepted at (309.5, 209.5) | Saturation skipped color check | Require `min_halo_px = 8` unsaturated green pixels |
| Attached halo +8 px (#20) | Centroid pulled +2.43 px | Single connected halo drags centroid | Left open by default (`max_elongation` off) |
| Boundary truncation at x=2 (#20) | Inward bias +1.92 px | Cut-off beam half shifts center | Mark frame/ROI contact `clipped` and drop from averaging |
| Dark shaft paper edge (#50) | Inward bias away from x=0 | Global median missed paper-to-shaft drop | 4× morphological local bg + ≥18% dark-drop ring check (`clipped`) |
| Lost-track white glare (#20) | Jumped to (479.5, 329.5) | Global brightest-blob search | Prefer `track_gate_px = 40 px`; reject `competing > 0.5` (`ambiguous`) |
| Moving window (#20 & #89) | Lagged 7 px (1.80 mm) | Outlier filter ignores linear ramp | Linear drift `≤ 2.0 px`, rate `≤ 3.5 px/s`, `span ≥ 0.10 s`, `std ≤ 2.5 px` |
| Sub-floor micro-glitch (#89) | +0.19 px pull in quiet window | Glitches inside ±1.75 px MAD floor | Second-stage Tukey biweight (`fine_mad_floor_px = 0.20 px`, `c = 4.685`) |

Chroma-gain weighting (`G − gain · 0.5(R + B)`) and undistorted area-Jacobian centroids (`|det J|`) landed in PRs #89 and #96, along with startup focus lock and `focus_mismatch` checks so autofocus drift cannot quietly break a ChArUco or target-plane calibration.

## The second bug {#the-second-bug}

Even after #20's gates went in, vibration tests uncovered a trickier bug (Issue #25). Simulating a 10 Hz rail vibration (4 px amplitude) sampled at 30 fps over 0.5 s locked onto three phases: 5 frames landed at 324 px and 10 frames landed at 318 px around a true center of 320 px.

Because 10 frames sat right on the median (318 px), MAD dropped to zero and clamped to the old 0.1 px floor (±0.35 px). The filter threw out all 5 peak frames as outliers. The 10 remaining frames had zero spread and zero drift, so the stillness check accepted them and returned a fake zero-variance reading (`std = 0.0000`) biased by −0.513 mm. Across 500 random trials, that bug passed 26% of the time with 1.99 px RMS error.

Raising `outlier_mad_floor_px` to `0.5 px` and capping outlier rejection at `15%` (`outlier_max_fraction`) catches the 33% drop as `outliers`. Residual trade-offs, like an attached close halo or extrapolated ChArUco corners (22.95 px error outside the covered board area vs 0.54 px inside), stay open rather than hidden behind tighter thresholds.

## Formal verification {#formal-verification}

As stereo geometry, async camera queues, two-cart stop commands, and OTA updates grew, ordinary unit tests stopped catching rare state interleavings. The repository now carries a four-layer formal suite under `formal/` (excluded from edge ARM64 deployment packages):

| Layer | Tool | Coverage in current codebase |
|---|---|---|
| Symbolic math & safety proofs | **Z3 SMT** (3 suites) | Preview intrinsics conservation, axis rotation & homography, MAD/outlier caps, 8-bit checksums, gravity Pythagorean split, car-top unknown-space exclusion, shaft wall rotation, cart height-fix expiry, defect probability simplex |
| Concurrency & state machines | **TLA+ / TLC** (8 specs) | `AutoDescentSafety`, `RobotStopV2Safety`, `VerticalityCalibration`, `SpatialMeasurementAndFreeze`, `ShaftStationAndSession`, `ShaftCaptureConcurrency`, `OakSpatialAsync`, `OnlineUpdate` |
| Property-based testing | **Hypothesis** | Randomized inputs run directly against Python modules (`try_valuelock`, `car_top`, `shaft_geometry`, `cart_height`, `defect_detection`, `oak_spatial_measure`) |
| Fault injection | **Mutation suite** (27 checks) | 4 Z3 + 21 TLA+ + 2 Hypothesis injected bugs proving every verifier actually catches broken rules with a counterexample |

Hypothesis paid for itself right away by catching a **real production bug** in `DefectDetector._to_probs()` (PR #42): a vector `[0.5, 0.171875, 0.171875, 0.171875]` (summing to `1.015625`) slipped past the old `atol=0.02` shortcut, skipped normalization, broke `sum(probs) == 1.0`, and let all-positive logits in `[0.98, 1.02]` pass as probabilities. Enforcing `float64` model-card-aware normalization in `_to_probs()` fixed the bug and locked in regression tests.

::: note 2
formal proofs verify code rules under stated assumptions; they never replace a physical displacement stage or steel tape in a shaft
:::

## Safety, sync, and contracts {#safety-and-contracts}

Getting the rig ready for real shafts meant fixing edge cases across cart motion, networking, and storage:

- **Three-layer cart stop check (`rail_cart.v2`)**: Cart A and Cart B never share a global "stopped" bit. Every stop tracks (1) command sent with a unique `cmdId`, (2) `connectionEpoch`-matched controller `ACK` with `motor = 0,0`, and (3) independent motion proof (Node 1's laser standstill window after `issuedAt` for Cart A; Cart B stops at `controller_acked` until a motion sensor exists). Cart A's closed-loop auto-descent also cuts power 0.16 m early to absorb braking distance, and all watchdogs run on monotonic clocks (`time.monotonic()` / `performance.now()`) so NTP jumps never freeze a timer.
- **Spatial & car-top updates**: Node 2 runs 800P stereo with uniform IR flood (`800 mA`, avoiding periodic speckle aliasing), undistorts stereo rays, fuses two-point coordinates with adaptive MAD and joint Huber weights (`δ = 1.345`), snaps car-top planes to IMU gravity, filters flying pixels via 3×3 neighborhood support, and expires Cart B height fixes with generation-CAS checks.
- **Contracts, offline sync, and atomic OTA**: 45 REST and 11 WebSocket JSON Schema contracts (`contracts/v1/`) generate TypeScript types and compact validators offline. Sessions sync through a 1.5 s debounced offline queue with optimistic revision locking (`expected_revision`) and directory-`fsync` atomic saves. OTA updates check SHA-256 archives (with Node 1 proxying through Node 2), support offline wheelhouses and multi-version rollback, and wait for 60 s of live camera frames before confirming a build.

Step through the verifier below to watch `rail_cart.v2` and `AutoDescentSafety.tla` keep Cart A and Cart B isolated under link, sensor, and interlock faults.

[[figure:stop-safety]]

## The site and what I learned {#the-site}

This site follows the same rule as the inspection hardware: no frontend framework, no npm packages, self-hosted fonts, and static HTML compiled by a short Node script from Markdown files. Every interactive diagram on these pages (from the linked spot lab and quality probes to the Huber two-point viewer, car-top clearance grid, shaft survey, defect playground, and cart safety stepper) is hand-built SVG and canvas running JavaScript ports of the repository code.

Building an offline field tool taught me not to trust clean lab assumptions. In a real shaft, anything you assume about even lighting, steady vibration, synced clocks, clean Wi-Fi, or normalized model outputs will fail sooner or later. When a frame is clipped, stale, or occluded, the software has to name the limit and refuse to guess.
