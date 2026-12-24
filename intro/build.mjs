// 项目介绍页（版式参照 anatomy 介绍页：左侧目录、550px 正文栏、右侧旁注、编号小节）。
// 运行：node build.mjs  → index.html（独立页面，图片在 img/，字体自托管于 ../shared/fonts/）
//       node build.mjs --artifact <out>  → 不带 doctype/head 的版本，供发布为 Artifact
// 依赖 ../anatomy/verticality/verticality-embed.json（先在 verticality 目录运行 node build.mjs）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baseStyle } from "../shared/site-style.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const fig = JSON.parse(readFileSync(join(HERE, "..", "anatomy", "verticality", "verticality-embed.json"), "utf8"));
// VERSION：独立维护目录里在上一级，仓库里在上两级
const VERSION = readFileSync([join(HERE, "..", "VERSION"), join(HERE, "..", "..", "VERSION")].find(existsSync), "utf8").trim();

const SECTIONS = [
  ["principle", "光束不动，靶板动"],
  ["robot", "小车，凑近看"],
  ["steps", "一次测量怎么走"],
  ["spot", "光斑怎么认"],
  ["nodes", "两个节点，不联网"],
  ["more", "还能测什么"],
  ["deploy", "部署"],
];

const PARTS = [
  ["tracks", "同步带履带", "两侧皮带夹住导轨"],
  ["jaw", "导靴夹爪", "上端卡住导轨两侧"],
  ["pi", "树莓派 5", "节点 1，跑 server.py"],
  ["camera", "相机 1", "隔着亚克力看光斑"],
  ["target", "靶板", "绿色亚克力上贴靶纸"],
  ["endbox", "测距端盒", "下端测距孔朝下"],
];

const head = (n, id, title) => `<h2 class="sec" id="${id}"><span>${title}</span><i>${String(n).padStart(2, "0")}</i></h2>`;
const note = (n, text) => `<sup class="ref">${n}</sup><span class="note"><b>${n}</b>${text}</span>`;

// 自托管字体（复用 ../shared/fonts/，完全离线不依赖 Google Fonts）
const RANGES = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
};
const FACES = [
  ["EB Garamond", "eb-garamond", 400, "normal"], ["EB Garamond", "eb-garamond", 400, "italic"],
  ["EB Garamond", "eb-garamond", 500, "normal"], ["Courier Prime", "courier-prime", 400, "normal"],
];
const fontFaces = FACES.flatMap(([family, file, weight, style]) =>
  Object.entries(RANGES).map(([sub, range]) =>
    `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url(../shared/fonts/${file}-${sub}-${weight}-${style}.woff2) format("woff2");unicode-range:${range}}`
  )
).join("\n");

const style = fontFaces + baseStyle + `
.more-link{margin:40px 0 0;font-size:14px}
/* 示意图配色并入页面底色 */
.fig.iso{--anatomy-paper:var(--ground);--anatomy-page:var(--ground)}
.rail .lang-link{display:block;margin-top:20px;padding-top:14px;border-top:1px solid var(--rule);font-size:12.5px}
`;

const rail = `<nav class="rail" aria-label="目录">
  <a class="brand" href="#top"><svg viewBox="0 0 26 26" aria-hidden="true"><path d="M9 2v22M17 2v22M6 6h14M6 13h14M6 20h14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="13" cy="9.5" r="1.6" fill="var(--accent)"/></svg>rail_measure</a>
  <ol>${SECTIONS.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join("")}</ol>
  <a class="lang-link" href="../index.html">← 英文完整文档</a>
</nav>`;

const body = `
<div class="wrap" id="top">
${rail}
<main>
  <header class="top"><h1>rail_measure <span>· 电梯导轨与空间尺寸测量巡检系统</span></h1></header>
  <p class="lede">一束激光垂下来，小车沿导轨往下爬。导轨<em>哪里弯</em>，靶纸上就看得见。</p>
  <div class="strip">${["camera", "pi", "jaw", "tracks", "target"].map((n) => `<a href="#robot" tabindex="-1"><img src="img/${n}.jpg" alt=""></a>`).join("")}</div>
  <div class="meta"><span>v${VERSION}</span><span>两个边缘节点</span><span>现场局域网，不连互联网</span><span><a href="#deploy">部署 ↓</a></span><span><a href="../index.html">英文完整文档 →</a></span></div>

  <p>导轨装得正不正，常见的检查办法是从井道顶部挂一根铅垂钢丝，人在轿顶上逐段量钢丝到导轨的距离。读数靠眼睛，记录靠纸笔，量完一根导轨要好几个人配合。</p>
  <p>rail_measure 把这件事交给一套离线测量系统：井道顶部固定一台激光器，向下打出一条铅垂光束；一台爬轨小车夹在导轨上往下走，车头的靶纸接住光斑，靶纸背面的相机读出光斑位置，测距仪同时给出高度。<em>光束不会弯，导轨会</em>，所以光斑在靶面上挪了多少，导轨在这个高度就偏了多少。</p>

  <div class="figure iso fig" data-theme="light">
    ${fig.stage}
    <div class="side">
      <div>上下移动指针控制小车高度</div>
      <div><kbd>↑</kbd> <kbd>↓</kbd> 逐米 · <kbd>Home</kbd> 回基准</div>
      <div class="readout" data-readout aria-live="off"></div>
    </div>
  </div>

  <p class="para">这是原理示意，按现场工装和小车实物照片画成。小车在 20 m 处设基准，之后每 2 m 停一次记录测点；读数里的 dX、dY 用的是和看板同一套偏差算法，光斑走出默认的 <strong>±2.0 mm</strong> 筛查公差框就判为超差（公差可在设置里调整，也支持设成 0.0 mm）。${note(1, "井道高度压缩为 1 m = 10 个单位，横向偏差放大 3 倍，和靶面刻度同比例。图里导轨各段的偏差是示意数据。")}</p>

  ${head(1, "principle", "光束不动，靶板动")}
  <p>整套垂直度测量只依赖一个事实：</p>
  <blockquote><p>光束是直的，导轨不是。</p><cite>垂直度测量原理</cite></blockquote>
  <p>激光器固定在导轨顶端，光束的平面位置在整次测量中不变。小车被导轨带着走，导轨往哪边弯，靶板就往哪边偏，光斑在靶面上的位置跟着反方向挪。每个测点的 dX、dY 都是光斑相对<em>基准点</em>的偏移，单位毫米；高度来自激光测距仪。</p>
  <p class="para">像素换算成毫米由 <code>CalibrationStore</code> 管理。做过 ChArUco 镜头标定和靶面单应性标定时，光斑先做迭代去畸变，再映射到靶面坐标，纸面倾斜、相机旋转和广角畸变都会一并修正；未标定时只乘默认比例 <code>0.256557 mm/px</code>。相机启动时会自动锁定标定焦距，运行中一旦检测到跑焦（<code>focus_mismatch</code>），就会撤销已标定状态。${note(2, "未做靶面标定时不修正纸面倾斜和相机旋转，镜头跑焦后也不再信任原标定；正式测量前应先在「标定与设备」页完成镜头和靶面标定。")}</p>
  <p>现场操作只有三个键；光斑过曝时，靶面旁的行内曝光调节条会自动高亮，按 1.4× 步进往下调即可：</p>
  <dl class="keys">
    <div><dt><kbd>S</kbd> 设为基准</dt><dd>小车停在基准位置、光斑稳定后按下，之后所有测点都相对这里计算；切换标定记录时基准自动清零。</dd></div>
    <div><dt><kbd>M</kbd> 记录测点</dt><dd>到下一个高度，画面和高度稳定后记录一次 dX、dY 和高度。</dd></div>
    <div><dt><kbd>R</kbd> 清除基准</dt><dd>重新选基准位置，已经记录的测点保留在 Session 里。</dd></div>
  </dl>

  ${head(2, "robot", "小车，凑近看")}
  <p>爬轨小车是一台黑色 3D 打印件拼成的机器，长约三十厘米。底盘是左右两条同步带履带，导轨从中间槽穿过，被两侧皮带夹住；两端各有一个滚轮压在导轨顶面上，上端再用一对橙色导靴卡住导轨两侧。</p>
  <div class="grid">${PARTS.map(([n, a, b]) => `<figure><img src="img/${n}.jpg" alt="${a}" loading="lazy"><figcaption>${a}<span>${b}</span></figcaption></figure>`).join("")}</div>
  <p class="para">车身上从下往上依次是测距端盒、树莓派仓、立塔和相机、电池仓、靶板。靶板是一块贴了靶纸的绿色亚克力，横伸出车体去接光斑；相机站在立塔前，镜头朝上，隔着亚克力看靶纸背面的透射光斑。${note(3, "上面的示意图正是照这几张照片重画的：履带侧板的长圆孔和三角孔、导靴的 V 形倒角、仓口垫高的树莓派，都能在图里找到。")}</p>
  <figure class="wide"><img src="img/side.jpg" alt="爬轨小车侧面：左端导靴夹爪和绿色靶板，中间相机和立塔，右端树莓派仓与测距端盒，下方是履带底盘" loading="lazy"><figcaption>侧面。左端是导靴夹爪和靶板，右端是测距端盒；下方是履带底盘，侧板开孔里能看到同步带的齿。</figcaption></figure>

  ${head(3, "steps", "一次测量怎么走")}
  <p>从开机到出报告，顺序是固定的。前四步决定数据能不能用，后两步只是把它记下来。</p>
  <ol class="steps">
    <li data-n="01"><span><b>开机检查。</b>两个节点在线，相机、激光测距、模型和 IMU 都显示就绪；CPU 温度低于 70°C，内存和磁盘占用低于 75%。</span></li>
    <li data-n="02"><span><b>标定与调光。</b>在「标定与设备」页完成镜头和靶面标定并锁定焦距；光斑过曝时用行内曝光条压下来。</span></li>
    <li data-n="03"><span><b>锁定光斑。</b>靶面视图里能看到光斑，徽标显示「光斑锁定」，激光高度在持续更新。</span></li>
    <li data-n="04"><span><b>设为基准。</b>小车停在基准高度，等光斑稳定后按 <kbd>S</kbd>。</span></li>
    <li data-n="05"><span><b>逐点记录。</b>每到一个高度按 <kbd>M</kbd>（或让 A 车自动下行到点停稳），取最近 0.5 秒的多帧稳态均值；光斑还在动就拒绝并说明原因。</span></li>
    <li data-n="06"><span><b>出报告。</b>板端规则引擎按固定模板从当前 Session 生成 4 种离线 Markdown 报告，不调用任何云端服务。</span></li>
  </ol>

  ${head(4, "spot", "光斑怎么认")}
  <p>靶纸背景是白纸，光斑中心常常过曝发白，外圈是纸张散射出的绿色光晕。为了不受整张纸明暗不均或黑边干扰，检测先通过 4× 下采样形态学开运算估出<em>局部背景</em>，再按白平衡补偿后的色度权重（<code>G − gain · 0.5(R + B)</code>）加权求亚像素质心——过曝中心会按外圈亮度保底而不做空心，标定后也在去畸变坐标里按面积雅可比修正透视偏移。没有绿色光晕（<code>min_halo_px = 8</code>）的纯白反光会直接排除。</p>
  <p>以下几种帧仍然显示和跟踪，但不进入测量平均：</p>
  <dl class="keys">
    <div><dt><code>clipped</code></dt><dd>光斑碰到画面或 ROI 边缘，或者外圈有 ≥ 18% 紧贴白纸外的井道暗影落差，质心会往纸内偏。</dd></div>
    <div><dt><code>ambiguous</code></dt><dd>没有连续跟踪上下文时出现第二个强候选，能量超过最强者的一半。</dd></div>
    <div><dt><code>elongated</code></dt><dd>长短轴比超过上限（默认关闭，按需开启），用于拦住连在主光斑上的杂散反射。</dd></div>
  </dl>
  <p class="para">记录测点时，先在 0.5 秒窗口里按中位数和 MAD 剔除跳点，剔除比例超过 15% 就判为 <code>outliers</code>。剩下的点还要检查时间跨度是否够长（不足 0.10 s 判 <code>short_span</code>）、有没有持续滑移（线性漂移超 2.0 px 或速率超 3.5 px/s 判 <code>drift</code>），以及抖动大不大（任一轴标准差超 2.5 px 判 <code>jitter</code>）。窗口足够安静时，第二阶段会用 Tukey 双权估计把没踩破第一道门槛的微弱毛刺权重归零。${note(4, "例外是振动频率接近帧率的 1/n 时（30 fps 下约 7.5、10、15、20 Hz），采样会聚成几簇，均值可能偏出一个振幅，15% 剔除上限会把这类共振窗拦成 outliers。")}</p>

  ${head(5, "nodes", "两个节点，不联网")}
  <p>系统由两台边缘节点和一个操作终端组成，全部运行在现场局域网内（Python 3.11–3.12 · DepthAI 2.32 · OpenCV 5）：</p>
  <dl class="card">
    <div><dt>节点 1 · 垂直度</dt><dd>树莓派 4B/5，相机 1（OAK-D Pro W 广角彩色，锁定曝光与标定焦距），USB 串口激光测距仪<small><code>server.py</code> · WebSocket 8765（<code>elevator.v2</code>）推实时数据 · HTTP 8081 报节点健康与更新</small></dd></div>
    <div><dt>节点 2 · 空间与缺陷</dt><dd>鲁班猫 RK3588（或 8 GB 树莓派），相机 2（OAK-D Pro W，800P 双目深度、800 mA 均匀红外补光而非默认点阵投射，配已标定 IMU）<small><code>oak_spatial_measure.py</code> · HTTP 8080 提供网页、硬件 MJPEG 视频（前端叠加 SVG）、REST 与 Session 中心</small></dd></div>
    <div><dt>操作终端</dt><dd>浏览器、Windows 桌面端或 Android 平板<small>React 19 · Electron 33 · Android WebView</small></dd></div>
  </dl>
  <p>网页由节点 2 提供，前端直连节点 1 的 WebSocket 取垂直度数据；节点 2 每 2.5 秒在后台非阻塞轮询节点 1 的状态，把两边的设备健康汇总到顶部的状态胶囊里。测量记录先写本地存储，再经防抖离线队列同步回节点 2，用乐观锁版本号（<code>expected_revision</code>）和原子写盘避免覆盖；板端同时生成 4 种离线 Markdown 报告，接口遵循 45 个 REST 与 11 个 WebSocket JSON Schema 契约。</p>

  ${head(6, "more", "还能测什么")}
  <p>垂直度只是其中一项。同一套终端和 Session 里还有：</p>
  <ul class="plain">
    <li><b>空间尺寸。</b>相机 2 在 800P 均匀红外补光下提供 200–12000 mm 双目深度。两点三维距离先做 5×5 边缘跳点拒收，再经 10 帧 Huber 融合（<code>δ = 1.345</code>）并按 IMU 重力分解高差与水平距；轿顶净空则先用 RANSAC 和 IMU 拉平参照面，做 3×3 邻域飞点过滤，再按 6×8 网格统计——有效点太少的未知区域绝不当成安全净空。确认后冻结读数，并把俯视图、剖面图、点云和质量日志 4 件本地证据随 Session 固定保存，不会被清理策略删掉。</li>
    <li><b>井道测站。</b>因为测距仪在 A 车、云台在 B 车，每站扫描前要先给 B 车标高：拍 A 车上的 7 号 ArUco 码，或就近看底坑地面、井道顶板；超时、激光漂移超 10 mm 或移动小车都会让标高作废。随后 360° 扫描解算截面净宽、净深、对角线、全高最小内接净空包络，以及相对底站的 ±25 mm 井壁偏差。</li>
    <li><b>缺陷检测。</b>用微调后的 DINOv2 ViT-S/14 对整图做 8 类筛查（正常加 7 类机械和磨损缺陷，支持 RKNN NPU、ONNX Runtime 和 OpenCV DNN）。模型在 223 张人工复核现场照片上训练，5 折分组交叉验证二分类 AUROC 0.93；带概率单纯形校验、时间平滑和宽幅分块裁剪，检出存为多缺陷记录。模型只给出整图提示，结果必须人工复核。</li>
    <li><b>离线报告。</b>板端规则引擎从当前 Session 生成 4 种 Markdown 报告模板（巡检汇总、超差排查与复测建议、整改优先级、现场签认单），Session 也可以导出 CSV 和 JSON。</li>
    <li><b>双车安全与升级。</b>全局小车栏按 <code>rail_cart.v2</code> 协议把 A、B 两车的停机状态完全分开校验（指令、控制器回执、独立静止证据三层确认，全用单调时钟），顶部常驻急停；A 车支持按激光高度闭环、提前 0.16 m 预停的自动下行。两台节点支持带 SHA-256 校验的离线升级，新版本须连续跑出 60 秒有效相机帧才确认生效，否则自动回滚；关键安全与数学逻辑另配有 Z3、8 个 TLA+ 规约和 Hypothesis 形式化验证。</li>
  </ul>

  ${head(7, "deploy", "部署")}
  <p>先拉取仓库与模型权重（节点 2 需先运行 <code>git lfs pull</code>），两节点各编辑对应配置文件里的相机 MXID、激光串口和节点 1 地址，再用同一个安装脚本装成 systemd 服务：</p>
  <pre><span class="c"># 节点 1：垂直度</span>
sudo CONFIG_FILE=configs/config.pi-verticality.json APP_DIR=/opt/rail_measure \\
  SERVICE_USER="$USER" ./deploy/install.sh
sudo systemctl enable --now rail-measure

<span class="c"># 节点 2：空间与缺陷（先确保已执行 git lfs pull 拉取模型）</span>
sudo CONFIG_FILE=configs/config.pi-spatial-defect.json APP_DIR=/opt/rail_measure \\
  SERVICE_USER="$USER" ./deploy/install.sh
sudo systemctl enable --now rail-measure</pre>
  <p class="para">装好后用浏览器打开 <code>http://&lt;节点2 IP&gt;:8080/</code>。配置文件在 <code>/opt/rail_measure/</code> 下修改，重跑安装脚本不会覆盖它。${note(5, "主仓库是私有仓库，克隆需要访问权限。硬件接线、串口权限、离线 wheelhouse 与验收清单见仓库里的 docs/deployment.md。")}</p>

  <p class="more-link"><a href="../index.html">英文完整文档与交互演示：垂直度 · 空间与井道 · 缺陷识别 · 工程与形式化验证 →</a></p>

  <footer><span>rail_measure v${VERSION}</span><span>示意图由 anatomy 绘制 · 照片摄于现场 · 离线自托管字体</span></footer>
</main>
</div>`;

const themeSync = `
const box = document.querySelector(".fig");
const dark = matchMedia("(prefers-color-scheme: dark)");
const sync = () => {
  const t = document.documentElement.dataset.theme;
  box.dataset.theme = t ? t : dark.matches ? "dark" : "light";
};
sync();
dark.addEventListener("change", sync);
new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
const links = [...document.querySelectorAll(".rail ol a")];
const io = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
}, { rootMargin: "0px 0px -70% 0px" });
document.querySelectorAll("h2.sec").forEach((h) => io.observe(h));
`;

const scripts = `<script>${themeSync}</script><script type="module">${fig.script.replace(/<\/(script)/gi, "<\\/$1")}</script>`;
const title = "rail_measure 导轨巡检";
const FAVICON = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Cpath d='M9 2v22M17 2v22M6 6h14M6 13h14M6 20h14' fill='none' stroke='%23171717' stroke-width='1.8' stroke-linecap='round'/%3E%3Ccircle cx='13' cy='9.5' r='2' fill='%232f8a57'/%3E%3C/svg%3E">`;
const headTags = `<title>${title}</title>${FAVICON}<meta name="claude:viewport-fit-sides" content="cover"><style>${fig.css}${style}</style>`;

const i = process.argv.indexOf("--artifact");
if (i > 0) {
  writeFileSync(process.argv[i + 1], headTags + body + scripts);
  console.log("wrote", process.argv[i + 1]);
} else {
  const meta = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`;
  writeFileSync(join(HERE, "index.html"), `<!doctype html><html lang="zh-CN"><head>${meta}${headTags}</head><body>${body}${scripts}</body></html>`);
  console.log("wrote index.html");
}
