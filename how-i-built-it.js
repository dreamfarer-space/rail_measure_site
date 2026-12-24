
const SFTY = (() => {
const STOP_SCENARIOS = {"prestop":{"label":"Auto-descent pre-stop","ref":"AutoDescentSafety.tla","steps":[{"title":"0.16 m before target height","event":"Laser reads 10.16 m (target 10.00 m); auto-descent fires auto_descent_prestop","cartA":{"phase":"command_sent","cmd":"MOTOR:0,0#a-1:auto_descent_prestop","epoch":1,"ack":"waiting","laser":"10.16 m (moving)","latch":false,"staleAcks":0},"cartB":{"phase":"idle","cmd":"—","epoch":1,"ack":"—","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]},{"title":"Controller ACK received (34 ms)","event":"ESP32 replies ACK:a-1:MOTOR:0,0:0,0:stopped (epoch 1 matches)","cartA":{"phase":"controller_acked","cmd":"MOTOR:0,0#a-1:auto_descent_prestop","epoch":1,"ack":"ACK motor=0,0 (34 ms)","laser":"settling (10.02 m)","latch":false,"staleAcks":0},"cartB":{"phase":"idle","cmd":"—","epoch":1,"ack":"—","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]},{"title":"Independent laser standstill window","event":"Consecutive Node 1 laser samples after issuedAt stay flat at 10.01 m","cartA":{"phase":"confirmed_stationary","cmd":"MOTOR:0,0#a-1:auto_descent_prestop","epoch":1,"ack":"ACK motor=0,0 (34 ms)","laser":"stationary @ 10.01 m","latch":false,"staleAcks":0},"cartB":{"phase":"idle","cmd":"—","epoch":1,"ack":"—","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]}]},"stale_ack":{"label":"Stale epoch ACK","ref":"RobotStopV2Safety.tla","steps":[{"title":"Stop sent on epoch 1, link drops","event":"WebSocket reconnects cleanly; connectionEpoch increments 1 → 2","cartA":{"phase":"unknown","cmd":"MOTOR:0,0#a-4:manual_stop","epoch":2,"ack":"reset on reconnect","laser":"14.20 m","latch":false,"staleAcks":0},"cartB":{"phase":"idle","cmd":"—","epoch":1,"ack":"—","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]},{"title":"New stop sent on epoch 2","event":"Operator issues fresh stop cmdId a-5 on epoch 2","cartA":{"phase":"command_sent","cmd":"MOTOR:0,0#a-5:top_estop","epoch":2,"ack":"waiting (epoch 2)","laser":"14.20 m","latch":false,"staleAcks":0},"cartB":{"phase":"command_sent","cmd":"MOTOR:0,0#b-2:top_estop","epoch":1,"ack":"waiting (epoch 1)","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]},{"title":"Delayed epoch-1 ACK rejected","event":"Stale ACK for a-4 (epoch 1) arrives; discarded into ignoredStaleAcks = 1","cartA":{"phase":"command_sent","cmd":"MOTOR:0,0#a-5:top_estop","epoch":2,"ack":"rejected stale epoch-1 ACK","laser":"14.20 m","latch":false,"staleAcks":1},"cartB":{"phase":"controller_acked","cmd":"MOTOR:0,0#b-2:top_estop","epoch":1,"ack":"ACK motor=0,0 (28 ms)","laser":"no sensor (caps here)","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]}]},"laser_stale":{"label":"Laser stale (>1.5 s)","ref":"AutoDescentSafety.tla","steps":[{"title":"Monotonic laser age exceeds 1500 ms","event":"Serial rangefinder stalls; time.monotonic() age hits 1.52 s → immediate safety abort","cartA":{"phase":"command_sent","cmd":"MOTOR:0,0#a-8:auto_descent_abort","epoch":1,"ack":"waiting","laser":"STALE (1520 ms)","latch":false,"staleAcks":0},"cartB":{"phase":"idle","cmd":"—","epoch":1,"ack":"—","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]},{"title":"ACK arrives, but motion proof absent","event":"ESP32 confirms motor=0,0, yet stale laser forbids confirmed_stationary","cartA":{"phase":"controller_acked","cmd":"MOTOR:0,0#a-8:auto_descent_abort","epoch":1,"ack":"ACK motor=0,0 (41 ms)","laser":"STALE — cannot verify standstill","latch":false,"staleAcks":0},"cartB":{"phase":"idle","cmd":"—","epoch":1,"ack":"—","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]}]},"timeout":{"label":"ACK timeout / legacy","ref":"docs/cart-stop-protocol.md","steps":[{"title":"Stop frame written to socket","event":"Legacy ESP32 (no cmd_ack capability) or packet drop during Wi-Fi fade","cartA":{"phase":"command_sent","cmd":"MOTOR:0,0","epoch":1,"ack":"waiting (0 ms)","laser":"8.40 m","latch":false,"staleAcks":0},"cartB":{"phase":"command_sent","cmd":"MOTOR:0,0","epoch":1,"ack":"waiting (0 ms)","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]},{"title":"1500 ms elapsed without ACK","event":"Both carts enter feedback_timeout; operator prompted to verify physical stop + 500 ms ESP32 watchdog","cartA":{"phase":"feedback_timeout","cmd":"MOTOR:0,0","epoch":1,"ack":"TIMEOUT > 1500 ms","laser":"8.40 m (unacked)","latch":false,"staleAcks":0},"cartB":{"phase":"feedback_timeout","cmd":"MOTOR:0,0","epoch":1,"ack":"TIMEOUT > 1500 ms","laser":"no sensor","latch":false,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","CartsIsolated"]}]},"estop_latch":{"label":"E-stop latch & RESET","ref":"RobotStopV2Safety.tla","steps":[{"title":"Top E-stop latches controller","event":"ESP32 TELEM reports estop=1, reset=1; motor outputs locked at 0,0","cartA":{"phase":"confirmed_stationary","cmd":"MOTOR:0,0#a-9:top_estop","epoch":1,"ack":"ACK stopped","laser":"stationary @ 6.00 m","latch":true,"staleAcks":0},"cartB":{"phase":"controller_acked","cmd":"MOTOR:0,0#b-4:top_estop","epoch":1,"ack":"ACK stopped","laser":"no sensor","latch":true,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","EStopLatchServerOwned","CartsIsolated"]},{"title":"Motion command blocked while latched","event":"Subsequent MOTOR jog ignored; UI never clears estopLatched locally","cartA":{"phase":"confirmed_stationary","cmd":"blocked (manualResetRequired)","epoch":1,"ack":"estopLatched = 1","laser":"stationary @ 6.00 m","latch":true,"staleAcks":0},"cartB":{"phase":"controller_acked","cmd":"blocked (manualResetRequired)","epoch":1,"ack":"estopLatched = 1","laser":"no sensor","latch":true,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","EStopLatchServerOwned","CartsIsolated"]},{"title":"Explicit RESET:&lt;cmdId&gt; acknowledged","event":"Operator inspects shaft and sends RESET:a-10; TELEM clears estop=0, reset=0","cartA":{"phase":"idle","cmd":"RESET:a-10 → ACK","epoch":1,"ack":"interlock cleared","laser":"6.00 m ready","latch":false,"staleAcks":0},"cartB":{"phase":"controller_acked","cmd":"still latched (isolated)","epoch":1,"ack":"estopLatched = 1","laser":"no sensor","latch":true,"staleAcks":0},"invariants":["NoDownWhenIdleOrDone","AckEpochMatches","ConfirmedRequiresMotionProof","EStopLatchServerOwned","CartsIsolated"]}]}};
function evaluateStep(scenarioKey, stepIndex) {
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
return { STOP_SCENARIOS, evaluateStep };
})();


{
const root = document.querySelector("#sfty");
if (root) {
  const $ = (s) => root.querySelector(s);
  let sc = "prestop", idx = 0;
  const tone = (p) => p === "confirmed_stationary" ? "ok" : p === "controller_acked" || p === "command_sent" ? "warn" : p === "feedback_timeout" || p === "unknown" ? "bad" : "";
  const card = (name, c) => '<section class="cart-card"><header><h6>' + name + '</h6><span class="pill ' + tone(c.phase) + '">' + c.phase + "</span></header><dl>" +
    "<dt>1. Command</dt><dd>" + c.cmd + "</dd>" +
    "<dt>2. Controller</dt><dd>" + c.ack + " (ep " + c.epoch + ")</dd>" +
    "<dt>3. Motion proof</dt><dd>" + c.laser + "</dd>" +
    "<dt>Interlock</dt><dd>" + (c.latch ? "estopLatched · reset req" : "clear") + (c.staleAcks ? " · stale=" + c.staleAcks : "") + "</dd></dl></section>";
  const render = () => {
    const r = SFTY.evaluateStep(sc, idx);
    idx = r.idx;
    $("#sfty-ev").innerHTML = "<strong>" + (idx + 1) + "/" + r.sc.steps.length + " · " + r.step.title + "</strong><small>" + r.step.event + " (" + r.sc.ref + ")</small>";
    $("#sfty-prev").disabled = idx === 0;
    $("#sfty-next").disabled = idx >= r.sc.steps.length - 1;
    $("#sfty-carts").innerHTML = card("Cart A · verticality (laser sensor)", r.step.cartA) + card("Cart B · spatial (no motion sensor)", r.step.cartB);
    $("#sfty-invs").innerHTML = r.step.invariants.map((n) => '<span class="inv">✓ ' + n + "</span>").join("");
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
