// Interactive Shaft Station Survey & Cart B Height-Fix Explorer.
// Models rail_measure/geometry/shaft_geometry.py (section walls, 90° wall rotation,
// full-height half-plane envelope, inscribed clearance rectangle, ±25 mm wall deviation)
// and rail_measure/geometry/cart_height.py (marker / pit / top height fix + CAS invalidation).

export const WALL_ORDER = ["rear", "left", "door", "right"];
export const WALL_DEV_REF_MM = 25;

export const DEFAULT_STATIONS = [
  { id: "S1", height_m: 2.0, rotation: 0, walls: { rear: 910, left: 1095, door: 905, right: 1100 }, protrusions: [] },
  { id: "S2", height_m: 8.0, rotation: 0, walls: { rear: 900, left: 1082, door: 916, right: 1110 }, protrusions: [] },
  { id: "S3", height_m: 14.0, rotation: 0, walls: { rear: 886, left: 1066, door: 928, right: 1118 }, protrusions: [{ wall: "left", mm: 68, note: "ring beam" }] },
  { id: "S4", height_m: 20.0, rotation: 0, walls: { rear: 894, left: 1078, door: 920, right: 1106 }, protrusions: [] },
];

export const HEIGHT_FIX_CFG = {
  max_age_s: 300,
  laser_drift_tol_m: 0.01,
  floor_max_range_m: 5.0,
};

/** Rotate wall labels counterclockwise by 90° × rot (shaft_geometry.py:_station_walls). */
export function rotateWalls(walls, rot = 0) {
  const r = ((rot % 4) + 4) % 4;
  const out = {};
  for (let i = 0; i < 4; i++) {
    const src = WALL_ORDER[i];
    const dst = WALL_ORDER[(i + r) % 4];
    out[dst] = walls[src];
  }
  return out;
}

/** Section dimensions from 4 axis-aligned wall distances relative to gimbal pivot. */
export function sectionMetrics(station) {
  const w = rotateWalls(station.walls, station.rotation || 0);
  const width_mm = w.left + w.right;
  const depth_mm = w.rear + w.door;
  const diag_mm = Math.hypot(width_mm, depth_mm);
  const protrusions = (station.protrusions || []).map((p) => {
    const i = WALL_ORDER.indexOf(p.wall);
    const dst = i >= 0 ? WALL_ORDER[(i + (((station.rotation || 0) % 4) + 4)) % 4] : p.wall;
    return { ...p, wall: dst };
  });
  return { walls: w, width_mm, depth_mm, diag_mm, protrusions };
}

/** Full-height clearance envelope (intersection of all station wall half-planes) and wall deviations. */
export function summarizeShaft(stations) {
  const sorted = [...stations].sort((a, b) => a.height_m - b.height_m);
  const parsed = sorted.map((s) => ({ ...s, sec: sectionMetrics(s) }));
  const env = {
    rear: Math.min(...parsed.map((p) => p.sec.walls.rear)),
    left: Math.min(...parsed.map((p) => p.sec.walls.left)),
    door: Math.min(...parsed.map((p) => p.sec.walls.door)),
    right: Math.min(...parsed.map((p) => p.sec.walls.right)),
  };
  const base = parsed[0].sec.walls;
  const deviations = {};
  for (const w of WALL_ORDER) {
    deviations[w] = parsed.map((p) => ({ id: p.id, height_m: p.height_m, dev_mm: p.sec.walls[w] - base[w] }));
  }
  return {
    stations: parsed,
    envelope: { ...env, width_mm: env.left + env.right, depth_mm: env.rear + env.door },
    deviations,
  };
}

/** Evaluate Cart B height-fix validity (cart_height.py:fix_validity). */
export function heightFixValidity(fix, { age_s = 12, laser_drift_m = 0, cart_b_moved = false } = {}) {
  if (!fix) return { valid: false, reason: "No height fix; measure Cart B height before starting a sweep" };
  if (cart_b_moved) return { valid: false, reason: "Cart B moved vertically (generation CAS invalidated fix)" };
  if (age_s > HEIGHT_FIX_CFG.max_age_s) return { valid: false, reason: `Fix expired (${age_s} s > ${HEIGHT_FIX_CFG.max_age_s} s)` };
  if (fix.source === "marker" && Math.abs(laser_drift_m) > HEIGHT_FIX_CFG.laser_drift_tol_m) {
    return { valid: false, reason: `Cart A laser drifted ${(laser_drift_m * 1000).toFixed(0)} mm (> 10 mm)` };
  }
  return { valid: true, reason: "" };
}

export const shaftCss = `
.shf{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:stretch}
.shf>div{min-width:0}
.shf .col{display:flex;flex-direction:column;gap:10px}
.shf .lbl{display:flex;justify-content:space-between;gap:8px;font:10.5px/1.5 var(--mono);color:var(--muted);margin:0 0 6px}
.shf .lbl b{font-weight:400;color:var(--text-2)}
.shf svg{display:block;width:100%;height:auto;border-radius:6px;background:var(--card);box-shadow:0 0 0 1px var(--rule)}
.shf .panel{background:var(--card);border-radius:10px;box-shadow:0 0 0 1px var(--rule);padding:10px 12px;display:grid;gap:10px}
.shf .st-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.shf .st-tabs button{appearance:none;border:0;border-radius:6px;padding:6px 4px;background:var(--well);color:var(--text-2);font:11.5px/1.3 var(--mono);cursor:pointer;text-align:center}
.shf .st-tabs button span{display:block;font:10px var(--sans);color:var(--muted)}
.shf .st-tabs button[aria-selected="true"]{background:var(--ink);color:var(--ground)}
.shf .st-tabs button[aria-selected="true"] span{color:var(--ground);opacity:.78}
.shf .st-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font:11.5px var(--sans);color:var(--text-2)}
.shf .st-actions button{appearance:none;border:0;border-radius:6px;padding:4px 9px;background:var(--well);color:var(--ink);font:12px/1.3 var(--sans);cursor:pointer;box-shadow:0 0 0 1px var(--rule)}
.shf .st-actions button:hover{background:var(--card)}
.shf .kv{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font:11.5px/1.5 var(--mono)}
.shf .kv dt{font-family:var(--sans);color:var(--muted)}
.shf .kv dd{margin:0;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}
.shf .kv dd.bad{color:#c0392b}
.shf .kv dd.ok{color:var(--accent)}
.shf .fix-box{border-top:1px solid var(--rule);padding-top:9px;display:grid;gap:6px}
.shf .fix-box h6{margin:0;font:600 11px/1.4 var(--caps);letter-spacing:.06em;color:var(--muted)}
.shf .fix-btns{display:flex;flex-wrap:wrap;gap:4px}
.shf .fix-btns button{appearance:none;border:0;border-radius:5px;padding:3px 7px;background:var(--well);color:var(--text-2);font:11.5px/1.35 var(--sans);cursor:pointer}
.shf .fix-btns button[aria-pressed="true"]{background:var(--ink);color:var(--ground)}
.shf .fix-msg{font:11px/1.45 var(--sans);padding:5px 8px;border-radius:6px;background:rgba(47,138,87,.1);color:var(--accent)}
.shf .fix-msg.bad{background:rgba(192,57,43,.1);color:#c0392b}
.shf .side{top:22px}
.shf .side button.act{appearance:none;border:0;border-radius:6px;width:100%;padding:5px 8px;margin-top:4px;background:var(--well);color:var(--text-2);font:12px/1.35 var(--sans);cursor:pointer;text-align:left}
.shf .side button.act:hover{color:var(--ink);background:var(--card);box-shadow:0 0 0 1px var(--rule)}
@media (max-width:760px){
  .shf{grid-template-columns:minmax(0,1fr);gap:14px}
  .shf .side{order:1;margin:0 0 6px}
}
`;

export const shaftMarkup = `
<div class="shf" id="sp-shaft">
  <div class="col">
    <div><p class="lbl"><b>Station plan &amp; envelope</b><span>dashed: full-height inscribed box</span></p><svg id="shf-plan" viewBox="0 0 360 320" role="img" aria-label="Shaft cross-section plan view with four walls and full-height inscribed clearance envelope"></svg></div>
    <div><p class="lbl"><b>Wall deviation vs lowest station</b><span>±25 mm reference band</span></p><svg id="shf-dev" viewBox="0 0 360 190" role="img" aria-label="Wall deviation across station heights relative to lowest station"></svg></div>
  </div>
  <div class="panel">
    <div class="st-tabs" role="tablist" aria-label="Shaft stations" id="shf-tabs"></div>
    <div class="st-actions"><span id="shf-rot-lbl">Wall rotation: 0°</span><button type="button" id="shf-rot">↺ Rotate walls 90°</button></div>
    <dl class="kv" id="shf-metrics"></dl>
    <div class="fix-box">
      <h6>Cart B height fix (cart_height.py)</h6>
      <div class="fix-btns" role="group" aria-label="Height fix method">
        <button type="button" data-fix="marker" aria-pressed="true">Cart A marker</button>
        <button type="button" data-fix="pit" aria-pressed="false">Pit floor</button>
        <button type="button" data-fix="top" aria-pressed="false">Top slab</button>
      </div>
      <div class="fix-msg" id="shf-fix-msg"></div>
    </div>
  </div>
  <div class="side">
    <p class="s-hint">Inspect stations or test height-fix CAS invalidation</p>
    <div class="s-group"><span>Height-fix faults</span>
      <button type="button" class="act" data-fault="ok">Valid fix (12 s ago)</button>
      <button type="button" class="act" data-fault="move">Drive Cart B vertically</button>
      <button type="button" class="act" data-fault="drift">Cart A drifts 18 mm</button>
      <button type="button" class="act" data-fault="age">Wait 320 s (&gt; 300 s)</button>
    </div>
    <div class="s-group"><span>Full-height envelope</span><dl class="s-read" id="shf-env"></dl></div>
  </div>
</div>
`;

const shaftCoreScript = `
const SHF = (() => {
const WALL_ORDER = ${JSON.stringify(WALL_ORDER)};
const WALL_DEV_REF_MM = ${WALL_DEV_REF_MM};
const DEFAULT_STATIONS = ${JSON.stringify(DEFAULT_STATIONS)};
const HEIGHT_FIX_CFG = ${JSON.stringify(HEIGHT_FIX_CFG)};
${[rotateWalls, sectionMetrics, summarizeShaft, heightFixValidity].map(String).join("\n")}
return { WALL_ORDER, WALL_DEV_REF_MM, DEFAULT_STATIONS, HEIGHT_FIX_CFG, rotateWalls, sectionMetrics, summarizeShaft, heightFixValidity };
})();
`;

const shaftUiJs = `
{
const root = document.querySelector("#sp-shaft");
if (root) {
  const $ = (s) => root.querySelector(s);
  const stations = SHF.DEFAULT_STATIONS.map((s) => ({ ...s, walls: { ...s.walls }, protrusions: s.protrusions.map((p) => ({ ...p })) }));
  let selIdx = 2; // start on S3 to highlight protrusion + wall deviation
  let fixSource = "marker";
  let fault = "ok";
  const FIX_META = {
    marker: { source: "marker", label: "Cart A ArUco ID 7", formula: "H_laser + laser_to_marker + Δz_pivot = 14.00 m" },
    pit: { source: "pit", label: "Pit floor (≤ 5 m)", formula: "pit_floor_elevation + Δz_pivot = 2.00 m" },
    top: { source: "top", label: "Shaft top slab (≤ 5 m)", formula: "top_elevation − Δz_top = 20.00 m" },
  };
  const render = () => {
    const sum = SHF.summarizeShaft(stations);
    const cur = sum.stations[selIdx];
    const sec = cur.sec;
    const env = sum.envelope;
    // Tabs
    $("#shf-tabs").innerHTML = sum.stations.map((s, i) =>
      '<button type="button" role="tab" data-idx="' + i + '" aria-selected="' + (i === selIdx) + '">' + s.id + "<span>" + s.height_m.toFixed(1) + " m</span></button>"
    ).join("");
    $("#shf-rot-lbl").textContent = "Wall rotation: " + ((cur.rotation || 0) * 90) + "° CCW";
    // Plan SVG: pivot at center (180, 160), scale 0.095 px/mm
    const cx = 180, cy = 160, k = 0.092;
    const w = sec.walls;
    const xL = cx - w.left * k, xR = cx + w.right * k, yT = cy - w.rear * k, yB = cy + w.door * k;
    const eL = cx - env.left * k, eR = cx + env.right * k, eT = cy - env.rear * k, eB = cy + env.door * k;
    let plan = '<rect x="' + xL.toFixed(1) + '" y="' + yT.toFixed(1) + '" width="' + (xR - xL).toFixed(1) + '" height="' + (yB - yT).toFixed(1) + '" fill="var(--well)" stroke="var(--ink)" stroke-width="1.8"/>';
    // Diagonals
    plan += '<path d="M' + xL.toFixed(1) + " " + yT.toFixed(1) + "L" + xR.toFixed(1) + " " + yB.toFixed(1) + "M" + xR.toFixed(1) + " " + yT.toFixed(1) + "L" + xL.toFixed(1) + " " + yB.toFixed(1) + '" stroke="var(--faint)" stroke-width=".9" stroke-dasharray="3 3"/>';
    // Envelope inscribed rectangle
    plan += '<rect x="' + eL.toFixed(1) + '" y="' + eT.toFixed(1) + '" width="' + (eR - eL).toFixed(1) + '" height="' + (eB - eT).toFixed(1) + '" fill="color-mix(in srgb,var(--sp-blue) 12%,transparent)" stroke="var(--sp-blue)" stroke-width="1.5" stroke-dasharray="5 3"/>';
    // Gimbal pivot crosshair
    plan += '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="var(--sp-blue)"/><path d="M' + (cx - 10) + " " + cy + "h20M" + cx + " " + (cy - 10) + 'v20" stroke="var(--sp-blue)" stroke-width="1"/>';
    // Protrusions
    for (const pr of sec.protrusions) {
      const px = pr.wall === "left" ? xL : pr.wall === "right" ? xR - pr.mm * k : cx - 18;
      const py = pr.wall === "rear" ? yT : pr.wall === "door" ? yB - pr.mm * k : cy - 18;
      const pw = pr.wall === "left" || pr.wall === "right" ? Math.max(8, pr.mm * k) : 36;
      const ph = pr.wall === "rear" || pr.wall === "door" ? Math.max(8, pr.mm * k) : 36;
      plan += '<rect x="' + px.toFixed(1) + '" y="' + py.toFixed(1) + '" width="' + pw.toFixed(1) + '" height="' + ph.toFixed(1) + '" fill="#c0392b" fill-opacity=".85"/>';
      const lx = pr.wall === "left" ? px + pw + 5 : pr.wall === "right" ? px - 5 : cx;
      const ly = pr.wall === "door" ? py - 5 : pr.wall === "rear" ? py + ph + 13 : py + 13;
      const anc = pr.wall === "left" ? "start" : pr.wall === "right" ? "end" : "middle";
      plan += '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + anc + '" font-family="var(--mono)" font-size="10.5" fill="#c0392b">+' + pr.mm + ' mm</text>';
    }
    // Wall labels
    plan += '<g font-family="var(--mono)" font-size="11" fill="var(--text-2)" text-anchor="middle">' +
      '<text x="' + cx + '" y="' + (yT - 10) + '">REAR ' + w.rear + ' mm</text>' +
      '<text x="' + cx + '" y="' + (yB + 17) + '">DOOR ' + w.door + ' mm</text>' +
      '<text x="' + (xL - 8) + '" y="' + (cy + 4) + '" text-anchor="end">L ' + w.left + '</text>' +
      '<text x="' + (xR + 8) + '" y="' + (cy + 4) + '" text-anchor="start">R ' + w.right + '</text></g>';
    $("#shf-plan").innerHTML = plan;

    // Deviation SVG: heights along X, deviation -40..+40 mm along Y
    const L = 44, R = 342, T = 16, B = 158, midY = (T + B) / 2, ky = (B - T) / 80;
    const X = (i) => L + (i / (sum.stations.length - 1)) * (R - L);
    const Y = (mm) => midY - Math.max(-38, Math.min(38, mm)) * ky;
    let dev = '<rect x="' + L + '" y="' + Y(25).toFixed(1) + '" width="' + (R - L) + '" height="' + (Y(-25) - Y(25)).toFixed(1) + '" fill="color-mix(in srgb,var(--accent) 8%,transparent)"/>';
    dev += '<path d="M' + L + " " + Y(25).toFixed(1) + "H" + R + "M" + L + " " + Y(-25).toFixed(1) + "H" + R + '" stroke="var(--faint)" stroke-dasharray="4 3" stroke-width="1"/>';
    dev += '<path d="M' + L + " " + midY.toFixed(1) + "H" + R + '" stroke="var(--rule)" stroke-width="1"/>';
    const colors = { rear: "var(--ink)", left: "#c0392b", door: "var(--sp-blue)", right: "var(--accent)" };
    for (const wl of SHF.WALL_ORDER) {
      const pts = sum.deviations[wl];
      const dStr = pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p.dev_mm).toFixed(1)).join("");
      dev += '<path d="' + dStr + '" fill="none" stroke="' + colors[wl] + '" stroke-width="1.8"/>';
      pts.forEach((p, i) => {
        const over = Math.abs(p.dev_mm) > SHF.WALL_DEV_REF_MM;
        dev += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.dev_mm).toFixed(1) + '" r="' + (i === selIdx ? 4.2 : 2.8) + '" fill="' + (over ? "#c0392b" : colors[wl]) + '"/>';
      });
    }
    dev += '<g font-family="var(--mono)" font-size="10" fill="var(--muted)">' +
      '<text x="' + (L - 6) + '" y="' + (Y(25) + 3).toFixed(1) + '" text-anchor="end">+25</text>' +
      '<text x="' + (L - 6) + '" y="' + (midY + 3).toFixed(1) + '" text-anchor="end">0</text>' +
      '<text x="' + (L - 6) + '" y="' + (Y(-25) + 3).toFixed(1) + '" text-anchor="end">-25</text>';
    sum.stations.forEach((s, i) => { dev += '<text x="' + X(i).toFixed(1) + '" y="177" text-anchor="middle">' + s.height_m.toFixed(0) + ' m</text>'; });
    dev += "</g>";
    $("#shf-dev").innerHTML = dev;

    // Metrics
    const worstDev = Math.max(...SHF.WALL_ORDER.map((wl) => Math.abs(sum.deviations[wl][selIdx].dev_mm)));
    $("#shf-metrics").innerHTML =
      "<dt>Clear width × depth</dt><dd>" + sec.width_mm + " × " + sec.depth_mm + " mm</dd>" +
      "<dt>Diagonal span</dt><dd>" + Math.round(sec.diag_mm) + " mm</dd>" +
      "<dt>Peak wall dev</dt><dd" + (worstDev > 25 ? ' class="bad"' : ' class="ok"') + ">" + (worstDev > 25 ? ">" : "≤") + " 25 mm (" + worstDev + " mm)</dd>" +
      "<dt>Protrusions (&gt;50 mm)</dt><dd" + (sec.protrusions.length ? ' class="bad"' : "") + ">" + (sec.protrusions.length ? sec.protrusions.map((p) => p.wall + " +" + p.mm + " mm").join(", ") : "none") + "</dd>";

    // Height fix
    const fState = fault === "move" ? { cart_b_moved: true } : fault === "drift" ? { laser_drift_m: 0.018 } : fault === "age" ? { age_s: 320 } : { age_s: 12 };
    const val = SHF.heightFixValidity(FIX_META[fixSource], fState);
    const box = $("#shf-fix-msg");
    box.className = "fix-msg" + (val.valid ? "" : " bad");
    box.textContent = val.valid
      ? "Valid (" + FIX_META[fixSource].label + "): " + FIX_META[fixSource].formula + " — sweep armed"
      : "Blocked: " + val.reason;

    $("#shf-env").innerHTML =
      "<dt>Min width</dt><dd>" + env.width_mm + " mm</dd>" +
      "<dt>Min depth</dt><dd>" + env.depth_mm + " mm</dd>" +
      "<dt>Stations</dt><dd>" + sum.stations.length + " sweeps</dd>" +
      "<dt>Ref band</dt><dd>±25 mm</dd>";
  };

  $("#shf-tabs").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-idx]");
    if (!b) return;
    selIdx = +b.dataset.idx;
    render();
  });
  $("#shf-rot").addEventListener("click", () => {
    stations[selIdx].rotation = ((stations[selIdx].rotation || 0) + 1) % 4;
    render();
  });
  root.querySelectorAll("[data-fix]").forEach((b) => b.addEventListener("click", () => {
    fixSource = b.dataset.fix;
    root.querySelectorAll("[data-fix]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  }));
  root.querySelectorAll("[data-fault]").forEach((b) => b.addEventListener("click", () => {
    fault = b.dataset.fault;
    render();
  }));
  render();
}
}
`;

export const shaftScript = [shaftCoreScript, shaftUiJs];
