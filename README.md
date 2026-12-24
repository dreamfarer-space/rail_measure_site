# rail_measure_site

Public documentation site for **rail_measure** (`v1.0.9`), an offline elevator guide-rail inspection system. Five English pages plus a standalone Chinese overview (`intro/`), built as static HTML with zero npm dependencies and self-hosted fonts.

Live: https://dreamfarer-space.github.io/rail_measure_site/

## Pages

| File | Page | Interactive figures |
|---|---|---|
| `index.html` | rail_measure overview | Cart A & Cart B isometric pair |
| `verticality.html` | Verticality measurement | Isometric plumb-line principle, linked Spot Lab (paper scenes + inline exposure bar), 8-probe Quality Gates (`#20`, `#25`, `#50`, `#89`) |
| `spatial.html` | Spatial measurement | Cart B gimbal rig, Two-Point Huber fusion viewer, Car-Top IMU-leveled clearance grid, Shaft Station & Cart B height-fix explorer |
| `defect.html` | Defect recognition | Threshold & temporal-smoothing playground, 8-class field sample gallery |
| `how-i-built-it.html` | How I built it | `rail_cart.v2` & TLA+ dual-cart stop-verification stepper |
| `intro/index.html` | Chinese overview | Isometric plumb-line principle, synced theme switcher |

The layout follows the three-column anatomy style: 168 px rail, 550 px column, marginal notes, persistent `Auto / Light / Dark` theme switcher, and a page table of contents under the site navigation.

## Build

Requires Node 20 or newer. There are no other dependencies.

```bash
node anatomy/verticality/build.mjs
node anatomy/spatial/build.mjs
# Copy rebuilt embeds to vendor/ if anatomy sources changed:
#   vendor/verticality-embed.json, vendor/verticality-cart.svg
#   vendor/spatial-embed.json, vendor/spatial-cart.svg
node build.mjs          # writes the five English HTML files + verticality.js / spatial.js / defect.js / how-i-built-it.js
node intro/build.mjs    # writes intro/index.html (uses self-hosted ../shared/fonts/)
node --test build.test.mjs
```

Sources:

- `content/*.md` — English page copy (frontmatter plus a small Markdown subset)
- `figures/spotcore.mjs`, `spotlab.mjs`, `quality.mjs` — verticality detector/averager port, linked Spot Lab, and 8 adversarial probes
- `figures/spatialcore.mjs`, `spatial.mjs`, `shaft.mjs` — 800P stereo/Huber two-point model, IMU-leveled car-top clearance grid, and shaft survey / height-fix explorer
- `figures/defectlab.mjs` — `DefectDetector._classify()`, exponential smoothing, and `wide_frame_crops` playground
- `figures/safety.mjs` — `rail_cart.v2` 3-layer stop state machine and TLA+ invariant stepper
- `anatomy/kit/*.mjs` — isometric 3D projection and lathe primitives
- `anatomy/verticality/build.mjs` & `anatomy/spatial/build.mjs` — Cart A & Cart B isometric figure generators
- `intro/` — standalone Chinese overview page (`node intro/build.mjs`)
- `scripts/` — defect sample selection and resize scripts
- `site.mjs` — page shell, navigation, theme switcher, table of contents, marginal notes
- `shared/site-style.mjs` & `shared/fonts/` — shared design tokens and self-hosted woff2 fonts
- `vendor/` — prebuilt isometric embeds and cart SVGs
- `img/defect/` — eight defect samples with source ids in `index.json`
- `img/photos/` — home-page photo strip

## Notes

- The site is completely static and offline-capable (no external CDN fonts or scripts).
- Every threshold, metric, protocol state, and formal invariant on the pages is traced to `rail_measure` (`v1.0.9`). Numbers that only illustrate a mechanism are labelled illustrative.
- Screenshot labels printed on the equipment itself belong to the equipment, not to the site copy.
- The classifier is a whole-frame screener: it does not localize defects, and a clean result is not an acceptance decision.
