// Figure core for the spatial page: one shaft scene in millimetres, the pinhole camera on Cart B's
// head, ray-cast depth with stereo noise, two-point adaptive MAD + Huber robust coordinate fusion
// (rail_measure/spatial/spatial_measurement.py), and car-top clearance with IMU plane leveling,
// 3x3 spatial support filtering, min_cell_above_points = 5, and unknown-space safety
// (rail_measure/geometry/car_top.py).
// World axes: x to the right, y up (against gravity), z away from the camera along the floor.
// Exported for build.test.mjs and inlined into the page as source text.

export const CAR_TOP_Y = -1050;
export const CLEAR_CFG = {
  ransac_threshold_mm: 15, min_reference_points: 150, min_reference_inlier_ratio: 0.6, max_reference_rms_mm: 12,
  max_reference_tilt_deg: 10, grid_rows: 6, grid_cols: 8, min_cell_valid_ratio: 0.3, min_cell_above_points: 5,
  cell_percentile: 5, surface_margin_mm: 30, min_known_ratio: 0.5, min_range_mm: 200, max_range_mm: 12000,
};
export const TWO_CFG = {
  average_frames: 10, min_valid_frames: 5, min_valid_ratio: 0.7, max_trailing_invalid: 3,
  edge_depth_spread_mm: 60, edge_depth_spread_ratio: 0.05, min_roi_valid_ratio: 0.3,
  point_z_std_max_mm: 20, point_z_std_max_ratio: 0.02,
  mad_min_frames: 6, mad_sigma_floor_mm: 5, mad_sigma_floor_ratio: 0.25, mad_outlier_sigma: 4, huber_delta: 1.345,
};
export const IMG = { w: 640, h: 400, f: 268.5 }; // 100° horizontal, simplified pinhole
export const POSE = { pitch: 5, yaw: 0, at: [0, 0, 0] };

/** Axis-aligned boxes [x0, x1, y0, y1, z0, z1]; layer orders the camera image, thin parts give no depth. */
export function sceneOf({ beamBottom = 700, glare = false, flying = false } = {}) {
  const Y = CAR_TOP_Y;
  const items = [
    { id: "wall", b: [-1700, 1700, -1700, 1600, 2300, 2400], layer: 0, tone: 0.42 },
    { id: "flange", b: [-75, 75, -1700, 1600, 2290, 2300], layer: 0.5, tone: 0.55 },
    { id: "blade", b: [-8, 8, -1700, 1600, 2200, 2290], layer: 0.6, tone: 0.7 },
    { id: "car", b: [-1100, 1100, Y - 60, Y, 250, 2150], layer: 1, tone: 0.5 },
    { id: "crosshead", b: [-1100, 1100, Y, Y + 120, 2080, 2150], layer: 2, tone: 0.6 },
    { id: "station", b: [350, 650, Y, Y + 220, 1000, 1250], layer: 2, tone: 0.72 },
    { id: "beam", b: [-1700, 1700, beamBottom, beamBottom + 260, 1250, 1450], layer: 2, tone: 0.62, glare },
  ];
  for (const [i, y] of [[0, -530], [1, 610]]) {
    for (const s of [-1, 1]) items.push({ id: `clip${i}${s > 0 ? "r" : "l"}`, b: s < 0 ? [-118, -62, y - 28, y + 28, 2272, 2290] : [62, 118, y - 28, y + 28, 2272, 2290], layer: 0.7, tone: 0.8 });
  }
  for (const z of [400, 1250, 2050]) items.push({ id: `post${z}`, b: [-1080, -1040, Y, Y + 1100, z - 20, z + 20], layer: 2, tone: 0.66 });
  items.push({ id: "rail-top", b: [-1084, -1036, Y + 1080, Y + 1120, 380, 2070], layer: 2, tone: 0.7 });
  items.push({ id: "rail-knee", b: [-1080, -1040, Y + 520, Y + 550, 380, 2070], layer: 2, tone: 0.66 });
  for (const x of [-330, -280, -230]) items.push({ id: `rope${x}`, b: [x - 7, x + 7, Y + 120, 1600, 2110, 2124], layer: 2, tone: 0.85, thin: true });
  items.flying = flying;
  return items;
}

export function cameraOf({ pitch = POSE.pitch, yaw = POSE.yaw, at = POSE.at } = {}) {
  const p = (pitch * Math.PI) / 180, q = (yaw * Math.PI) / 180;
  const fwd = [Math.sin(q) * Math.cos(p), Math.sin(p), Math.cos(q) * Math.cos(p)];
  const right = [Math.cos(q), 0, -Math.sin(q)];
  const down = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  return { at, fwd, right, down };
}

/** World point → pixel [u, v, depth along the optical axis]. */
export function project(cam, p) {
  const d = [p[0] - cam.at[0], p[1] - cam.at[1], p[2] - cam.at[2]];
  const z = d[0] * cam.fwd[0] + d[1] * cam.fwd[1] + d[2] * cam.fwd[2];
  const x = d[0] * cam.right[0] + d[1] * cam.right[1] + d[2] * cam.right[2];
  const y = d[0] * cam.down[0] + d[1] * cam.down[1] + d[2] * cam.down[2];
  return [IMG.w / 2 + (IMG.f * x) / z, IMG.h / 2 + (IMG.f * y) / z, z];
}

export function rayOf(cam, u, v) {
  const x = (u - IMG.w / 2) / IMG.f, y = (v - IMG.h / 2) / IMG.f;
  const d = [0, 1, 2].map((i) => cam.fwd[i] + cam.right[i] * x + cam.down[i] * y);
  const n = Math.hypot(d[0], d[1], d[2]);
  return d.map((c) => c / n);
}

function hitBox(o, d, b) {
  let t0 = 0, t1 = Infinity, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    const lo = b[i * 2], hi = b[i * 2 + 1];
    if (Math.abs(d[i]) < 1e-12) { if (o[i] < lo || o[i] > hi) return null; continue; }
    let ta = (lo - o[i]) / d[i], tb = (hi - o[i]) / d[i];
    let s = -1;
    if (ta > tb) { [ta, tb] = [tb, ta]; s = 1; }
    if (ta > t0) { t0 = ta; axis = i; sign = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  return axis < 0 ? null : { t: t0, axis, sign };
}

/** Deterministic per-pixel noise in [-1, 1]. */
export const hash = (u, v) => {
  const s = Math.sin(u * 127.1 + v * 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

function median(vals) {
  const s = Float64Array.from(vals).sort();
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

function percentile(values, pct) {
  const s = [...values].sort((a, b) => a - b);
  const i = (pct / 100) * (s.length - 1);
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

/** Depth at a pixel: nearest surface, with stereo noise growing with range². Thin parts and glare give none. */
export function depthAt(scene, cam, u, v, { noise = true, frameIdx = 0 } = {}) {
  const d = rayOf(cam, u, v);
  let best = null;
  for (const it of scene) {
    const h = hitBox(cam.at, d, it.b);
    if (h && (!best || h.t < best.t)) best = { ...h, it };
  }
  if (!best) return { valid: false, reason: "nothing" };
  const n = [0, 0, 0];
  n[best.axis] = best.sign;
  if (best.it.thin) return { valid: false, reason: "thin", item: best.it.id };
  if (best.it.glare && best.axis === 1 && best.sign < 0) return { valid: false, reason: "glare", item: best.it.id };
  const zc = best.t * (d[0] * cam.fwd[0] + d[1] * cam.fwd[1] + d[2] * cam.fwd[2]);
  if (best.t < CLEAR_CFG.min_range_mm || best.t > CLEAR_CFG.max_range_mm) return { valid: false, reason: "range" };
  const sigma = noise ? 1.2e-6 * zc * zc : 0;
  const jitter = sigma * hash(u + frameIdx * 17.3, v + frameIdx * 31.1);
  const t = best.t + (jitter * best.t) / zc;
  const zOut = zc + jitter;
  return { valid: true, p: [cam.at[0] + d[0] * t, cam.at[1] + d[1] * t, cam.at[2] + d[2] * t], t, zc: zOut, item: best.it.id, n };
}

/** Host ROI stats (5×5 px patch): valid_ratio and P90 − P10 edge depth spread. */
export function roiDepthStats(scene, cam, u, v) {
  const zs = [];
  let total = 0;
  for (let dv = -4; dv <= 4; dv += 2) for (let du = -4; du <= 4; du += 2) {
    const pu = Math.max(0, Math.min(IMG.w - 1, u + du));
    const pv = Math.max(0, Math.min(IMG.h - 1, v + dv));
    total++;
    const d = depthAt(scene, cam, pu, pv, { noise: false });
    if (d.valid) zs.push(d.zc);
  }
  const valid_ratio = total ? zs.length / total : 0;
  if (!zs.length) return { valid_ratio: 0, spread: null, median: null };
  return { valid_ratio, spread: percentile(zs, 90) - percentile(zs, 10), median: median(zs) };
}

/** Distance-scaled robust Z scale using odd-unbiased MAD (spatial_measurement.py:_robust_z_scale). */
export function robustZScale(zs, med) {
  const diffs = zs.map((z) => Math.abs(z - med)).sort((a, b) => a - b);
  const trimmed = diffs.length % 2 === 1 && diffs.length > 1 ? diffs.slice(1) : diffs;
  const mad = median(trimmed);
  const zStdLim = Math.max(TWO_CFG.point_z_std_max_mm, TWO_CFG.point_z_std_max_ratio * Math.abs(med));
  const floor = Math.max(TWO_CFG.mad_sigma_floor_mm, TWO_CFG.mad_sigma_floor_ratio * zStdLim);
  return Math.max(1.4826 * mad, floor);
}

/** Huber-weighted 3D point fusion with one scalar weight per frame (spatial_measurement.py:_robust_point). */
export function robustPoint(points) {
  if (points.length < TWO_CFG.mad_min_frames) {
    return [0, 1, 2].map((i) => points.reduce((s, p) => s + p[i], 0) / points.length);
  }
  const zs = points.map((p) => p[2]);
  const medZ = median(zs);
  const scale = robustZScale(zs, medZ);
  let wSum = 0, sx = 0, sy = 0, sz = 0;
  for (const [x, y, z] of points) {
    const r = Math.abs(z - medZ) / scale;
    const w = r <= TWO_CFG.huber_delta ? 1 : TWO_CFG.huber_delta / r;
    wSum += w; sx += w * x; sy += w * y; sz += w * z;
  }
  return wSum > 0 ? [sx / wSum, sy / wSum, sz / wSum] : [0, 1, 2].map((i) => points.reduce((s, p) => s + p[i], 0) / points.length);
}

/** Two points: host edge/sparsity check + 10-frame adaptive MAD outlier filter + Huber 3D fusion. */
export function twoPoint(scene, cam, a, b, { spike = false, windowSize = TWO_CFG.average_frames } = {}) {
  const p0 = depthAt(scene, cam, a[0], a[1], { noise: false });
  const q0 = depthAt(scene, cam, b[0], b[1], { noise: false });
  const sp = roiDepthStats(scene, cam, a[0], a[1]);
  const sq = roiDepthStats(scene, cam, b[0], b[1]);
  const check = (pt, st) => {
    if (!pt.valid) return pt;
    if (st.valid_ratio < TWO_CFG.min_roi_valid_ratio) return { valid: false, reason: "sparse", spread: st.spread };
    const lim = Math.max(TWO_CFG.edge_depth_spread_mm, TWO_CFG.edge_depth_spread_ratio * pt.zc);
    if (st.spread != null && st.spread > lim) return { valid: false, reason: "edge", spread: st.spread, edgeLim: lim };
    return { ...pt, spread: st.spread };
  };
  const cp = check(p0, sp), cq = check(q0, sq);
  if (!cp.valid || !cq.valid) return { ok: false, p: cp, q: cq };

  const frames = [];
  const dA = rayOf(cam, a[0], a[1]), dB = rayOf(cam, b[0], b[1]);
  for (let f = 0; f < windowSize; f++) {
    const pf = depthAt(scene, cam, a[0], a[1], { frameIdx: f });
    const qf = depthAt(scene, cam, b[0], b[1], { frameIdx: f });
    let pPt = pf.p, qPt = qf.p;
    if (spike && f === 2) {
      // Stray stereo mismatch (+340 mm along P2 ray): caught by adaptive MAD gate.
      const t2 = qf.t + 340;
      qPt = [cam.at[0] + dB[0] * t2, cam.at[1] + dB[1] * t2, cam.at[2] + dB[2] * t2];
    } else if (spike && f === 6) {
      // Edge-of-threshold skew (+38 mm along P2 ray): survives MAD, downweighted by Huber delta=1.345.
      const t2 = qf.t + 38;
      qPt = [cam.at[0] + dB[0] * t2, cam.at[1] + dB[1] * t2, cam.at[2] + dB[2] * t2];
    }
    frames.push([pPt, qPt]);
  }
  const naiveMean = (idx) => [0, 1, 2].map((k) => frames.reduce((s, fr) => s + fr[idx][k], 0) / frames.length);
  const np1 = naiveMean(0), np2 = naiveMean(1);
  const naiveD = Math.hypot(np2[0] - np1[0], np2[1] - np1[1], np2[2] - np1[2]);

  // Adaptive distance-scaled MAD filter (spatial_measurement.py:_stable_spatial_frames_with_mask)
  const zSeries = [0, 1].map((i) => frames.map((fr) => fr[i][2]));
  const meds = zSeries.map(median);
  const limits = zSeries.map((zs, i) => {
    const hard = 3 * Math.max(TWO_CFG.point_z_std_max_mm, TWO_CFG.point_z_std_max_ratio * Math.abs(meds[i]));
    return frames.length >= TWO_CFG.mad_min_frames ? Math.min(hard, TWO_CFG.mad_outlier_sigma * robustZScale(zs, meds[i])) : hard;
  });
  const kept = frames.filter((fr) => [0, 1].every((i) => Math.abs(fr[i][2] - meds[i]) <= limits[i]));
  const fp1 = robustPoint(kept.map((fr) => fr[0]));
  const fp2 = robustPoint(kept.map((fr) => fr[1]));
  const dx = fp2[0] - fp1[0], dy = fp2[1] - fp1[1], dz = fp2[2] - fp1[2];
  const D = Math.hypot(dx, dy, dz);
  const stdOf = (arr) => {
    if (arr.length < 2) return 0;
    const m = arr.reduce((s, v) => s + v, 0) / arr.length;
    return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
  };
  const zStd = [0, 1].map((i) => stdOf(kept.map((fr) => fr[i][2])));
  return {
    ok: true,
    p: { ...cp, p: fp1, zc: fp1[2] },
    q: { ...cq, p: fp2, zc: fp2[2] },
    D, dv: dy, dh: Math.hypot(dx, dz),
    naiveD, keptCount: kept.length, totalCount: frames.length, droppedCount: frames.length - kept.length,
    zStd, spreads: [cp.spread ?? 0, cq.spread ?? 0],
  };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RANSAC plane through points: returns { n, c, inliers, inlierPts, rms } with n·p = c, or null. */
export function ransacPlane(pts, thr, iters = 200, seed = 0) {
  if (pts.length < 3) return null;
  const rnd = mulberry(seed + 11);
  let best = null;
  for (let k = 0; k < iters; k++) {
    const [a, b, c] = [0, 1, 2].map(() => pts[Math.floor(rnd() * pts.length)]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-9) continue;
    n = n.map((x) => x / len);
    const cc = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
    let count = 0;
    for (const p of pts) if (Math.abs(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - cc) <= thr) count++;
    if (!best || count > best.count) best = { n, c: cc, count };
  }
  if (!best) return null;
  const inl = pts.filter((p) => Math.abs(best.n[0] * p[0] + best.n[1] * p[1] + best.n[2] * p[2] - best.c) <= thr);
  const rms = Math.sqrt(inl.reduce((s, p) => s + (best.n[0] * p[0] + best.n[1] * p[1] + best.n[2] * p[2] - best.c) ** 2, 0) / inl.length);
  return { n: best.n, c: best.c, inliers: inl.length, inlierPts: inl, rms };
}

/**
 * measure_frame() (rail_measure/geometry/car_top.py):
 * 1. Fit reference plane by RANSAC, check inlier ratio/RMS/tilt, and IMU-level n = up, c = median(inliers · up).
 * 2. Sample upper box into 6 × 8 grid, apply 3×3 spatial neighborhood support filter (min 2 agreeing neighbors
 *    within max(60 mm, 5%·Z)) to reject isolated flying depth pixels.
 * 3. Cells with < 30% valid depth OR (< min_cell_above_points = 5 supported points above 30 mm) stay unknown.
 * 4. Take 5th percentile vertical clearance per cell; warn on unknown or excluded cells.
 */
export function clearance(scene, cam, base, over, cfg = CLEAR_CFG, stride = 4) {
  const up = [0, 1, 0];
  const pts = [];
  for (let v = base[1]; v < base[3]; v += stride) for (let u = base[0]; u < base[2]; u += stride) {
    const d = depthAt(scene, cam, u, v);
    if (d.valid) pts.push(d.p);
  }
  if (pts.length < cfg.min_reference_points) return { ok: false, code: "base_sparse", reason: "Too little valid depth in the reference box", points: pts.length };
  const fit = ransacPlane(pts, cfg.ransac_threshold_mm);
  if (!fit) return { ok: false, code: "base_not_planar", reason: "Reference box is not a plane" };
  const ratio = fit.inliers / pts.length;
  let n = fit.n, c = fit.c;
  if (n[1] < 0) { n = n.map((x) => -x); c = -c; }
  const tilt = (Math.acos(Math.min(1, n[1])) * 180) / Math.PI;
  const reference = { points: pts.length, inliers: fit.inliers, ratio, rms: fit.rms, tilt };
  if (ratio < cfg.min_reference_inlier_ratio) return { ok: false, code: "base_not_planar", reason: "Reference box is not flat or holds equipment", reference };
  if (fit.rms > cfg.max_reference_rms_mm) return { ok: false, code: "base_rms", reason: `Reference fit RMS ${fit.rms.toFixed(0)} mm is too high`, reference };
  if (tilt > cfg.max_reference_tilt_deg) return { ok: false, code: "base_tilt", reason: `Reference plane tilts ${tilt.toFixed(1)}°`, reference };

  // PR #49 IMU plane leveling: lock plane normal to gravity up and take median inlier elevation.
  n = up.slice();
  c = median(fit.inlierPts.map((p) => p[1]));

  const rows = cfg.grid_rows, cols = cfg.grid_cols;
  const us = [], vs = [];
  for (let u = over[0]; u < over[2]; u += stride) us.push(u);
  for (let v = over[1]; v < over[3]; v += stride) vs.push(v);
  const gw = us.length, gh = vs.length;
  const gridSample = new Array(gw * gh);
  const rnd = mulberry(42);
  let flyingInjected = 0;

  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const u = us[gx], v = vs[gy];
    let d = depthAt(scene, cam, u, v);
    if (scene.flying && d.valid && rnd() < 0.035) {
      // Isolated flying pixel 700 mm closer than real beam (bogus low-clearance spike)
      const ray = rayOf(cam, u, v);
      const tBad = Math.max(cfg.min_range_mm + 50, d.t - 700);
      const pBad = [cam.at[0] + ray[0] * tBad, cam.at[1] + ray[1] * tBad, cam.at[2] + ray[2] * tBad];
      const zcBad = tBad * (ray[0] * cam.fwd[0] + ray[1] * cam.fwd[1] + ray[2] * cam.fwd[2]);
      d = { valid: true, p: pBad, t: tBad, zc: zcBad, flying: true };
      flyingInjected++;
    }
    gridSample[gy * gw + gx] = d;
  }

  // PR #49 3×3 spatial neighborhood support filter (min_neighbors = 2, tol = max(60 mm, 5% * Z))
  const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ total: 0, valid: 0, rawAbove: 0, d: [], at: [] })));
  let flyingFiltered = 0;
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const r = Math.min(rows - 1, Math.floor(((vs[gy] - over[1]) * rows) / (over[3] - over[1])));
    const k = Math.min(cols - 1, Math.floor(((us[gx] - over[0]) * cols) / (over[2] - over[0])));
    const cell = cells[r][k];
    cell.total++;
    const d = gridSample[gy * gw + gx];
    if (!d.valid) continue;
    cell.valid++;
    const h = d.p[1] - c;
    if (h < cfg.surface_margin_mm) continue;
    cell.rawAbove++;
    const tol = Math.max(60, 0.05 * d.zc);
    let agree = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const ny = gy + dy, nx = gx + dx;
      if (ny < 0 || ny >= gh || nx < 0 || nx >= gw) continue;
      const nb = gridSample[ny * gw + nx];
      if (nb.valid && Math.abs(nb.zc - d.zc) <= tol) agree++;
    }
    if (agree >= 2) { cell.d.push(h); cell.at.push(d.p); }
    else flyingFiltered++;
  }

  const values = [], states = [], locs = [];
  const minAboveCfg = Math.max(1, cfg.min_cell_above_points || 5);
  for (let r = 0; r < rows; r++) {
    values.push([]); states.push([]); locs.push([]);
    for (let k = 0; k < cols; k++) {
      const cell = cells[r][k];
      if (!cell.total || cell.valid / cell.total < cfg.min_cell_valid_ratio) { values[r].push(null); states[r].push("unknown"); locs[r].push(null); continue; }
      if (cell.rawAbove === 0) { values[r].push(null); states[r].push("excluded"); locs[r].push(null); continue; }
      if (cell.d.length < Math.min(minAboveCfg, cell.total)) { values[r].push(null); states[r].push("unknown"); locs[r].push(null); continue; }
      const val = percentile(cell.d, cfg.cell_percentile);
      let pick = 0;
      cell.d.forEach((h, i) => { if (Math.abs(h - val) < Math.abs(cell.d[pick] - val)) pick = i; });
      values[r].push(val); states[r].push("measured"); locs[r].push(cell.at[pick]);
    }
  }
  const flat = states.flat();
  const measured = flat.filter((s) => s === "measured").length, unknown = flat.filter((s) => s === "unknown").length, excluded = flat.filter((s) => s === "excluded").length;
  const unknownRatio = measured + unknown ? unknown / (measured + unknown) : 0;
  if (measured + unknown === 0) return { ok: false, code: "over_none", reason: "Nothing above the reference plane in the upper box", reference };
  if (1 - unknownRatio < cfg.min_known_ratio) return { ok: false, code: "over_sparse", reason: "Too little valid depth above; unknown space is not clearance", reference, grid: { rows, cols, values, states } };
  let low = null;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) if (states[r][k] === "measured" && (!low || values[r][k] < values[low[0]][low[1]])) low = [r, k];
  if (!low) return { ok: false, code: "over_none", reason: "Nothing above the reference plane in the upper box", reference };
  const warnings = [];
  if (excluded) warnings.push(`${excluded} cell(s) below the ${cfg.surface_margin_mm} mm margin (excluded); verify flush protrusions with a straightedge`);
  if (unknown) {
    warnings.push(`Unknown area ${Math.round(unknownRatio * 100)}%: the lowest limit may lie in an unmeasured part; check on site`);
    const near = [-1, 0, 1].some((dr) => [-1, 0, 1].some((dc) => (dr || dc) && states[low[0] + dr]?.[low[1] + dc] === "unknown"));
    if (near) warnings.push("The lowest cell borders unmeasured cells; the true minimum may be smaller");
  }
  return {
    ok: true, min: values[low[0]][low[1]], lowest: low, at: locs[low[0]][low[1]],
    grid: { rows, cols, values, states, locs }, reference, unknownRatio, plane: { n, c },
    warnings, flyingInjected, flyingFiltered, imuLeveled: true,
  };
}

export const spatialCoreScript = `
const SC = (() => {
const CAR_TOP_Y = ${CAR_TOP_Y}, CLEAR_CFG = ${JSON.stringify(CLEAR_CFG)}, TWO_CFG = ${JSON.stringify(TWO_CFG)}, IMG = ${JSON.stringify(IMG)}, POSE = ${JSON.stringify(POSE)};
${[sceneOf, cameraOf, project, rayOf, hitBox, median, percentile, depthAt, roiDepthStats, robustZScale, robustPoint, twoPoint, mulberry, ransacPlane, clearance].map(String).join("\n")}
const hash = ${hash.toString()};
return { CAR_TOP_Y, CLEAR_CFG, TWO_CFG, IMG, POSE, sceneOf, cameraOf, project, rayOf, depthAt, roiDepthStats, robustZScale, robustPoint, twoPoint, clearance, hash };
})();
`;
