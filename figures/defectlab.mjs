// Interactive Defect Screening & Temporal Smoothing Playground.
// Direct JS port of DefectDetector._to_probs, _classify, exponential temporal smoothing,
// and wide_frame_crops (argmin P(normal)) from rail_measure/spatial/defect_detection.py.

export const DEFECT_CLASSES = [
  { code: "normal", label: "No visible defect", count: 103 },
  { code: "clearance_engagement", label: "Spacing or engagement", count: 8 },
  { code: "deformation_crack_aging", label: "Deformation, cracks, aging", count: 12 },
  { code: "missing_loose_part", label: "Missing or loose part", count: 10 },
  { code: "oil_dirt", label: "Oil, dirt, foreign object", count: 24 },
  { code: "rust_corrosion", label: "Rust", count: 35 },
  { code: "wear", label: "Wear", count: 9 },
  { code: "wire_rope_damage", label: "Wire-rope damage", count: 22 },
];

/** Normalize probability vector cleanly onto the simplex (DefectDetector._normalize_probs). */
export function normalizeProbs(raw) {
  const arr = raw.map((v) => (Number.isFinite(v) ? Math.max(0, v) : 0));
  const sum = arr.reduce((a, b) => a + b, 0);
  if (sum <= 0) return arr.map(() => 1 / arr.length);
  return arr.map((v) => v / sum);
}

/** Exact port of DefectDetector._classify(probs) with anomaly_threshold & confidence_threshold. */
export function classifyDefect(probsRaw, { anomaly_threshold = 0.5, confidence_threshold = 0.5 } = {}) {
  const probs = normalizeProbs(probsRaw);
  const pNormal = probs[0];
  const anomaly = Math.max(0, Math.min(1, 1 - pNormal));
  const abnormal = anomaly >= anomaly_threshold;
  const ranked = DEFECT_CLASSES.slice(1)
    .map((c, idx) => ({ code: c.code, label: c.label, confidence: probs[idx + 1] }))
    .sort((a, b) => b.confidence - a.confidence);
  const top = ranked[0];
  const defectShare = anomaly > 1e-6 ? top.confidence / anomaly : 0;
  const uncertain = abnormal && defectShare < confidence_threshold;
  return {
    verdict: abnormal ? "abnormal" : "normal",
    anomaly_score: anomaly,
    normal_probability: pNormal,
    anomaly_threshold,
    confidence_threshold,
    defect_share: defectShare,
    uncertain,
    top_predictions: ranked.slice(0, 3),
    probs,
  };
}

/** Apply exponential temporal smoothing over a sequence of frame probability vectors. */
export function smoothSequence(frames, alpha = 0.5) {
  const a = Math.max(0, Math.min(0.95, alpha));
  const out = [];
  let prev = null;
  for (const fr of frames) {
    const p = normalizeProbs(fr);
    if (!prev || a <= 0) prev = p;
    else prev = normalizeProbs(p.map((v, i) => a * prev[i] + (1 - a) * v));
    out.push(prev);
  }
  return out;
}

/** Select the most suspicious view (argmin P(normal)) when wide_frame_crops is enabled. */
export function pickWideView(views) {
  let best = views[0];
  for (const v of views) if (v[0] < best[0]) best = v;
  return best;
}

export const DEFECT_PRESETS = {
  normal: {
    name: "Clean guide rail",
    note: "Healthy component. Even a low anomaly score is never a regulatory acceptance verdict.",
    frames: [
      [0.90, 0.01, 0.01, 0.01, 0.02, 0.02, 0.02, 0.01],
      [0.88, 0.01, 0.01, 0.01, 0.03, 0.03, 0.02, 0.01],
      [0.91, 0.01, 0.01, 0.01, 0.02, 0.02, 0.01, 0.01],
      [0.89, 0.01, 0.01, 0.01, 0.03, 0.02, 0.02, 0.01],
      [0.90, 0.01, 0.01, 0.01, 0.02, 0.02, 0.02, 0.01],
      [0.89, 0.01, 0.01, 0.01, 0.03, 0.02, 0.02, 0.01],
    ],
  },
  rust: {
    name: "Confident rust",
    note: "Anomaly score 0.91 exceeds threshold and Rust carries 77% of the anomaly mass (≥ 50%).",
    frames: [
      [0.10, 0.02, 0.04, 0.02, 0.06, 0.70, 0.04, 0.02],
      [0.09, 0.02, 0.04, 0.02, 0.06, 0.71, 0.04, 0.02],
      [0.08, 0.02, 0.04, 0.02, 0.07, 0.71, 0.04, 0.02],
      [0.09, 0.02, 0.04, 0.02, 0.06, 0.71, 0.04, 0.02],
      [0.09, 0.02, 0.04, 0.02, 0.06, 0.71, 0.04, 0.02],
      [0.09, 0.02, 0.04, 0.02, 0.06, 0.71, 0.04, 0.02],
    ],
  },
  ambiguous: {
    name: "Ambiguous (undetermined)",
    note: "Clearly abnormal (1 − P(normal) = 0.82), but probability splits across oil, wear, and rust; top share is 38% < 50%, so the type is flagged undetermined.",
    frames: [
      [0.18, 0.04, 0.05, 0.03, 0.31, 0.16, 0.21, 0.02],
      [0.18, 0.04, 0.05, 0.03, 0.31, 0.16, 0.21, 0.02],
      [0.17, 0.04, 0.06, 0.03, 0.31, 0.16, 0.21, 0.02],
      [0.18, 0.04, 0.05, 0.03, 0.31, 0.16, 0.21, 0.02],
      [0.19, 0.04, 0.05, 0.03, 0.30, 0.16, 0.21, 0.02],
      [0.18, 0.04, 0.05, 0.03, 0.31, 0.16, 0.21, 0.02],
    ],
  },
  flicker: {
    name: "Single-frame flicker",
    note: "Frame 4 hits a glare spike (raw anomaly 0.78). Exponential smoothing (α = 0.50) suppresses the transient; drag α toward 0 to see the raw false alarm.",
    frames: [
      [0.88, 0.01, 0.02, 0.01, 0.03, 0.02, 0.02, 0.01],
      [0.86, 0.02, 0.02, 0.01, 0.03, 0.03, 0.02, 0.01],
      [0.87, 0.01, 0.02, 0.01, 0.03, 0.03, 0.02, 0.01],
      [0.22, 0.04, 0.06, 0.03, 0.48, 0.08, 0.06, 0.03],
      [0.85, 0.02, 0.02, 0.01, 0.04, 0.03, 0.02, 0.01],
      [0.88, 0.01, 0.02, 0.01, 0.03, 0.02, 0.02, 0.01],
    ],
    focusFrame: 3,
  },
  wide: {
    name: "Small edge crack (wide)",
    note: "Whole-frame resize dilutes a crack near the bracket edge (P(normal) = 0.62). Enabling wide_frame_crops checks left/right square crops and keeps argmin P(normal) at 3× compute.",
    frames: [
      [0.62, 0.03, 0.24, 0.02, 0.03, 0.03, 0.02, 0.01],
      [0.62, 0.03, 0.24, 0.02, 0.03, 0.03, 0.02, 0.01],
      [0.62, 0.03, 0.24, 0.02, 0.03, 0.03, 0.02, 0.01],
      [0.62, 0.03, 0.24, 0.02, 0.03, 0.03, 0.02, 0.01],
      [0.62, 0.03, 0.24, 0.02, 0.03, 0.03, 0.02, 0.01],
      [0.62, 0.03, 0.24, 0.02, 0.03, 0.03, 0.02, 0.01],
    ],
    wideCrop: [0.14, 0.03, 0.67, 0.04, 0.03, 0.05, 0.03, 0.01],
  },
};

export const defectLabCss = `
.dfl{display:grid;gap:14px}
.dfl .presets{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border-top:1px solid var(--rule);border-left:1px solid var(--rule)}
.dfl .presets button{appearance:none;border:0;border-right:1px solid var(--rule);border-bottom:1px solid var(--rule);background:none;padding:7px 8px;text-align:left;font:12px/1.35 var(--sans);color:var(--muted);cursor:pointer}
.dfl .presets button:hover{color:var(--ink)}
.dfl .presets button[aria-selected="true"]{background:var(--card);color:var(--ink);box-shadow:inset 0 -2px 0 var(--ink)}
.dfl .grid2{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:16px;align-items:start}
.dfl .card-box{background:var(--card);border-radius:10px;box-shadow:0 0 0 1px var(--rule);padding:12px;display:grid;gap:10px}
.dfl .verdict{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:8px;background:var(--well)}
.dfl .verdict.ok{background:rgba(47,138,87,.12);color:var(--accent)}
.dfl .verdict.warn{background:rgba(183,121,31,.14);color:#b7791f}
.dfl .verdict.bad{background:rgba(192,57,43,.12);color:#c0392b}
.dfl .verdict strong{font:600 14.5px/1.3 var(--sans);display:block}
.dfl .verdict small{font:11px/1.4 var(--mono);opacity:.85}
.dfl .verdict .pct{font:600 22px/1 var(--mono);font-variant-numeric:tabular-nums}
.dfl .bars{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.dfl .bars .row{display:flex;justify-content:space-between;gap:8px;font:12px/1.35 var(--sans);color:var(--text-2);margin-bottom:3px}
.dfl .bars .row span:last-child{font-family:var(--mono);font-size:11.5px;color:var(--ink)}
.dfl .bars .track{height:6px;border-radius:999px;background:var(--well);overflow:hidden}
.dfl .bars .fill{height:100%;border-radius:999px;background:var(--ink);transition:width .2s}
.dfl .bars .fill.bad{background:#c0392b}
.dfl .bars .fill.ok{background:var(--accent)}
.dfl .note-box{font:12.5px/1.5 var(--sans);color:var(--text-2);margin:0}
.dfl svg{display:block;width:100%;height:auto}
.dfl .ctrl{display:grid;gap:8px}
.dfl .ctrl label.rng{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font:12px/1.4 var(--sans);color:var(--text-2)}
.dfl .ctrl label.rng output{font:11.5px var(--mono);color:var(--ink)}
.dfl .ctrl label.rng input{grid-column:1/3;width:100%;accent-color:var(--accent);margin:0}
.dfl .ctrl label.chk{display:flex;align-items:center;gap:6px;font:12px/1.4 var(--sans);color:var(--text-2);cursor:pointer}
.dfl .ctrl label.chk input{accent-color:var(--accent);margin:0}
.dfl .mini-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font:11.5px/1.5 var(--mono);border-top:1px solid var(--rule);padding-top:8px}
.dfl .mini-kv dt{font-family:var(--sans);color:var(--muted)}
.dfl .mini-kv dd{margin:0;text-align:right;color:var(--ink)}
@media (max-width:680px){
  .dfl .presets{grid-template-columns:repeat(2,minmax(0,1fr))}
  .dfl .grid2{grid-template-columns:minmax(0,1fr)}
}
`;

export const defectLabMarkup = `
<div class="dfl" id="dfl">
  <div class="presets" role="tablist" aria-label="Screening scenarios">
    <button type="button" role="tab" data-p="normal" aria-selected="false" tabindex="-1">Clean rail</button>
    <button type="button" role="tab" data-p="rust" aria-selected="false" tabindex="-1">Confident rust</button>
    <button type="button" role="tab" data-p="ambiguous" aria-selected="true" tabindex="0">Undetermined</button>
    <button type="button" role="tab" data-p="flicker" aria-selected="false" tabindex="-1">Glare flicker</button>
    <button type="button" role="tab" data-p="wide" aria-selected="false" tabindex="-1">Wide crop</button>
  </div>
  <div class="grid2">
    <div class="card-box">
      <div class="verdict" id="dfl-verdict"></div>
      <ul class="bars" id="dfl-bars"></ul>
      <svg id="dfl-seq" viewBox="0 0 320 120" role="img" aria-label="Raw versus exponentially smoothed anomaly score across six frames"></svg>
      <p class="note-box" id="dfl-note"></p>
    </div>
    <div class="card-box ctrl">
      <label class="rng">anomaly_threshold <output id="dfl-at-v">0.50</output><input id="dfl-at" type="range" min="0.20" max="0.85" step="0.05" value="0.50"></label>
      <label class="rng">confidence_threshold <output id="dfl-ct-v">0.50</output><input id="dfl-ct" type="range" min="0.25" max="0.85" step="0.05" value="0.50"></label>
      <label class="rng">temporal_smoothing (α) <output id="dfl-sm-v">0.50</output><input id="dfl-sm" type="range" min="0" max="0.90" step="0.05" value="0.50"></label>
      <label class="chk"><input id="dfl-wide" type="checkbox"> wide_frame_crops (3× views, argmin P(normal))</label>
      <dl class="mini-kv" id="dfl-kv"></dl>
    </div>
  </div>
</div>
`;

const defectCoreScript = `
const DFL = (() => {
const DEFECT_CLASSES = ${JSON.stringify(DEFECT_CLASSES)};
const DEFECT_PRESETS = ${JSON.stringify(DEFECT_PRESETS)};
${[normalizeProbs, classifyDefect, smoothSequence, pickWideView].map(String).join("\n")}
return { DEFECT_CLASSES, DEFECT_PRESETS, normalizeProbs, classifyDefect, smoothSequence, pickWideView };
})();
`;

const defectLabJs = `
{
const root = document.querySelector("#dfl");
if (root) {
  const $ = (s) => root.querySelector(s);
  let preset = "ambiguous", at = 0.5, ct = 0.5, alpha = 0.5, wide = false;
  const render = () => {
    const p = DFL.DEFECT_PRESETS[preset];
    const frames = p.frames.map((fr) => (wide && p.wideCrop ? DFL.pickWideView([fr, p.wideCrop]) : fr));
    const sm = DFL.smoothSequence(frames, alpha);
    const idx = p.focusFrame != null ? p.focusFrame : frames.length - 1;
    const rawC = DFL.classifyDefect(frames[idx], { anomaly_threshold: at, confidence_threshold: ct });
    const res = DFL.classifyDefect(sm[idx], { anomaly_threshold: at, confidence_threshold: ct });
    const vBox = $("#dfl-verdict");
    if (res.verdict === "normal") {
      vBox.className = "verdict ok";
      vBox.innerHTML = '<div><strong>Normal (no alarm)</strong><small>1 − P(normal) = ' + res.anomaly_score.toFixed(2) + " &lt; " + at.toFixed(2) + '</small></div><span class="pct">' + Math.round(res.normal_probability * 100) + "%</span>";
    } else if (res.uncertain) {
      vBox.className = "verdict warn";
      vBox.innerHTML = '<div><strong>Abnormal · Type undetermined</strong><small>top share ' + Math.round(res.defect_share * 100) + "% &lt; " + Math.round(ct * 100) + '% · inspector review required</small></div><span class="pct">' + Math.round(res.anomaly_score * 100) + "%</span>";
    } else {
      vBox.className = "verdict bad";
      vBox.innerHTML = '<div><strong>Abnormal · ' + res.top_predictions[0].label + "</strong><small>top share " + Math.round(res.defect_share * 100) + '% of anomaly · verify on site</small></div><span class="pct">' + Math.round(res.anomaly_score * 100) + "%</span>";
    }
    $("#dfl-bars").innerHTML = res.top_predictions.map((item, i) => {
      const pct = Math.round(item.confidence * 100);
      const cls = res.verdict === "normal" ? "ok" : i === 0 && !res.uncertain ? "bad" : "";
      return '<li><div class="row"><span>' + item.label + "</span><span>" + pct + '%</span></div><div class="track"><div class="fill ' + cls + '" style="width:' + pct + '%"></div></div></li>';
    }).join("");

    // 6-frame anomaly score chart: dashed raw vs solid smoothed
    const L = 32, R = 308, T = 14, B = 96;
    const X = (i) => L + (i / (frames.length - 1)) * (R - L);
    const Y = (v) => T + (1 - v) * (B - T);
    const rawPts = frames.map((fr, i) => [X(i), Y(1 - fr[0])]);
    const smPts = sm.map((fr, i) => [X(i), Y(1 - fr[0])]);
    const path = (pts) => pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("");
    let svg = '<path d="M' + L + " " + Y(at).toFixed(1) + "H" + R + '" stroke="#c0392b" stroke-dasharray="4 3" stroke-width="1.2"/>';
    svg += '<path d="' + path(rawPts) + '" fill="none" stroke="var(--faint)" stroke-dasharray="3 3" stroke-width="1.4"/>';
    svg += '<path d="' + path(smPts) + '" fill="none" stroke="var(--ink)" stroke-width="2"/>';
    smPts.forEach((q, i) => {
      const over = 1 - sm[i][0] >= at;
      svg += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + (i === idx ? 4.2 : 2.8) + '" fill="' + (over ? "#c0392b" : "var(--accent)") + '"/>';
    });
    svg += '<g font-family="var(--mono)" font-size="9.5" fill="var(--muted)">' +
      '<text x="' + (L - 4) + '" y="' + (Y(1) + 3).toFixed(1) + '" text-anchor="end">1.0</text>' +
      '<text x="' + (L - 4) + '" y="' + (Y(at) + 3).toFixed(1) + '" text-anchor="end" fill="#c0392b">' + at.toFixed(2) + '</text>' +
      '<text x="' + (L - 4) + '" y="' + (Y(0) + 3).toFixed(1) + '" text-anchor="end">0.0</text>' +
      '<text x="' + L + '" y="113">frame 1</text><text x="' + R + '" y="113" text-anchor="end">frame 6 · solid smoothed / dashed raw</text></g>';
    $("#dfl-seq").innerHTML = svg;
    $("#dfl-note").textContent = p.note;
    $("#dfl-kv").innerHTML =
      "<dt>Raw anomaly</dt><dd>" + rawC.anomaly_score.toFixed(2) + "</dd>" +
      "<dt>Smoothed anomaly</dt><dd>" + res.anomaly_score.toFixed(2) + "</dd>" +
      "<dt>P(normal)</dt><dd>" + res.normal_probability.toFixed(2) + "</dd>" +
      "<dt>Top defect share</dt><dd>" + Math.round(res.defect_share * 100) + "%</dd>" +
      "<dt>Views evaluated</dt><dd>" + (wide ? "3 (full + L/R)" : "1 (full 224²)") + "</dd>";
  };
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const sel = (b, focus) => {
    for (const t of tabs) { const on = t === b; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    if (focus) b.focus();
    preset = b.dataset.p;
    if (preset === "wide") { wide = true; $("#dfl-wide").checked = true; }
    render();
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => sel(b, false));
    b.addEventListener("keydown", (ev) => {
      const s = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      if (s) { ev.preventDefault(); sel(tabs[(i + s + tabs.length) % tabs.length], true); }
    });
  });
  $("#dfl-at").addEventListener("input", (ev) => { at = +ev.target.value; $("#dfl-at-v").textContent = at.toFixed(2); render(); });
  $("#dfl-ct").addEventListener("input", (ev) => { ct = +ev.target.value; $("#dfl-ct-v").textContent = ct.toFixed(2); render(); });
  $("#dfl-sm").addEventListener("input", (ev) => { alpha = +ev.target.value; $("#dfl-sm-v").textContent = alpha.toFixed(2); render(); });
  $("#dfl-wide").addEventListener("change", (ev) => { wide = ev.target.checked; render(); });
  render();
}
}
`;

export const defectLabScript = [defectCoreScript, defectLabJs];
