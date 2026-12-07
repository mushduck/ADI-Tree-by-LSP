# GLOSSARY.md · 命名唯一真相源

> 指代协议：对话/注释/说明页/文档提到实体一律用这里的标准名，遇到「这个/那个」先复述成标准名再动手。三要素：**中文名 / 英文名 / 简称**。层 id、节点字母、`ADI_` 函数名、存档字段为兼容存档**不改名**，只统一中文显示名。
> 本文件**只管命名/简称/id/存档字段**；公式数值见 `GAME-MECHANICS.md`，函数位置 Ctrl+F `js/layers/core*.js`（段号映射见 `core.js` 文件头），工程约定见 `AGENTS.md`。

## 1. 层（layer）

侧边栏层（`row:"side"`）：

| 中文名 | 英文名 | 简称 / id | 位置 | 说明 |
|---|---|---|---|---|
| 统计 | statistic | Stat / `stat` | 1 | 只读数据页，不参与计算 |
| QoL | Quality of Life | QoL / `auto` | 2 | 挑战解锁的开关（C1–C13/IC1–IC8/CC1–CC5，含 Continuum）；NG 不重置；层 id/函数/存档字段仍 `auto` |
| 新游戏 | New Game | NG / `ng` | 3 | 重置层：清 `stat`/`pu`/`ng`/`auto` 外一切，每次 +1 NG 点；重置/保留级别 99 |
| 永久升级 | Permanent Upgrade | PU / `pu` | 4 | 买断（PU0.1/0.2 花反物质；PU1.1 花 1e85 IP；PU1.2 花 1e320 IP） |

树层（`row`/`displayRow` 从 0 起）：

| 中文名 | 英文名 | 简称 / id | 位置 | 说明 |
|---|---|---|---|---|
| 反物质 | Antimatter | AM / `a` | 0 / 0 | 主资源层，资源 = `player.points` |
| 挑战 | Challenge | C / `ch` | 0 / 1 | 普通挑战 C1–C13 |
| 连续 | Continuous | Ctn / `ctn` | 1 / 0 | 重置层：清 DS 及之前（保留 DB/TB/G），换 CP；4 个独立连续维度花 CP 买；NG2 前隐藏 |
| 连续挑战 | Continuous Challenge | CC / `cc` | 1 / 1 | Ctn 右侧 CC1–CC5（目标 A8D 数量）；保留级别 I(6)、进出重置级别 G(5)；NG2 显示 |
| 无限 | Infinity | I / `inf` | 2 / 0 | 重置层：清反物质层全部、不动挑战层，换 IP；I 重置清 CP |
| 复制品 | Replicanti | Rep / `rep` | 2 / 1 | 资源 `player.rep.points`（初值 1）；每间隔秒 × 复制能力；倍率 `(lg(10+Rep))^3` 接进 ID |
| 无限挑战 | Infinity Challenge | IC / `ic` | 2 / 2 | IC1–IC8，目标 `1e(308×n²)` |
| 永恒 | Eternity | E / `e` | 3 / 0 | 重置层：清 I 及以下所有游戏层，换 EP；重置/保留级别 7；门槛 IP≥1e308；NG2 后显示 |
| 永恒研究 | Eternity Research | ER / `er` | 3 / 1 | 两张研究表（子页面 ert1/ert2）+ 4 种 ET 购买项；研究效果 = 行增强列，价格/效果待 YG；NG2 显示 |
| 永恒挑战 | Eternity Challenge | EC / `ec` | 3 / 2 | E 右侧挑战层；EC1–EC11 共 11 张卡（编号绑定 ER 表1），保留级别 = E(7)；NG2 显示 |
| 时间膨胀 | Dilation | Dlt / `dlt` | 3 / 3 | E 右侧挑战式开关层（单卡进入/退出）；膨胀中维度/Ts/IP/CP/EP 的 10^x→10^(x^0.8)；DP=5^(lg EPgain/20) 不累积；NG2 显示 |

层写「标准名 + id」（如「反物质层（`a`）」）；顺序由 `position` 决定，连线由 `branches` 决定（纯视觉）。`a.branches` 动态：NG1 `["ch","inf"]`，NG2 后 `["ch","ctn"]`；另有 `ctn → I/CC`、`inf → Rep/E`、`rep → IC`、`e → ER/EC/Dlt`。`inf`/`rep`/`ic` 在 NG1 前、`ctn`/`cc`/`e`/`er`/`ec`/`dlt` 在 NG2 前 `layerShown()` 返回 false。

命名术语：
- **NG 术语**：NG0=0 NG 点；NG1=1 NG 点且里程碑1达成；NG2=2 NG 点且里程碑2达成。
- **挑战**：写 `C<n>`（普通）/`IC<n>`（无限）/`EC<n>`（永恒），禁写 `c13`、`13挑战`。标注不可互换：`C[n]B`（完成奖励，永久）/`C[n]C`（进行中限制）/`IC[n]B`/`IC[n]C`/`EC[n]B`/`EC[n]C`。
- **NG 里程碑**：1 NG 点与 2 NG 点两项，文本均「解锁很多新的内容」。
- **重置级别 / 保留级别**（Reset Level / Keep Level）：级别 `AD/Tkspd=0 — DS=1 — Ctn=2 — DB=3 — TB=4 — G=5 — I=6 — E=7`；侧栏四层 `ng`/`pu`/`auto`(QoL)/`stat` 均为 99（不参与层级链）。判定 `ADI_isResetBy(id,resetLevel)=resetLevel>ADI_keepLevel(id)`（**同级保留**）；表 `ADI_RESET_LEVELS`，读 `ADI_baseKeepLevel`/`ADI_keepLevel`（core-ng.js）。机制与实时提升见 `GAME-MECHANICS.md §3.1`。
- **连续点数 CP**（Continuous Point）：ctn 层资源 `player.ctn.points`；**连续维度 CD1–CD4**（Continuous Dimension）= 虚数 `i`（Continum）/ 根号 2（Square）/ 自然对数 `e`（exponent）/ 圆周率 `π`（circle），都花 CP 买。
- **三种次数**（保留级别 = 所属层级，本层重置累加、更高级清回初值）：连续次数 CT `player.ctn.times`（初值 1）；无限次数 IT `player.inf.times`（NG 清）；永恒次数 ET `player.e.times`（初值 0，只有 NG 清）。
- **时间维度 / 时间碎片 / 永恒定理**（Time Dimensions / Time Shards / Eternity Theorem）：TD1–TD8 在 E 主页花 EP 买，链式产 `TD8→…→TD1→碎片`；ET 是 ER 两张研究表的货币，由 ER 主页 AM/IP/CP/EP 四种购买项获得。EC 编号绑定内容：AM1/DS2/Ctn3/DB4/Inf5/TB6/E7/G8/直接列9/Rep10/直接行11，表2 转置不改变编号。ER 研究标价 = 基础价，递增项 = 已购ER数×(0.5+0.02×已购ER数)（已购数按表1+表2 合计），购买时两者合计从 ET 扣；按钮同步显示效果与价格。
- **ADMult**（反物质维度倍率）：一律指 A0D~A8D 共 9 维倍率统称，不再仅指 A1D–A8D；A1D–A8D 走各自 `ADI_A<n>Dmult()`、A0D 走 `ADI_a0Mult()`（^0.5），公式不同但都叫 ADMult。写「ADMult」含 A0D，写「A1D–A8D 倍率」才排除。
- **IP / IT / IPW**（Infinity Point / Times / Power）是三个不同资源；**C13**（普通挑战）≠ **IC3**（无限挑战）；**Nerf 编号与 PU 不同源**（`Nerf1.1`≠`PU1.1`）。

## 2. 挑战类机制命名

DS/DB/TB/G/保底/NG/I 的中文名、简称、清理范围见 `GAME-MECHANICS.md §2–§4`。约定：「清什么」写到口径一级（清数量/清购买次数/清点数），收益写明乘在谁身上（DS 只乘 A8Dmult）。

**连续挑战 CC1–CC5**（`cc` 层，Ctn 右侧，NG2 显示，id `11/12/13/21/22`）：效果/奖励见 `GAME-MECHANICS.md §3.1.1`；CC1–CC5 完成各算 1 个普通挑战完成数，普通挑战页显示 `已完成 N/18（普通13+CC5）`。

## 3. 永久升级 PU（命名/价格/id）

买断制，任何重置都不清 `player.pu.upgrades`。

| 编号 | 名称 | 价格 | 效果（详见 GAME-MECHANICS §2） |
|---|---|---|---|
| PU0.1 | 维度自强 | 1e69 反物质 | 所有维度倍率 ×`(1+0.25×自己effPcs)^2×(1+0.1×同种维度总有效数)` |
| PU0.2 | 历史之力 | 1.79e308 反物质 | 所有反物质维度倍率 ×`(log10(历史最高反物质))^0.75` |
| PU1.1 | 第零维度 | 1e85 IP | 解锁 A0D；NG1 后显示 |
| PU1.2 | Tickspeed MultpP | 1e320 IP | NG1 后显示；加值 = `0.01×已购 PU 数` |
| PU2.1 | （待定，NG2） | 1.79e308 Replicanti | 星系 effPcs 加值；NG2 后显示 |
| PU2.2 | （待定，NG2） | 1.79e308 EP | 按 AM 反推 ID/TD 额外 effPcs；NG2 后显示 |

- 显示名重编号（YG 2026-11-27）：PU0.1/0.2/1.1/1.2（原称 PU1.1/1.2/2.1/2.2）。**存档 id 与函数名不改**：id `11`=PU0.1、`12`=PU0.2、`21`=PU1.1、`22`=PU1.2；`ADI_pu11Mult` 仍是 PU0.1、`ADI_pu12Effect`/`ADI_pu12Mult` 仍是 PU0.2。
- 货币：PU0.1/0.2 花反物质（`currencyInternalName:"points"`），PU1.1/1.2 花 IP（`+currencyLayer:"inf"`，即 `player.inf.points`），PU2.1 花 Rep、PU2.2 花 EP。
- **NG 门槛口径**：已购买 PU 数 ≥ 需求数；需求按 NG 次数逐档 `[2,4,6,9]`（索引 = 已完成 NG 次数，表尾沿用至 YG 给下一档）。

## 4. 资源存档字段

| 中文名 | 简称 | 存档字段 |
|---|---|---|
| 反物质 | AM | `player.points` |
| 反物质维度 A1D–A8D | AD | 购买 `player.a.buyables[11–24]`；生产累积 `player.a.prod1…prod8` |
| 计数频率 | Tkspd | `player.a.buyables[31]` |
| 计数频率强化 | TB | `player.a.buyables[34]` |
| 第零维度 | A0D | `player.a.prod0`（≥1） |
| 新游戏点 | NG | `player.ng.points`（`type:"static"`） |
| 无限点数 | IP | `player.inf.points` |
| 无限维度 ID1–ID8 | ID | 生产 `player.inf.idAmt1…idAmt8`；购买 `player.inf.buyables[21–28]` |
| Infinity Power | IPW / power | `player.inf.power` |
| 无限升级（Buyable/Upgrade） | IPB1.1–1.4 / IU1.1–3.3 | `player.inf.buyables[11–14]` / `player.inf.upgrades[11–19]` |
| 无限次数 | IT | `player.inf.times` |
| 复制品 | Rep | `player.rep.points` |
| 连续点数 / 连续次数 | CP / CT | `player.ctn.points` / `player.ctn.times` |
| 永恒点 / 次数 / 碎片 | EP / ET / TS | `player.e.points` / `player.e.times` / `player.e.shards` |
| 永恒定理 | ET | `player.er.points` |

四类数量口径（`pcs`/`effPcs`/`costPcs`/`amt`）与运算顺序（加减→乘除→乘方）见 `GAME-MECHANICS.md §1`。
