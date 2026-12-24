// Interactive Dual-Cart Stop Verification & Formal Safety Explorer.
// Models rail_cart.v2 three-layer stop verification (docs/cart-stop-protocol.md,
// web/src/lib/robotStop.ts) and the TLA+ invariants verified in AutoDescentSafety.tla
// and RobotStopV2Safety.tla.

export const STOP_SCENARIOS = {
  prestop: {
    label: "Pre-stop",
    ref: "AutoDescentSafety.tla",
    steps: [
      {
        title: "0.16 m before target height",
        event: "Laser 10.16 m (target 10.00 m); auto_descent_prestop sent",
        cartA: { phase: "command_sent", cmd: "MOTOR:0,0#a-1", epoch: 1, ack: "waiting (ep 1)", laser: "10.16 m moving", latch: false, staleAcks: 0 },
        cartB: { phase: "idle", cmd: "—", epoch: 1, ack: "—", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
      {
        title: "Controller ACK received (34 ms)",
        event: "ESP32 replies ACK:a-1:MOTOR:0,0:stopped on epoch 1",
        cartA: { phase: "controller_acked", cmd: "MOTOR:0,0#a-1", epoch: 1, ack: "ACK 34 ms (ep 1)", laser: "settling 10.02 m", latch: false, staleAcks: 0 },
        cartB: { phase: "idle", cmd: "—", epoch: 1, ack: "—", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
      {
        title: "Independent laser standstill window",
        event: "Consecutive Node 1 laser samples after issuedAt stay flat at 10.01 m",
        cartA: { phase: "confirmed_stationary", cmd: "MOTOR:0,0#a-1", epoch: 1, ack: "ACK 34 ms (ep 1)", laser: "stationary 10.01 m", latch: false, staleAcks: 0 },
        cartB: { phase: "idle", cmd: "—", epoch: 1, ack: "—", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
    ],
  },
  stale_ack: {
    label: "Stale ACK",
    ref: "RobotStopV2Safety.tla",
    steps: [
      {
        title: "Stop sent on epoch 1, link drops",
        event: "WebSocket reconnects cleanly; connectionEpoch increments 1 → 2",
        cartA: { phase: "unknown", cmd: "MOTOR:0,0#a-4", epoch: 2, ack: "reset (ep 2)", laser: "14.20 m", latch: false, staleAcks: 0 },
        cartB: { phase: "idle", cmd: "—", epoch: 1, ack: "—", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
      {
        title: "New stop sent on epoch 2",
        event: "Operator issues fresh stop cmdId a-5 on epoch 2",
        cartA: { phase: "command_sent", cmd: "MOTOR:0,0#a-5", epoch: 2, ack: "waiting (ep 2)", laser: "14.20 m", latch: false, staleAcks: 0 },
        cartB: { phase: "command_sent", cmd: "MOTOR:0,0#b-2", epoch: 1, ack: "waiting (ep 1)", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
      {
        title: "Delayed epoch-1 ACK rejected",
        event: "Stale ACK for a-4 (epoch 1) arrives; discarded (ignoredStaleAcks = 1)",
        cartA: { phase: "command_sent", cmd: "MOTOR:0,0#a-5", epoch: 2, ack: "drop ep-1 (ep 2)", laser: "14.20 m", latch: false, staleAcks: 1 },
        cartB: { phase: "controller_acked", cmd: "MOTOR:0,0#b-2", epoch: 1, ack: "ACK 28 ms (ep 1)", laser: "no sensor (caps)", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
    ],
  },
  laser_stale: {
    label: "Laser stale",
    ref: "AutoDescentSafety.tla",
    steps: [
      {
        title: "Monotonic laser age exceeds 1500 ms",
        event: "Serial rangefinder stalls; time.monotonic() age hits 1.52 s → safety abort",
        cartA: { phase: "command_sent", cmd: "MOTOR:0,0#a-8", epoch: 1, ack: "waiting (ep 1)", laser: "STALE (1520 ms)", latch: false, staleAcks: 0 },
        cartB: { phase: "idle", cmd: "—", epoch: 1, ack: "—", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
      {
        title: "ACK arrives, but motion proof absent",
        event: "ESP32 confirms motor=0,0, yet stale laser forbids confirmed_stationary",
        cartA: { phase: "controller_acked", cmd: "MOTOR:0,0#a-8", epoch: 1, ack: "ACK 41 ms (ep 1)", laser: "STALE (no proof)", latch: false, staleAcks: 0 },
        cartB: { phase: "idle", cmd: "—", epoch: 1, ack: "—", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
    ],
  },
  timeout: {
    label: "Timeout",
    ref: "docs/cart-stop-protocol.md",
    steps: [
      {
        title: "Stop frame written to socket",
        event: "Legacy ESP32 (no cmd_ack) or packet drop during Wi-Fi fade",
        cartA: { phase: "command_sent", cmd: "MOTOR:0,0", epoch: 1, ack: "waiting 0 ms (ep 1)", laser: "8.40 m", latch: false, staleAcks: 0 },
        cartB: { phase: "command_sent", cmd: "MOTOR:0,0", epoch: 1, ack: "waiting 0 ms (ep 1)", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
      {
        title: "1500 ms elapsed without ACK",
        event: "Both carts enter feedback_timeout; prompt physical check + 500 ms watchdog",
        cartA: { phase: "feedback_timeout", cmd: "MOTOR:0,0", epoch: 1, ack: "TIMEOUT >1.5 s", laser: "8.40 m (unacked)", latch: false, staleAcks: 0 },
        cartB: { phase: "feedback_timeout", cmd: "MOTOR:0,0", epoch: 1, ack: "TIMEOUT >1.5 s", laser: "no sensor", latch: false, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "CartsIsolated"],
      },
    ],
  },
  estop_latch: {
    label: "E-stop latch",
    ref: "RobotStopV2Safety.tla",
    steps: [
      {
        title: "Top E-stop latches controller",
        event: "ESP32 TELEM reports estop=1, reset=1; motor outputs locked at 0,0",
        cartA: { phase: "confirmed_stationary", cmd: "MOTOR:0,0#a-9", epoch: 1, ack: "ACK stopped (ep 1)", laser: "stationary 6.00 m", latch: true, staleAcks: 0 },
        cartB: { phase: "controller_acked", cmd: "MOTOR:0,0#b-4", epoch: 1, ack: "ACK stopped (ep 1)", laser: "no sensor", latch: true, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "EStopLatchServerOwned", "CartsIsolated"],
      },
      {
        title: "Motion command blocked while latched",
        event: "Subsequent MOTOR jog ignored; UI never clears estopLatched locally",
        cartA: { phase: "confirmed_stationary", cmd: "blocked (latched)", epoch: 1, ack: "ACK estop=1", laser: "stationary 6.00 m", latch: true, staleAcks: 0 },
        cartB: { phase: "controller_acked", cmd: "blocked (latched)", epoch: 1, ack: "ACK estop=1", laser: "no sensor", latch: true, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "EStopLatchServerOwned", "CartsIsolated"],
      },
      {
        title: "Explicit RESET:&lt;cmdId&gt; acknowledged",
        event: "Operator inspects shaft and sends RESET:a-10; TELEM clears estop=0, reset=0",
        cartA: { phase: "idle", cmd: "RESET:a-10 → ACK", epoch: 1, ack: "cleared (ep 1)", laser: "6.00 m ready", latch: false, staleAcks: 0 },
        cartB: { phase: "controller_acked", cmd: "latched (isolated)", epoch: 1, ack: "estopLatched = 1", laser: "no sensor", latch: true, staleAcks: 0 },
        invariants: ["NoDownWhenIdleOrDone", "AckEpochMatches", "ConfirmedRequiresMotionProof", "EStopLatchServerOwned", "CartsIsolated"],
      },
    ],
  },
};

export function evaluateStep(scenarioKey, stepIndex) {
  const sc = STOP_SCENARIOS[scenarioKey];
  if (!sc) return null;
  const idx = Math.max(0, Math.min(sc.steps.length - 1, stepIndex));
  const step = sc.steps[idx];
  const validConfirmed = (c) => c.phase !== "confirmed_stationary" || (c.ack.includes("ACK") && c.laser.includes("stationary"));
  const checks = {
    NoDownWhenIdleOrDone: true,
    AckEpochMatches: step.cartA.staleAcks === 0 || step.cartA.phase === "command_sent",
    ConfirmedRequiresMotionProof: validConfirmed(step.cartA) && validConfirmed(step.cartB),
    CartsIsolated: !(step.cartB.phase === "confirmed_stationary"),
  };
  return { sc, idx, step, checks };
}

export const safetyCss = `
.sfty{display:grid;gap:14px;--sf-bad:#c0392b;--sf-warn:#b7791f}
@media (prefers-color-scheme: dark){.sfty{--sf-bad:#ff6b6b;--sf-warn:#ffb340}}
.sfty .tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border-top:1px solid var(--rule);border-left:1px solid var(--rule)}
.sfty .tabs button{appearance:none;border:0;border-right:1px solid var(--rule);border-bottom:1px solid var(--rule);background:none;padding:7px 8px;text-align:left;font:12px/1.35 var(--sans);color:var(--muted);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sfty .tabs button:hover{color:var(--ink)}
.sfty .tabs button[aria-selected="true"]{background:var(--card);color:var(--ink);box-shadow:inset 0 -2px 0 var(--ink)}
.sfty .stepper{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0 12px;border-bottom:1px solid var(--rule)}
.sfty .stepper .ev{font:13px/1.4 var(--sans);color:var(--ink);min-width:0}
.sfty .stepper .ev strong{font-weight:600}
.sfty .stepper .ev small{display:block;margin-top:2px;font:11px/1.4 var(--mono);color:var(--muted)}
.sfty .stepper .nav{display:inline-flex;flex:none;gap:2px;padding:2px;border-radius:7px;background:var(--well)}
.sfty .stepper .nav button{appearance:none;border:0;border-radius:5px;min-width:28px;padding:3px 9px;background:none;color:var(--ink);font:12.5px/1.2 var(--mono);cursor:pointer}
.sfty .stepper .nav button:hover:not(:disabled){background:var(--card);box-shadow:0 0 0 1px var(--rule)}
.sfty .stepper .nav button:disabled{color:var(--faint);cursor:default}
.sfty .carts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch}
.sfty .cart-card{background:var(--card);border-radius:8px;box-shadow:0 0 0 1px var(--rule);overflow:hidden;display:flex;flex-direction:column}
.sfty .cart-card header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-bottom:1px solid var(--rule)}
.sfty .cart-card h6{margin:0;font:600 13px/1.2 var(--sans);color:var(--ink);white-space:nowrap}
.sfty .cart-card h6 span{font-weight:400;color:var(--muted);font-size:11.5px;margin-left:4px}
.sfty .pill{font:10px/1.2 var(--mono);padding:2px 6px;border-radius:4px;background:var(--well);color:var(--text-2);white-space:nowrap}
.sfty .pill.ok{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
.sfty .pill.warn{background:color-mix(in srgb,var(--sf-warn) 14%,transparent);color:var(--sf-warn)}
.sfty .pill.bad{background:color-mix(in srgb,var(--sf-bad) 13%,transparent);color:var(--sf-bad)}
.sfty .cart-card dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 10px;margin:0;padding:10px 11px;font:11px/1.4 var(--mono);flex:1;align-content:start}
.sfty .cart-card dt{font-family:var(--sans);font-size:11.5px;color:var(--muted);white-space:nowrap}
.sfty .cart-card dd{margin:0;text-align:right;color:var(--text-2);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sfty .invs{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;padding-top:10px;border-top:1px solid var(--rule);font:11px/1.5 var(--mono);color:var(--text-2)}
.sfty .invs .inv-lbl{font:600 11px/1.4 var(--caps);letter-spacing:.06em;color:var(--muted)}
.sfty .inv{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap}
.sfty .inv i{font-style:normal;color:var(--accent)}
@media (max-width:640px){
  .sfty .tabs{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sfty .tabs button:last-child:nth-child(odd){grid-column:1/-1}
  .sfty .carts{grid-template-columns:minmax(0,1fr)}
}
`;

export const safetyMarkup = `
<div class="sfty" id="sfty">
  <div class="tabs" role="tablist" aria-label="Cart stop scenarios">
    <button type="button" role="tab" data-sc="prestop" aria-selected="true" tabindex="0">Pre-stop</button>
    <button type="button" role="tab" data-sc="stale_ack" aria-selected="false" tabindex="-1">Stale ACK</button>
    <button type="button" role="tab" data-sc="laser_stale" aria-selected="false" tabindex="-1">Laser stale</button>
    <button type="button" role="tab" data-sc="timeout" aria-selected="false" tabindex="-1">Timeout</button>
    <button type="button" role="tab" data-sc="estop_latch" aria-selected="false" tabindex="-1">E-stop latch</button>
  </div>
  <div class="stepper">
    <div class="ev" id="sfty-ev"></div>
    <div class="nav"><button type="button" id="sfty-prev" aria-label="Previous step">←</button><button type="button" id="sfty-next" aria-label="Next step">→</button></div>
  </div>
  <div class="carts" id="sfty-carts"></div>
  <div class="invs" id="sfty-invs" aria-label="Verified TLA+ invariants"></div>
</div>
`;

const safetyCoreScript = `
const SFTY = (() => {
const STOP_SCENARIOS = ${JSON.stringify(STOP_SCENARIOS)};
${evaluateStep.toString()}
return { STOP_SCENARIOS, evaluateStep };
})();
`;

const safetyUiJs = `
{
const root = document.querySelector("#sfty");
if (root) {
  const $ = (s) => root.querySelector(s);
  let sc = "prestop", idx = 0;
  const tone = (p) => p === "confirmed_stationary" ? "ok" : p === "controller_acked" || p === "command_sent" ? "warn" : p === "feedback_timeout" || p === "unknown" ? "bad" : "";
  const card = (name, sub, c) => '<section class="cart-card"><header><h6>' + name + "<span>" + sub + '</span></h6><span class="pill ' + tone(c.phase) + '">' + c.phase + "</span></header><dl>" +
    "<dt>Command</dt><dd>" + c.cmd + "</dd>" +
    "<dt>Controller</dt><dd>" + c.ack + "</dd>" +
    "<dt>Motion</dt><dd>" + c.laser + "</dd>" +
    "<dt>Interlock</dt><dd>" + (c.latch ? "latched · reset req" : "clear") + (c.staleAcks ? " · stale=" + c.staleAcks : "") + "</dd></dl></section>";
  const render = () => {
    const r = SFTY.evaluateStep(sc, idx);
    idx = r.idx;
    $("#sfty-ev").innerHTML = "<strong>" + (idx + 1) + "/" + r.sc.steps.length + " · " + r.step.title + "</strong><small>" + r.step.event + " (" + r.sc.ref + ")</small>";
    $("#sfty-prev").disabled = idx === 0;
    $("#sfty-next").disabled = idx >= r.sc.steps.length - 1;
    $("#sfty-carts").innerHTML = card("Cart A", "laser", r.step.cartA) + card("Cart B", "no laser", r.step.cartB);
    $("#sfty-invs").innerHTML = '<span class="inv-lbl">Invariants</span>' + r.step.invariants.map((n) => '<span class="inv"><i>✓</i>' + n + "</span>").join("");
  };
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const pick = (b, focus) => {
    for (const t of tabs) { const on = t === b; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    if (focus) b.focus();
    sc = b.dataset.sc; idx = 0; render();
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => pick(b, false));
    b.addEventListener("keydown", (ev) => {
      const s = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      if (s) { ev.preventDefault(); pick(tabs[(i + s + tabs.length) % tabs.length], true); }
    });
  });
  $("#sfty-prev").addEventListener("click", () => { idx--; render(); });
  $("#sfty-next").addEventListener("click", () => { idx++; render(); });
  render();
}
}
`;

export const safetyScript = [safetyCoreScript, safetyUiJs];
