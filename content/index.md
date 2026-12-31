---
title: rail_measure
nav: rail_measure
subtitle: offline rail inspection
kicker: System overview
---

## Inspection workflow {#what-it-is}

A fixed laser gives the crew a vertical reference. As Cart A descends the rail, the target shifts with the rail and the camera sees the spot move. Cart B looks across the car top to measure space and inspect components.

Both carts work on a local network. An operator can follow the run in a browser, on a Windows desktop or on an Android tablet.

## What gets recorded {#three-measurements}

| Measurement | Input | Saved reading |
|---|---|---|
| Verticality | Laser spot and height | Horizontal offsets dX and dY relative to the first stop |
| Spatial measurement | Stereo depth and gravity | Car-top refuge space or a two-point distance |
| Defect recognition | Camera frame or uploaded photo | Suspected defect class, score and image for review |

These are screening results. An inspector checks the evidence and verifies critical dimensions independently.

## Two nodes {#two-nodes}

**Cart A · Node 1.** A Raspberry Pi reads the OAK-D Pro W color camera behind the target and a USB rangefinder below it. The browser receives spot and height readings over WebSocket on port 8765.

[[figure:hardware]]

**Cart B · Node 2.** A pan-tilt head carries a second OAK-D Pro W. An RK3588 board or an 8 GB Raspberry Pi runs stereo measurement and defect screening and serves the operator interface on port 8080. Both spatial modes work without Cart A’s laser.

## One session {#one-session}

Confirming a spatial reading freezes the values and saves an annotated snapshot. The operator can mark obstacles on the clearance grid before saving. A car-top record links to a plan, a section, a point cloud and a quality log.

The browser queues edits during a network interruption. Once the connection returns, it syncs with Node 2 and flags conflicting revisions for review. The local rules engine can produce a summary, retest advice, a repair priority list or a sign-off checklist in Markdown.

## Motion and updates {#carts-and-updates}

The operator controls both carts from one drawer. Cart A can descend automatically using the rangefinder. The operator sees separate stop states for each cart. Cart A can verify standstill with its rangefinder. Cart B can acknowledge a stop command but lacks independent motion confirmation.

Node 2 manages local update packages for both nodes. A new build must deliver live camera frames before the system confirms it. Previous builds remain available for rollback.
