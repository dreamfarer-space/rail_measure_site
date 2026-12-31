// 中文概览。运行 node intro/build.mjs，可用 --artifact <out> 导出片段。
import { bar, photos, style, interaction } from "../site.mjs";
import { overview, cartStyle } from "../shared/overview.mjs";
import { refugeMarkup, refugeScript, refugeCss } from "../figures/refuge.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";


const HERE = dirname(fileURLToPath(import.meta.url));
const fig = JSON.parse(readFileSync(join(HERE, "..", "anatomy", "verticality", "verticality-embed.json"), "utf8"));
// VERSION：独立维护目录里在上一级，仓库里在上两级
const VERSION = readFileSync([join(HERE, "..", "VERSION"), join(HERE, "..", "..", "VERSION")].find(existsSync), "utf8").trim();

const SECTIONS = [
  ["principle","导轨垂直度"],["robot","小车结构"],["steps","测量流程"],["spot","光斑定位"],
  ["nodes","系统架构"],["more","空间尺寸"],["defects","缺陷识别"],["deploy","现场部署"],
];
const PARTS = [["tracks","同步带履带"],["jaw","导靴夹爪"],["pi","树莓派"],["camera","相机"],["target","靶板"],["endbox","测距端盒"]];

const head = n => `<h2 class="sec" id="${SECTIONS[n-1][0]}"><span>${SECTIONS[n-1][1]}</span><i>${String(n).padStart(2,"0")}</i></h2>`;
const body = `
<div id="top"></div>${bar("", true)}
<main>
${overview(VERSION,true)}
<div class="wrap">
<nav class="rail" aria-label="本页目录"><span class="label">本页目录</span>
  <ol class="toc">${SECTIONS.map(([id,t])=>`<li><a href="#${id}">${t}</a></li>`).join("")}</ol>
</nav>
<article class="article" style="min-width:0">
  ${head(1)}
  <p>井道顶部的激光器向下投出一束铅垂光。A 车沿导轨下行，导轨的弯曲带动靶板横移，背面的相机就能看到光斑移动。测距仪同时记录高度。</p>
  <div class="figure iso fig" data-theme="light">
    ${fig.stage}
    <div class="side">
      <div class="h-mouse">上下移动指针控制小车高度。也可用 <kbd>↑</kbd> <kbd>↓</kbd> 逐米移动，按 <kbd>Home</kbd> 回到基准。</div>
      <div class="h-touch">轻触图中不同高度，观察小车和读数的变化。</div>
      <div class="readout" data-readout aria-live="off"></div>
    </div>
  </div>
  <p class="fig-cap">图中以 20 m 为基准，横向偏差放大了 3 倍。dX、dY 为示意数据，单轴默认筛查限值为 ±2.0 mm，可在设置里调整。</p>
  <p>标定后，系统把光斑中心从像素坐标换算到靶面毫米坐标，再与基准点相减。更换标定记录后需要重新设基准。</p>
  <dl class="keys">
    <div><dt><kbd>S</kbd> 设为基准</dt><dd>小车停在基准位置、光斑稳定后按下，之后所有测点都相对这里计算；切换标定记录时基准自动清零。</dd></div>
    <div><dt><kbd>M</kbd> 记录测点</dt><dd>到下一个高度，画面和高度稳定后记录一次 dX、dY 和高度。</dd></div>
    <div><dt><kbd>R</kbd> 清除基准</dt><dd>重新选基准位置，已经记录的测点保留在 Session 里。</dd></div>
  </dl>


  ${head(2)}
  <p>两侧同步带履带夹住导轨中间的凸起，滚轮压在导轨顶面，导靴夹爪卡住两侧。点开照片可以查看细节。</p>
  ${photos(PARTS,"img",true)}
  <figure class="wide"><img src="img/side.jpg" alt="爬轨小车侧面：左端导靴夹爪和绿色靶板，中间相机和立塔，右端树莓派仓与测距端盒，下方是履带底盘" loading="lazy"><figcaption>侧面。左端是导靴夹爪和靶板，右端是测距端盒；下方是履带底盘，侧板开孔里能看到同步带的齿。</figcaption></figure>

  ${head(3)}
  <p>以下以 A 车测量导轨为例。</p>
  <ol class="steps">
    <li data-n="01"><span><b>开机检查。</b>两个节点在线，相机、激光测距、模型和 IMU 都显示就绪；CPU 温度低于 70°C，内存和磁盘占用低于 75%。</span></li>
    <li data-n="02"><span><b>标定与调光。</b>在「标定与设备」页完成镜头和靶面标定并锁定焦距；光斑过曝时用行内曝光条压下来。</span></li>
    <li data-n="03"><span><b>锁定光斑。</b>靶面视图里能看到光斑，徽标显示「光斑锁定」，激光高度在持续更新。</span></li>
    <li data-n="04"><span><b>设为基准。</b>小车停在基准高度，等光斑稳定后按 <kbd>S</kbd>。</span></li>
    <li data-n="05"><span><b>逐点记录。</b>每到一个高度按 <kbd>M</kbd>（或让 A 车自动下行到点停稳），取最近 0.5 秒的多帧稳态均值；光斑还在动就拒绝并说明原因。</span></li>
    <li data-n="06"><span><b>出报告。</b>板端规则引擎按固定模板从当前 Session 生成 4 种离线 Markdown 报告，不调用任何云端服务。</span></li>
  </ol>


  ${head(4)}
  <p>相机先用绿色光晕识别激光，排除纯白反光。系统从绿色通道中扣除局部背景和一半检测阈值，在连通区域内用剩余亮度加权求中心，随后只对这个中心点做镜头去畸变和靶面映射。</p>
  <p>开机或重连时，相机会恢复保存的焦距。镜头位置与标定值的偏差超过默认 ±2 步时，系统提示复查。轻微波动不会直接阻断测量。</p>
  <p>以下情况仍可在画面中查看，但相应帧不会参与测量平均。</p>
  <dl class="keys">
    <div><dt><code>clipped</code></dt><dd>光斑碰到画面或 ROI 边缘，或者外圈有 ≥ 18% 紧贴白纸外的井道暗影落差，质心会往纸内偏。</dd></div>
    <div><dt><code>ambiguous</code></dt><dd>没有连续跟踪上下文时出现第二个强候选，能量超过最强者的一半。</dd></div>
    <div><dt><code>elongated</code></dt><dd>长短轴比超过上限（默认关闭，按需开启），用于拦住连在主光斑上的杂散反射。</dd></div>
  </dl>

  <p>记录测点前，系统检查最近 0.5 秒内的光斑。跳点过多、持续滑移或明显抖动都会触发提示，待小车停稳后再试。</p>
  <p><a href="../verticality.html#what-the-camera-sees">调节曝光，观察模拟光斑（英文） →</a></p>
  ${head(5)}
  <p>两台边缘计算机通过现场局域网协作。操作终端直接连接节点 1 读取垂直度数据，由节点 2 提供页面、空间测量、缺陷识别和报告。</p>
  <dl class="card">
    <div><dt>节点 1 · 垂直度</dt><dd>树莓派 4B/5，相机 1（OAK-D Pro W 广角彩色，锁定曝光与标定焦距），USB 串口激光测距仪<small><code>server.py</code> · WebSocket 8765（<code>elevator.v2</code>）推实时数据 · HTTP 8081 报节点健康与更新</small></dd></div>
    <div><dt>节点 2 · 空间与缺陷</dt><dd>鲁班猫 RK3588（或 8 GB 树莓派），相机 2（OAK-D Pro W，800P 双目深度、800 mA 均匀红外补光，配已标定 IMU）<small><code>oak_spatial_measure.py</code> · HTTP 8080 提供网页、硬件 MJPEG 视频（前端叠加 SVG）、REST 与 Session 中心</small></dd></div>
    <div><dt>操作终端</dt><dd>浏览器、Windows 桌面端或 Android 平板<small>React 19 · Electron 33 · Android WebView</small></dd></div>
  </dl>

  <p>小车控制面板单独显示每台车的停机状态。A 车能用激光测距核对静止，B 车目前只能确认控制器回执。网络中断时，浏览器暂存测量记录，恢复连接后再与节点 2 同步。</p>
  ${head(6)}
  <p>B 车独立完成两种测量，无需 A 车提供激光高度。原井道测站已停止采集，历史会话仍可读取汇总。</p>
  <h3>模式 1 · 轿厢安全区域</h3>
  <p>先框选轿顶站立面，再框选上方结构。系统根据重力方向求竖直净距，在水平网格中寻找能完整放下安全框的位置。任何盲区都不能计入已确认的空间。</p>
  <p>试着调整净高或勾选盲区。左侧深色条代表固定障碍，斜线代表未知区域，绿框标出一种可行位置。</p>
  ${refugeMarkup(true)}
  <p class="fig-cap">模拟网格每格 50 mm，假设站立面水平，未计入行程余量和传感器误差。现场程序还支持自定义尺寸及工况余量。初筛结果须由持证检验人员复核。</p>
  <h3>模式 2 · 两点距离</h3>
  <p>在画面上选择两个点，放大微调后重新采样。系统排除边缘跳点，再融合多帧三维坐标。云台静止且重力方向有效时，还会显示竖直高差和水平距离。</p>
  <p>确认后，读数和快照随即冻结。轿顶记录还包含俯视图、剖面图、点云和质量日志，便于逐处标注障碍并复核。</p>
  <p><a href="../spatial.html#two-points">体验两点测距（英文） →</a></p>
  ${head(7)}
  <p>节点 2 可处理相机画面或上传的现场照片。模型对整张图片分类，识别间距或啮合异常、变形或老化、部件缺失或松动、污物、锈蚀、磨损和钢丝绳损伤。</p>
  <p>训练数据包含 223 张人工复核照片，其中正常 103 张、缺陷 120 张。模型只提示疑似类别，无法标出具体位置。未报警也需要人工复核。</p>
  <p><a href="../defect.html#eight-classes">查看现场样本（英文） →</a></p>
  ${head(8)}
  <p>先拉取仓库与模型权重（节点 2 需先运行 <code>git lfs pull</code>），两节点各编辑对应配置文件里的相机 MXID、激光串口和节点 1 地址，再用同一个安装脚本装成 systemd 服务：</p>
  <pre><span class="c"># 节点 1：垂直度</span>
sudo CONFIG_FILE=configs/config.pi-verticality.json APP_DIR=/opt/rail_measure \\
  SERVICE_USER="$USER" ./deploy/install.sh
sudo systemctl enable --now rail-measure

<span class="c"># 节点 2：空间与缺陷（先确保已执行 git lfs pull 拉取模型）</span>
sudo CONFIG_FILE=configs/config.pi-spatial-defect.json APP_DIR=/opt/rail_measure \\
  SERVICE_USER="$USER" ./deploy/install.sh
sudo systemctl enable --now rail-measure</pre>

  <p>用浏览器打开 <code>http://&lt;节点2 IP&gt;:8080/</code>。主仓库需要访问权限，接线与串口配置见仓库内的部署手册。</p>
  <footer><span>rail_measure v${VERSION}</span><a href="../index.html">英文完整文档 →</a></footer>
</article></div></main>`;

const scripts = `<script>${interaction}</script><script>${refugeScript}</script><script type="module">${fig.script.replace(/<\/(script)/gi, "<\\/$1")}</script>`;
const title = "rail_measure 导轨巡检";
const FAVICON = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Cpath d='M9 2v22M17 2v22M6 6h14M6 13h14M6 20h14' fill='none' stroke='%23171717' stroke-width='1.8' stroke-linecap='round'/%3E%3Ccircle cx='13' cy='9.5' r='2' fill='%232f8a57'/%3E%3C/svg%3E">`;
const headTags = `<title>${title}</title>${FAVICON}<meta name="claude:viewport-fit-sides" content="cover"><style>${cartStyle}${fig.css}${style}${refugeCss}</style>`;

const i = process.argv.indexOf("--artifact");
if (i > 0) {
  writeFileSync(process.argv[i + 1], headTags + body + scripts);
  console.log("wrote", process.argv[i + 1]);
} else {
  const meta = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`;
  writeFileSync(join(HERE, "index.html"), `<!doctype html><html lang="zh-CN"><head>${meta}${headTags}</head><body>${body}${scripts}</body></html>`);
  console.log("wrote index.html");
}
