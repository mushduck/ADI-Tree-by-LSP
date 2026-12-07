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
{
  const p = sandbox.player;
  const fails = [];
  const resetDims = () => {
    for (let i = 1; i <= 8; i++) p.a["prod" + i] = new Decimal(0);
    for (const id in p.a.buyables) p.a.buyables[id] = new Decimal(0);
  };
  resetDims();

  // ① 数量 = 有效购买数 + 生产累积
  p.a.buyables[11] = new Decimal(3);            // A1D 买了 3 次
  p.a.prod1 = new Decimal(5);                   // A2D 累计生产了 5 个
  if (!sandbox.ADI_dimAmt(1).eq(8)) fails.push("数量应为 3+5=8，实为 " + sandbox.ADI_dimAmt(1).toString());

  // ② 维度链：A8D 有 1 个数量 → 1 秒后 A7D 生产累积 +1
  resetDims();
  p.a.prod8 = new Decimal(1);
  sandbox.ADI_produceDims(1);
  if (!p.a.prod7.eq(1)) fails.push("A8D→A7D 应为 1，实为 " + p.a.prod7.toString());
  if (!sandbox.ADI_dimAmt(1).eq(0)) fails.push("A1D 不该凭空涨，实为 " + sandbox.ADI_dimAmt(1).toString());

  // ③ 价格：首次 = Startcost；A1D 第 2 次 = Startcost × Basecost × Basescale^((1/7)^2)
  resetDims();
  const c0 = sandbox.ADI_A1Dcost();
  if (!c0.eq(10)) fails.push("A1D 首次价格应为 10，实为 " + c0.toString());
  p.a.buyables[11] = new Decimal(1);
  const c1 = sandbox.ADI_A1Dcost();
  const expect1 = new Decimal(10).times(100).times(new Decimal(3).pow(new Decimal(1).div(7).pow(2)));
  if (!c1.eq(expect1)) fails.push("A1D 第 2 次价格应为 " + expect1.toString() + "，实为 " + c1.toString());

  // ④ 倍率：ADMult = MultpP^effpcs；产量 = 数量 × 倍率 × Tkspd
  p.a.buyables[11] = new Decimal(2);            // 数量 = 2（生产累积为 0）
  const expectM = new Decimal(2.125).pow(2);
  const m = sandbox.ADI_A1Dmult();
  if (!m.eq(expectM)) fails.push("A1D 倍率应为 " + expectM.toString() + "，实为 " + m.toString());
  const expectProd = new Decimal(2).times(expectM);
  if (!sandbox.ADI_dimProd(1).eq(expectProd)) fails.push("A1D 产量应为 数量×倍率，实为 " + sandbox.ADI_dimProd(1).toString());

  // ⑤ Tkspd：效果 = 底数^effpcs；G=0 时底数 = 1.13 + 0.015×(1+0)^1.5 = 1.145；首次价格 = Startcost（1）
  const tsBase0 = new Decimal(1.13).add(new Decimal(0.015));
  p.a.buyables[31] = new Decimal(1);
  if (!sandbox.ADI_tsMult().eq(tsBase0)) fails.push("Tkspd 1 级效果应为 1.145，实为 " + sandbox.ADI_tsMult().toString());
  const prodWithTs = sandbox.ADI_dimProd(1);
  if (!prodWithTs.eq(expectProd.times(tsBase0))) fails.push("Tkspd 未乘进产量，实为 " + prodWithTs.toString());
  p.a.buyables[31] = new Decimal(0);
  if (!sandbox.ADI_tsCost().eq(1)) fails.push("Tkspd 首次价格应为 1，实为 " + sandbox.ADI_tsCost().toString());

  // ⑥ 维度献祭 DS：DSMult = (log10(A1D数量) ÷ 7)^2；只清 A1D–A7D 生产累积（购买次数保留），A8D 全不动
  resetDims();
  p.a.dsMult = new Decimal(1);                  // 当前倍率 1（未献祭）
  p.a.dsCount = new Decimal(0);

  // 纯公式：A1D 数量 1e7 → log10 = 7 → (7/7)^2 = 1
  p.a.prod1 = new Decimal("1e7");
  if (!sandbox.ADI_dsMultGain().eq(1)) fails.push("DS 倍率应为 1，实为 " + sandbox.ADI_dsMultGain().toString());
  if (sandbox.ADI_canSacrifice()) fails.push("没有 A8D 时不该能献祭");

  p.a.prod8 = new Decimal(1);                   // 有 A8D 了
  if (sandbox.ADI_canSacrifice()) fails.push("倍率（1）不高于当前（1）时不该能献祭");

  // 1e11 → log10 = 11 → (11/7)^2 = 121/49，这一次够格
  p.a.prod1 = new Decimal("1e11");
  const gain = sandbox.ADI_dsMultGain();
  const dsExpect = new Decimal(121).div(49);
  if (!gain.sub(dsExpect).abs().lt(1e-9)) fails.push("DS 倍率应为 " + dsExpect.toString() + "，实为 " + gain.toString());
  if (!sandbox.ADI_canSacrifice()) fails.push("有 A8D 且倍率更高时应能献祭");

  p.a.buyables[11] = new Decimal(5);            // A1D 买过 5 次（保留）
  p.a.buyables[21] = new Decimal(7);            // A4D 买过 7 次（保留）
  p.a.buyables[24] = new Decimal(2);            // A8D 买过 2 次（不动）
  p.a.prod7 = new Decimal(3);                   // A7D 生产累积（清零）
  const gainNow = sandbox.ADI_dsMultGain();     // pcs 也算进 A1D 数量，取实际的
  sandbox.ADI_doSacrifice();
  if (!sandbox.ADI_dsMult().eq(gainNow)) fails.push("献祭后 DSMult 应为 " + gainNow.toString() + "，实为 " + sandbox.ADI_dsMult().toString());
  for (let i = 1; i <= 7; i++) {
    if (!p.a["prod" + i].eq(0)) fails.push("献祭后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[11].eq(5)) fails.push("献祭不该清 A1D 购买次数，实为 " + p.a.buyables[11].toString());
  if (!p.a.buyables[21].eq(7)) fails.push("献祭不该清 A4D 购买次数，实为 " + p.a.buyables[21].toString());
  if (!sandbox.ADI_dimAmt(1).eq(5)) fails.push("献祭后 A1D 数量应只剩 effPcs=5，实为 " + sandbox.ADI_dimAmt(1).toString());
  if (!p.a.prod8.eq(1)) fails.push("献祭不该动 A8D 数量");
  if (!p.a.buyables[24].eq(2)) fails.push("献祭不该动 A8D 购买次数");
  if (!p.a.dsCount.eq(1)) fails.push("献祭次数应为 1，实为 " + p.a.dsCount.toString());

  // 门槛：本次倍率不高于当前 → 不能再献祭（清完后 A1D 数量只剩 5，倍率必然更低）
  if (sandbox.ADI_canSacrifice()) fails.push("倍率不高于当前时不该能献祭");

  // ⑦ DSMult 乘在 A8D 倍率上
  p.a.dsMult = new Decimal(4);
  p.a.buyables[24] = new Decimal(0);
  if (!sandbox.ADI_dimMult(8).eq(4)) fails.push("A8D 倍率应含 DSMult（4×3^0=4），实为 " + sandbox.ADI_dimMult(8).toString());
  p.a.buyables[24] = new Decimal(1);
  if (!sandbox.ADI_dimMult(8).eq(12)) fails.push("A8D 倍率应为 4×3=12，实为 " + sandbox.ADI_dimMult(8).toString());

  // ⑧ 维度提升 DB：DBcost = 2 + 1.25×costPcs + (0.2×costPcs)^2（花 A8D）；DBMult = 3^effpcs
  resetDims();
  p.a.dsMult = new Decimal(1);
  p.a.buyables[32] = new Decimal(0);
  if (!sandbox.ADI_dbCost().eq(2)) fails.push("DB 首次价格应为 2（首价 = Startcost），实为 " + sandbox.ADI_dbCost().toString());
  p.a.buyables[32] = new Decimal(1);
  const dbC1 = new Decimal(2).add(new Decimal(1.25)).add(new Decimal(0.2).pow(2));   // 3.29
  if (!sandbox.ADI_dbCost().eq(dbC1)) fails.push("DB 第 2 次价格应为 " + dbC1.toString() + "，实为 " + sandbox.ADI_dbCost().toString());
  p.a.buyables[32] = new Decimal(10);
  const dbC10 = new Decimal(2).add(new Decimal(12.5)).add(new Decimal(2).pow(2));    // 18.5
  if (!sandbox.ADI_dbCost().eq(dbC10)) fails.push("DB 第 11 次价格应为 " + dbC10.toString() + "，实为 " + sandbox.ADI_dbCost().toString());
  p.a.buyables[32] = new Decimal(1);
  if (!sandbox.ADI_dbMult().eq(new Decimal(3))) fails.push("DB 1 级倍率应为 3，实为 " + sandbox.ADI_dbMult().toString());

  // ADMult × DBMult：A1D 买 2 次、DB 1 级 → 2.125^2 × 3
  p.a.buyables[11] = new Decimal(2);
  const expectDb = new Decimal(2.125).pow(2).times(3);
  if (!sandbox.ADI_dimMult(1).eq(expectDb)) fails.push("A1D 倍率应为 2.125^2×3，实为 " + sandbox.ADI_dimMult(1).toString());

  // 花费是 A8D：反物质再多、没有 A8D 也买不了
  p.points = new Decimal("1e30");
  if (sandbox.ADI_canBuyDB()) fails.push("没有 A8D 时不该能买 DB（花的不是反物质）");

  // 买 DB：扣 A8D → DB 次数 +1 → 全部维度/Tkspd/反物质/DSMult 重置；DB 次数保留
  p.a.dsMult = new Decimal(3.5);
  p.a.prod3 = new Decimal(7);
  p.a.buyables[21] = new Decimal(4);
  p.a.buyables[31] = new Decimal(5);
  p.a.buyables[34] = new Decimal(6);            // DB 不该重置 TB
  p.a.buyables[24] = new Decimal(9);            // A8D 数量 9 ≥ 3.3025，可以买
  sandbox.ADI_buyDB();
  if (!p.a.buyables[32].eq(2)) fails.push("买 DB 后次数应为 2，实为 " + p.a.buyables[32].toString());
  if (!p.a.buyables[34].eq(6)) fails.push("DB 重置不该清掉 TB 次数，实为 " + p.a.buyables[34].toString());
  if (!p.points.eq(0)) fails.push("买 DB 后反物质应归 0，实为 " + p.points.toString());
  for (let i = 1; i <= 8; i++) {
    const id = i <= 4 ? 10 + i : 20 + (i - 4);
    if (!p.a.buyables[id].eq(0)) fails.push("买 DB 后 A" + i + "D 购买次数应清零");
    if (!p.a["prod" + i].eq(0)) fails.push("买 DB 后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[31].eq(0)) fails.push("买 DB 后 Tkspd 等级应清零，实为 " + p.a.buyables[31].toString());
  if (!p.a.dsMult.eq(1)) fails.push("买 DB 后 DSMult 应回到 1，实为 " + p.a.dsMult.toString());

  // ⑨ 保底：没有 A1D 且买不起 A1D → 补到正好买得起 1 个；有 A1D 就不干预
  resetDims();
  p.points = new Decimal(0);
  sandbox.ADI_antiStall();
  if (!p.points.eq(10)) fails.push("保底应补到 A1D 首价 10，实为 " + p.points.toString());
  p.a.buyables[11] = new Decimal(1);            // 有 A1D 数量 1
  p.points = new Decimal(0);
  sandbox.ADI_antiStall();
  if (!p.points.eq(0)) fails.push("已有 A1D 时不该补反物质，实为 " + p.points.toString());

  // ⑩ 一键买满：每维买到买不起为止；总额与剩余反物质必须对得上
  resetDims();
  p.points = new Decimal("1e6");
  const beforePcs = sandbox.ADI_pcs("a", 11);
  sandbox.ADI_buyMaxDim(1);
  const bought = sandbox.ADI_pcs("a", 11).sub(beforePcs);
  if (bought.lte(0)) fails.push("买满应至少买到 1 个 A1D，实为 " + bought.toString());
  if (p.points.gte(sandbox.ADI_A1Dcost())) fails.push("买满后应买不起下一个 A1D，剩余 " + p.points.toString() + " / 价 " + sandbox.ADI_A1Dcost().toString());

  // 同一笔钱：逐次买 vs 一次买满，结果必须一致
  resetDims();
  p.points = new Decimal("1e6");
  let guard = 0;
  while (sandbox.ADI_canBuyDim(2) && guard++ < 1000) sandbox.ADI_buyDim(2);
  const stepPcs = sandbox.ADI_pcs("a", 12).toString();
  const stepLeft = p.points.toString();
  resetDims();
  p.points = new Decimal("1e6");
  sandbox.ADI_buyMaxDim(2);
  if (!p.a.buyables[12].eq(stepPcs)) fails.push("买满与逐次购买的 A2D 次数不一致：" + p.a.buyables[12].toString() + " vs " + stepPcs);
  if (!p.points.eq(stepLeft)) fails.push("买满与逐次购买的剩余反物质不一致：" + p.points.toString() + " vs " + stepLeft);

  // 一键买满（所有维度 + Tkspd）：走引擎 buyMaxBuyable
  resetDims();
  p.points = new Decimal("1e12");
  sandbox.ADI_buyMaxAll();
  if (sandbox.ADI_pcs("a", 11).lte(0)) fails.push("一键买满后 A1D 次数应 > 0");
  if (sandbox.ADI_pcs("a", 31).lte(0)) fails.push("一键买满后 Tkspd 等级应 > 0");

  // ⑪ 星系 G：Gcost = 4.1 + 4.5×costPcs + (0.8×costPcs)^2（花 A8D）；Geffect1/2 进 Tkspd 底数
  resetDims();
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  if (!sandbox.ADI_gCost().eq(4.1)) fails.push("星系首价应为 4.1（= Startcost），实为 " + sandbox.ADI_gCost().toString());
  p.a.buyables[33] = new Decimal(1);
  const gC1 = new Decimal(4.1).add(new Decimal(4.5)).add(new Decimal(0.8).pow(2));   // 9.24
  if (!sandbox.ADI_gCost().eq(gC1)) fails.push("星系第 2 个价格应为 " + gC1.toString() + "，实为 " + sandbox.ADI_gCost().toString());

  // G=0：Geffect1 = 0.015×(1+0)^1.5 = 0.015、Geffect2 = 1 → 底数 1.145
  p.a.buyables[33] = new Decimal(0);
  if (!sandbox.ADI_tsUpgEffect().eq(tsBase0)) fails.push("G=0 时 Tkspd 底数应为 1.145，实为 " + sandbox.ADI_tsUpgEffect().toString());

  // G=1：Geffect1 = 0.015×(1+1)^1.5 ≈ 0.04243，Geffect2 = 1.01
  p.a.buyables[33] = new Decimal(1);
  const g1 = new Decimal(0.015).times(new Decimal(2).pow(1.5));
  const g2 = new Decimal(1.01);
  if (!sandbox.ADI_geffect1().sub(g1).abs().lt(1e-12)) fails.push("Geffect1(G=1) 应为 0.015×2^1.5，实为 " + sandbox.ADI_geffect1().toString());
  if (!sandbox.ADI_geffect2().eq(g2)) fails.push("Geffect2(G=1) 应为 1.01，实为 " + sandbox.ADI_geffect2().toString());
  const tsBase = new Decimal(1.13).add(g1).times(g2);                            // (1.13+Geffect1)×1.01
  if (!sandbox.ADI_tsUpgEffect().eq(tsBase)) fails.push("Tkspd_upg_effect 应为 (1.13+Geffect1)×1.01，实为 " + sandbox.ADI_tsUpgEffect().toString());

  // Tkspd 效果 = 底数^effpcs（Tkspd 1 级 → 底数本身）
  p.a.buyables[31] = new Decimal(1);
  if (!sandbox.ADI_tsMult().eq(tsBase)) fails.push("Tkspd 1 级效果应为底数本身，实为 " + sandbox.ADI_tsMult().toString());
  p.a.buyables[31] = new Decimal(2);
  if (!sandbox.ADI_tsMult().eq(tsBase.pow(2))) fails.push("Tkspd 2 级效果应为底数^2，实为 " + sandbox.ADI_tsMult().toString());

  // 卖/买星系的重置范围：维度 + Tkspd + DS + DB 全清，反物质与星系次数保留
  p.a.buyables[11] = new Decimal(4);
  p.a.prod2 = new Decimal(3);
  p.a.buyables[24] = new Decimal(7);            // A8D 数量 7 < 9.24，先给够
  p.a.buyables[24] = new Decimal(20);
  p.a.buyables[32] = new Decimal(3);            // DB 3 级
  p.a.dsMult = new Decimal(2.5);
  p.points = new Decimal("1e12");
  if (!sandbox.ADI_canBuyG()) fails.push("A8D 充足时应能买星系");
  sandbox.ADI_buyG();
  if (!p.a.buyables[33].eq(2)) fails.push("买星系后次数应为 2，实为 " + p.a.buyables[33].toString());
  if (!p.points.eq(0)) fails.push("买星系后反物质应归 0，实为 " + p.points.toString());
  sandbox.ADI_antiStall();                     // 保底应该把反物质补回 1 个 A1D 的价
  if (!p.points.eq(10)) fails.push("星系后保底应补到 10，实为 " + p.points.toString());
  for (let i = 1; i <= 8; i++) {
    const id = i <= 4 ? 10 + i : 20 + (i - 4);
    if (!p.a.buyables[id].eq(0)) fails.push("买星系后 A" + i + "D 购买次数应清零");
    if (!p.a["prod" + i].eq(0)) fails.push("买星系后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[31].eq(0)) fails.push("买星系后 Tkspd 应清零");
  if (!p.a.buyables[32].eq(0)) fails.push("买星系后 DB 次数应清零，实为 " + p.a.buyables[32].toString());
  if (!sandbox.ADI_dbMult().eq(1)) fails.push("买星系后 DBMult 应归 1，实为 " + sandbox.ADI_dbMult().toString());
  if (!p.a.dsMult.eq(1)) fails.push("买星系后 DSMult 应回到 1，实为 " + p.a.dsMult.toString());

  // ⑫ 永久升级 PU：PU0.1 = (1 + 0.25 × 自己的 effpcs)^2 × (1 + 0.1 × 总有效数)；PU0.2 = (log10(历史最高反物质))^0.75
  resetDims();
  p.pu.upgrades = [];
  p.maxPoints = new Decimal(0);
  p.points = new Decimal("1e5");
  sandbox.ADI_trackMaxPoints();
  if (!sandbox.ADI_maxPoints().eq("1e5")) fails.push("历史最高反物质应记为 1e5，实为 " + sandbox.ADI_maxPoints().toString());
  p.points = new Decimal(5);
  sandbox.ADI_trackMaxPoints();
  if (!sandbox.ADI_maxPoints().eq("1e5")) fails.push("历史最高反物质不该跌到 5，实为 " + sandbox.ADI_maxPoints().toString());

  // 没买时两个 PU 都是 ×1
  if (!sandbox.ADI_pu11Mult(1).eq(1)) fails.push("没买 PU0.1 时应 ×1，实为 " + sandbox.ADI_pu11Mult(1).toString());
  if (!sandbox.ADI_pu12Mult().eq(1)) fails.push("没买 PU0.2 时应 ×1，实为 " + sandbox.ADI_pu12Mult().toString());
  // ADI_puHas 改走原生 hasUpgrade 后，数字 / 字符串 id 都要识别
  p.pu.upgrades = ["11"];
  if (!sandbox.ADI_puHas(11)) fails.push("ADI_puHas 应识别字符串形式的 id");
  p.pu.upgrades = [11];
  if (!sandbox.ADI_puHas("11")) fails.push("ADI_puHas 应识别数字形式的存档 id");
  p.pu.upgrades = [];

  // PU0.1 = (1 + 0.25 × 自己的 effpcs)^2 × (1 + 0.1 × 同种维度总有效数)
  // A1D effpcs = 3、其余维度 0 → 自己那项 1.75^2 = 3.0625，全体那项 1 + 0.1×3 = 1.3 → 3.98125
  p.pu.upgrades = [11];
  p.a.buyables[11] = new Decimal(3);
  p.a.buyables[12] = new Decimal(0);
  if (!sandbox.ADI_dimTotalEffPcs().eq(3)) fails.push("同种维度总有效数应为 3，实为 " + sandbox.ADI_dimTotalEffPcs().toString());
  const pu11a = new Decimal(1.75).pow(2).times(new Decimal(1.3));   // 3.98125
  if (!sandbox.ADI_pu11Mult(1).eq(pu11a)) fails.push("PU0.1 A1D 倍率应为 " + pu11a.toString() + "，实为 " + sandbox.ADI_pu11Mult(1).toString());
  // A2D 自己没买过 → 只有全体那项 1.3（不是 1）
  if (!sandbox.ADI_pu11Mult(2).eq(new Decimal(1.3))) fails.push("PU0.1 A2D 应只吃全体那项 ×1.3，实为 " + sandbox.ADI_pu11Mult(2).toString());

  // 总有效数确实是「全部反物质维度相加」：再给 A2D 买 5 次 → 总 8 → 全体那项 1.8
  // A2D 自己 effpcs 也变成 5 → 自己那项 (1 + 1.25)^2 = 5.0625 → 合计 9.1125
  p.a.buyables[12] = new Decimal(5);
  if (!sandbox.ADI_dimTotalEffPcs().eq(8)) fails.push("同种维度总有效数应为 8，实为 " + sandbox.ADI_dimTotalEffPcs().toString());
  const pu11b = new Decimal(2.25).pow(2).times(new Decimal(1.8));   // 9.1125
  if (!sandbox.ADI_pu11Mult(2).sub(pu11b).abs().lt(1e-9)) fails.push("A2D 倍率应为 9.1125，实为 " + sandbox.ADI_pu11Mult(2).toString());
  p.a.buyables[12] = new Decimal(0);

  const m1 = new Decimal(2.125).pow(3).times(pu11a);       // MultpP^3 × PU0.1（DB=1、PU0.2=1）
  if (!sandbox.ADI_dimMult(1).eq(m1)) fails.push("A1D 倍率应含 PU0.1（" + m1.toString() + "），实为 " + sandbox.ADI_dimMult(1).toString());

  // PU0.2：历史最高 1e100 → log10 = 100 → ^0.75，乘到所有维度
  p.pu.upgrades = [11, 12];
  p.maxPoints = new Decimal("1e100");
  const pu12At1e100 = new Decimal(100).pow(0.75);
  if (!sandbox.ADI_pu12Mult().sub(pu12At1e100).abs().lt(1e-9)) fails.push("PU0.2 倍率应为 " + pu12At1e100.toString() + "（log10(1e100)^0.75），实为 " + sandbox.ADI_pu12Mult().toString());
  // 非完全幂：1e9 → log10 = 9 → ^0.75（证明真的开了 0.75 次方）
  p.maxPoints = new Decimal("1e9");
  const pu12At1e9 = new Decimal(9).pow(0.75);
  if (!sandbox.ADI_pu12Effect().sub(pu12At1e9).abs().lt(1e-9)) fails.push("PU0.2 效果应为 " + pu12At1e9.toString() + "（log10(1e9)^0.75），实为 " + sandbox.ADI_pu12Effect().toString());
  p.maxPoints = new Decimal("1e100");
  if (!sandbox.ADI_dimMult(1).eq(m1.times(pu12At1e100))) fails.push("A1D 倍率应含 PU0.2，实为 " + sandbox.ADI_dimMult(1).toString());
  p.a.buyables[21] = new Decimal(0);
  // A4D：自己没买过 → PU0.1 只剩全体那项 1.3；再 × PU0.2
  const a4Expect = new Decimal(1.3).times(pu12At1e100);
  if (!sandbox.ADI_dimMult(4).sub(a4Expect).abs().lt(1e-9)) fails.push("A4D 倍率应为 " + a4Expect.toString() + "（1.3 × PU0.2），实为 " + sandbox.ADI_dimMult(4).toString());

  // 重置不清：DB 把维度清干净，但 PU 购买状态与历史最高反物质都保留
  p.a.buyables[24] = new Decimal(5);
  sandbox.ADI_doDBReset();
  if (!p.pu.upgrades.includes(11) || !p.pu.upgrades.includes(12)) fails.push("DB 重置不该清掉 PU 购买状态");
  if (!sandbox.ADI_maxPoints().eq("1e100")) fails.push("DB 重置不该清掉历史最高反物质，实为 " + sandbox.ADI_maxPoints().toString());
  if (!p.timePlayed) { /* 游玩时间由引擎 addTime 累加，这里只确认字段存在 */ }
  if (p.timePlayed === undefined) fails.push("游玩时间字段不该被删掉");

  // ⑬ 新游戏 NG：每次 +1 NG 点；只保留 stat / pu / ng，其余层全部回到初始状态
  resetDims();
  p.a.buyables[11] = new Decimal(4);
  p.a.buyables[24] = new Decimal(9);
  p.a.buyables[31] = new Decimal(5);          // Tkspd
  p.a.buyables[32] = new Decimal(2);          // DB
  p.a.buyables[33] = new Decimal(1);          // 星系
  p.a.prod3 = new Decimal(7);
  p.a.dsMult = new Decimal(3.5);
  p.a.dsCount = new Decimal(2);
  p.pu.upgrades = [11, 12];
  p.maxPoints = new Decimal("1e100");
  p.timePlayed = 1234;
  p.ng.points = new Decimal(0);
  p.points = new Decimal("1e30");

  // 引擎 layerSupport 会给 upgrades 对象注入 rows/cols 等非升级属性；枚举 PU 时必须只认数字 id
  layers.pu.upgrades.rows = 4;
  layers.pu.upgrades.cols = 2;
  if (sandbox.ADI_puUnlockedIds().join(",") !== "11,12") {
    fails.push("NG0 已解锁 PU 应只有 11,12（不含 rows/cols），实为 " + sandbox.ADI_puUnlockedIds().join(","));
  }

  const ngIds = sandbox.ADI_ngResetLayers();
  if (ngIds.indexOf("a") < 0) fails.push("NG 重置范围应包含反物质层 a");
  if (ngIds.indexOf("pu") >= 0 || ngIds.indexOf("ng") >= 0 || ngIds.indexOf("stat") >= 0) {
    fails.push("NG 重置范围不该包含 stat/pu/ng：" + ngIds.join(","));
  }

  // 门槛：已购买 PU 数 >= 需求数（初值 = 当前已解锁 PU 数 2）
  if (!sandbox.ADI_ngRequiredPUs().eq(2)) fails.push("NG0 时需求应为 2，实为 " + sandbox.ADI_ngRequiredPUs().toString());
  p.pu.upgrades = [11];
  if (sandbox.ADI_canNG()) fails.push("只买 PU0.1 时不该允许 NG");
  if (sandbox.ADI_ngMissingPUs().join(",") !== "12") fails.push("还差的 PU 应只有 12，实为 " + sandbox.ADI_ngMissingPUs().join(","));
  p.pu.upgrades = [11, 12];
  if (!sandbox.ADI_canNG()) fails.push("PU0.1 + PU0.2 全买后应允许 NG");
  if (sandbox.ADI_ngMissingPUs().length !== 0) fails.push("PU 全买后不该还有缺的 PU");
  // ADI_puGateIds 列当前已解锁且已定价的 PU；NG0 只解锁 11/12
  if (sandbox.ADI_puGateIds().join(",") !== "11,12") {
    fails.push("NG0 已定价 PU 应为 11/12：" + sandbox.ADI_puGateIds().join(","));
  }

  // 里程碑 1：0 NG 点时不显示 inf/rep/ic、PU2.x 不出现、Nerf 占位恒 ×1
  if (sandbox.ADI_ngMilestone1()) fails.push("0 NG 点不该达成里程碑 1");
  if (layers.inf.layerShown() || layers.rep.layerShown() || layers.ic.layerShown()) {
    fails.push("0 NG 点时 inf/rep/ic 不该显示");
  }
  if (layers.pu.upgrades[21].unlocked()) fails.push("0 NG 点时 PU1.1 不该显示");
  // Nerf 未达成里程碑时不生效
  if (!sandbox.ADI_nerf11Mult(1).eq(1) || !sandbox.ADI_nerf11Mult(8).eq(1)) {
    fails.push("0 NG 点时 Nerf1.1 应为 ×1，实为 " + sandbox.ADI_nerf11Mult(1).toString());
  }
  // Nerf1.2：NG=0 时 IP gain = 10^(log10(AM) ÷ 300)，AM=1e300 → 10
  p.points = new Decimal("1e300");
  const ipNoNerf = new Decimal(10).pow(new Decimal(300).div(300));
  if (!sandbox.ADI_infIPGain().sub(ipNoNerf).abs().lt(1e-9)) {
    fails.push("NG=0、AM=1e300 时 IP gain 应为 10，实为 " + sandbox.ADI_infIPGain().toString());
  }

  sandbox.doReset("ng");
  // 1 NG 点里程碑：三层开始显示 + PU2.x 卡片出现
  if (!sandbox.ADI_ngMilestone1()) fails.push("1 NG 点应达成里程碑 1");
  if (!layers.inf.layerShown() || !layers.rep.layerShown() || !layers.ic.layerShown()) {
    fails.push("1 NG 点后 inf/rep/ic 应显示");
  }
  if (!layers.pu.upgrades[21].unlocked() || !layers.pu.upgrades[22].unlocked()) {
    fails.push("1 NG 点后 PU1.1/PU1.2 应显示");
  }

  // Nerf1.1：1 NG 点时 AD 倍率 = (5×2^n)^(0.5+0.5)=5×2^n，Ts 倍率 = 3^(0.5+0.5)=3
  const nerf1 = new Decimal(10).pow(1);
  if (!sandbox.ADI_nerf11Mult(1).sub(nerf1).abs().lt(1e-6)) {
    fails.push("Nerf1.1 序号 1（NG=1）应为 10^1，实为 " + sandbox.ADI_nerf11Mult(1).toString());
  }
  if (!sandbox.ADI_nerf11Mult(8).sub(new Decimal(5 * Math.pow(2, 8)).pow(1)).abs().lt(1e-3)) {
    fails.push("Nerf1.1 序号 8（NG=1）应为 (5×2^8)^1，实为 " + sandbox.ADI_nerf11Mult(8).toString());
  }
  // 而且真的乘进了 Basecost：A1D costPcs=2 → 10 × (1e2 × 10^1)^2 × 3^((2÷7)^2)
  p.a.buyables[11] = new Decimal(2);
  const nerfA1 = new Decimal(10)
    .times(new Decimal(100).times(nerf1).pow(2))
    .times(new Decimal(3).pow(new Decimal(2).div(7).pow(2)));
  if (!sandbox.ADI_A1Dcost().sub(nerfA1).abs().lt(1e-6)) {
    fails.push("Nerf1.1 生效后 A1D 价格应为 " + nerfA1.toString() + "，实为 " + sandbox.ADI_A1Dcost().toString());
  }
  p.a.buyables[11] = new Decimal(0);
  // Nerf1.3：星系价格 pcs ×1.11（id33，NG1 后）；Ts 效果 pcs 不再受 Nerf1.3
  p.a.buyables[11] = new Decimal(4);
  p.a.buyables[31] = new Decimal(4);
  p.a.buyables[33] = new Decimal(4);
  p.a.buyables[32] = new Decimal(4);
  if (!sandbox.ADI_costPcs("a", 33).sub(4.44).abs().lt(1e-9)) fails.push("Nerf1.3：星系价格 pcs 应 4×1.11=4.44，实为 " + sandbox.ADI_costPcs("a", 33).toString());
  if (!sandbox.ADI_tsEffPcs().sub(4).abs().lt(1e-9)) fails.push("Nerf1.3：Ts 最终效果 pcs 不该 ×0.9");
  if (!sandbox.ADI_effPcs("a", 33).sub(4).abs().lt(1e-9)) fails.push("Nerf1.3：星系效果 pcs 不该 ×0.9");
  if (sandbox.ADI_ngMilestone2()) fails.push("NG1 时不该达成里程碑 2");
  p.ng.points = new Decimal(0);
  if (!sandbox.ADI_costPcs("a", 33).sub(4).abs().lt(1e-9)) fails.push("NG=0 时星系价格 pcs 应为 4");
  p.ng.points = new Decimal(1);
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  // Tickspeed 的 Basecost 也吃 Nerf1.1：NG=1 时 ×3^1=3（costPcs=1 → 价格比 3 倍）
  if (!sandbox.ADI_nerf11TsMult().sub(3).abs().lt(1e-9)) fails.push("Nerf1.1：Ts Basecost 倍率 NG=1 应为 3，实为 " + sandbox.ADI_nerf11TsMult().toString());
  p.a.buyables[31] = new Decimal(1);
  const tsNerfOn = sandbox.ADI_tsCost().toNumber();
  p.ng.points = new Decimal(0);
  const tsNerfOff = sandbox.ADI_tsCost().toNumber();
  p.ng.points = new Decimal(1);
  if (Math.abs(tsNerfOn / tsNerfOff - 3) > 1e-6) fails.push("Nerf1.1 应让 Tkspd 价格 ×3（NG=1、costPcs=1）");
  p.a.buyables[31] = new Decimal(0);

  // Nerf1.2：NG=1 时 IP gain = 10^(log10(1e300) ÷ 320)，比 NG=0 时低（= 削弱）
  p.points = new Decimal("1e300");
  const ipNerf = new Decimal(10).pow(new Decimal(300).div(new Decimal(300).add(20)));
  if (!sandbox.ADI_infIPGain().sub(ipNerf).abs().lt(1e-9)) {
    fails.push("NG=1、AM=1e300 时 IP gain 应为 " + ipNerf.toString() + "，实为 " + sandbox.ADI_infIPGain().toString());
  }
  if (!sandbox.ADI_infIPGain().lt(ipNoNerf)) fails.push("Nerf1.2 生效后 IP gain 应低于未生效时");
  p.points = new Decimal(0);   // 复原：后面还要断言"NG 重置后反物质归 0"
  if (!sandbox.ADI_ngPoints().eq(1)) fails.push("首次 NG 重置后 NG 点应为 1，实为 " + sandbox.ADI_ngPoints().toString());
  if (!p.points.eq(0)) fails.push("NG 重置后反物质应归 0，实为 " + p.points.toString());
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.buyables[32].eq(0) || !p.a.buyables[33].eq(0)) {
    fails.push("NG 重置后 a 层购买次数应全为 0");
  }
  if (!p.a.prod3.eq(0)) fails.push("NG 重置后生产累积应归 0，实为 " + p.a.prod3.toString());
  if (!p.a.dsMult.eq(1)) fails.push("NG 重置后 DSMult 应回 1，实为 " + p.a.dsMult.toString());
  if (!p.a.dsCount.eq(0)) fails.push("NG 重置后献祭次数应归 0，实为 " + p.a.dsCount.toString());
  if (!p.pu.upgrades.includes(11) || !p.pu.upgrades.includes(12)) fails.push("NG 重置不该清 PU 的购买记录");
  if (!sandbox.ADI_maxPoints().eq("1e100")) fails.push("NG 重置不该清历史最高反物质，实为 " + sandbox.ADI_maxPoints().toString());
  if (p.timePlayed !== 1234) fails.push("NG 重置不该清游玩时间，实为 " + p.timePlayed);
  if (!sandbox.ADI_pu12Mult().sub(new Decimal(100).pow(0.75)).abs().lt(1e-9)) fails.push("NG 重置后 PU0.2 应仍生效（×100^0.75），实为 " + sandbox.ADI_pu12Mult().toString());

  // 第一次 NG 达成 NG1 → 第二次需求按逐档表 = 4；PU1.1/1.2 解锁但没买 → 第二次门槛不满足
  if (!sandbox.ADI_ngRequiredPUs().eq(4)) fails.push("NG1 后需求应为 4，实为 " + sandbox.ADI_ngRequiredPUs().toString());
  if (!sandbox.ADI_ngPurchasedPUs().eq(2)) fails.push("NG1 后已购买 PU 应仍为 2，实为 " + sandbox.ADI_ngPurchasedPUs().toString());
  if (sandbox.ADI_canNG()) fails.push("需求 4、已购 2 时不该允许第二次 NG");
  sandbox.doReset("ng");
  if (!sandbox.ADI_ngPoints().eq(1)) fails.push("门槛不满足时 NG 点不该增加，实为 " + sandbox.ADI_ngPoints().toString());

  // 需求逐档：NG2=6、NG3=9、NG≥4 沿用 9（YG 每次指定下一档）
  p.ng.points = new Decimal(2);
  if (!sandbox.ADI_ngRequiredPUs().eq(6)) fails.push("NG2 需求应为 6，实为 " + sandbox.ADI_ngRequiredPUs().toString());
  p.ng.points = new Decimal(3);
  if (!sandbox.ADI_ngRequiredPUs().eq(9)) fails.push("NG3 需求应为 9，实为 " + sandbox.ADI_ngRequiredPUs().toString());
  p.ng.points = new Decimal(5);
  if (!sandbox.ADI_ngRequiredPUs().eq(9)) fails.push("NG≥4 需求应沿用 9，实为 " + sandbox.ADI_ngRequiredPUs().toString());

  // Nerf1.1 指数改为 NG点：NG=2 时 AD 序号1 = 10^2、Ts = 3^2
  p.ng.points = new Decimal(2);
  if (!sandbox.ADI_nerf11Mult(1).eq(100)) fails.push("NG2 时 Nerf1.1 序号1 应为 10^2=100，实为 " + sandbox.ADI_nerf11Mult(1).toString());
  if (!sandbox.ADI_nerf11TsMult().eq(9)) fails.push("NG2 时 Ts Nerf1.1 应为 3^2=9，实为 " + sandbox.ADI_nerf11TsMult().toString());
  // Nerf1.2 分母改为 300 + 20×NG点^2：NG=2 → 380
  p.points = new Decimal("1e380");
  const ipNg2 = new Decimal(10).pow(new Decimal(380).div(380));
  if (!sandbox.ADI_infIPGain().sub(ipNg2).abs().lt(1e-9)) {
    fails.push("NG2、AM=1e380 时 IP gain 应为 10，实为 " + sandbox.ADI_infIPGain().toString());
  }
  p.points = new Decimal(0);

  // Nerf2.1：NG2 生效，Nerf1.3 失效；所有 buyable 的 effPcs ÷(1+0.025×NG点)、costPcs ×(1+0.025×NG点)
  if (!sandbox.ADI_ngMilestone2()) fails.push("NG2 应达成里程碑 2");
  p.a.buyables[33] = new Decimal(4);
  p.inf.buyables[21] = new Decimal(4);
  const n21Mult = new Decimal(1).add(new Decimal(0.025).times(2));  // 1.05
  if (!sandbox.ADI_costPcs("a", 33).sub(4.2).abs().lt(1e-9)) fails.push("NG2 时 Nerf1.3 应失效、星系价格 pcs 应 4×1.05=4.2，实为 " + sandbox.ADI_costPcs("a", 33).toString());
  if (!sandbox.ADI_effPcs("a", 33).sub(new Decimal(4).div(n21Mult)).abs().lt(1e-9)) fails.push("Nerf2.1：星系效果 pcs 应 4÷1.05");
  p.ng.points = new Decimal(1);
  const n21PriceI = sandbox.ADI_costPcs("inf", 21), n21EffI = sandbox.ADI_effPcs("inf", 21);
  p.ng.points = new Decimal(2);
  if (!sandbox.ADI_costPcs("inf", 21).sub(n21PriceI.times(n21Mult)).abs().lt(1e-9)) fails.push("Nerf2.1：ID1 价格 pcs 应 ×1.05");
  if (!sandbox.ADI_effPcs("inf", 21).sub(n21EffI.div(n21Mult)).abs().lt(1e-9)) fails.push("Nerf2.1：ID1 效果 pcs 应 ÷1.05");
  p.a.buyables[33] = new Decimal(0);
  p.inf.buyables[21] = new Decimal(0);

  // Nerf2.2：NG2 后所有维度（含 TD）+ Tickspeed，Startcost'=(S×5)^1.25、Basecost'=(B×49)^1.1；NG1 不生效
  p.ng.points = new Decimal(1);
  p.a.buyables[11] = new Decimal(0);
  p.inf.buyables[21] = new Decimal(0);
  p.ctn.buyables[11] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  if (p.e) p.e.buyables[11] = new Decimal(0);
  const n22A1 = sandbox.ADI_A1Dcost(), n22ID1 = sandbox.ADI_idCost(1), n22CD1 = sandbox.ADI_cdCost(1), n22Ts = sandbox.ADI_tsCost(), n22TD1 = sandbox.ADI_tdCost(1);
  // 带购买数时同时验 Basecost：pcs=2 → 价格 = S'×(B')^2×scale^((2/7)^2)，这里只验首价（pcs=0）的 Startcost
  p.ng.points = new Decimal(2);
  // (S×5)^1.25 / S = 5^1.25 × S^0.25（只有 S=1 时恰好等于 5^1.25）
  const n22F = new Decimal(5).pow(1.25);
  if (!sandbox.ADI_A1Dcost().sub(n22A1.times(n22F).times(new Decimal(10).pow(0.25))).abs().div(n22A1).lt(1e-9)) fails.push("Nerf2.2：A1D 首价应 (10×5)^1.25");
  if (!sandbox.ADI_idCost(1).sub(n22ID1.times(n22F).times(new Decimal("1e8").pow(0.25))).abs().div(n22ID1).lt(1e-9)) fails.push("Nerf2.2：ID1 首价应 (1e8×5)^1.25");
  if (!sandbox.ADI_cdCost(1).sub(n22CD1.times(n22F)).abs().div(n22CD1).lt(1e-9)) fails.push("Nerf2.2：CD1 首价应 (1×5)^1.25");
  if (!sandbox.ADI_tsCost().sub(n22Ts.times(n22F)).abs().div(n22Ts).lt(1e-9)) fails.push("Nerf2.2：Tickspeed 首价应 (1×5)^1.25，NG1=" + n22Ts.toString() + " NG2=" + sandbox.ADI_tsCost().toString());
  if (!sandbox.ADI_tdCost(1).sub(n22TD1.times(n22F).times(new Decimal(10).pow(0.25))).abs().div(n22TD1).lt(1e-9)) fails.push("Nerf2.2：TD1 首价应 (10×5)^1.25");
  // Basecost 变换本身：直接测辅助函数（价格分解会被 Nerf2.1 的 costPcs ×1.05 干扰）
  const bBase = new Decimal(100).times(0.95).times(100);   // A1D：Basecost × C5B × Nerf1.1(NG2)=(5×2)^2=100
  const bWant = bBase.times(49).pow(1.1);
  if (!sandbox.ADI_nerf22Base(bBase).sub(bWant).abs().div(bWant).lt(1e-9)) {
    fails.push("Nerf2.2：Basecost 应 (B×49)^1.1，实为 " + sandbox.ADI_nerf22Base(bBase).toString());
  }
  const sBase = new Decimal(10);
  if (!sandbox.ADI_nerf22Start(sBase).sub(sBase.times(5).pow(1.25)).abs().div(sBase).lt(1e-9)) {
    fails.push("Nerf2.2：Startcost 应 (S×5)^1.25");
  }
  // DB/TB/G 不是维度也不是 Tickspeed，不受 Nerf2.2 影响
  const n22DbNG2 = sandbox.ADI_dbCost();
  p.ng.points = new Decimal(1);
  if (!sandbox.ADI_dbCost().eq(n22DbNG2)) fails.push("Nerf2.2 不该影响 DB 价格");
  p.ng.points = new Decimal(2);   // 复原 NG2：后续 PU1.2 断言依赖 NG2 已购数
  p.a.buyables[11] = new Decimal(0);
  p.inf.buyables[21] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);

  // Nerf2.3：NG2 后 AD / Tickspeed / A0D 最终倍率 ^(1/(1+0.04×NG点))；NG1 不生效
  p.ng.points = new Decimal(1);
  const n23A1Base = sandbox.ADI_dimMult(1), n23TsBase = sandbox.ADI_tsMult(), n23A0Base = sandbox.ADI_a0Mult();
  p.ng.points = new Decimal(2);
  const n23Exp2 = new Decimal(1).div(1.08);
  if (!sandbox.ADI_nerf23Exp().sub(n23Exp2).abs().lt(1e-9)) fails.push("Nerf2.3：NG2 指数应 1/1.08");
  if (!sandbox.ADI_dimMult(1).sub(n23A1Base.pow(n23Exp2)).abs().div(n23A1Base).lt(1e-9)) fails.push("Nerf2.3：AD 最终倍率应 ^(1/1.08)");
  if (!sandbox.ADI_tsMult().sub(n23TsBase.pow(n23Exp2)).abs().div(n23TsBase).lt(1e-9)) fails.push("Nerf2.3：Tickspeed 最终倍率应 ^(1/1.08)");
  if (!sandbox.ADI_a0Mult().sub(n23A0Base.pow(n23Exp2)).abs().div(n23A0Base).lt(1e-9)) fails.push("Nerf2.3：A0D 最终倍率应 ^(1/1.08)");
  // Nerf2.4：NG2 起所有 ID 的 MultpP ÷2.5；NG1 不生效
  for (const base of [15, 20, 25, 30, 35, 40, 45, 50]) {
    p.ng.points = new Decimal(1);
    if (!sandbox.ADI_nerf24IdMultpP(base).eq(base)) fails.push("Nerf2.4：NG1 不该改 ID MultpP " + base);
    p.ng.points = new Decimal(2);
    if (!sandbox.ADI_nerf24IdMultpP(base).eq(new Decimal(base).div(2.5))) fails.push("Nerf2.4：NG2 时 ID MultpP " + base + " 应 ÷2.5");
  }

  // Continuum（QoL 开关）：默认关；开启后 A1D / Ts 的 effPcs 由当前 AM 反解，价格与购买数不变
  if (sandbox.ADI_continuumOn()) fails.push("Continuum 默认应关闭");
  const contPtsOld = p.points;
  p.points = new Decimal("1e12");
  const contA1Off = sandbox.ADI_effPcs("a", 11), contTsOff = sandbox.ADI_effPcs("a", 31);
  const contPriceOff = sandbox.ADI_A1Dcost(), contTsPriceOff = sandbox.ADI_tsCost();
  p.adiContinuumOn = true;
  if (!sandbox.ADI_continuumRealPcs("a", 11).gt(0)) fails.push("Continuum：A1D 反解应 >0");
  if (!sandbox.ADI_continuumRealPcs("a", 31).gt(0)) fails.push("Continuum：Ts 反解应 >0");
  const contA1On = sandbox.ADI_effPcs("a", 11), contTsOn = sandbox.ADI_effPcs("a", 31);
  if (!contA1On.gt(contA1Off)) fails.push("Continuum：A1D effPcs 应增大");
  if (!contTsOn.gt(contTsOff)) fails.push("Continuum：Ts effPcs 应增大");
  if (!sandbox.ADI_A1Dcost().eq(contPriceOff)) fails.push("Continuum：A1D 价格不应改变");
  if (!sandbox.ADI_tsCost().eq(contTsPriceOff)) fails.push("Continuum：Ts 价格不应改变");
  p.adiContinuumOn = false;
  if (!sandbox.ADI_effPcs("a", 11).eq(contA1Off)) fails.push("Continuum：关闭后 A1D effPcs 应恢复");
  if (!sandbox.ADI_effPcs("a", 31).eq(contTsOff)) fails.push("Continuum：关闭后 Ts effPcs 应恢复");
  p.points = contPtsOld;

  // PU1.2：Tickspeed MultpP +0.01×已购 PU 数量（NG2 买 PU1.2 → 3 个已购 → +0.03）
  p.pu.upgrades = [11, 12, 22];
  const pu22Effect = sandbox.ADI_pu22Effect();
  if (!pu22Effect.eq(0.03)) fails.push("PU1.2 加值应为 0.01×3=0.03，实为 " + pu22Effect.toString());
  const tsUpgWith = sandbox.ADI_tsUpgEffect();
  p.pu.upgrades = [11, 12];
  const tsUpgWithout = sandbox.ADI_tsUpgEffect();
  if (!tsUpgWith.sub(tsUpgWithout).sub(0.03).abs().lt(1e-9)) fails.push("PU1.2 应让 Tkspd_upg_effect +0.03");

  // PU2.1 / PU2.2（NG2 解锁）
  p.pu.upgrades = [11, 12];
  const pu2GalaxyBase = sandbox.ADI_effPcs("a", 33);
  const pu2RepSnap = p.rep.points, pu2AmSnap = p.points, pu2IpSnap = p.inf.points;
  const pu2IdSnap = p.inf.buyables[21], pu2TdSnap = p.e.buyables[11];
  p.rep.points = new Decimal(1000);
  p.inf.buyables[21] = new Decimal(0);
  p.e.buyables[11] = new Decimal(0);
  const idRawCost = sandbox.ADI_idCost(1), tdRawCost = sandbox.ADI_tdCost(1);
  p.pu.upgrades = [11, 12, 31];
  const pu31Add = sandbox.ADI_pu31GalaxyPcsAdd();
  if (!pu31Add.sub(new Decimal(3).div(300)).abs().lt(1e-9)) fails.push("PU2.1 应为 log10(Rep)/300 = 0.01");
  // NG2 的 Nerf2.1 会把 effPcs 整体 ÷1.05，所以实际增量是 pu31Add/1.05
  const pu31EffAdd = pu31Add.div(new Decimal(1).add(sandbox.ADI_ngPoints().times(0.025)));
  if (!sandbox.ADI_effPcs("a", 33).sub(pu2GalaxyBase.add(pu31EffAdd)).abs().lt(1e-9)) fails.push("PU2.1 应让星系 effPcs +log10(Rep)/300（经 Nerf2.1）");
  // PU2.2：按 AM 反推额外 effPcs 的 2%（ID 价格^20；TD 价格^5000；无 costPcs 加倍）
  const pu2Nerf = new Decimal(1).add(sandbox.ADI_ngPoints().times(0.025));
  p.points = new Decimal("1e300");
  const idEffBase = sandbox.ADI_effPcs("inf", 21);
  p.pu.upgrades = [11, 12, 32];
  const idAdd = sandbox.ADI_pu32IdExtraPcs(1);
  const idWant = sandbox.ADI_curveRealPcs(p.points, (q) => sandbox.ADI_idRawCostAt(1, q).pow(20), new Decimal(1)).times(0.02);
  if (!idAdd.sub(idWant).abs().div(idWant.max(1)).lt(1e-9)) fails.push("PU2.2：I1D 应按 AM 反推（原价格^20、无 costPcs 加倍）的 2%");
  if (!sandbox.ADI_effPcs("inf", 21).sub(idEffBase.add(idAdd.div(pu2Nerf))).abs().lt(1e-9)) fails.push("PU2.2：I1D effPcs 应加上反推值（经 Nerf2.1）");
  p.points = new Decimal("1e7000");
  const tdEffBase = sandbox.ADI_effPcs("e", 11);
  const tdAdd = sandbox.ADI_pu32TdExtraPcs(1);
  const tdWant = sandbox.ADI_curveRealPcs(p.points, (q) => sandbox.ADI_tdRawCostAt(1, q).pow(5000), new Decimal(1)).times(0.02);
  if (!tdAdd.sub(tdWant).abs().div(tdWant.max(1)).lt(1e-9)) fails.push("PU2.2：T1D 应按 AM 反推（原价格^5000、无 costPcs 加倍）的 2%");
  if (!sandbox.ADI_effPcs("e", 11).sub(tdEffBase.add(tdAdd.div(pu2Nerf))).abs().lt(1e-9)) fails.push("PU2.2：T1D effPcs 应加上反推值（经 Nerf2.1）");
  p.pu.upgrades = [11, 12];
  p.rep.points = pu2RepSnap; p.points = pu2AmSnap; p.inf.points = pu2IpSnap;
  p.inf.buyables[21] = pu2IdSnap; p.e.buyables[11] = pu2TdSnap;

  p.ng.points = new Decimal(0);

  // ⑭ 无限：重置 AM 层全部内容、不碰挑战层；IP = 10^(log10(AM) ÷ (300 + 20×NG点))
  resetDims();
  p.ng.points = new Decimal(0);
  p.pu.upgrades = [11, 12];
  p.inf.points = new Decimal(0);
  p.a.buyables[11] = new Decimal(4);
  p.a.buyables[31] = new Decimal(3);
  p.a.buyables[32] = new Decimal(2);
  p.a.buyables[33] = new Decimal(1);
  p.a.prod5 = new Decimal(9);
  p.a.dsMult = new Decimal(2);
  p.a.dsCount = new Decimal(3);
  p.points = new Decimal("1e300");
  p.ch.marker = "keep-me";      // 代表"挑战层里的数据"

  // v0.1.39：inf 改 type:"normal" + 原生 prestige 配置；ADI_doInfReset 只转发 doReset
  if (sandbox.layers.inf.type !== "normal") fails.push("inf 层类型应为 normal");
  if (sandbox.layers.inf.clickables && sandbox.layers.inf.clickables[11]) fails.push("inf 不该再留 clickable 11，按钮走原生 prestige-button");
  if (!sandbox.layers.inf.resetsNothing) fails.push("inf 需 resetsNothing 才能保住 ch 层并让反物质归 0");
  if (typeof sandbox.layers.inf.getResetGain !== "function" || typeof sandbox.layers.inf.onPrestige !== "function") {
    fails.push("inf 缺原生重置钩子 getResetGain / onPrestige");
  }
  if (!sandbox.layers.inf.getResetGain().eq(sandbox.ADI_infGain())) fails.push("inf getResetGain 应与 ADI_infGain 一致");
  if (!sandbox.layers.inf.baseAmount().eq(p.points)) fails.push("inf baseAmount 应为当前反物质");
  if (!sandbox.layers.inf.requires.eq(new Decimal("1.79e308"))) fails.push("inf requires 应为 1.79e308");
  const ipBeforeGate = sandbox.ADI_infPoints();
  sandbox.doReset("inf");
  if (!sandbox.ADI_infPoints().eq(ipBeforeGate)) fails.push("门槛未达时原生 doReset 不该入账 IP");
  // 无限次数收益当前固定为 1（后续升级从这里接）
  if (!sandbox.ADI_infTimesGain().eq(1)) fails.push("无限次数收益当前应固定为 1");

  // 门槛（YG 2026-11-28）：当前反物质 ≥ 1.79e308 才能重置
  if (sandbox.ADI_canInf()) fails.push("AM=1e300 时不该能无限重置（门槛 1.79e308）");
  if (!sandbox.ADI_infGain().sub(10).abs().lt(1e-9)) {
    fails.push("AM=1e300、NG=0 时 IP 收益应为 10，实为 " + sandbox.ADI_infGain().toString());
  }
  // 门槛处：AM = 1.79e308 → 可重置；IP 按重置前的 AM 重算
  p.points = new Decimal("1.79e308");
  if (!sandbox.ADI_canInf()) fails.push("AM=1.79e308 时应能无限重置");
  const infExpect = new Decimal(10).pow(p.points.log10().div(300));
  sandbox.ADI_doInfReset();
  if (!sandbox.ADI_infPoints().sub(infExpect).abs().lt(1e-6)) {
    fails.push("无限后 IP 应 +" + infExpect.toString() + "，实为 " + sandbox.ADI_infPoints().toString());
  }
  if (!p.points.eq(0)) fails.push("无限后反物质应归 0，实为 " + p.points.toString());
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.buyables[32].eq(0) || !p.a.buyables[33].eq(0)) {
    fails.push("无限后 AM 层的购买次数应全为 0");
  }
  if (!p.a.prod5.eq(0)) fails.push("无限后生产累积应归 0，实为 " + p.a.prod5.toString());
  if (!p.a.dsMult.eq(1)) fails.push("无限后 DSMult 应回 1，实为 " + p.a.dsMult.toString());
  if (!p.a.dsCount.eq(0)) fails.push("无限后献祭次数应归 0，实为 " + p.a.dsCount.toString());
  if (p.ch.marker !== "keep-me") fails.push("无限不该重置挑战层");
  if (!p.pu.upgrades.includes(11)) fails.push("无限不该清 PU");
  if (!p.ng.points.eq(0)) fails.push("无限不该动 NG 点");

  // NG 的**范围重置**会把无限层一起清掉（层级链 NG > I > AM）：IP 归 0
  // 此时需求 4 未满足（PU1.1/1.2 待定价），直接走范围重置函数验范围，不走 doReset 门槛
  p.pu.upgrades = [11, 12];
  p.inf.times = new Decimal(42);
  sandbox.ADI_doNGReset();
  if (!sandbox.ADI_infPoints().eq(0)) fails.push("NG 重置应把 IP 清零，实为 " + sandbox.ADI_infPoints().toString());
  if (!sandbox.ADI_infTimes().eq(0)) fails.push("NG 重置应清无限次数（不再永久保留），实为 " + sandbox.ADI_infTimes().toString());
  delete p.ch.marker;
  p.ng.points = new Decimal(0);
  p.inf.points = new Decimal(0);

  // ⑮ 计数频率强化 TB：价格 / 解锁（NG1）/ 效果加在 Tkspd 有效数量 / 重置范围（DB 及之前，被 G 清）
  resetDims();
  p.a.buyables[34] = new Decimal(0);
  if (!sandbox.ADI_tbCost().eq(3)) fails.push("TB 首价应为 3（= Startcost），实为 " + sandbox.ADI_tbCost().toString());
  p.a.buyables[34] = new Decimal(1);
  const tbCost1 = new Decimal(3).add(new Decimal(2)).add(new Decimal(0.4).pow(2));   // 5.16
  if (!sandbox.ADI_tbCost().sub(tbCost1).abs().lt(1e-9)) fails.push("TB 第 2 个价格应为 5.44，实为 " + sandbox.ADI_tbCost().toString());
  p.a.buyables[34] = new Decimal(0);

  p.a.buyables[24] = new Decimal(100);            // A8D 给够
  if (sandbox.ADI_canBuyTB()) fails.push("0 NG 点时不该能买 TB（应锁在 NG1 之后）");
  p.ng.points = new Decimal(1);
  if (!sandbox.ADI_canBuyTB()) fails.push("1 NG 点 + A8D 充足时应能买 TB");

  // 效果：tb = 4 → 4×4 = 16、10×4^0.75 → 总 +16+10×4^0.75
  const tb4E2 = new Decimal(10).times(new Decimal(4).pow(0.75));
  const tb4Total = new Decimal(16).add(tb4E2);
  const tsExpTB = new Decimal(2).add(tb4Total);
  p.a.buyables[34] = new Decimal(4);
  if (!sandbox.ADI_tbEff1().eq(16)) fails.push("TB 第一效果应为 16，实为 " + sandbox.ADI_tbEff1().toString());
  if (!sandbox.ADI_tbEff2().sub(tb4E2).abs().lt(1e-9)) fails.push("TB 第二效果应为 " + tb4E2.toString() + "，实为 " + sandbox.ADI_tbEff2().toString());
  if (!sandbox.ADI_tbEffect().sub(tb4Total).abs().lt(1e-9)) fails.push("TB 总效果应为 " + tb4Total.toString() + "，实为 " + sandbox.ADI_tbEffect().toString());
  p.a.buyables[31] = new Decimal(2);
  if (!sandbox.ADI_tsEffPcs().sub(tsExpTB).abs().lt(1e-9)) fails.push("Tkspd 效果指数应为 2+" + tb4Total.toString() + "，实为 " + sandbox.ADI_tsEffPcs().toString());
  const tsBaseTB = sandbox.ADI_tsUpgEffect();
  if (!sandbox.ADI_tsMult().sub(tsBaseTB.pow(tsExpTB)).abs().lt(1e-6)) fails.push("Tkspd 效果应为 底数^" + tsExpTB.toString() + "，实为 " + sandbox.ADI_tsMult().toString());

  // 购买：重置 DB 及 DB 之前的一切；保留 TB、星系
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[32] = new Decimal(3);              // DB
  p.a.buyables[33] = new Decimal(2);              // 星系
  p.a.buyables[11] = new Decimal(5);
  p.a.buyables[31] = new Decimal(4);
  p.a.prod1 = new Decimal(9);
  p.a.dsMult = new Decimal(2);
  p.points = new Decimal("1e50");
  p.a.buyables[24] = new Decimal(100);
  sandbox.ADI_buyTB();
  if (!p.a.buyables[34].eq(1)) fails.push("买 TB 后 TB 次数应为 1，实为 " + p.a.buyables[34].toString());
  if (!p.a.buyables[32].eq(0)) fails.push("TB 重置应清掉 DB 次数，实为 " + p.a.buyables[32].toString());
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.prod1.eq(0)) fails.push("TB 重置应清维度 / Tkspd / 生产累积");
  if (!p.a.dsMult.eq(1)) fails.push("TB 重置应把 DSMult 归 1，实为 " + p.a.dsMult.toString());
  if (!p.points.eq(0)) fails.push("TB 重置应把反物质归 0，实为 " + p.points.toString());
  if (!p.a.buyables[33].eq(2)) fails.push("TB 重置不该清星系，实为 " + p.a.buyables[33].toString());

  // 星系重置会连 TB 一起清
  p.a.buyables[24] = new Decimal(1000);
  sandbox.ADI_buyG();
  if (!p.a.buyables[34].eq(0)) fails.push("星系重置应清掉 TB，实为 " + p.a.buyables[34].toString());

  // inf 层里程碑 12：DB 购买数达到 75 → DB 保留级别提高到 G（锁存，跨星系/无限重置）
  p.adiDbKeepG = false;
  p.a.buyables[32] = new Decimal(74);
  if (sandbox.ADI_dbKeepGMilestone() || sandbox.layers.inf.milestones[12].done()) fails.push("DB 74 次不该达成保留 G 里程碑");
  p.a.buyables[32] = new Decimal(75);
  sandbox.ADI_checkLatchMilestones();   // 锁存由每 tick 的检查写入（getter 只读，不再写档）
  if (!sandbox.ADI_dbKeepGMilestone() || !sandbox.layers.inf.milestones[12].done()) fails.push("DB 75 次应达成保留 G 里程碑");
  if (sandbox.ADI_keepLevel("db") !== 5) fails.push("inf 里程碑达成后 DB 保留级别应为 G(5)");
  // 达成后 DB 次数被星系清零，里程碑仍锁存
  p.a.buyables[32] = new Decimal(0);
  if (!sandbox.layers.inf.milestones[12].done()) fails.push("DB 次数清零后保留 G 里程碑应仍锁存");
  // 实际星系重置：DB 保留，TB/维度/反物质照清
  p.points = new Decimal("1e50");
  p.a.buyables[11] = new Decimal(5);
  p.a.buyables[32] = new Decimal(3);
  p.a.buyables[34] = new Decimal(7);
  sandbox.ADI_doGalaxyReset();
  if (!p.a.buyables[32].eq(3)) fails.push("保留 G 的 DB 次数应跨星系重置保留");
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[34].eq(0) || !p.points.eq(0)) fails.push("星系重置仍应清维度/TB/反物质");
  p.adiDbKeepG = false;   // 还原，避免污染后续断言

  // C10B / C12B 保留级别与 QoL「不重置」开关
  {
    const snapCh = {}, snapCc = {}, snapOwned = {}, snapEnabled = {};
    for (const k in (p.ch.challenges || {})) snapCh[k] = p.ch.challenges[k];
    for (const k in (p.cc.challenges || {})) snapCc[k] = p.cc.challenges[k];
    for (const k in (p.auto.owned || {})) snapOwned[k] = p.auto.owned[k];
    for (const k in (p.auto.enabled || {})) snapEnabled[k] = p.auto.enabled[k];

    // C10B：DB 保留级别 → TB(4)，TB 重置保留 DB 次数但不保留 AM
    p.ch.challenges = {}; p.ch.challenges[sandbox.ADI_chId(10)] = 1;
    if (sandbox.ADI_keepLevel("db") !== 4) fails.push("C10B 应让 DB 保留级别提到 TB(4)");
    p.points = new Decimal("1e50"); p.a.buyables[32] = new Decimal(3); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doTBReset();
    if (!p.a.buyables[32].eq(3)) fails.push("C10B 下 TB 重置应保留 DB 次数");
    if (!p.points.eq(0) || !p.a.buyables[11].eq(0)) fails.push("C10B 下 TB 重置仍应清反物质/维度");
    p.ch.challenges = {};

    // C12B：TB 保留级别 → G(5)，星系重置保留 TB 次数
    p.ch.challenges[sandbox.ADI_chId(12)] = 1;
    if (sandbox.ADI_keepLevel("tb") !== 5) fails.push("C12B 应让 TB 保留级别提到 G(5)");
    p.a.buyables[34] = new Decimal(7); p.a.buyables[32] = new Decimal(0);
    sandbox.ADI_doGalaxyReset();
    if (!p.a.buyables[34].eq(7)) fails.push("C12B 下星系重置应保留 TB 次数");
    p.ch.challenges = {};

    // QoL：CC2B / CC3B / CC4B 各完成一次后解锁「不重置」开关，默认开且永久保留
    p.cc.challenges = {}; p.auto.owned = {}; p.auto.enabled = {};
    p.cc.challenges[12] = 1;
    if (!sandbox.ADI_autoOwned(17) || !sandbox.ADI_autoActive(17)) fails.push("完成 CC2 应解锁 QoL「DB 不重置」");
    p.points = new Decimal("1e50"); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doDBReset();
    if (!p.points.eq("1e50") || !p.a.buyables[11].eq(5)) fails.push("QoL「DB 不重置」开启时 DB 重置应完全跳过");
    sandbox.ADI_toggleAuto(17);
    sandbox.ADI_doDBReset();
    if (!p.points.eq(0) || !p.a.buyables[11].eq(0)) fails.push("关闭 QoL「DB 不重置」后 DB 重置应照常");

    p.cc.challenges = {}; p.auto.owned = {}; p.auto.enabled = {};
    p.cc.challenges[13] = 1;
    if (!sandbox.ADI_autoOwned(18) || !sandbox.ADI_autoActive(18)) fails.push("完成 CC3 应解锁 QoL「TB 不重置」");
    p.points = new Decimal("1e50"); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doTBReset();
    if (!p.points.eq("1e50") || !p.a.buyables[11].eq(5)) fails.push("QoL「TB 不重置」开启时 TB 重置应完全跳过");

    p.cc.challenges = {}; p.auto.owned = {}; p.auto.enabled = {};
    p.cc.challenges[21] = 1;
    if (!sandbox.ADI_autoOwned(19) || !sandbox.ADI_autoActive(19)) fails.push("完成 CC4 应解锁 QoL「G 不重置」");
    p.points = new Decimal("1e50"); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doGalaxyReset();
    if (!p.points.eq("1e50") || !p.a.buyables[11].eq(5)) fails.push("QoL「G 不重置」开启时星系重置应完全跳过");

    p.ch.challenges = snapCh; p.cc.challenges = snapCc; p.auto.owned = snapOwned; p.auto.enabled = snapEnabled;
  }

  p.ng.points = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);

  resetDims();
  p.pu.upgrades = [];
  p.maxPoints = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  resetDims();
  p.a.dsMult = new Decimal(1);
  p.a.dsCount = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  // ⑯ 无限维度 ID1–ID8（数值照旧版 v0.1.20，写法按新版四类口径）
  p.rep.points = new Decimal(0);   // 数量下限 1 → repMult = (lg11)^3，下面期望乘该因子
  const repFactor = sandbox.ADI_repMult();
  const ID_TABLE = [
    { mult: 15, start: "1e8",   base: "1e3",  scale: 4 },
    { mult: 20, start: "1e11",  base: "2e4",  scale: 10 },
    { mult: 25, start: "1e16",  base: "1e6",  scale: 30 },
    { mult: 30, start: "1e25",  base: "1e8",  scale: 100 },
    { mult: 35, start: "1e40",  base: "3e12", scale: 400 },
    { mult: 40, start: "1e100", base: "1e16", scale: "2.5e3" },
    { mult: 45, start: "1e150", base: "1e24", scale: "4e4" },
    { mult: 50, start: "1e240", base: "1e30", scale: "1e6" },
  ];
  for (let i = 1; i <= 8; i++) {
    const t = ID_TABLE[i - 1];
    const id = 20 + i;
    p.inf.buyables[id] = new Decimal(0);
    if (!sandbox["ADI_ID" + i + "cost"]().eq(t.start)) fails.push("ID" + i + " 首价应为 " + t.start);
    if (!sandbox["ADI_ID" + i + "mult"]().eq(1)) fails.push("ID" + i + " 零级倍率应为 1");
    p.inf.buyables[id] = new Decimal(1);
    const idExpect = new Decimal(t.start).times(new Decimal(t.base)).times(new Decimal(t.scale).pow(new Decimal(1).div(7).pow(2)));
    const idGot = sandbox["ADI_ID" + i + "cost"]();
    if (!idGot.sub(idExpect).abs().lt(idExpect.times(1e-12))) {
      fails.push("ID" + i + " pcs=1 价格应为 " + idExpect.toString() + "，实为 " + idGot.toString());
    }
    if (!sandbox["ADI_ID" + i + "mult"]().eq(t.mult)) fails.push("ID" + i + " 一级倍率应为 " + t.mult);
    p.inf.buyables[id] = new Decimal(0);
  }
  if (!sandbox.ADI_idCost(3).eq(sandbox.ADI_ID3cost())) fails.push("ADI_idCost(3) 应转发 ID3cost");
  if (!sandbox.ADI_idMult(6).eq(sandbox.ADI_ID6mult().times(repFactor))) fails.push("ADI_idMult(6) 应转发 ID6mult 并乘 Rep 因子");

  // PU0.1 对 ID 生效：完整复刻 AD 两项 —— (1+0.25×该ID effpcs)^2 × (1+0.1×8个ID effpcs总和)
  if (!sandbox.ADI_pu11IdMult(1).eq(1)) fails.push("没买 PU0.1 时 ID 不该吃倍率");
  p.pu.upgrades = [11];
  p.inf.buyables[21] = new Decimal(3);
  p.inf.buyables[22] = new Decimal(0);
  if (!sandbox.ADI_idTotalEffPcs().eq(3)) fails.push("8个ID 总有效数应为 3，实为 " + sandbox.ADI_idTotalEffPcs().toString());
  const idPu11a = new Decimal(1.75).pow(2).times(new Decimal(1.3));   // 3.98125
  if (!sandbox.ADI_pu11IdMult(1).sub(idPu11a).abs().lt(1e-9)) fails.push("PU0.1 ID1 倍率应为 " + idPu11a.toString() + "，实为 " + sandbox.ADI_pu11IdMult(1).toString());
  if (!sandbox.ADI_pu11IdMult(2).sub(new Decimal(1.3)).abs().lt(1e-9)) fails.push("PU0.1 ID2 应只吃全体那项 ×1.3");
  const id1Full = new Decimal(15).pow(3).times(repFactor).times(idPu11a);
  if (!sandbox.ADI_idMult(1).sub(id1Full).abs().lt(1e-9)) fails.push("ID1 倍率应含 PU0.1 两项");
  p.inf.buyables[21] = new Decimal(0);
  p.pu.upgrades = [];

  // 购买：花 IP、价格次数 +1、数量 +1
  p.inf.points = new Decimal("1e10");
  const ipBeforeBuy = sandbox.ADI_infPoints();
  const id1Cost = sandbox.ADI_ID1cost();
  if (!sandbox.ADI_buyId(1)) fails.push("IP 充足时应能买 ID1");
  if (!p.inf.buyables[21].eq(1)) fails.push("买 ID1 后 pcs 应为 1，实为 " + p.inf.buyables[21].toString());
  if (!sandbox.ADI_idAmt(1).eq(1)) fails.push("买 ID1 后 amt 应为 1，实为 " + sandbox.ADI_idAmt(1).toString());
  if (!p.inf.points.eq(ipBeforeBuy.sub(id1Cost))) fails.push("买 ID1 应扣 IP = " + id1Cost.toString());

  // IP > 1e1000 后买 ID 不消耗 IP（等于门槛仍扣）
  p.inf.points = new Decimal("1e1000");
  if (sandbox.ADI_idFreeBuy()) fails.push("IP 等于门槛时不该免费买 ID");
  p.inf.points = new Decimal("1e1001");
  if (!sandbox.ADI_idFreeBuy()) fails.push("IP 超过门槛后应免费买 ID");
  const ipBeforeFree = sandbox.ADI_infPoints();
  const pcsBeforeFree = sandbox.ADI_pcs("inf", 21);
  if (!sandbox.layers.inf.buyables[21].canAfford()) fails.push("IP 免费模式下 ID1 按钮应可买");
  if (!sandbox.ADI_buyId(1)) fails.push("IP 免费模式下应能买 ID1");
  if (!sandbox.ADI_pcs("inf", 21).eq(pcsBeforeFree.add(1))) fails.push("IP 免费模式下买 ID1 应加一级");
  if (!sandbox.ADI_infPoints().eq(ipBeforeFree)) fails.push("IP 免费模式下买 ID1 不该扣 IP");

  // 里程碑锁存：a 层 / inf 层 done() 读标记，达成一次后数值回落不失效，只在更高层重置时清
  if (sandbox.layers.a.milestones[11].done() !== sandbox.ADI_amFreeBuy()) fails.push("a 层免费里程碑 done 应与 ADI_amFreeBuy 一致");
  if (sandbox.layers.inf.milestones[11].done() !== sandbox.ADI_idFreeBuy()) fails.push("inf 层免费里程碑 done 应与 ADI_idFreeBuy 一致");
  p.adiAmFree = false; p.adiIdFree = false;
  p.points = new Decimal("1e309"); p.inf.points = new Decimal("1e1001");
  sandbox.ADI_checkLatchMilestones();   // 锁存由每 tick 的检查写入，getter 只读
  if (!p.adiAmFree || !p.adiIdFree) fails.push("里程碑达成后应锁存根字段标记");
  // 数值回落后仍生效（本层重置不清除）
  p.points = new Decimal(0); p.inf.points = new Decimal(0);
  if (!sandbox.ADI_amFreeBuy()) fails.push("AM 回落后免费效果应因锁存标记保持");
  if (!sandbox.ADI_idFreeBuy()) fails.push("IP 回落后免费效果应因锁存标记保持");
  if (!sandbox.layers.a.milestones[11].done() || !sandbox.layers.inf.milestones[11].done()) fails.push("数值回落后里程碑 done 应保持已达成");
  // 更高层重置清标记的断言放在文件末尾（避免污染后续测试状态）
  p.adiAmFree = false; p.adiIdFree = false;
  p.inf.points = new Decimal(0);

  // 链式生产：ID8→…→ID2→ID1→power；不吃 Tickspeed
  for (let i = 1; i <= 8; i++) { p.inf.buyables[20 + i] = new Decimal(0); p.inf["idAmt" + i] = new Decimal(0); }
  p.inf.power = new Decimal(0);
  p.a.buyables[31] = new Decimal(5);              // Tickspeed 有值，ID 产量仍不吃 Tickspeed
  p.inf["idAmt2"] = new Decimal(10);
  sandbox.ADI_idProduce(2);                       // diff = 2s
  const id2Gain = new Decimal(10).times(2).times(repFactor);   // 产量 = amt × IDMult（含 Rep 因子）
  if (!sandbox.ADI_idAmt(1).sub(id2Gain).abs().lt(1e-6)) {
    fails.push("ID2 产 ID1 应为 " + id2Gain.toString() + "，实为 " + sandbox.ADI_idAmt(1).toString());
  }
  if (!sandbox.ADI_infPower().eq(0)) fails.push("ID1 起始量为 0 时 power 不该增加（同 tick 不连锁）");
  p.inf["idAmt1"] = new Decimal(4);
  p.inf["idAmt2"] = new Decimal(0);
  sandbox.ADI_idProduce(1);
  const expectedPower = new Decimal(4).times(repFactor);
  if (!sandbox.ADI_infPower().sub(expectedPower).abs().lt(1e-6)) {
    fails.push("ID1 产 power 应为 4×Rep 因子，实为 " + sandbox.ADI_infPower().toString());
  }

  // ⑰ 复制品 Rep（数值照旧版 v0.1.20；新版口径 effPcs = costPcs = pcs）
  p.rep.points = new Decimal(1);
  p.rep.timer = 0;
  p.rep.buyables[11] = new Decimal(0);
  p.rep.buyables[12] = new Decimal(0);
  if (!sandbox.ADI_repAmt().eq(1)) fails.push("复制品初值应为 1");
  if (!sandbox.ADI_repCost(11).eq(new Decimal(10).pow(70))) fails.push("RepU1 首价应为 10^70");
  if (!sandbox.ADI_repCost(12).eq(new Decimal(10).pow(70))) fails.push("RepU2 首价应为 10^70");
  p.rep.buyables[11] = new Decimal(1);
  p.rep.buyables[12] = new Decimal(1);
  const rc11 = new Decimal(10).pow(new Decimal(70).add(10).add(new Decimal(1).div(7).pow(2)));
  const rc12 = new Decimal(10).pow(new Decimal(70).add(5).add(new Decimal(0.2).times(new Decimal(1).div(7).pow(1.5))));
  if (!sandbox.ADI_repCost(11).sub(rc11).abs().lt(rc11.times(1e-12))) fails.push("RepU1 pcs=1 价格应为 " + rc11.toString());
  if (!sandbox.ADI_repCost(12).sub(rc12).abs().lt(rc12.times(1e-12))) fails.push("RepU2 pcs=1 价格应为 " + rc12.toString());
  // 间隔：1.2 × (1+0.01×lg2^0.5) × 2^(lg2/600) × 0.9^1；能力 = 1.015
  p.rep.points = new Decimal(2);
  const repLr = new Decimal(2).log10();
  const repIv = new Decimal(1.2).times(new Decimal(1).add(repLr.pow(0.5).times(0.01)))
    .times(new Decimal(2).pow(repLr.div(600))).times(new Decimal(0.9));
  if (!sandbox.ADI_repInterval().sub(repIv).abs().lt(repIv.times(1e-12))) fails.push("Rep 间隔公式不符，实为 " + sandbox.ADI_repInterval().toString());
  if (!sandbox.ADI_repPower().sub(1.015).abs().lt(1e-12)) fails.push("Rep 能力应为 1.015，实为 " + sandbox.ADI_repPower().toString());
  p.rep.points = new Decimal(1);
  // Rep 倍率接进 ID：ID6 一级 40 × (lg(10+1))^3（YG 2026-11-28 改；此时 Rep=1）
  const repMult = new Decimal(11).log10().pow(3);
  if (!sandbox.ADI_repMult().sub(repMult).abs().lt(repMult.times(1e-12))) fails.push("Rep 倍率应为 (lg11)^3");
  p.inf.buyables[26] = new Decimal(1);
  if (!sandbox.ADI_idMult(6).sub(new Decimal(40).times(repMult)).abs().lt(1e-9)) fails.push("ID6 倍率应乘 Rep 因子");
  p.inf.buyables[26] = new Decimal(0);
  // tick：能力 2.5（pcs12=100 ×1.5%），跑一个间隔秒 → 数量 1 × 2.5
  p.rep.buyables[11] = new Decimal(0);
  p.rep.buyables[12] = new Decimal(100);
  p.rep.timer = 0;
  sandbox.ADI_repTick(sandbox.ADI_repInterval().toNumber());
  if (!sandbox.ADI_repAmt().sub(2.5).abs().lt(1e-9)) fails.push("Rep tick 后数量应为 2.5，实为 " + sandbox.ADI_repAmt().toString());
  // 购买：花 IP、pcs +1
  p.inf.points = new Decimal("1e80");
  const repIpBefore = sandbox.ADI_infPoints();
  if (!sandbox.ADI_buyRep(11)) fails.push("IP 充足时应能买 RepU1");
  if (!p.rep.buyables[11].eq(1)) fails.push("买 RepU1 后 pcs 应为 1");
  if (!sandbox.ADI_infPoints().eq(repIpBefore.sub(new Decimal(10).pow(70)))) fails.push("买 RepU1 应扣 10^70 IP");
  // 无限重置：清数量与计时，等级保留
  // 先把 IP 降回小值：1e60 + 个位数收益会被 Decimal 精度吞掉，后面「IP 应增加」的断言会假失败
  p.inf.points = new Decimal(0);
  p.rep.timer = 3;
  p.points = new Decimal("1.79e308");
  sandbox.ADI_doInfReset();
  if (!sandbox.ADI_repAmt().eq(1)) fails.push("无限重置后复制品数量下限应为 1");
  if (p.rep.timer !== 0) fails.push("无限重置应清复制品计时");
  if (!p.rep.buyables[11].eq(1) || !p.rep.buyables[12].eq(100)) fails.push("无限重置应保留复制品升级等级");
  p.rep.buyables[11] = new Decimal(0);
  p.rep.buyables[12] = new Decimal(0);
  p.rep.points = new Decimal(0);

  // powerMult = max(1,power)^2.5，且乘进 AD 倍率
  p.inf.power = new Decimal(0);
  if (!sandbox.ADI_powerMult().eq(1)) fails.push("power=0 时 powerMult 应为 1");
  const multNoPower = sandbox.ADI_A1Dmult();
  p.inf.power = new Decimal(10);
  const pm10 = new Decimal(10).pow(2.5);
  if (!sandbox.ADI_powerMult().sub(pm10).abs().lt(pm10.times(1e-12))) fails.push("power=10 时 powerMult 应为 10^2.5，实为 " + sandbox.ADI_powerMult().toString());
  const multWithPower = sandbox.ADI_A1Dmult();
  if (!multWithPower.sub(multNoPower.times(pm10)).abs().lt(multNoPower.times(pm10).times(1e-12))) {
    fails.push("A1Dmult 应乘上 powerMult（×" + pm10.toString() + "）");
  }

  // 无限重置：ID 等级保留、数量回到价格次数、power 清零、IP 入账
  p.inf.buyables[21] = new Decimal(3);
  p.inf.buyables[22] = new Decimal(2);
  p.inf["idAmt1"] = new Decimal(99);
  p.inf["idAmt2"] = new Decimal(50);
  p.inf.power = new Decimal(1e6);
  p.points = new Decimal("1.79e308");
  const ipBeforeReset = sandbox.ADI_infPoints();
  sandbox.ADI_doInfReset();
  if (!p.inf.buyables[21].eq(3) || !p.inf.buyables[22].eq(2)) fails.push("无限重置不该清 ID 等级");
  if (!sandbox.ADI_idAmt(1).eq(3) || !sandbox.ADI_idAmt(2).eq(2)) fails.push("无限重置后 ID 数量应回到价格次数");
  if (!sandbox.ADI_infPower().eq(0)) fails.push("无限重置应清 Infinity Power");
  if (!sandbox.ADI_infPoints().gt(ipBeforeReset)) fails.push("无限重置应增加 IP");
  for (let i = 1; i <= 8; i++) { p.inf.buyables[20 + i] = new Decimal(0); p.inf["idAmt" + i] = new Decimal(0); }
  p.inf.power = new Decimal(0);
  p.inf.points = new Decimal(0);

  // ⑰ 无限升级 IPB1.1–1.3（效果 / 价格 / 购买 / 三处接入）
  for (let id = 11; id <= 13; id++) p.inf.buyables[id] = new Decimal(0);
  if (!sandbox.ADI_ipbEffect(1).eq(1) || !sandbox.ADI_ipbEffect(2).eq(1) || !sandbox.ADI_ipbEffect(3).eq(1)) {
    fails.push("IPB 零级效果都应为 1");
  }
  if (!sandbox.ADI_ipbCost(1).eq(6) || !sandbox.ADI_ipbCost(2).eq(1) || !sandbox.ADI_ipbCost(3).eq(1)) {
    fails.push("IPB 首价应为 6 / 1 / 1（IPB1.1 = 6^(1+0) = 6），实为 " + sandbox.ADI_ipbCost(1).toString());
  }
  p.inf.buyables[11] = new Decimal(1);
  p.inf.buyables[12] = new Decimal(1);
  p.inf.buyables[13] = new Decimal(1);
  if (!sandbox.ADI_ipbEffect(1).sub(1.2).abs().lt(1e-9)) fails.push("IPB1.1 一级效果应为 1+0.2=1.2，实为 " + sandbox.ADI_ipbEffect(1).toString());
  if (!sandbox.ADI_ipbEffect(2).sub(1.15).abs().lt(1e-9)) fails.push("IPB1.2 一级效果应为 1+0.15=1.15，实为 " + sandbox.ADI_ipbEffect(2).toString());
  if (!sandbox.ADI_ipbEffect(3).eq(2)) fails.push("IPB1.3 一级效果应为 2，实为 " + sandbox.ADI_ipbEffect(3).toString());
  if (!sandbox.ADI_ipbCost(1).sub(36).abs().lt(1e-9)) fails.push("IPB1.1 pcs=1 价格应为 6^2=36");
  if (!sandbox.ADI_ipbCost(2).sub(10).abs().lt(1e-9)) fails.push("IPB1.2 pcs=1 价格应为 10^1=10");
  if (!sandbox.ADI_ipbCost(3).sub(16).abs().lt(1e-9)) fails.push("IPB1.3 pcs=1 价格应为 16^1=16");

  // 接入：IPB1.1 抬 DBMult 底数（DB 次数 1 → 3×1.2=3.6）
  p.pu.upgrades = [];
  p.inf.power = new Decimal(0);
  p.a.buyables[32] = new Decimal(1);
  if (!sandbox.ADI_dbMult().sub(3.6).abs().lt(1e-9)) {
    fails.push("IPB1.1 接入后 DBMult 应为 3×1.2=3.6，实为 " + sandbox.ADI_dbMult().toString());
  }
  // 接入：IPB1.2 抬 ADMult 底数（A1D 次数 1、DB=0、PU 空、power=0 → 2.125×1.1）
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[11] = new Decimal(1);
  const ipb12Expect = new Decimal("2.125").times(1.15);
  if (!sandbox.ADI_A1Dmult().sub(ipb12Expect).abs().lt(1e-9)) {
    fails.push("IPB1.2 接入后 A1Dmult 应为 " + ipb12Expect.toString() + "，实为 " + sandbox.ADI_A1Dmult().toString());
  }
  // 接入：IPB1.3 抬 IP gain（AM=1e300、NG=0、IPB13=1 → 10×2=20）
  p.points = new Decimal("1e300");
  p.ng.points = new Decimal(0);
  if (!sandbox.ADI_infGain().sub(20).abs().lt(1e-9)) {
    fails.push("IPB1.3 接入后 IP gain 应为 20，实为 " + sandbox.ADI_infGain().toString());
  }

  // IPB1.4：NG2 解锁；IP gain ×lg(100+Inf Power)^(1+0.25×effPcs)
  const ipb14NgSnap = p.ng.points, ipb14PowSnap = p.inf.power, ipb14ChSnap = p.cc.activeChallenge;
  if (!sandbox.ADI_ipbEffect(4).eq(1)) fails.push("IPB1.4 在 NG2 前应不生效");
  p.ng.points = new Decimal(2);
  p.inf.power = new Decimal(900);
  p.inf.buyables[14] = new Decimal(0);
  if (!sandbox.ADI_ipbCost(4).eq(new Decimal("1e110"))) fails.push("IPB1.4 首价应为 1e110");
  const ipb14Eff0 = sandbox.ADI_ipbEffect(4);
  const ipWith14_0 = sandbox.ADI_infGain();
  p.inf.buyables[14] = new Decimal(1);
  const ipb14Nerf = new Decimal(1).add(p.ng.points.times(0.025));   // NG2 的 Nerf2.1
  const ipb14CostPcs = new Decimal(1).times(ipb14Nerf);   // Nerf2.1：costPcs ×1.05
  const ipb14Want = new Decimal(3).pow(new Decimal(0.5).div(ipb14Nerf));
  if (!sandbox.ADI_ipbEffect(4).sub(ipb14Want).abs().div(ipb14Want).lt(1e-9)) fails.push("IPB1.4 一级效果应为 lg(1000)^(0.5×effPcs)");
  const ipb14CostWant = new Decimal("1e110").times(new Decimal("1e5").pow(ipb14CostPcs))
    .times(new Decimal(4).pow(ipb14CostPcs.pow(1.25)));
  if (!sandbox.ADI_ipbCost(4).sub(ipb14CostWant).abs().div(ipb14CostWant).lt(1e-9)) fails.push("IPB1.4 pcs=1 价格不符");
  if (!sandbox.ADI_infGain().sub(ipWith14_0.times(sandbox.ADI_ipbEffect(4).div(ipb14Eff0))).abs().div(ipWith14_0).lt(1e-9)) fails.push("IPB1.4 应乘进 IP gain");
  p.cc.activeChallenge = 22;
  if (!sandbox.ADI_effPcs("inf", 14).eq(new Decimal(0.25).div(ipb14Nerf))) fails.push("CC5C：IPB1.4 effPcs 应 ×0.25");
  p.cc.activeChallenge = ipb14ChSnap;
  p.inf.buyables[14] = new Decimal(0);
  p.ng.points = ipb14NgSnap; p.inf.power = ipb14PowSnap;

  // 购买：花 IP、价格次数 +1
  for (let id = 11; id <= 13; id++) p.inf.buyables[id] = new Decimal(0);
  p.inf.points = new Decimal(1000);
  const ipBeforeIpb = sandbox.ADI_infPoints();
  if (!sandbox.ADI_buyIpb(1)) fails.push("IP 充足时应能买 IPB1.1");
  if (!p.inf.buyables[11].eq(1)) fails.push("买 IPB1.1 后次数应为 1");
  if (!p.inf.points.eq(ipBeforeIpb.sub(6))) fails.push("买 IPB1.1（首价 6）应扣 6 IP");
  for (let id = 11; id <= 13; id++) p.inf.buyables[id] = new Decimal(0);
  p.inf.points = new Decimal(0);
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.points = new Decimal(0);

  // ⑱ 无限升级 IU1.1–3.3（固定价格、一次性买断；无限次数 + 九处接入）
  const iuClear = () => { p.inf.upgrades = []; };
  iuClear();
  if (!sandbox.ADI_iu11Effect().eq(1) || !sandbox.ADI_iu12Effect().eq(1) ||
      !sandbox.ADI_iu13TBExtra().eq(0) || !sandbox.ADI_iu21Effect().eq(0) ||
      !sandbox.ADI_iu22Effect().eq(1) || !sandbox.ADI_iu23Effect().eq(1) ||
      !sandbox.ADI_iu31Effect().eq(0) || !sandbox.ADI_iu32Effect().eq(0) ||
      !sandbox.ADI_iu33Effect().eq(0)) {
    fails.push("IU 未购买时应全部为中性值（乘=1、加=0）");
  }
  // 夹具：游玩 10 分钟 / 无限 2 次 / IP 1e4 / AM=0 / 已完成 1 个挑战
  p.timePlayed = 600;
  p.inf.times = new Decimal(2);
  p.inf.points = new Decimal("1e4");
  p.points = new Decimal(0);
  p.ch.challenges = { 11: 1 };
  p.inf.upgrades = [11, 12, 13, 21, 22, 23, 31, 32, 33];
  const iu11E = new Decimal(50).log10().pow(2);   // 10 分钟 → (log10(10+4×10))^2
  const iu12E = new Decimal(1).div(new Decimal(1).add(p.inf.points));  // 1/(1+IP)
  const iu21E = new Decimal(3).log10().times(2);
  const iu23E = new Decimal("1e4").pow(0.1).times(new Decimal(10100).log10().pow(2));
  if (!sandbox.ADI_iu11Effect().sub(iu11E).abs().lt(1e-9)) fails.push("IU1.1 效果应为 (log10 50)^2，实为 " + sandbox.ADI_iu11Effect().toString());
  if (!sandbox.ADI_iu12Effect().sub(iu12E).abs().lt(1e-9)) fails.push("IU1.2 效果应为 1/(1+IP)，实为 " + sandbox.ADI_iu12Effect().toString());
  if (!sandbox.ADI_iu13TBExtra().eq(2)) fails.push("IU1.3 加成应为 +2");
  if (!sandbox.ADI_iu21Effect().sub(iu21E).abs().lt(1e-9)) fails.push("IU2.1 效果应为 2×log10(3)，实为 " + sandbox.ADI_iu21Effect().toString());
  if (!sandbox.ADI_iu22Effect().eq(2)) fails.push("IU2.2 效果应为 2^1=2，实为 " + sandbox.ADI_iu22Effect().toString());
  if (!sandbox.ADI_iu23Effect().sub(iu23E).abs().lt(1e-9)) fails.push("IU2.3 效果应为 " + iu23E.toString());
  const iu31E = new Decimal(8).times(sandbox.ADI_effPcs("a", 33));   // 8 × 星系有效数量
  if (!sandbox.ADI_iu31Effect().sub(iu31E).abs().lt(1e-9)) fails.push("IU3.1 效果应为 8×星系有效数量，实为 " + sandbox.ADI_iu31Effect().toString());
  const iu32E = new Decimal(0.4).times(new Decimal(10010).log10().pow(0.4));   // IP=1e4 → log10(10+1e4)=log10(10010) → 0.4×^0.4
  if (!sandbox.ADI_iu32Effect().sub(iu32E).abs().lt(1e-9)) fails.push("IU3.2 效果应为 0.4×(log10(10+IP))^0.4，实为 " + sandbox.ADI_iu32Effect().toString());
  if (!sandbox.ADI_iu33Effect().sub(0.01).abs().lt(1e-9)) fails.push("IU3.3 每秒次数应为 0.01");

  // 九处接入：effPcs / ADcost / ADMult / TB 系数 / Tkspd / Tkspd 价格 / DB·TB·G Startcost
  p.a.buyables[11] = new Decimal(5);
  if (!sandbox.ADI_effPcs("a", 11).sub(new Decimal(5).add(iu21E)).abs().lt(1e-9)) {
    fails.push("IU2.1 应让 A1D 的 effPcs = 5 + log10(3)");
  }
  if (!sandbox.ADI_effPcs("inf", 21).eq(sandbox.ADI_pcs("inf", 21))) {
    fails.push("IU2.1 不该改 inf 层的 buyable effPcs");
  }
  p.ng.points = new Decimal(0);   // Nerf1.1 未生效，A1D 价格只吃 IU1.2
  const ad1WithIu = sandbox.ADI_A1Dcost();
  iuClear();
  const ad1NoIu = sandbox.ADI_A1Dcost();
  if (!ad1WithIu.sub(ad1NoIu.times(iu12E)).abs().lt(ad1NoIu.times(1e-12))) {
    fails.push("IU1.2 应让 A1D 价格 × 1/(1+IP)");
  }
  // 只买 IU1.1 / IU2.3：排除 IU2.1 对 effPcs 的改变（上面已单独验证），使 A1Dmult 的比值恰好等于这两个效果
  p.inf.upgrades = [11, 23];
  p.inf.power = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.pu.upgrades = [];
  const a1WithIu = sandbox.ADI_A1Dmult();
  iuClear();
  const a1NoIu = sandbox.ADI_A1Dmult();
  const iuMultExpect = iu11E.times(iu23E);
  if (!a1WithIu.sub(a1NoIu.times(iuMultExpect)).abs().lt(a1NoIu.times(1e-12))) {
    fails.push("IU1.1 + IU2.3 应让 A1Dmult × (log10 50)^2 × IP^0.1×(log10(10100))^2");
  }
  p.inf.upgrades = [13];
  p.a.buyables[34] = new Decimal(2);
  if (!sandbox.ADI_tbEff1().eq(12)) fails.push("IU1.3 接入后 TB 第一效果应为 (4+2)×2=12，实为 " + sandbox.ADI_tbEff1().toString());
  p.inf.upgrades = [22];
  if (!sandbox.ADI_tsMult().sub(sandbox.ADI_tsUpgEffect().pow(sandbox.ADI_tsEffPcs()).times(2)).abs().lt(1e-9)) {
    fails.push("IU2.2 应让 Tkspd × 2^(完成挑战数)");
  }
  p.inf.upgrades = [31];
  // IU3.1 加进 Ts 有效数量（+8×星系有效数量），不改价格
  p.a.buyables[33] = new Decimal(2);
  const tsPcsIu = sandbox.ADI_tsEffPcs();
  const tsCostIu = sandbox.ADI_tsCost();
  iuClear();
  const tsPcsPlain = sandbox.ADI_tsEffPcs();
  const tsCostPlain = sandbox.ADI_tsCost();
  if (!tsPcsIu.sub(tsPcsPlain.add(new Decimal(8).times(2))).abs().lt(1e-9)) {
    fails.push("IU3.1 应让 Ts 有效数量 +8×星系有效数量，实为 " + tsPcsIu.minus(tsPcsPlain).toString());
  }
  if (!tsCostIu.eq(tsCostPlain)) {
    fails.push("IU3.1 不该改 Tkspd 价格");
  }
  p.inf.upgrades = [32];
  // IU3.2 加进 DB/TB/G 的 effPcs（+iu32E），不改价格；先设三维 pcs=1 便于比较
  p.a.buyables[32] = new Decimal(1);
  p.a.buyables[33] = new Decimal(1);
  p.a.buyables[34] = new Decimal(1);
  const effDbIu = sandbox.ADI_effPcs("a", 32), effTbIu = sandbox.ADI_effPcs("a", 34), effGIu = sandbox.ADI_effPcs("a", 33);
  const dbIu = sandbox.ADI_dbCost(), tbIu = sandbox.ADI_tbCost(), gIu = sandbox.ADI_gCost();
  iuClear();
  if (!effDbIu.sub(new Decimal(1).add(iu32E)).abs().lt(1e-9) ||
      !effTbIu.sub(new Decimal(1).add(iu32E)).abs().lt(1e-9) ||
      !effGIu.sub(new Decimal(1).add(iu32E)).abs().lt(1e-9)) {
    fails.push("IU3.2 应让 DB/TB/G 的 effPcs +0.4×(log10(10+IP))^0.4");
  }
  if (!dbIu.eq(sandbox.ADI_dbCost()) || !tbIu.eq(sandbox.ADI_tbCost()) || !gIu.eq(sandbox.ADI_gCost())) {
    fails.push("IU3.2 不该改 DB/TB/G 的价格");
  }

  // 无限次数：重置 +1；IU3.3 每 tick 自动 +0.01
  p.inf.upgrades = [];
  p.inf.times = new Decimal(5);
  p.points = new Decimal("1.79e308");
  sandbox.ADI_doInfReset();
  if (!p.inf.times.eq(6)) fails.push("无限重置后次数应为 6，实为 " + p.inf.times.toString());
  p.inf.upgrades = [33];
  p.inf.times = new Decimal(10);
  sandbox.layers.inf.update(1);
  if (!p.inf.times.sub(10.01).abs().lt(1e-9)) fails.push("IU3.3 每秒应自动 +0.01 次，实为 " + p.inf.times.toString());

  // 清理夹具
  iuClear();
  p.inf.times = new Decimal(0);
  p.inf.points = new Decimal(0);
  // ⑱ 普通挑战 C1–C13（CnC 进行中 / CnB 完成奖励）
  const CH_IDS = [11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43, 51];
  if (sandbox.ADI_chId(13) !== 51 || sandbox.ADI_chNum(51) !== 13 || sandbox.ADI_chId(12) !== 43) fails.push("挑战 id 表错位，c12=43 / c13=51");
  if (!sandbox.ADI_chGoal().eq(new Decimal("1.79e308"))) fails.push("挑战目标应为 1.79e308");
  if (!sandbox.layers.ch.challenges || Object.keys(sandbox.layers.ch.challenges).length !== 13) fails.push("ch 层应有 13 个挑战卡");
  // EC12/EC13 已删：ec 层应只有 11 张卡，id 43/51 不存在
  if (!sandbox.layers.ec.challenges || Object.keys(sandbox.layers.ec.challenges).length !== 11) fails.push("ec 层应有 11 张挑战卡（EC12/13 已删）");
  if (sandbox.ADI_ecDoneCount() !== 0 || sandbox.ADI_ecId(12) !== undefined || sandbox.ADI_ecId(13) !== undefined) fails.push("EC12/EC13 不该还有 id 映射");

  // 复位到干净状态
  p.ch.challenges = {};
  for (const cid of CH_IDS) p.ch.challenges[cid] = 0;
  p.ch.activeChallenge = null;
  for (let i = 1; i <= 8; i++) { p.a.buyables[10 + (i <= 4 ? i : i)] = new Decimal(0); }
  for (const bid of [11,12,13,14,21,22,23,24,31,32,33,34]) p.a.buyables[bid] = new Decimal(0);
  for (let i = 1; i <= 8; i++) p.a["prod" + i] = new Decimal(0);
  p.a.dsMult = new Decimal(1);
  p.a.infTimer = 0;
  p.a.lastBuy = 0;
  p.timePlayed = 0;
  p.points = new Decimal("1e40");

  // 基准值：A1D 买 4 次 → 数量 4、效果数 4
  p.a.buyables[11] = new Decimal(4);
  const baseAmt1 = sandbox.ADI_dimAmt(1).toNumber();
  const baseEff1 = sandbox.ADI_effPcs("a", 11).toNumber();
  if (Math.abs(baseAmt1 - 4) > 1e-9 || Math.abs(baseEff1 - 4) > 1e-9) fails.push("挑战基准：A1D 数量/效果数应为 4");

  // C1C：A1D 数量 ^0.5、效果数量 ×0.5（数量也读 effPcs：4×0.5=2 → 2^0.5）
  p.ch.activeChallenge = 11;
  if (!sandbox.ADI_c(1)) fails.push("ADI_c(1) 应识别当前 c1");
  if (Math.abs(sandbox.ADI_dimAmt(1).toNumber() - Math.pow(2, 0.5)) > 1e-9) fails.push("C1C：A1D 数量应 (4×0.5)^0.5");
  if (Math.abs(sandbox.ADI_effPcs("a", 11).toNumber() - 2) > 1e-9) fails.push("C1C：A1D 效果数应 4×0.5=2");
  p.ch.activeChallenge = null;

  // C5C：价格 costPcs ×1.25（A1D pcs=4 → 5）
  p.ch.activeChallenge = 22;
  if (Math.abs(sandbox.ADI_costPcs("a", 11).toNumber() - 5) > 1e-9) fails.push("C5C：costPcs 应 4×1.25=5");
  p.ch.activeChallenge = null;

  // C10C：DB 效果失效，AD 价格 ÷ DBMult^2
  const dbSavedC10 = p.a.buyables[32];
  p.a.buyables[32] = new Decimal(2);
  p.ch.activeChallenge = 41;
  const c10Div = sandbox.ADI_dbMult().pow(2);
  if (!sandbox.ADI_ch10CostDiv(1).sub(c10Div).abs().lt(1e-9)) fails.push("C10C：除子应为 DBMult²");
  const c10Cost = sandbox.ADI_A1Dcost();
  p.ch.activeChallenge = null;
  const normalCost10 = sandbox.ADI_A1Dcost();
  if (!c10Cost.times(c10Div).sub(normalCost10).abs().lt(normalCost10.times(1e-9))) fails.push("C10C：AD 价格应 ÷ DBMult²");
  p.a.buyables[32] = dbSavedC10;

  // C7C：奇数维度数量 ^0.75、效果数量 ×0.5（数量也读 effPcs：A3D pcs=4 → amt (4×0.5)^0.75、eff 2）
  p.a.buyables[13] = new Decimal(4);
  p.ch.activeChallenge = 31;
  if (Math.abs(sandbox.ADI_effPcs("a", 13).toNumber() - 2) > 1e-9) fails.push("C7C：A3D 效果数应 4×0.5=2");
  if (Math.abs(sandbox.ADI_dimAmt(3).toNumber() - Math.pow(2, 0.75)) > 1e-9) fails.push("C7C：A3D 数量应 (4×0.5)^0.75");
  p.ch.activeChallenge = null;
  p.a.buyables[13] = new Decimal(0);

  // C2C：AD 倍率 ÷3^序号（用 ADI_ch2Curse 直接验乘数）
  p.ch.activeChallenge = 12;
  if (!sandbox.ADI_ch2Curse(3).sub(27).abs().lt(1e-9)) fails.push("C2C：序号 3 应 ÷3^3=27");
  p.ch.activeChallenge = null;

  // C12C：TB 第一效果 ×0、第二效果系数 −6
  p.a.buyables[34] = new Decimal(4);
  p.ch.activeChallenge = 43;
  if (!sandbox.ADI_tbEff1().eq(0)) fails.push("C12C：TB 第一效果应为 0");
  const tbEff2Curse = new Decimal(4).pow(0.75).times(4);
  if (!sandbox.ADI_tbEff2().sub(tbEff2Curse).abs().lt(1e-9)) fails.push("C12C：TB 第二效果系数应 10−6=4");
  p.ch.activeChallenge = null;

  // C9C：Tkspd 有效购买数 ×0.5
  p.a.buyables[31] = new Decimal(3);
  const tsPcsBase = sandbox.ADI_tsEffPcs().toNumber();
  p.ch.activeChallenge = 33;
  if (Math.abs(sandbox.ADI_tsEffPcs().toNumber() - tsPcsBase / 2) > 1e-9) fails.push("C9C：Ts 有效数应减半");
  p.ch.activeChallenge = null;
  p.a.buyables[31] = new Decimal(0);

  // C13C：偶数维度倍率 ×0；9 个 IU 全失效
  p.a.buyables[12] = new Decimal(2);
  const a2Before = sandbox.ADI_A2Dmult().toNumber();
  p.ch.activeChallenge = 51;
  if (!sandbox.ADI_A2Dmult().eq(0)) fails.push("C13C：A2D 倍率应为 0");
  if (a2Before <= 0) fails.push("C13C 基准：A2D 倍率应 >0");
  p.inf.upgrades = [11, 12, 13, 21, 22, 23, 31, 32, 33];
  if (!sandbox.ADI_iu11Effect().eq(1) || !sandbox.ADI_iu21Effect().eq(0)) fails.push("C13C：IU 效果应全部失效");
  // IU3.3 的 update 守卫也要走 ADI_iuOn（C13C 期间不自动加次数）
  const c13Times = p.inf.times;
  sandbox.layers.inf.update(1);
  if (!p.inf.times.eq(c13Times)) fails.push("C13C：IU3.3 不该自动加无限次数，实为 " + p.inf.times.toString());
  p.ch.activeChallenge = null;
  p.inf.upgrades = [];
  p.a.buyables[12] = new Decimal(0);

  // C1B：完成数 ≥1 → Startcost ÷4^完成数
  p.ch.challenges[11] = 1;
  if (!sandbox.ADI_ch1StartDiv().eq(4)) fails.push("C1B：完成 1 个应 Startcost ÷4");
  p.ch.challenges[11] = 0;

  // C2B：(1+DB×0.1+TB×0.25+G×1.5)^2
  p.a.buyables[32] = new Decimal(2);
  p.a.buyables[34] = new Decimal(4);
  p.a.buyables[33] = new Decimal(1);
  p.ch.challenges[12] = 1;
  const c2Expect = new Decimal(1).add(0.2).add(1).add(0.5).pow(2);
  if (!sandbox.ADI_ch2Reward().sub(c2Expect).abs().lt(1e-9)) fails.push("C2B：奖励倍率应 (1+0.2+1+0.5)^2");
  p.ch.challenges[12] = 0;

  // C3B：×(1+0.1×本次无限秒数)
  p.a.infTimer = 10;
  p.ch.challenges[13] = 1;
  if (!sandbox.ADI_ch3Reward().eq(2)) fails.push("C3B：10 秒应 ×2");
  p.ch.challenges[13] = 0;
  p.a.infTimer = 0;

  // C7B：A0D–A8D 各 log10(100+该维数量)，9 项叠乘后再 ^0.5
  p.pu.upgrades = [21];                 // 解锁 A0D
  p.a.prod0 = new Decimal(4);
  for (let i = 1; i <= 8; i++) {
    p.a.buyables[sandbox.ADI_dimBuyableId(i)] = new Decimal(i);
    p.a["prod" + i] = new Decimal(0);
  }
  p.ch.challenges[31] = 1;              // C7 完成的 id
  let c7Prod = new Decimal(1);
  for (let i = 0; i <= 8; i++) c7Prod = c7Prod.times(new Decimal(i === 0 ? 4 : i).add(100).log10());
  if (!sandbox.ADI_ch7Reward().sub(c7Prod.pow(0.5)).abs().lt(1e-9)) {
    fails.push("C7B：应为 A0D–A8D log10(100+数量) 叠乘 ^0.5，实为 " + sandbox.ADI_ch7Reward().toString());
  }
  p.ch.challenges[31] = 0;
  p.pu.upgrades = [];

  // C9B：Tkspd MultpP +0.01
  p.ch.challenges[33] = 1;
  const ch9Base = sandbox.ADI_tsUpgEffect().toNumber();
  p.ch.challenges[33] = 0;
  const ch9No = sandbox.ADI_tsUpgEffect().toNumber();
  const ch9G2 = sandbox.ADI_geffect2().toNumber();
  if (Math.abs(ch9Base - ch9No - 0.01 * ch9G2) > 1e-9) fails.push("C9B：Tkspd 底数应 +0.01（再乘星系效果）");
  p.ch.challenges[33] = 1;

  // C11B / C12B（完成奖励）
  if (!sandbox.ADI_chDone(9)) fails.push("C9B 完成判定失败");
  if (sandbox.ADI_chDone(11)) fails.push("C11B 未完成时不应生效");
  // C11B：星系第一效果系数 +0.005（底数 1+G 的 G=1 → 系数从 0.015 变 0.02）
  p.a.buyables[33] = new Decimal(1);
  const c11Off = sandbox.ADI_geffect1().toNumber();
  p.ch.challenges[42] = 1;
  const c11On = sandbox.ADI_geffect1().toNumber();
  p.ch.challenges[42] = 0;
  p.a.buyables[33] = new Decimal(0);
  if (Math.abs(c11On / c11Off - 0.02 / 0.015) > 1e-9) fails.push("C11B：星系第一效果系数应 +0.005");
  p.ch.challenges[33] = 0;

  // C13B：无限次数 = max(1, 最高DB^0.5)；被动 IP 系数 = 0.0001/(lg(1e10+gain))^2
  p.ch.challenges[51] = 1;
  p.a.peakDimBoost = new Decimal(16);
  if (!sandbox.ADI_infTimesGain().sub(4).abs().lt(1e-9)) fails.push("C13B：最高 DB 16 应给 4 次无限次数（16^0.5）");
  p.a.peakDimBoost = new Decimal(0);
  if (!sandbox.ADI_infTimesGain().eq(1)) fails.push("C13B：峰值为 0 应保底 1 次");
  // 峰值须跨 DB/G/TB 等 a 层普通重置保留（否则 C13B 永远读到 0）
  p.a.peakDimBoost = new Decimal(16);
  p.a.infTimer = 7;
  sandbox.ADI_doDBReset();
  if (!p.a.peakDimBoost.eq(16)) fails.push("C13B：DB 重置不该清 DB 峰值，实为 " + (p.a.peakDimBoost || 0).toString());
  if (p.a.infTimer !== 7) fails.push("C3B：DB 重置不该清本次无限计时，实为 " + p.a.infTimer);
  if (!sandbox.ADI_infTimesGain().sub(4).abs().lt(1e-9)) fails.push("C13B：DB 重置后峰值仍应给 4 次");
  // CC2B 下 doDBReset 早退：峰值必须在买 DB 时记录，否则 C13B 放大失效
  p.cc.challenges[12] = 1;
  p.a.peakDimBoost = new Decimal(0);
  p.a.buyables[32] = new Decimal(15);
  p.a.buyables[24] = new Decimal("1e100");   // A8D = 24
  sandbox.ADI_buyDB();
  if (!p.a.peakDimBoost.eq(16)) fails.push("C13B：CC2B 下买 DB 仍应更新峰值，实为 " + p.a.peakDimBoost.toString());
  p.cc.challenges[12] = 0;
  p.a.peakDimBoost = new Decimal(0);
  p.a.infTimer = 0;
  p.points = new Decimal("1.79e308");
  const ipGain = sandbox.ADI_infGain();
  const passiveExpect = new Decimal(0.0001).div(ipGain.add("1e10").log10().pow(2));
  if (!sandbox.ADI_ch13PassiveIPRate().sub(passiveExpect).abs().lt(passiveExpect.times(1e-9))) fails.push("C13B：被动 IP 系数不符");
  p.ch.challenges[51] = 0;

  // 进出挑战的 fullReset 不崩、不给 IP / 无限次数
  p.inf.points = new Decimal(0);
  p.inf.times = new Decimal(0);
  p.a.infTimer = 12;
  sandbox.ADI_fullReset();
  if (!p.inf.points.eq(0) || !p.inf.times.eq(0)) fails.push("挑战进出不该给 IP / 无限次数");
  if (Number(p.inf.lastDuration) !== 12) fails.push("fullReset 应先记本次时长 12s");
  if (p.a.infTimer !== 0) fails.push("fullReset 应清本次计时");

  // QoL（原自动化，层 id / 函数 / 存档字段仍为 auto）：完成挑战永久解锁开关；NG 清 ch 不清 auto；倍率奖励仍随 NG 失效
  if (layers.auto.name !== "QoL" || layers.auto.symbol !== "QoL") fails.push("auto 层显示名应为 QoL（层 id 不变）");
  if (sandbox.ADI_ngResetLayers().indexOf("auto") >= 0) fails.push("auto 层不该被 NG 重置");
  if (Object.keys(layers.auto.clickables).length !== 28) fails.push("自动化页应有 28 个开关（含 Continuum / CC5 三项 / CC2–CC4 三项）");
  p.auto.owned = {};
  p.auto.enabled = {};
  if (sandbox.ADI_autoOwned(1)) fails.push("未完成时不该已解锁自动化");
  p.ch.challenges = p.ch.challenges || {};
  p.ch.challenges[11] = 1;
  sandbox.ADI_checkAutoUnlocks();   // 补登记由每 tick 的检查做（getter 只读）
  if (!sandbox.ADI_autoOwned(1) || !sandbox.ADI_autoActive(1)) fails.push("完成 c1 应解锁并默认开启自动 A1D");
  if (!p.auto.owned.a1) fails.push("完成 c1 应写入 player.auto.owned.a1");
  sandbox.layerDataReset("ch");
  if (sandbox.ADI_chDone(1)) fails.push("NG 后挑战完成状态应清空");
  if (!sandbox.ADI_autoOwned(1) || !sandbox.ADI_autoActive(1)) fails.push("NG 后自动化解锁应永久保留");
  sandbox.ADI_toggleAuto(1);
  if (sandbox.ADI_autoActive(1) || p.auto.enabled.a1 !== 0) fails.push("自动化开关应能关闭");
  sandbox.ADI_toggleAuto(1);
  if (!sandbox.ADI_autoActive(1)) fails.push("自动化开关应能重新开启");
  p.auto.owned.ip = 1;
  p.auto.enabled.ip = 1;
  p.ch.challenges[51] = 0;
  if (sandbox.ADI_ch13PassiveIPRate().lte(0)) fails.push("被动 IP 属于自动化，解锁且开关开启即生效");
  sandbox.ADI_toggleAuto(13);
  if (!sandbox.ADI_ch13PassiveIPRate().eq(0)) fails.push("被动 IP 开关关闭后应归 0");
  sandbox.ADI_toggleAuto(13);
  // 无限次数增加才是奖励：未完成 c13 时恒 1，完成后按最高 DB ^0.5
  p.a.peakDimBoost = new Decimal(16);
  if (!sandbox.ADI_infTimesGain().eq(1)) fails.push("未完成 c13 时无限次数应恒 1");
  p.ch.challenges[51] = 1;
  if (!sandbox.ADI_infTimesGain().sub(4).abs().lt(1e-9)) fails.push("完成 c13 后无限次数应按最高 DB^0.5");
  p.ch.challenges[51] = 0;

  // 无限挑战 IC1–IC8（YG 给定数值）
  const icGoalWant = [new Decimal("1e308"), new Decimal("1e19712"), new Decimal("1e15092")];
  const icGoalGot = [sandbox.ADI_icGoal(1), sandbox.ADI_icGoal(7), sandbox.ADI_icGoal(8)];
  for (let k = 0; k < 3; k++) {
    if (!icGoalGot[k].sub(icGoalWant[k]).abs().div(icGoalWant[k]).lt(1e-9)) fails.push("IC 目标应为 1e(308n²)，IC7/IC8 已对调（第 " + k + " 项实为 " + icGoalGot[k].toString() + "）");
  }
  p.ic.challenges = {};
  p.ic.activeChallenge = null;
  p.pu.upgrades = [];
  p.a.buyables[11] = new Decimal(4);
  p.a.buyables[31] = new Decimal(3);
  p.a.buyables[32] = new Decimal(2);
  p.a.buyables[33] = new Decimal(2);
  p.inf.power = new Decimal(16);

  // IC1C：IC1 内 C1 限制同时生效（A1D 4 pcs → 数量 (4×0.5)^0.5）
  p.ic.activeChallenge = 11;
  if (Math.abs(sandbox.ADI_dimAmt(1).toNumber() - Math.pow(2, 0.5)) > 1e-9) fails.push("IC1C 应让 C1C 同时生效");
  p.ic.activeChallenge = null;

  // IC1B：条件 = IC1 已完成 且 该 ID 自动化开启（IC1 完成状态用 auto 层 i1 解锁标记，跨 NG 保留）
  const savedOwned = Object.assign({}, p.auto.owned);
  const savedEnabled = Object.assign({}, p.auto.enabled);
  const ic1Expect = sandbox.ADI_tsMult().log10().toNumber();
  // IC1 未完成（i1 未解锁）：即使自动化开着也不生效
  p.auto.owned = {}; p.auto.enabled = {};
  for (let i = 1; i <= 8; i++) { p.auto.owned["i" + i] = 1; p.auto.enabled["i" + i] = 1; }
  delete p.auto.owned.i1;
  if (Math.abs(sandbox.ADI_idMult(1).toNumber() - sandbox.ADI_idMult(2).toNumber()) > 1e-9) fails.push("IC1B：IC1 未完成时 ID1 不该吃到倍率");
  // IC1 完成（i1 解锁）：8 个 ID 只要自己的自动化开着就吃倍率
  p.auto.owned.i1 = 1;
  for (let i = 1; i <= 8; i++) {
    const on = sandbox.ADI_idMult(i).toNumber();
    p.auto.enabled["i" + i] = 0;
    const off = sandbox.ADI_idMult(i).toNumber();
    p.auto.enabled["i" + i] = 1;
    if (Math.abs(on / off - ic1Expect) > 1e-6) fails.push("IC1B：ID" + i + " 开启自动化后倍率应 ×log10(Tickspeed 效果)");
  }
  p.auto.owned = savedOwned; p.auto.enabled = savedEnabled;

  // IC2C：DB/G/TB 有效数量 ×0.25；DS 倍率 ×A1D^0.25
  const ic2DbBase = sandbox.ADI_effPcs("a", 32).toNumber();
  p.ic.activeChallenge = 12;
  if (Math.abs(sandbox.ADI_effPcs("a", 32).toNumber() / ic2DbBase - 0.25) > 1e-9) fails.push("IC2C：DB 有效数量应 ×0.25");
  const ic2DsIn = sandbox.ADI_dsMultGain().toNumber();
  p.ic.activeChallenge = null;
  const ic2DsOut = sandbox.ADI_dsMultGain().toNumber();
  if (!(ic2DsIn > ic2DsOut)) fails.push("IC2C：DS 倍率应乘 A1D^0.25");
  // IC2B：DS 不重置生产累积
  p.ic.challenges[12] = 1;
  p.a.buyables[24] = new Decimal(10);
  p.a.dsMult = new Decimal(1);
  p.a.prod1 = new Decimal(7);
  sandbox.ADI_doSacrifice();
  if (!p.a.prod1.eq(7)) fails.push("IC2B：DS 不应重置生产累积");
  p.ic.challenges[12] = 0;

  // IC3C：Ts 有效数量 ^0.75；IC3B：星系第二效果底数 +0.005
  const ic3TsBase = sandbox.ADI_tsEffPcs().toNumber();
  p.ic.activeChallenge = 13;
  if (Math.abs(sandbox.ADI_tsEffPcs().toNumber() - Math.pow(ic3TsBase, 0.75)) > 1e-6) fails.push("IC3C：Ts 有效数量应 ^0.75");
  p.ic.activeChallenge = null;
  const ic3GBase = sandbox.ADI_geffect2().toNumber();
  p.ic.challenges[13] = 1;
  const ic3GDon = sandbox.ADI_geffect2().toNumber();
  if (Math.abs(ic3GDon / ic3GBase - Math.pow(1.015 / 1.01, 2)) > 1e-9) fails.push("IC3B：星系第二效果底数应 +0.005");
  p.ic.challenges[13] = 0;

  // IC4C：ADMult^0.75；IC4B：ADMult^1.05
  const ic4Base = sandbox.ADI_A1Dmult().toNumber();
  p.ic.activeChallenge = 21;
  if (Math.abs(sandbox.ADI_A1Dmult().toNumber() - Math.pow(ic4Base, 0.75)) > 1e-6) fails.push("IC4C：ADMult 应 ^0.75");
  p.ic.activeChallenge = null;
  p.ic.challenges[21] = 1;
  if (Math.abs(sandbox.ADI_A1Dmult().toNumber() / ic4Base - Math.pow(ic4Base, 0.05)) > 1e-6) fails.push("IC4B：ADMult 应 ^1.05");
  p.ic.challenges[21] = 0;

  // EC1C：ADMultpP 底数 ^0.1（ch4Base）、Tickspeed 每级倍率底数 ^0.1（tsUpgEffect）
  // EC1B：所有 AD 的 MultpP 底数 ×(lg(挑战内最高A1D倍率))^0.2（ch4Base，随后进 ^effPcs）
  {
    const ch4Normal = sandbox.ADI_ch4Base(1).toNumber();
    const tsNormal = sandbox.ADI_tsUpgEffect().toNumber();
    p.ec.activeChallenge = 11;
    if (Math.abs(sandbox.ADI_ch4Base(1).toNumber() - Math.pow(ch4Normal, 0.1)) > 1e-9) fails.push("EC1C：ADMultpP 底数应 ^0.1");
    if (Math.abs(sandbox.ADI_tsUpgEffect().toNumber() - Math.pow(tsNormal, 0.1)) > 1e-9) fails.push("EC1C：Tickspeed 每级倍率底数应 ^0.1");
    // 峰值追踪：进挑战后由 update 记录，再退出
    sandbox.ADI_ecTrackPeak();
    const peak = sandbox.ADI_ec1Peak().toNumber();
    if (peak < 1) fails.push("EC1B：峰值应 ≥1");
    p.ec.activeChallenge = null;
    if (!sandbox.ADI_ec1Reward().eq(1)) fails.push("EC1B：未完成时奖励应为 1");
    p.ec.challenges[11] = 1;
    p.ec.peakA1D = new Decimal(peak);
    // EC1B 乘在 MultpP 底数 ch4Base 上（not 最终 ADMult）
    const factor = Math.pow(Math.log10(peak), 0.2);
    if (Math.abs(sandbox.ADI_ch4Base(1).toNumber() - ch4Normal * factor) > 1e-9) fails.push("EC1B：MultpP 底数应 ×(lg(峰值))^0.2");
    // 确认不再是「乘在最终倍率」的旧行为：ch4Base 已含因子，最终倍率应 = 基础倍率×factor^effPcs
    if (Math.abs(sandbox.ADI_ec1Reward().toNumber() - factor) > 1e-9) fails.push("EC1B：奖励因子应为 (lg(峰值))^0.2");
    p.ec.challenges[11] = 0;
    p.ec.peakA1D = new Decimal(1);
  }

  // EC2C 反转辅助函数 + EC2B 峰值奖励：dsMult 基础值取自当前 player.a.dsMult
  {
    p.ec.challenges[12] = 0;   // 确保未完成态
    const base = new Decimal(3), x = new Decimal(2);
    // 非 EC2 时原样
    if (!sandbox.ADI_ec2FlipMul(base, x).eq(6)) fails.push("EC2C：非挑战时 flipMul 应 ×");
    if (!sandbox.ADI_ec2FlipAdd(base, x).eq(5)) fails.push("EC2C：非挑战时 flipAdd 应 +");
    if (!sandbox.ADI_ec2FlipPow(base, new Decimal(2)).eq(9)) fails.push("EC2C：非挑战时 flipPow 应 ^x");
    p.ec.activeChallenge = 12;
    if (!sandbox.ADI_ec2FlipMul(base, x).eq(1.5)) fails.push("EC2C：挑战内 flipMul 应 ÷");
    if (!sandbox.ADI_ec2FlipAdd(base, x).eq(1)) fails.push("EC2C：挑战内 flipAdd 应 −");
    if (Math.abs(sandbox.ADI_ec2FlipPow(base, new Decimal(2)).toNumber() - Math.sqrt(3)) > 1e-9) fails.push("EC2C：挑战内 flipPow 应 ^(1/x)");
    // DSMult^0.25：挑战内 dsMult 出口应为原值^0.25（无 ER2 加成时）
    const rawDs = p.a.dsMult.toNumber();
    const ec2Ds = sandbox.ADI_dsMult().toNumber();
    if (Math.abs(ec2Ds - Math.pow(rawDs, 0.25)) > 1e-6) fails.push("EC2C：挑战内 DSMult 应 ^0.25");
    p.ec.activeChallenge = null;
    // EC2B：峰值追踪（A8D 数量）
    if (!sandbox.ADI_ec2Peak().eq(0)) fails.push("EC2B：初始 A8D 峰值应为 0");
    p.ec.activeChallenge = 12;
    p.a.buyables[24] = new Decimal(5);   // A8D pcs=5 → 数量至少 5
    sandbox.ADI_ecTrackPeak();
    const peak8 = sandbox.ADI_ec2Peak().toNumber();
    if (peak8 < 5) fails.push("EC2B：A8D 峰值应记录 ≥5");
    p.ec.activeChallenge = null;
    if (!sandbox.ADI_ec2RewardExp().eq(1)) fails.push("EC2B：未完成时奖励指数应为 1");
    p.ec.challenges[12] = 1;
    const wantExp = 1 + 0.003 * Math.pow(peak8, 0.5);
    if (Math.abs(sandbox.ADI_ec2RewardExp().toNumber() - wantExp) > 1e-9) fails.push("EC2B：奖励指数应为 1+0.003×峰值^0.5");
    p.ec.challenges[12] = 0;
    p.ec.peakA8D = new Decimal(0);
    p.a.buyables[24] = new Decimal(0);
  }

  // EC3/4/6/8：资源加成 ^0.05、CP=root^(root×0.75)、峰值奖励、DB/TB/G 价格乘数
  {
    // EC3C 资源加成：cResBonus 在 EC3 内 CP/res ^0.05
    p.ctn.points = new Decimal(100);
    p.ctn.res1 = new Decimal(50);
    const cpNormal = sandbox.ADI_cResBonus(0).toNumber();
    const r1Normal = sandbox.ADI_cResBonus(1).toNumber();
    p.ec.activeChallenge = 13;
    if (Math.abs(sandbox.ADI_cResBonus(0).toNumber() - Math.pow(cpNormal, 0.05)) > 1e-9) fails.push("EC3C：CP 加成应 ^0.05");
    if (Math.abs(sandbox.ADI_cResBonus(1).toNumber() - Math.pow(r1Normal, 0.05)) > 1e-9) fails.push("EC3C：res 加成应 ^0.05");
    p.ec.activeChallenge = null;
    // EC3C：CP = root^(root×0.75)（对比 root^root）
    {
      const snapA8Ec3 = p.a.buyables[24];
      p.a.buyables[24] = new Decimal(5);
      p.ec.activeChallenge = null;
      const cpNorm = sandbox.ADI_ctnGain();
      p.ec.activeChallenge = 13;
      const cpEC3 = sandbox.ADI_ctnGain();
      p.ec.activeChallenge = null;
      p.a.buyables[24] = snapA8Ec3;
      const rootV = new Decimal(5).pow(sandbox.ADI_cu51A8Exp());
      const wantRatio = rootV.pow(rootV.times(0.75)).div(rootV.pow(rootV));
      if (!cpEC3.div(cpNorm).sub(wantRatio).abs().div(wantRatio).lt(1e-9)) fails.push("EC3C：CP 应为 root^(root×0.75)");
    }
    // EC3B：连续维度 Mult ×(峰值CP)^0.1
    p.ec.challenges[13] = 0;
    const cdNormal = sandbox.ADI_cdMult(1).toNumber();
    if (!sandbox.ADI_ec3Reward().eq(1)) fails.push("EC3B：未完成时奖励应为 1");
    p.ec.challenges[13] = 1;
    p.ec.peakCP = new Decimal(100);
    if (Math.abs(sandbox.ADI_ec3Reward().toNumber() - Math.pow(100, 0.1)) > 1e-9) fails.push("EC3B：奖励应为 峰值CP^0.1");
    if (Math.abs(sandbox.ADI_cdMult(1).toNumber() - cdNormal * Math.pow(100, 0.1)) > 1e-6) fails.push("EC3B：CD Mult 应 ×峰值CP^0.1");
    p.ec.challenges[13] = 0;
    p.ec.peakCP = new Decimal(0);
    // EC4/6/8C：价格 = 原线性部分×3 + (Scalebase×倍数×pcs)^2×3，故不是整体 ×3（scale 项被平方放大）
    const dbCostN = sandbox.ADI_dbCost().toNumber();
    const tbCostN = sandbox.ADI_tbCost().toNumber();
    const gCostN = sandbox.ADI_gCost().toNumber();
    p.ec.activeChallenge = 21;
    if (sandbox.ADI_dbCost().lte(dbCostN)) fails.push("EC4C：DB 价格应变贵（Basescale×20 且价格×3）");
    p.ec.activeChallenge = 23;
    if (sandbox.ADI_tbCost().lte(tbCostN)) fails.push("EC6C：TB 价格应变贵（Basescale×10 且价格×3）");
    p.ec.activeChallenge = 32;
    if (sandbox.ADI_gCost().lte(gCostN)) fails.push("EC8C：G 价格应变贵（Basescale×5 且价格×3）");
    p.ec.activeChallenge = null;
    // EC4/6/8B：effPcs +峰值×0.1
    for (const [ch, key, id, num] of [[21,"peakDbPcs",32,4],[23,"peakTbPcs",34,6],[32,"peakGPcs",33,8]]) {
      p.ec.challenges[ch] = 0;
      p.ec[key] = new Decimal(10);
      const effN = sandbox.ADI_effPcs("a", id).toNumber();
      p.ec.challenges[ch] = 1;
      const effB = sandbox.ADI_effPcs("a", id).toNumber();
      if (Math.abs(effB - effN - 1) > 1e-9) fails.push("EC" + num + "B：effPcs 应 +峰值×0.1");
      p.ec.challenges[ch] = 0;
      p.ec[key] = new Decimal(0);
    }
    p.ctn.points = new Decimal(0);
    p.ctn.res1 = new Decimal(0);
  }

  // EC5/EC7：IDMult^0.25、IPB effPcs×0.25、峰值 IP/TsMult 奖励、TDMult^0.1
  {
    // EC5C：IDMult 最终 ^0.25（挑战内）
    p.inf.buyables[21] = new Decimal(1);   // ID1 买 1 级
    p.ec.activeChallenge = null;
    const idN = sandbox.ADI_idMult(1).toNumber();
    p.ec.activeChallenge = 22;             // EC5
    if (Math.abs(sandbox.ADI_idMult(1).toNumber() - Math.pow(idN, 0.25)) > 1e-6) fails.push("EC5C：最终 IDMult 应 ^0.25");
    // EC5C：IPB effPcs ×0.25（IPB1.1–1.4）
    p.inf.buyables[11] = new Decimal(4);
    p.ec.activeChallenge = null;   // 先退出 EC5 再读基准
    const ipbEffN = sandbox.ADI_effPcs("inf", 11).toNumber();
    p.ec.activeChallenge = 22;
    if (Math.abs(sandbox.ADI_effPcs("inf", 11).toNumber() - ipbEffN * 0.25) > 1e-9) fails.push("EC5C：IPB effPcs 应 ×0.25");
    p.ec.activeChallenge = null;
    // EC5B：峰值 IP 奖励
    p.ec.challenges[22] = 0;
    if (!sandbox.ADI_ec5EffAdd().eq(0)) fails.push("EC5B：未完成时 eff 加值应为 0");
    p.ec.challenges[22] = 1;
    p.ec.peakIP = new Decimal(1e6);
    const want5 = 0.15 * Math.pow(6, 0.5);
    if (Math.abs(sandbox.ADI_ec5EffAdd().toNumber() - want5) > 1e-9) fails.push("EC5B：eff 加值应为 0.15×lg(峰值IP)^0.5");
    // ID 与 IPB effPcs 都吃到（对比未完成时基准）
    p.ec.challenges[22] = 0;
    const idEffN = sandbox.ADI_effPcs("inf", 21).toNumber();
    const ipbEffN2 = sandbox.ADI_effPcs("inf", 11).toNumber();
    p.ec.challenges[22] = 1;
    if (Math.abs(sandbox.ADI_effPcs("inf", 21).toNumber() - idEffN - want5) > 1e-9) fails.push("EC5B：ID effPcs 应吃峰值加值");
    if (Math.abs(sandbox.ADI_effPcs("inf", 11).toNumber() - ipbEffN2 - want5) > 1e-9) fails.push("EC5B：IPB effPcs 应吃峰值加值");
    p.ec.challenges[22] = 0;
    p.ec.peakIP = new Decimal(0);
    // EC7C：TDMult ^0.1（挑战内）
    p.ec.activeChallenge = null;
    const tdN = sandbox.ADI_tdMult(1).toNumber();
    p.ec.activeChallenge = 31;   // EC7
    if (Math.abs(sandbox.ADI_tdMult(1).toNumber() - Math.pow(tdN, 0.1)) > 1e-6) fails.push("EC7C：TDMult 应 ^0.1");
    p.ec.activeChallenge = null;
    // EC7B：峰值 TsMult 奖励
    p.ec.challenges[31] = 0;
    if (!sandbox.ADI_ec7Reward().eq(1)) fails.push("EC7B：未完成时奖励应为 1");
    p.ec.challenges[31] = 1;
    p.ec.peakTsMult = new Decimal(100);
    const want7 = Math.pow(8, Math.pow(2, 0.5) / 100);
    if (Math.abs(sandbox.ADI_ec7Reward().toNumber() - want7) > 1e-9) fails.push("EC7B：奖励应为 8^((lg(峰值Ts))^0.5/100)");
    p.ec.challenges[31] = 0;
    p.ec.peakTsMult = new Decimal(1);
    p.inf.buyables[21] = new Decimal(0);
    p.inf.buyables[11] = new Decimal(0);
  }

  // EC9C：AD/ID/TD 各第6–8维倍率=1（CD 仅4维不参与）
  {
    p.a.buyables[24] = new Decimal(1); p.inf.buyables[26] = new Decimal(1); p.e.buyables[24] = new Decimal(1);
    p.ec.activeChallenge = null;
    const n6 = [sandbox.ADI_dimMult(6).toNumber(), sandbox.ADI_idMult(6).toNumber(), sandbox.ADI_tdMult(6).toNumber()];
    const n8 = [sandbox.ADI_dimMult(8).toNumber(), sandbox.ADI_idMult(8).toNumber(), sandbox.ADI_tdMult(8).toNumber()];
    p.ec.activeChallenge = 33;   // EC9
    if ([sandbox.ADI_dimMult(6).toNumber(), sandbox.ADI_idMult(6).toNumber(), sandbox.ADI_tdMult(6).toNumber()]
      .some((v) => Math.abs(v - 1) > 1e-12)) fails.push("EC9C：AD/ID/TD 第6维倍率应为 1");
    if ([sandbox.ADI_dimMult(8).toNumber(), sandbox.ADI_idMult(8).toNumber(), sandbox.ADI_tdMult(8).toNumber()]
      .some((v) => Math.abs(v - 1) > 1e-12)) fails.push("EC9C：AD/ID/TD 第8维倍率应为 1");
    if (Math.abs(sandbox.ADI_dimMult(5).toNumber() - (function () { p.ec.activeChallenge = null; const v = sandbox.ADI_dimMult(5).toNumber(); p.ec.activeChallenge = 33; return v })()) > 1e-12) fails.push("EC9C：第5维倍率不该被削");
    p.ec.activeChallenge = null;
    if (!(n6[0] > 1 || n8[0] > 1)) fails.push("EC9C：前提失效——非挑战时第6/8维倍率应 >1");
    // EC9B：每维 effPcs + 峰值×0.01
    p.ec.challenges[33] = 0;
    const effN = sandbox.ADI_effPcs("a", 11).toNumber();
    p.ec.challenges[33] = 1;
    p.ec.peakEffPcs = { "a_11": new Decimal(100) };
    if (Math.abs(sandbox.ADI_effPcs("a", 11).toNumber() - effN - 1) > 1e-9) fails.push("EC9B：A1D effPcs 应 +峰值×0.01");
    const effOtherN = sandbox.ADI_effPcs("a", 12).toNumber();
    p.ec.peakEffPcs["a_11"] = new Decimal(0);
    if (Math.abs(sandbox.ADI_effPcs("a", 12).toNumber() - effOtherN) > 1e-9) fails.push("EC9B：其他维不该吃到 A1D 峰值");
    p.ec.challenges[33] = 0; p.ec.peakEffPcs = {};
    p.a.buyables[24] = new Decimal(0); p.inf.buyables[26] = new Decimal(0); p.e.buyables[24] = new Decimal(0);
  }

  // EC10C：RepU 价格 pcs×3 且整体^2；间隔^(4/3)；能力^0.75
  {
    p.ec.activeChallenge = null;
    const costN = sandbox.ADI_repCost(11).toNumber();
    const intervalN = sandbox.ADI_repInterval().toNumber();
    const powerN = sandbox.ADI_repPower().toNumber();
    p.ec.activeChallenge = 41;   // EC10
    const costEc = sandbox.ADI_repCost(11).toNumber();
    if (!(costEc > costN)) fails.push("EC10C：RepU 价格应变贵（pcs×3 且^2）");
    if (Math.abs(sandbox.ADI_repInterval().toNumber() - Math.pow(intervalN, 4 / 3)) > 1e-6) fails.push("EC10C：间隔应 ^(4/3)（速度^0.75）");
    if (Math.abs(sandbox.ADI_repPower().toNumber() - Math.pow(powerN, 0.75)) > 1e-6) fails.push("EC10C：复制能力应 ^0.75");
    p.ec.activeChallenge = null;
    // EC10B：每维 effPcs + 峰值×0.1
    p.ec.challenges[41] = 0;
    const repEffN = sandbox.ADI_effPcs("rep", 11).toNumber();
    p.ec.challenges[41] = 1;
    p.ec.peakRepEff = { "rep_11": new Decimal(10) };
    if (Math.abs(sandbox.ADI_effPcs("rep", 11).toNumber() - repEffN - 1) > 1e-9) fails.push("EC10B：RepU1 effPcs 应 +峰值×0.1");
    p.ec.challenges[41] = 0; p.ec.peakRepEff = {};
  }

  // EC11C：维度倍率 min(原, (lg原)^5 × 原^0.05)；EC11B：×峰值^0.2
  {
    p.ec.activeChallenge = null;
    p.a.buyables[11] = new Decimal(5);
    const raw = sandbox.ADI_dimMult(1).toNumber();
    const wantCap = Math.min(raw, Math.pow(Math.log10(raw), 5) * Math.pow(raw, 0.05));
    p.ec.activeChallenge = 42;   // EC11
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - wantCap) > 1e-6) fails.push("EC11C：倍率应 min(原, (lg原)^5×原^0.05)");
    p.ec.activeChallenge = null;
    // EC11B：完成后 ×峰值^0.2（用非 EC11 的基准 × 奖励）
    p.ec.challenges[42] = 0;
    const base = sandbox.ADI_dimMult(1).toNumber();
    p.ec.challenges[42] = 1;
    p.ec.peakDimMult = { "a_11": new Decimal(1e10) };
    const want11 = base * Math.pow(1e10, 0.2);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - want11) > 1e-6) fails.push("EC11B：倍率应 ×峰值^0.2");
    p.ec.challenges[42] = 0; p.ec.peakDimMult = {};
    p.a.buyables[11] = new Decimal(0);
  }

  // Dlt：挑战式开关 + 指数 ^0.8 + DP 覆盖
  {
    p.dlt.activeChallenge = null;
    if (sandbox.ADI_inDlt()) fails.push("Dlt：初始不应在膨胀中");
    const dltExp = (v) => Math.pow(10, Math.pow(Math.log10(v), 0.8));
    // 五个出口：A1D 倍率 / Tickspeed / IP gain / CP gain / EP gain
    p.a.buyables[11] = new Decimal(5);
    p.points = new Decimal("1e400");
    p.inf.points = new Decimal("1e200");
    p.ctn.points = new Decimal("1e50");
    const before = {
      a1: sandbox.ADI_dimMult(1).toNumber(),
      ts: sandbox.ADI_tsMult().toNumber(),
      ip: sandbox.ADI_infIPGain().toNumber(),
      cp: sandbox.ADI_ctnGain().toNumber(),
      ep: sandbox.ADI_eternityGain().toNumber(),
    };
    p.dlt.activeChallenge = 11;
    if (!sandbox.ADI_inDlt()) fails.push("Dlt：activeChallenge=11 应在膨胀中");
    const after = {
      a1: sandbox.ADI_dimMult(1).toNumber(),
      ts: sandbox.ADI_tsMult().toNumber(),
      ip: sandbox.ADI_infIPGain().toNumber(),
      cp: sandbox.ADI_ctnGain().toNumber(),
      ep: sandbox.ADI_eternityGain().toNumber(),
    };
    for (const k of ["a1", "ts", "ip", "cp", "ep"]) {
      if (before[k] <= 1 || after[k] <= 1) continue;   // 值为 1 时 ^0.8 恒为 1，跳过
      const want = dltExp(before[k]);
      if (Math.abs(after[k] - want) > Math.abs(want) * 1e-6) fails.push("Dlt：" + k + " 应 10^(lg v^0.8)");
    }
    // DP = 5^(lg(EPgain)/20)，基于 Dlt 中削弱后的 EPgain
    const wantDp = Math.pow(5, Math.log10(after.ep) / 20);
    p.dlt.dp = new Decimal(999);
    sandbox.ADI_dltSettle();
    if (Math.abs(p.dlt.dp.toNumber() - wantDp) > Math.abs(wantDp) * 1e-6) fails.push("Dlt：DP 应 5^(lg EPgain/20)");
    // 不累积：第二次结算覆盖，不是累加
    const dp1 = p.dlt.dp.toNumber();
    sandbox.ADI_dltSettle();
    if (Math.abs(p.dlt.dp.toNumber() - dp1) > Math.abs(dp1) * 1e-6) fails.push("Dlt：DP 应覆盖不累积");
    // 退出 Dlt 后不再削弱
    p.dlt.activeChallenge = null;
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - before.a1) > 1e-6) fails.push("Dlt：退出后倍率应恢复");
    p.dlt.dp = new Decimal(0);
    p.a.buyables[11] = new Decimal(0);

    // DltB1.1：DP 结算 ×3^eff
    p.dlt.activeChallenge = 11;
    p.dlt.buyables[11] = new Decimal(2);
    sandbox.ADI_dltSettle();
    const wantDpB = wantDp * Math.pow(3, 2);
    if (Math.abs(p.dlt.dp.toNumber() - wantDpB) > Math.abs(wantDpB) * 1e-6) fails.push("DltB1.1：DP 结算应 ×3^effPcs");
    // DltB1.2：dt 速率 = DP ×2^eff，每 tick 累积 + 峰值
    p.dlt.buyables[12] = new Decimal(3);
    p.dlt.points = new Decimal(0); p.dlt.peakDt = new Decimal(0);
    const rateWant = p.dlt.dp.toNumber() * Math.pow(2, 3);
    sandbox.ADI_dltTick(2);
    if (Math.abs(p.dlt.points.toNumber() - rateWant * 2) > Math.abs(rateWant * 2) * 1e-6) fails.push("DltB1.2：dt 应 +=DP×2^eff×diff");
    if (Math.abs(p.dlt.peakDt.toNumber() - p.dlt.points.toNumber()) > 1e-9) fails.push("Dlt：峰值 dt 应随累积更新");
    // B1.3：星系 effPcs += (1+0.05×eff13)×(lg峰值dt)^0.85
    p.dlt.buyables[13] = new Decimal(4);
    const gAdd = sandbox.ADI_dltGalaxyPcsAdd().toNumber();
    const gWant = (1 + 0.05 * 4) * Math.pow(Math.log10(p.dlt.peakDt.toNumber()), 0.85);
    if (Math.abs(gAdd - gWant) > Math.abs(gWant) * 1e-6) fails.push("DltB1.3：星系 effPcs 加值公式不符");
    const gEffWith = sandbox.ADI_effPcs("a", 33).toNumber();
    const peakSnap = p.dlt.peakDt;
    p.dlt.peakDt = new Decimal(0);
    const gEffWithout = sandbox.ADI_effPcs("a", 33).toNumber();
    p.dlt.peakDt = peakSnap;
    if (Math.abs(gEffWith - gEffWithout - gWant) > Math.abs(gWant) * 1e-6) fails.push("DltB1.3：星系 effPcs 应吃到峰值 dt 加值");
    // 价格公式
    if (sandbox.ADI_dltCost(11).lte(0) || sandbox.ADI_dltCost(12).lte(0) || sandbox.ADI_dltCost(13).lte(0)) fails.push("DltB：价格应 >0");
    // dt = 0 时 U1.1 / U2.2 必须 ×1：否则退出膨胀后 ADMult / IPgain 会被乘成 0（永久死档）
    p.dlt.upgrades.push(11, 22);
    p.dlt.points = new Decimal(0);
    if (!sandbox.ADI_dltU11Mult().eq(1)) fails.push("DltU1.1：dt=0 时应 ×1（不能把 ADMult 乘成 0）");
    if (!sandbox.ADI_dltU22Mult().eq(1)) fails.push("DltU2.2：dt=0 时应 ×1（不能把 IPgain 乘成 0）");
    p.dlt.upgrades.length = 0;
    // 口径：DltB 的效果读 effPcs（目前没有 dlt 的 effPcs 加成规则，两者相等）
    p.dlt.buyables[11] = new Decimal(7);
    if (!sandbox.ADI_dltEff(11).eq(sandbox.ADI_effPcs("dlt", 11))) fails.push("Dlt：ADI_dltEff 应读 effPcs 而不是 pcs");
    p.dlt.buyables[11] = new Decimal(0);
    p.dlt.activeChallenge = null;
    p.dlt.buyables[11] = new Decimal(0); p.dlt.buyables[12] = new Decimal(0); p.dlt.buyables[13] = new Decimal(0);
    // 峰值 dt 不随进出清零（YG 2026-12-07）：只清 dt，peakDt 保留 → B1.3 / U1.2 退出后仍生效
    p.dlt.peakDt = new Decimal(1234);
    p.dlt.points = new Decimal(99);
    p.dlt.activeChallenge = null;
    sandbox.ADI_dltResetTimer();
    if (!p.dlt.points.eq(0)) fails.push("Dlt：进出膨胀应清 dt");
    if (!p.dlt.peakDt.eq(1234)) fails.push("Dlt：进出膨胀不应清 peakDt（历史最高）");
    p.dlt.upgrades.push(12);
    if (!sandbox.ADI_dltU12Add().eq(new Decimal(1234).log10())) fails.push("DltU1.2：退出膨胀后 ET 加值应仍为 lg(峰值dt)");
    p.dlt.upgrades.length = 0;
    p.dlt.buyables[13] = new Decimal(4);
    if (!sandbox.ADI_dltGalaxyPcsAdd().gt(0)) fails.push("DltB1.3：退出膨胀后仍应按历史峰值给星系加值");
    p.dlt.buyables[13] = new Decimal(0);
    p.dlt.points = new Decimal(0); p.dlt.peakDt = new Decimal(0); p.dlt.dp = new Decimal(0);
  }

  // DltU1.1–U2.3：六个升级效果
  {
    const up = p.dlt.upgrades;
    // U1.1：ADMult ×dt^600（Dlt 内 dt^4000）
    p.a.buyables[11] = new Decimal(3);
    p.dlt.activeChallenge = null;
    const adBase = sandbox.ADI_dimMult(1).toNumber();
    up.push(11);
    p.dlt.points = new Decimal(1.1);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - adBase * Math.pow(1.1, 600)) > adBase * Math.pow(1.1, 600) * 1e-6) fails.push("DltU1.1：ADMult 应 ×dt^600");
    p.dlt.activeChallenge = 11;
    const adBase2 = sandbox.ADI_dimMult(1).toNumber() / Math.pow(1.1, 4000);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - adBase2 * Math.pow(1.1, 4000)) > adBase2 * Math.pow(1.1, 4000) * 1e-6) fails.push("DltU1.1：Dlt 内 ADMult 应 ×dt^4000");
    up.splice(up.indexOf(11), 1);
    p.dlt.points = new Decimal(0); p.dlt.activeChallenge = null;
    // U2.1：Dlt 内 AD/A0D/Ts ^1.1（基准取 Dlt 内、未买 U2.1 的值，避免混入 Dlt 的 ^0.8 削弱）
    p.dlt.activeChallenge = 11;
    const adBefore = sandbox.ADI_dimMult(1).toNumber();
    const a0Before = sandbox.ADI_a0Mult().toNumber();
    const tsBefore = sandbox.ADI_tsMult().toNumber();
    up.push(21);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - Math.pow(adBefore, 1.1)) > Math.pow(adBefore, 1.1) * 1e-6) fails.push("DltU2.1：Dlt 内 AD 应 ^1.1");
    if (Math.abs(sandbox.ADI_a0Mult().toNumber() - Math.pow(a0Before, 1.1)) > Math.pow(a0Before, 1.1) * 1e-6) fails.push("DltU2.1：Dlt 内 A0D 应 ^1.1");
    if (Math.abs(sandbox.ADI_tsMult().toNumber() - Math.pow(tsBefore, 1.1)) > Math.pow(tsBefore, 1.1) * 1e-6) fails.push("DltU2.1：Dlt 内 Ts 应 ^1.1");
    p.dlt.activeChallenge = null;
    // Dlt 外不该 ^1.1：与未买时的 Dlt 外值对比
    const adDltOut = sandbox.ADI_dimMult(1).toNumber();
    up.splice(up.indexOf(21), 1);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - adDltOut) > 1e-6) fails.push("DltU2.1：Dlt 外 AD 不该 ^1.1");
    // U1.2：ET（ER 永恒定理）总数 +lg(峰值dt)
    const etBefore = sandbox.ADI_eternityTheorems().toNumber();
    p.dlt.peakDt = new Decimal(1e6);
    up.push(12);
    if (Math.abs(sandbox.ADI_eternityTheorems().toNumber() - etBefore - 6) > 1e-6) fails.push("DltU1.2：ET 总数应 +lg(峰值dt)");
    if (Math.abs(sandbox.ADI_etAvailable().toNumber() - (sandbox.ADI_eternityTheorems().toNumber() - sandbox.ADI_etSpent().toNumber())) > 1e-6) fails.push("DltU1.2：可用 ET 应同步吃到加值");
    up.splice(up.indexOf(12), 1); p.dlt.peakDt = new Decimal(0);
    // U2.3：DB/TB/G Basescale ×0.9（价格应更便宜）
    p.a.buyables[32] = new Decimal(5); p.a.buyables[33] = new Decimal(5); p.a.buyables[34] = new Decimal(5);
    const dbN = sandbox.ADI_dbCost().toNumber(), tbN = sandbox.ADI_tbCost().toNumber(), gN = sandbox.ADI_gCost().toNumber();
    up.push(23);
    if (!(sandbox.ADI_dbCost().toNumber() < dbN && sandbox.ADI_tbCost().toNumber() < tbN && sandbox.ADI_gCost().toNumber() < gN)) fails.push("DltU2.3：DB/TB/G 价格应变便宜（Basescale×0.9）");
    up.splice(up.indexOf(23), 1);
    p.a.buyables[32] = new Decimal(0); p.a.buyables[33] = new Decimal(0); p.a.buyables[34] = new Decimal(0);
    // U1.3 + U2.2：dt 速率 ×TD总eff；IPgain ×dt^50/200
    p.inf.points = new Decimal("1e200");
    p.dlt.dp = new Decimal(2); p.dlt.activeChallenge = 11;
    up.push(13);
    const rateNoU13 = sandbox.ADI_dltDtRate().toNumber();
    // 买一个 TD1 让 TD 总 eff >0
    p.e.buyables[11] = new Decimal(7);
    const rateWithU13 = sandbox.ADI_dltDtRate().toNumber();
    if (!(rateWithU13 > rateNoU13)) fails.push("DltU1.3：dt 速率应 ×TD 总有效购买数");
    up.splice(up.indexOf(13), 1); p.e.buyables[11] = new Decimal(0);
    p.dlt.points = new Decimal(0); p.dlt.activeChallenge = null;
    const ipBase = sandbox.ADI_infIPGain().toNumber();
    p.dlt.points = new Decimal(1.1); up.push(22);
    if (Math.abs(sandbox.ADI_infIPGain().toNumber() - ipBase * Math.pow(1.1, 50)) > ipBase * Math.pow(1.1, 50) * 1e-6) fails.push("DltU2.2：IPgain 应 ×dt^50");
    up.splice(up.indexOf(22), 1);
    p.dlt.points = new Decimal(0); p.dlt.dp = new Decimal(0); p.inf.points = new Decimal(0);
    p.a.buyables[11] = new Decimal(0);
  }

  // IC5C：仅 DB/TB/G 价格 pcs ×1.5（AD/Ts 不再吃）；IC5B：DB/TB/G 效果 pcs ×1.05
  const ic5PcsBase = { 11: sandbox.ADI_costPcs("a", 11).toNumber(), 31: sandbox.ADI_costPcs("a", 31).toNumber(),
    32: sandbox.ADI_costPcs("a", 32).toNumber(), 33: sandbox.ADI_costPcs("a", 33).toNumber(), 34: sandbox.ADI_costPcs("a", 34).toNumber() };
  p.ic.activeChallenge = 22;
  for (const id of [11, 31]) if (Math.abs(sandbox.ADI_costPcs("a", id).toNumber() / ic5PcsBase[id] - 1) > 1e-9) fails.push("IC5C：AD/Ts 价格 pcs 不该 ×1.5（id" + id + "）");
  for (const id of [32, 33, 34]) if (Math.abs(sandbox.ADI_costPcs("a", id).toNumber() / ic5PcsBase[id] - 1.5) > 1e-9) fails.push("IC5C：DB/TB/G 价格 pcs 应 ×1.5（id" + id + "）");
  p.ic.activeChallenge = null;
  const ic5EffBase = sandbox.ADI_effPcs("a", 32).toNumber();
  p.ic.challenges[22] = 1;
  if (Math.abs(sandbox.ADI_effPcs("a", 32).toNumber() / ic5EffBase - 1.05) > 1e-9) fails.push("IC5B：DB 效果 pcs 应 ×1.05");
  if (Math.abs(sandbox.ADI_effPcs("a", 33).toNumber() / sandbox.ADI_pcs("a", 33).toNumber() - 1.05) > 1e-9) fails.push("IC5B：G 效果 pcs 应 ×1.05");
  if (Math.abs(sandbox.ADI_effPcs("a", 34).toNumber() / sandbox.ADI_pcs("a", 34).toNumber() - 1.05) > 1e-9) fails.push("IC5B：TB 效果 pcs 应 ×1.05");
  p.ic.challenges[22] = 0;

  // IC7C：Power 指数 ×0（效果=1）、星系 effPcs ×0.3、DB effPcs ×星系effPcs；IC7B：Power 指数 +0.5（自动 I7D）
  const ic7GBase = sandbox.ADI_effPcs("a", 33).toNumber();
  const ic7DbBase = sandbox.ADI_effPcs("a", 32).toNumber();
  const ic7IdBase = sandbox.ADI_idMult(1).toString();
  p.ic.activeChallenge = 31;
  if (Math.abs(sandbox.ADI_effPcs("a", 33).toNumber() / ic7GBase - 0.3) > 1e-9) fails.push("IC7C：星系有效数量应 ×0.3");
  const ig7 = sandbox.ADI_effPcs("a", 33).toNumber();
  if (Math.abs(sandbox.ADI_effPcs("a", 32).toNumber() / ic7DbBase - ig7) > 1e-9) fails.push("IC7C：DB 有效数量应 ×星系有效数量（星系已×0.3）");
  if (!sandbox.ADI_powerMult().eq(1)) fails.push("IC7C：无限力量指数×0 后效果应为 1，实为 " + sandbox.ADI_powerMult().toString());
  if (!sandbox.ADI_idMult(1).eq(ic7IdBase)) fails.push("IC7C 不该让 ID 倍率 ×0");
  p.ic.activeChallenge = null;
  const ic7PowerBase = sandbox.ADI_powerMult().toNumber();
  p.ic.challenges[31] = 1;
  if (Math.abs(sandbox.ADI_powerMult().toNumber() / ic7PowerBase - Math.pow(16, 0.5)) > 1e-6) fails.push("IC7B：Power 指数应 +0.5");
  p.ic.challenges[31] = 0;

  // 交换后 IC6C：复制品升级效果 pcs 固定 10 + Rep 因子改除数；IC6B：复制速度 ×Ts有效数量^0.25
  p.ic.activeChallenge = 23;
  if (!sandbox.ADI_effPcs("rep", 11).eq(10)) fails.push("IC6C：复制品升级效果 pcs 应为 10");
  const repFactorNormal = sandbox.ADI_repMult();
  if (!sandbox.ADI_idMult(6).eq(sandbox.ADI_ID6mult().div(repFactorNormal))) fails.push("IC6C：ID 倍率应把 Rep 因子改除数");
  p.ic.activeChallenge = null;
  const ic6IntervalBase = sandbox.ADI_repInterval().toNumber();
  p.ic.challenges[23] = 1;
  if (!(sandbox.ADI_repInterval().toNumber() < ic6IntervalBase)) fails.push("IC6B：复制速度应加快");
  p.ic.challenges[23] = 0;
  // IC6C：进入挑战时复制品数量回到 1（放最后：onEnter 会 fullReset 清 a 层，避免影响上面 IC6B 基准）
  p.rep.points = new Decimal("1e50");
  if (typeof layers.ic.challenges[23].onEnter === "function") {
    layers.ic.challenges[23].onEnter();
    if (!sandbox.ADI_repAmt().eq(1)) fails.push("IC6C：进入时复制品数量应回到 1，实为 " + sandbox.ADI_repAmt().toString());
  } else fails.push("IC6 challenge 缺 onEnter");
  // onEnter 的 fullReset 清了 a 层，重建 IC8C 所需夹具
  p.ic.activeChallenge = null;
  p.a.buyables[32] = new Decimal(2); p.a.buyables[33] = new Decimal(2);

  // IC8C：Power 指数 ÷5（2.5→0.5）、ADMult ×Rep^0.5；IC8B：无限重置保留 Rep（自动 I8D）
  const ic8PowerBase = sandbox.ADI_powerMult().toNumber();
  const a1NoIc8 = sandbox.ADI_A1Dmult().toNumber();
  const rep8Add = sandbox.ADI_cc5RepAmt().max(1).pow(0.5).toNumber();
  p.ic.activeChallenge = 32;
  const ic8Expect = new Decimal(16).pow(0.5).toNumber();
  if (Math.abs(sandbox.ADI_powerMult().toNumber() - ic8Expect) > 1e-6) fails.push("IC8C：Power 指数应 ÷5（^0.5），实为 " + sandbox.ADI_powerMult().toString());
  // ADMult ×Rep^0.5：以 A1D 倍率为代表；同时扣掉 IC8C 对 Power 指数的 ÷5 影响
  const a1InIc8 = sandbox.ADI_A1Dmult().toNumber();
  const powerInIc8 = sandbox.ADI_powerMult().toNumber();
  const a1WantRatio = rep8Add * powerInIc8 / ic8PowerBase;
  if (Math.abs(a1InIc8 / a1NoIc8 - a1WantRatio) > 1e-6) fails.push("IC8C：ADMult 应 ×Rep^0.5");
  p.ic.activeChallenge = null;
  p.ic.challenges[32] = 1;
  p.rep.points = new Decimal(5);
  p.rep.timer = 3;
  sandbox.ADI_onInfPrestige();
  if (!p.rep.points.eq(5)) fails.push("IC8B：无限重置应保留 Rep 数量");
  p.ic.challenges[32] = 0;
  if (!(ic8PowerBase > ic8Expect)) fails.push("IC8C 基线 Power 指数应大于 0.5");

  // IC 自动化解锁：IC1–IC8 → 自动 I1D–I8D；IC2 额外解锁自动 DS
  if (sandbox.ADI_autoId(105) !== "i5" || sandbox.ADI_autoClickId(105) !== 73) fails.push("IC 自动化 id 映射错误");
  p.ic.challenges[11] = 1;
  if (!sandbox.ADI_autoOwned(101)) fails.push("完成 IC1 应解锁自动 I1D");
  p.ic.challenges[12] = 1;
  if (!sandbox.ADI_autoOwned(14)) fails.push("完成 IC2 应解锁自动 DS");
  p.ic.challenges = {}; p.auto.owned = {};
  p.ic.challenges[31] = 1;
  if (!sandbox.ADI_autoOwned(107) || sandbox.ADI_autoOwned(108)) fails.push("IC7 完成应解锁自动 I7D、不该解锁自动 I8D");
  p.ic.challenges = {}; p.auto.owned = {};
  p.ic.challenges[32] = 1;
  if (!sandbox.ADI_autoOwned(108) || sandbox.ADI_autoOwned(107)) fails.push("IC8 完成应解锁自动 I8D、不该解锁自动 I7D");
  p.ic.challenges = {};
  p.ic.activeChallenge = null;
  p.inf.power = new Decimal(0);

  // 自动化提效：维度买满每帧；重置类间隔 0.05s；同时可买按 G > TB > DB
  p.ch.activeChallenge = null;
  p.ic.activeChallenge = null;
  p.ng.points = new Decimal(1);
  p.auto.owned = { a1: 1, db: 1, g: 1, tb: 1 };
  p.auto.enabled = { a1: 1, db: 1, g: 1, tb: 1 };
  p.a.prod8 = new Decimal(0);
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[24] = new Decimal(1e6);
  p.a.autoTimer = 0;
  p.points = new Decimal(1e6);
  sandbox.ADI_autoTick(0.04);
  if (p.a.buyables[11].lte(0)) fails.push("维度买满应每帧执行，不等 0.05s 检查间隔");
  if (!p.a.buyables[33].eq(0)) fails.push("0.04s 未达 0.05s 检查间隔，不该买 G");
  sandbox.ADI_autoTick(0.01);
  if (!p.a.buyables[33].eq(1)) fails.push("DB/TB/G 同时可买时应优先买 G");
  if (!p.a.buyables[34].eq(0) || !p.a.buyables[32].eq(0)) fails.push("买 G 后不该再买 TB/DB");
  p.auto.enabled.g = 0;
  p.a.buyables[24] = new Decimal(1e6);
  p.a.autoTimer = 0;
  sandbox.ADI_autoTick(0.05);
  if (!p.a.buyables[34].eq(1) || !p.a.buyables[32].eq(0)) fails.push("G 关闭时应优先买 TB 再 DB");
  p.auto.enabled.tb = 0;
  p.a.buyables[24] = new Decimal(1e6);
  p.a.autoTimer = 0;
  sandbox.ADI_autoTick(0.05);
  if (!p.a.buyables[32].eq(1)) fails.push("只剩 DB 可用时应买 DB");

  // 免费购买：反物质 > 1.79e308 后 AD / Tkspd 不扣费（等于门槛仍照常扣）
  p.adiAmFree = false; p.adiIdFree = false;
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  p.points = new Decimal("1.79e308");
  if (sandbox.ADI_amFreeBuy()) fails.push("反物质等于门槛时不该免费购买");
  p.points = new Decimal(1000);                    // 普通量级才能看出扣费（大数会丢精度）
  sandbox.ADI_buyDim(1);
  if (!p.a.buyables[11].eq(1)) fails.push("非免费模式下 A1D 应能正常购买");
  if (!p.points.eq(new Decimal(990))) fails.push("非免费模式下买 A1D 应照常扣费 10");
  p.points = new Decimal("1e309");
  if (!sandbox.ADI_amFreeBuy()) fails.push("反物质超过门槛后应免费购买");
  sandbox.ADI_buyDim(1);
  sandbox.ADI_buyTs();
  if (!p.a.buyables[11].eq(2) || !p.a.buyables[31].eq(1)) fails.push("免费模式下 A1D / Tkspd 仍应正常购买");
  if (!p.points.eq(new Decimal("1e309"))) fails.push("免费模式下买 AD / Tkspd 不该扣反物质");

  // 免费 buyMax：一次跳到当前反物质能买得起的最高等级（不逐单位循环）
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  sandbox.ADI_buyMaxDim(1);
  const freePcs = p.a.buyables[11].toNumber();
  if (freePcs <= 1) fails.push("免费 buyMax 应买多级，实为 " + freePcs);
  // 免费=不扣钱但仍需买得起：买满后停在「价格边界」或 2000 次上限。
  // cost(pcs)=买下一级(pcs+1)的价格，终态应满足 cost(pcs) > AM（下一级买不起）
  if (freePcs < sandbox.ADI_BUYMAX_LIMIT && sandbox.ADI_A1Dcost(freePcs).lte(p.points)) {
    fails.push("免费 buyMax 未买到价格边界，实为 " + freePcs);
  }
  sandbox.ADI_buyMaxTs();
  const freeTs = p.a.buyables[31].toNumber();
  if (freeTs <= 1) fails.push("免费 buyMax Ts 应买多级，实为 " + freeTs);
  if (freeTs < sandbox.ADI_BUYMAX_LIMIT && sandbox.ADI_tsCost(freeTs).lte(p.points)) {
    fails.push("免费 buyMax Ts 未买到价格边界，实为 " + freeTs);
  }
  if (!p.points.eq(new Decimal("1e309"))) fails.push("免费 buyMax 不该扣反物质");
  // 免费二分批量 vs 逐次买满：结果必须一致（普通量级 AM 避免大数精度丢失）
  if (p.adiAmFree) {
    for (const amt of ["1e3", "1e6", "1e10"]) {
      p.points = new Decimal(amt);
      p.a.buyables[11] = new Decimal(0);
      const t = sandbox.ADI_freeMaxPcs((n) => sandbox.ADI_dimCost(1, n), 0);
      sandbox.ADI_buyMaxDim(1);
      if (!p.a.buyables[11].eq(t)) fails.push("免费二分批量应买到 pcs=" + t + "，实为 " + p.a.buyables[11].toString());
      // 逐次对照：免费不扣钱，按单级价格判定买到买不起为止
      p.a.buyables[11] = new Decimal(0);
      let g = 0;
      while (sandbox.ADI_canBuyDim(1) && g++ < 2000) p.a.buyables[11] = p.a.buyables[11].add(1);
      if (!p.a.buyables[11].eq(t)) fails.push("免费二分批量(" + t + ")与逐次买满(" + p.a.buyables[11].toString() + ")不一致，AM=" + amt);
    }
    p.points = new Decimal("1e309");
    p.a.buyables[11] = new Decimal(freePcs);   // 恢复，供下面的显示价格断言使用
  }

  // 反物质不足时（AM=0）免费也不该能买：按钮灰、买满不动
  p.points = new Decimal(0);
  if (sandbox.ADI_canBuyDim(1) || sandbox.ADI_canBuyTs()) fails.push("AM=0 时免费按钮也应不可买（价格约束）");
  const pcsBeforePoor = sandbox.ADI_pcs("a", 11);
  sandbox.ADI_buyMaxDim(1);
  if (!sandbox.ADI_pcs("a", 11).eq(pcsBeforePoor)) fails.push("AM=0 时免费 buyMax 不该买入");
  p.points = new Decimal("1e309");   // 恢复，供下面价格显示断言

  // 免费模式下按钮价格必须与实际购买同源：ADI_dimCost/ADI_tsCost 本身就是「买下一级」的价格，不能再 +1
  const dispDim = sandbox.ADI_displayDimCost(1);
  const dispTs = sandbox.ADI_displayTsCost();
  if (!dispDim.eq(sandbox.ADI_dimCost(1)) || !dispDim.eq(sandbox.ADI_A1Dcost(freePcs))) {
    fails.push("免费模式 AD 显示价格应等于实际购买价 cost(pcs)，实为 " + dispDim.toString());
  }
  if (!dispTs.eq(sandbox.ADI_tsCost())) {
    fails.push("免费模式 Ts 显示价格应等于实际购买价 cost(pcs)，实为 " + dispTs.toString());
  }

  p.timePlayed = 0;
  p.points = new Decimal(0);
  delete p.ch.challenges;
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[24] = new Decimal(0);
  p.a.autoTimer = 0;
  p.a.prod8 = new Decimal(0);
  p.auto.owned = {};
  p.auto.enabled = {};

  // 里程碑的失效时机（放在末尾：这些重置会清层数据，避免污染前面的测试）
  p.adiAmFree = true; p.adiIdFree = true; p.adiDbKeepG = true;
  // 本层（a 层）重置不清除：DB / 星系 / 挑战进出走 ADI_resetLayerA / ADI_fullReset
  sandbox.ADI_resetLayerA([], false);
  if (!p.adiAmFree || !p.adiIdFree || !p.adiDbKeepG) fails.push("a 层重置不该清除里程碑标记");
  sandbox.ADI_fullReset();
  if (!p.adiAmFree || !p.adiIdFree || !p.adiDbKeepG) fails.push("挑战重置不该清除里程碑标记");
  // inf 无限重置：清 a 层标记，保留 inf 层标记（本层，含 DB 保留 G）
  sandbox.ADI_onInfPrestige(new Decimal(0));
  if (p.adiAmFree) fails.push("inf 无限重置后 a 层免费标记应清除");
  if (!p.adiIdFree) fails.push("inf 无限重置后 inf 层免费标记应保留（本层）");
  if (!p.adiDbKeepG) fails.push("inf 无限重置后 DB保留G 里程碑应保留（inf 层）");
  // NG 重置：所有标记都清
  sandbox.ADI_doNGReset();
  if (p.adiAmFree || p.adiIdFree || p.adiDbKeepG) fails.push("NG 重置后所有里程碑标记都应清除");

  // === A0D（PU1.1）：数量 ≥1、自产吃全体倍率^0.5、不吃 Ts、Ts×A0D ===
  {
    // 未解锁：a0Amt=0（中性，不乘 Ts）；prod0 初值 1 但不起作用
    p.pu.upgrades = [];
    p.a.prod0 = new Decimal(1);
    if (!sandbox.ADI_a0Amt().eq(0)) fails.push("PU1.1 未解锁时 A0D 数量应为 0（不乘 Ts）");
    if (sandbox.ADI_a0Unlocked()) fails.push("PU1.1 未购买时 a0Unlocked 应为 false");
    // 解锁：数量不低于 1（prod0 设 0 也返回 1）
    p.pu.upgrades = [21];
    if (!sandbox.ADI_a0Unlocked()) fails.push("PU1.1 购买后 a0Unlocked 应为 true");
    p.a.prod0 = new Decimal(0);
    if (!sandbox.ADI_a0Amt().eq(1)) fails.push("A0D 数量应不低于 1，实为 " + sandbox.ADI_a0Amt().toString());
    // 自产：数量^0.5 × a0Mult，不吃 Ts（Ts 很大但 prod0 增长不依赖它）
    p.a.prod0 = new Decimal(16);
    p.a.buyables[31] = new Decimal(0);   // Ts=0
    const a0Mult = sandbox.ADI_a0Mult();
    const a0Expect = new Decimal(16).pow(0.5).times(a0Mult);
    sandbox.ADI_a0Produce(1);
    if (!p.a.prod0.sub(new Decimal(16).add(a0Expect)).abs().lt(1e-9)) {
      fails.push("A0D 自产应为 16 + 16^0.5×a0Mult，实为 " + p.a.prod0.toString());
    }
    // A0D 倍率 = (DBMult×C2B×C3B×C7B×Power×PU0.1全体项×PU0.2×IU1.1×IU2.3)^0.5，IC4B 再 ^1.05；不吃 C3C/IC4C
    let expectMult = sandbox.ADI_dbMult().times(sandbox.ADI_ch2Reward()).times(sandbox.ADI_ch3Reward())
      .times(sandbox.ADI_ch7Reward()).times(sandbox.ADI_powerMult()).times(sandbox.ADI_pu12Mult())
      .times(sandbox.ADI_iu11Effect()).times(sandbox.ADI_iu23Effect());
    // p.pu.upgrades=[21]：PU0.1(11) 未买 → 不吃 pu11AllFactor
    if (!a0Mult.sub(expectMult.pow(0.5)).abs().lt(1e-9)) fails.push("A0D 倍率应为清单倍率^0.5（PU0.1未买不吃全体项），实为 " + a0Mult.toString());
    // 买 PU0.1 → 吃全体项；再完成 IC4 → ^1.05
    p.pu.upgrades = [21, 11];
    expectMult = expectMult.times(sandbox.ADI_pu11AllFactor());
    if (!sandbox.ADI_a0Mult().sub(expectMult.pow(0.5)).abs().lt(1e-9)) fails.push("A0D 买了 PU0.1 后应吃全体项");
    p.ic.challenges[sandbox.ADI_icId(4)] = 1;   // IC4 完成（ADI_icId(4)=21）
    if (!sandbox.ADI_a0Mult().sub(expectMult.pow(0.5).pow(1.05)).abs().lt(1e-9)) fails.push("A0D IC4B 后应整体再 ^1.05，实为 " + sandbox.ADI_a0Mult().toString());
    p.ic.challenges[sandbox.ADI_icId(4)] = 0;
    p.pu.upgrades = [21];
    // Ts×A0D：同 pcs 下 Ts 倍率之比 = A0D 数量
    p.a.prod0 = new Decimal(4);
    p.a.buyables[31] = new Decimal(2);
    const tsWithA0 = sandbox.ADI_tsMult();
    p.pu.upgrades = [];
    const tsNoA0 = sandbox.ADI_tsMult();
    p.pu.upgrades = [21];
    if (!tsWithA0.sub(tsNoA0.times(4)).abs().lt(1e-9)) {
      fails.push("Ts 倍率应 × A0D 数量(4)，比值实为 " + tsWithA0.div(tsNoA0).toString());
    }
    // 清理
    p.a.prod0 = new Decimal(1);
    p.a.buyables[31] = new Decimal(0);
    p.pu.upgrades = [];
  }

  // === YG 2026-11-29 三条新机制（放末尾，避免污染前面测试）===

  // ① C8C：献祭重置所有维度（A1D–A8D 购买次数 + 生产累积全清），Tkspd/DB/G 不动；倍率 = 本次 × 当前^0.8
  resetDims();
  for (let i = 1; i <= 8; i++) { p.a.buyables[sandbox.ADI_dimBuyableId(i)] = new Decimal("1e8"); p.a["prod" + i] = new Decimal(2); }
  p.a.buyables[31] = new Decimal(5);   // Tkspd
  p.a.buyables[32] = new Decimal(4);   // DB
  p.a.buyables[33] = new Decimal(2);   // G
  p.a.dsMult = new Decimal(7);
  p.ch.activeChallenge = 32;           // C8（ADI_CH_IDS[7] = 32）
  if (!sandbox.ADI_c(8)) fails.push("应处于 C8 挑战中");
  const dsGainBefore = sandbox.ADI_dsMultGain();
  if (!dsGainBefore.gt(1)) fails.push("C8C 断言前需保证本次献祭倍率 >1");
  const expectedDs = dsGainBefore.times(new Decimal(7).pow(0.8));
  sandbox.ADI_doSacrifice();
  for (let i = 1; i <= 8; i++) {
    if (!p.a.buyables[sandbox.ADI_dimBuyableId(i)].eq(0)) fails.push("C8C：献祭后 A" + i + "D 购买次数应清零");
    if (!p.a["prod" + i].eq(0)) fails.push("C8C：献祭后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[31].eq(5) || !p.a.buyables[32].eq(4) || !p.a.buyables[33].eq(2)) fails.push("C8C：献祭不该动 Tkspd / DB / G");
  if (!p.a.dsMult.sub(expectedDs).abs().lt(1e-9)) fails.push("C8C：献祭倍率应为本次×当前^0.8 = " + expectedDs.toString() + "，实为 " + p.a.dsMult.toString());
  p.ch.activeChallenge = null;

  // C8B：完成后每次献祭的 gain 都吃到 ×(1+A8D amt)^3（canSacrifice 同口径）
  {
    const snapC8Done = p.ch.challenges[32];
    for (let i = 1; i <= 8; i++) {
      p.a.buyables[sandbox.ADI_dimBuyableId(i)] = new Decimal("1e8");
      p.a["prod" + i] = new Decimal(2);
    }
    p.ch.challenges[32] = 0;
    const rawGain = sandbox.ADI_dsMultGain();
    p.ch.challenges[32] = 1;
    const a8Amt = sandbox.ADI_dimAmt(8);
    const c8bWant = rawGain.times(a8Amt.add(1).pow(3));
    if (!sandbox.ADI_dsMultGain().sub(c8bWant).abs().div(c8bWant).lt(1e-9)) {
      fails.push("C8B：gain 应每次都 ×(1+A8D amt)^3");
    }
    if (!sandbox.ADI_canSacrifice()) fails.push("C8B：gain 抬高后本次应可献祭");
    p.ch.challenges[32] = snapC8Done;
  }

  // ② 挑战中进行无限重置不获得 IP（普通挑战 / 无限挑战），退出后恢复
  resetDims();
  p.pu.upgrades = [];
  p.points = new Decimal("1e300");
  const ipGainNormal = sandbox.ADI_infGain();
  if (!ipGainNormal.gt(0)) fails.push("非挑战中 IP 收益应 >0");
  p.ch.activeChallenge = 11;
  if (!sandbox.ADI_infGain().eq(0)) fails.push("普通挑战中无限重置 IP 应为 0");
  p.ch.activeChallenge = null;
  p.ic.activeChallenge = 11;
  if (!sandbox.ADI_infGain().eq(0)) fails.push("无限挑战中无限重置 IP 应为 0");
  p.ic.activeChallenge = null;
  if (!sandbox.ADI_infGain().eq(ipGainNormal)) fails.push("退出挑战后 IP 收益应恢复");

  // ③ 每个无限挑战完成数视为 2 个额外普通挑战完成数（IU2.2 = 2^完成数）
  p.ch.challenges = {}; for (const cid of CH_IDS) p.ch.challenges[cid] = 0;
  p.ic.challenges = p.ic.challenges || {};
  for (const iid of [11, 12, 13, 21, 22, 23, 31, 32]) p.ic.challenges[iid] = 0;
  p.ch.challenges[11] = 1;
  p.ic.challenges[11] = 1;
  p.ic.challenges[12] = 1;
  if (sandbox.ADI_completedChallenges() !== 5) fails.push("挑战完成数应为 1 + 2×2 = 5，实为 " + sandbox.ADI_completedChallenges());
  p.inf.upgrades = [22];
  if (!sandbox.ADI_iu22Effect().sub(32).abs().lt(1e-9)) fails.push("IU2.2 效果应为 2^5=32，实为 " + sandbox.ADI_iu22Effect().toString());
  p.inf.upgrades = [];
  p.ic.challenges = {};
  p.ch.challenges[11] = 0;

  // 连续层 Ctn：CP gain / 门槛 / 4 CD 价格效果产量 / 购买 / 重置范围
  p.ng.points = new Decimal(0);
  p.a.buyables[24] = new Decimal(0);
  p.points = new Decimal("1e40");
  if (sandbox.ADI_canCtn()) fails.push("A8DeffPcs=0 时不该能连续重置");
  if (!sandbox.ADI_ctnGain().eq(0)) fails.push("未达门槛时 CP gain 应为 0");
  p.a.buyables[24] = new Decimal(4);
  if (!sandbox.ADI_canCtn()) fails.push("A8DeffPcs=4 时应能连续重置");
  const ctnA8 = new Decimal(4);
  const ctnRoot = ctnA8.pow(0.5);
  const ctnWant = ctnRoot.pow(ctnRoot);
  if (!sandbox.ADI_ctnGain().sub(ctnWant).abs().div(ctnWant).lt(1e-9)) {
    fails.push("CP gain 公式不符：期望 " + ctnWant.toString() + "，实为 " + sandbox.ADI_ctnGain().toString());
  }
  // 4 CD 常量：价格 = start×base^pcs×scale^((pcs/7)^2)，效果 = mult^effPcs，产量 = amt×效果
  const cdMult = [new Decimal(1.25), new Decimal(2).sqrt(), new Decimal(1).exp(), new Decimal(Math.PI)];
  const cdStart = [1, 128, 5000, 2e5], cdBase = [25, 300, 2560, 2e5], cdScale = [5, 9, 36, 100];
  p.ctn.points = new Decimal("1e300");
  for (let i = 1; i <= 4; i++) {
    const id = sandbox.ADI_cdBuyableId(i);
    p.ctn.buyables[id] = new Decimal(0);
    const cost0 = new Decimal(cdStart[i - 1]);
    if (!sandbox.ADI_cdCost(i).sub(cost0).abs().lt(1e-9)) fails.push("CD" + i + " 首价应为 " + cost0.toString());
    p.ctn.buyables[id] = new Decimal(2);
    const cost2 = cdStart[i - 1] * Math.pow(cdBase[i - 1], 2) * Math.pow(cdScale[i - 1], Math.pow(2 / 7, 2));
    if (!sandbox.ADI_cdCost(i).sub(cost2).abs().div(cost2).lt(1e-9)) fails.push("CD" + i + " pcs=2 价格不符");
    if (!sandbox.ADI_cdMult(i).sub(cdMult[i - 1].pow(2)).abs().div(cdMult[i - 1].pow(2)).lt(1e-9)) fails.push("CD" + i + " 效果应为 mult^2");
    p.ctn["res" + i] = new Decimal(0);
    sandbox.ADI_cdProduce(1);
    const wantRes = new Decimal(2).times(cdMult[i - 1].pow(2));
    if (!sandbox.ADI_cdRes(i).sub(wantRes).abs().div(wantRes).lt(1e-9)) fails.push("CD" + i + " 产量应为 amt×效果");
  }
  // 购买扣 CP、pcs+1
  p.ctn.points = new Decimal("1e300");
  sandbox.ADI_buyCd(1);
  if (!sandbox.ADI_pcs("ctn", 11).eq(3)) fails.push("买 CD1 后 pcs 应为 3（原 2+1）");
  if (!sandbox.ADI_ctnPoints().eq(new Decimal("1e300").sub(new Decimal(1).times(25).times(Math.pow(2, Math.pow(3/7,2)))))) {
    fails.push("买 CD1 应扣 CP = 当前价格");
  }
  // 重置链 AD/Tkspd —— DS —— Ctn —— DB —— TB —— G —— I（YG 2026-12-01 定）
  // Ctn 重置：清 DS 及之前（AD/Tkspd/DS + 反物质），保留 DB/TB/G；同级保留——自己的 CP/CD/res/升级都不清
  p.inf.points = new Decimal("1e50");
  p.a.buyables[11] = new Decimal(3);
  p.a.buyables[31] = new Decimal(3);
  p.a.dsMult = new Decimal(5);
  p.a.buyables[32] = new Decimal(2);   // DB
  p.a.buyables[34] = new Decimal(4);   // TB
  p.a.buyables[33] = new Decimal(6);   // G
  p.ctn["res1"] = new Decimal("1e9");
  p.ctn.points = new Decimal(50);   // 未达 100 CP 里程碑 → Ctn 保留级别 = 2
  p.ctn.upgrades = [11];            // 同级保留：CU 升级不该被 Ctn 重置清掉
  sandbox.ADI_onCtnPrestige();
  if (!p.points.eq(0)) fails.push("Ctn 重置后反物质应归 0");
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.dsMult.eq(1)) {
    fails.push("Ctn 重置应清 AD/Tkspd/DS（DS 及之前）");
  }
  if (!p.a.buyables[32].eq(2) || !p.a.buyables[34].eq(4) || !p.a.buyables[33].eq(6)) {
    fails.push("Ctn 重置不该清 DB/TB/G（Ctn 在 DB 之下）");
  }
  // YG 2026-12-02 同级保留：Ctn 重置(2) 不清 Ctn 自己的 CP/CD/res/升级
  if (!sandbox.ADI_ctnPoints().eq(50)) fails.push("Ctn 重置应保留 CP 50，实为 " + sandbox.ADI_ctnPoints().toString());
  if (!p.ctn.buyables[11].eq(3) || !p.ctn.res1.eq("1e9")) fails.push("Ctn 重置应保留 CD 购买数与 4 种资源");
  if (p.ctn.upgrades.indexOf(11) < 0) fails.push("Ctn 重置应保留自己的升级（CU）");
  if (!sandbox.ADI_infPoints().eq("1e50")) fails.push("Ctn 重置不该清 IP");
  // 连续次数保留级别=Ctn(2)：本层重置累加（旧+1），DB 及以上重置清回初值 1
  p.ctn.times = new Decimal(7); p.ctn.upgrades = [];   // CU2.1 未买 → gain=1
  sandbox.ADI_onCtnPrestige();
  if (!sandbox.ADI_ctnTimes().eq(8)) fails.push("Ctn 重置后连续次数应 7+1=8，实为 " + sandbox.ADI_ctnTimes().toString());
  sandbox.ADI_doDBReset();
  if (!sandbox.ADI_ctnTimes().eq(1)) fails.push("DB 重置应清连续次数回初值 1，实为 " + sandbox.ADI_ctnTimes().toString());
  p.ctn.times = new Decimal(1);
  // 通用保留级别框架：初始所有层级/机制的保留级别 = 重置级别；YG「同级保留」→ resetLevel > keepLevel 才清
  if (sandbox.ADI_isResetBy("db", 3) !== false || sandbox.ADI_isResetBy("ctn", 2) !== false ||
      sandbox.ADI_isResetBy("ctn", 3) !== true) fails.push("同级判定应严格 >：同级不清、更高层才清");
  if (sandbox.ADI_baseKeepLevel("ctn") !== 2 || sandbox.ADI_baseKeepLevel("db") !== 3 ||
      sandbox.ADI_baseKeepLevel("tb") !== 4 || sandbox.ADI_baseKeepLevel("g") !== 5 ||
      sandbox.ADI_baseKeepLevel("i") !== 6 || sandbox.ADI_baseKeepLevel("ad") !== 0 ||
      sandbox.ADI_baseKeepLevel("ds") !== 1) fails.push("重置级别表初始值与 AD0/DS1/Ctn2/DB3/TB4/G5/I6 不符");
  // 侧栏四层（NG / PU / QoL / 统计）：重置级别与保留级别都视为 99，不参与层级链
  for (const sideId of ["ng", "pu", "auto", "stat"]) {
    if (sandbox.ADI_baseKeepLevel(sideId) !== 99 || sandbox.ADI_keepLevel(sideId) !== 99) {
      fails.push(sideId + " 的重置/保留级别应为 99，实为 " + sandbox.ADI_baseKeepLevel(sideId) + "/" + sandbox.ADI_keepLevel(sideId));
    }
    if (sandbox.ADI_isResetBy(sideId, 7) !== false) fails.push(sideId + " 不该被最高游戏层级 E(7) 重置");
  }
  // 三类挑战保留级别 = I(6)（YG 2026-12-03）；支线 ER/EC/Dlt = E(7)；E 重置列表由 ADI_isResetBy 统一判定
  if (sandbox.ADI_baseKeepLevel("ch") !== 6 || sandbox.ADI_baseKeepLevel("ic") !== 6 ||
      sandbox.ADI_baseKeepLevel("cc") !== 6 || sandbox.ADI_baseKeepLevel("er") !== 7 ||
      sandbox.ADI_baseKeepLevel("ec") !== 7 || sandbox.ADI_baseKeepLevel("dlt") !== 7) {
    fails.push("保留级别应为 ch/ic/cc=6、ER7 / EC7 / Dlt7");
  }
  const eResetIds = sandbox.ADI_eResetLayers();
  for (const keepId of ["e", "er", "ec", "dlt", "stat", "pu", "ng", "auto"]) {
    if (eResetIds.indexOf(keepId) >= 0) fails.push("E 重置不该清同级的 " + keepId);
  }
  if (eResetIds.indexOf("a") < 0 || eResetIds.indexOf("ctn") < 0 || eResetIds.indexOf("cc") < 0) {
    fails.push("E 重置应清 a/ctn/cc（保留级别低于 7）");
  }
  // 未达成里程碑（CP<100）：Ctn 保留级别=2，Ctn/DB/TB/G/I 都清
  const seedCtn = function (cp) {
    p.ctn.points = new Decimal(cp);
    p.ctn.buyables[12] = new Decimal(2);
    p.ctn["res2"] = new Decimal("1e7");
  };
  const ctnCleared = function (who) {
    if (!sandbox.ADI_ctnPoints().eq(0) || !p.ctn.buyables[12].eq(0) || !p.ctn.res2.eq(0)) {
      fails.push(who + " 重置应连带清 Ctn 全部（CP+CD+res）");
    }
  };
  const ctnKept = function (who) {
    if (sandbox.ADI_ctnPoints().lt(1) || !p.ctn.buyables[12].eq(2) || !p.ctn.res2.eq("1e7")) {
      fails.push(who + " 重置不该清 Ctn（保留级别已提高）");
    }
  };
  seedCtn(50); sandbox.ADI_doGalaxyReset(); ctnCleared("G");
  seedCtn(50); sandbox.ADI_doTBReset(); ctnCleared("TB");
  seedCtn(50); sandbox.ADI_doDBReset(); ctnCleared("DB");
  seedCtn(50); p.points = new Decimal("1.79e308"); sandbox.ADI_doInfReset(); ctnCleared("I");
  // 里程碑 1：100 CP → Ctn 保留级别提到 TB(4)，Ctn/DB 不清、TB/G/I 清
  seedCtn(100);
  if (sandbox.ADI_keepLevel("ctn") !== 4) fails.push("100 CP 时 Ctn 保留级别应为 TB(4)，实为 " + sandbox.ADI_keepLevel("ctn"));
  seedCtn(100); sandbox.ADI_onCtnPrestige(); ctnKept("Ctn");
  seedCtn(100); sandbox.ADI_doDBReset(); ctnKept("DB");
  seedCtn(100); sandbox.ADI_doTBReset(); ctnKept("TB");   // 同级保留：保留级别 TB(4)，TB 重置也不清
  seedCtn(100); sandbox.ADI_doGalaxyReset(); ctnCleared("G");
  // 里程碑 2：1e10 CP → Ctn 保留级别提到 G(5)，Ctn/DB/TB 不清、G/I 清
  seedCtn("1e10");
  if (sandbox.ADI_keepLevel("ctn") !== 5) fails.push("1e10 CP 时 Ctn 保留级别应为 G(5)，实为 " + sandbox.ADI_keepLevel("ctn"));
  seedCtn("1e10"); sandbox.ADI_onCtnPrestige(); ctnKept("Ctn");
  seedCtn("1e10"); sandbox.ADI_doDBReset(); ctnKept("DB");
  seedCtn("1e10"); sandbox.ADI_doTBReset(); ctnKept("TB");
  seedCtn("1e10"); sandbox.ADI_doGalaxyReset(); ctnKept("G");   // 同级保留：保留级别 G(5)，G 重置也不清
  seedCtn("1e10"); p.points = new Decimal("1.79e308"); sandbox.ADI_doInfReset(); ctnCleared("I");   // I=6 高于 G 级保留
  // 挑战进出：普通/IC 重置级别 = I(6)，清 Ctn；CC 仍为 G(5)，Ctn 保留 G(5) 时同级不清
  seedCtn(50); sandbox.ADI_fullReset(); ctnCleared("C 挑战");
  seedCtn("1e10"); sandbox.ADI_fullReset(); ctnCleared("IC 挑战");
  seedCtn("1e10"); sandbox.ADI_ccReset(); ctnKept("CC 挑战");
  {
    const snapCc4 = p.cc.challenges[21];
    p.cc.challenges[21] = 1;
    seedCtn("1e10"); sandbox.ADI_ccReset(); ctnKept("CC4B");
    p.cc.challenges[21] = snapCc4;
  }
  // 当前 CP 实时判定：掉回门槛以下保留级别回退
  seedCtn(50);
  if (sandbox.ADI_keepLevel("ctn") !== 2) fails.push("CP 掉回 50 后 Ctn 保留级别应回退到 2");
  p.a.buyables[24] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.ctn.points = new Decimal(0);
  for (let i = 1; i <= 4; i++) { p.ctn.buyables[10 + i] = new Decimal(0); p.ctn["res" + i] = new Decimal(0); }
  // 连续层升级：5 个 CBuyable + 10 个 CU，价格公式 + 效果 + 消耗资源映射
  const cBuyables = sandbox.ADI_cBuyables(), cUpgrades = sandbox.ADI_cuUpgrades();
  const cBuyIds = Object.keys(cBuyables).map(Number).sort((a, b) => a - b);
  const cUpgIds = Object.keys(cUpgrades).map(Number).sort((a, b) => a - b);
  if (cBuyIds.length !== 5) fails.push("CBuyable 应有 5 个，实为 " + cBuyIds.length);
  if (cUpgIds.length !== 10) fails.push("CU 应有 10 个，实为 " + cUpgIds.length);
  // 价格公式：pcs=0 时首价 = 100^0=1 / 10^0×5^0=1 / 1e5^0=1 / 125^0×16^0=1 / 1e15^0×1000^0=1
  for (let i = 1; i <= 5; i++) {
    const b = cBuyables[cBuyIds[i - 1]];
    if (b.title !== "CtnB" + i + ".1") fails.push("CtnB" + i + ".1 标题不符");
    if (!sandbox.ADI_cbCost(i).eq(1)) fails.push("CtnB" + i + ".1 首价应为 1，实为 " + sandbox.ADI_cbCost(i).toString());
    // canAfford 读当前资源余额：临时给 1 验证够钱时可买
    if (i === 1) p.ctn.points = new Decimal(1); else p.ctn["res" + (i - 1)] = new Decimal(1);
    if (!b.canAfford()) fails.push("CtnB" + i + ".1 余额 1 时首价应买得起");
    if (i === 1) p.ctn.points = new Decimal(0); else p.ctn["res" + (i - 1)] = new Decimal(0);
    for (let j = 1; j <= 2; j++) {
      const u = cUpgrades[cUpgIds[2 * (i - 1) + j - 1]];
      if (u.title !== "CU" + i + "." + j) fails.push("CU" + i + "." + j + " 标题不符");
      if (u.currencyDisplayName !== sandbox.ADI_cGroupResource(i)) fails.push("CU" + i + "." + j + " 消耗资源名不符");
      const expectName = i === 1 ? "points" : "res" + (i - 1);
      if (u.currencyInternalName !== expectName) fails.push("CU" + i + "." + j + " 消耗字段不符");
    }
  }
  // YG 2026-12-02：Ctn 升级/CBuyable 显示当前效果；CD 显示产量
  for (const bId of [11, 12, 13, 14]) {
    const txt = sandbox.layers.ctn.buyables[bId].display();
    if (txt.indexOf("产量 ") < 0 || txt.indexOf("/s") < 0) fails.push("CD" + (bId - 10) + " 按钮应显示产量");
  }
  for (let i = 1; i <= 5; i++) {
    const txt = sandbox.layers.ctn.buyables[sandbox.ADI_cBuyId(i)].display();
    if (txt.indexOf("当前：") < 0) fails.push("CtnB" + i + ".1 按钮应显示当前效果");
  }
  for (const uId of cUpgIds) {
    const u = sandbox.layers.ctn.upgrades[uId];
    if (typeof u.effectDisplay !== "function") fails.push("CU" + uId + " 缺 effectDisplay（当前效果）");
    else if (!String(u.effectDisplay())) fails.push("CU" + uId + " 当前效果为空");
  }
  // CU 固定价格表
  const cuCosts = {11:100,12:1e6,13:100,14:"1e24",15:141,16:"1.414e21",17:271,18:"2.718e28",19:314,20:"3.14e31"};
  for (const id in cuCosts) {
    if (!cUpgrades[id] || !cUpgrades[id].cost.eq(cuCosts[id])) fails.push("CU" + id + " 价格不符");
  }
  // CU 效果：未买中性、买后生效（用数字 id 写入 upgrades）
  p.ctn.upgrades = [];
  if (!sandbox.ADI_cu11Mult().eq(1) || !sandbox.ADI_cu12Mult().eq(1) ||
      !sandbox.ADI_cu21Mult().eq(1) || !sandbox.ADI_cu51A8Exp().eq(0.5) ||
      !sandbox.ADI_cu41AdCostPow().eq(1)) fails.push("CU 未买时应为中性值");
  p.ctn.upgrades = [11, 12, 13, 14, 15, 17, 19];   // CU1.1/1.2/2.1/2.2/3.1/4.1/5.1
  p.ctn.times = new Decimal(3);
  if (!sandbox.ADI_cu11Mult().sub(new Decimal(1).add(new Decimal(3).times(0.2)).pow(4)).abs().lt(1e-8)) fails.push("CU1.1 应为 (1+0.2×3)^4");
  if (!sandbox.ADI_cu51A8Exp().eq(0.65)) fails.push("CU5.1 应把 A8D 指数改 0.65（底数与指数都加）");
  if (!sandbox.ADI_cu41AdCostPow().eq(0.98)) fails.push("CU4.1 应把 ADcost 幂改 0.98");
  if (!sandbox.ADI_cu22TBCoefAdd().eq(3)) fails.push("CU2.2 应给 TB 第二效果系数 +3");
  if (!sandbox.ADI_cu31TsBaseDiv().eq(9)) fails.push("CU3.1 应把 Ts Basecost ÷9");
  p.ctn.upgrades = [];
  p.ctn.times = new Decimal(1);
  // 连续次数 gain：初值 1，未买 CU2.1 时每次 +1
  if (!sandbox.ADI_ctnTimes().eq(1) || !sandbox.ADI_ctnTimesGain().eq(1)) fails.push("连续次数初值/基础 gain 应为 1");
  if (!layers.ctn.upgrades[13].cost.eq(100) || !layers.ctn.upgrades[19].cost.eq(314)) {
    fails.push("CU2.1/CU5.1 价格应为 100/314");
  }
  // CtnB 价格增长：pcs=1 时各价格
  p.ctn.buyables[21] = new Decimal(1); p.ctn.buyables[22] = new Decimal(1);
  p.ctn.buyables[23] = new Decimal(1); p.ctn.buyables[24] = new Decimal(1); p.ctn.buyables[25] = new Decimal(1);
  const cbWant = [new Decimal(100), new Decimal(10).times(new Decimal(5).pow(new Decimal(0.25).pow(2))),
    new Decimal(125), new Decimal(1e4).times(343), new Decimal(125).times(36)];
  for (let i = 1; i <= 5; i++) {
    if (!sandbox.ADI_cbCost(i).sub(cbWant[i - 1]).abs().div(cbWant[i - 1]).lt(1e-9)) {
      fails.push("CtnB" + i + ".1 二级价格不符：期望 " + cbWant[i - 1].toString() + " 实为 " + sandbox.ADI_cbCost(i).toString());
    }
  }
  // 剩余效果函数：CtnB1.1/2.1/3.1/4.1/5.1 与 CU1.2/2.1/3.2/4.2/5.2（给资源后应为非中性）
  p.ctn["res1"] = new Decimal(100); p.ctn["res2"] = new Decimal(10); p.ctn["res3"] = new Decimal(1000); p.ctn["res4"] = new Decimal(5);
  p.ctn.buyables[21] = new Decimal(2); p.ctn.buyables[22] = new Decimal(2);
  p.ctn.buyables[23] = new Decimal(2); p.ctn.buyables[24] = new Decimal(2); p.ctn.buyables[25] = new Decimal(2);
  p.ctn.upgrades = [12, 13, 16, 18, 20];   // CU1.2 / CU2.1 / CU3.2 / CU4.2 / CU5.2
  p.a.buyables[24] = new Decimal(5);   // A8D：供 CU2.1
  p.a.buyables[31] = new Decimal(3);   // Tkspd：供 CU3.2
  {
    const cb11Want = new Decimal(0.25).times(sandbox.ADI_cbEffPcs(1).pow(0.5));
    if (!sandbox.ADI_cb11MultpPAdd().sub(cb11Want).abs().div(cb11Want).lt(1e-9)) fails.push("CtnB1.1 应为 0.25×effPcs^0.5");
  }
  if (!sandbox.ADI_cb21AdMult().gt(1)) fails.push("CtnB2.1 效果应 >1");
  if (!sandbox.ADI_cb31TsMultpPAdd().sub(new Decimal(2).times(0.003)).abs().lt(1e-9)) fails.push("CtnB3.1 效果应为 0.003×effPcs");
  {
    let prod = sandbox.ADI_ctnPoints().add(100).log10();
    for (let i = 1; i <= 4; i++) prod = prod.times(sandbox.ADI_cdRes(i).add(100).log10());
    const want41 = prod.pow(sandbox.ADI_cbEffPcs(4).times(0.5));
    if (!sandbox.ADI_cb41CdMult().sub(want41).abs().div(want41).lt(1e-9)) fails.push("CtnB4.1 应为 [lg(100+CP)×∏lg(100+res)]^(0.5×effPcs)");
  }
  {
    const cb51Want = sandbox.ADI_cdRes(4).pow(sandbox.ADI_cbEffPcs(5).pow(0.5).times(0.25));
    if (!sandbox.ADI_cb51IpGainMult().sub(cb51Want).abs().div(cb51Want).lt(1e-9)) fails.push("CtnB5.1 应为 circle^(0.25×effPcs^0.5)");
  }
  let cbEffSum = new Decimal(0);
  for (let i = 1; i <= 5; i++) cbEffSum = cbEffSum.add(sandbox.ADI_cbEffPcs(i));
  let cu12EffSum = cbEffSum;
  for (let i = 1; i <= 4; i++) cu12EffSum = cu12EffSum.add(sandbox.ADI_cdEffPcs(i));
  const cu12Want = new Decimal(1.2).pow(cu12EffSum);
  if (!sandbox.ADI_cu12Mult().sub(cu12Want).abs().div(cu12Want).lt(1e-9)) fails.push("CU1.2 应为 1.2^(5个CBuyable + 4个CD 的 effPcs 总和)，实为 " + sandbox.ADI_cu12Mult().toString());
  {
    const cdEffWant = sandbox.ADI_effPcs("ctn", sandbox.ADI_cdBuyableId(1));
    if (!sandbox.ADI_cdAmt(1).sub(cdEffWant).abs().lt(1e-9)) fails.push("CD 效果数量应只为自己的 effPcs");
  }
  if (!sandbox.ADI_cu21Mult().gt(0)) fails.push("CU2.1 效果应 >0");
  {
    const cu32Want = sandbox.ADI_tsEffPcs().pow(new Decimal(0.5).add(sandbox.ADI_gPcs().times(0.02)));
    if (!sandbox.ADI_cu32IdMult().sub(cu32Want).abs().div(cu32Want).lt(1e-9)) fails.push("CU3.2 应为 TsEffPcs^(0.5+0.02×星系)");
  }
  {
    const cu42Want = sandbox.ADI_cdRes(3).add(100).log10().pow(0.75).times(0.01);
    if (!sandbox.ADI_cu42RepPowerAdd().sub(cu42Want).abs().div(cu42Want).lt(1e-9)) fails.push("CU4.2 应为 0.01×(lg(100+Exponent))^0.75");
  }
  if (!sandbox.ADI_cu52GBaseAdd().eq(0.005)) fails.push("CU5.2 应给星系底数 +0.005");
  // 还原
  p.ctn.upgrades = []; p.ctn.times = new Decimal(1);
  p.a.buyables[24] = new Decimal(0); p.a.buyables[31] = new Decimal(0);
  for (let i = 1; i <= 5; i++) { p.ctn.buyables[20 + i] = new Decimal(0); p.ctn["res" + i] = new Decimal(0); }

  // 永恒 E：层已注册、级别 7 > I 的 6、EP gain = 9^(lg(IP)/300)、门槛 IP≥1e308、永恒次数
  if (!layers.e) fails.push("永恒层 e 未注册");
  // YG 2026-12-02：Ctn 右侧 CC；E 右侧 ER / EC / Dlt（骨架占位，位置与显示条件固定）
  const sideNodes = [
    { id: "cc",  name: "连续挑战", symbol: "CC",  displayRow: 1, position: 1 },
    { id: "er",  name: "永恒研究", symbol: "ER",  displayRow: 3, position: 1 },
    { id: "ec",  name: "永恒挑战", symbol: "EC",  displayRow: 3, position: 2 },
    { id: "dlt", name: "时间膨胀", symbol: "Dlt", displayRow: 3, position: 3 },
  ];
  for (const n of sideNodes) {
    const def = layers[n.id];
    if (!def) { fails.push("层 " + n.id + " 未注册"); continue; }
    if (def.name !== n.name || def.symbol !== n.symbol) fails.push(n.id + " 显示名/符号不符");
    if (def.displayRow !== n.displayRow || def.position !== n.position) {
      fails.push(n.id + " 树位置应为 displayRow " + n.displayRow + " / position " + n.position);
    }
    if ((def.type || "none") !== "none" || !def.tooltip) fails.push(n.id + " 应为自带 tooltip 的占位层");
  }
  if ((layers.ctn.branches || []).indexOf("cc") < 0) fails.push("ctn.branches 应含 cc（右侧支线）");
  if ((layers.e.branches || []).join(",") !== "er,ec,dlt") fails.push("e.branches 应为 er,ec,dlt");
  if (sandbox.ADI_baseKeepLevel("e") !== 7 || sandbox.ADI_keepLevel("e") !== 7) fails.push("E 保留级别应为 7");
  if (sandbox.ADI_baseKeepLevel("eTimes") !== 7 || sandbox.ADI_baseKeepLevel("ctnTimes") !== 2 ||
      sandbox.ADI_baseKeepLevel("infTimes") !== 6) fails.push("三种次数的保留级别应等于所属层级 2/6/7");
  // EP gain：IP=1e300 → 9^1=9；IP=1e600 → 9^2=81
  p.inf.points = new Decimal("1e300");
  if (!sandbox.ADI_eternityGain().sub(9).abs().lt(1e-9)) fails.push("EP gain(IP=1e300) 应为 9，实为 " + sandbox.ADI_eternityGain().toString());
  if (sandbox.ADI_canEternity() !== false) fails.push("IP=1e300 不该达到永恒门槛");
  p.inf.points = new Decimal("1e308");
  if (sandbox.ADI_canEternity() !== true) fails.push("IP=1e308 应达到永恒门槛");
  if (!sandbox.ADI_eternityGain().sub(new Decimal(9).pow(1.0266666666666666)).abs().div(9).lt(1e-9)) {
    fails.push("EP gain(IP=1e308) 应为 9^(308/300)");
  }
  // 永恒次数：初值 0、E 重置累加 +1、NG 清回 0
  if (!sandbox.ADI_eternityTimes().eq(0)) fails.push("永恒次数初值应为 0");
  p.e.times = new Decimal(5);
  p.ctn.points = new Decimal("1e50"); p.ctn.buyables[11] = new Decimal(2);
  p.inf.points = new Decimal("1e50"); p.inf.times = new Decimal(9);
  p.rep.points = new Decimal("1e50");
  p.a.buyables[11] = new Decimal(3);
  p.points = new Decimal("1e50");
  sandbox.ADI_onEternityPrestige();
  // Rep 的 startData 初值是 1（复制品数量初值），重置后回到 1 即为清干净
  if (!p.points.eq(0) || !p.ctn.points.eq(0) || !p.ctn.buyables[11].eq(0) ||
      !p.inf.points.eq(0) || !p.inf.times.eq(0) || !p.rep.points.eq(1) || !p.a.buyables[11].eq(0)) {
    fails.push("E 重置应清 I 及以下全部（a/ctn/inf/rep）");
  }
  if (!sandbox.ADI_eternityTimes().eq(6)) fails.push("E 重置后永恒次数应 5+1=6，实为 " + sandbox.ADI_eternityTimes().toString());
  p.ng.points = new Decimal(3);
  sandbox.ADI_doNGReset();
  if (!sandbox.ADI_ngPoints().eq(3)) fails.push("NG 重置不该清 NG 点");
  if (!sandbox.ADI_eternityTimes().eq(0)) fails.push("NG 应清永恒次数回初值 0，实为 " + sandbox.ADI_eternityTimes().toString());
  p.ng.points = new Decimal(0);
  p.ctn.points = new Decimal(0);
  for (let i = 1; i <= 4; i++) { p.ctn.buyables[10 + i] = new Decimal(0); p.ctn["res" + i] = new Decimal(0); }

  // ⑳ 时间维度 TD1–TD8 / 时间碎片 / 6×6 永恒研究 ER / 永恒定理 ET
  {
    const snapShards = p.e.shards, snapTs = p.a.buyables[31], snapET = p.er.points;
    const snapEtBuy = {}, snapEtRes = [p.points, sandbox.ADI_infPoints(), sandbox.ADI_ctnPoints(), sandbox.ADI_eternityPoints()];
    for (const k in (p.er.buyables || {})) snapEtBuy[k] = p.er.buyables[k];
    const snapEbuy = {}, snapTdProd = {};
    for (const k in p.e.buyables) snapEbuy[k] = p.e.buyables[k];
    for (let i = 1; i <= 8; i++) snapTdProd[i] = p.e["tdProd" + i];
    if (!sandbox.ADI_timeShards().eq(0)) fails.push("时间碎片初值应为 0");
    if (!sandbox.ADI_tsShardEffPcs().eq(0)) fails.push("0 碎片时 Tickspeed 不该吃到加成");
    p.e.shards = new Decimal(90);
    const want = new Decimal(2).pow(0.85).times(7);
    if (!sandbox.ADI_tsShardEffPcs().sub(want).abs().lt(1e-9)) fails.push("碎片加成应为 7×(lg(10+TS))^0.85");
    p.a.buyables[31] = new Decimal(0);
    if (!sandbox.ADI_effPcs("a", 31).sub(want).abs().lt(1e-9)) fails.push("Ts 效果 pcs 应加碎片加成");
    // TD 链式：TD2 两级生产 1 秒 → TD1 累积 2，不给碎片
    for (let i = 1; i <= 8; i++) {
      p.e["tdProd" + i] = new Decimal(0);
      p.e.buyables[sandbox.ADI_tdBuyableId(i)] = new Decimal(0);
    }
    p.e.buyables[sandbox.ADI_tdBuyableId(2)] = new Decimal(2);
    const beforeChain = sandbox.ADI_timeShards();
    sandbox.ADI_tdProduce(1);
    if (!sandbox.ADI_tdProdAmt(1).eq(8)) fails.push("TD2→TD1 链式 1 秒应产 2×MultpP4=8");
    if (!sandbox.ADI_timeShards().sub(beforeChain).sub(24).abs().lt(1e-9)) fails.push("同 tick 内 TD1 应把刚产的 8 再 ×MultpP3 转成 24 碎片");
    // 重置累积后：TD1 购买 1 级 + TD2 本 tick 产 8 → TD1 数量 9 ×MultpP3 → 碎片 +27
    p.e.tdProd1 = new Decimal(0);
    p.e.buyables[11] = new Decimal(1);
    const afterFirst = sandbox.ADI_timeShards();
    sandbox.ADI_tdProduce(1);
    if (!sandbox.ADI_timeShards().sub(afterFirst).sub(27).abs().lt(1e-9)) fails.push("TD1→碎片 1 秒应产 27，实为 " + sandbox.ADI_timeShards().sub(afterFirst).toString());
    const tdIds = Object.keys(p.e.buyables).filter(function (k) { return !isNaN(k) && +k < 30 });
    if (tdIds.length !== 8) fails.push("TD 应有 8 个 buyable，实为 " + tdIds.length);
    // EU1.1–2.3 / EB1.1–1.3 效果与价格
    const snapEups = p.e.upgrades.slice(), snapEP = p.e.points, snapETimes = p.e.times;
    const snapInfTimes = p.inf.times, snapPlay = p.timePlayed, snapEB = {};
    for (const id of [31, 32, 33]) snapEB[id] = p.e.buyables[id];
    const eu11ChSnap = p.ch.activeChallenge, eu11IcSnap = p.ic.activeChallenge, eu11AmSnap = p.points;
    p.ch.activeChallenge = null; p.ic.activeChallenge = null;
    p.points = new Decimal("1e300");
    p.e.upgrades = [12, 13, 21, 22, 23];   // 除 EU1.1 外全保留，避免 EU2.3 干扰 IP gain
    p.e.points = new Decimal(1000);
    const eu11A8Snap = p.a.buyables[24], eu11CdSnap = p.ctn.buyables[11];
    p.a.buyables[24] = new Decimal(10);    // 让 CP gain 有非零基数
    p.ctn.buyables[11] = new Decimal(1);   // 让 CD 倍率有非零基数
    const ipNoEu11 = sandbox.ADI_infIPGain();
    const cpNoEu11 = sandbox.ADI_ctnGain();
    const cdNoEu11 = sandbox.ADI_cdMult(1);
    p.e.upgrades = [11, 12, 13, 21, 22, 23];
    p.e.points = new Decimal(1000); p.e.times = new Decimal(2);
    p.inf.times = new Decimal(9); p.timePlayed = 7200;
    const eu11Want = new Decimal(1100).log10().pow(2);
    if (!sandbox.ADI_euEffect(11).sub(eu11Want).abs().div(eu11Want).lt(1e-9)) fails.push("EU1.1 应 ×lg(100+当前EP)^2");
    if (!sandbox.ADI_infIPGain().sub(ipNoEu11.times(eu11Want)).abs().div(ipNoEu11.times(eu11Want)).lt(1e-9)) fails.push("EU1.1 也应乘进 IP gain");
    if (!sandbox.ADI_ctnGain().sub(cpNoEu11.times(eu11Want)).abs().div(cpNoEu11.times(eu11Want)).lt(1e-9)) fails.push("EU1.1 也应乘进 CP gain");
    if (!sandbox.ADI_cdMult(1).sub(cdNoEu11.times(eu11Want)).abs().div(cdNoEu11.times(eu11Want)).lt(1e-9)) fails.push("EU1.1 也应乘进 CD 倍率");
    if (!sandbox.ADI_euEffect(12).eq(9)) fails.push("EU1.2 应 ×(1+永恒次数)^2=9");
    if (!sandbox.ADI_euEffect(13)) fails.push("EU1.3 应解锁 IP 买 A8D");
    if (!sandbox.ADI_euEffect(21).sub(new Decimal(109).log10()).abs().lt(1e-9)) fails.push("EU2.1 应 ×lg(100+无限次数)");
    if (!sandbox.ADI_euEffect(22).eq(4)) fails.push("EU2.2 应 ×游玩小时2×永恒次数2=4");
    if (!sandbox.ADI_euEffect(23).sub(new Decimal(1100).log10().pow(0.75)).abs().lt(1e-9)) fails.push("EU2.3 应 +(lg(100+EP))^0.75");
    p.e.upgrades = [];
    for (const id of [31, 32, 33]) p.e.buyables[id] = new Decimal(1);
    if (!sandbox.ADI_ebEffect(31).eq(3)) fails.push("EB1.1 一级应 ×3^(1^0.9)=3");
    if (!sandbox.ADI_ebEffect(32).sub(0.05).abs().lt(1e-9)) fails.push("EB1.2 一级应给 IPB1.3 底数 +0.05");
    if (!sandbox.ADI_ebEffect(33).sub(1.05).abs().lt(1e-9)) fails.push("EB1.3 一级应 ×1.05");
    if (!sandbox.ADI_ebCost(33).sub(new Decimal(10).pow(new Decimal(3).add(new Decimal(2).pow(0.1)))).abs().lt(1e-6)) fails.push("EB1.3 一级价格应为 10^(3+2^0.1)");
    p.e.buyables[11] = new Decimal(0);
    if (!sandbox.ADI_tdCost(1).eq(10)) fails.push("T1D 首价应为 10，实为 " + sandbox.ADI_tdCost(1).toString());
    if (!sandbox.ADI_tdCost(8).eq(new Decimal("1e50"))) fails.push("T8D 首价应为 1e50");
    p.e.upgrades = snapEups; p.e.points = snapEP; p.e.times = snapETimes;
    p.inf.times = snapInfTimes; p.timePlayed = snapPlay; p.a.buyables[24] = eu11A8Snap; p.ctn.buyables[11] = eu11CdSnap;
    p.ch.activeChallenge = eu11ChSnap; p.ic.activeChallenge = eu11IcSnap; p.points = eu11AmSnap;
    for (const id of [31, 32, 33]) p.e.buyables[id] = snapEB[id];
    if (layers.er.upgrades) fails.push("ER 主页不应再挂研究网格（两页表已拆到嵌入层）");
    const trs1 = layers.ert1 && layers.ert1.upgrades, trs2 = layers.ert2 && layers.ert2.upgrades;
    if (!trs1 || !trs2) fails.push("ER 两页表缺嵌入层 ert1/ert2 的 upgrades");
    else {
      const ids1 = Object.keys(trs1).filter(function (k) { return !isNaN(k) });
      const ids2 = Object.keys(trs2).filter(function (k) { return !isNaN(k) });
      if (ids1.length !== 30 || trs1.rows !== 6 || trs1.cols !== 5) fails.push("表1 应严格 6 行×5 列=30 项");
      if (ids2.length !== 30 || trs2.rows !== 5 || trs2.cols !== 6) fails.push("表2 应严格 5 行×6 列=30 项（表1 转置）");
      for (const id of [11, 15, 61, 65]) if (!trs1[id]) fails.push("表1 缺节点 " + id);
      for (const id of [11, 16, 51, 56]) if (!trs2[id]) fails.push("表2 缺节点 " + id);
      if (trs1[11].title !== "1.1.1") fails.push("表1 首节点标题应为 1.1.1");
    if (typeof trs1[11].cost !== "function") fails.push("ER1.1 应为花 ET 的可购买研究节点");
    if (trs2[11].title !== "2.1.1" || typeof trs2[11].cost !== "function") fails.push("表2 首节点应为可购买的研究节点");
      if (trs2[11].title !== "2.1.1" || typeof trs2[11].cost !== "function") fails.push("表2 首节点应为可购买的研究节点");
      if (trs1[23].title !== "1.2.3" || trs2[32].title !== "2.3.2") fails.push("表2 应为表1 的转置（节点名随表号+行列位置变化）");
    if (typeof trs2[11].cost !== "function") fails.push("ER2.1 应为花 ET 的可购买研究节点");
    }
    // ER 表1 第1行：价格公式与 5 条效果
    {
      const snapERUp = p.ert1.upgrades.slice(), snapET = p.er.points;
      p.ert1.upgrades = [];
      if (!sandbox.ADI_erCost(1).eq(1)) fails.push("ER0 已购数=0 时标价应等于基础价");
      if (!sandbox.ADI_erExtraCost().eq(0)) fails.push("ER0 已购数=0 时递增项应为 0");
      p.ert1.upgrades = [11];
      if (!sandbox.ADI_erCost(1).eq(1)) fails.push("ER 标价应恒等于基础价（递增项单独扣）");
      if (!sandbox.ADI_erExtraCost().eq(new Decimal(0.52))) fails.push("ER1 已购数=1 递增项应为 0.52");
      {
        const snapNG2 = p.ng && p.ng.points;
        if (p.ng) p.ng.points = new Decimal(4);
        // n' = 1×(1+0.025×4)=1.1 → 1.1×(0.5+0.022)=0.5742
        if (!sandbox.ADI_erExtraCost().eq(new Decimal(1.1).times(new Decimal(0.5).add(new Decimal(1.1).times(0.02))))) fails.push("ER 递增项应乘 (1+0.025×NG点)");
        if (p.ng) p.ng.points = snapNG2;
      }
      p.ert1.upgrades = [];
      const ds = sandbox.ADI_dsMult().add(10).log10().pow(0.1);
      const tdBase = sandbox.ADI_effPcs("e", 11);
      p.ert1.upgrades = [11];
      if (!sandbox.ADI_effPcs("e", 11).sub(tdBase).sub(ds).abs().lt(1e-9)) fails.push("ER1.1 应给 T1D effPcs +(lg(10+DSMult))^0.1");
      const a8Base = (function(){ p.ert1.upgrades=[]; return sandbox.ADI_effPcs("a", 24) })();
      p.ert1.upgrades = [12];
      if (!sandbox.ADI_effPcs("a", 24).sub(a8Base.times(1.02)).abs().div(a8Base.max(1)).lt(1e-9)) fails.push("ER1.2 应给 A8D effPcs ×1.02");
      p.ert1.upgrades = [13];
      const cdBase = (function(){ p.ert1.upgrades=[]; return sandbox.ADI_cdMult(1) })();
      p.ert1.upgrades = [13];
      if (!sandbox.ADI_cdMult(1).sub(cdBase.times(2)).abs().div(cdBase).lt(1e-9)) fails.push("ER1.3 应给连续维度 MultpP ×2");
      p.ert1.upgrades = [];
      // 表2 第1行六项（逐个购买比对前后）
      const snapERT2 = p.ert2.upgrades.slice();
      function withER2(id, fn) { p.ert2.upgrades = [id]; const r = fn(); p.ert2.upgrades = []; return r }
      const it0 = sandbox.ADI_infTimes();
      p.inf.upgrades = [];  // 关掉 IU2.1 才能看 ER2.1 对底数的影响（用 iu21 shim 间接测太绕，改测函数本身）
      p.ert2.upgrades = [11];
      if (!sandbox.ADI_iu21Effect().eq(0)) fails.push("ER2.1 未买 IU2.1 时应仍为 0");
      p.ert2.upgrades = [];
      // ER2.1.1：无限次数在所有效果公式中按 ^3（效果取值，原始次数不变）
      {
        const snapT = p.inf.times;
        p.inf.times = new Decimal(2);
        p.ert2.upgrades = [];
        if (!sandbox.ADI_infTimesEff().eq(2)) fails.push("ER2.1.1 未买时效果用无限次数应等于原值");
        if (!sandbox.ADI_infTimes().eq(2)) fails.push("ER2.1.1 不应改原始无限次数");
        p.ert2.upgrades = [11];
        if (!sandbox.ADI_infTimesEff().eq(8)) fails.push("ER2.1.1 买后无限次数在效果公式中应为 ^3");
        p.ert2.upgrades = [];
        p.inf.times = snapT;
      }
      const dsBase = sandbox.ADI_dsMult();
      if (!withER2(12, sandbox.ADI_dsMult).sub(dsBase.pow(1.15)).abs().lt(1e-9)) fails.push("ER2.2 应给 DSMult^1.15");
      const dbBase = sandbox.ADI_dbMult();
      if (!withER2(13, sandbox.ADI_dbMult).sub(dbBase.pow(1.1)).abs().div(dbBase).lt(1e-9)) fails.push("ER2.3 应给 DBMult^1.1");
      if (!withER2(14, sandbox.ADI_tbEff1Coef).sub(sandbox.ADI_tbEff1Coef().add(0.5)).abs().lt(1e-9)) fails.push("ER2.4 第一效果系数应 +0.5");
      if (!withER2(14, sandbox.ADI_tbEff2Coef).sub(sandbox.ADI_tbEff2Coef().add(1)).abs().lt(1e-9)) fails.push("ER2.4 第二效果系数应 +1");
      p.a.buyables[33] = new Decimal(3);   // G costPcs>0 时 Basecost 才进价格
      const gBase = sandbox.ADI_gCost();
      if (!withER2(15, sandbox.ADI_gCost).lt(gBase)) fails.push("ER2.5 应降低 G Basecost");
      p.a.buyables[33] = new Decimal(0);
      const repBase = sandbox.ADI_repInterval();
      if (!withER2(16, sandbox.ADI_repInterval).sub(repBase.div(8)).abs().div(repBase).lt(1e-9)) fails.push("ER2.6 应给复制速度 ×8（间隔 ÷8）");
      // 表1 第6行：Rep → （62 / 63 / 64 / 65）
      {
        const snapRep6 = p.rep.points, snapA86 = p.a.buyables[24], snapIP6 = p.inf.points;
        p.rep.points = new Decimal(100);
        p.a.buyables[24] = new Decimal(5);
        p.inf.points = new Decimal("1e400");
        p.ert1.upgrades = [];
        const adCostB = sandbox.ADI_dimCost(1);
        const cpB = sandbox.ADI_ctnGain();
        const idB = sandbox.ADI_ID1mult();
        const epB = sandbox.ADI_eternityGain();
        p.ert1.upgrades = [62];
        if (!sandbox.ADI_dimCost(1).sub(adCostB.div(100)).abs().div(adCostB.max(1)).lt(1e-9)) fails.push("ER6.2 应让 ADcost ÷ Rep");
        p.ert1.upgrades = [63];
        if (!sandbox.ADI_ctnGain().sub(cpB.times(new Decimal(100).pow(0.33))).abs().div(cpB.max(1)).lt(1e-9)) fails.push("ER6.3 应让 CPgain ×Rep^0.33");
        p.ert1.upgrades = [64];
        if (!sandbox.ADI_ID1mult().sub(idB.times(new Decimal(100).pow(0.12))).abs().div(idB.max(1)).lt(1e-9)) fails.push("ER6.4 应让 IDMult ×Rep^0.12");
        p.ert1.upgrades = [65];
        if (!sandbox.ADI_eternityGain().sub(epB.times(2)).abs().div(epB.max(1)).lt(1e-9)) fails.push("ER6.5 应让 EPgain ×lg(Rep)");
        p.ert1.upgrades = [];
        p.rep.points = snapRep6; p.a.buyables[24] = snapA86; p.inf.points = snapIP6;
      }
      // 表2 第6列：Rep 列（26 / 36 / 46 / 56）
      {
        const snapTs6 = p.a.buyables[31], snapEP6 = p.e.points, snapRepU6 = p.rep.buyables[12], snapPwr6 = p.inf.power;
        const snapCD6 = [p.ctn.res1, p.ctn.res2, p.ctn.res3, p.ctn.res4];
        p.a.buyables[31] = new Decimal(16);
        p.rep.buyables[12] = new Decimal(5);   // 复制能力 >1，才测得出 ^(无限力量效果)
        p.inf.power = new Decimal("1e6");       // 力量效果 >1，否则 ^1 无变化
        p.e.points = new Decimal("1e30");
        p.ctn.res1 = new Decimal(4); p.ctn.res2 = new Decimal(4);
        p.ctn.res3 = new Decimal(4); p.ctn.res4 = new Decimal(4);
        p.ert2.upgrades = [];
        const ivB = sandbox.ADI_repInterval();
        const rmB = sandbox.ADI_repMult();
        const rpB = sandbox.ADI_repPower();
        const rcB = sandbox.ADI_repCost(11);
        p.ert2.upgrades = [26];
        if (!sandbox.ADI_repInterval().lt(ivB)) fails.push("ER2.26 应让复制速度 ×Ts有效数量^0.75（间隔变小）");
        p.ert2.upgrades = [36];
        if (!sandbox.ADI_repMult().gt(rmB)) fails.push("ER2.36 应让加成口径 Rep 数量吃 Ctn4资源连乘^2");
        p.ert2.upgrades = [46];
        if (!sandbox.ADI_repPower().sub(rpB.pow(sandbox.ADI_powerExp())).abs().div(rpB.max(1)).lt(1e-9)) fails.push("ER2.46 应让复制能力 ^(Inf PWR 的指数)");
        p.ert2.upgrades = [56];
        if (!sandbox.ADI_repCost(11).sub(rcB.div(new Decimal("1e30").pow(9))).abs().div(rcB.max(1)).lt(1e-6)) fails.push("ER2.56 应让 RepU 价格 ÷ EP^9");
        p.ert2.upgrades = [];
        p.a.buyables[31] = snapTs6; p.e.points = snapEP6; p.rep.buyables[12] = snapRepU6; p.inf.power = snapPwr6;
        p.ctn.res1 = snapCD6[0]; p.ctn.res2 = snapCD6[1];
        p.ctn.res3 = snapCD6[2]; p.ctn.res4 = snapCD6[3];
      }
      // 表2 第5列：E → G（25 / 35 / 45 / 55）
      {
        const snapAM25 = p.points, snapT45 = p.inf.times, snapG55 = p.a.buyables[33];
        const snapEB = [];
        for (let i = 31; i <= 33; i++) { snapEB.push(p.e.buyables[i]); p.e.buyables[i] = new Decimal(2); }
        if (!p.ctn.buyables) p.ctn.buyables = {};
        const snapCD = [];
        for (let i = 11; i <= 14; i++) { snapCD.push(p.ctn.buyables[i]); p.ctn.buyables[i] = new Decimal(2); }
        p.a.buyables[33] = new Decimal(4);
        p.points = new Decimal("1e100");
        p.inf.times = new Decimal(3);
        p.ert2.upgrades = [];
        const e1Base = sandbox.ADI_geffect1();
        const gCostBase = sandbox.ADI_gCost();
        const gPcsBase = sandbox.ADI_effPcs("a", 33);
        const e2Base = sandbox.ADI_geffect2();
        p.ert2.upgrades = [25];
        if (!sandbox.ADI_geffect1().gt(e1Base)) fails.push("ER2.25 应抬 G 第一效果指数");
        p.ert2.upgrades = [35];
        if (!sandbox.ADI_gCost().lt(gCostBase)) fails.push("ER2.35 应降 G Startcost（CD有效数>0）");
        p.ert2.upgrades = [45];
        if (!sandbox.ADI_effPcs("a", 33).gt(gPcsBase)) fails.push("ER2.45 应给 G 有效数量 +lg(10+无限次数)");
        p.ert2.upgrades = [55];
        if (!sandbox.ADI_geffect2().gt(e2Base)) fails.push("ER2.55 应抬 G 第二效果底数（EB有效数>0）");
        p.ert2.upgrades = [];
        p.a.buyables[33] = snapG55;
        p.points = snapAM25;
        p.inf.times = snapT45;
        for (let i = 0; i < 3; i++) p.e.buyables[31 + i] = snapEB[i];
        for (let i = 0; i < 4; i++) p.ctn.buyables[11 + i] = snapCD[i];
      }
      // 表2 第2~5行第1列
      const tsBase = sandbox.ADI_effPcs("a", 31);
      if (!withER2(21, function(){ return sandbox.ADI_effPcs("a", 31) }).sub(tsBase.times(1.02)).abs().div(tsBase.max(1)).lt(1e-8)) fails.push("ER2.1 应给 Tickspeed effPcs ×1.02");
      const lgBase = sandbox.ADI_cLog10(new Decimal(100));
      if (!withER2(31, function(){ return sandbox.ADI_cLog10(new Decimal(100)) }).sub(lgBase.times(1.5)).abs().lt(1e-9)) fails.push("ER2.3 应给连续升级 log10 ×1.5");
      const idBase = sandbox.ADI_ID1mult();
      if (!withER2(41, sandbox.ADI_ID1mult).sub(idBase.times(10)).abs().div(idBase.max(1)).lt(1e-8)) fails.push("ER2.4 应给 IDMultpP ×10");
      {
        const snapIP51 = p.inf.points, snapAM51 = p.points;
        p.inf.points = new Decimal("1e400"); p.points = new Decimal("1e400");
        const epBase51 = sandbox.ADI_eternityGain();
        p.ert2.upgrades = [51];
        const factor = new Decimal(3).add(sandbox.ADI_erEffCount()).pow(2);
        const epWith51 = sandbox.ADI_eternityGain();
        p.ert2.upgrades = [];
        if (!epWith51.sub(epBase51.times(factor)).abs().div(epBase51.max(1)).lt(1e-8)) fails.push("ER2.5 应给 EPgain ×(3+ER购买数)^2");
        p.inf.points = snapIP51; p.points = snapAM51;
      }
      p.ert2.upgrades = snapERT2;
      // 表1 第2~6行第1列 + 1.4/1.5 替换效果
      function withER1(id, fn) { p.ert1.upgrades = [id]; const r = fn(); p.ert1.upgrades = []; return r }
      p.a.buyables[24] = new Decimal(5); p.a.buyables[32] = new Decimal(2);
      // 表1 第2行第2~5列（DSMult 相关）
      {
        const snapDS = p.a.dsMult;
        p.a.dsMult = new Decimal(100);
        const ds = sandbox.ADI_dsMult();
        const a7Base = sandbox.ADI_dimMultBase(1), a8Base = sandbox.ADI_dimMultBase(8);
        p.ert1.upgrades = [22];
        const a7With = sandbox.ADI_dimMultBase(1), a8With = sandbox.ADI_dimMultBase(8);
        p.ert1.upgrades = [];
        if (!a7With.sub(a7Base.times(ds.pow(0.1))).abs().div(a7Base.max(1)).lt(1e-8)) fails.push("ER2.2 应给 A1D–A7D ×DSMult^0.1");
        if (!a8With.sub(a8Base).abs().div(a8Base.max(1)).lt(1e-8)) fails.push("ER2.2 不应作用于 A8D");
        const cdBase = sandbox.ADI_cdMult(1);
        p.ert1.upgrades = [23];
        const cdWith = sandbox.ADI_cdMult(1);
        p.ert1.upgrades = [];
        if (!cdWith.sub(cdBase.times(ds.add("1e10").log10().pow(4))).abs().div(cdBase.max(1)).lt(1e-8)) fails.push("ER2.3 应给连续维度 Mult ×(lg(1e10+DSMult))^4");
        const idBase23 = sandbox.ADI_ID1mult();
        p.ert1.upgrades = [24];
        const idWith24 = sandbox.ADI_ID1mult();
        p.ert1.upgrades = [];
        if (!idWith24.sub(idBase23.times(ds.pow(0.03))).abs().div(idBase23.max(1)).lt(1e-8)) fails.push("ER2.4 应给 ID ×DSMult^0.03");
        const tdBase = sandbox.ADI_tdMult(1), td4Base = sandbox.ADI_tdMult(4);
        p.ert1.upgrades = [25];
        const tdWith = sandbox.ADI_tdMult(1), td4With = sandbox.ADI_tdMult(4);
        p.ert1.upgrades = [];
        if (!tdWith.sub(tdBase.times(ds.pow(0.01))).abs().div(tdBase.max(1)).lt(1e-8)) fails.push("ER2.5 应给 T1D–T3D ×DSMult^0.01");
        if (!td4With.sub(td4Base).abs().div(td4Base.max(1)).lt(1e-8)) fails.push("ER2.5 不应作用于 T4D");
        p.a.dsMult = snapDS;
      }
      // 表1 第4行（TB→AM/Ctn/Inf/E）
      {
        const snapTb4 = p.a.buyables[34];
        p.a.buyables[34] = new Decimal(4);   // TB=4
        const tb4 = new Decimal(4);
        const adBase = sandbox.ADI_effPcs("a", 11);
        p.ert1.upgrades = [42];
        const adWith = sandbox.ADI_effPcs("a", 11);
        p.ert1.upgrades = [];
        if (!adWith.sub(adBase).sub(new Decimal(0.11).times(tb4)).abs().lt(1e-9)) fails.push("ER4.2 应给所有 AD effPcs +0.11×TB");
        const cpBase = sandbox.ADI_ctnGain();
        p.ert1.upgrades = [43];
        const cpWith = sandbox.ADI_ctnGain();
        p.ert1.upgrades = [];
        if (cpBase.gt(0) && !cpWith.sub(cpBase.times(tb4.gt(0) ? new Decimal(6).pow(tb4) : 1)).abs().div(cpBase.max(1)).lt(1e-8)) fails.push("ER4.3 应给 CPgain ×6^TB");
        const snapPw4 = p.inf.power;
        p.inf.power = new Decimal(1e10);
        const pwBase = sandbox.ADI_powerMult();
        p.ert1.upgrades = [44];
        const pwWith = sandbox.ADI_powerMult();
        p.ert1.upgrades = [];
        if (!pwWith.gt(pwBase)) fails.push("ER4.4 应提高无限力量指数");
        const snapSh4 = p.e.shards;
        p.e.shards = new Decimal(1e10);
        const tsBase4 = sandbox.ADI_tsShardEffPcs();
        p.ert1.upgrades = [45];
        const tsWith4 = sandbox.ADI_tsShardEffPcs();
        p.ert1.upgrades = [];
        if (!tsWith4.gt(tsBase4)) fails.push("ER4.5 应提高时间碎片效果系数");
        p.e.shards = snapSh4; p.inf.power = snapPw4; p.a.buyables[34] = snapTb4;
        p.ert1.upgrades = [];
      }
      // 表1 第5行（G→AM/Ctn/TB/E）
      {
        const snapG5 = p.a.buyables[33], snapTs5 = p.a.buyables[31], snapRep5 = [p.rep.buyables[11], p.rep.buyables[12]];
        p.a.buyables[33] = new Decimal(4); p.a.buyables[31] = new Decimal(2);
        p.rep.buyables[11] = new Decimal(1); p.rep.buyables[12] = new Decimal(1);
        const gEff = sandbox.ADI_gPcs();
        const tsBase5 = sandbox.ADI_effPcs("a", 31);
        if (!withER1(52, function () { return sandbox.ADI_effPcs("a", 31) }).sub(tsBase5).sub(gEff.pow(2)).abs().lt(1e-9)) fails.push("ER5.2 应给 Tickspeed effPcs +星系有效数量^2");
        const cdBase5 = sandbox.ADI_cdMult(1);
        const tsU = sandbox.ADI_tsUpgEffect();
        p.ert1.upgrades = [53];
        const cdWith5 = sandbox.ADI_cdMult(1);
        p.ert1.upgrades = [];
        if (!cdWith5.sub(cdBase5.times(tsU.pow(gEff))).abs().div(cdBase5.max(1)).lt(1e-8)) fails.push("ER5.3 应让 G 有效数量个 Tickspeed 对 CD 生效");
        const repBase5 = sandbox.ADI_effPcs("rep", 12);
        if (!withER1(54, function () { return sandbox.ADI_effPcs("rep", 12) }).sub(repBase5).sub(gEff.times(2)).abs().lt(1e-9)) fails.push("ER5.4 应给 RepU effPcs +2×星系有效数量");
        const snapIP5 = p.inf.points;
        p.inf.points = new Decimal("1e400");
        const epBase5 = sandbox.ADI_eternityGain();
        p.ert1.upgrades = [55];
        const epWith5 = sandbox.ADI_eternityGain();
        p.ert1.upgrades = [];
        const gpcs = sandbox.ADI_gPcs();
        if (!epWith5.sub(epBase5.times(new Decimal(2).add(gpcs).pow(4))).abs().div(epBase5.max(1)).lt(1e-8)) fails.push("ER5.5 应给 EPgain ×(2+星系有效数量)^4");
        p.inf.points = snapIP5;
        p.a.buyables[33] = snapG5; p.a.buyables[31] = snapTs5;
        p.rep.buyables[11] = snapRep5[0]; p.rep.buyables[12] = snapRep5[1];
        p.ert1.upgrades = [];
      }
      // 表2 第4列 TB（第2~5行）
      {
        const snapTb4b = p.a.buyables[34], snapTb31 = p.a.buyables[31], snapCB = [];
        if (!p.ctn.buyables) p.ctn.buyables = {};
        for (let i = 21; i <= 25; i++) { snapCB.push(p.ctn.buyables[i] !== undefined ? p.ctn.buyables[i] : new Decimal(0)); p.ctn.buyables[i] = new Decimal(4); }
        p.a.buyables[34] = new Decimal(3); p.a.buyables[31] = new Decimal(9);
        const tsE = sandbox.ADI_tsEffPcs();
        const costB = sandbox.ADI_tbCost();
        if (!withER2(24, sandbox.ADI_tbCost).lt(costB)) fails.push("ER2.24 应降低 TB Startcost");
        const coefB = sandbox.ADI_tbEff1Coef();
        const eff1B = sandbox.ADI_tbEff1();
        const cbSum = sandbox.ADI_cbOnlySum();
        if (!withER2(34, sandbox.ADI_tbEff1).gt(eff1B)) fails.push("ER3.4 应提高 TB 第一效果系数（+0.1×CtnB总和^0.5）");
        const iu21 = sandbox.ADI_iu21Effect(), iu32 = sandbox.ADI_iu32Effect();
        const tbeffB = sandbox.ADI_effPcs("a", 34);
        if (!withER2(44, function () { return sandbox.ADI_effPcs("a", 34) }).sub(tbeffB).sub(iu21.add(iu32)).abs().lt(1e-9)) fails.push("ER4.4 应让 IU2.1/IU3.2 对 TB 再生效一次");
        const epe = sandbox.ADI_eternityPoints().add("1e10").log10().times(0.5);
        const tbeffB2 = sandbox.ADI_effPcs("a", 34);
        if (!withER2(54, function () { return sandbox.ADI_effPcs("a", 34) }).sub(tbeffB2).sub(epe).abs().lt(1e-9)) fails.push("ER5.4 应给 TB effPcs +0.5×lg(1e10+EP)");
        p.a.buyables[34] = snapTb4b; p.a.buyables[31] = snapTb31;
        for (let i = 0; i < 5; i++) p.ctn.buyables[21 + i] = snapCB[i];
        p.ert2.upgrades = [];
      }
      // 表2 第3列 DB（第2~5行）
      {
        const snapDb2 = p.a.buyables[32], snapCtnT = p.ctn.times, snapInfT = p.inf.times, snapET2 = p.e.times;
        p.a.buyables[32] = new Decimal(4);
        p.ctn.times = new Decimal(100); p.inf.times = new Decimal(1e4); p.e.times = new Decimal(9);
        const tsEff = sandbox.ADI_tsUpgEffect();
        const dbmBase = sandbox.ADI_dbMult();
        if (!withER2(23, sandbox.ADI_dbMult).sub(dbmBase).abs().gt(0)) fails.push("ER2.3 应让 DB MultpP 乘 Tickspeed 每级效果");
        if (!withER2(33, sandbox.ADI_dbMult).sub(dbmBase).abs().gt(0)) fails.push("ER3.3 应让 DB MultpP 乘 (3+连续次数)");
        const dbCostBase = sandbox.ADI_dbCost();
        if (!withER2(43, sandbox.ADI_dbCost).lt(dbCostBase)) fails.push("ER2.43 应降低 DB Startcost");
        const effBase = sandbox.ADI_effPcs("a", 32);
        if (!withER2(53, function () { return sandbox.ADI_effPcs("a", 32) }).sub(effBase).sub(new Decimal(3)).abs().lt(1e-9)) fails.push("ER5.3 应给 DB 有效购买数 +永恒次数^0.5（9^0.5=3）");
        p.a.buyables[32] = snapDb2; p.ctn.times = snapCtnT; p.inf.times = snapInfT; p.e.times = snapET2;
        p.ert2.upgrades = [];
      }
      // 表1 第3行（DB→AM/Ctn/Inf/E）
      {
        const snapDbUp = p.a.buyables[32];
        p.a.buyables[32] = new Decimal(5);
        const dbm = sandbox.ADI_dbDimMult();
        const tsB = sandbox.ADI_tsMult();
        p.ert1.upgrades = [32];
        const tsW = sandbox.ADI_tsMult();
        p.ert1.upgrades = [];
        if (!tsW.sub(tsB.times(dbm)).abs().div(tsB.max(1)).lt(1e-8)) fails.push("ER3.2 应让 DBMult 对 Tickspeed 生效");
        const cdB = sandbox.ADI_cdMult(1);
        p.ert1.upgrades = [33];
        const cdW = sandbox.ADI_cdMult(1);
        p.ert1.upgrades = [];
        if (!cdW.sub(cdB.times(dbm.pow(0.07))).abs().div(cdB.max(1)).lt(1e-8)) fails.push("ER3.3 应给 CD ×DBMult^0.07");
        const snapAM3 = p.points, snapEP3 = p.e.points;
        p.points = new Decimal("1e400"); p.e.points = new Decimal(2);
        const ipB = sandbox.ADI_infIPGain();
        p.ert1.upgrades = [34];
        const ipW = sandbox.ADI_infIPGain();
        p.ert1.upgrades = [];
        if (!ipW.sub(ipB.times(new Decimal(20).pow(5))).abs().div(ipB.max(1)).lt(1e-8)) fails.push("ER3.4 应给 IPgain ×20^DB");
        p.inf.points = p.inf.points || new Decimal(0);
        const snapIP3 = p.inf.points;
        p.inf.points = new Decimal("1e400");
        const epB = sandbox.ADI_eternityGain();
        p.ert1.upgrades = [35];
        const epW = sandbox.ADI_eternityGain();
        p.ert1.upgrades = [];
        if (!epW.sub(epB.times(new Decimal(6).pow(1.5))).abs().div(epB.max(1)).lt(1e-8)) fails.push("ER3.5 应给 EPgain ×(1+DB)^1.5");
        p.inf.points = snapIP3; p.points = snapAM3; p.e.points = snapEP3; p.a.buyables[32] = snapDbUp;
      }
      // 表2 第2行（AM→DS）四项：都乘在 DSMult 上
      {
        const snapDS2 = p.a.dsMult, snapCtn = [p.ctn.points, p.ctn.res1, p.ctn.res2, p.ctn.res3, p.ctn.res4];
        const snapDim = [p.a.buyables[12], p.a.buyables[13], p.a.buyables[14], p.a.buyables[21], p.a.buyables[22], p.a.buyables[23]];
        const snapPw = p.inf.power, snapSh = p.e.shards;
        p.a.dsMult = new Decimal(1); p.ert2.upgrades = [];
        for (const k of [12, 13, 14, 21, 22, 23]) p.a.buyables[k] = new Decimal(10);
        p.ctn.points = new Decimal(100); p.ctn.res1 = p.ctn.res2 = p.ctn.res3 = p.ctn.res4 = new Decimal(10);
        p.inf.power = new Decimal(1e6); p.e.shards = new Decimal(1e6);
        const dsBase = sandbox.ADI_dsMult();
        const prodA = sandbox.ADI_erA2to7Product();
        if (!withER2(22, sandbox.ADI_dsMult).sub(dsBase.times(prodA.pow(0.001))).abs().div(dsBase.max(1)).lt(1e-8)) fails.push("ER2.2 应给 DSMult ×(A2D–A7D 连乘)^0.001");
        const prodC = sandbox.ADI_erCtn5Product();
        if (!withER2(32, sandbox.ADI_dsMult).sub(dsBase.times(prodC)).abs().div(dsBase.max(1)).lt(1e-8)) fails.push("ER2.3 应给 DSMult ×(Ctn 五资源连乘)");
        if (!withER2(42, sandbox.ADI_dsMult).sub(dsBase.times(sandbox.ADI_powerMult())).abs().div(dsBase.max(1)).lt(1e-8)) fails.push("ER2.4 应给 DSMult × 无限力量效果");
        const tsF = sandbox.ADI_tsUpgEffect().pow(sandbox.ADI_tsShardEffPcs());
        if (!withER2(52, sandbox.ADI_dsMult).sub(dsBase.times(tsF)).abs().div(dsBase.max(1)).lt(1e-8)) fails.push("ER2.5 应给 DSMult × 时间碎片带来的 Tickspeed");
        p.a.dsMult = snapDS2; p.ert2.upgrades = [];
        for (let k = 0; k < 5; k++) p.ctn[["points", "res1", "res2", "res3", "res4"][k]] = snapCtn[k];
        [12, 13, 14, 21, 22, 23].forEach(function (id, i) { p.a.buyables[id] = snapDim[i] });
        p.inf.power = snapPw; p.e.shards = snapSh;
      }
      p.a.prod1 = new Decimal(1e10);
      const dsGainBase = sandbox.ADI_dsMultGain();
      if (dsGainBase.gt(0) && !withER1(21, sandbox.ADI_dsMultGain).sub(dsGainBase.times(sandbox.ADI_effPcs("a", 24).pow(2))).abs().div(dsGainBase).lt(1e-8)) fails.push("ER2.1 应给 DS gain ×(A8D effPcs)^DB");
      p.a.prod1 = new Decimal(0); p.a.buyables[24] = new Decimal(0); p.a.buyables[32] = new Decimal(0);
      p.a.buyables[32] = new Decimal(3);
      if (!withER1(31, sandbox.ADI_dbCost).lt(sandbox.ADI_dbCost())) fails.push("ER3.1 应降低 DB Basecost");
      p.a.buyables[32] = new Decimal(0);
      p.a.buyables[34] = new Decimal(3);
      if (!withER1(41, sandbox.ADI_tbCost).lt(sandbox.ADI_tbCost())) fails.push("ER4.1 应降低 TB Basecost");
      p.a.buyables[34] = new Decimal(0);
      p.a.buyables[33] = new Decimal(3);
      const ge2Base = sandbox.ADI_geffect2();
      if (!withER1(51, sandbox.ADI_geffect2).gt(ge2Base)) fails.push("ER5.1 应提高 G 第二效果底数");
      p.a.buyables[33] = new Decimal(0);
      const rpBase = sandbox.ADI_repPower();
      if (!withER1(61, sandbox.ADI_repPower).sub(rpBase.pow(3)).abs().lt(1e-9)) fails.push("ER6.1 应给复制能力 ^3");
      // 1.4 替换：NG 点系数 −5（分母变小 → IPgain 变大）；挑战中 IPgain 恒 0，故显式清挑战状态
      {
        const snapNG = p.ng && p.ng.points, snapAM14 = p.points;
        const chSnap = [p.ch.activeChallenge, p.ic && p.ic.activeChallenge, p.cc && p.cc.activeChallenge];
        p.ch.activeChallenge = null;
        if (p.ic) p.ic.activeChallenge = null;
        if (p.cc) p.cc.activeChallenge = null;
        if (p.ng) p.ng.points = new Decimal(3);
        p.points = new Decimal("1e400");
        const ipBase = sandbox.ADI_infIPGain();
        p.ert1.upgrades = [14];
        if (!sandbox.ADI_infIPGain().gt(ipBase)) fails.push("ER1.4 应让 NG 点系数 −5（IPgain 变大）");
        p.ert1.upgrades = [];
        if (p.ng) p.ng.points = snapNG;
        p.points = snapAM14;
        p.ch.activeChallenge = chSnap[0];
        if (p.ic) p.ic.activeChallenge = chSnap[1];
        if (p.cc) p.cc.activeChallenge = chSnap[2];
      }
      // 1.5 替换：EB1.1 底数 +0.5
      {
        const snapEB = p.e.buyables[31], snapIP = p.inf.points;
        p.e.buyables[31] = new Decimal(2);
        p.inf.points = new Decimal("1e400");
        p.ert1.upgrades = [];
        const epBase = sandbox.ADI_eternityGain();
        p.ert1.upgrades = [15];
        if (!sandbox.ADI_eternityGain().gt(epBase)) fails.push("ER1.5 应让 EB1.1 底数 +0.5（EPgain 变大）");
        p.ert1.upgrades = [];
        p.e.buyables[31] = snapEB; p.inf.points = snapIP;
      }
      p.ert1.upgrades = snapERUp; p.er.points = snapET;
    }
    const etBuys = layers.er.buyables;
    p.er.buyables = p.er.buyables || {};
    for (const id of [11, 12, 13, 14]) {
      p.er.buyables[id] = new Decimal(0);
      if (!etBuys[id] || typeof etBuys[id].canAfford !== "function" || typeof etBuys[id].buy !== "function") {
        fails.push("ER 顶部 ET buyable " + id + " 应可购买");
      }
    }
    // ET 四种价格（costPcs = pcs × Nerf2.1）
    const etNerf = new Decimal(1).add(sandbox.ADI_ngPoints().times(0.025));
    const etPcs = new Decimal(1).times(etNerf);
    const etCostWant = [
      new Decimal(10).pow(new Decimal(25600).add(etPcs.times(1600)).times(etPcs)),
      new Decimal(10).pow(new Decimal(80).add(etPcs.times(4)).times(etPcs)),
      new Decimal(10).pow(new Decimal(32).add(etPcs).times(etPcs)),
      new Decimal(4).add(etPcs).pow(etPcs.pow(1.5)),
    ];
    for (let i = 1; i <= 4; i++) {
      const baseCost = sandbox.ADI_etCost(i);
      if (!baseCost.eq(1)) fails.push("ET←" + sandbox.ADI_etResourceName(i) + " 首价应为 1，实为 " + baseCost.toString());
      p.er.buyables[10 + i] = new Decimal(1);
      if (!sandbox.ADI_etCost(i).sub(etCostWant[i - 1]).abs().div(etCostWant[i - 1]).lt(1e-9)) {
        fails.push("ET←" + sandbox.ADI_etResourceName(i) + " 二级价格不符，实为 " + sandbox.ADI_etCost(i).toString());
      }
      p.er.buyables[10 + i] = new Decimal(0);
    }
    // 四种资源各买 1 次：各扣首价 1，ET +4
    p.points = new Decimal(10);
    p.inf.points = new Decimal(10);
    p.ctn.points = new Decimal(10);
    p.e.points = new Decimal(10);
    p.er.points = new Decimal(0);
    const etBefore = sandbox.ADI_eternityTheorems();
    for (let i = 1; i <= 4; i++) {
      if (!sandbox.ADI_etCanBuy(i) || !sandbox.ADI_etBuy(i)) fails.push("ET←" + sandbox.ADI_etResourceName(i) + " 首价 1 应可买");
      if (!p.er.buyables[10 + i].eq(1)) fails.push("ET←" + sandbox.ADI_etResourceName(i) + " 购买后 pcs 应为 1");
    }
    if (!sandbox.ADI_eternityTheorems().sub(etBefore.add(4)).abs().lt(1e-9)) fails.push("四次 ET 购买应共 +4 ET（有效数量）");
    if (!p.er.points.eq(0)) fails.push("买 ET Buyable 不应改 player.er.points（该字段记作已花费）");
    if (!sandbox.ADI_etAvailable().sub(etBefore.add(4)).abs().lt(1e-9)) fails.push("可用 ET 应随有效数量同步增长");
    if (!p.points.eq(9) || !sandbox.ADI_infPoints().eq(9) || !sandbox.ADI_ctnPoints().eq(9) || !sandbox.ADI_eternityPoints().eq(9)) {
      fails.push("ET 四种购买应各扣 1 单位对应资源");
    }
    p.e.shards = snapShards; p.er.points = snapET; p.a.buyables[31] = snapTs;
    for (const k in snapEtBuy) p.er.buyables[k] = snapEtBuy[k];
    p.points = snapEtRes[0]; p.inf.points = snapEtRes[1]; p.ctn.points = snapEtRes[2]; p.e.points = snapEtRes[3];
    for (const k in snapEbuy) p.e.buyables[k] = snapEbuy[k];
    for (let i = 1; i <= 8; i++) p.e["tdProd" + i] = snapTdProd[i];
  }

  // ⑲ 连续挑战 CC1–CC5：元数据 / 保留级别 / 挑战中限制 / 完成奖励
  {
    sandbox.ADI_continuumClearCache()
    if (sandbox.ADI_ccId(1) !== 11 || sandbox.ADI_ccId(5) !== 22) fails.push("CC id 表应为 11/12/13/21/22");
    if (!sandbox.ADI_ccGoal(5).eq(500)) fails.push("CC5 目标应为 500 个 A8D");
    if (Object.keys(layers.cc.challenges).length !== 5) fails.push("CC 应有 5 个挑战");

    const snapPoints = p.points, snapCtn = p.ctn.points, snapRep = p.rep.points;
    const snapABuy = {}, snapAProd = {}, snapIBuy = {}, snapCC = {}, snapCCActive = p.cc.activeChallenge;
    const snapCh = {}, snapIC = {}, snapIU = p.inf.upgrades.slice();
    for (const k in (p.ch.challenges || {})) snapCh[k] = p.ch.challenges[k];
    for (const k in (p.ic.challenges || {})) snapIC[k] = p.ic.challenges[k];
    for (const k in p.a.buyables) snapABuy[k] = p.a.buyables[k];
    for (let i = 1; i <= 8; i++) snapAProd[i] = p.a["prod" + i];
    for (const k in p.inf.buyables) snapIBuy[k] = p.inf.buyables[k];
    for (const k in (p.cc.challenges || {})) snapCC[k] = p.cc.challenges[k];

    p.points = new Decimal("1e12");
    p.a.prod1 = new Decimal("1e12");
    p.a.buyables[11] = new Decimal(16); p.a.buyables[12] = new Decimal(0);
    for (let i = 1; i <= 8; i++) if (i > 2) p.a["prod" + i] = new Decimal(0);

    const a1Base = sandbox.ADI_A1Dcost();
    const a1EffBase = sandbox.ADI_effPcs("a", 11);
    const dsBase = sandbox.ADI_dsMultGain();
    const tsBase = sandbox.ADI_tsEffPcs();
    const gBase = sandbox.ADI_effPcs("a", 33);
    p.a.buyables[31] = new Decimal(10); p.a.buyables[32] = new Decimal(10);
    p.a.buyables[33] = new Decimal(10); p.a.buyables[34] = new Decimal(10);
    p.inf.buyables[11] = new Decimal(10); p.inf.buyables[21] = new Decimal(10);
    const tsBase10 = sandbox.ADI_tsEffPcs();
    const tbBase = sandbox.ADI_tbEffect();
    const ipbBase = sandbox.ADI_effPcs("inf", 11);
    const idEffBase = sandbox.ADI_effPcs("inf", 21);
    const idBase = sandbox.ADI_idCost(1);
    const dbMultBase1 = (p.a.buyables[32] = new Decimal(1), sandbox.ADI_dbMult());
    p.a.buyables[32] = new Decimal(10);
    const dbCostBase10 = sandbox.ADI_dbCost();

    p.cc.activeChallenge = 11;
    if (!sandbox.ADI_cc(1)) fails.push("CC1 进行中判定失败");
    if (!sandbox.ADI_effPcs("a", 11).sub(a1EffBase.pow(0.6)).abs().lt(1e-8)) fails.push("CC1C：AD effPcs 应 ^0.6");
    if (!sandbox.ADI_A1Dcost().eq(a1Base)) fails.push("CC1C：价格不应改变");
    p.cc.activeChallenge = null;

    p.cc.challenges[11] = 1;
    if (!sandbox.ADI_ccDone(1)) fails.push("CC1 完成判定失败");
    if (!sandbox.ADI_cc1PrevDimPcs(2).gt(0)) fails.push("CC1B：前维反解额外 effPcs 应 >0");
    if (!sandbox.ADI_effPcs("a", 12).gt(0)) fails.push("CC1B：A2D effPcs 应因前维数量增加");

    p.cc.activeChallenge = 12;
    if (!sandbox.ADI_dbDimMult().eq(1) || sandbox.ADI_dbMult().lte(1)) fails.push("CC2C：DB 应只加成 DS，不再进维度倍率");
    if (!sandbox.ADI_dsMultGain().gt(dsBase)) fails.push("CC2C：DS 增益应吃到 DBMult");
    if (!sandbox.ADI_dbCost().sub(dbCostBase10).abs().lt(1e-8)) fails.push("CC2C：DB 价格不应受挑战影响");
    p.cc.activeChallenge = null;
    p.cc.challenges[12] = 1;
    const dbMultDone1 = (p.a.buyables[32] = new Decimal(1), sandbox.ADI_dbMult());
    if (!dbMultDone1.div(dbMultBase1).sub(new Decimal(4).div(3)).abs().lt(1e-8)) fails.push("CC2B：每个 DB 的基础倍率应 +1（3→4）");
    p.a.buyables[32] = new Decimal(10);
    if (!sandbox.ADI_dbCost().sub(dbCostBase10).abs().lt(1e-8)) fails.push("CC2B 不应加花费：完成后 DB 价格应回到基线");
    {
      const snapBuy = {}, snapProd = {}, snapPts = p.points, snapDs = p.a.dsMult;
      for (const k in p.a.buyables) snapBuy[k] = p.a.buyables[k];
      for (let i = 1; i <= 8; i++) snapProd[i] = p.a["prod" + i];
      sandbox.ADI_doDBReset();
      if (!p.points.eq(snapPts) || !p.a.dsMult.eq(snapDs)) fails.push("CC2B：DB 不应重置 AM / DSMult");
      for (const k in snapBuy) if (!p.a.buyables[k].eq(snapBuy[k])) fails.push("CC2B：DB 不应重置 buyable " + k);
      for (let i = 1; i <= 8; i++) if (!p.a["prod" + i].eq(snapProd[i])) fails.push("CC2B：DB 不应重置 prod" + i);
    }

    p.cc.activeChallenge = 13;
    if (!sandbox.ADI_tsEffPcs().sub(tsBase10.div(5)).abs().div(tsBase10).lt(1e-8)) fails.push("CC3C：Tickspeed 效果数量应 ÷5");
    p.cc.activeChallenge = null;
    p.cc.challenges[13] = 1;
    if (!sandbox.ADI_tbEffect().gt(tbBase)) fails.push("CC3B：TB 第二效果指数应 +0.05");
    if (sandbox.ADI_keepLevel("ctn") !== 2) fails.push("CC4 未完成时 Ctn 保留级别仍应为 2");

    const gBefore4 = sandbox.ADI_effPcs("a", 33);
    p.cc.activeChallenge = 21;
    {
      const cc4Want = gBefore4.times(sandbox.ADI_ctnPoints().add(10).log10()).pow(0.25);
      if (!sandbox.ADI_effPcs("a", 33).sub(cc4Want).abs().div(cc4Want).lt(1e-9)) fails.push("CC4C：星系有效数量应为 (G×lg(10+CP))^0.25");
    }
    if (!sandbox.ADI_cc(4) || !sandbox.ADI_effPcs("a", 33).gt(0)) fails.push("CC4C：星系有效数量变换失败");
    p.cc.activeChallenge = null;
    p.cc.challenges[21] = 1;
    if (sandbox.ADI_keepLevel("ctn") !== 6) fails.push("CC4B：Ctn 保留级别应提高到 I(6)");
    {
      const cd1Id = sandbox.ADI_cdBuyableId(1), snapCd1 = p.ctn.buyables[cd1Id];
      p.ctn.buyables[cd1Id] = new Decimal(1);
      const cd1Before = sandbox.ADI_cdRes(1);
      const cd1Want = cd1Before.add(sandbox.ADI_cdAmt(1).times(sandbox.ADI_cdMult(1))
        .times(sandbox.ADI_tsEffPcs().pow(new Decimal(1).add(sandbox.ADI_gPcs().times(0.025)))));
      sandbox.ADI_cdProduce(1);
      if (!sandbox.ADI_cdRes(1).sub(cd1Want).abs().div(cd1Want).lt(1e-9)) fails.push("CC4B：CD 产量应 ×TsEffPcs^(1+星系×0.025)");
      p.ctn.buyables[cd1Id] = snapCd1;
    }

    p.cc.activeChallenge = 22;
    if (!sandbox.ADI_cc5RepAmt().sub(sandbox.ADI_repAmt().pow(0.2)).abs().lt(1e-8)) fails.push("CC5C：复制品加成数量应 ^0.2");
    if (!sandbox.ADI_effPcs("inf", 11).sub(ipbBase.times(0.25)).abs().div(ipbBase).lt(1e-8)) fails.push("CC5C：IPB 效果数量应 ×0.25");
    if (!sandbox.ADI_effPcs("inf", 21).sub(idEffBase.times(0.25)).abs().div(idEffBase).lt(1e-8)) fails.push("CC5C：ID 效果数量应 ×0.25");
    p.cc.activeChallenge = null;
    p.cc.challenges[22] = 1;
    if (!sandbox.ADI_idCost(1).lt(idBase)) fails.push("CC5B：ID Basecost 应 ^0.9（更便宜）");
    if (!sandbox.ADI_autoDone(15) || !sandbox.ADI_autoDone(16)) fails.push("CC5B：应解锁自动 IPB 与复制品升级");
    // 自动 IPB 应覆盖新加的 IPB1.4
    const ipbAutoOwnSnap = p.auto.owned, ipbAutoEnSnap = p.auto.enabled;
    const ipbAutoPtsSnap = p.inf.points, ipbAuto14Snap = p.inf.buyables[14], ipbAutoTimerSnap = p.a.autoTimer;
    p.auto.owned = { ipb: 1 }; p.auto.enabled = { ipb: 1 };
    p.inf.points = new Decimal("1e120"); p.inf.buyables[14] = new Decimal(0); p.a.autoTimer = 0;
    sandbox.ADI_autoTick(0.05);
    if (!p.inf.buyables[14].gt(0)) fails.push("CC5B：自动 IPB 应覆盖 IPB1.4，实为 " + p.inf.buyables[14].toString());
    p.auto.owned = ipbAutoOwnSnap; p.auto.enabled = ipbAutoEnSnap;
    p.inf.points = ipbAutoPtsSnap; p.inf.buyables[14] = ipbAuto14Snap; p.a.autoTimer = ipbAutoTimerSnap;

    // 每个完成的 CC = 1 个普通挑战完成数（C1B / IU2.2 共用 ADI_normalDone）
    p.ch.challenges = {}; p.ic.challenges = {}; p.cc.challenges = {11: 1, 12: 1, 13: 1};
    if (sandbox.ADI_normalDone() !== 3) fails.push("3 个 CC 完成应视为 3 个普通挑战完成数，实为 " + sandbox.ADI_normalDone());
    p.ch.challenges[11] = 1;
    if (!sandbox.ADI_ch1StartDiv().eq(new Decimal(4).pow(4))) fails.push("C1B 应按普通1+CC3=4 个完成数除 4^4");
    p.inf.upgrades = [22];
    if (!sandbox.ADI_iu22Effect().eq(16)) fails.push("IU2.2 应按完成数 4 给 2^4=16");
    p.ch.challenges = snapCh; p.ic.challenges = snapIC; p.inf.upgrades = snapIU;

    p.cc.activeChallenge = snapCCActive;
    p.cc.challenges = {};
    for (const k in snapCC) p.cc.challenges[k] = snapCC[k];
    for (const k in snapABuy) p.a.buyables[k] = snapABuy[k];
    for (const k in snapIBuy) p.inf.buyables[k] = snapIBuy[k];
    for (let i = 1; i <= 8; i++) p.a["prod" + i] = snapAProd[i];
    p.points = snapPoints; p.ctn.points = snapCtn; p.rep.points = snapRep;
  }

  console.log("机制自测（数量口径 / 维度链 / 价格 / 倍率 / Tkspd / 献祭 / 提升 / 星系 / TB / 永久升级 / 新游戏 NG / 无限 / 无限维度 ID / 无限升级 IPB / 无限升级 IU / 连续 Ctn / 永恒 E / 永恒挑战 EC1–EC11 / 时间膨胀 Dlt+DltB+DltU / 普通挑战 C1–C13 / 连续挑战 CC1–CC5）：" + (fails.length ? "失败：" + fails.join("；") : "通过"));
  // 断言失败必须让门变红：以前只打印、不设退出码，CI 全绿但测试是红的
  if (fails.length) process.exitCode = 1;
}

const MAX_SECS = Number(process.env.ADI_SIM_SECS || 600);
const dt = 0.5;
let t = 0;
let nanAt = null;
const TMP_REFRESH_BUDGET = 600;   // 体检阈值：当前基线 279 次，留一倍余量；退回「每买一次刷一次」会立刻超

// 长跑起点固定：机制自测会手动改挑战完成数/自动化开关，残留会让 600s 参考数值随测试改动漂移
// （以前这段数值就一直带着测试残留，改一条测试就可能让参考值变一个数量级）。这里显式清空。
// 长跑起点固定：机制自测会手动改挑战完成数 / 开关 / 维度次数，残留会让 600s 参考数值随测试改动漂移
// （以前这段数值就带着测试残留，改一条测试就可能让参考值变一个数量级）。这里直接重建一份全新存档。
newPlayer();

// 简化策略：从 A1D 到 A8D 依次尽量买（每 tick 每个维度最多 100 次，防止死循环）
// 献祭：本次倍率 ≥ 上次 ×2 时才献（模拟只求不崩，不追求最优策略）
function autoBuy() {
  sandbox.ADI_buyMaxAll();   // 顺带回归一键买满的路径
  if (sandbox.ADI_canSacrifice() && sandbox.ADI_dsMultGain().gte(sandbox.ADI_dsMult().times(2))) sandbox.ADI_doSacrifice();
  // 维度提升：花 A8D，凑够就买（贪心策略，模拟只求不崩）
  let guardDb = 0;
  while (sandbox.ADI_canBuyDB() && guardDb++ < 10) sandbox.ADI_buyDB();
  // 星系：同样是花 A8D，凑够就买（当前数值下 600s 内一般到不了，留给长跑用）
  let guardG = 0;
  while (sandbox.ADI_canBuyG() && guardG++ < 10) sandbox.ADI_buyG();
}

function snapshot() {
  const p = sandbox.player;
  if (!p.a) return "";
  const out = [];
  for (let i = 1; i <= 8; i++) out.push("A" + i + "D=" + sandbox.ADI_dimAmt(i).toString());
  out.push("DB=×" + sandbox.ADI_dbMult().toString() + "（" + p.a.buyables[32].toString() + " 次）");
  out.push("星系 " + p.a.buyables[33].toString() + " 个（Tkspd底 ×" + sandbox.ADI_tsUpgEffect().toString() + "）");
  out.push("DSMult=×" + sandbox.ADI_dsMult().toString() + "（献祭 " + p.a.dsCount.toString() + " 次）");
  return out.join("  ");
}

while (t < MAX_SECS) {
  const p = sandbox.player;
  const gen = typeof sandbox.ADI_pointGen === "function" ? sandbox.ADI_pointGen() : new Decimal(0);
  p.points = p.points.add(gen.times(dt));
  p.timePlayed += dt;

  // 自动购买策略由层代码提供（可选）
  if (typeof sandbox.ADI_simTick === "function") sandbox.ADI_simTick(dt);
  autoBuy();

  for (const id of gameLayers) {
    const def = layers[id];
    if (typeof def.update === "function") def.update(dt);
  }

  if (p.points.isNaN && p.points.isNaN()) { nanAt = t; break; }
  t += dt;

  // 每 120 秒打一条进度（DB 会把进度打回起点，只看末尾快照容易误判成"没进展"）
  if (t % 120 === 0) {
    const a1 = sandbox.ADI_dimAmt(1);
    console.log("  t=" + t + "s  AM≈1e" + p.points.max(1).log10().toNumber().toFixed(2) +
      "  A1D≈1e" + a1.max(1).log10().toNumber().toFixed(2) +
      "  DB " + p.a.buyables[32].toString() + " 次  DSMult ×" + sandbox.ADI_dsMult().toString());
  }
}

console.log("模拟 " + MAX_SECS + "s（dt=" + dt + "）：" +
  (nanAt !== null ? "NaN 出现在 t=" + nanAt + "s ← 需修" : "无 NaN"));
console.log("体检：updateBuyableTemp 调用 " + tmpRefreshCount + " 次（上限 " + TMP_REFRESH_BUDGET + "）");
if (tmpRefreshCount > TMP_REFRESH_BUDGET) {
  console.log("体检失败：刷新次数超限 → 自动购买里又出现了「每买一次刷一次整层 tmp」");
  process.exitCode = 1;
}
// 体检：effPcs / costPcs 的规则表（加载时已校验选择器/重名/op 阶段），这里报告从未命中的规则
{
  const st = sandbox.ADI_ruleStats();
  console.log("体检：购买数规则 " + st.total + " 条，从未命中：" + (st.zero.length ? st.zero.join(", ") : "无"));
}
console.log("主资源 points = " + sandbox.player.points.toString());
console.log("层资源：" + (snapshot() || "（无）"));
console.log("完成：退出码 0 表示没崩、没 NaN。时长/平衡由 YG 实测决定。");
