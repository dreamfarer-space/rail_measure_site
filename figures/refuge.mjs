// One synthetic level deck. Each cell represents 50 × 50 mm. Null means missing depth.
export const presets = [[500,700,1000],[400,500,2000],[500,600,800]];

export function findBox(grid, [w,d,h], anyFace = false) {
  const orientations = [[w,d,h],[d,w,h]];
  if (anyFace) orientations.push([w,h,d],[h,w,d],[d,h,w],[h,d,w]);
  let review = false;
  for (const [width,depth,height] of orientations) {
    const cols = Math.ceil(width/50), rows = Math.ceil(depth/50);
    for (let y=0; y+rows<=grid.length; y++) {
      for (let x=0; x+cols<=grid[0].length; x++) {
        let unknown = false, blocked = false;
        for (let r=y; r<y+rows && !blocked; r++) {
          for (let c=x; c<x+cols; c++) {
            const value = grid[r][c];
            if (value === null) unknown = true;
            else if (value < height) { blocked = true; break; }
          }
        }
        if (blocked) continue;
        if (!unknown) return {status:"pass",x,y,cols,rows,height};
        review = true;
      }
    }
  }
  return {status:review ? "review" : "fail"};
}

export function refugeMarkup() {

  const labels = ["Crouching","Standing","2003 refuge"];
  return `<section class="refuge" lang="en" aria-label="Refuge space simulation">
    <div class="plan">
      <svg viewBox="0 0 180 160" role="img" aria-label="Clearance plan"></svg>
      <div>Simulated deck · 900 × 800 mm</div>
    </div>
    <div class="controls">
      <label>Box dimensions (mm)
        <select>${presets.map((dims,i)=>`<option value="${i}">${labels[i]} · ${dims.join(" × ")}</option>`).join("")}</select>
      </label>
      <label for="headroom">Overhead clearance <output for="headroom"></output></label>
      <input id="headroom" type="range" min="400" max="2300" step="50" value="1250">
      <div class="options">
        <label><input type="checkbox"> Add a blind strip</label>
        <button type="button" data-reset>Reset</button>
      </div>
      <p role="status"></p>
    </div>
  </section>`;
}

function setupRefuge(root, presets, findBox) {

  const select = root.querySelector("select");
  const [range,blind] = root.querySelectorAll("input");
  const status = root.querySelector('[role="status"]');
  const messages = {
    pass:"Preliminary fit · Every cell inside the green box has enough measured height.",
    review:"Review · Every possible placement crosses an unknown cell.",
    fail:"Insufficient space · Even with full visibility the box would not fit.",
  };
  function render() {
    const h = Number(range.value);
    const grid = Array.from({length:16}, () => Array.from({length:18}, (_,x) =>
      x < 3 ? 300 : blind.checked && (x === 9 || x === 10) ? null : h));
    const result = findBox(grid, presets[select.selectedIndex], select.selectedIndex === 2);
    const {x,y,cols,rows} = result;
    const cells = grid.flatMap((row,r) => row.map((value,c) =>
      `<rect x="${c*10}" y="${r*10}" width="9" height="9" rx="1" fill="${value===null?'url(#blind)':c<3?'var(--muted)':'var(--rule)'}"/>`));
    const box = result.status === "pass" ? `<rect x="${x*10+.5}" y="${y*10+.5}" width="${cols*10-2}" height="${rows*10-2}" stroke="var(--accent)" stroke-width="1.5" fill="var(--accent)" fill-opacity=".2"/>` : "";
    root.querySelector("svg").innerHTML = `<defs><pattern id="blind" patternUnits="userSpaceOnUse" width="4" height="4"><path d="M0 4L4 0" stroke="#ce8526" stroke-width="1.6"/></pattern></defs>` + cells.join("") + box;
    root.querySelector("output").textContent = h+" mm";
    root.dataset.state = result.status;
    status.textContent = messages[result.status];
  }
  root.addEventListener("input",render);
  root.querySelector("[data-reset]").addEventListener("click", () => {
    select.selectedIndex = 0;
    range.value = range.defaultValue;
    blind.checked = false;
    render();
  });
  render();
}

export const refugeScript = `(${setupRefuge})(document.querySelector(".refuge"),${JSON.stringify(presets)},${findBox});`;
export const refugeCss = `
.refuge{display:grid;grid-template-columns:1fr 1.1fr;gap:26px;align-items:center;border-block:1px solid var(--rule);padding:20px 0;margin:26px 0 16px;font-size:15px;line-height:1.4}
.refuge .plan{font-size:13px;color:var(--text-2);text-align:center}
.refuge .plan svg{display:block;width:100%;margin:0 auto 10px;max-width:286px}
.refuge .controls{min-width:0}
.refuge label,.refuge input,.refuge select{cursor:pointer;accent-color:var(--accent)}
.refuge label,.refuge .options{display:flex;align-items:center;justify-content:space-between}
.refuge .controls>label:first-child{display:block;margin-bottom:16px}
.refuge output{font:13px/1.4 var(--mono)}
.refuge select,.refuge input[type=range]{display:block;width:100%;margin:4px 0;height:30px}
.refuge select,.refuge button{background:var(--ground);color:inherit;font:inherit;padding:0 8px;border:1px solid color-mix(in srgb,var(--ink) 18%,transparent);border-radius:5px;height:38px;cursor:pointer}
.refuge button:hover,.refuge select:hover{background:var(--well)}
.refuge button{height:34px;padding:0 12px}
.refuge input[type=checkbox]{margin:0 7px 0 0;width:16px;height:16px}
.refuge p{border-top:1px solid var(--rule);padding-top:12px;min-height:5.5em;line-height:1.5;margin:14px 0 0}
.refuge[data-state=pass] p{color:color-mix(in srgb,var(--accent) 75%,var(--ink))}
@media(max-width:600px){.refuge{grid-template-columns:minmax(0,1fr);gap:20px;padding-bottom:8px}.refuge .plan svg{max-width:220px}}
`;
