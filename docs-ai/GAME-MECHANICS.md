# GAME-MECHANICS.md · 游戏规则与公式（v0.3.56）

> 只讲**游戏怎么算**。实现真相在 `js/layers/core*.js`（按层拆分，段号映射见 `core.js` 文件头）；改数值/公式后同步 `ui-text.js` 说明页与本文件。
> 命名见 `GLOSSARY.md`；工程约定见 `AGENTS.md`；引擎能力见 `TMT-functions.md`。函数位置/接入点 Ctrl+F core 文件即可。

## 1. 四类数量口径

| 口径 | 用途（只在这一处用） | 实现 |
|---|---|---|
| `pcs` | 只表示买到第几个，**不进公式** | `ADI_pcs(layer,id)` |
| `effPcs` | 效果公式只认它 | `ADI_effPcs` = pcs + 增益 |
| `costPcs` | 价格公式只认它 | `ADI_costPcs` = pcs − 减项 |
| `amt` | 生产公式只认它 | 各层自存字段（如 `player.a.prodN`） |

初始 `effPcs = costPcs = pcs`；2 NG 点后 Nerf2.1 让 `effPcs÷(1+0.025×NG点)`、`costPcs×(1+0.025×NG点)`（所有层 buyable 通用）。**显示口径（YG 2026-12-07，同日修订）**：所有 buyable 按钮**不再显示「购买数」行**；按钮上统一显示「有效购买数 = effPcs 真实值（直接购买来源，可小数，Nerf2.1 / IC2C / IC5B / EC4B 等会改它）」——temp.js 统一在 display 末尾追加，并剥掉层定义自带的重复行。「等级」行 DB(32)/TB(34)/G(33)/DltB 等仍显示 pcs（整数、formatWhole），Ts(31) 不显示等级行（改为只显示效果与统一追加的有效购买数）。tooltip 的「有效购买数」显示**总有效数**：Tickspeed(a/31) = `ADI_tsEffPcs()`（含 TB/IU3.1/C9C/CC3C/IC3C 等加成），其他按钮 = `ADI_effPcs()`。每个值 = **一个函数 + 三段**：加减 → 乘除 → 乘方；变化项直接写在函数体里，不再包子函数。有底数的幂（底数/指数为常量、函数或变量）归**乘除**；属于某加数内部构成的幂归**加减**；只有"无底数、作用于最终结果"的幂归**乘方**——本项目暂无，乘方步全空。写公式必须标口径（`价格=…^costPcs`、`效果=…^effPcs`、`产量=amt×…`），禁写裸「数量」。

## 2. 反物质层 `a`

链：A1D 产反物质；A(n)D 产 A(n−1)D（n=2…8）。
**ADMult 口径**：一律指 A0D~A8D（9 维）倍率统称；A1D–A8D 各自 `ADMult = MultpP^effPcs × …`，A0D 走专属 `ADI_a0Mult()`（^0.5），公式不同但都叫 ADMult。
**产量 = 数量 × ADMult × Tkspd**（A1D–A8D；A0D 自产不吃 Tkspd）；**数量 = effPcs + 上一维度本 tick 生产累积**（存 `player.a.prod1…8`）；同 tick 先算完全部增量再统一累加。

**A0D（第 0 维度，PU1.1 解锁）**：数量存 `player.a.prod0`（初值 1，解锁后 ≥1）；**自产 = 数量^0.5 × 全体倍率^0.5 × diff**，不吃 Tickspeed；数量乘进 Tickspeed 倍率。倍率 = `(DBMult × C2B × C3B × C7B × Power × PU0.1全体项 × PU0.2 × IU1.1 × IU2.3)^0.5`；IC4B 后再整体 `^1.05`。PU0.1 全体项 = `1+0.1×8维总有效数`（需买 PU0.1）。**不吃** C3C / IC4C / 专属倍率（`MultpP^effPcs`、PU0.1 自己那项、DSMult、IC8C Rep）。

| 维度 | MultpP | Startcost | Basecost | Basescale |
|---|---|---|---|---|
| A1D | 2.125 | 10 | 1e2 | 3 |
| A2D | 2.25 | 100 | 1e3 | 4 |
| A3D | 2.375 | 1e4 | 1e4 | 6 |
| A4D | 2.5 | 1e7 | 1e6 | 9 |
| A5D | 2.625 | 1e11 | 1e9 | 13 |
| A6D | 2.75 | 1e15 | 1e12 | 18 |
| A7D | 2.875 | 1e20 | 1e15 | 24 |
| A8D | 3 | 1e25 | 1e20 | 31 |

- **价格**：`A[n]Dcost = Startcost × Basecost^costPcs × Basescale^((costPcs÷7)^2)`，每维独立常量与函数。
- **Tkspd**：MultpP 1.13 / Startcost 1 / Basecost 20 / Basescale 3；效果 = `Tkspd_upg_effect^effPcs`，`Tkspd_upg_effect = (1.13 + C9B + Geffect1 + PU1.2加值) × Geffect2`（G=0 且无加成时 1.145）；价格 = `1 × 20^costPcs × 3^((costPcs÷7)^2)`。
- **Continuum**（QoL 开关 `player.adiContinuumOn`，默认关、跨所有重置保留）：仅 A1D–A8D / Ts。由当前 AM 反解价格曲线 `cost(q)`（log10 空间 `a·q²+b·q+c`，用 `cost(0/1/2)` 现场拟合），`q÷ADI_costPcs(...,1)` 还原真实 pcs；`effPcs = max(已购 pcs, continuum pcs)`。价格/存档仍走整数，A0D 不受影响。实现 `ADI_continuumRealPcs()`（core-a.js）接进 `ADI_effPcs()` 加减段；QoL clickable 200 切换。
- **免费购买**：AM > 1.79e308 → 买 AD/Ts 不扣费；IP > 1e1000 → 买 ID 不扣 IP。只免花费不免门槛（仍需 `points ≥ cost`，不足按钮灰、买满停）。锁存标记 `adiAmFree`/`adiIdFree`，数值回落不失效；前者在无限/NG 重置清，后者只在 NG 清。
- **DB 保留 G 里程碑**（inf 层 id 12）：DB 购买数达 40 → DB 保留级别提到 G(5)；锁存标记 `adiDbKeepG` 跨 DB/TB/星系/无限保留，只在 NG/E 清。
- **保底**：A1D 数量 = 0 且反物质 < A1D 单价 → 每 tick 补到正好 1 个 A1D 的价格（只补钱，不代点购买）。
- **DS 维度献祭**：清 A1D–A7D 生产累积（购买次数保留，A8D 不动）；`DSMult = (log10(献祭前 A1D 数量)÷7)^2`，只乘 A8D；初值 1；条件：有 A8D 且收益严格更高。`dsCount` 只在 IC2C 自动献祭间隔有用：`0.2×max(1,dsCount)` 秒，跨普通重置保留、只在 I/NG/E/挑战进出清 a 层时归零。
- **DB 维度提升**：花 A8D；重置所有维度+Tkspd+DS+反物质，保留 DB/TB/G 次数。`DBMult = 3^effPcs` 乘所有维度；价格 = `2+1.25×costPcs+(0.2×costPcs)^2`。
- **TB 计数频率强化**：花 A8D，需 1 NG 点。重置 DB 及之前一切（维度/Tkspd/DS/DB/反物质），保留 TB/星系/献祭次数；C12B 后保留级别提到 G(5)，可跨星系保留。无 MultpP，效果加在 Tkspd 有效购买数：第一效果 `4×TB`，第二 `10×TB^0.75`（C12C 系数 −6）；即 `Tkspd 效果 = Tkspd_upg_effect^(Tkspd有效数 + 4×TB + 10×TB^0.75)`。价格 = `3+2×costPcs+(0.4×costPcs)^2`。
- **G 星系**：花 A8D；重置所有维度+Tkspd+DS+DB+TB+反物质，保留星系次数。`Geffect1 = 0.015×(1+G)^1.5`、`Geffect2 = 1.01^G`，只改 Tkspd 底数；价格 = `4.1+4.5×costPcs+(0.8×costPcs)^2`。
- **PU 永久升级**（买断，任何重置都不清）：
  - PU0.1（1e69）：所有维度倍率 × `(1+0.25×自己effPcs)^2 × (1+0.1×同种维度effPcs之和)`；对**反物质维度（A1D–A8D）与无限维度（ID1–ID8）各自独立生效**（各用自己的 effPcs 算自己那项、各自的 8 维和算全体项；`ADI_pu11IdMult(i)`+`ADI_idTotalEffPcs()`）。
  - PU0.2（1.79e308 反物质）：所有反物质维度倍率 × `(log10(历史最高反物质))^0.75`。
  - PU1.1（**1e85 IP**，花 `player.inf.points`）：解锁 A0D（见上），NG1 后显示。
  - PU1.2（**1e320 IP**，花 `player.inf.points`）：NG1 后显示；Tickspeed MultpP 加值 = `0.01×已购 PU 数量`（接进 `ADI_tsUpgEffect()`）。
  - PU2.1（**1.79e308 Replicanti**，花 `player.rep.points`）：NG2 后显示；星系（a buyable 33）effPcs `+log10(当前 Replicanti)/300`。
  - PU2.2（**1.79e308 EP**，花 `player.e.points`）：NG2 后显示；按当前 AM 反推额外 effPcs **的 2%**：I1D–I3D 用原价格公式 `^20`，T1D–T3D 用 `^5000`（均取消 costPcs 加倍）；ID/TD 本身仍按原货币购买。
  - 挂载顺序（A8D）：DSMult → DBMult → PU0.1 → PU0.2。
- **永不重置**：`player.timePlayed`、`player.maxPoints`、`player.devSpeed`。

## 3. 新游戏 NG

- **门槛**：已购买 PU 数 ≥ 需求数；需求按 NG 次数逐档 `ADI_NG_REQUIREMENTS = [2,4,6,9]`（索引 = 已完成 NG 次数，超出表尾沿用最后一档）；四个 PU 都有价格。
- **收益**：每次 +1 NG 点（`ADI_NG_GAIN = 1`），`player.ng.points` 只增不减。
- **重置范围**：除 `stat`/`pu`/`ng`/`auto` 外所有已注册层全清（含反物质层、挑战、无限、复制品、IC），新层自动纳入；`timePlayed`/`maxPoints`/`devSpeed` 天然保留，反物质归 0 后由保底补回，挑战状态置空。
- **术语**：NG0=0 NG 点；NG1=1 NG 点且里程碑1；NG2=2 NG 点且里程碑2。
- **里程碑（永久）**：1 NG 点与 2 NG 点两项，文本均「解锁很多新的内容」。NG1 解锁 `inf`/`rep`/`ic` 显示、Nerf1.1/1.2/1.3 生效、PU1.1/PU1.2 显示；NG2 解锁 Nerf2.1（Nerf1.3 失效）与 PU2.1/PU2.2 显示。
  - Nerf1.1：AD Basecost × `(5×2^序号)^(NG点)`；Tkspd Basecost × `3^(NG点)`。
  - Nerf1.2：`IP gain = 10^(log10(当前反物质)÷(300+20×NG点^2))`。
  - Nerf1.3：**仅 NG1**——星系**价格购买数 ×1.11**（`ADI_costPcs("a",33)`，作用于 costPcs）；NG2 因 Nerf2.1 失效，不叠加。
  - Nerf2.1（NG2）：**所有 buyable** `effPcs÷(1+0.025×NG点)`、`costPcs×(1+0.025×NG点)`；实现在 `ADI_effPcs`/`ADI_costPcs` 乘除段，全层通用。
  - Nerf2.2（NG2）：**29 项**（AD A1D–A8D / ID ID1–ID8 / CD CD1–CD4 / Tickspeed / TD T1D–T8D）的 `Startcost'=(Startcost×5)^1.25`、`Basecost'=(Basecost×49)^1.1`；DB/TB/G 不受影响。**挑战因子/Nerf1.1 先进乘方**：C1B `÷4^完成数`、C5B `×0.95`、Nerf1.1 的 `(5×2^序号)^NG点`/`3^NG点` 都算在变换前的 Startcost/Basecost 里。实现 `ADI_nerf22Start()`/`ADI_nerf22Base()`：加减段用 Startcost、乘除段底数用 Basecost。
  - Nerf2.3（NG2）：**AD/Tickspeed/A0D 最终倍率 `^(1/(1+0.04×NG点数))`**（NG2 `^1/1.08`，NG3 `^1/1.12`…）。实现 `ADI_nerf23Exp()`；AD 在 `ADI_dimMult(i)` 分发层（IC4C/IC4B 后）统一乘方、Ts 在 `ADI_tsMult()` 乘方步、A0D 在 `ADI_a0Mult()` 末尾（^0.5 / IC4B ^1.05 后）。
  - Nerf2.4（NG2）：**所有 ID 的 MultpP `÷2.5`**（15→6、20→8…50→20）；`ADI_nerf24IdMultpP()`，8 个 `ADI_IDnmult()` 底数统一走它。

## 3.1 连续 `ctn`（重置链 AD/Tkspd — DS — Ctn — DB — TB — G — I）

- **显示条件**：`layerShown()` = NG2 达成（NG2 前隐藏）。**树链动态**：NG1 时 `a.branches=["ch","inf"]`（AM 直连 I）；NG2 后 `["ch","ctn"]`，`ctn.branches=["inf","cc"]`；Ctn/CC 占 `displayRow 1`，`inf`/`rep`/`ic` 顺移到 `displayRow 2`。
- **CP gain**：`CP = (A8DeffPcs^0.5)^(A8DeffPcs^0.5) × CU1.1 × CU1.2 × EU1.1`（CU5.1 后两个 0.5 都 →0.65；EU1.1 = `lg(100+当前EP)^2`）；门槛 `A8DeffPcs>1`（`ADI_effPcs("a",24)`）。CP 由引擎入账保留。
- **重置级别/保留级别框架**：级别 `AD/Tkspd=0 — DS=1 — Ctn=2 — DB=3 — TB=4 — G=5 — I=6 — E=7`；侧栏 `ng`/`pu`/`auto`(QoL)/`stat` 均为 **99**，不参与层级链。各层级初始保留级别 = 自己的重置级别；保留级别 R 表示不会被重置级别 ≤ R 的重置清除（**同级保留**）。判定 `ADI_isResetBy(id,resetLevel)=resetLevel>ADI_keepLevel(id)`；表 `ADI_RESET_LEVELS`，读 `ADI_baseKeepLevel`/`ADI_keepLevel`（core-ng.js）。
  - **Ctn 重置**：清 DS 及之前（维度/Tkspd/DS/反物质），保留 DB/TB/G；Ctn 自身按框架判定（初始 Ctn(2) 同级不清——CP/CD/res/升级全保留）。CP gain 由引擎 `addPoints` 在 onPrestige 后累加到保留的 CP 上。
  - **DB/TB/G/I 重置**：经 `ADI_resetLayerA`（或 I 的 `ADI_iResetContent`）按各自级别（3/4/5/6）判定是否清 Ctn；三类挑战 `ch`/`ic`/`cc` 保留级别均 I(6)，故 I 及以下不清、E(7)/NG 仍清。NG 遍历所有层含 Ctn/CC。
  - **挑战直接复用所属级别的重置内容**（YG 2026-12-08）：C/IC 进出走 `ADI_fullReset()` → `ADI_iResetContent(true)`，与无限重置共用同一份 I 级内容（AM 免费标记、Rep 数量/计时、InfPWR、ID 数量、Ctn 全按级别判定；只额外保留 `a.milestones` 防重复弹窗，且不发 IP/无限次数）；CC 进出走 `ADI_ccReset()` → `ADI_gResetContent()`（星系购买同函数，QoL「G 不重置」早退只在购买路径）；EC/Dlt 进出与 ER 重置预设走 `ADI_ecReset()` → `ADI_eResetContent()`（永恒重置同函数，含时间碎片；不发 EP/永恒次数、不结算 DP、不恢复 ER 预设）。
  - **挑战级别明确**（YG 2026-12-07）：C/IC 重置级别=无限 I(6)、保留级别=I(6)；CC 重置级别=星系 G(5)、保留级别=I(6)。`ch`/`ic`/`cc` 三项 `ADI_baseKeepLevel=6`，sim 已固化断言。
  - **InfPWR / IDamt**（YG 2026-12-07）：`ADI_RESET_LEVELS` 登记 `infPower:"g"`/`idAmt:"g"`，保留级别 G(5)——星系(G5)同级不清、无限(I6)及以上才清。I 级重置时 `ADI_iResetContent()` 按 `ADI_isResetBy` 判定：清 power 回 0、ID 数量回价格购买数（pcs）。星系重置不碰这两个字段。**进入 C / IC（挑战重置级别 I=6）也重置 InfPWR 与 ID 数量**（共用 `ADI_iResetContent`），CC 进出（G=5）不清。
  - **复制品 Rep**（YG 2026-12-07）：数量/计时保留级别 G(5)，`ADI_KEEP_BOOSTS` 加 `{who:"rep",to:"i",when:IC8B}` → IC8B 后升到 I(6)，无限重置不清数量（IC8B 前清）。升级等级 `repBuyables` 保留级别恒 I(6)（无限重置同级不清、始终保留），只有 E/NG 清。
  - **引擎原生链不生效**：所有玩法层设 `resetsNothing:true`（或 `type:"none"`），引擎 `doReset` 在 `addPoints` 后提前 return，原生收尾链不走；范围全靠各层 `onPrestige` 手写。原生 `rowReset` 判定是严格 `>`（同级不清），与 `ADI_isResetBy` 一致；`row:"side"` 层在原生链里因 `isNaN("side")` 不被清。
- **Ctn 保留级别里程碑**：当前 CP **实时判定**，掉回门槛以下回退。100 CP → 提到 **TB(4)**（Ctn/DB/TB 都不清，G 及以上才清）；1e10 CP → 提到 **G(5)**（Ctn/DB/TB/G 都不清，只有 I 及以上清）。保护范围整个 Ctn 层（CP+CD 购买数+4 资源+5 CBuyable+10 CU+连续次数）。
- **连续次数**（`player.ctn.times`，初值 1）：连续重置时获得，本次 = `1×CU2.1效果`；**保留级别 = Ctn(2)**：本层重置旧次数+本次累加，DB/TB/G/I/E/NG 清回初值 1。三种次数保留级别 = 所属层级（`ADI_RESET_LEVELS` 的 `ctnTimes:2`/`infTimes:6`/`eTimes:7`）。
- **5 CBuyable + 10 CU**：消耗资源按组：组1 CP、组2 Continum、组3 Square、组4 exponent、组5 circle。CBuyable 价格随购买数增长、自定义扣费；CU 固定价一次性买断。布局：组1 在重置按钮下方/CD 上方（CBuyable1.1 左、CU1.1/CU1.2 右横排）；组2–5 各放对应 CD 按钮下方（CBuyable 下竖排两个 CU）。

  | 项 | 效果 | 价格（costPcs = 价格购买数） |
  |---|---|---|
  | CtnB1.1 | 所有 CD 的 MultpP `+0.25×effPcs^0.5` | `100^(costPcs^1.25)` |
  | CU1.1 | 连续点获取 `×(1+0.2×连续次数)^4` | 100 CP |
  | CU1.2 | 连续点获取 `×1.2^(5个CBuyable的effPcs总和+4个CD的effPcs总和)` | 1e6 CP |
  | CtnB2.1 | ADMult `×(lg(20+Continum))^effPcs` | `10^costPcs × 5^((costPcs/4)²)` |
  | CU2.1 | 连续次数获取 `×A8DeffPcs^0.75` | 100 Continum |
  | CU2.2 | TB 第二效果系数 `+3` | 1e24 Continum |
  | CtnB3.1 | Tickspeed MultpP `+0.008×effPcs` | `125^(costPcs^1.25)` |
  | CU3.1 | Tickspeed Basecost `÷9` | 141 Square |
  | CU3.2 | IDMult `×(Ts有效数量)^(0.5+0.02×星系)` | 1.414e21 Square |
  | CtnB4.1 | 所有 CD 倍率 `=[lg(100+CP)×∏lg(100+resᵢ)]^(0.5×effPcs)`（与 5.1 交换） | `1e4^costPcs × 343^(costPcs^1.5)` |
  | CU4.1 | ADcost 最终值 `^0.98` | 271 exponent |
  | CU4.2 | 复制能力 `+0.03×(lg(100+Exponent))^0.75` | 2.718e28 exponent |
  | CtnB5.1 | IP gain `×circle^(0.25×effPcs^0.5)`（circle = CD4） | `125^costPcs × 36^(costPcs^1.5)` |
  | CU5.1 | CP 公式中 A8D 的指数 `0.5→0.65`（底数与指数都加） | 314 circle |
  | CU5.2 | 星系第二效果底数 `+0.005` | 3.14e31 circle |

  `effPcs` 未买 CBuyable 时中性（CtnB1.1 加值 0、CtnB2.1/5.1 倍率 1）；CU5.1 改在 CP gain 的 `a8^0.5→a8^0.65`；CtnB2.1 的 `lg` = log10。
- **4 个连续维度 CD1–CD4**（互相独立、不链式、不参与 CP gain，都花 CP 买）：

| 编号 | 名称 | 产出资源 | MultpP | Startcost | Basecost | Basescale |
|---|---|---|---|---|---|---|
| CD1 | 虚数 i | Continum | 1.25 | 1 | 25 | 5 |
| CD2 | 根号 2 | Square | √2 | 128 | 300 | 9 |
| CD3 | 自然对数 e | exponent | e | 5000 | 2560 | 36 |
| CD4 | 圆周率 π | circle | π | 2e5 | 2e5 | 100 |

- **CD 公式**（照 AD 标准口径）：价格 `Startcost×Basecost^costPcs×Basescale^((costPcs/7)^2)`；效果 `(MultpP + CtnB1.1加值)^effPcs × CtnB4.1倍率 × EU1.1倍率`；产量 `amt×效果`。`effPcs` = 自己的 effPcs（独立无链式输入）；各 CD 的 effPcs 会反过来计入 CU1.2 的指数。
- **主页**：重置按钮上方只显示「你拥有[X]连续点数。」；下方两行显示 4 个资源名与数量（与按钮列对齐），4 个 CD 横向间隔排列（一行 4 个，字号 12px/标题 15px）。

## 3.1.1 连续挑战 CC1–CC5

- **框架**：`cc` 层（`type:"none"`、NG2 显示、Ctn 右侧）含 5 个挑战，id `11/12/13/21/22`，目标 A8D 数量 `2/8/15/70/500`（`ADI_ccGoal(n)`，`canComplete()` 读 `ADI_dimAmt(8)`）。保留级别 `ch/ic/cc=6`（=I 层），进出走 `ADI_ccReset()` → `ADI_gResetContent()` = G(5) 级（DB/TB 按级别清、G 保留，Ctn/InfPWR/Rep 同级不清）。挑战中进行无限重置不获得 IP（`ADI_inAnyChallenge()` 含 CC）。
- **完成计数**：每个完成的 CC 视为 1 个普通挑战完成数，计入 `ADI_normalDone()`（C1B 的 `Startcost÷4^完成数`、IU2.2 的 `2^完成数`）；普通挑战页显示改为 `已完成 N/18（普通13+CC5）`。
- **CC1**：挑战中 A1D–A8D 的**效果购买数 ^0.6**（`ADI_effPcs()` 乘方步，Nerf2.1 之后）；价格扣费走原口径，不消耗前一种维度。奖励：解锁 AD/Ts 的 Continuum 开关；AD 按前一种维度数量获得额外 effPcs，用同一价格曲线反解、此方式 `costPcs×5`（`ADI_cc1PrevDimPcs()`）。曲线拟合按 tick 缓存（`ADI_CURVE_CACHE`，`updateTemp()` 每帧清空）。
- **CC2**：挑战中 DBMult 完全退出维度/UI/价格（统一 `ADI_dbDimMult()` 返回 1），只乘进 DS 增益。奖励：QoL 开关「DB 不重置」（完成后永久解锁，`ADI_doDBReset()` 早退）；每个 DB 基础倍率 +1（3→4）。DB 价格不受影响。
- **CC3**：挑战中 `Tickspeed 效果数量÷5`（`ADI_tsEffPcs()` 乘除段）。奖励：QoL 开关「TB 不重置」；TB 第二效果指数 `0.75→0.80`。
- **CC4**：挑战中星系有效数量 `(G×lg(10+CP))^0.25`（`ADI_effPcs("a",33)` 乘除段）。奖励：QoL 开关「G 不重置」；Ctn 保留级别提到 I(6)（`ADI_keepLevel("ctn")`）；连续维度产量 `×Tickspeed效果数量^(1+星系×0.025)`（`ADI_cdProduce()`）。
- **CC5**：挑战中「计算加成时」复制品数量 `^0.2`（`ADI_cc5RepAmt()`，用于 `ADI_repMult()` 与 IC8C 的 8 处 ADMult），IPB1.1–1.4 与 ID1–ID8 效果数量 `×0.25`。奖励：QoL 自动购买 IPB 与复制品两升级（id 15/16，clickable 201/202）；ID Basecost `^0.9`（永久）。

## 3.2 永恒 `e`

- **重置级别/保留级别**：`E=7`，高于 `I=6`。E 重置按 `ADI_isResetBy(id,7)` 清保留级别 <7 的层（a/ctn/cc/inf/rep/ic/ch），保留侧栏 `stat`/`pu`/`ng`/`auto`、`e` 自身与同级支线 `er`/`ec`/`dlt`（NG 点不清）。
- **树链**：`…→I→E`（`inf.branches` 加 `"e"`）；E 在 `displayRow 3`/position 0，是层级链顶；`e.branches=["er","ec","dlt"]`（纯视觉）。**NG2 后显示**（`layerShown()` = `ADI_ngMilestone2()`）。
- **E 右侧三层**：`displayRow 3` 的 position 1/2/3 依次 `er`(ER)/`ec`(EC)/`dlt`(Dlt)，均 `type:"none"`、NG2 显示；ER 已实装 6×6 研究表与 4 种 ET 购买项，EC 已实装 11 张挑战卡（内容见 §7），Dlt 已实装挑战式开关与指数削弱（见 §7.2）。
- **资源**：EP `player.e.points`；时间碎片 TS `player.e.shards`；永恒定理 ET `player.er.points`（ER 主页 4 种购买项获得）。
- **EP gain** = `9^(lg(IP)/300) × EU1.2(1+永恒次数)^2 × EB1.1(3^(effPcs^0.9))`；门槛 `IP≥1e308`。实现在 `core-eternity.js`/`row4.js`。
- **永恒次数**（`player.e.times`，初值 0）：E 重置 +1（本层累加）；保留级别 = E(7)，即 Ctn/DB/TB/G/I 重置都不清，只有 NG 清回 0。
- **时间维度 TD1–TD8**（E 主页，8 个 buyable id 11–14/21–24，2 行×4 列文本仿 AD）：**链式生产** `TD8→…→TD1→时间碎片`。价格 = `Start×Base^costPcs×Scale^((costPcs/7)^2)` **EP**（NG2 起 Start/Base 吃 Nerf2.2）；倍率 = `MultpP^effPcs × EU2.2`（指数只取主动购买的有效购买数 `ADI_effPcs("e",buyableId)`，**不含链式产出 tdProdAmt**；effPcs=0 时 `MultpP^0=1`，EU2.2 未买中性值 1 → 倍率 1；YG 2026-12-07）；产量 = `ADI_tdAmt(i)`（数量含链式产出）×倍率。

  | 维度 | Start | Base | Scale | MultpP |
  |---|---:|---:|---:|---:|
  | T1D | 10 | 5 | 2 | 3 |
  | T2D | 32 | 16 | 5 | 4 |
  | T3D | 500 | 125 | 20 | 5 |
  | T4D | 1e4 | 2.7e3 | 128 | 6 |
  | T5D | 1e7 | 1e4 | 1000 | 7 |
  | T6D | 1e12 | 1e10 | 1e5 | 8 |
  | T7D | 1e25 | 1e15 | 1e7 | 9 |
  | T8D | 1e50 | 1e20 | 1e10 | 10 |

- **时间碎片对 Ts 加成**：`ADI_effPcs("a",31) += 7×(lg(10+Time Shards))^0.85`；0 碎片不加成。
- **永恒研究 ER 两页表**（YG 2026-12-05）：ER 层三个子页 = 主页（介绍 + ET 购买）+ 永恒研究表1 + 永恒研究表2。两表各用一个原生嵌入层 `ert1` / `ert2` 承载（`layerShown:false`，不在树里显示）——列数不同（5 / 6），单套 `upgrades` 装不下。每个研究效果 = **所在行内容增强所在列内容**；表2 = 表1 转置（行列互换，效果方向随之互换）。
  - 表1（`ert1`，6 行×5 列）：行 = 直接/DS/DB/TB/G/Rep，列 = 直接/AM/Ctn/Inf/E，30 节点（id 11..15 / 21..25 / … / 61..65）。
  - 表2（`ert2`，5 行×6 列）：行 = 直接/AM/Ctn/Inf/E，列 = 直接/DS/DB/TB/G/Rep，30 节点（id 11..16 / … / 51..56）。
  - **四边标注**（YG 2026-12-05）：左=行内容、上=列内容、右=行挑战名、下=列挑战名；表2 同格式。
  - **EC 编号绑定内容、不随表2 转置改变**（以表1 为基准）：先忽略「直接」行/列，第 n 列 = `2n-1`、第 n 行 = `2n`，最后直接列 = EC9、直接行 = EC11。即 `AM=EC1, DS=EC2, Ctn=EC3, DB=EC4, Inf=EC5, TB=EC6, E=EC7, G=EC8, 直接列=EC9, Rep=EC10, 直接行=EC11`。
  - **价格**（表1 第1行起）：`基础价 + 已购ER数 × (0.5 + 0.02 × 已购ER数)`，花 ET；已购ER数 = 表1+表2 合计（`ADI_erBoughtCount()`）。购买走 `pay` 钩子从 `player.er.points` 扣，价格同源显示。
  - **表1 第1行（直接行，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 1.1 (11) | T1D effPcs + `(lg(10+DSMult))^0.1` | 1 |
    | 1.2 (12) | A8D effPcs ×1.02 | 4 |
    | 1.3 (13) | 连续维度 MultpP ×2 | 6 |
    | 1.4 (14) | IPgain 中 NG 点系数 −5 | 10 |
    | 1.5 (15) | EB1.1 效果底数 +0.5 | 16 |
  - **表1 第2~6行第1列（已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.1 (21) | DS gain ×(A8D effPcs)^(DB购买数) | 3 |
    | 3.1 (31) | DB Basecost −0.2 | 4 |
    | 4.1 (41) | TB Basecost −0.5 | 7 |
    | 5.1 (51) | G 第二效果底数 +0.005 | 11 |
    | 6.1 (61) | 复制能力 ^3 | 18 |
  - **表1 第2行 DS（第2~5列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.2 (22) | A1D–A7D 倍率 ×DSMult^0.1（不含 A8D） | 8 |
    | 2.3 (23) | 连续维度 Mult ×(lg(1e10+DSMult))^4 | 12 |
    | 2.4 (24) | ID 倍率 ×DSMult^0.03 | 17 |
    | 2.5 (25) | T1D–T3D 倍率 ×DSMult^0.01 | 25 |
  - **表2 第1行（直接行，6 项，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 1.1 (11) | 无限次数在**所有效果公式**中按 `无限次数^3` 计（统一入口 `ADI_infTimesEff()`；含 IU2.1、EU2.1、表2 4.3；产量/存档/显示仍用原始次数） | 2 |
    | 1.2 (12) | DSMult ^1.15 | 5 |
    | 1.3 (13) | DBMult ^1.1 | 8 |
    | 1.4 (14) | TB 第一/第二效果系数分别 +0.5 / +1 | 11 |
    | 1.5 (15) | G Basecost −0.5 | 14 |
    | 1.6 (16) | 复制速度 ×8（间隔 ÷8） | 16 |
  - **表1 第3行 DB（第2~5列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 3.2 (32) | DBMult 对 Tickspeed 生效 | 9 |
    | 3.3 (33) | DBMult^0.07 对连续维度生效 | 14 |
    | 3.4 (34) | IPgain ×20^DB | 20 |
    | 3.5 (35) | EPgain ×(1+DB)^1.5 | 32 |
  - **表1 第4行 TB（第2~5列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 4.2 (42) | 所有 AD effPcs +0.11×TB | 11 |
    | 4.3 (43) | CPgain ×6^TB | 18 |
    | 4.4 (44) | Inf PWR 指数 +0.05×TB^0.5 | 27 |
    | 4.5 (45) | Time Shards 系数 +0.02×TB^0.5 | 38 |
  - **节点命名**（YG 2026-12-06）：节点名 = `表号.行.列`，表1 前缀 `1.`、表2 前缀 `2.`（如 `1.2.3` = 表1 第2行第3列，`2.3.2` = 表2 第3行第2列）；按钮上显示该名。
  - **表1 第5行 G（第2~5列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 5.2 (52) | Tickspeed effPcs +星系有效数量^2 | 17 |
    | 5.3 (53) | G 有效数量个 Tickspeed 对 CD 生效 | 24 |
    | 5.4 (54) | 复制品升级 effPcs +2×星系有效数量 | 30 |
    | 5.5 (55) | EPgain ×(2+星系有效数量)^4 | 40 |
  - **表1 第6行 Rep（第2~5列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 6.2 (62) | ADcost ÷ Rep | 21 |
    | 6.3 (63) | CPgain ×Rep^0.33 | 33 |
    | 6.4 (64) | IDMult ×Rep^0.12 | 60 |
    | 6.5 (65) | EPgain ×lg(Rep) | 78 |
  - **表2 第4列 TB（第2~5行，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.4 (24) | TB Startcost − Tickspeed effPcs^0.5 | 16 |
    | 3.4 (34) | TB 第一效果系数 +0.1×CtnB 总有效购买数^0.5 | 20 |
    | 4.4 (44) | IU1.3 / IU2.1 / IU3.2 对 TB 再生效一次 | 27 |
    | 5.4 (54) | TB effPcs +0.5×lg(1e10+EP) | 35 |
  - **表2 第3列 DB（第2~5行，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.3 (23) | DB MultpP × Tickspeed 每级效果 | 11 |
    | 3.3 (33) | DB MultpP ×(3+连续次数) | 15 |
    | 4.3 (43) | DB Startcost −3×(lg(100+无限次数))^2（下限 0） | 23 |
    | 5.3 (53) | DB 有效购买数 +永恒次数^0.5 | 30 |
  - **表2 第2行 AM（第2~5列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.2 (22) | DSMult ×(A2D–A7D 数量连乘)^0.001 | 7 |
    | 3.2 (32) | DSMult ×(Ctn 五资源连乘) | 9 |
    | 4.2 (42) | DSMult × 无限力量效果 | 13 |
    | 5.2 (52) | DSMult × 时间碎片带来的 Tickspeed | 25 |
  - **表2 第5列 E（第2~5行，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.5 (25) | G 第一效果指数 +0.1×`lg(lg(1e10+当前AM))` | 19 |
    | 3.5 (35) | G Startcost −2×所有 CD 有效购买数总和 | 25 |
    | 4.5 (45) | G 有效数量 +`lg(10+无限次数)`（效果值口径） | 35 |
    | 5.5 (55) | G 第二效果底数 +0.001×EB有效数量总和^0.5 | 48 |
  - **表2 第6列 Rep（第2~5行，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.6 (26) | 复制速度 ×Tickspeed 有效数量^0.75 | 21 |
    | 3.6 (36) | 计算加成时 Rep 数量 ×(Ctn 4 资源连乘)^2 | 30 |
    | 4.6 (46) | 复制能力 ^(Inf PWR 的指数) | 50 |
    | 5.6 (56) | RepU 价格 ÷ EP^9 | 69 |
  - **表2 第2~5行第1列（直接列，已实装）**：
    | 节点 | 效果 | 基础价 |
    |---|---|---:|
    | 2.1 (21) | Tickspeed effPcs ×1.02 | 5 |
    | 3.1 (31) | 连续升级所有 log10() ×1.5（CU + CBuyable 全部） | 8 |
    | 4.1 (41) | IDMultpP ×10 | 10 |
    | 5.1 (51) | EPgain ×(3+ER有效数量)^2 | 18 |
  - **ET / ER 数量口径（YG 2026-12-06）**：ET 总量 = 4 个 ET Buyable 的有效数量之和（实时导出）；`player.er.points` 记作**已花费 ET**，可用 ET = 总量 − 已花费；买 ET Buyable 不再给 points +1。**涨价公式**用 ER 的**购买数量**（`ADI_erBoughtCount()`），**效果公式中的 ER 数量**用 ER 的**有效数量**（`ADI_erEffCount()`，已购一个记 1）。
  - **涨价 NG 修正（YG 2026-12-06）**：涨价公式里的 ER 购买数量先乘 `(1 + 0.025×NG点)`，再代入 `n×(0.5+0.02n)`。主页与两张研究表上方显示「你当前拥有 x 个 ET」（可用 ET）。
  - **按钮显示**（YG 2026-12-05）：每个已实装研究的按钮上同步显示效果文本与购买价格（标价 + 递增 ET）。
  - 其余 49 节点价格与效果待 YG 下一批，仍 `canAfford:false` 不可购买。
- **ET 购买项**：ER 主页上方 4 buyable，各消耗 AM/IP/CP/EP 买 1 ET；价格用 `costPcs`：AM `1e((25600+1600×costPcs)×costPcs)`、IP `1e((80+4×costPcs)×costPcs)`、CP `1e((32+costPcs)×costPcs)`、EP `(4+costPcs)^(costPcs^1.5)`。主页有纵横滚动条，手机端可拖动。
- **ER 场景预设（后台，不展示给玩家）**：`player.er.presets` 按场景 key 存一套 ER 清单 `{t1, t2, spent}`（`t1`/`t2` = 两表已购 id 数组，`spent` = 该场景已花费 ET）。场景 key 由 `ADI_erSceneKey()` 判定，**Dlt > 当前 EC(ec1..ec11) > none**，优先级固定（Dlt 与 EC 可同时存在时算 Dlt）。`player.er.curScene` 记当前场景 key。
  - **生命周期**：切场景时 `ADI_erPresetSync()`（ER 层每 tick 调）先存旧场景快照、再载新场景预设（新场景首次为空）；买 ER 时 `ADI_erBuyResearch()` 调 `ADI_erPresetSave()` 即写入当前场景；**只有玩家点重置才清空**该场景预设——引擎的 E / EC / Dlt 自动重置不改预设。首次 sync（含老存档迁移）把当前 ER 状态作为当前场景基线、不清空。NG 会随 `player.er` 一起全清。
  - **加载时 ET 不足**（YG 2026-12-07）：`ADI_erPresetApply()` 不再直接恢复清单+花费，而是清空当前 ER 后按**节点标价（不含递增项，`ADI_erNodeBase`）从便宜到贵**依次购买；实际扣费仍用 `ADI_erNodeCost()`（标价+随已购数增长的递增项），ET 不够的跳过。因此恢复后 `spent` 可能 ≠ 预设记录的 `spent`（递增项随当前已购数变化）。
  - **E 重置不清 ER**（YG 2026-12-07）：`ADI_onEternityPrestige()` 在重置链后把 ER 恢复到 **none 基础预设**（走 `ADI_erPresetApply()`），并设 `skipPresetSaveOnce` 防止下一 tick 把恢复的 none ER 误写进当前场景预设；其他场景预设不变。时间碎片 `player.e.shards` 在 E 级重置内容 `ADI_eResetContent()` 里清零，永恒 / EC / Dlt / 本按钮都清。
  - **重置按钮**（ER 主页 clickable id=11，「重置永恒研究」）：`ADI_erResetPreset()` 清空当前场景 ER + ET 花费（`player.er.points=0`，即返还 ET）、清空该场景预设，并执行一次 **E 级重置链**（`ADI_ecReset()` → `ADI_eResetContent()`：清 I 及以下 a/ctn/cc/inf/rep/ic/ch 与时间碎片），但**不给 EP、不涨永恒次数、不结算 Dlt DP、不恢复 ER 预设**；其他场景预设不受影响。
- **永恒升级 EU**（E 主页，单位 EP）：EU1.1 `CD/ID/CP/IP 倍率 ×lg(100+当前EP)^2`（2）；EU1.2 `EPgain×(1+永恒次数)^2`（8）；EU1.3 `可用IP买A8D，pcs倍率1`（1e14）；EU2.1 `永恒次数获取×lg(100+无限次数)`（32768）；EU2.2 `TD倍率×游玩时间(h)×永恒次数`（1e8）；EU2.3 `Inf Buyable pcs +(lg(100+EP))^0.75`（1e25）。
- **永恒购买项 EB**（E 主页花 EP，效果用 effPcs、价格用 costPcs）：EB1.1 `EPgain×3^(effPcs^0.9)`，价格 `32^costPcs`；EB1.2 `IPB1.3底数+0.05×effPcs^0.5`，价格 `10^(costPcs²)`；EB1.3 `Time Shards 效果系数×(1+0.05×effPcs)`，价格 `10^(3×costPcs+2^(costPcs/10))`。

## 4. 无限 `inf`

- **门槛**：当前反物质 ≥ 1.79e308（取重置前的值，不取整）。
- **收益 IP**：`10^(log10(当前反物质)÷(300+20×NG点^2)) × IPB1.3 × IPB1.4 × CtnB5.1 × EU1.1`（即 Nerf1.2；引擎 `addPoints` 入账）。**任何挑战中（C1–C13/IC1–IC8）无限重置都不获得 IP**，重置本身照常。
- **重置范围**：反物质层全部+反物质归 0；`rep` 数量与计时清空、升级保留；`inf.power` 清零、ID 数量回 `costPcs`；不动挑战层及 `ic`/`pu`/`ng`/`stat`/`auto`。层级链 NG > I > AM，NG 清 IP。
- **无限次数**：`player.inf.times`，每次无限重置 +1、IU3.3 每秒再加本次可获次数的 1%；C13B 完成后本次可获次数 = 最高 DB^0.5（保底 1），否则 1。**NG 重置清零**。

## 5. 无限维度 ID / 无限升级

- **ID 常量**：

| 维度 | MultpP | Startcost | Basecost | Basescale |
|---|---|---|---|---|
| ID1 | 15 | 1e8 | 1e3 | 4 |
| ID2 | 20 | 1e11 | 2e4 | 10 |
| ID3 | 25 | 1e16 | 1e6 | 30 |
| ID4 | 30 | 1e25 | 1e8 | 100 |
| ID5 | 35 | 1e40 | 3e12 | 400 |
| ID6 | 40 | 1e90 | 1e16 | 2.5e3 |
| ID7 | 45 | 1e120 | 1e24 | 4e4 |
| ID8 | 50 | 1e180 | 1e30 | 1e6 |

- **ID**：价格 = `Startcost×Basecost^costPcs×Basescale^((costPcs÷7)^2)`；效果 = `MultpP^effPcs × (lg(10+Rep))^3 × PU0.1倍率 × CU3.2倍率 × EU1.1倍率`（PU0.1 对 ID 的两项需买 PU0.1；**MultpP 为上表原值，NG2 起按 Nerf2.4 ÷2.5**）；产量 = `amt×IDmult`（**不吃 Tickspeed**）。IC1B：效果 ×`log10(Tickspeed 效果)`（对开启对应自动化的 ID 生效、跨 NG 保留）；IC6C：Rep 因子改除数；IC7C：ID 倍率不再 ×0。Infinity Power 效果：`ADMult×max(1,power)^2.5`（IC8C 指数 ÷5 → ^0.5；IC7C 指数 ×0 → 效果 1；IC7B +0.5）。
- **IPB**（花 IP，价格用 `costPcs`）：

| 编号 | 效果 | 价格 | 接入点 |
|---|---|---|---|
| IPB1.1 | DBMult 底数 ×`(1+0.2×effPcs^0.75)` | `6^(1+costPcs)` | `ADI_dbMult()` |
| IPB1.2 | ADMult 底数 ×`(1+0.15×effPcs)` | `10^(costPcs²)` | 8 个 `ADI_A<n>Dmult()` |
| IPB1.3 | IP gain ×`2^effPcs` | `16^(costPcs^1.1)` | `ADI_infIPGain()` |
| IPB1.4（NG2） | IP gain ×`lg(100+Inf Power)^(0.5×effPcs)`（未买 ×1） | `1e110×(1e4)^costPcs×4^(costPcs^1.25)` | `ADI_infIPGain()` |

- **IU**（固定价一次性买断，3×3，花 IP）：

| 编号 | 效果 | 价格 | 接入点 |
|---|---|---|---|
| IU1.1 | AD 倍率 ×`(log10(10+4×游玩分钟))^2` | 100 | 8 个 ADMult |
| IU1.2 | AD 价格 ÷`(1+IP)` | 325 | 8 个 ADcost |
| IU1.3 | TB 第一效果系数 4→6 | 2880 | `ADI_tbEff1()` |
| IU2.1 | AD 的 effPcs +`2×log10(1+无限次数)` | 666 | `ADI_effPcs("a",11–24)` |
| IU2.2 | Tkspd ×`2^(完成挑战数)`；完成数 = 普通数+2×IC 数+CC 数 | 4444 | `ADI_tsMult()` |
| IU2.3 | AD 倍率 ×`IP^0.1×(log10(100+IP))^2` | 114514 | 8 个 ADMult |
| IU3.1 | Tkspd 有效数量 +`8×星系有效数量` | 1e270 | `ADI_tsEffPcs()` |
| IU3.2 | DB/TB/G 的 effPcs +`0.4×(log10(10+IP))^0.4` | 1e233 | `ADI_effPcs("a",32/33/34)` |
| IU3.3 | 每秒自动获得本次可获无限次数的 1% | 1e8 | `inf.update(diff)` |

  按钮显示口径：效果一律以「当前：」开头；小于 1 的价格系数（IU1.2）显示倒数（实际除数）；加项类（IU2.1/IU3.1/IU3.2）显示 `+[n]`；IU3.3 显示 `+[n]/s`。

- **复制品 Rep**：资源初值 1（重置后按 1 计），计时按秒累加；两条升级花 IP。**间隔** = `1.2×(1+0.01×lg(Rep)^0.5)×2^(lg(Rep)/600)×0.9^effPcs` 秒；**能力** = `1+0.04×effPcs`；每间隔秒 Rep 数量 × 能力。价格：RepU1 = `10^(60+10×costPcs+(costPcs÷7)^2)`；RepU2 = `10^(60+5×costPcs+0.2×(costPcs÷7)^1.5)`。**Rep 倍率** = `(lg(10+Rep))^3`，乘进每个 ID 倍率。无限重置清数量与计时、等级保留（IC8B 后不清）；NG 清。

## 7. 挑战

普通挑战 C1–C13：目标统一 1.79e308，进/出都走 I 级重置内容（`ADI_iResetContent(true)`，与无限重置同一份内容，不送 IP/无限次数）；完成 B 奖励永久生效，C1B–C12B 解锁 QoL（原自动化）。

| 挑战 | 挑战效果 (C) | 完成奖励 (B) |
|---|---|---|
| C1 | A1D 数量^(0.5/效果数) ×0.5 | Startcost ÷4^完成数 + 自动 A1D |
| C2 | ADMult ÷3^序号 | ×(1+DB×0.1+TB×0.25+G×0.5)^2 + 自动 A2D |
| C3 | 买维度/Ts 后倍率降至 0.1%，每秒 +0.1% | ×(1+0.1×本次无限秒数) + 自动 A3D |
| C4 | MultpP^0.75 | MultpP +0.1 + 自动 A4D |
| C5 | costPcs ×1.25 | Basecost ×0.95 + 自动 A5D |
| C6 | A7D/A8D 倍率 ×0；DB/星系改吃 A6D 且价格 ×2 | DB/TB/G Basecost ×0.95 + 自动 A6D |
| C7 | 奇数维度数量^(0.75/效果数) ×0.5 | ×`(Π(n=0..8) log10(100+AnD数量))^0.5` + 自动 A7D；A0D 倍率照旧调用该因子（整体再 ^0.5 → 实际 ^0.25） |
| C8 | DB/星系失效；献祭倍率 = 本次倍率×当前倍率^0.8，且重置所有维度（A1D–A8D 购买次数+生产累积全清，Tkspd/DB/G 不动） | 献祭倍率 ×(1+献祭前 A8D 有效数量)^3 + 自动 A8D（C8B 在 `ADI_dsMultGain()` 内，**每次献祭都生效**） |
| C9 | Ts 有效数 ×0.5（不取整） | Ts MultpP +0.01 + 自动 Ts |
| C10 | DB 效果失效；AD 价格 ÷ DBMult^2 | DB 保留级别提到 TB(4) + 自动 DB |
| C11 | 星系效果 ×0.2 | 星系第一效果系数 +0.005 + 自动星系 |
| C12 | TB 第一效果 ×0；第二效果系数 −6 | TB 保留级别提到 G(5) + 自动 TB |
| C13 | 偶数 AD 倍率 ×0；奇数维度链式生成；IU 全失效 | 被动 IP = 可获IP×0.01%/(lg(1e10+可获IP))^2；无限次数 = 最高 DB^0.5（保底 1；峰值买 DB 时记录，CC2B 下照常，跨普通重置保留，I/NG 清零） |

IC1–IC8（IC7/IC8 内容与奖励及目标已对调：IC7 = `1e19712`，IC8 = `1e15092`；自动 ID 序号仍与挑战序号相同）：进出 fullReset；IC1C 同时生效 C1/C2/C3/C4/C5/C9/C11/C12（奖励不叠加）；每个 IC 完成 = 2 个额外普通完成数；挑战中无限重置无 IP。

| 挑战 | 挑战效果 (C) | 完成奖励 (B) |
|---|---|---|
| IC1 | 同步上述 8 条 CnC | 自动 I1D；ID 倍率 ×`log10(Tickspeed 效果)`（对开启对应 QoL 开关的 ID 生效） |
| IC2 | 只能自动献祭，间隔 `0.2×max(1,DS次数)` 秒；DS 倍率 ×`A1D^0.25`；DB/TB/G 有效数 ×0.25 | 自动 I2D/DS；DS 倍率 ×`A1D^0.02`；DS 不重置 |
| IC3 | Ts 有效数 ^0.75；Ts 效果 ×`1.1^G` | 自动 I3D；星系第二效果底数 +0.005 |
| IC4 | ADMult ^0.75 | 自动 I4D；ADMult ^1.05 |
| IC5 | DB/TB/G 价格 pcs ×1.5 | 自动 I5D；DB/TB/G 效果 pcs ×1.05 |
| IC6 | 复制品升级效果 pcs = 50；Rep 因子改除数；进入时复制品数量回到 1 | 自动 I6D；复制速度 ×`(Ts有效数量^0.25)` |
| IC7 | 无限力量效果指数 ×0（效果归 1）；星系有效数 ×0.3；DB 有效数 = DB基础×星系有效数（星系已×0.3） | 自动 I7D；Power 指数 +0.5 |
| IC8 | Power 指数 ÷5（2.5→0.5）；ADMult ×`Rep^0.5` | 自动 I8D；复制品的保留级别提升到无限(I6) |

**QoL**（Quality of Life，原自动化）：A1D–A8D/Ts 每帧买满；DB/TB/G、DS、ID 每 0.05s 一轮，DB/TB/G 按 **G > TB > DB** 买满。C13B 被动 IP 属 QoL，无限次数增加才是奖励。CC2B/CC3B/CC4B 完成后分别永久解锁「DB/TB/G 不重置」开关；CC5B 解锁「自动 IPB」。开关状态存 `player.auto`，不参与任何重置。

### 7.1 永恒挑战 EC1–EC11

`ec` 层（`type:"none"`、NG2 显示）含 11 张挑战卡，id `11/12/13/21/22/23/31/32/33/41/42`（`ADI_EC_IDS`），判定 `ADI_ec(n)`/`ADI_ecDone(n)`（inChallenge/hasChallenge("ec")）。**编号绑定 ER 表1 内容、不随表2 转置改变**：AM=EC1、DS=EC2、Ctn=EC3、DB=EC4、Inf=EC5、TB=EC6、E=EC7、G=EC8、直接列=EC9、Rep=EC10、直接行=EC11。EC12/EC13 已按 YG 要求删除（2026-12-07）。

- **目标**：暂用 1.79e308 反物质（`ADI_ecGoal()` = `ADI_CH_GOAL`，YG 未给 EC 专属目标）。
- **保留/重置**：EC 保留级别 = E(7)，与永恒层级相同——E 重置同级保留，只有 NG(99) 清；进出挑战走 `ADI_ecReset()` → `ADI_eResetContent()`（与永恒重置同一份 E 级内容），按 E 级清 I 及以下（`a/ctn/cc/inf/rep/ic/ch`）与时间碎片，保留 `e/er/ec/dlt` 与侧栏；不发 EP / 永恒次数、不结算 DP、不恢复 ER 预设。
- **峰值追踪**（均存 `player.ec`，只在对应挑战进行中每 tick 由 `ADI_ecTrackPeak()` 取最大值；保留级别 = E，E 重置不清、NG 清）。**口径（YG 2026-12-07）：峰值一律取「历史最高」——进出挑战、重开一轮都不清零**，所以第二次进同一张 EC 会直接兑现上一轮的成绩；玩家可见的当前峰值列在 EC 说明页。字段：`peakA1D`（初值 1，EC1 用 A1D 倍率）、`peakA8D`（初值 0，EC2 用 A8D 数量）、`peakCP`（初值 0，EC3 用连续点）、`peakDbPcs`/`peakTbPcs`/`peakGPcs`（初值 0，EC4/6/8 用主动购买 DB/TB/G 数）、`peakIP`（初值 0，EC5 用 IP）、`peakTsMult`（初值 1，EC7 用 Tickspeed 最终倍率 `ADI_tsMult()`）、`peakEffPcs`/`peakRepEff`/`peakDimMult`（空对象，EC9/10/11 用「每维各自」峰值，key = `layer_id`，如 `a_11`/`rep_11`）。

| 挑战 | 挑战效果 (C) | 完成奖励 (B) |
|---|---|---|
| EC1 | ADMultpP **底数** `^0.1`（接在 `ADI_ch4Base`，与 C4C 同位置）；每个 Tickspeed 每级倍率**底数** `^0.1`（接在 `ADI_tsUpgEffect` 第三步） | 所有 AD 的 MultpP **底数** ×`(lg(挑战内最高 A1D 倍率))^0.2`（`ADI_ec1Reward()` 乘在 `ADI_ch4Base`，与 EC1C 同位置，随后进 `^effPcs`；A0D 无 MultpP 不参与） |
| EC2 | **强制每 tick 献祭 DS**（`ADI_ec2ForceSacrifice()`，可献祭就献祭，无视 IC2C 间隔）；`DSMult^0.25`（接在 `ADI_dsMult()` 出口）；**所有来源于 DSMult 的效果反转**（不含对 DSMult 自身的加强）：乘→除、加→减、`^x`→`^(1/x)`——作用点含 A8D 自身倍率（`×DSMult`→`÷DSMult`）、`ADI_er22AdBoost`（DSMult^0.1）、ER2.3（DS→Ctn）、ER2.4（DS→Inf）、ER2.5（DS→E）、ER1.1（T1D effPcs，加→减）；不反转 `ADI_dsMult()` 内的 ER2.1.2（^1.15）与表2第2行（×各因子） | `DSMult^(1+0.003×挑战内最高A8D数量^0.5)`（`ADI_ec2RewardExp()`，乘在 `ADI_dsMult()` 出口的指数上） |
| EC3 | 连续层 5 种资源（CP + res1–4）在**计算加成时** `^0.05`（`ADI_cResBonus(i)`，只用于加成公式、不改价格/门槛/扣费）；连续点 gain 的 `root=(A8DeffPcs^e)`，CP 改为 `root^(root×0.75)` | 连续维度 Mult ×(挑战中最高连续点)`^0.1`（`ADI_ec3Reward()`，峰值 `player.ec.peakCP`） |
| EC4 | DB Basescale `×20` 且价格 `×3`（价格 = 线性部分×3 + `(Scalebase×20×pcs)^2×3`，scale 项被平方放大） | DB 有效购买数 +**挑战内来源于玩家购买的最高有效购买数（=购买数 pcs）** `×0.1`（峰值 `player.ec.peakDbPcs`，只取主动购买 pcs 本身，不含 IU3.2/ER5.4/IC7C 星系等外部加成） |
| EC6 | TB Basescale `×10` 且价格 `×3` | TB 有效购买数 +**挑战内来源于玩家购买的最高有效购买数（=购买数 pcs）** `×0.1`（峰值 `player.ec.peakTbPcs`，同上口径） |
| EC8 | G Basescale `×5` 且价格 `×3` | G 有效购买数 +**挑战内来源于玩家购买的最高有效购买数（=购买数 pcs）** `×0.1`（峰值 `player.ec.peakGPcs`，同上口径） |
| EC5 | 最终 IDMult `^0.25`（接在 `ADI_idMult()` 返回值）；IPB1.1–1.4 的 effPcs `×0.25`（EFF_MULS 规则） | ID 与 IPB（1.1–1.4）的 effPcs `+0.15×(lg(挑战内最高IP))^0.5`（`ADI_ec5EffAdd()`，峰值 `player.ec.peakIP`） |
| EC7 | TDMult `^0.1`（接在 `ADI_tdMult()` 最终） | TDMult `×8^((lg(挑战内最高Tickspeed 最终倍率))^0.5/100)`（`ADI_ec7Reward()`，峰值 `player.ec.peakTsMult`） |
| EC9 | A1D–A8D / ID1–ID8 / TD1–TD8 各第 **6–8** 维倍率 `=1`（CD 仅 4 维不参与，A0D 无 buyable 不参与） | 四类维度**每维各自**：effPcs `+该维挑战内最高effPcs×0.01`（`ADI_ec9EffAdd()`，峰值 `peakEffPcs[layer_id]`） |
| EC10 | RepU 价格 `pcs×3`（COST_MULS）且价格整体 `^2`；复制速度 `^0.75`（间隔 `^(4/3)`）、复制能力 `^0.75`（`core-rep.js`） | RepU 每维各自：effPcs `+该维挑战内最高effPcs×0.1`（`ADI_ec10EffAdd()`，峰值 `peakRepEff[rep_id]`，id 11/12） |
| EC11 | 所有维度倍率降低到 `min(原倍率, (lg(原倍率))^5 × 原倍率^0.05)`（`ADI_ec11DimOut()`，接在 A/ID/TD/CD 四倍率出口；原倍率 ≤1 时不削，避免负数倍率） | 每维各自：倍率 `×(该维挑战内最高倍率)^0.2`（削弱后实际值，`ADI_ec11MultReward()`，峰值 `peakDimMult[layer_id]`） |

**EC2C 反转实现**：统一走三个辅助函数——`ADI_ec2FlipMul(base,x)`（×→÷）、`ADI_ec2FlipAdd(base,x)`（+→−）、`ADI_ec2FlipPow(base,x)`（`^x`→`^(1/x)`），非 EC2 时原样返回。**反转范围 = 「来源于 DSMult 的效果」（DSMult 作为来源去加强别的东西），不包括「对 DSMult 自身的加强」**：
- 反转：A8D 自身倍率、`ADI_er22AdBoost`（DSMult^0.1→AD）、ER2.3（DS→Ctn）、ER2.4（DS→Inf）、ER2.5（DS→E）、ER1.1（T1D effPcs）。
- 不反转：`ADI_dsMult()` 内的 ER2.1.2（`DSMult^1.15`）与表2第2行（×各因子）——这些是加强 DSMult 本身，原样保留。

### 7.2 时间膨胀 Dlt

`dlt` 层（`type:"none"`、NG2 显示）为**挑战式开关**：单张挑战卡 id=11，点卡片进入/退出，`ADI_inDlt()` = `inChallenge("dlt",11)`。进入/退出都走 `ADI_ecReset()` → `ADI_eResetContent()`（与 EC / 永恒同一份 E 级内容：清 I 及以下与时间碎片，不发 EP/永恒次数），再单独清本轮 dt；保留级别 = E(7)，只有 NG 清。

- **指数削弱**（YG 2026-12-07）：膨胀中，所有维度倍率（A1D–A8D、ID1–ID8、TD1–TD8、CD1–CD4、A0D）、Tickspeed（`ADI_tsMult()`）、IP gain（`ADI_infIPGain()`）、CP gain（`ADI_ctnGain()`）、EP gain（`ADI_eternityGain()`）统一由 `10^x` 变 `10^(x^0.8)`，即 `v → 10^((lg v)^0.8)`（`ADI_dltExp()`，接在各统一出口；v≤1 时原样，因 lg(1)=0→10^0=1）。退出 Dlt 即恢复。
- **DP**（膨胀点数）：`DP = 5^((lg EPgain)/20)`，`log` 按项目惯例取 log10。**不累积**——在 Dlt 内的永恒重置时由 `ADI_dltSettle()` 基于当次（削弱后）EPgain 覆盖写 `player.dlt.dp`（不 +=；`player.dlt.points` 自 2026-12-07 起改存 dt）；退出 Dlt 后 DP 保留。EPgain≤1 时 lg≤0 → DP<1，按公式字面不设保底。
- **dt（dilated time）**：**Dlt 层原生资源 = `player.dlt.points`**（DltU 升级花它）；DP 另存 `player.dlt.dp`。**峰值 dt 不随进出清零（YG 2026-12-07）**：每轮膨胀只清手上的 dt，`peakDt` 保留历史最高 → `DltB1.3` 的星系加值与 `DltU1.2` 的 ET 加值在退出膨胀后依然生效（永久）。Dlt 内每秒累积 `dt += DP × 2^(B1.2 effPcs) × diff`（`ADI_dltTick()`）；峰值 `player.dlt.peakDt`。**重置/保留级别同 E**：进出 Dlt 按 E 级重置 I 及以下并把 dt/peakDt 清零（每轮膨胀独立），DP 与三个 DltB/DltU 保留（E 重置不清）；只有 NG 全清。

**DltB 购买项**（id 11/12/13，花 dt，`ADI_dltBuyables()`；cost 里的 pcs = `ADI_costPcs("dlt", id)`）：

| 购买项 | 效果 | 价格 |
|---|---|---|
| DltB1.1 | DPgain `×3^effPcs`（接在 `ADI_dltSettle()` 的 DP 覆盖值上） | `(25+costPcs)^pcs` |
| DltB1.2 | dt 生产速率 `×2^effPcs`（接在 `ADI_dltDtRate()`） | `(10+costPcs)^pcs` |
| DltB1.3 | 星系有效 pcs `+(1+0.05×effPcs)×(lg(峰值dt))^0.85`（`ADI_dltGalaxyPcsAdd()`，接 core.js EFF_ADDS 的 `aG`） | `10^(costPcs^1.5)` |

**DltU 升级**（id 11/12/13/21/22/23，引擎原生 upgrade，`currencyLayer:"dlt"`/`currencyInternalName:"dt"` 花 dt；固定价买一次永久生效）：

| 升级 | 效果 | 价格 |
|---|---|---|
| DltU1.1 | ADMult `×dt^600`（Dlt 内 `×dt^4000`，`ADI_dltU11Mult()`，接 `ADI_dimMult()` 出口） | 1000 dt |
| DltU1.2 | ET（ER 永恒定理）总数 `+lg(峰值dt)`（`ADI_dltU12Add()`，接 `ADI_eternityTheorems()` → 同步影响 `ADI_etAvailable()` 可用 ET；不是永恒次数） | 1e6 dt |
| DltU1.3 | dt 生产速率 `×TD 总有效购买数`（`ADI_dltU13Mult()`，接 `ADI_dltDtRate()`） | 1e8 dt |
| DltU2.1 | Dlt 内 AD（含 A0D）与 Tickspeed `^1.1`（`ADI_dltU21Exp()`，接 dimMult/a0Mult/tsMult） | 1e13 dt |
| DltU2.2 | IPgain `×dt^50`（Dlt 内 `×dt^200`，`ADI_dltU22Mult()`，接 `ADI_infIPGain()`） | 1e19 dt |
| DltU2.3 | DB/TB/G Basescale `×0.9`（`ADI_dltU23Scale()`，接三价格函数的 scale 项） | 1e28 dt |

U1.1/U2.2 的「Dlt 中改为」= 同一升级按 `ADI_inDlt()` 切换指数（非两个独立效果）。U2.1 只在 Dlt 内生效，Dlt 外无效果。
