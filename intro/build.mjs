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
  ["limits", "使用边界"],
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
.rail .rail-tools{margin:0 0 22px;padding-bottom:14px;border-bottom:1px solid var(--rule);display:grid;gap:8px}
.rail .lang-link{font-size:13px;color:var(--muted);text-decoration:none}
.rail .lang-link:hover{color:var(--ink)}
.theme-sw{display:inline-flex;padding:2px;border-radius:7px;background:var(--well);width:fit-content}
.theme-sw button{appearance:none;border:0;background:none;border-radius:5px;padding:2px 8px;font:12px/1.4 var(--sans);color:var(--muted);cursor:pointer}
.theme-sw button:hover{color:var(--ink)}
.theme-sw button[aria-pressed="true"]{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.top .theme-sw{display:none}
@media (max-width:1100px){.top .theme-sw{display:inline-flex;flex:none}}
`;

const themeSwitch = `<div class="theme-sw" role="group" aria-label="配色主题"><button type="button" data-set-theme="auto" aria-pressed="true">自动</button><button type="button" data-set-theme="light" aria-pressed="false">浅色</button><button type="button" data-set-theme="dark" aria-pressed="false">深色</button></div>`;
const themeBootstrap = `<script>(()=>{try{const t=localStorage.getItem("rail_site_theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch{}})();</script>`;

const rail = `<nav class="rail" aria-label="目录">
  <a class="brand" href="#top"><svg viewBox="0 0 26 26" aria-hidden="true"><path d="M9 2v22M17 2v22M6 6h14M6 13h14M6 20h14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="13" cy="9.5" r="1.6" fill="var(--accent)"/></svg>rail_measure</a>
  <div class="rail-tools">${themeSwitch}<a class="lang-link" href="../index.html">← 英文完整文档与交互演示</a></div>
  <ol>${SECTIONS.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join("")}</ol>
</nav>`;

const body = `
<div class="wrap" id="top">
${rail}
<main>
  <header class="top"><h1>rail_measure <span>· 电梯导轨与空间尺寸测量巡检系统</span></h1>${themeSwitch}</header>
  <p class="lede">一束激光垂下来，小车沿导轨往下爬。导轨<em>哪里弯</em>，靶纸上就看得见。</p>
  <div class="strip">${["camera", "pi", "jaw", "tracks", "target"].map((n) => `<a href="#robot" tabindex="-1"><img src="img/${n}.jpg" alt=""></a>`).join("")}</div>
  <div class="meta"><span>v${VERSION}</span><span>两个边缘节点</span><span>现场局域网，不连互联网</span><span><a href="#deploy">部署 ↓</a></span><span><a href="../index.html">英文交互文档 →</a></span></div>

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

  <p class="para">这是原理示意，按现场工装和小车实物照片画成。小车在 20 m 处设基准，之后每 2 m 停一次记录测点；读数里的 dX、dY 用的是和看板同一套偏差算法，光斑走出默认 <strong>±2.0 mm</strong> 筛查公差框（可在设置中修改，并保留显式 0.0 mm）就判为超差。${note(1, "井道高度压缩为 1 m = 10 个单位，横向偏差放大 3 倍，和靶面刻度同比例。图里导轨各段的偏差是示意数据。")}</p>

  ${head(1, "principle", "光束不动，靶板动")}
  <p>整套垂直度测量只依赖一个事实：</p>
  <blockquote><p>光束是直的，导轨不是。</p><cite>垂直度测量原理</cite></blockquote>
  <p>激光器固定在导轨顶端，光束的平面位置在整次测量中不变。小车被导轨带着走，导轨往哪边弯，靶板就往哪边偏，光斑在靶面上的位置跟着反方向挪。每个测点的 dX、dY 都是光斑相对<em>基准点</em>的偏移，单位毫米；高度来自激光测距仪。</p>
  <p class="para">像素换算成毫米由线程安全的标定记录库 <code>CalibrationStore</code> 管理：完成 ChArUco 镜头标定（3 轮逐视角 MAD 离群剔除、迭代去畸变收敛至 <code>1e-9</code>）与靶面标定（RANSAC + MAD 鲁棒单应性）后，纸面倾斜、相机旋转和广角畸变都一并修正，并在启动时自动锁定标定焦距、运行时检测 <code>focus_mismatch</code>；未标定时只乘默认比例 <code>0.256557 mm/px</code>。${note(2, "未做靶面标定时不修正纸面倾斜和相机旋转，镜头失焦时也会自动吊销已标定状态；正式测量前应先在「标定与设备」页完成镜头畸变和靶面标定。")}</p>
  <p>现场操作只有三个键，外加过曝时自动高亮的行内曝光微调条（按 1.4× 步进）：</p>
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
    <li data-n="02"><span><b>标定与调光。</b>在「标定与设备」页完成镜头畸变标定和靶面标定，锁定焦距；用行内曝光条把光斑调到不过曝。</span></li>
    <li data-n="03"><span><b>锁定光斑。</b>靶面视图里能看到光斑，徽标显示「光斑锁定」，激光高度在持续更新。</span></li>
    <li data-n="04"><span><b>设为基准。</b>小车停在基准高度，等光斑稳定后按 <kbd>S</kbd>。</span></li>
    <li data-n="05"><span><b>逐点记录。</b>每到一个高度按 <kbd>M</kbd>（或由 A 车自动下行预停），取最近 0.5 秒的多帧稳态均值；光斑还在动就拒绝并说明原因。</span></li>
    <li data-n="06"><span><b>出报告。</b>板端确定性规则引擎从当前 Session 编译 4 种离线 Markdown 报告模板，不调用任何云端服务。</span></li>
  </ol>

  ${head(4, "spot", "光斑怎么认")}
  <p>检测不再依赖全局纸面中值，而是用 4× 下采样形态学开运算估计<em>局部背景</em>，再以白平衡补偿的色度增益权重（<code>G − gain · 0.5(R + B)</code>，并保底饱和光心、在去畸变域按面积雅可比 <code>|det J|</code> 加权）求亚像素质心。没有绿色光晕（<code>min_halo_px = 8</code>）的纯白饱和反光会被直接排除。</p>
  <p>以下几种帧仍然显示和跟踪，但不进入测量平均：</p>
  <dl class="keys">
    <div><dt><code>clipped</code></dt><dd>光斑接触画面/ROI 边缘，或 1 px 膨胀边界有 ≥ 18% 紧邻白纸外的井道暗边落差，防止质心往里偏。</dd></div>
    <div><dt><code>ambiguous</code></dt><dd>没有跟踪上下文时出现第二个强候选，能量超过最强者的一半。</dd></div>
    <div><dt><code>elongated</code></dt><dd>长短轴比超过上限（默认关闭，可按需开启），用于拦截连在主光斑上的杂散拉长反光。</dd></div>
  </dl>
  <p class="para">记录测点时，先按中位数和 MAD（下限 0.5 px）剔除跳点并限制剔除比例 ≤ 15%（超限判 <code>outliers</code>）；随后校验时间跨度 ≥ 0.10 s（否则 <code>short_span</code>）、线性拟合总漂移 ≤ 2.0 px 且速率 ≤ 3.5 px/s（否则 <code>drift</code>）、任一轴标准差 ≤ 2.5 px（否则 <code>jitter</code>）。在安静窗口（<code>1.4826·MAD &lt; 0.5 px</code>）内，第二阶段 Tukey 双权估计（<code>fine_mad_floor_px = 0.20 px, c = 4.685</code>）会自动把亚阈值毛刺权重归零。${note(4, "例外是振动频率接近帧率的 1/n 时（30 fps 下约 7.5、10、15、20 Hz），采样会聚成几簇，均值可能偏出一个振幅，15% 剔除上限会把这类共振窗拦成 outliers。")}</p>

  ${head(5, "nodes", "两个节点，不联网")}
  <p>系统由两台边缘节点和一个操作终端组成，全部运行在现场局域网内（Python 3.11–3.12 · DepthAI 2.32 · OpenCV 5 · websockets 17.1，由 45 个 REST 和 11 个 WS JSON Schema 契约校验）：</p>
  <dl class="card">
    <div><dt>节点 1 · 垂直度</dt><dd>树莓派 4B/5，相机 1（OAK-D Pro W IMX378 广角彩色，锁定曝光与标定焦距），USB 串口激光测距仪<small><code>server.py</code> · WebSocket 8765（<code>elevator.v2</code>）推实时数据 · HTTP 8081 报节点健康与更新</small></dd></div>
    <div><dt>节点 2 · 空间与缺陷</dt><dd>鲁班猫 RK3588（或 8 GB 树莓派），相机 2（OAK-D Pro W，<strong>800P 双目深度 + 800 mA 均匀红外补光 + 已标定 IMU</strong>）<small><code>oak_spatial_measure.py</code> · HTTP 8080 提供网页、硬件 MJPEG 视频（前端 SVG 叠加）、REST 与 Session 中心</small></dd></div>
    <div><dt>操作终端</dt><dd>浏览器、Windows 桌面端或 Android 平板<small>React 19 · Electron 33 · Android WebView，强光现场可切浅色主题</small></dd></div>
  </dl>
  <p>网页由节点 2 提供，前端直接连节点 1 的 WebSocket 取垂直度数据；节点 2 每 2.5 秒在后台非阻塞轮询节点 1 健康状态并汇总到顶部状态胶囊。所有 Session 更新先写本地存储，再经防抖（1.5 s）离线同步队列以乐观锁（<code>expected_revision</code>）与目录 <code>fsync</code> 原子写回节点 2。</p>

  ${head(6, "more", "还能测什么")}
  <p>垂直度只是其中一项。同一套终端与 Session 里还有：</p>
  <ul class="plain">
    <li><b>空间尺寸。</b>相机 2 在 800P 均匀红外补光下提供 200–12000 mm 双目深度：两点三维距离采用 5×5 边缘展开拒收、10 帧自适应 MAD 与 Huber（δ = 1.345）联合三维融合并沿 IMU 重力分解；轿顶净空采用 RANSAC + IMU 水平锁平、3×3 空间邻域飞点过滤和 6×8 网格 <code>min_cell_above_points = 5</code> 未知区失效保护。确认后冻结并生成四件套本地证据（已保存 Session 自动固定防清理）。</li>
    <li><b>井道测站。</b>测站扫描前先做小车 B 标高定位（A 车 ID 7 ArUco 标定板 / 底坑地面 ≤ 5 m / 井道顶板 ≤ 5 m，带 300 s、10 mm 激光漂移与移动代数 CAS 失效保护），360° 扫描解算截面净宽、净深、对角线、全高最小内接净空包络及 ±25 mm 井壁偏差。</li>
    <li><b>缺陷检测。</b>微调 DINOv2 ViT-S/14 整图 8 类筛查（正常 + 7 类缺陷，RKNN NPU <code>uint8 NHWC</code> / ONNX / OpenCV），223 张人工复核样本 5 折分组交叉验证二分类 AUROC 0.93；带 <code>float64</code> 概率单纯形校验、指数时间平滑、<code>wide_frame_crops</code>、不确定类型提示及多缺陷证据持久化，结果必须人工复核。</li>
    <li><b>离线巡检报告。</b>板端确定性规则引擎生成 4 种 Markdown 模板（巡检汇总、超差诊断与复测建议、整改优先级、现场签认单），Session 支持导出 CSV 和 JSON。</li>
    <li><b>双车安全与 OTA。</b><code>rail_cart.v2</code> 三层停机确认严格隔离 A/B 两车停机状态（全部使用单调时钟），A 车支持提前 0.16 m 预停的闭环自动下行与顶部常驻急停；支持 SHA-256 校验、离线 wheelhouse、多版本回滚与 60 秒有效相机帧确认的崩溃安全 OTA 更新，并配套 Z3 + 8 个 TLA+ 规约 + Hypothesis + 27 项变异检测的形式化验证套件。</li>
  </ul>

  ${head(7, "deploy", "部署")}
  <p>先拉取仓库与模型权重（节点 2 需先执行 <code>git lfs pull</code>），两节点各编辑对应配置文件（相机 MXID、激光串口、节点 1 地址），再用同一个脚本装成 systemd 服务：</p>
  <pre><span class="c"># 节点 1：垂直度</span>
sudo CONFIG_FILE=configs/config.pi-verticality.json APP_DIR=/opt/rail_measure \\
  SERVICE_USER="$USER" ./deploy/install.sh
sudo systemctl enable --now rail-measure

<span class="c"># 节点 2：空间与缺陷（先确保 git lfs pull 已拉取模型）</span>
sudo CONFIG_FILE=configs/config.pi-spatial-defect.json APP_DIR=/opt/rail_measure \\
  SERVICE_USER="$USER" ./deploy/install.sh
sudo systemctl enable --now rail-measure</pre>
  <p class="para">装好后用浏览器打开 <code>http://&lt;节点2 IP&gt;:8080/</code>。配置文件在 <code>/opt/rail_measure/</code> 下修改，重新运行安装脚本不会覆盖它。${note(5, "主仓库是私有仓库，克隆需要访问权限。硬件接线、串口权限、离线 wheelhouse 与验收清单见仓库里的 docs/deployment.md。")}</p>

  ${head(8, "limits", "使用边界")}
  <ul class="plain">
    <li><b>是初筛，不是验收。</b>±2.0 mm 筛查框、规则引擎报告和缺陷「正常」结论都不能代替针对具体导轨型号和测量方法的国标允差判定，最终结论须由持证检验人员现场确认。</li>
    <li><b>光学系统偏差无法靠多帧平均消除。</b>连在主光斑上的非对称光晕、超出 ChArUco 标定板覆盖范围的外推边角（仿真误差可达 22.95 px）、以及窄带滤光片下可能偏绿的白色反光，都需要在真机上按规程验证。</li>
    <li><b>双目深度误差随距离平方放大。</b>远距离空间尺寸与井道壁偏差受双目基线与车体自身晃动限制，关键尺寸必须用校准钢卷尺或激光测距仪复核；轿顶净空仅反映当前静止位置的静态几何。</li>
    <li><b>缺陷分类不做目标定位。</b>模型仅输出整图 8 类概率分布，不画缺陷框，也不认识训练集之外的新型故障。</li>
  </ul>

  <p class="more-link"><a href="../index.html">查看完整英文文档与交互演示：垂直度 · 空间与井道 · 缺陷识别 · 工程与形式化验证 →</a></p>

  <footer><span>rail_measure v${VERSION}</span><span>示意图由 anatomy 绘制 · 照片摄于现场 · 离线自托管字体</span></footer>
</main>
</div>`;

const themeSync = `
const box = document.querySelector(".fig");
const dark = matchMedia("(prefers-color-scheme: dark)");
const themeBtns = [...document.querySelectorAll("[data-set-theme]")];
const sync = () => {
  const t = document.documentElement.dataset.theme;
  if (box) box.dataset.theme = t ? t : dark.matches ? "dark" : "light";
};
const applyTheme = (mode, persist) => {
  if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
  else delete document.documentElement.dataset.theme;
  if (persist) { try { if (mode === "auto") localStorage.removeItem("rail_site_theme"); else localStorage.setItem("rail_site_theme", mode); } catch {} }
  for (const b of themeBtns) b.setAttribute("aria-pressed", String(b.dataset.setTheme === mode));
  sync();
};
for (const b of themeBtns) b.addEventListener("click", () => applyTheme(b.dataset.setTheme, true));
applyTheme(document.documentElement.dataset.theme || "auto", false);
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
const headTags = `<title>${title}</title>${FAVICON}<meta name="claude:viewport-fit-sides" content="cover">${themeBootstrap}<style>${fig.css}${style}</style>`;

const i = process.argv.indexOf("--artifact");
if (i > 0) {
  writeFileSync(process.argv[i + 1], headTags + body + scripts);
  console.log("wrote", process.argv[i + 1]);
} else {
  const meta = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`;
  writeFileSync(join(HERE, "index.html"), `<!doctype html><html lang="zh-CN"><head>${meta}${headTags}</head><body>${body}${scripts}</body></html>`);
  console.log("wrote index.html");
}
