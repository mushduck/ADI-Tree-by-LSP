/* 无头模拟（重建版）—— 回归检测工具
 *
 * 用途：确认改动没有崩溃 / NaN / 逻辑错误。**不追求通关时长精确**（时长由 YG 亲自游玩测）。
 * 用法：在项目根目录跑 `node test/sim.js`（在别的目录跑会 MODULE_NOT_FOUND）。
 *   - `ADI_SIM_SECS=600` 可改模拟时长（默认 600 秒游戏内时间）
 *   - 挑战未达标会打印 `cX:FAIL(...)`，那是数值结果，不是报错
 *
 * 与引擎的差异（保持与旧项目一致的口径）：
 *   - 按 modFiles 顺序加载 core → ui-text → row1 → row2 → row3；不加载 tree.js（布局与数值无关）
 *   - 复刻 TMT tick 顺序：先按 getPointGen() × diff 加主资源，再跑各层 update(diff)
 *   - 层代码若要用引擎函数（hasUpgrade / inChallenge 等），需要在这里补 shim
 *   - 自动购买策略写在层代码的 ADI_simTick(dt) 里（若存在则每 tick 调用），避免把策略塞进 sim
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const Decimal = require(path.join(root, "js", "technical", "break_eternity.js"));

// 与 js/mod.js 的 modFiles 同序（core-* 全部在 ui-text/side/row*/tree 之前）
const LAYER_FILES = [
  "core.js", "core-challenges.js", "core-pu.js", "core-ng.js",
  "core-a.js", "core-ctn.js", "core-auto.js", "core-inf.js", "core-rep.js", "core-eternity.js", "core-stat.js",
  "ui-text.js", "side.js", "row1.js", "row2.js", "row3.js", "row4.js",
];
// 源码级自检要扫全部 core 文件（原来只有一个 core.js），这里拼成一份
const CORE_SRC = LAYER_FILES.filter((f) => f.startsWith("core"))
  .map((f) => fs.readFileSync(path.join(root, "js", "layers", f), "utf8")).join("\n");

const layers = {};
let playerRef = null;
let tmpRefreshCount = 0;   // 体检：整段模拟里 updateBuyableTemp 被调用的次数

const sandbox = {
  Decimal, console, Math, Number, Object, Array, JSON, String, Boolean,
  addLayer(id, def) { layers[id] = def; },
  layers,      // 引擎里 layers 是全局（js/layers.js）；层代码要枚举层级（如 NG 重置）时得能拿到它
  tmp: {},
  player: null,

  // ---- 引擎函数 shim（层代码用到新的原生函数时在这里补） ----
  getStartPoints() { return new Decimal(10); },
  // easyAccess.js 的购买次数读写：sim 没有 easyAccess，按同样的语义补
  getBuyableAmount(layer, id) {
    const l = playerRef[layer];
    return l && l.buyables ? l.buyables[id] : undefined;
  },
  setBuyableAmount(layer, id, amt) {
    const l = playerRef[layer];
    if (l && l.buyables) l.buyables[id] = amt;
  },
  addBuyables(layer, id, amt) {
    const l = playerRef[layer];
    if (l && l.buyables) l.buyables[id] = l.buyables[id].add(amt);
  },
  // 引擎用 tmp 缓存算好的 cost/effect；sim 不建 tmp，效果函数直接吃当前值。
  // 但调用次数要计数：自动购买如果退回「每买一次刷一次整层」，这里会爆掉（见文件末尾的体检断言）。
  updateBuyableTemp() { tmpRefreshCount++; },
  // 引擎 js/utils.js:93 的 buyMaxBuyable：只做前置检查 + 转发购买项自己的 buyMax
  buyMaxBuyable(layer, id) {
    const b = layers[layer] && layers[layer].buyables && layers[layer].buyables[id];
    if (!b || typeof b.buyMax !== "function") return;
    b.buyMax();
  },
  // 对齐引擎 easyAccess.js: hasUpgrade 同时兼容数字 / 字符串 id（存档两种格式都可能出现）
  hasUpgrade(layer, id) {
    const l = playerRef[layer];
    return !!l && Array.isArray(l.upgrades) &&
      (l.upgrades.includes(Number(id)) || l.upgrades.includes(String(id)));
  },
  hasChallenge(layer, id) {
    const l = playerRef[layer];
    return !!(l && l.challenges && (l.challenges[Number(id)] || 0) > 0);
  },
  inChallenge(layer, id) {
    const l = playerRef[layer];
    return !!(l && l.activeChallenge === Number(id));
  },
  hasMilestone(layer, id) {
    const l = playerRef[layer];
    if (!l || !l.milestones) return false;
    return l.milestones.includes(Number(id)) || l.milestones.includes(String(id));
  },
  format(x) { return String(x); },
  formatWhole(x) { return String(x); },

  // ---- 引擎 game.js:140 的 layerDataReset 等价实现 ----
  // sim 不加载 game.js，按同样语义补一个。关键：引擎 148 行用 Vue.set 把 buyables 等**换成新对象**，
  // 153 行 layOver 只覆盖新对象，158–160 行才把 keep 里存的旧对象引用装回。
  // 所以这里必须先换新对象再复原；否则 keep:["buyables"] 保存的引用会被原地清零，sim 与浏览器行为相反。
  Vue: { set(obj, key, val) { obj[key] = val; } },
  layerDataReset(layer, keep = []) {
    const p = playerRef[layer];
    const def = layers[layer];
    if (!p) return;
    const saved = { unlocked: p.unlocked };
    for (const k of keep) if (p[k] !== undefined) saved[k] = p[k];

    for (const key of ["buyables", "clickables", "challenges", "grid"]) {
      if (p[key] !== undefined) p[key] = {};
    }
    const st = (typeof def.startData === "function") ? (def.startData() || {}) : {};
    for (const k in st) p[k] = st[k] instanceof Decimal ? new Decimal(st[k]) : st[k];

    // 引擎 getStartLayerData(save.js:100/115-123)：容器里每个 plain object 购买项填 0
    if (def.buyables) {
      p.buyables = p.buyables || {};
      for (const b in def.buyables) if (p.buyables[b] === undefined) p.buyables[b] = new Decimal(0);
    }
    if (def.clickables) {
      p.clickables = p.clickables || {};
      for (const c in def.clickables) if (p.clickables[c] === undefined) p.clickables[c] = 0;
    }
    if (def.challenges) {
      p.challenges = p.challenges || {};
      for (const c in def.challenges) if (p.challenges[c] === undefined) p.challenges[c] = 0;
    }
    // 引擎还会清这三样（game.js:154–156），sim 跟着对齐，NG 重置才测得出"挑战/升级被清干净"
    p.upgrades = [];
    p.milestones = [];
    p.achievements = [];

    for (const k in saved) p[k] = saved[k];
  },
  // 引擎 game.js:165 的 addPoints：inf 的 IP 入账走它（无 best/total 时等价于 points += gain）
  addPoints(layer, gain) {
    const l = playerRef[layer];
    if (!l) return;
    l.points = l.points.add(gain).max(0);
    if (l.best) l.best = l.best.max(l.points);
    if (l.total) l.total = l.total.add(gain);
  },
  // 引擎 game.js:175 的 doReset —— 项目里只有 ng 走 static + resetsNothing 这条路径。
  // 直接读层定义上的 hook（相当于 temp.js 已算好 tmp[layer]），这样 sim 能验到 static 配置本身。
  doReset(layer, force = false) {
    const def = layers[layer];
    if (!def || (def.type || "none") === "none") return;
    if (!force) {
      if (def.canReset && !def.canReset.call(def)) return;
      const baseAmount = def.baseAmount ? def.baseAmount.call(def) : new Decimal(0);
      const requires = def.requires !== undefined ? new Decimal(def.requires) : new Decimal(0);
      if (baseAmount.lt(requires)) return;
      const gain = def.getResetGain ? def.getResetGain.call(def) : new Decimal(1);
      const nextAt = def.getNextAt ? def.getNextAt.call(def, false) : new Decimal(1);
      if (baseAmount.lt(nextAt)) return;
      if (def.onPrestige) def.onPrestige.call(def, gain);
      sandbox.addPoints(layer, gain);
    }
    if (def.resetsNothing) return;   // game.js:211
    // 其余路径（rowReset / player.points 归位）本项目不依赖，不需要模拟
  },
};
vm.createContext(sandbox);

for (const f of LAYER_FILES) {
  vm.runInContext(fs.readFileSync(path.join(root, "js", "layers", f), "utf8"), sandbox, { filename: f });
}

// 按层定义建 player：startData() 之后补齐引擎在运行时才会建的容器字段（buyables / upgrades / ...）
function newPlayer() {
  const p = { points: new Decimal(10), timePlayed: 0, maxPoints: new Decimal(0),
    adiAmFree: false, adiIdFree: false, adiDbKeepG: false,
    adiContinuumOn: false };   // 里程碑锁存标记 + Continuum 开关（mod.js addedPlayerData 根字段）
  playerRef = p;
  sandbox.player = p;

  for (const id in layers) {
    const def = layers[id];
    if (typeof def.startData !== "function") continue;
    const d = def.startData() || {};

    if (def.buyables) {
      d.buyables = d.buyables || {};
      for (const b in def.buyables) if (d.buyables[b] === undefined) d.buyables[b] = new Decimal(0);
    }
    if (def.clickables) {
      d.clickables = d.clickables || {};
      for (const c in def.clickables) if (d.clickables[c] === undefined) d.clickables[c] = 0;
    }
    if (def.upgrades) d.upgrades = d.upgrades || [];
    if (def.challenges) {
      d.challenges = d.challenges || {};
      for (const c in def.challenges) if (d.challenges[c] === undefined) d.challenges[c] = 0;
      if (d.activeChallenge === undefined) d.activeChallenge = null;
    }
    if (def.milestones) d.milestones = d.milestones || [];

    p[id] = d;
  }
  return p;
}

newPlayer();

// 树页不是真实玩法层，不参与模拟
const gameLayers = Object.keys(layers).filter((id) => !id.startsWith("tree"));
console.log("加载 " + LAYER_FILES.length + " 个层文件，注册 " + Object.keys(layers).length + " 个条目（玩法层 " + gameLayers.length + " 个）");

if (gameLayers.length === 0) {
  console.log("骨架阶段：还没有任何玩法层，跳过模拟（未崩溃即通过）。");
  process.exit(0);
}

// 口径自检：没有「增益有效购买数 / 降低价格购买数」的效果时，三者必须完全相等。
// 以后加了这类效果，这里会报出来——那是预期差异，届时改成按效果判定。
{
  const bad = [];
  for (const id of gameLayers) {
    const def = layers[id];
    if (!def.buyables) continue;
    for (const b in def.buyables) {
      const a = sandbox.ADI_pcs(id, b);
      if (!a.eq(sandbox.ADI_effPcs(id, b)) || !a.eq(sandbox.ADI_costPcs(id, b))) bad.push(id + "/" + b);
    }
  }
  console.log("数量口径自检（effPcs = costPcs = pcs）：" + (bad.length ? "不一致 " + bad.join(", ") : "通过"));
}

// 口径自检 B：三段顺序标记 + 有底数的幂全在乘除步（YG 2026-11-28）。
// YG 已取消「变化项不许包函数」的命名禁令，这里不再扫函数名。
{
  const bad = [];
  const coreSrc = CORE_SRC;
  for (const marker of ["第一步：加减", "第二步：乘除", "第三步：乘方"]) {
    if (!coreSrc.includes(marker)) bad.push("core.js:缺三段标记「" + marker + "」");
  }
  // YG 2026-11-28：ADMult 里「对整个 ADMult 的乘方」才算乘方步（= MultpP^effpcs），
  // 其他所有来源的倍率（DBMult / PU / DS）一律属于乘除步。这里守住这条。
  // 维度倍率的「三段」现在只写一次（ADI_dimMultBase）：断言打在这个通用函数上，
  // 再断言 8 个公开名都是转发——这样「只改一处」不再等于「绕过自检」。
  const genM = coreSrc.match(/function ADI_dimMultBase\(n\) \{([\s\S]*?)\n\}/);
  if (!genM) bad.push("找不到 function ADI_dimMultBase(n)");
  else {
    const body = genM[1];
    // 四处：MultpP^effpcs、IC8C Rep^0.5、IC4C ^0.75、IC4B ^1.05
    const powCount = body.split(".pow(").length - 1;
    if (powCount !== 4) bad.push("ADI_dimMultBase 的乘方次数 = " + powCount + "（应为 4）");
    if (body.indexOf("ADI_ch4Base(n).times(ADI_ipbEffect(2)).pow(effPcs)") < 0) bad.push("ADI_dimMultBase 的底数应是 ch4Base × IPB1.2 效果");
  }
  for (let i = 1; i <= 8; i++) {
    const wRe = new RegExp("function ADI_A" + i + "Dmult\\(\\)\\s*\\{\\s*return ADI_dimMultBase\\(" + i + "\\)");
    if (!wRe.test(coreSrc)) bad.push("ADI_A" + i + "Dmult 应转发到 ADI_dimMultBase(" + i + ")");
  }
  // 最终判据：**有底数的幂一律归乘除**；乘方步只放「对最终结果 v 生效、无底数」的乘方。
  // YG 2026-12-01：放行所有 v.pow(...)（v 是最终结果、指数任意），其余 .pow( 仍报违规。
  const powSegs = coreSrc.split("// —— 第三步：乘方");
  for (let i = 1; i < powSegs.length; i++) {
    const tail = powSegs[i].split("\n}")[0].split("v.pow(").join("");
    if (tail.indexOf(".pow(") >= 0) bad.push("第 " + i + " 处「第三步：乘方」之后仍有幂运算");
  }
  console.log("写法自检（加减→乘除→乘方 三段 + 有底数的幂全在乘除步）：" + (bad.length ? "违规 " + bad.join("；") : "通过"));}

// 静态检查：单次购买函数（*Once）体内不得刷 tmp —— 刷新只能出现在「买一次 / 买满」的包装里。
// 2026-12-05 的坑：自动买 ID/IPB/Rep 的 while 循环每买一次就刷一次整层 tmp（最坏 12,000 次/帧）。
{
  const badOnce = [];
  const reOnce = /function (ADI_buy\w+Once)\(([^)]*)\) \{([\s\S]*?)\n\}/g;
  let mo;
  while ((mo = reOnce.exec(CORE_SRC))) {
    if (mo[3].indexOf("updateBuyableTemp") >= 0) badOnce.push(mo[1]);
  }
  console.log("写法自检（*Once 单次购买不刷 tmp）：" + (badOnce.length ? "违规 " + badOnce.join(", ") : ("通过（" + (CORE_SRC.match(/function ADI_buy\w+Once\(/g) || []).length + " 个）")));
  if (badOnce.length) process.exitCode = 1;
}

// 静态防坑自检：把「改错会在浏览器炸 / 静默失效」的坑变成断言，不再靠人记。
// 覆盖 AGENTS.md 坑表里已根治的几条：modFiles 顺序、loader.async、head 外链、tooltip、side-note。
{
  const bad = [];
  const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

  // modFiles：core.js 第一、tree.js 最后、core-* 全在 ui-text 前、与 sim 的 LAYER_FILES 同序
  const modSrc = read("js/mod.js");
  const mfBlock = modSrc.match(/modFiles:\s*\[([\s\S]*?)\]/);
  if (!mfBlock) bad.push("mod.js 读不到 modFiles 数组");
  else {
    const mf = [...mfBlock[1].matchAll(/"([^"]+\.js)"/g)].map((m) => m[1]);
    if (mf[0] !== "layers/core.js") bad.push("modFiles 第一项必须是 layers/core.js");
    if (mf[mf.length - 1] !== "tree.js") bad.push("modFiles 最后一项必须是 tree.js");
    const uiAt = mf.indexOf("layers/ui-text.js");
    mf.forEach((f, i) => {
      if (f.startsWith("layers/core-") && uiAt >= 0 && i > uiAt) bad.push("core-* 必须在 ui-text 前：" + f);
    });
    const expect = LAYER_FILES.map((f) => "layers/" + f).concat(["tree.js"]);
    if (mf.join(",") !== expect.join(",")) bad.push("modFiles 与 sim LAYER_FILES 不同序");
  }

  // loader.js：必须 IDL 属性 script.async = false，不能 setAttribute("async",...)（布尔属性陷阱）
  // 先剥掉注释行——注释里会提到这个坑的字面写法，不能算违规。
  const loaderSrc = read("js/technical/loader.js").split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join("\n");
  if (!/script\.async\s*=\s*false/.test(loaderSrc)) bad.push("loader.js 缺 script.async = false");
  if (/setAttribute\(\s*['"]async['"]/.test(loaderSrc)) bad.push("loader.js 仍在用 setAttribute(async)");

  // index.html：<head> 禁外链 CSS/JS（国内网络会白屏）
  const head = read("index.html").split("</head>")[0];
  if (/<(?:link|script)[^>]+(?:href|src)\s*=\s*["']https?:/i.test(head)) bad.push("index.html head 有外链 CSS/JS");

  // 存储统一走 ADI_getItem / ADI_setItem：除 save.js 的封装内部外，禁裸 localStorage
  const layerSrc = LAYER_FILES.map((f) => read("js/layers/" + f)).join("\n");
  if (/localStorage\s*\.\s*(?:getItem|setItem|removeItem)/.test(layerSrc)) {
    bad.push("层文件里有裸 localStorage 调用（应走 ADI_getItem/ADI_setItem）");
  }
  const saveSrc = read("js/utils/save.js");
  if (!/function\s+ADI_getItem/.test(saveSrc) || !/function\s+ADI_setItem/.test(saveSrc)) {
    bad.push("save.js 缺 ADI_getItem / ADI_setItem 封装");
  }
  if (/btoa\(JSON\.stringify\(player\)\)/.test(saveSrc)) {
    bad.push("exportSave 仍在用裸 btoa（含中文 tab 名会抛 InvalidCharacterError）");
  }
  const uiSrc = fs.readFileSync(path.join(root, "js", "layers", "ui-text.js"), "utf8");
  for (const s of ["100^(costPcs^1.25)", "125^(costPcs^1.25)", "1e4^costPcs × 343^(costPcs^1.5)", "125^costPcs × 36^(costPcs^1.5)", "Scale^((pcs/7)^2) EP", "原本 MultpP（Nerf2.4 前）", "CDcost = Startcost", "CU4.1 ADcost^0.98（271 exponent）", "CU2.1 次数×A8D effPcs^0.75（100 Continum）", "CU5.1 CP公式A8D指数0.5→0.65（底数与指数都加，314 circle）", "7×(lg(10+碎片))^0.85", "Nerf2.4（2 NG 点解锁）：所有 ID 的 MultpP ÷2.5", "PU2.1　星系effpcs + log10(Replicanti)/300，价格 1.79e308 Replicanti", "PU2.2　按AM额外获得 I1D–I3D（原价格^20）", "EU1.1 CD倍率/ID倍率/CP/IP×lg(100+当前EP)^2（2EP）；EU1.2 EPgain×(1+永恒次数)^2（8EP）", "复制间隔 = 1.2 × (1 + 0.01×lg(Rep)^0.5) × 2^(lg(Rep)÷600) × 0.9^effpcs", "IPB1.4（NG2）效果 = lg(100+Inf Power)^(0.5×effPcs)（乘 IP gain）"]) {
    if (uiSrc.indexOf(s) < 0) bad.push("说明页缺 Ctn buyable 效果/价格条目：「" + s + "」");
  }
  for (const s of [
    "× 1.2^(5个CBuyable的effPcs和) [CU1.2] × EU1.1",
    "EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1；门槛 IP ≥ 1e308",
    "CD效果 = (MultpP + CtnB1.1加值)^effPcs × CtnB4.1倍率 × EU1.1倍率",
    "　× IPB1.3 × IPB1.4 × CtnB5.1 × EU1.1",
    "IDmult = MultpP^effPcs × RepMult × PU0.1 × CU3.2 × EU1.1 × IC1B",
    "RepU1 间隔：cost = 10^(70 + 10×pcs + (pcs÷7)^2)",
    "RepU2 能力：cost = 10^(70 + 5×pcs + 0.2×(pcs÷7)^1.5)",
    "ET←AM：1e((25600+1600×costPcs)×costPcs)；ET←IP：1e((80+4×costPcs)×costPcs)",
    "ET←CP：1e((32+costPcs)×costPcs)；ET←EP：(4+costPcs)^(costPcs^1.5)"
  ]) {
    if (uiSrc.indexOf(s) < 0) bad.push("说明页文本与代码不符，缺：「" + s + "」");
  }
  const buyMaxAllBody = (read("js/layers/core-a.js").match(/function ADI_buyMaxAll\(\)\s*\{([\s\S]*?)\n\}/) || [])[1] || "";
  if (/buyMaxBuyable/.test(buyMaxAllBody) || (buyMaxAllBody.match(/updateBuyableTemp/g) || []).length !== 1) {
    bad.push("ADI_buyMaxAll 应批量 refresh=false、末尾只统一刷一次 a 层 tmp");
  }
  const row2Src = read("js/layers/row2.js");
  if (row2Src.indexOf('"width": "180px"') >= 0 || row2Src.indexOf('"height": "176px"') >= 0) {
    bad.push("IPB 按钮不应再覆盖尺寸（须与无限维度一致）");
  }
  if (row2Src.indexOf('ADI_icChallenge(7, "1e19712")') < 0 || row2Src.indexOf('ADI_icChallenge(8, "1e15092")') < 0) {
    bad.push("IC7/IC8 目标描述文本应与 ADI_icGoal 一致（7=1e19712、8=1e15092）");
  }
  const row4Src = read("js/layers/row4.js");
  if (row4Src.indexOf("ADI_eternityPoints().gte(ADI_tdCost(i))") < 0 || row4Src.indexOf("player.e.points = ADI_eternityPoints().sub(cost)") < 0) {
    bad.push("TD 购买应花 EP（canAfford / buy 都要读 ADI_eternityPoints）");
  }
  if (row4Src.indexOf("EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1；门槛 IP ≥ 1e308") < 0) {
    bad.push("E 页 EP gain 文本应含 EU1.2 × EB1.1");
  }

  // 树分支动态化：NG1 时 AM 直连 I；NG2 达成后走 AM→Ctn→I（a.branches 须为函数）
  const row1Src = read("js/layers/row1.js"), row3Src = read("js/layers/row3.js");
  if (!/branches\(\)\s*\{\s*return\s+ADI_ngMilestone2\(\)\s*\?\s*\["ch",\s*"ctn"\]\s*:\s*\["ch",\s*"inf"\]/.test(row1Src)) {
    bad.push("row1.js a.branches 未按 NG2 动态返回 [ch,ctn]/[ch,inf]");
  }
  if (!/layerShown\(\)\s*\{\s*return\s+ADI_ngMilestone2\(\)/.test(row3Src)) {
    bad.push("row3.js ctn.layerShown 不是 NG2 判定");
  }

  // 侧边栏 type:"none" 层必须自带 tooltip（否则节点显示「0 undefined」）
  for (const id of Object.keys(layers)) {
    const def = layers[id];
    if ((def.type || "none") === "none" && def.row === "side" && !def.tooltip) bad.push("侧边栏层 " + id + " 缺 tooltip");
  }

  // 说明页必须包 <div class="side-note">（否则长文本被裁）
  for (const k in sandbox) {
    if (k.startsWith("ADI_ui_text_") && typeof sandbox[k] === "function" &&
        String(sandbox[k]()).indexOf('class="side-note"') < 0) bad.push(k + " 返回缺 side-note");
  }

  console.log("静态防坑自检（modFiles 顺序 / loader.async / head 外链 / 存储封装 / tooltip / side-note）：" +
    (bad.length ? "违规 " + bad.join("；") : "通过"));
  if (bad.length) process.exitCode = 1;
}

// 机制自测：维度链、数量口径、产量（含倍率与 Tkspd）、价格。
// 这里用的数值只是测试夹具，不是配置数值；配置数值一律在 core.js 里逐维度声明。

// —— 供 runner 与各层测试文件使用 ——
sandbox.sandbox = sandbox;   // 切片里会写 sandbox.ADI_xxx()，在 vm 里给它一个自引用
module.exports = { sandbox, Decimal, newPlayer, root, LAYER_FILES, layers, gameLayers, getTmpRefreshCount: () => tmpRefreshCount };
