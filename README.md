# rail_measure_site

Public documentation site for **rail_measure** (`v1.0.9`), an offline elevator guide-rail inspection system. Five English pages plus a standalone Chinese overview (`intro/`), built as static HTML with zero npm dependencies and system fonts.

Live: https://dreamfarer-space.github.io/rail_measure_site/

## Pages

| File | Page | Interactive figures |
|---|---|---|
| `index.html` | rail_measure overview | Switchable annotated Cart A / Cart B drawings and hardware photos |
| `verticality.html` | Verticality measurement | Isometric plumb-line rig, linked Spot Lab (paper scenes + inline exposure bar), 8-probe Quality Gates (`#20`, `#25`, `#50`, `#89`) |
| `spatial.html` | Spatial measurement | Mode 1 refuge box search, depth grid, Cart B gimbal and Mode 2 two-point Huber viewer. Historical survey in a collapsed archive |
| `defect.html` | Defect recognition | Threshold & smoothing playground, 8-class field sample gallery |
| `how-i-built-it.html` | How I built it | `rail_cart.v2` & TLA+ dual-cart stop stepper |
| `intro/index.html` | Chinese overview | Cart selector, plumb-line rig, photos and refuge box search |

The shared header and responsive reading layout follow the OS color scheme. Narrow layouts bring notes and controls into the main column.

## Build

Requires Node 20 or newer. There are no other dependencies.

```bash
node anatomy/verticality/build.mjs
node anatomy/spatial/build.mjs
# Copy rebuilt embeds to vendor/ if anatomy sources changed:
#   vendor/verticality-embed.json, vendor/verticality-cart.svg
#   vendor/spatial-embed.json, vendor/spatial-cart.svg
node build.mjs          # writes the five English HTML files and verticality.js / spatial.js / defect.js / how-i-built-it.js
node intro/build.mjs    # writes intro/index.html
node --test build.test.mjs
```

Sources:

- `content/*.md` — English page copy (frontmatter plus a small Markdown subset)
- `figures/spotcore.mjs`, `spotlab.mjs`, `quality.mjs` — verticality detector/averager port, linked Spot Lab, and 8 probe cases
- `figures/spatialcore.mjs`, `spatial.mjs`, `shaft.mjs` — 800P stereo/Huber two-point model, IMU-leveled car-top clearance grid, and shaft survey / height-fix explorer
- `figures/defectlab.mjs` — `DefectDetector._classify()`, exponential smoothing, and `wide_frame_crops` playground
- `figures/safety.mjs` — `rail_cart.v2` 3-layer stop state machine and TLA+ invariant stepper
- `anatomy/kit/*.mjs` — isometric 3D projection and lathe primitives
- `anatomy/verticality/build.mjs` & `anatomy/spatial/build.mjs` — Cart A & Cart B isometric figure generators
- `intro/` — standalone Chinese overview page (`node intro/build.mjs`)
- `scripts/` — defect sample selection and resize scripts
- `site.mjs` — page shell, navigation, table of contents, marginal notes
- `shared/site-style.mjs` and `shared/layout.css` — shared base rules and responsive layout
- `shared/overview.mjs` and `shared/interface.js` — cart drawings, navigation, photos and keyboard controls
- `figures/refuge.mjs` — bilingual demonstration of the 50 mm footprint search with unknown cells
- `vendor/` — prebuilt isometric embeds and cart SVGs
- `img/defect/` — eight defect samples with source ids in `index.json`
- `img/photos/` — home-page photo strip

## Notes

- The site is static and works offline (no external CDN fonts or scripts).
- The simulations demonstrate specific mechanisms, not field accuracy. The refuge demo uses a synthetic level deck without travel allowances. Shaft station capture and Cart B height fixes are retired.
- Labels printed on the equipment in photographs belong to the equipment, not to the site copy.
- The classifier is a whole-frame screener: it does not localize defects, and a clean result is not an acceptance decision.
