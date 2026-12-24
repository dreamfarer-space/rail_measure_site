---
title: rail_measure
nav: rail_measure
subtitle: offline rail inspection
kicker: System overview
lede: An offline elevator guide-rail inspection system combining laser verticality, 800P stereo spatial geometry, and edge defect screening across two LAN nodes.
meta: Dual edge nodes · Standalone site LAN
---

Elevator guide-rail verification traditionally depends on a mechanical plumb wire, a handheld tape, and a flashlight. An inspection crew stops the car to evaluate rail verticality, check car-top overhead clearances, and search for surface wear or damaged wire ropes. Each assessment relies on manual judgment under harsh lighting, where air drafts deflect the wire and handwritten logs leave no verifiable sensor trail.

## What it is {#what-it-is}

The rail_measure system is an offline field screening instrument for elevator guide-rail and hoistway inspection. Mounted on two motorized rail-crawling carts, the equipment captures geometric deviations and structural condition without physical contact through optical plumb-line tracking, stereo depth with inertial gravity leveling, and onboard neural classification.

All processing runs locally across two edge nodes on an isolated site LAN, with no internet dependency or cloud calls. Measurements accumulate in one active inspection session backed by browser storage and an automatic offline sync queue to Node 2, where an onboard deterministic rule engine compiles structured Markdown screening reports.

::: note 1
all computations, evidence files, and screening reports stay on local edge hardware with zero outbound telemetry
:::

## Three measurements {#three-measurements}

The inspection workflow groups physical hoistway evaluation into three measurement pipelines, backed by five operator screens (Devices & Calibration, Verticality, Spatial Dimensions, Defect Recognition, and Records & Reports).

| Measurement | Hardware | Primary output |
|---|---|---|
| Verticality | Node 1 (Raspberry Pi 4B/5, OAK-D Pro W IMX378, USB rangefinder) | Height-indexed dX/dY displacement and configurable ±2.0 mm default check |
| Spatial dimensions | Node 2 (Lubancat RK3588, OAK-D Pro W 800P stereo, IR flood, calibrated IMU) | Huber-fused 3D point distances, IMU-leveled car-top clearance grid, shaft stations |
| Defect recognition | Node 2 (Fine-tuned DINOv2 ViT-S/14, RKNN NPU / ONNX / OpenCV) | Anomaly probability, 8-class screening verdict, undetermined flag, persisted evidence |

## Two nodes {#two-nodes}

Physical sensing is divided across two edge nodes on the site LAN. Node 1 rides on Cart A to track the plumb laser spot and vertical travel height. Node 2 rides on Cart B, serving the web UI on port 8080, streaming hardware-encoded MJPEG video with client-side SVG measurement overlays, running stereo geometry and defect inference, and polling Node 1 health in the background.

[[figure:robots]]

| Node | Hardware platform | Network ports | Functional role |
|---|---|---|---|
| Node 1 | Raspberry Pi 4B/5, OAK-D Pro W (IMX378), USB laser rangefinder | WebSocket 8765, HTTP 8081 | Plumb laser spot tracking, calibration store, vertical height |
| Node 2 | Lubancat RK3588 (or 8 GB Pi), OAK-D Pro W (800P stereo, IR flood, IMU) | HTTP 8080 (Web UI, REST, MJPEG) | Spatial geometry, shaft stations, defect screening, session & OTA hub |

Node 1 exposes WebSocket `elevator.v2` on port 8765 for 10 Hz spot telemetry and an HTTP status and update endpoint on port 8081. Node 2 polls Node 1 every 2.5 s into a non-blocking cache so slow links never stall the operator interface.

## One session {#one-session}

Every verticality reading, two-point distance, car-top clearance, shaft station sweep, and multi-defect finding belongs to one inspection session. Confirming a clearance or defect writes its evidence bundle to Node 2 immediately; session JSON updates save locally and sync to Node 2 through a debounced (1.5 s) offline sync queue with exponential backoff, optimistic revision locking (`expected_revision`), atomic file-plus-directory `fsync` writes, and explicit conflict, auth, or quota recovery dialogs.

Saved sessions pin all referenced evidence bundles against the 30-day / 2 GB output retention cleanup. At any point, the onboard deterministic rule engine (`local_rule_engine / deterministic_v1`) compiles one of four offline Markdown reports: Inspection Summary, Over-Tolerance Diagnostics & Retest Advice, Remediation Priority List, or Field Sign-Off Checklist.

The edge runtime stack is Python 3.11–3.12 with DepthAI 2.32 (v2 API), OpenCV 5, and websockets 17.1; operator terminals run React 19 in a browser, Electron 33 on Windows, or Android WebView on tablets—all validated against 45 REST and 11 WebSocket JSON Schema contracts.

::: note 2
the onboard rule engine compiles all four Markdown report templates locally without calling any hosted LLM or cloud service
:::

## Carts, safety, and updates {#carts-and-updates}

A persistent global cart drawer controls both ESP32 rail crawlers (Cart A and Cart B), with an always-visible emergency stop on the top bar and closed-loop auto-descent on Cart A (stopping 0.16 m early to absorb braking distance, guarded by monotonic-clock laser staleness, stall, and timeout watchdogs). Under the `rail_cart.v2` protocol, each cart isolates its stop verification across three layers—command sent, epoch-matched controller ACK, and independent motion proof—so neither cart can mask the other's state.

Edge updates remain operator-initiated and crash-safe: Node 2 can update itself or proxy updates to Node 1 from SHA-256 verified release archives or an offline wheelhouse, keeping multi-version rollback history and requiring 60 s of uptime with live camera frames before confirming a new release (rolling back automatically after three unconfirmed boots).

## What it is not {#what-it-is-not}

The rail_measure system is engineered strictly as an objective field screening instrument rather than an automatic acceptance authority. It does not replace the national-standard tolerance judgment for a specific guide-rail model and test protocol, which remains the legal responsibility of a certified human inspector.

All screening outputs—out-of-tolerance displacements, occluded car-top clearance cells, wall deviation alerts, and suspected defect candidates—exist to focus inspector scrutiny. Critical dimensions and flagged anomalies require independent physical or visual confirmation before sign-off.
