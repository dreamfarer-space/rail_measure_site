import { readFileSync } from "node:fs";

const vendor = name => readFileSync(new URL("../vendor/" + name, import.meta.url), "utf8");
export const cartStyle = JSON.parse(vendor("spatial-embed.json")).css.split(".sp-foot")[0];
const cart = key => vendor(key + "-cart.svg").replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const motifs = [
  '<path d="M7 2v24M21 2v24M2 9h10M2 19h10M16 9h10M16 19h10"/><path stroke="var(--accent)" d="M14 2v24" stroke-dasharray="2 3"/><circle cx="14" cy="14" r="3" fill="var(--accent)" stroke="none"/>',
  '<path d="m14 2 11 6v12l-11 6-11-6V8zM3 8l11 6 11-6M14 14v12"/><path stroke="var(--accent)" stroke-dasharray="2 3" d="M14 2v12L3 20M14 14l11 6"/>',
  '<path d="M3 10V4h6m10 0h6v6M3 18v6h6m10 0h6v-6"/><circle cx="14" cy="14" r="5"/><path stroke="var(--accent)" d="M1 14h26"/>',
];
export function pathways() {
  const items = [
    ["Verticality", "Track the laser spot as the cart moves along the guide rail.", "verticality.html"],
    ["Spatial measurement", "Test a car-top refuge space or measure the distance between two points.", "spatial.html"],
    ["Defect recognition", "Explore seven defect types and see how the screening threshold works.", "defect.html"],
  ];
  return `<nav class="paths" aria-label="Inspection tools">${items.map(([name,desc,url],i)=>`
    <a href="${url}"><svg viewBox="0 0 28 28" aria-hidden="true">${motifs[i]}</svg>
    <strong>${name}<span aria-hidden="true">↗</span></strong><span>${desc}</span></a>`).join("")}</nav>`;
}

// The two drawings share the 360 × 420 coordinate system of the vendor exports.
function drawing(b) {
  const labels = b ? ["Pan & tilt","Guide rail","Stereo camera"]
    : ["Laser target","Guide rail","Rangefinder"];
  const points = b ? [[227,268,145,222],[322,142,426,102],[190,329,148,361]]
    : [[219,149,154,99],[368,200,432,153],[230,302,159,332]];
  return `<svg class="rig iso-svg" viewBox="0 0 560 430" role="img" aria-label="${labels.join(" / ")}">
    <g transform="translate(50 0)">${cart(b ? "spatial" : "verticality")}</g>
${b ? "" : `<path class="target" d="M188 149 245 115 320 147 263 180Z"/>
      <path class="beam" d="M251 0V149"/><circle class="halo" cx="251" cy="149" r="10"/><circle cx="251" cy="149" r="3" fill="var(--accent)"/>`}
    ${points.map(([x,y,end,top],i)=>`<g class="leader"><path d="M${x} ${y} L${x+(end>x?1:-1)*Math.abs(top-y)} ${top} H${end}"/>
      <circle cx="${x}" cy="${y}" r="3"/><text x="${end+(end>x?9:-9)}" y="${top+4}" text-anchor="${end>x?"start":"end"}">${labels[i]}</text></g>`).join("")}
  </svg>`;
}

export function overview(version) {

  const carts = ["Cart A", "Cart B"];
  return `<div class="overview">
  <header class="hero">
    <div class="pitch">
      <div class="eyebrow">Field instrumentation <span>v${version}</span></div>
      <h1>Elevator rail<br>inspection<span>.</span></h1>
      <p>Two rail-mounted carts measure alignment, map car-top clearance and screen for defects. All processing stays on site.</p>
      <div class="hero-links"><a class="action" href="verticality.html#principle">Explore the rig <span aria-hidden="true">→</span></a>
      <a href="#two-nodes">System design <span aria-hidden="true">↓</span></a></div>
    </div>
    <div class="viewer iso" data-theme="light">
      <div class="drawing">${drawing(false)}${drawing(true)}</div>
      <div class="selector"><div role="group" aria-label="Select cart">${carts.map((label,i)=>`<button type="button" data-cart="${i}" aria-pressed="${!i}" data-role="${i?"Stereo vision":"Laser tracking"}">${label}</button>`).join("")}</div>
      <span aria-live="polite">Laser tracking</span></div>
    </div>
  </header>${pathways()}</div>`;
}
