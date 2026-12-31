import { readFileSync } from "node:fs";

const vendor = name => readFileSync(new URL("../vendor/" + name, import.meta.url), "utf8");
export const cartStyle = JSON.parse(vendor("spatial-embed.json")).css.split(".sp-foot")[0];
const cart = key => vendor(key + "-cart.svg").replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const motifs = [
  '<path d="M7 2v24M21 2v24M2 9h10M2 19h10M16 9h10M16 19h10"/><path stroke="var(--accent)" d="M14 2v24" stroke-dasharray="2 3"/><circle cx="14" cy="14" r="3" fill="var(--accent)" stroke="none"/>',
  '<path d="m14 2 11 6v12l-11 6-11-6V8zM3 8l11 6 11-6M14 14v12"/><path stroke="var(--accent)" stroke-dasharray="2 3" d="M14 2v12L3 20M14 14l11 6"/>',
  '<path d="M3 10V4h6m10 0h6v6M3 18v6h6m10 0h6v-6"/><circle cx="14" cy="14" r="5"/><path stroke="var(--accent)" d="M1 14h26"/>',
];
export function pathways(zh = false) {
  const items = zh ? [
    ["导轨垂直度", "沿导轨移动小车，观察光斑相对基准的偏移。", "#principle"],
    ["空间尺寸", "切换安全框规格，观察盲区如何影响判断。", "#more"],
    ["缺陷识别", "了解七类疑似缺陷与人工复核流程。", "#defects"],
  ] : [
    ["Verticality", "Track the laser spot as the cart moves along the guide rail.", "verticality.html"],
    ["Spatial measurement", "Test a car-top refuge space or measure the distance between two points.", "spatial.html"],
    ["Defect recognition", "Explore seven defect types and see how the screening threshold works.", "defect.html"],
  ];
  return `<nav class="paths" aria-label="${zh ? "测量项目" : "Inspection tools"}">${items.map(([name,desc,url],i)=>`
    <a href="${url}"><svg viewBox="0 0 28 28" aria-hidden="true">${motifs[i]}</svg>
    <strong>${name}<span aria-hidden="true">↗</span></strong><span>${desc}</span></a>`).join("")}</nav>`;
}

// The two drawings share the 360 × 420 coordinate system of the vendor exports.
function drawing(b, zh) {
  const labels = b ? (zh ? ["俯仰云台","导轨","双目深度相机"] : ["Pan & tilt","Guide rail","Stereo camera"])
    : (zh ? ["激光靶板","导轨","激光测距仪"] : ["Laser target","Guide rail","Rangefinder"]);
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

export function overview(version, zh = false) {
  const t = (en,cn)=>zh?cn:en;
  const carts = [t("Cart A","A 车"), t("Cart B","B 车")];
  return `<div class="overview">
  <header class="hero">
    <div class="pitch">
      <div class="eyebrow">${t("Field instrumentation","离线巡检系统")} <span>v${version}</span></div>
      <h1>${t("Elevator rail<br>inspection","电梯导轨与<br>空间尺寸巡检")}<span>.</span></h1>
      <p>${t("Two rail-mounted carts measure alignment, map car-top clearance and screen for defects. All processing stays on site.","两台小车沿导轨移动，测量垂直度和轿顶净空，筛查疑似缺陷。采集、计算和报告都在现场完成。")}</p>
      <div class="hero-links"><a class="action" href="${zh?"#principle":"verticality.html#principle"}">${t("Explore the rig","体验垂直度测量")} <span aria-hidden="true">${zh?"↓":"→"}</span></a>
      <a href="${zh?"#nodes":"#two-nodes"}">${t("System design","系统架构")} <span aria-hidden="true">↓</span></a></div>
    </div>
    <div class="viewer iso" data-theme="light">
      <div class="drawing">${drawing(false,zh)}${drawing(true,zh)}</div>
      <div class="selector"><div role="group" aria-label="${t("Select cart","切换小车")}">${carts.map((label,i)=>`<button type="button" data-cart="${i}" aria-pressed="${!i}" data-role="${i?t("Stereo vision","双目视觉"):t("Laser tracking","激光跟踪")}">${label}</button>`).join("")}</div>
      <span aria-live="polite">${t("Laser tracking","激光跟踪")}</span></div>
    </div>
  </header>${pathways(zh)}</div>`;
}
