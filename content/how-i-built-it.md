---
title: How I built it
nav: How I built it
kicker: Engineering notes
lede: An engineering log on building an offline inspection instrument, hunting edge cases with synthetic probes, proving safety invariants with Z3 and TLA+, and hardening two-cart field operation.
meta: Synthetic probes · Formal verification · Cart safety
---

## Starting point {#starting-point}

When I started building rail_measure, the goal was to replace manual plumb wires and handwritten inspection sheets with an offline, edge-computed instrument. Sensing split naturally across two rail-crawling carts on a standalone site LAN: Cart A carrying a Raspberry Pi, an OAK-D Pro W camera, and a USB laser rangefinder for verticality, and Cart B carrying a Lubancat RK3588 with an OAK-D Pro W on a pan-tilt gimbal for spatial geometry and defect screening.

The earliest synthetic tests looked deceptively easy. On clean frames with a stationary Gaussian spot, subpixel centroid tracking produced 0.046 px RMS across 20 unsaturated frames and 0.016 px RMS across 20 saturated frames. On ideal inputs, finding a laser center looked finished on day one.

## First probes {#first-probes}

Debugging a vision pipeline inside a live elevator hoistway is slow, expensive, and hazardous. Before trusting hardware in a shaft, I wrote adversarial synthetic probes in Python to attack every stage of the pipeline: saturated metallic reflections, frame-edge truncation, dark paper-border drop-offs, attached scattering halos, moving carts, and aliased rail vibrations.

Those probes dismantled the first prototype. Textbook centroid and outlier formulas did not fail with gentle noise—they failed with large, repeatable, confident biases that could make a bent guide rail look straight.

::: note 1
adversarial synthetic probes caught systematic biases from reflections, boundary truncation, and harmonic aliasing before field testing
:::

## What broke {#what-broke}

The first probe campaign (Issue #20) exposed five distinct failure modes, later joined by dark paper edges (#50) and sub-floor glitches / chromatic background pull (#89, #96):

| Failure condition | Observed synthetic error | Root algorithmic cause | Shipped countermeasure |
|---|---|---|---|
| Saturated white block (#20) | Accepted at (309.5, 209.5) | Saturation bypassed colour check | Require `min_halo_px = 8` unsaturated green pixels |
| Attached halo +8 px (#20) | Centroid pulled +2.43 px | Single connected halo drags centroid | Not caught by default (`max_elongation` off); documented under Limits |
| Boundary truncation at x=2 (#20) | Inward bias +1.92 px | Missing half of beam shifts centre | Mark frame/ROI contact `clipped` and exclude from averaging |
| Dark shaft paper edge (#50) | Inward bias away from x=0 | Global median missed paper-to-shaft drop | 4× morphological local bg + ≥18% dark-abutment ring check (`clipped`) |
| Lost-track white glare (#20) | Jumped to (479.5, 329.5) | Global brightest-blob search | Prefer `track_gate_px = 40 px`; reject `competing > 0.5` (`ambiguous`) |
| Moving window (#20 & #89) | Lagged 7 px (1.80 mm) | Outlier filter ignores linear ramp | Linear drift `≤ 2.0 px`, rate `≤ 3.5 px/s`, `span ≥ 0.10 s`, `std ≤ 2.5 px` |
| Sub-floor micro-glitch (#89) | +0.19 px pull in quiet window | Glitches inside ±1.75 px MAD floor | Second-stage Tukey biweight (`fine_mad_floor_px = 0.20 px`, `c = 4.685`) |

Chroma-gain weighting (`G − gain · 0.5(R + B)`) and undistorted-domain area-Jacobian centroids (`|det J|`) followed in PRs #89 and #96, alongside focus-lock startup and runtime `focus_mismatch` detection so autofocus drift cannot silently invalidate a ChArUco or target-plane calibration.

## The second bug {#the-second-bug}

Even after #20's quality gates shipped, vibration testing uncovered a subtler failure (Issue #25). Simulating a 10 Hz rail vibration (4 px amplitude) sampled at 30 fps over 0.5 s produced harmonic phase lock: 5 frames landed at 324 px and 10 frames landed at 318 px around true center 320 px.

Because 10 frames sat on the median (318 px), MAD evaluated to zero and clamped to the old 0.1 px floor (±0.35 px band). The filter deleted all 5 peak frames as outliers. The surviving 10 frames had zero variance and zero drift, so the stillness gate passed them—fabricating a zero-variance reading (`std = 0.0000`) biased by −0.513 mm. Across 500 randomized trials, this passed 26% of the time with 1.99 px RMS error.

Raising `outlier_mad_floor_px` to `0.5 px` and capping outlier rejection at `15%` (`outlier_max_fraction`) catches the 33% cull as `outliers`. Residual physical limits—attached close halos and extrapolated ChArUco corners (22.95 px outside the covered board area vs 0.54 px inside)—remain explicitly documented rather than papered over.

## Formal verification {#formal-verification}

Once spatial geometry, async camera queues, dual-cart stop protocols, and OTA updates grew in complexity, unit tests alone were no longer enough to rule out subtle state-machine interleavings. The repository now ships a four-layer formal verification suite under `formal/` (kept strictly out of edge ARM64 production packages):

| Layer | Tool | Coverage in current codebase |
|---|---|---|
| Symbolic math & safety proofs | **Z3 SMT** (3 suites) | Preview intrinsics conservation, axis rotation & homography, MAD/outlier caps, 8-bit checksums, gravity Pythagorean split, car-top unknown-space exclusion, shaft wall rotation, cart height-fix expiry, defect probability simplex |
| Concurrency & state machines | **TLA+ / TLC** (8 specs) | `AutoDescentSafety`, `RobotStopV2Safety`, `VerticalityCalibration`, `SpatialMeasurementAndFreeze`, `ShaftStationAndSession`, `ShaftCaptureConcurrency`, `OakSpatialAsync`, `OnlineUpdate` |
| Property-based testing | **Hypothesis** | Randomized input testing directly against real Python modules (`try_valuelock`, `car_top`, `shaft_geometry`, `cart_height`, `defect_detection`, `oak_spatial_measure`) |
| Fault injection | **Mutation suite** (27 checks) | 4 Z3 + 21 TLA+ + 2 Hypothesis injected bugs proving every verifier actually catches broken invariants with a concrete counterexample |

Hypothesis immediately earned its keep by finding a **real production bug** in `DefectDetector._to_probs()` (PR #42): a minimal vector `[0.5, 0.171875, 0.171875, 0.171875]` (sum `1.015625`) satisfied the old `atol=0.02` shortcut and bypassed normalization, breaking `sum(probs) == 1.0` and allowing all-positive logits in `[0.98, 1.02]` to masquerade as probabilities. Fixing `_to_probs()` to enforce `float64` model-card-aware normalization resolved the counterexample and locked in regression tests.

::: note 2
formal verification proves code invariants under stated assumptions; it never replaces physical displacement-stage or steel-tape verification on site
:::

## Safety, sync, and contracts {#safety-and-contracts}

Hardening the system for real shafts required closing operational cracks across hardware, networking, and persistence:

- **Three-layer cart stop verification (`rail_cart.v2`)**: Cart A and Cart B never share a global "stopped" flag. Every stop tracks (1) command sent with unique `cmdId`, (2) `connectionEpoch`-verified controller `ACK` with `motor = 0,0`, and (3) independent motion proof (Node 1 laser standstill window after `issuedAt` for Cart A; Cart B caps at `controller_acked` until an independent sensor exists). All safety watchdogs use monotonic clocks (`time.monotonic()` / `performance.now()`) so NTP jumps cannot freeze a timer.
- **Spatial & car-top hardening**: Node 2 upgraded to 800P stereo with uniform IR flood (`800 mA`, avoiding periodic speckle aliasing), undistorted stereo rays, adaptive MAD + Huber (`δ = 1.345`) two-point coordinate fusion, IMU-leveled car-top reference planes, 3×3 neighborhood flying-pixel filtering, and generation-CAS height-fix invalidation.
- **Contracts, offline sync, and atomic OTA**: 45 REST and 11 WebSocket JSON Schema contracts (`contracts/v1/`) generate TypeScript types and compact runtime validators offline. Sessions sync through a debounced offline queue with optimistic revision locking (`expected_revision`) and directory-`fsync` atomic saves; OTA updates verify SHA-256 archives, support offline wheelhouses and multi-version rollback history, and refuse to confirm a new build until cameras deliver live frames for 60 s.

Step through the interactive verifier below to watch `rail_cart.v2` and `AutoDescentSafety.tla` isolate Cart A and Cart B under real link, sensor, and interlock faults.

[[figure:stop-safety]]

## The site and what I learned {#the-site}

This documentation site follows the same discipline as the instrument itself: zero runtime frameworks, zero npm dependencies, self-hosted fonts, and static HTML built by a plain Node script from Markdown sources. Every interactive simulator—from the linked spot lab and quality-gate probes to the Huber two-point viewer, car-top clearance grid, shaft envelope, defect playground, and cart safety stepper—is hand-built SVG and canvas running direct JavaScript ports of the repository algorithms.

Building an offline industrial instrument taught me that reliability is disciplined skepticism. Every comforting assumption—uniform paper lighting, benign vibration frequencies, synchronized clocks, reliable Wi-Fi, or well-normalized neural outputs—will eventually break in a shaft. Naming operational boundaries plainly and refusing to guess when data is missing or stale is what turns a demo into a dependable tool for human inspectors.
