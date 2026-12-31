// Shared shell for the five-page rail_measure site.
import { readFileSync } from "node:fs";
import { cartStyle, overview } from "./shared/overview.mjs";
import { baseStyle } from "./shared/site-style.mjs";

export const SITE_NAV = [
  ["index.html", "Overview"],
  ["verticality.html", "Verticality"],
  ["spatial.html", "Spatial measurement"],
  ["defect.html", "Defect recognition"],
  ["how-i-built-it.html", "How I built it"],
];

const MARK = `<svg viewBox="0 0 30 30" aria-hidden="true"><path fill="currentColor" d="M4 2h5v26H4zm16 0h5v26h-5z"/><path stroke="var(--accent)" stroke-width="3" d="M0 10h29M0 20h29"/></svg>`;
const FAVICON = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Cpath d='M9 2v22M17 2v22M6 6h14M6 13h14M6 20h14' fill='none' stroke='%23171717' stroke-width='1.8' stroke-linecap='round'/%3E%3Ccircle cx='13' cy='9.5' r='2' fill='%232f8a57'/%3E%3C/svg%3E">`;

const layout = readFileSync(new URL("./shared/layout.css",import.meta.url),"utf8");
export const interaction = readFileSync(new URL("./shared/interface.js",import.meta.url),"utf8");
const instrumentStyle = `
.fig .side .s-hint{font-style:italic}
.fig .side kbd{font-size:10.5px;padding:1px 4px}
.fig .side .s-hint{margin:0 0 4px}
.fig .side .s-keys{margin:0 0 3px;display:flex;flex-wrap:wrap;align-items:center;gap:3px 4px}
.fig .side .s-group{margin-top:12px;padding-top:10px;border-top:1px solid var(--rule)}
.fig .side .s-group>span{display:block;font:600 13px/1.4 var(--caps);color:var(--faint);letter-spacing:.06em;margin-bottom:6px}
.fig .side dl.s-read{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;margin:0;font:11.5px/1.75 var(--mono)}
.fig .side dl.s-read dt{color:var(--muted);font:13.5px/1.45 var(--sans)}
.fig .side dl.s-read dd{margin:0;color:var(--ink);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.fig .side dl.s-read dd.ok{color:var(--accent)}
.fig .side dl.s-read dd.bad{color:#c0392b}
.fig .side .s-seg{display:inline-flex;padding:2px;border-radius:7px;background:var(--well)}
.fig .side .s-seg button{appearance:none;border:0;background:none;border-radius:5px;padding:3px 9px;font:13.5px/1.4 var(--sans);color:var(--text-2);cursor:pointer}
.fig .side .s-seg button:hover:not(:disabled){background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.fig .side .s-seg button:disabled{color:var(--faint);cursor:default}
.fig .side .s-seg kbd{font-size:9.5px;padding:0 3px;margin-left:4px;background:none;color:var(--faint)}
`;
export const style = baseStyle + instrumentStyle + layout;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"));

export function bar(current, zh = false) {
  const labels = ["项目概览","导轨垂直度","空间尺寸","缺陷识别","工程笔记"];
  const links = SITE_NAV.map(([file,label],i) => {
    const dest = zh ? ["#top","#principle","#more","#defects","../how-i-built-it.html"][i] : file;
    return `<li><a href="${dest}"${file===current?' aria-current="page"':""}>${zh?labels[i]:label}</a></li>`;
  }).join("");
  const nav = `<nav class="sites" aria-label="${zh?"主导航":"Site"}"><ul>${links}</ul></nav>`;
  return `<div class="sitebar"><div>
    <a class="brand" href="${zh?"#top":"index.html"}">${MARK}rail_measure</a>
    ${nav}
    <a class="language" href="${zh?"../index.html":"intro/index.html"}" lang="${zh?"en":"zh-CN"}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><ellipse cx="10" cy="10" rx="4" ry="8.5"/><path d="M2 10h16"/></svg>${zh?"English":"&#20013;&#25991;"}</a>
    <details><summary aria-label="${zh?"菜单":"Menu"}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 8h20M2 16h20"/></svg></summary>${nav}</details>
  </div></div>`;
}

export function photos(items,dir,zh=false){
  return `<div class="parts">${items.map(([name,label])=>`<button type="button" aria-haspopup="dialog"><img src="${dir}/${name}.jpg" loading="lazy" alt="">${label}</button>`).join("")}</div>
    <dialog class="photo-view" aria-labelledby="photo-caption"><img alt=""><button type="button" aria-label="${zh?"关闭":"Close"}">×</button><p id="photo-caption"></p></dialog>`;
}

export function page({ title, version, kicker, nav, subtitle, lede, meta, toc, body, prev, next, current, extraCss = "", scriptSrc = "" }) {
  const tocHtml = toc.length
    ? `<ol class="toc" aria-label="On this page">${toc
        .map(([id, label]) => `<li><a href="#${id}">${esc(label)}</a></li>`)
        .join("")}</ol>`
    : "";
  const pager = `<div class="pager">${
    prev ? `<a href="${prev[0]}">← ${prev[1]}</a>` : "<span></span>"
  }${next ? `<a href="${next[0]}">${next[1]} →</a>` : ""}</div>`;

  const home = current === "index.html";
  const header = home ? overview(version) : `<header class="masthead">
    <div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1>
    <p class="lede">${lede}</p><div class="meta">${meta}</div></header>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${FAVICON}<title>${home ? 'rail_measure · Offline elevator rail inspection' : esc(title)+' · rail_measure'}</title><style>${home?cartStyle:""}${style}${extraCss}</style></head><body>
${bar(current)}
<main>${home ? header : ""}
<div class="wrap">
<aside class="rail"><span class="label">On this page</span>${tocHtml}</aside>
<div style="min-width:0">${home ? "" : header}
<article class="article">${body}</article>
${pager}</div></div></main>
<script>${interaction}</script>${scriptSrc ? `<script src="${scriptSrc}" defer></script>` : ""}</body></html>`;
}
