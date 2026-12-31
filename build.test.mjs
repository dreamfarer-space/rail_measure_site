import { findBox, presets } from "./figures/refuge.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAll, contentDir } from "./build.mjs";
import * as SC from "./figures/spatialcore.mjs";
import * as SHF from "./figures/shaft.mjs";
import * as DFL from "./figures/defectlab.mjs";
import * as SFTY from "./figures/safety.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const files = buildAll();
const read = (f) => readFileSync(join(HERE, f), "utf8");
const VERSION = read("VERSION").trim();
const pages = {
  index: read("index.html"),
  verticality: read("verticality.html"),
  spatial: read("spatial.html"),
  defect: read("defect.html"),
  "how-i-built-it": read("how-i-built-it.html"),
};
const introHtml = read("intro/index.html");

test("five pages are written", () => {
  assert.deepEqual(files.map((f) => f.split(/[\\/]/).pop()), [
    "index.html", "verticality.html", "spatial.html", "defect.html", "how-i-built-it.html",
  ]);
});

test("every page has the five-item site nav, automatic OS color scheme, and current version", () => {
  assert.equal(VERSION, "1.0.9");
  for (const [slug, html] of Object.entries(pages)) {
    const nav = html.match(/<nav class="sites"[\s\S]*?<\/nav>/)[0];
    for (const label of ["Overview", "Verticality", "Spatial measurement", "Defect recognition", "How I built it"]) {
      assert.ok(nav.includes(">" + label + "</a>"), `${slug} missing ${label}`);
    }
    assert.equal((nav.match(/aria-current="page"/g) || []).length, 1, slug);
    assert.ok(!html.includes("data-set-theme"), `${slug} must not include a manual theme switcher`);
    assert.ok(!html.includes("theme-sw"), `${slug} must not include manual theme switcher styles`);
    assert.ok(!html.includes("rail_site_theme"), `${slug} must not persist manual theme state`);
    assert.ok(html.includes("prefers-color-scheme: dark"), `${slug} missing automatic OS color scheme`);
    assert.ok(html.includes(`v${VERSION}`), `${slug} missing v${VERSION}`);
    assert.ok(!html.includes("fonts.googleapis.com"), `${slug} must not depend on Google Fonts`);
  }
});

test("Chinese overview intro/index.html is up to date, offline, and link-clean", () => {
  assert.ok(introHtml.includes(`v${VERSION}`), "intro missing current version");
  assert.ok(introHtml.includes("±2.0 mm"), "intro should use ±2.0 mm default tolerance");
  assert.ok(!introHtml.includes("±3 mm"), "intro still mentions stale ±3 mm tolerance");
  assert.ok(introHtml.includes("configs/config.pi-verticality.json"), "intro missing updated config path");
  assert.ok(introHtml.includes("configs/config.pi-spatial-defect.json"), "intro missing updated node 2 config path");
  assert.ok(!introHtml.includes("data-set-theme"), "intro must not include a manual theme switcher");
  assert.ok(!introHtml.includes("theme-sw"), "intro must not include manual theme switcher styles");
  assert.ok(introHtml.includes("prefers-color-scheme: dark"), "intro missing automatic OS color scheme");
  assert.ok(!introHtml.includes("fonts.googleapis.com"), "intro must self-host fonts offline");
  assert.ok(!introHtml.includes("../features/"), "intro still has broken ../features/ link");
  for (const m of introHtml.matchAll(/(?:src|href)="((?!https?:|#|data:)[^"]+)"/g)) {
    assert.ok(existsSync(join(HERE, "intro", m[1].split(/[?#]/)[0])), `intro broken link: ${m[1]}`);
  }
});

test("table of contents anchors exist in the page", () => {
  for (const [slug, html] of Object.entries(pages)) {
    const toc = html.match(/<ol class="toc"[\s\S]*?<\/ol>/);
    assert.ok(toc, `${slug} has no toc`);
    const ids = [...toc[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    assert.ok(ids.length >= 4, `${slug} toc too short`);
    for (const id of ids) assert.ok(html.includes(`id="${id}"`), `${slug} missing #${id}`);
  }
});

test("copy is English and fully rendered", () => {
  for (const [slug, html] of Object.entries(pages)) {
    const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
    assert.ok(!/[\u4e00-\u9fff]/.test(text), `${slug} still contains Chinese`);
    assert.ok(!text.includes("[[figure:"), `${slug} has a raw figure marker`);
    assert.ok(!text.includes("::: note"), `${slug} has a raw note marker`);
    assert.ok(!text.includes("undefined"), `${slug} has undefined`);
  }
});

test("verticality has all three figures, inline exposure bar, and 8 probes", () => {
  const h = pages.verticality;
  assert.equal((h.match(/<figure class="fig/g) || []).length, 3);
  assert.ok(h.includes('id="lab-paper"'));
  assert.ok(h.includes('id="lab-panel"'));
  assert.ok(h.includes('id="lab-expbar"'));
  assert.ok(h.includes('id="qg"'));
  assert.ok(h.includes('data-case="vibration"'));
  assert.ok(h.includes('data-case="paperedge"'));
  assert.ok(h.includes('data-case="biweight"'));
  assert.ok(h.includes("±2.0 mm"));
});

test("spatial has Cart B, two-point, car-top clearance, and shaft survey figures", () => {
  const h = pages.spatial;
  assert.ok(h.includes('class="sp-stage"'));
  assert.ok(h.includes('id="sp-two"'));
  assert.ok(h.includes('id="sp-clear"'));
  assert.ok(h.includes('id="sp-shaft"'));
  assert.ok(h.includes('data-k="spike"'));
  assert.ok(h.includes('data-k="flying"'));
  assert.ok(h.includes('id="shf-rot"'));
  assert.ok(h.includes("car_top.py"));
  assert.ok(h.includes("shaft_geometry.py"));
});

test("defect has threshold playground and eight-class gallery with model-card counts", () => {
  const h = pages.defect;
  assert.ok(h.includes('id="dfl"'));
  assert.ok(h.includes('id="dfl-at"'));
  assert.ok(h.includes('id="dfl-wide"'));
  assert.equal((h.match(/data-file="/g) || []).length, 8);
  for (const label of ["No visible defect", "Rust", "Wire-rope damage"]) assert.ok(h.includes(label), label);
  for (const cnt of ["103", "35", "24", "22", "12", "10", "9", "8"]) assert.ok(h.includes(`data-count="${cnt}"`), `missing count ${cnt}`);
});

test("how-i-built-it has stop-safety explorer and formal verification matrix", () => {
  const h = pages["how-i-built-it"];
  assert.ok(h.includes('id="sfty"'));
  assert.ok(h.includes("AutoDescentSafety"));
  assert.ok(h.includes("RobotStopV2Safety"));
  assert.ok(h.includes("rail_cart.v2"));
});

test("figure scripts are written, non-empty, and syntactically valid JS", () => {
  for (const f of ["verticality.js", "spatial.js", "defect.js", "how-i-built-it.js"]) {
    const p = join(HERE, f);
    assert.ok(existsSync(p), f);
    const src = readFileSync(p, "utf8");
    assert.ok(src.length > 500, f);
    new Function(src);
  }
});

test("local links, fragments and images resolve", () => {
  for (const [slug, html] of Object.entries({...pages, "intro/index":introHtml})) {
    for (const m of html.matchAll(/(?:src|href)="((?!https?:|data:)[^"]+)"/g)) {
      const [url, hash] = m[1].split("#");
      const file = url ? join(HERE,dirname(slug),url.split("?")[0]) : join(HERE,slug+".html");
      assert.ok(existsSync(file), slug+" missing "+m[1]);
      if (hash) {
        const target = url ? readFileSync(file,"utf8") : html;
        assert.ok(target.includes('id="'+hash+'"'), slug+" missing fragment "+m[1]);
      }
    }
  }
});

test("content files carry frontmatter and four to eight sections", () => {
  for (const slug of Object.keys(pages)) {
    const md = readFileSync(join(contentDir, `${slug}.md`), "utf8").split(String.fromCharCode(13)).join("");
    assert.match(md, /^---\n/, slug);
    const n = (md.match(/^## /gm) || []).length;
    assert.ok(n >= 4 && n <= 8, `${slug}: ${n} sections`);
  }
});

test("margin notes are anchored in the body text", () => {
  for (const [slug, html] of Object.entries(pages)) {
    for (const m of html.matchAll(/<aside class="note" id="note-(\d+)"/g)) {
      const n = m[1];
      assert.ok(html.includes(`href="#note-${n}"`), `${slug} note ${n} has no in-text marker`);
      assert.ok(html.includes(`id="ref-${n}"`), `${slug} note ${n} marker has no id`);
    }
  }
});

test("tables use row headers and no vertical rules", () => {
  const h = pages.index;
  assert.ok(h.includes('<th scope="row">Verticality</th>'));
  assert.ok(h.includes('<th scope="col">Measurement</th>'));
  assert.ok(h.includes('<table class="table">'));
});

test("spatial model: Huber spike fusion, car-top 3x3 flying-pixel culling, and shaft geometry", () => {
  const cam = SC.cameraOf();
  const scene = SC.sceneOf();
  const px = (p) => SC.project(cam, p).slice(0, 2).map(Math.round);
  // bracket clips 1140 mm apart vertically on the far wall
  const two = SC.twoPoint(scene, cam, px([-90, -530, 2272]), px([90, 610, 2272]));
  assert.ok(two.ok);
  assert.ok(Math.abs(two.dv - 1140) < 15, `dv ${two.dv}`);
  assert.ok(Math.abs(two.D - Math.hypot(two.dv, two.dh)) < 1e-6);
  // injected stereo spike is dropped by adaptive MAD + Huber fusion
  const twoSpike = SC.twoPoint(scene, cam, px([-90, -530, 2272]), px([90, 610, 2272]), { spike: true });
  assert.ok(twoSpike.ok);
  assert.ok(twoSpike.droppedCount >= 1, "spike frame should be culled");
  assert.ok(twoSpike.naiveD - twoSpike.D > 5, "Huber should resist naive spike bias");
  // a hoist rope gives no depth
  assert.equal(SC.depthAt(scene, cam, ...px([-280, 0, 2117])).reason, "thin");
  // beam 1750 mm above the car top
  const ok = SC.clearance(scene, cam, [110, 366, 530, 398], [40, 34, 600, 96]);
  assert.ok(ok.ok, ok.reason);
  assert.ok(Math.abs(ok.min - 1750) < 25, `min ${ok.min}`);
  // flying depth pixels are filtered by 3x3 neighborhood support
  const fly = SC.clearance(SC.sceneOf({ flying: true }), cam, [110, 366, 530, 398], [40, 34, 600, 96]);
  assert.ok(fly.ok, fly.reason);
  assert.ok(fly.flyingFiltered > 0, "flying depth pixels should be culled");
  assert.ok(Math.abs(fly.min - ok.min) < 10, `flying pixels shifted min: ${fly.min} vs ${ok.min}`);
  // reference box on the wall: the plane is vertical, so it is rejected
  assert.equal(SC.clearance(scene, cam, [370, 200, 470, 260], [40, 34, 600, 96]).code, "base_tilt");
  // glare on the beam underside leaves too little valid depth above
  const glare = SC.clearance(SC.sceneOf({ glare: true }), cam, [110, 366, 530, 398], [40, 34, 600, 96]);
  assert.ok(!glare.ok || glare.warnings.length, "glare must reject or warn");
  // shaft geometry: envelope, 90° wall rotation invariance, and height-fix invalidation
  const sum = SHF.summarizeShaft(SHF.DEFAULT_STATIONS);
  assert.equal(sum.envelope.width_mm, 2166);
  assert.equal(sum.envelope.depth_mm, 1791);
  const s0 = SHF.sectionMetrics(SHF.DEFAULT_STATIONS[0]);
  const s1 = SHF.sectionMetrics({ ...SHF.DEFAULT_STATIONS[0], rotation: 1 });
  assert.equal(s0.width_mm, s1.depth_mm);
  assert.equal(s0.depth_mm, s1.width_mm);
  assert.ok(Math.abs(s0.diag_mm - s1.diag_mm) < 1e-6);
  assert.equal(SHF.heightFixValidity({ source: "marker" }, { age_s: 12 }).valid, true);
  assert.equal(SHF.heightFixValidity({ source: "marker" }, { cart_b_moved: true }).valid, false);
  assert.equal(SHF.heightFixValidity({ source: "marker" }, { age_s: 320 }).valid, false);
  assert.equal(SHF.heightFixValidity({ source: "marker" }, { laser_drift_m: 0.018 }).valid, false);
  assert.equal(SHF.heightFixValidity({ source: "pit" }, { laser_drift_m: 0.018 }).valid, true);
});

test("detector port reproduces #20, #25, #50 dark paper edge, and #89 Tukey biweight", async () => {
  const S = await import("./figures/spotcore.mjs");
  const white = S.toU8(S.fillRect(S.paperFrame(640, 480, 0, [170, 178, 172], 0), 300, 200, 320, 220));
  const old = S.detectSpot(white, null, S.BEFORE_20.detect);
  assert.deepEqual([old.x, old.y], [309.5, 209.5]);
  assert.ok(S.detectSpot(white).none);
  const edge = S.detectSpot(S.toU8(S.addSpot(S.paperFrame(), 2, 240, 6, [5, 60, 10])));
  assert.equal(edge.reject_reason, "clipped");
  // #50 dark shaft paper edge
  const pf = S.paperFrame(640, 480, 4, [170, 178, 172], 1.5);
  S.fillRect(pf, 516, 0, 640, 480, [18, 20, 19]);
  S.addSpot(pf, 511, 240, 6, [5, 60, 10]);
  S.fillRect(pf, 516, 0, 640, 480, [18, 20, 19]);
  const pImg = S.toU8(pf);
  assert.equal(S.detectSpot(pImg, null, S.BEFORE_50.detect).usable, true);
  const pNew = S.detectSpot(pImg);
  assert.equal(pNew.reject_reason, "clipped");
  assert.equal(pNew.dark_edge_clipped, true);
  // #20 moving window
  const moving = Array.from({ length: 15 }, (_, i) => [100 + i * 0.03, [100 + i, 200]]);
  assert.equal(S.averageSpot(moving, 100.42, S.BEFORE_20.average).mean[0], 107);
  assert.equal(S.averageSpot(moving, 100.42).reason, "drift");
  // #25 aliased vibration
  const vib = Array.from({ length: 15 }, (_, i) => [100 + i / 30, [i % 3 === 0 ? 324 : 318, 240]]);
  assert.ok(S.averageSpot(vib, 100 + 14 / 30, S.BEFORE_25.average).stable);
  assert.equal(S.averageSpot(vib, 100 + 14 / 30).reason, "outliers");
  // #89 sub-floor micro-glitch vs Tukey biweight
  const gl = Array.from({ length: 15 }, (_, i) => [100 + i / 30, [i === 4 || i === 11 ? 321.45 : 320.0, 240]]);
  assert.ok(S.averageSpot(gl, 100 + 14 / 30, S.BEFORE_89.average).mean[0] > 320.15);
  const gNew = S.averageSpot(gl, 100 + 14 / 30);
  assert.ok(gNew.stable);
  assert.equal(gNew.biweight, true);
  assert.ok(Math.abs(gNew.mean[0] - 320.0) < 0.01, `biweight mean ${gNew.mean[0]}`);
});

test("defect screening port enforces boundary, undetermined flag, smoothing, and wide crops", () => {
  const bnd = DFL.classifyDefect([0.5, 0.5, 0, 0, 0, 0, 0, 0]);
  assert.equal(bnd.verdict, "abnormal");
  assert.equal(bnd.uncertain, false);
  const amb = DFL.classifyDefect(DFL.DEFECT_PRESETS.ambiguous.frames[0]);
  assert.equal(amb.verdict, "abnormal");
  assert.equal(amb.uncertain, true);
  assert.ok(amb.defect_share < 0.5);
  const rawFlicker = DFL.classifyDefect(DFL.DEFECT_PRESETS.flicker.frames[3]);
  const smFlicker = DFL.classifyDefect(DFL.smoothSequence(DFL.DEFECT_PRESETS.flicker.frames, 0.5)[3]);
  assert.equal(rawFlicker.verdict, "abnormal");
  assert.equal(smFlicker.verdict, "normal");
  const picked = DFL.pickWideView([DFL.DEFECT_PRESETS.wide.frames[0], DFL.DEFECT_PRESETS.wide.wideCrop]);
  assert.equal(DFL.classifyDefect(picked).verdict, "abnormal");
});

test("cart stop safety scenarios preserve TLA+ isolation and motion-proof invariants", () => {
  for (const [key, sc] of Object.entries(SFTY.STOP_SCENARIOS)) {
    for (const [i, step] of sc.steps.entries()) {
      assert.notEqual(step.cartB.phase, "confirmed_stationary", `${key}[${i}] Cart B must never confirm stationary without motion sensor`);
    }
  }
  const stale = SFTY.evaluateStep("stale_ack", 2).step;
  assert.equal(stale.cartA.phase, "command_sent");
  assert.equal(stale.cartA.staleAcks, 1);
  assert.equal(stale.cartB.phase, "controller_acked");
  const ls = SFTY.evaluateStep("laser_stale", 1).step;
  assert.equal(ls.cartA.phase, "controller_acked");
  const reset = SFTY.evaluateStep("estop_latch", 2).step;
  assert.equal(reset.cartA.latch, false);
  assert.equal(reset.cartB.latch, true);
});

test("both overviews expose cart selection and a keyboard-accessible photo viewer", () => {
  for (const html of [pages.index, introHtml]) {
    assert.equal((html.match(/<button [^>]*data-cart=/g) || []).length, 2);
    assert.ok(html.includes('<dialog class="photo-view"'));
    assert.ok(html.includes('aria-haspopup="dialog"'));
    assert.ok(html.includes('prefers-reduced-motion'));
  }
});

test("spatial modes and historical examples remain distinct in both languages", () => {
  const h = pages.spatial;
  assert.ok(h.indexOf('id="clearance"') < h.indexOf('id="two-points"'));
  assert.match(h, /<details class="archive">[\s\S]+?id="sp-shaft"[\s\S]+?<\/details>/);
  assert.ok(h.includes("Live station capture and Cart B height fixes have been retired"));
  assert.ok(introHtml.includes("原井道测站已停止采集"));
  for (const html of [h, introHtml]) {
    assert.ok(html.includes('class="refuge"'));
    assert.ok(html.includes('id="headroom"'));
    for (const dims of presets) assert.ok(html.includes(dims.join(" × ")));
  }
});

test("a measured fit takes priority over a blind candidate and insufficient height", () => {
  const deck = Array.from({length:14}, () => Array(11).fill(1000));
  for (const row of deck) row[0] = null;
  assert.deepEqual(findBox(deck,presets[0]),{status:"pass",x:1,y:0,cols:10,rows:14,height:1000});
  deck[0][1] = null;
  assert.equal(findBox(deck,presets[0]).status,"review");
  deck[6][5] = 999;
  assert.equal(findBox(deck,presets[0]).status,"fail");
  assert.equal(findBox(deck,[551,700,1000]).status,"fail");
});

test("only the legacy preset can rest on any face", () => {
  const deck = Array.from({length:16}, () => Array(12).fill(500));
  assert.equal(findBox(deck,presets[2]).status, "fail");
  assert.equal(findBox(deck,presets[2],true).status, "pass");
  deck[9][8] = null;
  assert.equal(findBox(deck,presets[2],true).status, "review");
});

test("channel changes outside green do not shift an accepted spot centroid", async () => {
  const S = await import("./figures/spotcore.mjs");
  const frame = S.toU8(S.addSpot(S.paperFrame(), 320, 240, 6, [5,60,10]));
  const a = S.detectSpot(frame);
  for (let y=235; y<245; y++) for (let x=320; x<325; x++) {
    frame.r[y*640+x] -= 20;
    frame.b[y*640+x] -= 20;
  }
  const b = S.detectSpot(frame);
  assert.ok(a.usable && b.usable);
  assert.deepEqual([b.x,b.y],[a.x,a.y]);
});
