# AGENTS.md · 常驻速览（v0.3.55）

> 仓库 `D:\wbdworkspace\ADI-Tree-by-LSP`（无撇号）。本文件是**唯一常驻上下文**，新对话读它即可。
> AI 文档 6 份，全在 `docs-ai/`；下文不带路径的 `.md` 均指本目录，**只在 §6 场景读对应文件，不要整批塞进上下文**。

## 0. 铁律（违反即返工）

1. 数值/公式一律 **YG 定**：不改、不平衡、不新增平衡参数。**公式数值优先于文本数值**。
2. 改文件 → `git commit` + 版本末位 +1；四处一致：`js/mod.js` 的 `VERSION.num` = git tag = `index-mobile.html` 内联值 = 文档版本号。
3. **没跑完 §1 四关不许说"改好了"**；sim 只求不崩，时长由 YG 亲自测。
4. 模糊指代先复述成 `GLOSSARY.md` 标准名再动手；新数值先登记 GLOSSARY 再写代码。
5. 一条公式三处同步：对应 `core-*.js`（唯一真相）→ `ui-text.js`（玩家可见）→ `GAME-MECHANICS.md`。冲突以代码为准。

## 1. 四关（每次改完必做）

| # | 命令 | 判据 |
|---|---|---|
| 1 | `node --check <改过的 js>` | 语法（引号/反引号写错在这抓） |
| 2 | 项目根 `node test/sim.js`（改哪层可先 `node test/sim.js <层>` 快验） | 退出码 0、无 NaN、机制断言过、静态防坑自检过、体检项过 |
| 3 | `python tools/build_mobile.py` | 单文件版重灌；与源码不同步时 gates 会红并提示重跑 |
| 4 | `node tools/verify.mjs` | `readyState=complete`、版本号一致、JS 异常 0 |

一键：`tools\gates.ps1`（syntax → sim → 单文件同步 → 浏览器；可加 `-SkipBrowser`/`-SkipBuild`；退出码 0 = 全过）。

**本机工具链**：PATH 里没有 node/python/git（`Get-Command` 拿到 WindowsApps 空壳，执行即报「系统找不到指定的路径」）。用 gates.ps1 或全路径：

- node `D:\DSH\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`
- python `D:\DSH\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`
- git `D:\wbdworkspace\.tools\MinGit\cmd\git.exe`（仓库外，不进版本控制）

浏览器关需**不受限**会话（受限沙箱下 Edge 无头起不来，mojo 命名管道被拒），别改 `verify.mjs`。`gates.ps1` 保持全 ASCII（PS 5.1 把中文按 ANSI 读成乱码）。

## 2. 架构

`js/mod.js` 的 `modFiles` 写死顺序：**core → core-challenges → core-pu → core-ng → core-a → core-ctn → core-auto → core-inf → core-rep → core-eternity → core-stat → ui-text → side → row1 → row2 → row3 → row4 → tree**（tree 必须最后；sim 的 `LAYER_FILES` 同序但不载 tree.js）。核心计算按层拆分（2026-12-01），函数/常量/数值不变只改物理位置；Ctrl+F `@@ [NN]` 跨文件定位，段号映射见 `core.js` 文件头。改公式先找对应 `core-*.js`，改完仍三处同步。

下表文件均在 `js/layers/`：

| 文件 | 作用 |
|---|---|
| `core.js` [01] | 四类数量口径 `ADI_pcs/effPcs/costPcs`，最先加载 |
| `core-challenges.js` [02] | C1–C13/IC1–IC8 元数据、判定、`ADI_fullReset` |
| `core-pu.js` [09] | PU0.1/0.2/1.1/1.2 |
| `core-ng.js` [11] | NG/里程碑/Nerf/重置级别-保留级别框架（`ADI_RESET_CHAIN`/`ADI_RESET_LEVELS`/`ADI_KEEP_BOOSTS`/`ADI_keepLevel`/`ADI_isResetBy`） |
| `core-a.js` [03][04][06][07][08][10] | AM 层：A1D–A8D/Tkspd/DS/DB/G/TB/保底 |
| `core-ctn.js` [18][19][20] | Ctn：CP gain/门槛/4 CD/5 CBuyable+10 CU（`ADI_cbNN*`/`ADI_cuNN*`）/连续次数/`ADI_resetCtnContent(level)` |
| `core-auto.js` [05] | QoL（原自动化；层 id/函数/存档字段仍 `auto`） |
| `core-inf.js` [12][13][15][16] | 无限/ID/IPB/IU |
| `core-rep.js` [14] | 复制品 |
| `core-eternity.js` [20] | 永恒 E：EP gain `9^(lg(IP)/300)×EU1.2×EB1.1`/门槛 IP≥1e308/永恒次数/重置范围 |
| `core-stat.js` [17] | 调试倍速 |
| `ui-text.js` | 各层「说明」页公式文字 |
| `side.js` | 侧边栏：`stat`/`auto`(显示名 QoL)/`ng`/`pu` |
| `row1`–`row4.js` | 树 displayRow 0 `a`(AM)/`ch`(C)；1 `ctn`(Ctn)/`cc`(CC，Ctn 右连续挑战)；2 `inf`(I)/`rep`(Rep)/`ic`(IC)；3 `e`(E)/`er`(ER)/`ec`(EC，11 张挑战卡)/`dlt`(Dlt 膨胀开关)（均 NG2 显示） |
| `tree.js` | `layoutInfo` + `tree-tab` |
| `mod.js` | `modInfo`/`modFiles`/版本号/`getPointGen`/`addedPlayerData` |
| `test/sim.js`（runner）、`test/harness.js`（shim+静态自检）、`test/layers/*.js`（每层一个）、`test/longrun.js`（长跑+体检） | 无头模拟：全量 `node test/sim.js`，单层 `node test/sim.js ec` |

7 个层是 `type:"none"`（引擎 `doReset` 直接 return，重置写在 `ADI_doXNxx`）；**`ng` 为 `type:"static"`**（NG 点 = 原生 `player.ng.points`，`resetsNothing:true`，范围重置挂 `ng.onPrestige`）；**`inf` 为 `type:"normal"`**（原生 prestige-button → `doReset("inf")`，范围在 `ADI_onInfPrestige()`，IP 由引擎 `addPoints` 入账）。

## 3. 写公式前必读（细节见 GAME-MECHANICS.md）

- `pcs` 只定位"买到第几个"、**不进公式**；`effPcs` 只给效果（`ADI_effPcs`=pcs+增益）；`costPcs` 只给价格（`ADI_costPcs`=pcs−减项）；`amt` 只给生产。Nerf2.1/2.2/2.3 与 Continuum 的公式见 `GAME-MECHANICS.md §1/§2/§3`。
- 三段顺序固定 **加减 → 乘除 → 乘方**；有底数的幂归乘除、无底数作用于整体的幂归乘方（sim 自检放行任意 `v.pow(...)`）。变化项直接写在 `ADI_effPcs`/`ADI_costPcs` 函数体，不再包子函数。公式必须标口径，禁写裸「数量」。
- 术语：NG0=0 NG 点、NG1=1 NG 点+里程碑1、NG2=2 NG 点+里程碑2。**ADMult 一律指 A0D~A8D（9 维）倍率统称**（A1D–A8D 走 `ADI_A<n>Dmult()`，A0D 走 `ADI_a0Mult()` 的 ^0.5 专属公式）。
- **重置级别/保留级别**：`AD/Tkspd(0)—DS(1)—Ctn(2)—DB(3)—TB(4)—G(5)—I(6)—E(7)`；侧栏 `ng`/`pu`/`auto`(QoL)/`stat` 均为 99。判定 `ADI_isResetBy(id,resetLevel)=resetLevel>ADI_keepLevel(id)`（**同级保留**，严格更高才清）。三类挑战 `ch/ic/cc` 保留级别=I(6)，CC 进出走 G(5)（`ADI_ccReset()`）；支线 ER/EC/Dlt=E(7)。统一入口 `ADI_resetLayerA(keepBuyableIds,keepAM,resetLevel)`（core-a.js）；引擎 `resetsNothing:true` 原生收尾链不走，范围全靠手写 `onPrestige`。三种次数保留级别 = 所属层级（ctnTimes:2/infTimes:6/eTimes:7）。细节见 `GAME-MECHANICS.md §3.1`。

## 4. 当前阻塞（等 YG）

NG 门槛表 `[2,4,6,9]` 的第五档。其余当前规则已实现，等 YG 指定新内容。

## 5. 残留坑（引擎/环境限制；其余由 sim「静态防坑自检」拦截）

**已根治不必再记**：`modFiles` 漏 `tree.js`/core 顺序、`<head>` 外链、裸 localStorage、侧边栏 tooltip、说明页 `side-note`、`loader.js` 的 `script.async`——写错会被 sim 静态防坑自检判 fail。`changelog`/`winText`/注释里的反引号与 `row*/tree` 会被 `node --check` 抓。完整 22 条旧坑表见 `git show v0.1.73:docs-ai/HANDOFF.md`。

1. `tabFormat` 每页必须 `{content:[...]}`，裸数组会「按钮在、内容空」。
2. 无数据组件写**裸字符串** `"milestones"`；写成 `["milestones"]` 静默不渲染。
3. 新副作用函数加进 `mod.js` 的 `doNotCallTheseFunctionsEveryTick`，否则每 tick 被误调。
4. 手改 `pcs` 后必须 `updateBuyableTemp(layer)`；`buyBuyable`/`buyMaxBuyable` 不扣费，循环数学自己写。
5. sim 没有 `tmp` 树：新用原生函数要补 shim。
6. 节点 id = 行×10+列；写了 `rows`/`cols` 就不推断位置。
7. 360 拦 git 写 `.git/index.lock` → 目录改名再原样复制回同名新目录，别改代码。

## 6. 按需查阅（不要全文读）

| 场景 | 读什么 |
|---|---|
| 游戏怎么算/改任何数值 | `GAME-MECHANICS.md`（规则与公式唯一汇总） |
| 命名、简称、口径争议 | `GLOSSARY.md`（命名唯一真相源） |
| YG 给新需求前照着写 | `CONTENT-CHECKLIST.md`（给用户用的对话模板，只写玩法与玩家可见结果） |
| 新增层/维度/Buyable/升级/挑战 | `CONTENT-TEMPLATES.md`（5 类填空模板，只填内容） |
| 改机制前查引擎原生能力 | `TMT-functions.md`（先查再用，别手写） |
| 历史状态/旧提示词/完整坑表 | `git log` 或 `git show v0.1.73:docs-ai/HANDOFF.md` |
| 为什么这么改 | `git log`（**不要写进文档**） |
