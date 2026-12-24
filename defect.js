
const DFL = (() => {
const DEFECT_CLASSES = [{"code":"normal","label":"No visible defect","count":103},{"code":"clearance_engagement","label":"Spacing or engagement","count":8},{"code":"deformation_crack_aging","label":"Deformation, cracks, aging","count":12},{"code":"missing_loose_part","label":"Missing or loose part","count":10},{"code":"oil_dirt","label":"Oil, dirt, foreign object","count":24},{"code":"rust_corrosion","label":"Rust","count":35},{"code":"wear","label":"Wear","count":9},{"code":"wire_rope_damage","label":"Wire-rope damage","count":22}];
const DEFECT_PRESETS = {"normal":{"name":"Clean guide rail","note":"Healthy component. Even a low anomaly score is never a regulatory acceptance verdict.","frames":[[0.9,0.01,0.01,0.01,0.02,0.02,0.02,0.01],[0.88,0.01,0.01,0.01,0.03,0.03,0.02,0.01],[0.91,0.01,0.01,0.01,0.02,0.02,0.01,0.01],[0.89,0.01,0.01,0.01,0.03,0.02,0.02,0.01],[0.9,0.01,0.01,0.01,0.02,0.02,0.02,0.01],[0.89,0.01,0.01,0.01,0.03,0.02,0.02,0.01]]},"rust":{"name":"Confident rust","note":"Anomaly score 0.91 exceeds threshold and Rust carries 77% of the anomaly mass (≥ 50%).","frames":[[0.1,0.02,0.04,0.02,0.06,0.7,0.04,0.02],[0.09,0.02,0.04,0.02,0.06,0.71,0.04,0.02],[0.08,0.02,0.04,0.02,0.07,0.71,0.04,0.02],[0.09,0.02,0.04,0.02,0.06,0.71,0.04,0.02],[0.09,0.02,0.04,0.02,0.06,0.71,0.04,0.02],[0.09,0.02,0.04,0.02,0.06,0.71,0.04,0.02]]},"ambiguous":{"name":"Ambiguous (undetermined)","note":"Abnormal (1 − P(normal) = 0.82), but mass splits across oil, wear, and rust (38% top share < 50%).","frames":[[0.18,0.04,0.05,0.03,0.31,0.16,0.21,0.02],[0.18,0.04,0.05,0.03,0.31,0.16,0.21,0.02],[0.17,0.04,0.06,0.03,0.31,0.16,0.21,0.02],[0.18,0.04,0.05,0.03,0.31,0.16,0.21,0.02],[0.19,0.04,0.05,0.03,0.3,0.16,0.21,0.02],[0.18,0.04,0.05,0.03,0.31,0.16,0.21,0.02]]},"flicker":{"name":"Single-frame flicker","note":"Frame 4 hits a glare spike (raw 0.78). Smoothing (α = 0.50) suppresses it; drag α toward 0 for raw.","frames":[[0.88,0.01,0.02,0.01,0.03,0.02,0.02,0.01],[0.86,0.02,0.02,0.01,0.03,0.03,0.02,0.01],[0.87,0.01,0.02,0.01,0.03,0.03,0.02,0.01],[0.22,0.04,0.06,0.03,0.48,0.08,0.06,0.03],[0.85,0.02,0.02,0.01,0.04,0.03,0.02,0.01],[0.88,0.01,0.02,0.01,0.03,0.02,0.02,0.01]],"focusFrame":3},"wide":{"name":"Small edge crack (wide)","note":"Full-frame resize dilutes an edge crack (P(normal) = 0.62); wide_frame_crops keeps argmin P(normal) at 3× cost.","frames":[[0.62,0.03,0.24,0.02,0.03,0.03,0.02,0.01],[0.62,0.03,0.24,0.02,0.03,0.03,0.02,0.01],[0.62,0.03,0.24,0.02,0.03,0.03,0.02,0.01],[0.62,0.03,0.24,0.02,0.03,0.03,0.02,0.01],[0.62,0.03,0.24,0.02,0.03,0.03,0.02,0.01],[0.62,0.03,0.24,0.02,0.03,0.03,0.02,0.01]],"wideCrop":[0.14,0.03,0.67,0.04,0.03,0.05,0.03,0.01]}};
function normalizeProbs(raw) {
  const arr = raw.map((v) => (Number.isFinite(v) ? Math.max(0, v) : 0));
  const sum = arr.reduce((a, b) => a + b, 0);
  if (sum <= 0) return arr.map(() => 1 / arr.length);
  return arr.map((v) => v / sum);
}
function classifyDefect(probsRaw, { anomaly_threshold = 0.5, confidence_threshold = 0.5 } = {}) {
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
function smoothSequence(frames, alpha = 0.5) {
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
function pickWideView(views) {
  let best = views[0];
  for (const v of views) if (v[0] < best[0]) best = v;
  return best;
}
return { DEFECT_CLASSES, DEFECT_PRESETS, normalizeProbs, classifyDefect, smoothSequence, pickWideView };
})();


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
      vBox.innerHTML = '<div class="v-main"><span class="v-tag"><i class="v-dot" aria-hidden="true"></i>Normal · no alarm</span><small>1 − P(normal) = ' + res.anomaly_score.toFixed(2) + " &lt; " + at.toFixed(2) + '</small></div><div class="v-num"><span class="pct">' + Math.round(res.normal_probability * 100) + '%</span><span class="v-sub">P(normal)</span></div>';
    } else if (res.uncertain) {
      vBox.className = "verdict warn";
      vBox.innerHTML = '<div class="v-main"><span class="v-tag"><i class="v-dot" aria-hidden="true"></i>Abnormal · Type undetermined</span><small>top share ' + Math.round(res.defect_share * 100) + "% &lt; " + Math.round(ct * 100) + '% · inspector review required</small></div><div class="v-num"><span class="pct">' + Math.round(res.anomaly_score * 100) + '%</span><span class="v-sub">anomaly</span></div>';
    } else {
      vBox.className = "verdict bad";
      vBox.innerHTML = '<div class="v-main"><span class="v-tag"><i class="v-dot" aria-hidden="true"></i>Abnormal · ' + res.top_predictions[0].label + '</span><small>top share ' + Math.round(res.defect_share * 100) + '% of anomaly · verify on site</small></div><div class="v-num"><span class="pct">' + Math.round(res.anomaly_score * 100) + '%</span><span class="v-sub">anomaly</span></div>';
    }
    $("#dfl-bars").innerHTML = res.top_predictions.map((item, i) => {
      const pct = Math.round(item.confidence * 100);
      const cls = res.verdict === "normal" ? "ok" : i === 0 ? (res.uncertain ? "warn" : "bad") : "";
      return '<li><div class="row"><span>' + item.label + "</span><span>" + pct + '%</span></div><div class="track"><div class="fill ' + cls + '" style="width:' + pct + '%"></div></div></li>';
    }).join("");

    // 6-frame anomaly score chart across full card width
    const L = 36, R = 504, T = 14, B = 114;
    const X = (i) => L + (i / (frames.length - 1)) * (R - L);
    const Y = (v) => T + (1 - v) * (B - T);
    const rawPts = frames.map((fr, i) => [X(i), Y(1 - fr[0])]);
    const smPts = sm.map((fr, i) => [X(i), Y(1 - fr[0])]);
    const path = (pts) => pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("");
    let svg = '<path d="M' + L + " " + Y(0).toFixed(1) + "H" + R + "M" + L + " " + Y(1).toFixed(1) + "H" + R + '" stroke="var(--rule)" stroke-width="1"/>';
    svg += '<path d="M' + L + " " + Y(at).toFixed(1) + "H" + R + '" stroke="var(--dfl-bad)" stroke-dasharray="4 3" stroke-width="1.2"/>';
    svg += '<path d="' + path(rawPts) + '" fill="none" stroke="var(--faint)" stroke-dasharray="3 3" stroke-width="1.5"/>';
    svg += '<path d="' + path(smPts) + '" fill="none" stroke="var(--ink)" stroke-width="1.8"/>';
    smPts.forEach((q, i) => {
      const over = 1 - sm[i][0] >= at;
      if (i === idx) svg += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="6.5" fill="none" stroke="var(--ink)" stroke-opacity=".28" stroke-width="1.2"/>';
      svg += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + (i === idx ? 4 : 2.8) + '" fill="' + (over ? "var(--dfl-bad)" : "var(--accent)") + '"/>';
    });
    svg += '<g font-family="var(--mono)" font-size="10" fill="var(--muted)">' +
      '<text x="' + (L - 6) + '" y="' + (Y(1) + 3.5).toFixed(1) + '" text-anchor="end">1.0</text>' +
      '<text x="' + (L - 6) + '" y="' + (Y(at) + 3.5).toFixed(1) + '" text-anchor="end" fill="var(--dfl-bad)">' + at.toFixed(2) + '</text>' +
      '<text x="' + (L - 6) + '" y="' + (Y(0) + 3.5).toFixed(1) + '" text-anchor="end">0.0</text>' +
      '<text x="' + L + '" y="135">frame 1</text><text x="' + R + '" y="135" text-anchor="end">frame 6 · solid smoothed · dashed raw</text></g>';
    $("#dfl-seq").innerHTML = svg;
    $("#dfl-note").textContent = p.note;
    $("#dfl-kv").innerHTML =
      "<dt>Raw</dt><dd>" + rawC.anomaly_score.toFixed(2) + "</dd>" +
      "<dt>Smoothed</dt><dd>" + res.anomaly_score.toFixed(2) + "</dd>" +
      "<dt>P(normal)</dt><dd>" + res.normal_probability.toFixed(2) + "</dd>" +
      "<dt>Top share</dt><dd>" + Math.round(res.defect_share * 100) + "%</dd>" +
      "<dt>Views</dt><dd>" + (wide ? "3 (L/full/R)" : "1 (224²)") + "</dd>";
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


{
const buttons = [...document.querySelectorAll(".classes button")];
const img = document.querySelector("#defect-img");
const cap = document.querySelector("#defect-cap");
const select = (b, focus) => {
  for (const x of buttons) { const on = x === b; x.setAttribute("aria-checked", String(on)); x.tabIndex = on ? 0 : -1; }
  if (focus) b.focus();
  img.src = "img/defect/" + b.dataset.file;
  img.alt = b.dataset.label;
  cap.textContent = b.dataset.label + " · " + b.dataset.count + " training samples · sample " + b.dataset.source;
};
buttons.forEach((b, i) => {
  b.addEventListener("click", () => select(b, false));
  b.addEventListener("keydown", (ev) => {
    const step = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    ev.preventDefault();
    select(buttons[(i + step + buttons.length) % buttons.length], true);
  });
});
}
