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

The current detector uses local background subtraction on the green channel. It corrects the resulting centroid once. A focus warning asks the operator to check lens offsets beyond the default ±2 steps.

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

A stop command can reach one cart while the other loses its connection. Step through a fault below. Watch the command, controller acknowledgement and evidence of standstill change independently for each cart.

[[figure:stop-safety]]

**Motion.** Cart A stops driving 0.16 m before its target to allow for braking. A laser window checks that it has stopped. Cart B has no independent motion sensor, so it stays at `controller_acked`. Monotonic clocks keep watchdogs independent of system time changes.

**Storage.** The browser batches session edits over 1.5 seconds. Node 2 checks the expected revision before saving and signals conflicts to the operator. The interface uses generated types and validators for REST and WebSocket messages.

**Updates.** Node 2 verifies packages and can proxy an update to Node 1. A new build must deliver live camera frames for 60 seconds before confirmation. Older builds remain available for rollback.

## The site and what I learned {#the-site}

The site builds from Markdown and JavaScript without npm dependencies. The diagrams use local SVG and canvas, with simulated data for the interactive examples. The shaft survey is archived for older sessions.

Building an offline field tool taught me not to trust clean lab assumptions. In a real shaft, anything you assume about even lighting, steady vibration, synced clocks, clean Wi-Fi, or normalized model outputs will fail sooner or later. When a frame is clipped, stale, or occluded, the software has to name the limit and refuse to guess.
