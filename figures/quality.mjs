// Figure: quality gates. Each case rebuilds a probe from issues #20 and #25 plus PRs #50 and #89
// (same frames and sample windows) and runs it through the ported pipeline in spotcore.mjs twice:
// once with the rules before the fix and once with the current gates.
import { spotCoreScript } from "./spotcore.mjs";

export const qualityCss = `
.qg{display:grid;gap:14px;--qg-bad:#c0392b;--qg-warn:#b7791f}
@media (prefers-color-scheme: dark){.qg{--qg-bad:#ff6b6b;--qg-warn:#ffb340}}
.qg .cases{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:1fr;border-top:1px solid var(--rule);border-left:1px solid var(--rule)}
.qg .cases button{appearance:none;display:flex;flex-direction:column;justify-content:space-between;gap:2px;border:0;border-right:1px solid var(--rule);border-bottom:1px solid var(--rule);background:none;padding:7px 9px;text-align:left;font:12.5px/1.3 var(--sans);color:var(--muted);cursor:pointer;min-width:0}
.qg .cases button:hover{color:var(--ink)}
.qg .cases button[aria-selected="true"]{color:var(--ink);background:var(--card);box-shadow:inset 0 -2px 0 var(--ink)}
.qg .cases .hd{display:flex;justify-content:space-between;align-items:baseline;gap:6px}
.qg .cases i{font:italic 12px/1 var(--serif);color:var(--faint)}
.qg .cases sup{font:9.5px/1 var(--mono);color:var(--faint);position:static}
.qg .cases .lbl-t{display:block;white-space:nowrap;color:inherit}
.qg .bar{display:grid;justify-items:start;gap:10px}
.qg .lbl{display:flex;flex-wrap:wrap;gap:0 10px;font:10.5px/1.5 var(--mono);color:var(--muted);margin:0;min-width:0}
.qg .lbl b{font-weight:400;color:var(--text-2)}
.qg .mode{display:inline-flex;padding:2px;border-radius:7px;background:var(--well)}
.qg .mode button{appearance:none;border:0;background:none;border-radius:5px;padding:3px 10px;font:12px/1.5 var(--sans);color:var(--muted);cursor:pointer}
.qg .mode button:hover{color:var(--ink)}
.qg .mode button[aria-pressed="true"]{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.qg canvas{display:block;width:100%;height:auto;border-radius:6px;box-shadow:0 0 0 1px var(--rule)}
.qg .pipe{display:grid;grid-template-columns:4fr 4fr;gap:0 18px}
.qg .grp{min-width:0}
.qg .grp>span{display:block;font:10px/1.5 var(--mono);color:var(--faint);text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}
.qg .cells{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);position:relative}
.qg .cells::before{content:"";position:absolute;left:12%;right:12%;top:11px;height:1px;background:var(--rule)}
.qg .cell{appearance:none;position:relative;display:grid;justify-items:center;gap:3px;border:0;background:none;padding:0 2px 6px;cursor:pointer;font:11px/1.3 var(--sans);color:var(--text-2);transition:opacity .25s;min-width:0}
.qg .cell .m{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font:11px/1 var(--mono);background:var(--ground);box-shadow:0 0 0 1px var(--rule)}
.qg .cell .t{font:9px/1.2 var(--mono);color:var(--faint);min-height:1.2em}
.qg .cell.pass .m{color:var(--accent);box-shadow:0 0 0 1px currentColor}
.qg .cell.stop .m{color:#fff;background:var(--qg-bad);box-shadow:none}
.qg .cell.stop{color:var(--qg-bad)}
.qg .cell.absent{color:var(--faint)}
.qg .cell.absent .n{text-decoration:line-through}
.qg .cell.absent .m{color:var(--faint);box-shadow:0 0 0 1px var(--rule) inset}
.qg .cell.skip{opacity:.4}
.qg .cell[aria-pressed="true"]{box-shadow:inset 0 -2px 0 var(--ink)}
.qg .cell.hidden{opacity:0}
.qg .detail{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;background:var(--well);border-radius:6px;padding:9px 12px;font-size:12px;line-height:1.5}
.qg .detail b{font-weight:500}
.qg .detail .rule{color:var(--muted)}
.qg .detail .out{grid-column:1/3;font:11px/1.5 var(--mono);color:var(--text-2)}
.qg .detail.stop .out{color:var(--qg-bad)}
.qg .result{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;align-items:baseline;border-top:1px solid var(--rule);padding-top:12px;font-size:12.5px}
.qg .chip{font:10.5px var(--mono);text-transform:uppercase;letter-spacing:.05em;padding:2px 8px;border-radius:4px;background:var(--well);color:var(--text-2);white-space:nowrap}
.qg .chip.ok{background:rgba(47,138,87,.12);color:var(--accent)}
.qg .chip.no{background:rgba(192,57,43,.1);color:var(--qg-bad)}
.qg .chip.warn{background:rgba(183,121,31,.12);color:var(--qg-warn)}
.qg .result .sees{grid-column:1/3;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;color:var(--muted);font-size:11.5px}
.qg .result .sees code{font-size:10.5px;line-height:1.5;white-space:normal;padding:3px 6px}
.qg .notes{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;border-top:1px solid var(--rule);padding-top:12px;font-size:12px;line-height:1.55;color:var(--text-2)}
.qg .notes h6{margin:0 0 4px;font:10px/1.5 var(--mono);color:var(--faint);text-transform:uppercase;letter-spacing:.06em}
.qg .notes p{margin:0}
@media (prefers-reduced-motion:reduce){.qg .cell{transition:none}}
@media (max-width:560px){
  .qg .cases{grid-template-columns:repeat(2,minmax(0,1fr))}
  .qg .pipe{grid-template-columns:minmax(0,1fr);gap:10px}
  .qg .notes{grid-template-columns:minmax(0,1fr);gap:10px}
  .qg .result{grid-template-columns:minmax(0,1fr)}
  .qg .result .sees{grid-column:auto}
}
`;

const TABS = [
  ["reflection", "White glare", "#20"],
  ["track", "Lost track", "#20"],
  ["edge", "Frame edge", "#20"],
  ["halo", "Attached halo", "#20"],
  ["moving", "Moving cart", "#20"],
  ["vibration", "10 Hz vibration", "#25"],
  ["paperedge", "Paper edge", "#50"],
  ["biweight", "Sub-floor glitch", "#89"],
];

export const qualityMarkup = `
<div class="qg" id="qg">
  <div class="cases" role="tablist" aria-label="Probe cases">${TABS.map(
    ([k, label, issue], i) =>
      `<button type="button" role="tab" data-case="${k}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><span class="hd"><i>${String(i + 1).padStart(2, "0")}</i><sup>${issue}</sup></span><span class="lbl-t">${label}</span></button>`
  ).join("")}</div>
  <div class="bar"><div class="mode" role="group" aria-label="Rules"><button type="button" data-mode="before" aria-pressed="true">Before the fix</button><button type="button" data-mode="after" aria-pressed="false">Current gates</button></div>
    <p class="lbl"><b id="qg-vlabel">Probe frame</b><span id="qg-vmeta"></span></p></div>
  <canvas id="qg-view" width="640" height="300" role="img" aria-label="The probe frame or sample window with the detector output"></canvas>
  <div class="pipe" id="qg-pipe"></div>
  <div class="detail" id="qg-detail" aria-live="polite"></div>
  <div class="result" aria-live="polite"><span class="chip" id="qg-chip">—</span><span id="qg-verdict"></span><div class="sees" id="qg-sees"></div></div>
  <div class="notes"><div><h6 id="qg-story-h">What the issue found</h6><p id="qg-story"></p></div><div><h6>Fix</h6><p id="qg-fix"></p></div></div>
</div>
`;

const qualityJs = `
{
const qg = document.querySelector("#qg");
if (qg) {
  const SCALE = 0.256557;
  const NO_SPOT = "Usable green spot not detected in at least 5 frames within 0.5s (camera stale, spot lost, clipped by edge or ambiguous), cannot record!";
  const frameCase = (o) => ({ kind: "frame", ...o });
  const CASES = {
    reflection: frameCase({
      label: "20 × 20 px white block, no laser", view: [230, 173, 160, 75], prev: null, truth: null, beforePreset: "BEFORE_20",
      build: () => RS.fillRect(RS.paperFrame(640, 480, 0, [170, 178, 172], 0), 300, 200, 320, 220),
      story: "A 20 × 20 px fully saturated white block, with no laser in the frame. The old detector skipped the colour test for saturated candidates and returned it as the spot.",
      issue: "#20", fix: "A candidate needs at least min_halo_px = 8 unsaturated green pixels. A saturated white block has none, so it never becomes a candidate.",
    }),
    track: frameCase({
      label: "spot at (150, 150), white block at (479.5, 329.5)", view: [0, 90, 640, 300], prev: [250, 250], truth: [150, 150], beforePreset: "BEFORE_20",
      build: () => RS.fillRect(RS.addSpot(RS.paperFrame(640, 480, 2), 150, 150, 6, [5, 60, 10]), 470, 320, 490, 340),
      story: "Tracking was lost (last position 250, 250). A white reflection carried more energy than the real, unsaturated spot, so the old detector jumped to it.",
      issue: "#20", fix: "The halo gate removes the white block; tracking prefers a candidate within track_gate_px = 40 px of the last spot; with no tracking context, two near-equal candidates are ambiguous.",
    }),
    edge: frameCase({
      label: "true centre x = 2 px", view: [0, 210, 128, 60], prev: null, truth: [2, 240], beforePreset: "BEFORE_20",
      build: () => RS.addSpot(RS.paperFrame(640, 480, 0), 2, 240, 6, [5, 60, 10]),
      story: "Half the spot lies outside the frame. The intensity centroid of what remains moves inward: x = 3.92 px in the issue, 0.74 px bias at x = 5.",
      issue: "#20", fix: "Any weighted pixel touching the frame or ROI edge marks the spot clipped. It still shows in the target view but is excluded from averaging.",
    }),
    halo: frameCase({
      label: "spot at 320 + half-strength halo at 328", view: [288, 225, 64, 30], prev: null, truth: [320, 240], beforePreset: "BEFORE_20",
      build: () => RS.addSpot(RS.addSpot(RS.paperFrame(640, 480, 7), 320, 240, 6, [5, 60, 10]), 328, 240, 6, [2, 30, 5]),
      story: "A half-strength halo 8 px to the right merges with the spot. In one frame the blend looks like a single, slightly wide spot, and the centroid moves ~2.4 px.",
      issue: "#20", fix: "Not fixed by thresholding. max_elongation exists but is off by default because a real laser spot can be elliptical, leaving a close attached halo as a fixed bias.",
    }),
    moving: {
      kind: "window", label: "15 frames, x from 100 to 114 in 0.42 s", truth: 114, now: 100.42, range: [97, 117], beforePreset: "BEFORE_20",
      samples: () => Array.from({ length: 15 }, (_, i) => [100 + i * 0.03, [100 + i, 200]]),
      story: "The cart was still moving. Every frame is a clean spot and none is an outlier, so the old window averaged them: mean 107, 7 px (1.80 mm) behind the newest position.",
      issue: "#20", fix: "A least-squares linear fit checks both total drift (> 2.0 px) and drift rate (> 3.5 px/s, PR #89) with t > 3, plus min span >= 0.10 s and std <= 2.5 px.",
    },
    vibration: {
      kind: "window", label: "10 Hz at 30 fps: 5 frames at 324, 10 at 318", truth: 320, now: 100 + 14 / 30, range: [315, 327], beforePreset: "BEFORE_25",
      samples: () => Array.from({ length: 15 }, (_, i) => [100 + i / 30, [i % 3 === 0 ? 324 : 318, 240]]),
      story: "Vibration aliased with the frame rate. Ten frames sat on the median, so MAD was zero and the 0.1 px floor cut the five peaks. The survivors had zero spread and passed: dx = −0.513 mm, std 0.0000.",
      issue: "#25", fix: "The MAD floor is 0.5 px and at most 15% of the window may be rejected. Here 5 of 15 (33%) are, so the window is refused as vibrating.",
    },
    paperedge: frameCase({
      label: "spot at x = 511 beside dark shaft (x ≥ 516)", view: [452, 210, 128, 60], prev: null, truth: [511, 240], beforePreset: "BEFORE_50",
      build: () => {
        const f = RS.paperFrame(640, 480, 4, [170, 178, 172], 1.5);
        RS.fillRect(f, 516, 0, 640, 480, [18, 20, 19]);
        RS.addSpot(f, 511, 240, 6, [5, 60, 10]);
        // Light that falls off the paper into the open shaft never reflects back to the camera.
        RS.fillRect(f, 516, 0, 640, 480, [18, 20, 19]);
        return f;
      },
      story: "The spot falls partially off the target paper into the dark hoistway (x = 516), far from the pixel frame border. Only checking x = 0 or x = 639 let the truncated spot pass with inward bias.",
      issue: "#50", fix: "4× morphological local background tracks the paper-to-shaft step, and _is_spot_clipped checks whether ≥18% of the 1-px dilated perimeter abuts a steep dark drop.",
    }),
    biweight: {
      kind: "window", label: "15 quiet frames at 320.0 + two 1.45 px micro-glitches", truth: 320, now: 100 + 14 / 30, range: [318.5, 322.5], beforePreset: "BEFORE_89",
      samples: () => Array.from({ length: 15 }, (_, i) => [100 + i / 30, [i === 4 || i === 11 ? 321.45 : 320.0, 240]]),
      story: "In a quiet steady-state window, a 1.45 px transient glitch sits inside the ±1.75 px first-stage MAD floor (3.5 × 0.5 px), so the arithmetic mean was pulled +0.19 px off centre.",
      issue: "#89", fix: "When 1.4826·MAD < 0.5 px, a second-stage Tukey biweight mean (fine_mad_floor_px = 0.20 px, c = 4.685) downweights sub-floor glitches to zero while keeping arithmetic mean under periodic vibration.",
    },
  };

  const view = qg.querySelector("#qg-view"), vctx = view.getContext("2d");
  const off = document.createElement("canvas"); off.width = 640; off.height = 480;
  const octx = off.getContext("2d");
  const pipe = qg.querySelector("#qg-pipe");
  let picked = -1;
  const $ = (s) => qg.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const css = (n, f) => getComputedStyle(document.body).getPropertyValue(n).trim() || f;
  const fmt = (v, d = 2) => (v >= 0 ? "+" : "") + v.toFixed(d);
  const cache = {};
  let cur = "reflection", mode = "before", timer = 0;

  const run = (key) => {
    if (cache[key]) return cache[key];
    const c = CASES[key];
    const out = {};
    const preset = RS[c.beforePreset];
    if (c.kind === "frame") {
      const img = RS.toU8(c.build());
      out.img = img;
      out.before = RS.detectSpot(img, c.prev, preset.detect);
      out.after = RS.detectSpot(img, c.prev);
    } else {
      const s = c.samples();
      out.before = RS.averageSpot(s, c.now, preset.average);
      out.after = RS.averageSpot(s, c.now);
    }
    return (cache[key] = out);
  };

  const stagesFor = (key, m) => {
    const c = CASES[key], r = run(key), d = r[m], before = m === "before";
    const rows = [];
    if (c.kind === "frame") {
      const comps = d ? d.considered.length : 0;
      rows.push(["pass", "Local bg", before && c.issue === "#50" ? "global median" : "4× morph open + 6σ", comps + " component" + (comps === 1 ? "" : "s"), c.issue === "#50" ? (before ? "added in #50" : "#50") : ""]);
      const block = d && d.considered.find((q) => q.why === "halo");
      if (before && c.issue === "#20") rows.push(["absent", "Halo & colour", "≥ 8 unsaturated green px", "saturated candidates skipped the colour test", "added in #20"]);
      else rows.push([block ? "stop" : "pass", "Halo & colour", "≥ 8 unsaturated green px", block ? "white block: 0 halo px → dropped" : "halo " + (d && !d.none ? d.halo : 0) + " px", "#20"]);
      if (d && d.none) {
        rows.push(["skip", "Tracking", "within 40 px of the last spot", "no candidate left"]);
        rows.push(["skip", "Edge / paper", "frame border + dark paper drop", "—"]);
      } else {
        if (before && c.issue === "#20") rows.push(["absent", "Tracking", "within 40 px of the last spot", "strongest candidate wins", "added in #20"]);
        else rows.push(["pass", "Tracking", "within 40 px of the last spot", c.prev ? (d.tracked ? "tracked" : "nothing within 40 px; " + d.candidates + " candidate, not ambiguous") : "no previous position", "#20"]);
        if (before && c.issue === "#20") rows.push(["absent", "Edge / paper", "frame border + dark paper drop", "not checked", "added in #20"]);
        else if (before && c.issue === "#50") rows.push(["absent", "Edge / paper", "≥18% ring abutting dark drop", "only pixel border x=0/639 checked", "added in #50"]);
        else rows.push([d.clipped ? "stop" : "pass", "Edge / paper", "frame border + dark paper drop", d.dark_edge_clipped ? "ring abuts dark shaft → clipped" : d.clipped ? "touches x = 0 → clipped" : "clear of edges", c.issue === "#50" ? "#50" : "#20"]);
      }
      const usable = d && !d.none && d.usable;
      const w = usable ? "pass" : "skip";
      rows.push([w, "Outliers", "median ± 3.5·MAD", usable ? "enters 0.5 s window" : "excluded from averaging"]);
      rows.push([before && c.issue === "#20" ? "absent" : w, "Reject cap", "≤ 15% of window", before && c.issue === "#20" ? "no cap" : usable ? "0 of 15" : "—", "#25"]);
      rows.push([before && c.issue === "#20" ? "absent" : w, "Stillness", "drift ≤ 2 px, rate ≤ 3.5 px/s", before && c.issue === "#20" ? "not checked" : usable ? "still" : "—", "#20/#89"]);
      rows.push([w, "Tukey mean", "fine floor 0.20 px, c = 4.685", usable ? "steady-state estimator" : "—", "#89"]);
    } else {
      rows.push(["pass", "Local bg", "4× morph open + 6σ", "clean spot per frame"]);
      rows.push([before && key === "moving" ? "absent" : "pass", "Halo & colour", "≥ 8 unsaturated green px", "halo present", "#20"]);
      rows.push([before && key === "moving" ? "absent" : "pass", "Tracking", "within 40 px of last spot", "tracked every frame", "#20"]);
      rows.push([before && key === "moving" ? "absent" : "pass", "Edge / paper", "frame border + dark paper drop", "clear of edges", "#20/#50"]);
      const floor = before && (key === "moving" || key === "vibration") ? 0.1 : 0.5;
      rows.push(["pass", "Outliers", "median ± 3.5·max(MAD, " + floor + " px)", d.rejected + " of " + d.total + " outside " + d.band.mx.toFixed(1) + " ± " + d.band.hx.toFixed(2) + " px"]);
      if (before && (key === "moving" || key === "vibration")) rows.push(["absent", "Reject cap", "≤ 15% of window", "no cap: " + d.rejected + " dropped silently", "added in #25"]);
      else rows.push([d.reason === "outliers" ? "stop" : "pass", "Reject cap", "≤ 15% of window", d.rejected + " of " + d.total + " = " + Math.round((100 * d.rejected) / d.total) + "%" + (d.reason === "outliers" ? " > 15% → vibrating" : ""), "#25"]);
      const stillMsg = "drift " + d.drift[0].toFixed(2) + " px (" + d.driftRate[0].toFixed(1) + " px/s) · std " + d.std[0].toFixed(2) + " px";
      if (before && key === "moving") rows.push(["absent", "Stillness", "drift ≤ 2 px, rate ≤ 3.5 px/s, std ≤ 2.5 px", "not checked", "added in #20"]);
      else if (d.reason === "outliers") rows.push(["skip", "Stillness", "drift ≤ 2 px, rate ≤ 3.5 px/s", "not reached"]);
      else rows.push([d.reason === "drift" || d.reason === "jitter" || d.reason === "short_span" ? "stop" : "pass", "Stillness", "span ≥ 0.10 s · drift ≤ 2 px · rate ≤ 3.5 px/s", stillMsg + (d.reason ? " → " + d.reason : ""), "#20/#89"]);
      if (before && key === "biweight") rows.push(["absent", "Tukey mean", "fine floor 0.20 px, c = 4.685", "arithmetic mean = " + d.mean[0].toFixed(3) + " px (pulled by glitches)", "added in #89"]);
      else if (!d.stable) rows.push(["skip", "Tukey mean", "fine floor 0.20 px, c = 4.685", "window refused"]);
      else rows.push(["pass", "Tukey mean", "fine floor 0.20 px, c = 4.685", d.biweight ? "glitches zero-weighted → mean " + d.mean[0].toFixed(3) + " px" : "arithmetic mean " + d.mean[0].toFixed(3) + " px", "#89"]);
    }
    return rows;
  };

  const verdictFor = (key, m) => {
    const c = CASES[key], d = run(key)[m];
    if (c.kind === "frame") {
      if (!d || d.none) return ["ok", "Rejected", "no candidate survives, so there is no spot to measure", [["", "No spot"]], NO_SPOT];
      const err = c.truth ? Math.hypot(d.x - c.truth[0], d.y - c.truth[1]) : null;
      const pos = "(" + d.x.toFixed(2) + ", " + d.y.toFixed(2) + ")";
      if (!d.usable) return ["ok", "Rejected", pos + " shown in HUD but excluded from averaging", [["bad", d.dark_edge_clipped ? "Clipped by paper edge" : "Spot clipped by edge"]], NO_SPOT];
      if (c.truth === null) return ["no", "Accepted, wrong", pos + " reported, but the frame has no laser at all", [["ok", "Spot locked"]], "Measurement recorded."];
      if (err > 1) return [key === "halo" ? "warn" : "no", key === "halo" ? "Accepted, biased" : "Accepted, wrong", pos + " · " + err.toFixed(2) + " px (" + (err * SCALE).toFixed(2) + " mm) from the true centre", [["ok", "Spot locked"]], key === "halo" ? "Measurement recorded with a fixed bias (max_elongation off by default)." : "Measurement recorded."];
      return ["ok", "Accepted", pos + " · " + err.toFixed(2) + " px from the true centre", [["ok", "Spot locked"]], "Ready to record."];
    }
    const mean = d.mean ? d.mean[0] : null;
    const bias = mean - c.truth;
    if (key === "biweight") {
      const ok = Math.abs(bias) < 0.02;
      return [ok ? "ok" : "warn", ok ? "Accepted, unbiased" : "Accepted, pulled", "mean x = " + mean.toFixed(3) + " px (" + fmt(bias, 3) + " px from true centre " + c.truth + ")", [["ok", "Spot locked"]], ok ? "Glitches zero-weighted by Tukey biweight; unbiased reading recorded." : "Sub-floor glitches pulled the arithmetic mean by " + fmt(bias * SCALE, 3) + " mm."];
    }
    if (d.stable) return ["no", "Accepted, wrong", "mean x = " + mean.toFixed(2) + " px · " + fmt(bias) + " px (" + fmt(bias * SCALE, 3) + " mm) from " + (key === "moving" ? "the newest position" : "the true centre") + ", std " + d.std[0].toFixed(2) + " px", [["ok", "Spot locked"]], "Measurement recorded."];
    const msg = d.reason === "outliers"
      ? "Green spot is vibrating (" + d.rejected + "/" + d.total + " frames rejected as outliers within 0.5s, the average would be biased); wait for the vibration to settle, cannot record!"
      : "Green spot is not still (" + d.reason + ": std=(" + d.std[0].toFixed(2) + ", " + d.std[1].toFixed(2) + ") px, drift=(" + d.drift[0].toFixed(2) + ", " + d.drift[1].toFixed(2) + ") px within 0.5s); wait for the target to settle, cannot record!";
    return ["ok", "Rejected", "the window is refused: " + d.reason, [["ok", "Spot locked"]], msg];
  };

  const drawFrame = (key, m) => {
    const c = CASES[key], r = run(key), d = r[m];
    const img = r.img, id = octx.createImageData(640, 480);
    for (let i = 0, j = 0; i < 640 * 480; i++, j += 4) { id.data[j] = img.r[i]; id.data[j + 1] = img.g[i]; id.data[j + 2] = img.b[i]; id.data[j + 3] = 255; }
    octx.putImageData(id, 0, 0);
    const [vx, vy, vw, vh] = c.view, W = view.width, H = view.height, k = W / vw;
    vctx.imageSmoothingEnabled = vw < 300 ? false : true;
    vctx.drawImage(off, vx, vy, vw, vh, 0, 0, W, H);
    const X = (x) => (x - vx + 0.5) * k, Y = (y) => (y - vy + 0.5) * k;
    vctx.font = "20px ui-monospace,monospace";
    vctx.lineWidth = 1.5;
    if (d) for (const q of d.considered) {
      const [bx, by, bw, bh] = q.bbox;
      vctx.setLineDash(q.why ? [4, 4] : []);
      vctx.strokeStyle = q.why ? "rgba(192,57,43,.9)" : "rgba(17,17,17,.55)";
      vctx.strokeRect(X(bx - 0.5) - 3, Y(by - 0.5) - 3, bw * k + 6, bh * k + 6);
      if (q.why) { vctx.fillStyle = "rgba(192,57,43,.95)"; vctx.fillText("no halo", X(bx - 0.5) - 3, Y(by - 0.5) - 8); }
    }
    vctx.setLineDash([]);
    if (c.truth) {
      vctx.strokeStyle = "rgba(255,255,255,.95)"; vctx.lineWidth = 1.5;
      vctx.setLineDash([3, 3]); vctx.beginPath(); vctx.arc(X(c.truth[0]), Y(c.truth[1]), Math.max(14, 6 * k), 0, Math.PI * 2); vctx.stroke(); vctx.setLineDash([]);
    }
    if (d && !d.none) {
      const bad = verdictFor(key, m)[0] !== "ok";
      const px = X(d.x), py = Y(d.y), s = 18;
      vctx.strokeStyle = bad ? "#c0392b" : d.usable ? "#1f6f45" : "#b7791f"; vctx.lineWidth = 2.5;
      vctx.beginPath(); vctx.moveTo(px - s, py); vctx.lineTo(px + s, py); vctx.moveTo(px, py - s); vctx.lineTo(px, py + s); vctx.stroke();
    }
    vctx.fillStyle = "rgba(0,0,0,.55)"; vctx.fillRect(0, H - 34, W, 34);
    vctx.fillStyle = "#fff";
    vctx.fillText((c.truth ? "○ true centre   " : "") + "+ detector output   ▭ candidate", 10, H - 11);
    $("#qg-vlabel").textContent = "Probe frame";
    $("#qg-vmeta").textContent = c.label + " · " + (vw === 640 ? "rows 90–390" : vw + " × " + vh + " px crop");
  };

  const drawWindow = (key, m) => {
    const c = CASES[key], d = run(key)[m];
    const W = view.width, H = view.height, L = 52, R = 14, T = 16, B = 36;
    const ink = css("--muted", "#8f8f8f"), rule = css("--rule", "#ebebeb"), acc = css("--accent", "#2f8a57"), text = css("--text-2", "#525252");
    vctx.fillStyle = css("--card", "#fff"); vctx.fillRect(0, 0, W, H);
    const [lo, hi] = c.range;
    const X = (i) => L + (i / 14) * (W - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    vctx.font = "17px ui-monospace,monospace"; vctx.lineWidth = 1;
    vctx.strokeStyle = rule; vctx.fillStyle = ink;
    const step = hi - lo <= 5 ? 1 : 2;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { vctx.beginPath(); vctx.moveTo(L, Y(v)); vctx.lineTo(W - R, Y(v)); vctx.stroke(); vctx.fillText(String(v), 6, Y(v) + 5); }
    if (d.band) {
      vctx.fillStyle = "rgba(47,138,87,.10)";
      const topY = Math.max(T, Y(d.band.mx + d.band.hx)), botY = Math.min(H - B, Y(d.band.mx - d.band.hx));
      vctx.fillRect(L, topY, W - L - R, Math.max(2, botY - topY));
    }
    vctx.setLineDash([5, 5]); vctx.strokeStyle = text; vctx.lineWidth = 1.5;
    vctx.beginPath(); vctx.moveTo(L, Y(c.truth)); vctx.lineTo(W - R, Y(c.truth)); vctx.stroke(); vctx.setLineDash([]);
    vctx.fillStyle = text; vctx.textAlign = "right"; vctx.fillText(key === "moving" ? "newest " + c.truth : "true " + c.truth, W - R, Y(c.truth) - 6); vctx.textAlign = "left";
    d.points.forEach((q, i) => {
      const x = X(i), y = Y(q.x);
      if (q.kept && q.bw === 0) {
        vctx.strokeStyle = "#b7791f"; vctx.lineWidth = 2; vctx.beginPath(); vctx.arc(x, y, 5.5, 0, Math.PI * 2); vctx.stroke();
      } else if (q.kept) {
        vctx.beginPath(); vctx.arc(x, y, 5, 0, Math.PI * 2); vctx.fillStyle = acc; vctx.fill();
      } else {
        vctx.strokeStyle = "#c0392b"; vctx.lineWidth = 2; vctx.beginPath(); vctx.moveTo(x - 5, y - 5); vctx.lineTo(x + 5, y + 5); vctx.moveTo(x + 5, y - 5); vctx.lineTo(x - 5, y + 5); vctx.stroke();
      }
    });
    if (d.mean) {
      const y = Y(d.mean[0]);
      const bad = verdictFor(key, m)[0] !== "ok";
      vctx.strokeStyle = bad ? "#c0392b" : d.stable ? acc : ink; vctx.lineWidth = 2; if (!d.stable) vctx.setLineDash([2, 4]);
      vctx.beginPath(); vctx.moveTo(L, y); vctx.lineTo(W - R, y); vctx.stroke(); vctx.setLineDash([]);
      vctx.fillStyle = bad ? "#c0392b" : d.stable ? acc : ink;
      vctx.fillText((d.stable ? "output " : "not output ") + d.mean[0].toFixed(2), L + 6, y - 6);
    }
    vctx.fillStyle = ink;
    vctx.fillText("frame 1", L, H - 10); vctx.textAlign = "right"; vctx.fillText("frame 15", W - R, H - 10);
    vctx.textAlign = "center"; vctx.fillText(key === "biweight" ? "● wt 1   ○ wt 0 (Tukey)   ▬ MAD band" : "● kept   ✕ rejected   ▬ MAD band", (L + W - R) / 2, H - 10); vctx.textAlign = "left";
    $("#qg-vlabel").textContent = "Sample window";
    $("#qg-vmeta").textContent = c.label;
  };

  const draw = (animate) => {
    const c = CASES[cur];
    (c.kind === "frame" ? drawFrame : drawWindow)(cur, mode);
    const rows = stagesFor(cur, mode);
    const MARK = { pass: "✓", stop: "✕", absent: "–", skip: "·" };
    const SHORT = { "Local bg": "Bg", "Halo & colour": "Halo", "Tracking": "Track", "Edge / paper": "Edge", "Outliers": "MAD", "Reject cap": "Cap", "Stillness": "Still", "Tukey mean": "Tukey" };
    if (picked < 0 || picked >= rows.length) {
      const stop = rows.findIndex((r) => r[0] === "stop"), absent = rows.findIndex((r) => r[0] === "absent");
      picked = stop >= 0 ? stop : absent >= 0 ? absent : rows.length - 1;
    }
    const cell = ([st, name, , , tag], i) =>
      '<button type="button" class="cell ' + st + '" data-i="' + i + '" aria-pressed="' + (i === picked) + '"><span class="m">' + MARK[st] + '</span><span class="n">' +
      SHORT[name] + '</span><span class="t">' + (tag ? tag.replace("added in ", "+") : "") + "</span></button>";
    pipe.innerHTML = '<div class="grp"><span>Per frame</span><div class="cells">' + rows.slice(0, 4).map(cell).join("") +
      '</div></div><div class="grp"><span>Per 0.5 s window</span><div class="cells">' + rows.slice(4).map((r, i) => cell(r, i + 4)).join("") + "</div></div>";
    const [pst, pname, prule, pout, ptag] = rows[picked];
    const det = $("#qg-detail");
    det.className = "detail " + pst;
    det.innerHTML = "<b>" + pname + '</b><span class="rule">' + prule + (ptag ? " · " + ptag : "") + '</span><span class="out">' +
      (pst === "absent" ? "this gate did not exist yet: " : "") + pout + "</span>";
    const [tone, chip, text, badges, msg] = verdictFor(cur, mode);
    $("#qg-chip").textContent = chip;
    $("#qg-chip").className = "chip " + tone;
    $("#qg-verdict").textContent = text;
    $("#qg-sees").innerHTML = '<span>Operator sees</span><span class="app">' + badges.map(([t, s]) => '<span class="badge ' + t + '">' + s + "</span>").join(" ") + "</span><code>" + msg + "</code>";
    $("#qg-story-h").textContent = "What " + c.issue + " found";
    $("#qg-story").textContent = c.story;
    $("#qg-fix").textContent = c.fix;
    clearTimeout(timer);
    if (animate && !reduce) {
      const items = [...pipe.querySelectorAll(".cell")];
      const stop = items.findIndex((li) => li.classList.contains("stop"));
      items.forEach((li) => li.classList.add("hidden"));
      let i = 0;
      const step = () => { if (i < items.length) { items[i++].classList.remove("hidden"); timer = setTimeout(step, i - 1 === stop ? 260 : 80); } };
      step();
    }
  };

  const tabs = [...qg.querySelectorAll('[role="tab"]')];
  const select = (b, focus) => {
    for (const t of tabs) { const on = t === b; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    if (focus) b.focus();
    cur = b.dataset.case;
    picked = -1;
    draw(true);
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => select(b, false));
    b.addEventListener("keydown", (ev) => {
      const s = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      if (s) { ev.preventDefault(); select(tabs[(i + s + tabs.length) % tabs.length], true); }
      else if (ev.key.toLowerCase() === "f") setMode(mode === "before" ? "after" : "before");
    });
  });
  const modes = [...qg.querySelectorAll("[data-mode]")];
  const setMode = (m) => {
    mode = m;
    picked = -1;
    for (const b of modes) b.setAttribute("aria-pressed", String(b.dataset.mode === m));
    draw(true);
  };
  for (const b of modes) b.addEventListener("click", () => setMode(b.dataset.mode));
  pipe.addEventListener("click", (ev) => {
    const b = ev.target.closest(".cell");
    if (!b) return;
    picked = +b.dataset.i;
    draw(false);
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => draw(false));
  draw(false);
}
}
`;

export const qualityScript = [spotCoreScript, qualityJs];
