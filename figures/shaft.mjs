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
.shf{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:stretch;--shf-bad:#c0392b}
@media (prefers-color-scheme: dark){.shf{--shf-bad:#ff6b6b}}
.shf>div{min-width:0}
.shf .col{display:flex;flex-direction:column;gap:12px}
.shf .lbl{display:flex;justify-content:space-between;gap:8px;font:10.5px/1.5 var(--mono);color:var(--muted);margin:0 0 6px}
.shf .lbl b{font-weight:400;color:var(--text-2)}
.shf svg{display:block;width:100%;height:auto;border-radius:8px;background:var(--card);box-shadow:0 0 0 1px var(--rule)}
.shf .panel-wrap{display:flex;flex-direction:column}
.shf .panel{flex:1;background:var(--card);border-radius:8px;box-shadow:0 0 0 1px var(--rule);display:flex;flex-direction:column;overflow:hidden}
.shf .p-sec{padding:10px 12px;border-bottom:1px solid var(--rule)}
.shf .p-sec:last-child{border-bottom:0}
.shf .st-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;padding:2px;border-radius:7px;background:var(--well)}
.shf .st-tabs button{appearance:none;border:0;border-radius:5px;padding:4px 3px;background:none;color:var(--text-2);font:11px/1.3 var(--sans);cursor:pointer;text-align:center;white-space:nowrap}
.shf .st-tabs button:hover{color:var(--ink)}
.shf .st-tabs button[aria-selected="true"]{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.shf .st-rot{display:flex;align-items:center;justify-content:space-between;gap:8px;font:12px/1.4 var(--sans);color:var(--text-2)}
.shf .st-rot span{font-family:var(--mono);font-size:11px;color:var(--ink);font-variant-numeric:tabular-nums}
.shf .st-rot button{appearance:none;border:0;border-radius:6px;padding:3px 9px;background:var(--well);color:var(--ink);font:11.5px/1.35 var(--sans);cursor:pointer;box-shadow:0 0 0 1px var(--rule)}
.shf .st-rot button:hover{background:var(--card)}
.shf .kv-wrap{flex:1;display:flex;align-items:center}
.shf .kv{width:100%;display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 10px;margin:0;font:11.5px/1.45 var(--mono)}
.shf .kv dt{font-family:var(--sans);color:var(--muted);white-space:nowrap}
.shf .kv dd{margin:0;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
.shf .kv dd.bad{color:var(--shf-bad)}
.shf .kv dd.ok{color:var(--accent)}
.shf .fix-box{display:grid;gap:8px}
.shf .fix-hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.shf .fix-hd h6{margin:0;font:600 11px/1.3 var(--caps);letter-spacing:.06em;color:var(--muted)}
.shf .fix-hd span{font:10px/1.3 var(--mono);color:var(--faint)}
.shf .fix-btns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;padding:2px;border-radius:7px;background:var(--well)}
.shf .fix-btns button{appearance:none;border:0;border-radius:5px;padding:4px 4px;background:none;color:var(--text-2);font:11.5px/1.3 var(--sans);cursor:pointer;white-space:nowrap}
.shf .fix-btns button:hover{color:var(--ink)}
.shf .fix-btns button[aria-pressed="true"]{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.shf .fix-msg{font:11px/1.45 var(--mono);padding:5px 8px;border-radius:5px;background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.shf .fix-msg.bad{background:color-mix(in srgb,var(--shf-bad) 10%,transparent);color:var(--shf-bad)}
.shf .side{top:22px}
.shf .side label.chk{display:grid;grid-template-columns:14px minmax(0,1fr);gap:7px;align-items:start;margin-top:6px;line-height:1.38;cursor:pointer}
.shf .side label.chk input{accent-color:var(--accent);margin:2px 0 0}
@media (max-width:760px){
  .shf{grid-template-columns:minmax(0,1fr);gap:14px}
  .shf .side dl.s-read{grid-template-columns:auto minmax(0,1fr) auto minmax(0,1fr);gap:0 8px;font-size:10.5px}
}
@media (max-width:520px){.shf .side dl.s-read{grid-template-columns:auto minmax(0,1fr)}}
`;

export const shaftMarkup = `
<div class="shf" id="sp-shaft">
  <div class="col">
    <div><p class="lbl"><b>Station plan</b><span>dashed: full-height envelope</span></p><svg id="shf-plan" viewBox="0 0 360 300" role="img" aria-label="Shaft cross-section plan view with four walls and full-height inscribed clearance envelope"></svg></div>
    <div><p class="lbl"><b>Wall deviation</b><span>vs lowest · ±25 mm</span></p><svg id="shf-dev" viewBox="0 0 360 176" role="img" aria-label="Wall deviation across station heights relative to lowest station"></svg></div>
  </div>
  <div class="panel-wrap">
    <p class="lbl"><b>Station &amp; height fix</b><span id="shf-st-lbl">S3 · 14.0 m</span></p>
    <div class="panel">
      <div class="p-sec"><div class="st-tabs" role="tablist" aria-label="Shaft stations" id="shf-tabs"></div></div>
      <div class="p-sec st-rot"><span id="shf-rot-lbl">Rotation 0° CCW</span><button type="button" id="shf-rot">Rotate 90°</button></div>
      <div class="p-sec kv-wrap"><dl class="kv" id="shf-metrics"></dl></div>
      <div class="p-sec fix-box">
        <div class="fix-hd"><h6>Height fix</h6><span>cart_height.py</span></div>
        <div class="fix-btns" role="group" aria-label="Height fix method">
          <button type="button" data-fix="marker" aria-pressed="true">Cart A</button>
          <button type="button" data-fix="pit" aria-pressed="false">Pit floor</button>
          <button type="button" data-fix="top" aria-pressed="false">Top slab</button>
        </div>
        <div class="fix-msg" id="shf-fix-msg"></div>
      </div>
    </div>
  </div>
  <div class="side">
    <p class="s-hint">Select a station or toggle height-fix faults</p>
    <div class="s-group"><span>Height-fix faults</span>
      <label class="chk"><input type="checkbox" data-fault="move"> Cart B moved (CAS)</label>
      <label class="chk"><input type="checkbox" data-fault="drift"> Cart A drifts 18 mm</label>
      <label class="chk"><input type="checkbox" data-fault="age"> Fix age 320 s (&gt; 300 s)</label>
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
  let selIdx = 2;
  let fixSource = "marker";
  const faults = { move: false, drift: false, age: false };
  const FIX_META = {
    marker: { source: "marker", label: "Cart A ID 7", formula: "14.00 m" },
    pit: { source: "pit", label: "Pit floor", formula: "2.00 m" },
    top: { source: "top", label: "Top slab", formula: "20.00 m" },
  };
  const render = () => {
    const sum = SHF.summarizeShaft(stations);
    const cur = sum.stations[selIdx];
    const sec = cur.sec;
    const env = sum.envelope;
    $("#shf-st-lbl").textContent = cur.id + " · " + cur.height_m.toFixed(1) + " m";
    $("#shf-tabs").innerHTML = sum.stations.map((s, i) =>
      '<button type="button" role="tab" data-idx="' + i + '" aria-selected="' + (i === selIdx) + '">' + s.id + " " + s.height_m.toFixed(0) + " m</button>"
    ).join("");
    $("#shf-rot-lbl").textContent = "Wall rotation · " + ((cur.rotation || 0) * 90) + "°";

    // Plan SVG: generous margins so wall labels and protrusion callouts never collide
    const cx = 180, cy = 148, k = 0.084;
    const w = sec.walls;
    const xL = cx - w.left * k, xR = cx + w.right * k, yT = cy - w.rear * k, yB = cy + w.door * k;
    const eL = cx - env.left * k, eR = cx + env.right * k, eT = cy - env.rear * k, eB = cy + env.door * k;
    let plan = '<rect x="' + xL.toFixed(1) + '" y="' + yT.toFixed(1) + '" width="' + (xR - xL).toFixed(1) + '" height="' + (yB - yT).toFixed(1) + '" fill="var(--well)" stroke="var(--ink)" stroke-width="1.6"/>';
    plan += '<path d="M' + xL.toFixed(1) + " " + yT.toFixed(1) + "L" + xR.toFixed(1) + " " + yB.toFixed(1) + "M" + xR.toFixed(1) + " " + yT.toFixed(1) + "L" + xL.toFixed(1) + " " + yB.toFixed(1) + '" stroke="var(--faint)" stroke-width=".8" stroke-dasharray="3 3"/>';
    plan += '<rect x="' + eL.toFixed(1) + '" y="' + eT.toFixed(1) + '" width="' + (eR - eL).toFixed(1) + '" height="' + (eB - eT).toFixed(1) + '" fill="color-mix(in srgb,var(--sp-blue) 12%,transparent)" stroke="var(--sp-blue)" stroke-width="1.4" stroke-dasharray="5 3"/>';
    plan += '<circle cx="' + cx + '" cy="' + cy + '" r="3.5" fill="var(--sp-blue)"/><path d="M' + (cx - 9) + " " + cy + "h18M" + cx + " " + (cy - 9) + 'v18" stroke="var(--sp-blue)" stroke-width="1"/>';
    for (const pr of sec.protrusions) {
      const px = pr.wall === "left" ? xL : pr.wall === "right" ? xR - pr.mm * k : cx - 16;
      const py = pr.wall === "rear" ? yT : pr.wall === "door" ? yB - pr.mm * k : cy - 16;
      const pw = pr.wall === "left" || pr.wall === "right" ? Math.max(7, pr.mm * k) : 32;
      const ph = pr.wall === "rear" || pr.wall === "door" ? Math.max(7, pr.mm * k) : 32;
      plan += '<rect x="' + px.toFixed(1) + '" y="' + py.toFixed(1) + '" width="' + pw.toFixed(1) + '" height="' + ph.toFixed(1) + '" fill="var(--shf-bad)" fill-opacity=".85"/>';
      const lx = pr.wall === "left" ? px + pw + 5 : pr.wall === "right" ? px - 5 : cx;
      const ly = pr.wall === "door" ? py - 6 : pr.wall === "rear" ? py + ph + 13 : py + 13;
      const anc = pr.wall === "left" ? "start" : pr.wall === "right" ? "end" : "middle";
      plan += '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + anc + '" font-family="var(--mono)" font-size="10" fill="var(--shf-bad)">+' + pr.mm + ' mm</text>';
    }
    plan += '<g font-family="var(--mono)" font-size="10.5" fill="var(--text-2)" text-anchor="middle">' +
      '<text x="' + cx + '" y="' + (yT - 10) + '">REAR ' + w.rear + ' mm</text>' +
      '<text x="' + cx + '" y="' + (yB + 17) + '">DOOR ' + w.door + ' mm</text>' +
      '<text x="' + (xL - 8) + '" y="' + (cy + 3.5) + '" text-anchor="end">L ' + w.left + '</text>' +
      '<text x="' + (xR + 8) + '" y="' + (cy + 3.5) + '" text-anchor="start">R ' + w.right + '</text></g>';
    plan += '<text x="180" y="286" text-anchor="middle" font-family="var(--mono)" font-size="9.5" fill="var(--muted)">pivot center · solid station · dashed envelope</text>';
    $("#shf-plan").innerHTML = plan;

    // Deviation SVG: heights along X, deviation -40..+40 mm along Y
    const L = 46, R = 338, T = 26, B = 148, midY = (T + B) / 2, ky = (B - T) / 80;
    const X = (i) => L + (i / (sum.stations.length - 1)) * (R - L);
    const Y = (mm) => midY - Math.max(-38, Math.min(38, mm)) * ky;
    let dev = '<rect x="' + L + '" y="' + Y(25).toFixed(1) + '" width="' + (R - L) + '" height="' + (Y(-25) - Y(25)).toFixed(1) + '" fill="color-mix(in srgb,var(--accent) 8%,transparent)"/>';
    dev += '<path d="M' + L + " " + Y(25).toFixed(1) + "H" + R + "M" + L + " " + Y(-25).toFixed(1) + "H" + R + '" stroke="var(--faint)" stroke-dasharray="4 3" stroke-width="1"/>';
    dev += '<path d="M' + L + " " + midY.toFixed(1) + "H" + R + '" stroke="var(--rule)" stroke-width="1"/>';
    dev += '<path d="M' + X(selIdx).toFixed(1) + " " + T + "V" + B + '" stroke="var(--faint)" stroke-width="1"/>';
    const colors = { rear: "var(--ink)", left: "var(--shf-bad)", door: "var(--sp-blue)", right: "var(--accent)" };
    for (const wl of SHF.WALL_ORDER) {
      const pts = sum.deviations[wl];
      const dStr = pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p.dev_mm).toFixed(1)).join("");
      dev += '<path d="' + dStr + '" fill="none" stroke="' + colors[wl] + '" stroke-width="1.6"/>';
      pts.forEach((p, i) => {
        const over = Math.abs(p.dev_mm) > SHF.WALL_DEV_REF_MM;
        dev += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.dev_mm).toFixed(1) + '" r="' + (i === selIdx ? 3.8 : 2.5) + '" fill="' + (over ? "var(--shf-bad)" : colors[wl]) + '"/>';
      });
    }
    dev += '<g font-family="var(--mono)" font-size="9.5" fill="var(--muted)">' +
      '<text x="' + (L - 6) + '" y="' + (Y(25) + 3).toFixed(1) + '" text-anchor="end">+25</text>' +
      '<text x="' + (L - 6) + '" y="' + (midY + 3).toFixed(1) + '" text-anchor="end">0</text>' +
      '<text x="' + (L - 6) + '" y="' + (Y(-25) + 3).toFixed(1) + '" text-anchor="end">-25</text>' +
      '<text x="' + L + '" y="14" text-anchor="start">mm</text>';
    const leg = [["rear", "Rear"], ["left", "Left"], ["door", "Door"], ["right", "Right"]];
    leg.forEach(([k, nm], i) => {
      const lx = 152 + i * 48;
      dev += '<circle cx="' + lx + '" cy="11" r="2.6" fill="' + colors[k] + '"/><text x="' + (lx + 6) + '" y="14">' + nm + '</text>';
    });
    sum.stations.forEach((s, i) => {
      dev += '<text x="' + X(i).toFixed(1) + '" y="166" text-anchor="middle"' + (i === selIdx ? ' fill="var(--ink)" font-weight="700"' : "") + ">" + s.height_m.toFixed(0) + " m</text>";
    });
    dev += "</g>";
    $("#shf-dev").innerHTML = dev;

    // Metrics
    const worstDev = Math.max(...SHF.WALL_ORDER.map((wl) => Math.abs(sum.deviations[wl][selIdx].dev_mm)));
    $("#shf-metrics").innerHTML =
      "<dt>Section W × D</dt><dd>" + sec.width_mm + " × " + sec.depth_mm + " mm</dd>" +
      "<dt>Diagonal span</dt><dd>" + Math.round(sec.diag_mm) + " mm</dd>" +
      "<dt>Peak wall dev</dt><dd" + (worstDev > 25 ? ' class="bad"' : ' class="ok"') + ">" + worstDev + " mm (" + (worstDev > 25 ? "> 25" : "≤ 25") + ")</dd>" +
      "<dt>Protrusion</dt><dd" + (sec.protrusions.length ? ' class="bad"' : "") + ">" + (sec.protrusions.length ? sec.protrusions.map((p) => p.wall + " +" + p.mm + " mm").join(", ") : "none") + "</dd>";

    // Height fix
    const fState = {
      cart_b_moved: faults.move,
      laser_drift_m: faults.drift ? 0.018 : 0,
      age_s: faults.age ? 320 : 12,
    };
    const val = SHF.heightFixValidity(FIX_META[fixSource], fState);
    const box = $("#shf-fix-msg");
    box.className = "fix-msg" + (val.valid ? "" : " bad");
    box.title = val.valid ? FIX_META[fixSource].label + " · " + FIX_META[fixSource].formula : val.reason;
    box.textContent = val.valid
      ? "Valid · " + FIX_META[fixSource].label + " (" + FIX_META[fixSource].formula + ")"
      : "Blocked · " + (faults.move ? "Cart B moved (CAS)" : faults.age ? "expired (320 s > 300 s)" : "laser drift 18 mm (> 10 mm)");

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
  root.querySelectorAll("[data-fault]").forEach((inp) => inp.addEventListener("change", () => {
    faults[inp.dataset.fault] = inp.checked;
    render();
  }));
  render();
}
}
`;

export const shaftScript = [shaftCoreScript, shaftUiJs];
