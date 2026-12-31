---
title: rail_measure
nav: rail_measure
subtitle: offline rail inspection
kicker: System overview
lede: An offline elevator guide-rail inspection rig built around laser verticality, 800P stereo geometry, and on-device defect screening across two LAN nodes.
meta: Dual edge nodes · Standalone site LAN
---

Checking an elevator guide rail usually means hanging a steel plumb wire, carrying a tape measure and a flashlight, and stopping the car at each floor. Drafts push the wire around, shaft lighting is poor, and handwritten notes leave nothing behind that another engineer can verify later.

## What it is {#what-it-is}

The rail_measure rig is an offline field screening tool for elevator guide rails and hoistways. It splits across two motorized carts that crawl the rails, taking measurements without contact through optical plumb tracking, stereo depth with inertial leveling, and a small vision model.

Everything runs locally on two edge computers over a site LAN, with no internet connection and no cloud backend. Readings accumulate in one inspection session in the browser, sync in the background to Node 2, and compile into a local Markdown screening report when the run is done.

::: note 1
all processing, evidence files, and screening reports stay on the two edge nodes with zero outbound traffic
:::

## Three measurements {#three-measurements}

Field work breaks down into three measurement pipelines, backed by five screens in the operator UI (Devices & Calibration, Verticality, Spatial Dimensions, Defect Recognition, and Records & Reports).

| Measurement | Hardware | Primary output |
|---|---|---|
| Verticality | Node 1 (Raspberry Pi 4B/5, OAK-D Pro W IMX378, USB rangefinder) | Height-indexed dX/dY displacement and configurable `±2.0 mm` default check |
| Spatial dimensions | Node 2 (Lubancat RK3588, OAK-D Pro W 800P stereo, IR flood, calibrated IMU) | Mode 1 checks car-top refuge space. Mode 2 measures the 3D distance between two points. |
| Defect recognition | Node 2 (Fine-tuned DINOv2 ViT-S/14, RKNN NPU / ONNX / OpenCV) | Anomaly probability, 8-class screening label, `undetermined` flag, saved evidence |

## Two nodes {#two-nodes}

The sensors sit on two carts on the same LAN. Node 1 rides on Cart A to track the plumb laser spot and vertical travel height. Node 2 rides on Cart B, where it serves the web UI on port 8080, streams hardware-encoded MJPEG video with browser-drawn SVG overlays, runs stereo geometry and defect inference, and polls Node 1 for health. Both spatial modes work independently of Cart A’s laser height.

[[figure:robots]]

| Node | Hardware platform | Network ports | Functional role |
|---|---|---|---|
| Node 1 | Raspberry Pi 4B/5, OAK-D Pro W (IMX378), USB laser rangefinder | WebSocket 8765, HTTP 8081 | Plumb laser spot tracking, calibration store, vertical height |
| Node 2 | Lubancat RK3588 (or 8 GB Pi), OAK-D Pro W (800P stereo, IR flood, IMU) | HTTP 8080 (Web UI, REST, MJPEG) | Car-top clearance, two-point distances, defect screening, session & OTA hub |

Node 1 serves WebSocket `elevator.v2` on port 8765 for 10 Hz spot telemetry and an HTTP status and update endpoint on port 8081. Node 2 polls Node 1 every 2.5 s into a non-blocking cache so a slow link never freezes the operator screen.

## One session {#one-session}

Every verticality stop, two-point span, car-top clearance, and multi-defect entry belongs to one inspection session. Confirming a clearance or defect writes its evidence bundle to Node 2 right away. Session JSON updates save locally in the browser and sync to Node 2 through a debounced (1.5 s) offline queue with exponential backoff, optimistic revision locking (`expected_revision`), atomic file-plus-directory `fsync` writes, and recovery prompts for conflicts, auth errors, or full disks.

Any evidence bundle referenced by a saved session is pinned so the 30-day / 2 GB output cleanup skips it. At any point, the local rule engine (`local_rule_engine / deterministic_v1`) turns the session into one of four offline Markdown reports: Inspection Summary, Over-Tolerance Diagnostics & Retest Advice, Remediation Priority List, or Field Sign-Off Checklist.

The edge stack runs Python 3.11–3.12 with DepthAI 2.32 (v2 API), OpenCV 5, and `websockets` 17.1. Operators connect from a React 19 browser tab, an Electron 33 desktop client on Windows, or Android WebView on a tablet, using REST and WebSocket JSON Schema contracts (`contracts/v1/`).

::: note 2
the local rule engine builds all four Markdown report templates on Node 2 without calling any LLM or external service
:::

## Carts, safety, and updates {#carts-and-updates}

A persistent cart drawer drives both ESP32 rail crawlers (Cart A and Cart B), backed by an emergency stop button pinned to the top bar. Cart A includes closed-loop auto-descent that stops 0.16 m before the target to absorb braking distance, guarded by monotonic-clock laser staleness, stall, and timeout watchdogs. Under `rail_cart.v2`, each cart tracks its own stop command and controller acknowledgement. Cart A also checks for standstill using its laser. Cart B has no independent motion sensor.

Software updates stay operator-triggered and survive failed boots. Node 2 updates itself or proxies packages to Node 1 from SHA-256 verified release archives or an offline wheelhouse, keeps multi-version rollback history, and waits for 60 s of uptime with live camera frames before confirming a new build (rolling back automatically after three unconfirmed boots).
