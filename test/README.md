# test/ 说明（回归测试按层拆开）

四关里的第 2 关跑的就是 `node test/sim.js`（全量）。新增内容时可以只跑自己那一层。

## 用法

```bash
node test/sim.js              # 全量：所有层 + 600s 长跑参考 + 体检（四关用这个）
node test/sim.js ec           # 只跑永恒挑战 EC
node test/sim.js ec dlt       # 只跑这两层
node test/sim.js --only=ec,dlt
node test/sim.js --list       # 列出所有层测试
node test/sim.js --no-long    # 全量但不跑长跑参考
```

## 文件

| 文件 | 作用 |
|---|---|
| `sim.js` | runner：解析参数、建世界、按顺序跑选中的层、打印每层 OK/FAIL 汇总、退出码 |
| `harness.js` | 引擎 shim、层文件加载、`newPlayer()`、静态自检（数量口径 / 写法 / 防坑） |
| `longrun.js` | 600s 长跑参考 + 体检（只在全量模式跑） |
| `layers/index.js` | 执行顺序表（必须与拆分前一致：状态是按顺序累积的） |
| `layers/<层>.js` | 该层的断言，`parts` 按原顺序执行 |

## 层文件与游戏层对应

| 文件 | 内容 |
|---|---|
| `a.js` | 维度链 / 价格 / 倍率 / Tkspd / 献祭 DS / 提升 DB / 星系 G / TB / A0D |
| `pu.js` | 永久升级 PU0.1 / PU0.2 |
| `ng.js` | 新游戏 NG、门槛、里程碑、Nerf1.1–2.4、Continuum、PU1.x |
| `inf.js` | 无限重置 / IP gain / 门槛 / ID1–ID8 / IPB / IU / 里程碑 12 |
| `rep.js` | 复制品 Rep |
| `ch.js` | 普通挑战 C1–C13 + C8C / 挑战中不给 IP / IC 完成数折算 |
| `ic.js` | 无限挑战 IC1–IC8 |
| `ec.js` | 永恒挑战 EC1–EC11 |
| `dlt.js` | 时间膨胀 Dlt / DltB / DltU |
| `qol.js` | QoL（自动化，层 id 仍是 `auto`） |
| `ctn.js` | 连续层 Ctn / CD / CBuyable / CU / 重置链与保留级别 |
| `e.js` | 永恒 E |
| `er.js` | 时间维度 TD / 永恒研究 ER（6×6 两张表）/ 永恒定理 ET |
| `cc.js` | 连续挑战 CC1–CC5 |

## 新增内容时的流程

1. 改完代码 → 先只跑相关层：`node test/sim.js <层>`（秒级）。
2. 断言写进对应层的文件；新层的就新建 `layers/<层>.js` 并登记到 `layers/index.js`。
3. 全部搞定再跑 `node test/sim.js`（全量）+ `tools\gates.ps1`（四关）。

## 拆分的实现约定

- 各层共享同一个 vm 上下文（`p` / `fails` / 沙箱），所以文件之间的**顶层 `const`/`let` 已改写为 `var`**，才能跨文件共享；
  写新断言时沿用 `const` 就行（同文件内有效）。
- 目前 14 层单独跑都是绿的（各自会自建夹具）。如果以后某层加了跨层依赖，单跑会红，届时把依赖的前置夹具补进该层文件开头。
