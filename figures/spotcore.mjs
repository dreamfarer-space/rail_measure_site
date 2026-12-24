// Figure core shared by the spot lab and the quality-gate figure: a JavaScript port of
// detect_spot() (rail_measure/verticality/spot_detection.py) and average_spot_detail()
// (rail_measure/verticality/spot_filter.py), plus the synthetic paper frames used for
// issues #20, #25, #50, and #89. Exported for build.test.mjs and inlined into the page.

export const DETECTION = {
  min_contrast: 25, noise_k: 6, min_area: 4, max_area: 6000, max_aspect: 3, min_fill: 0.3,
  min_green_excess: 10, saturation_level: 250, max_saturated_frac: 0.2, min_halo_px: 8,
  track_gate_px: 40, max_competing_ratio: 0.5,
  local_bg: true, chroma: true, dark_edge: true,
};

export const AVERAGING = {
  window_sec: 0.5, min_samples: 5, mad_k: 3.5, mad_floor_px: 0.5, fine_mad_floor_px: 0.2,
  max_outlier_fraction: 0.15, max_std_px: 2.5, max_drift_px: 2, max_drift_rate_px_s: 3.5,
  min_span_sec: 0.1, drift_t: 3, tukey_c: 4.685,
};

// Historical rule snapshots for side-by-side probe comparisons:
// #20 added halo, tracking, clip and stillness gates;
// #25 raised the MAD floor from 0.1 to 0.5 px and capped outlier culling at 15%;
// #50 added 4x morphological local background and dark paper-edge clip detection;
// #89/#96 added chroma-gain centroid weights, min span, drift rate, and Tukey biweight mean.
export const BEFORE_20 = {
  detect: { legacy: true, local_bg: false, chroma: false, dark_edge: false },
  average: { mad_floor_px: 0.1, fine_mad_floor_px: 0, max_outlier_fraction: -1, max_std_px: 0, max_drift_px: 0, max_drift_rate_px_s: 0, min_span_sec: 0 },
};
export const BEFORE_25 = {
  detect: { local_bg: false, chroma: false, dark_edge: false },
  average: { mad_floor_px: 0.1, fine_mad_floor_px: 0, max_outlier_fraction: -1, max_drift_rate_px_s: 0, min_span_sec: 0 },
};
export const BEFORE_50 = {
  detect: { local_bg: false, chroma: false, dark_edge: false },
  average: { fine_mad_floor_px: 0, max_drift_rate_px_s: 0, min_span_sec: 0 },
};
export const BEFORE_89 = {
  detect: { chroma: false },
  average: { fine_mad_floor_px: 0, max_drift_rate_px_s: 0, min_span_sec: 0 },
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Back of the white paper: flat BGR plus Gaussian noise, as float channels. */
export function paperFrame(w = 640, h = 480, seed = 0, bgr = [170, 178, 172], noise = 2) {
  const rand = mulberry32(seed + 1);
  const ch = bgr.map(() => new Float32Array(w * h));
  for (let c = 0; c < 3; c++) {
    const a = ch[c];
    for (let i = 0; i < a.length; i += 2) {
      const u = Math.max(rand(), 1e-12), v = rand();
      const m = Math.sqrt(-2 * Math.log(u)) * noise;
      a[i] = bgr[c] + m * Math.cos(2 * Math.PI * v);
      if (i + 1 < a.length) a[i + 1] = bgr[c] + m * Math.sin(2 * Math.PI * v);
    }
  }
  return { w, h, ch };
}

/** Adds a Gaussian spot with BGR amplitude; (60, 400, 90) saturates the core, (5, 60, 10) does not. */
export function addSpot(f, cx, cy, sigma = 6, amp = [60, 400, 90]) {
  const r = Math.ceil(sigma * 5);
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(f.w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(f.h - 1, Math.ceil(cy + r));
  const k = 1 / (2 * sigma * sigma);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const g = Math.exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) * k);
      const i = y * f.w + x;
      for (let c = 0; c < 3; c++) f.ch[c][i] += amp[c] * g;
    }
  }
  return f;
}

/** img[y0:y1, x0:x1] = value (number or [b, g, r]). */
export function fillRect(f, x0, y0, x1, y1, value = 255) {
  const bgr = Array.isArray(value) ? value : [value, value, value];
  const xa = Math.max(0, Math.floor(x0)), xb = Math.min(f.w, Math.ceil(x1));
  const ya = Math.max(0, Math.floor(y0)), yb = Math.min(f.h, Math.ceil(y1));
  for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
    const i = y * f.w + x;
    for (let c = 0; c < 3; c++) f.ch[c][i] = bgr[c];
  }
  return f;
}

/** np.clip(img, 0, 255).astype(np.uint8): clip, then truncate. */
export function toU8(f) {
  const ch = f.ch.map((a) => {
    const o = new Uint8Array(a.length);
    for (let i = 0; i < a.length; i++) { const v = a[i]; o[i] = v <= 0 ? 0 : v >= 255 ? 255 : v | 0; }
    return o;
  });
  return { w: f.w, h: f.h, b: ch[0], g: ch[1], r: ch[2] };
}

function median(values) {
  const s = Float64Array.from(values).sort();
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

function percentile(values, pct) {
  const s = Float64Array.from(values).sort();
  const i = (pct / 100) * (s.length - 1);
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

// Separable 1D morphological min/max filter in O(W*H) using a sliding monotonic deque.
function morph1D(src, w, h, k, isMax, horiz) {
  const r = k >> 1;
  const out = new Uint8Array(w * h);
  const q = new Int32Array(Math.max(w, h) + k);
  if (horiz) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let head = 0, tail = 0;
      for (let x = -r; x < w + r; x++) {
        const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
        const v = src[row + cx];
        while (tail > head) {
          const prev = src[row + Math.max(0, Math.min(w - 1, q[tail - 1]))];
          if (isMax ? prev <= v : prev >= v) tail--; else break;
        }
        q[tail++] = x;
        const outX = x - r;
        if (outX >= 0 && outX < w) {
          while (q[head] < outX - r) head++;
          out[row + outX] = src[row + Math.max(0, Math.min(w - 1, q[head]))];
        }
      }
    }
  } else {
    for (let x = 0; x < w; x++) {
      let head = 0, tail = 0;
      for (let y = -r; y < h + r; y++) {
        const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
        const v = src[cy * w + x];
        while (tail > head) {
          const prev = src[Math.max(0, Math.min(h - 1, q[tail - 1])) * w + x];
          if (isMax ? prev <= v : prev >= v) tail--; else break;
        }
        q[tail++] = y;
        const outY = y - r;
        if (outY >= 0 && outY < h) {
          while (q[head] < outY - r) head++;
          out[outY * w + x] = src[Math.max(0, Math.min(h - 1, q[head])) * w + x];
        }
      }
    }
  }
  return out;
}

function morphRect(src, w, h, k, isMax) {
  return morph1D(morph1D(src, w, h, k, isMax, true), w, h, k, isMax, false);
}

function median3x3(src, w, h) {
  const out = new Uint8Array(w * h);
  const buf = new Uint8Array(9);
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0, yp = y + 1 < h ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0, xp = x + 1 < w ? x + 1 : w - 1;
      buf[0] = src[ym * w + xm]; buf[1] = src[ym * w + x]; buf[2] = src[ym * w + xp];
      buf[3] = src[y * w + xm]; buf[4] = src[y * w + x]; buf[5] = src[y * w + xp];
      buf[6] = src[yp * w + xm]; buf[7] = src[yp * w + x]; buf[8] = src[yp * w + xp];
      buf.sort();
      out[y * w + x] = buf[4];
    }
  }
  return out;
}

/** 4x downsampled morphological opening background estimate (_estimate_local_background). */
function estimateLocalBg(g, w, h, maxArea) {
  const ds = Math.min(w, h) >= 16 ? 4 : 1;
  const sw = Math.ceil(w / ds), sh = Math.ceil(h / ds);
  const small = new Uint8Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) for (let sx = 0; sx < sw; sx++) small[sy * sw + sx] = g[sy * ds * w + sx * ds];
  const diam = 2 * Math.sqrt(Math.max(1, maxArea) / Math.PI);
  const k = Math.max(3, Math.ceil(diam / ds) | 1);
  const smooth = Math.min(sw, sh) >= 3 ? median3x3(small, sw, sh) : small;
  const bgS = morphRect(morphRect(smooth, sw, sh, k, false), sw, sh, k, true);
  const bgHi = ds > 1 ? morphRect(bgS, sw, sh, 3, true) : Uint8Array.from(bgS);
  const diff = new Float64Array(sw * sh);
  for (let i = 0; i < diff.length; i++) diff[i] = small[i] - bgHi[i];
  const medRes = median(diff);
  const absDiff = new Float64Array(diff.length);
  for (let i = 0; i < diff.length; i++) absDiff[i] = Math.abs(diff[i] - medRes);
  const noise = median(absDiff) * 1.4826;
  const shift = Math.max(0, medRes);
  if (shift >= 0.5) {
    const add = Math.round(shift);
    for (let i = 0; i < bgHi.length; i++) bgHi[i] = Math.min(255, bgHi[i] + add);
  }
  const bgMap = new Uint8Array(w * h);
  if (ds === 1) {
    bgMap.set(bgHi);
  } else {
    for (let y = 0; y < h; y++) {
      const fy = (y + 0.5) / ds - 0.5;
      const y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
      const y1 = Math.min(sh - 1, y0 + 1);
      const wy = Math.max(0, Math.min(1, fy - y0));
      for (let x = 0; x < w; x++) {
        const fx = (x + 0.5) / ds - 0.5;
        const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx)));
        const x1 = Math.min(sw - 1, x0 + 1);
        const wx = Math.max(0, Math.min(1, fx - x0));
        const top = bgHi[y0 * sw + x0] * (1 - wx) + bgHi[y0 * sw + x1] * wx;
        const bot = bgHi[y1 * sw + x0] * (1 - wx) + bgHi[y1 * sw + x1] * wx;
        bgMap[y * w + x] = Math.round(top * (1 - wy) + bot * wy);
      }
    }
  }
  const bgLo = ds > 1 ? morphRect(bgS, sw, sh, 3, false) : bgS;
  return { bgMap, bgLo, sw, sh, noise, ds };
}

/**
 * detect_spot(): local morphological opening background, size/shape/halo/colour gates,
 * tracking/energy selection, chroma-gain-compensated centroid weights (suppressing white
 * glare and ArUco black ink), and frame-edge + dark paper-edge clipping detection.
 */
export function detectSpot(img, prev = null, params = {}) {
  const p = { ...DETECTION, ...params };
  const { w, h, g, r, b } = img;
  let bgMap, bgLo = null, sw = 0, sh = 0, ds = 1, noise = 0, globalBg = 0;
  if (p.local_bg) {
    ({ bgMap, bgLo, sw, sh, noise, ds } = estimateLocalBg(g, w, h, p.max_area));
  } else {
    const sample = [];
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) sample.push(g[y * w + x]);
    globalBg = median(sample);
    noise = median(sample.map((v) => Math.abs(v - globalBg))) * 1.4826;
    bgMap = null;
  }
  const threshold = Math.max(p.min_contrast, p.noise_k * noise);
  const bgAt = (idx) => (bgMap ? bgMap[idx] : globalBg);

  const labels = new Int32Array(w * h);
  const comps = [];
  const stack = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (labels[i] || g[i] - bgAt(i) <= threshold) continue;
    const id = comps.length + 1;
    let top = 0, area = 0, minx = w, miny = h, maxx = 0, maxy = 0;
    stack[top++] = i;
    labels[i] = id;
    while (top) {
      const j = stack[--top];
      const x = j % w, y = (j - x) / w;
      area++;
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const k = yy * w + xx;
          if (!labels[k] && g[k] - bgAt(k) > threshold) { labels[k] = id; stack[top++] = k; }
        }
      }
    }
    comps.push({ label: id, bbox: [minx, miny, maxx - minx + 1, maxy - miny + 1], area });
  }
  if (!comps.length) return null;
  comps.sort((a, c) => c.area - a.area);

  const considered = [];
  const candidates = [];
  for (const c of comps.slice(0, 50)) {
    const [x, y, bw, bh] = c.bbox;
    const reject = (why) => considered.push({ bbox: c.bbox, why });
    if (c.area < p.min_area || c.area > p.max_area) { reject("size"); continue; }
    if (Math.max(bw, bh) / Math.max(1, Math.min(bw, bh)) > p.max_aspect) { reject("aspect"); continue; }
    if (c.area / (bw * bh) < p.min_fill) { reject("fill"); continue; }
    let sat = 0, unsat = 0, ge = 0, peak = 0, energy = 0;
    for (let yy = y; yy < y + bh; yy++) {
      for (let xx = x; xx < x + bw; xx++) {
        const k = yy * w + xx;
        if (labels[k] !== c.label) continue;
        const gg = g[k];
        if (gg > peak) peak = gg;
        energy += Math.max(0, gg - bgAt(k));
        if (gg >= p.saturation_level) sat++;
        else { unsat++; ge += gg - Math.max(r[k], b[k]); }
      }
    }
    const greenExcess = unsat ? ge / unsat : NaN;
    if (p.legacy) {
      if (unsat && greenExcess < p.min_green_excess) { reject("colour"); continue; }
    } else {
      if (unsat < p.min_halo_px) { reject("halo"); continue; }
      if (greenExcess < p.min_green_excess) { reject("colour"); continue; }
    }
    const cand = { label: c.label, bbox: c.bbox, area: c.area, peak, energy, halo: unsat, saturated_frac: sat / c.area, green_excess: greenExcess };
    candidates.push(cand);
    considered.push({ bbox: c.bbox, why: null, cand });
  }
  if (!candidates.length) return { none: true, considered, background: bgMap ? bgAt((h >> 1) * w + (w >> 1)) : globalBg, threshold };

  let best = null;
  let tracked = false;
  if (prev && !p.legacy) {
    const near = candidates.filter((c) => {
      const [x, y, bw, bh] = c.bbox;
      return Math.hypot(x + bw / 2 - prev[0], y + bh / 2 - prev[1]) <= p.track_gate_px;
    });
    if (near.length) { best = near.reduce((a, c) => (c.energy > a.energy ? c : a)); tracked = true; }
  }
  if (!best) best = candidates.reduce((a, c) => (c.energy > a.energy ? c : a));
  const others = candidates.filter((c) => c !== best).map((c) => c.energy);
  const competing = others.length && best.energy > 0 ? Math.max(...others) / best.energy : 0;

  const [x, y, bw, bh] = best.bbox;
  const pad = Math.max(2, Math.floor(0.25 * Math.max(bw, bh)));
  const xa = Math.max(0, x - pad), ya = Math.max(0, y - pad);
  const xb = Math.min(w, x + bw + pad), yb = Math.min(h, y + bh + pad);
  const ww = xb - xa, wh = yb - ya, wn = ww * wh;
  const rawW = new Float64Array(wn);
  const validM = new Uint8Array(wn);
  const coreM = new Uint8Array(wn);
  let chromaGain = null;

  if (p.chroma && !p.legacy) {
    const rbWin = new Float64Array(wn), gWin = new Float64Array(wn), exWin = new Float64Array(wn);
    const bgMask = new Uint8Array(wn);
    let anyBg = false;
    for (let ly = 0; ly < wh; ly++) for (let lx = 0; lx < ww; lx++) {
      const wi = ly * ww + lx, k = (ya + ly) * w + (xa + lx);
      const gg = g[k], rb = 0.5 * (r[k] + b[k]), ex = gg - bgAt(k);
      gWin[wi] = gg; rbWin[wi] = rb; exWin[wi] = ex;
      if (labels[k] === best.label) coreM[wi] = 1;
      if (labels[k] === 0 && ex < 0.5 * threshold) { bgMask[wi] = 1; anyBg = true; }
    }
    if (!anyBg) for (let ly = 0; ly < wh; ly++) for (let lx = 0; lx < ww; lx++) {
      const wi = ly * ww + lx;
      if (labels[(ya + ly) * w + (xa + lx)] === 0) { bgMask[wi] = 1; anyBg = true; }
    }
    const unsatBg = [], fallbackBg = [];
    if (anyBg) {
      for (let wi = 0; wi < wn; wi++) {
        if (!bgMask[wi] || rbWin[wi] < 10) continue;
        fallbackBg.push(wi);
        if (rbWin[wi] < 235 && gWin[wi] < 245) unsatBg.push(wi);
      }
    }
    const refBg = unsatBg.length >= 8 ? unsatBg : fallbackBg;
    const chromaNet = new Float64Array(wn);
    if (refBg.length) {
      const rbRef = percentile(refBg.map((wi) => rbWin[wi]), 75);
      const brightFloor = Math.max(10, 0.6 * rbRef);
      const brightBg = refBg.filter((wi) => rbWin[wi] >= brightFloor);
      if (brightBg.length) {
        const exCut = percentile(brightBg.map((wi) => exWin[wi]), 30);
        const lim = Math.max(0, Math.min(0.1 * threshold, exCut));
        const cleanBg = brightBg.filter((wi) => exWin[wi] <= lim);
        const samp = cleanBg.length >= 4 ? cleanBg : brightBg;
        chromaGain = Math.min(2, Math.max(0.5, median(samp.map((wi) => gWin[wi] / rbWin[wi]))));
        for (let wi = 0; wi < wn; wi++) chromaNet[wi] = gWin[wi] - chromaGain * rbWin[wi];
      }
    }
    if (chromaGain === null) {
      const bgCh = [];
      for (let wi = 0; wi < wn; wi++) if (bgMask[wi]) bgCh.push(gWin[wi] - rbWin[wi]);
      const baseCh = bgCh.length ? median(bgCh) : 0;
      for (let wi = 0; wi < wn; wi++) chromaNet[wi] = gWin[wi] - rbWin[wi] - baseCh;
    }
    const unsatCoreCh = [];
    let hasSatCore = false, maxCoreEx = 0;
    for (let wi = 0; wi < wn; wi++) {
      if (!coreM[wi]) continue;
      if (exWin[wi] > maxCoreEx) maxCoreEx = exWin[wi];
      if (gWin[wi] >= p.saturation_level) hasSatCore = true;
      else unsatCoreCh.push(chromaNet[wi]);
    }
    if (hasSatCore) {
      const coreFloor = unsatCoreCh.length ? percentile(unsatCoreCh, 95) : maxCoreEx;
      for (let wi = 0; wi < wn; wi++) if (coreM[wi] && gWin[wi] >= p.saturation_level && chromaNet[wi] < coreFloor) chromaNet[wi] = coreFloor;
    }
    let corePeak = 0;
    for (let wi = 0; wi < wn; wi++) if (coreM[wi] && chromaNet[wi] > corePeak) corePeak = chromaNet[wi];
    const cCut = Math.min(0.5 * threshold, 0.5 * Math.max(0, corePeak));
    for (let wi = 0; wi < wn; wi++) {
      rawW[wi] = chromaNet[wi] - cCut;
      const ly = (wi / ww) | 0, lx = wi - ly * ww;
      const lab = labels[(ya + ly) * w + (xa + lx)];
      if (rawW[wi] > 0 && (lab === 0 || lab === best.label)) validM[wi] = 1;
    }
  } else {
    for (let ly = 0; ly < wh; ly++) for (let lx = 0; lx < ww; lx++) {
      const wi = ly * ww + lx, k = (ya + ly) * w + (xa + lx);
      const lab = labels[k];
      if (lab === best.label) coreM[wi] = 1;
      rawW[wi] = g[k] - bgAt(k) - 0.5 * threshold;
      if (rawW[wi] > 0 && (lab === 0 || lab === best.label)) validM[wi] = 1;
    }
  }

  // Keep only the strongest 8-connected weighted component overlapping the core.
  const wLab = new Int32Array(wn);
  const wStack = new Int32Array(wn);
  const coreCompSum = new Map();
  let nComp = 0;
  for (let wi = 0; wi < wn; wi++) {
    if (!validM[wi] || wLab[wi]) continue;
    const cid = ++nComp;
    let top = 0, sum = 0, hitsCore = false;
    wStack[top++] = wi; wLab[wi] = cid;
    while (top) {
      const j = wStack[--top];
      sum += rawW[j];
      if (coreM[j]) hitsCore = true;
      const ly = (j / ww) | 0, lx = j - ly * ww;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = ly + dy;
        if (ny < 0 || ny >= wh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = lx + dx;
          if (nx < 0 || nx >= ww) continue;
          const nj = ny * ww + nx;
          if (validM[nj] && !wLab[nj]) { wLab[nj] = cid; wStack[top++] = nj; }
        }
      }
    }
    if (hitsCore) coreCompSum.set(cid, sum);
  }
  let keepCid = 0, keepBest = -1;
  for (const [cid, sum] of coreCompSum.entries()) if (sum > keepBest) { keepBest = sum; keepCid = cid; }

  let total = 0, sx = 0, sy = 0, edge = false;
  const bgVals = [];
  for (let ly = 0; ly < wh; ly++) for (let lx = 0; lx < ww; lx++) {
    const wi = ly * ww + lx;
    if (!keepCid || wLab[wi] !== keepCid) continue;
    const wt = rawW[wi];
    const xx = xa + lx, yy = ya + ly;
    total += wt; sx += wt * xx; sy += wt * yy;
    bgVals.push(bgAt(yy * w + xx));
    if ((xa === 0 && xx === 0) || (ya === 0 && yy === 0) || (xb === w && xx === w - 1) || (yb === h && yy === h - 1)) edge = true;
  }
  if (total <= 0) return { none: true, considered, background: bgMap ? bgAt((h >> 1) * w + (w >> 1)) : globalBg, threshold };
  const localBg = median(bgVals);

  // Paper-edge dark-shaft clipping check (PR #50): 1-px dilated ring abutting a steep drop.
  let darkEdgeClip = false;
  if (!edge && p.dark_edge && p.local_bg && !p.legacy && bgLo) {
    const edgeDrop = Math.max(40, 1.5 * threshold);
    let ringCount = 0, darkCount = 0;
    for (let ly = 0; ly < wh; ly++) for (let lx = 0; lx < ww; lx++) {
      const wi = ly * ww + lx;
      if (wLab[wi] === keepCid) continue;
      let touches = false;
      for (let dy = -1; dy <= 1 && !touches; dy++) {
        const ny = ly + dy; if (ny < 0 || ny >= wh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = lx + dx; if (nx < 0 || nx >= ww) continue;
          if (wLab[ny * ww + nx] === keepCid) { touches = true; break; }
        }
      }
      if (!touches) continue;
      ringCount++;
      const yy = ya + ly, xx = xa + lx;
      const rBgLo = bgLo[Math.min(sh - 1, Math.floor(yy / ds)) * sw + Math.min(sw - 1, Math.floor(xx / ds))];
      const rG = g[yy * w + xx];
      if ((localBg - rBgLo) > edgeDrop && (localBg - rG) > edgeDrop) darkCount++;
    }
    if (ringCount && darkCount / ringCount >= 0.18) darkEdgeClip = true;
  }
  const clipped = !p.legacy && (edge || darkEdgeClip);

  let reject_reason = null;
  if (clipped) reject_reason = "clipped";
  else if (!p.legacy && !tracked && competing > p.max_competing_ratio) reject_reason = "ambiguous";

  return {
    x: sx / total, y: sy / total, bbox: best.bbox, area: best.area, peak: best.peak,
    halo: best.halo, saturated_frac: best.saturated_frac, saturated: best.saturated_frac > p.max_saturated_frac,
    background: localBg, threshold, clipped, dark_edge_clipped: darkEdgeClip, chroma_gain: chromaGain,
    candidates: candidates.length, competing, tracked, usable: reject_reason === null, reject_reason, considered,
  };
}

function linearDriftStats(ts, vs) {
  const n = ts.length;
  const tm = ts.reduce((a, v) => a + v, 0) / n, vm = vs.reduce((a, v) => a + v, 0) / n;
  let stt = 0;
  for (const t of ts) stt += (t - tm) * (t - tm);
  if (n < 3 || stt <= 0) return [0, 0, 0];
  let s = 0;
  for (let i = 0; i < n; i++) s += (ts[i] - tm) * (vs[i] - vm);
  const slope = s / stt;
  let resid = 0;
  for (let i = 0; i < n; i++) resid += (vs[i] - vm - slope * (ts[i] - tm)) ** 2;
  const se = Math.sqrt(resid / (n - 2) / stt);
  const drift = slope * (Math.max(...ts) - Math.min(...ts));
  if (se <= 1e-12) return [drift, slope, slope ? Infinity : 0];
  return [drift, slope, Math.abs(slope) / se];
}

function stdev(v) {
  if (v.length < 2) return 0;
  const m = v.reduce((a, x) => a + x, 0) / v.length;
  return Math.sqrt(v.reduce((a, x) => a + (x - m) * (x - m), 0) / (v.length - 1));
}

/** Second-stage Tukey biweight mean in quiet steady-state (spot_filter.py:_robust_biweight_mean). */
function robustBiweightMean(values, madFloorPx, fineMadFloorPx, maxOutlierFrac, c = 4.685) {
  const n = values.length;
  const arith = values.reduce((a, v) => a + v, 0) / n;
  if (n < 3 || fineMadFloorPx <= 0) return { mean: arith, weights: values.map(() => 1), usedBiweight: false };
  const med = median(values);
  const sigmaMad = 1.4826 * median(values.map((v) => Math.abs(v - med)));
  if (madFloorPx > 0 && sigmaMad >= madFloorPx) return { mean: arith, weights: values.map(() => 1), usedBiweight: false };
  const scale = Math.max(fineMadFloorPx, sigmaMad);
  const cutoff = c * scale;
  if (cutoff <= 0) return { mean: med, weights: values.map(() => 1), usedBiweight: true };
  let wSum = 0, wvSum = 0, dropped = 0;
  const weights = values.map((v) => {
    const u = (v - med) / cutoff;
    if (Math.abs(u) < 1) { const w = (1 - u * u) ** 2; wSum += w; wvSum += w * v; return w; }
    dropped++; return 0;
  });
  const cap = Math.max(1, Math.floor(Math.max(0, maxOutlierFrac) * n));
  if (wSum <= 0 || dropped > cap) return { mean: arith, weights: values.map(() => 1), usedBiweight: false };
  return { mean: wvSum / wSum, weights, usedBiweight: true };
}

/**
 * average_spot_detail(): MAD outlier rejection around the median, outlier cap,
 * minimum time span, linear drift & drift-rate checks, jitter check, and second-stage
 * Tukey biweight steady-state mean.
 */
export function averageSpot(samples, now, opts = {}) {
  const o = { ...AVERAGING, ...opts };
  let points = samples.filter(([t, s]) => s && now - t >= 0 && now - t <= o.window_sec + 1e-9)
    .map(([t, s]) => ({ t, x: s[0], y: s[1], kept: true, bw: 1 }));
  const total = points.length;
  let band = null;
  if (total >= 3 && o.mad_k > 0) {
    const mx = median(points.map((q) => q.x)), my = median(points.map((q) => q.y));
    const sx = Math.max(o.mad_floor_px, 1.4826 * median(points.map((q) => Math.abs(q.x - mx))));
    const sy = Math.max(o.mad_floor_px, 1.4826 * median(points.map((q) => Math.abs(q.y - my))));
    band = { mx, my, hx: o.mad_k * sx, hy: o.mad_k * sy };
    for (const q of points) q.kept = Math.abs(q.x - mx) <= band.hx && Math.abs(q.y - my) <= band.hy;
  }
  const kept = points.filter((q) => q.kept);
  if (kept.length < Math.max(1, o.min_samples)) return { mean: null, points, band, total, rejected: total - kept.length, stable: false, reason: "samples" };
  const xs = kept.map((q) => q.x), ys = kept.map((q) => q.y), ts = kept.map((q) => q.t);
  const spanSec = ts.length > 1 ? Math.max(...ts) - Math.min(...ts) : 0;
  const std = [stdev(xs), stdev(ys)];
  const dx = linearDriftStats(ts, xs), dy = linearDriftStats(ts, ys);
  const rejected = total - kept.length;
  let reason = null;
  if (o.max_outlier_fraction >= 0 && rejected > Math.max(1, Math.floor(o.max_outlier_fraction * total))) reason = "outliers";
  else if (o.min_span_sec > 0 && kept.length >= 3 && spanSec + 1e-9 < o.min_span_sec) reason = "short_span";
  else if (o.max_drift_px > 0 && ((Math.abs(dx[0]) > o.max_drift_px && dx[2] > o.drift_t) || (Math.abs(dy[0]) > o.max_drift_px && dy[2] > o.drift_t))) reason = "drift";
  else if (o.max_drift_rate_px_s > 0 && ((Math.abs(dx[1]) > o.max_drift_rate_px_s && dx[2] > o.drift_t) || (Math.abs(dy[1]) > o.max_drift_rate_px_s && dy[2] > o.drift_t))) reason = "drift";
  else if (o.max_std_px > 0 && Math.max(...std) > o.max_std_px) reason = "jitter";
  const bx = robustBiweightMean(xs, o.mad_floor_px, o.fine_mad_floor_px, o.max_outlier_fraction, o.tukey_c);
  const by = robustBiweightMean(ys, o.mad_floor_px, o.fine_mad_floor_px, o.max_outlier_fraction, o.tukey_c);
  kept.forEach((q, i) => { q.bw = Math.min(bx.weights[i], by.weights[i]); });
  return {
    mean: [bx.mean, by.mean],
    arithMean: [xs.reduce((a, v) => a + v, 0) / xs.length, ys.reduce((a, v) => a + v, 0) / ys.length],
    biweight: bx.usedBiweight || by.usedBiweight,
    std, drift: [dx[0], dy[0]], driftRate: [dx[1], dy[1]], spanSec,
    samples: kept.length, rejected, total, stable: reason === null, reason, points, band,
  };
}

/** Least-squares Gaussian through the unsaturated samples of one row: ln(v − bg) = a + b·x + c·x². */
export function fitGaussian(xs, vs, background, lo, hi) {
  let n = 0;
  const S = new Float64Array(7), T = new Float64Array(3);
  const x0 = xs.reduce((a, v) => a + v, 0) / xs.length;
  for (let i = 0; i < xs.length; i++) {
    const e = vs[i] - background;
    if (e <= lo || vs[i] >= hi) continue;
    const x = xs[i] - x0, l = Math.log(e), wt = e * e;
    n++;
    for (let k = 0; k <= 4; k++) S[k] += wt * x ** k;
    T[0] += wt * l; T[1] += wt * x * l; T[2] += wt * x * x * l;
  }
  if (n < 4) return null;
  const A = [[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]];
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A);
  if (!D) return null;
  const col = (j) => A.map((row, i) => row.map((v, k) => (k === j ? T[i] : v)));
  const [a, b, c] = [0, 1, 2].map((j) => det(col(j)) / D);
  if (c >= 0) return null;
  const sigma = Math.sqrt(-1 / (2 * c));
  const mu = -b / (2 * c);
  return { mu: mu + x0, sigma, peak: Math.exp(a - (b * b) / (4 * c)), used: n };
}

export const spotCoreScript = `
const RS = (() => {
const DETECTION = ${JSON.stringify(DETECTION)};
const AVERAGING = ${JSON.stringify(AVERAGING)};
const BEFORE_20 = ${JSON.stringify(BEFORE_20)};
const BEFORE_25 = ${JSON.stringify(BEFORE_25)};
const BEFORE_50 = ${JSON.stringify(BEFORE_50)};
const BEFORE_89 = ${JSON.stringify(BEFORE_89)};
${[mulberry32, paperFrame, addSpot, fillRect, toU8, median, percentile, morph1D, morphRect, median3x3, estimateLocalBg, detectSpot, linearDriftStats, stdev, robustBiweightMean, averageSpot, fitGaussian].map(String).join("\n")}
return { DETECTION, AVERAGING, BEFORE_20, BEFORE_25, BEFORE_50, BEFORE_89, paperFrame, addSpot, fillRect, toU8, detectSpot, averageSpot, fitGaussian };
})();
`;
