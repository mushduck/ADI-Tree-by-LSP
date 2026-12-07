/* core.js —— 通用基础：四类数量口径（ADI_pcs / ADI_effPcs / ADI_costPcs）
 *
 *   文件                 原 @@ 段
 *   core.js              [01] 四类数量口径（通用基础，最先加载）
 *   core-challenges.js   [02] 挑战 / IC 元数据与判定
 *   core-pu.js           [09] PU 永久升级
 *   core-ng.js           [11] NG / 里程碑 / Nerf
 *   core-a.js            [03][04][06][07][08][10] 反物质层 / DS / DB / G / TB / 保底
 *   core-ctn.js          [18][19] 连续层 / CP gain / 4 个独立 CD
 *   core-auto.js         [05] QoL（Quality of Life，原自动化；层 id 仍 auto）
 *   core-inf.js          [12][13][15][16] 无限 / ID / IPB / IU
 *   core-rep.js          [14] 复制品
 *   core-eternity.js     [20] 永恒 E / TD / ET
 *   core-stat.js         [17] 调试倍速
 *
 * 铁律：
 *   1. 这里的每个数值、每个指数都由 YG 给定，不许「为了平衡」改。
 *   2. 一个公式只在这一个地方实现；ui-text.js 的说明页文字、docs-ai/GAME-MECHANICS.md 都必须与这里一致。
 *   3. 公式改了，说明页同步改（以代码为准，不反问「以哪个为准」）。
 *
 * ── 怎么给某个 buyable 加 / 改「有效购买数 / 价格购买数」的效果 ──
 *   1. 选择器：在 ADI_SEL 里找现成的（aDims / aDbTbG / aG / infId …），没有就加一行；
 *   2. 规则：往对应数组里加一行（这就是全部改动，不需要改 ADI_effPcs / ADI_costPcs）
 *        ADI_EFF_ADDS   —— 第一步：加减（含 max / set）
 *        ADI_EFF_MULS   —— 第二步：乘除
 *        ADI_EFF_POWS   —— 幂阶段（乘方）
 *        ADI_COST_MULS  —— 价格购买数的乘除段
 *      { name: "唯一名", who: "选择器", op: "add|max|set|mul|div|pow", when: 可选条件, fn: (ctx) => 数值 }
 *      ctx = { layer, id, pcs, dim }（dim = 维度序号，A1D/A1D? ID1/TD1 都是 1）
 *   3. 顺序：数组决定阶段（先加减→后乘除→再乘方），数组内顺序就是应用顺序；
 *   4. 写完跑 `node test/sim.js`：会检查选择器是否存在、op 是否放对阶段、哪条规则从未命中。
 */

// 四类数量（不可混用）：
//   ① pcs      购买次数 = player[layer].buyables[id]（只增不减，重置清零），只用来定位「买到第几个」
//   ② effPcs   有效购买数：pcs 依次「加减 → 乘除 → 乘方」，用于升级/效果
//   ③ costPcs  价格购买数：同样的顺序，用于价格增长
//   ④ amt      数量 = effPcs + 生产累积，只有它进生产公式
// 引擎没有 ②③，必须自造；① 读写走 getBuyableAmount / setBuyableAmount / addBuyables，写完要 updateBuyableTemp；
// ④ 各层自存（如 player.a.prod1…8），不能塞进 buyables。

// ===================== 选择器（唯一真源）=====================
// 只在这里写层名和 id；规则表里只出现选择器名，所以「改了哪个 buyable」只需要改这一处。
const ADI_SEL = {
	all:      () => true,
	aDims:    (L, id) => L === "a" && ((id >= 11 && id <= 14) || (id >= 21 && id <= 24)),   // A1D–A8D
	a1D:      (L, id) => L === "a" && id === 11,
	aOddDims: (L, id) => L === "a" && (id === 11 || id === 13 || id === 21 || id === 23),   // A1D/A3D/A5D/A7D
	aTs:      (L, id) => L === "a" && id === 31,
	aDimsTs:  (L, id) => L === "a" && (((id >= 11 && id <= 14) || (id >= 21 && id <= 24)) || id === 31),
	aTb:      (L, id) => L === "a" && id === 34,
	aDbTbG:   (L, id) => L === "a" && (id === 32 || id === 33 || id === 34),
	aDb:      (L, id) => L === "a" && id === 32,
	aG:       (L, id) => L === "a" && id === 33,
	infIpb123:(L, id) => L === "inf" && id >= 11 && id <= 13,
	infIpb:   (L, id) => L === "inf" && id >= 11 && id <= 14,   // IPB1.1–1.4（不含 ID）
	infIpbId: (L, id) => L === "inf" && ((id >= 11 && id <= 14) || (id >= 21 && id <= 28)), // IPB1.1–1.4 + ID1–ID8
	infId123: (L, id) => L === "inf" && id >= 21 && id <= 23,
	eTd123:   (L, id) => L === "e" && id >= 11 && id <= 13,
	eTd1:     (L, id) => L === "e" && id === 11,
	a8d:      (L, id) => L === "a" && id === 24,
	// EC9B：四类维度的全部 buyable（A/ID/TD 1–8、CD 1–4）
	ec9Dims:  (L, id) => (L === "a" && ((id >= 11 && id <= 14) || (id >= 21 && id <= 24))) ||
	                     (L === "inf" && id >= 21 && id <= 28) ||
	                     (L === "e" && ((id >= 11 && id <= 14) || (id >= 21 && id <= 24))) ||
	                     (L === "ctn" && id >= 11 && id <= 14),
	repUpg:   (L) => L === "rep",
}

// ===================== 有效购买数（effPcs）规则 =====================
// 一条 = 一个效果；数组内顺序 = 应用顺序（与旧实现的 if 顺序逐一对应，改数值只改 fn 返回的东西）。
const ADI_EFF_ADDS = [
	// IC6C：复制品两个升级的效果购买数固定 10
	{ name: "ic6c.set10", who: "repUpg", op: "set", when: () => ADI_ic(6), fn: () => new Decimal(10) },
	// Continuum（QoL 开关）：取 max(已购, 由当前反物质反解的 pcs)
	{ name: "continuum.max", who: "aDimsTs", op: "max", fn: (c) => ADI_continuumRealPcs(c.layer, c.id) },
	// 时间碎片：Tickspeed 的 effPcs + (lg(10 + Time Shards))^0.85
	{ name: "timeShards.ts", who: "aTs", op: "add", fn: () => ADI_tsShardEffPcs() },
	// EU2.3：Inf Buyable 的 effPcs + (lg(100+EP))^0.75
	{ name: "eu23.ipb", who: "infIpb123", op: "add", fn: () => ADI_euEffect(23) },
	// CC1 奖励：AD 按「前一种维度数量」反解额外 effPcs（价格公式同 AM，此方式 costPcs×5）
	{ name: "cc1.prevDim", who: "aDims", op: "add", when: () => ADI_ccDone(1), fn: (c) => ADI_cc1PrevDimPcs(c.dim) },
	// IU2.1：所有反物质维度的 effPcs + 2×log10(1 + 无限次数)
	{ name: "iu21.dims", who: "aDims", op: "add", when: () => ADI_iuOn(21), fn: () => ADI_iu21Effect() },
	// IU3.2：DB / TB / G 的 effPcs + 0.4×(log10(10 + IP))^0.4
	{ name: "iu32.dbTbG", who: "aDbTbG", op: "add", fn: () => ADI_iu32Effect() },
	// PU2.1：星系的 effPcs + log10(Rep)/300
	{ name: "pu31.galaxy", who: "aG", op: "add", fn: () => ADI_pu31GalaxyPcsAdd() },
	// PU2.2：按 AM 反推 ID1–ID3 / TD1–TD3 的额外 effPcs
	{ name: "pu32.id", who: "infId123", op: "add", fn: (c) => ADI_pu32IdExtraPcs(c.dim) },
	{ name: "pu32.td", who: "eTd123", op: "add", fn: (c) => ADI_pu32TdExtraPcs(c.dim) },
	// ER1.1（直接→直接）：T1D 的 effPcs + (lg(10 + DSMult))^0.1
	// EC2C：基于 DSMult 的效果反转——加→减（fn 返回负值）、^x→^(1/x)
	{ name: "er11.td1", who: "eTd1", op: "add", when: () => ADI_erHas(1, 11),
	  fn: () => {
		const v = ADI_ec2FlipPow(ADI_dsMult().add(10).log10(), new Decimal(0.1))
		return ADI_ec2Active() ? v.neg() : v
	  } },
	// ER5.3（E→DB）：DB 的有效购买数 + 永恒次数^0.5
	{ name: "er2.53.db", who: "aDb", op: "add", when: () => ADI_erHas(2, 53), fn: () => ADI_eternityTimes().pow(0.5) },
	// ER4.4（Inf→TB）：IU1.3/2.1/3.2 对 TB 再生效一次（IU1.3 在 ADI_tbEff1 里再加一次系数）
	{ name: "er2.44.tb", who: "aTb", op: "add", when: () => ADI_erHas(2, 44), fn: () => ADI_iu21Effect().add(ADI_iu32Effect()) },
	// ER5.4（E→TB）：TB 有效购买数 + 0.5×lg(1e10+EP)
	{ name: "er2.54.tb", who: "aTb", op: "add", when: () => ADI_erHas(2, 54), fn: () => ADI_eternityPoints().add("1e10").log10().times(0.5) },
	// ER5.2（G→AM）：Tickspeed 有效购买数 + 星系有效数量^2
	{ name: "er5.2.ts", who: "aTs", op: "add", when: () => ADI_erHas(1, 52), fn: () => ADI_gPcs().pow(2) },
	// ER5.4（G→TB）：复制品升级的有效购买数 + 2×星系有效数量
	{ name: "er5.4.rep", who: "repUpg", op: "add", when: () => ADI_erHas(1, 54), fn: () => ADI_gPcs().times(2) },
	// ER2.45（E→G）：G 的有效购买数 + lg(10+无限次数)（无限次数走效果值口径，见 ADI_infTimesEff）
	{ name: "er2.45.g", who: "aG", op: "add", when: () => ADI_erHas(2, 45), fn: () => ADI_infTimesEff().add(10).log10() },
	// ER4.3（TB→AM）：所有 AD 的 effPcs + 0.11×TB
	{ name: "er1.42.ad", who: "aDims", op: "add", when: () => ADI_erHas(1, 42), fn: () => new Decimal(0.11).times(ADI_tbEffPcs()) },
	// EC4B/EC6B/EC8B：有效购买数 + 挑战中最高主动购买数 ×0.1（永久）
	{ name: "ec4.dbEff", who: "aDb", op: "add", fn: () => ADI_ecBuyableReward(4, "peakDbPcs") },
	{ name: "ec6.tbEff", who: "aTb", op: "add", fn: () => ADI_ecBuyableReward(6, "peakTbPcs") },
	{ name: "ec8.gEff", who: "aG", op: "add", fn: () => ADI_ecBuyableReward(8, "peakGPcs") },
	// EC5B：ID 与 IPB（1.1–1.4）的 effPcs +0.15×(lg(挑战内最高IP))^0.5
	{ name: "ec5.idIpbEff", who: "infIpbId", op: "add", fn: () => ADI_ec5EffAdd() },
	// EC9B：四类维度每维 effPcs + 该维挑战内最高 effPcs ×0.01（永久）
	{ name: "ec9.dimEff", who: "ec9Dims", op: "add", fn: (c) => ADI_ec9EffAdd(c.layer, c.id) },
	// EC10B：RepU 每维 effPcs + 该维挑战内最高 effPcs ×0.1（永久）
	{ name: "ec10.repEff", who: "repUpg", op: "add", fn: (c) => ADI_ec10EffAdd(c.id) },
	// DltB1.3：星系 effPcs += (1+0.05×eff13)×(lg(峰值dt))^0.85
	{ name: "dlt13.galaxy", who: "aG", op: "add", fn: () => ADI_dltGalaxyPcsAdd() },
]

const ADI_EFF_MULS = [
	// C1C：A1D 效果数量 ×0.5 / C7C：奇数维度（A1D/A3D/A5D/A7D）×0.5
	{ name: "c1c.a1D", who: "a1D", op: "mul", when: () => ADI_c(1), fn: () => new Decimal(0.5) },
	{ name: "c7c.oddDims", who: "aOddDims", op: "mul", when: () => ADI_c(7), fn: () => new Decimal(0.5) },
	// IC2C：DB/G/TB 有效数量 ×0.25
	{ name: "ic2c.dbTbG", who: "aDbTbG", op: "mul", when: () => ADI_ic(2), fn: () => new Decimal(0.25) },
	// IC7C：星系效果数量 ×0.3；DB 的 effPcs × 星系 effPcs
	{ name: "ic7c.galaxy", who: "aG", op: "mul", when: () => ADI_ic(7), fn: () => new Decimal(0.3) },
	// CC4C：星系有效数量 ×lg(10+CP) 后 ^0.25（有底数的幂归乘除，所以拆成两步、都留在本段）
	{
		name: "cc4c.galaxy", who: "aG", op: "mul", when: () => ADI_cc(4),
		fn: () => (typeof ADI_cResBonus === "function" ? ADI_cResBonus(0) : new Decimal(0)).add(10).log10(),
	},
	{ name: "cc4c.galaxyPow", who: "aG", op: "pow", when: () => ADI_cc(4), fn: () => new Decimal(0.25) },
	{ name: "ic7c.dbByGalaxy", who: "aDb", op: "mul", when: () => ADI_ic(7), fn: () => ADI_effPcs("a", 33) },
	// IC5B：DB / TB / G 的效果购买数 ×1.05
	{ name: "ic5b.dbTbG", who: "aDbTbG", op: "mul", when: () => ADI_icDone(5), fn: () => new Decimal(1.05) },
	// CC5C：IPB 四个升级 + ID1–ID8 的效果数量 ×0.25
	{ name: "cc5c.ipbId", who: "infIpbId", op: "mul", when: () => ADI_cc(5), fn: () => new Decimal(0.25) },
	// ER1.2（直接→AM）：A8D 的 effPcs ×1.02
	{ name: "er12.a8d", who: "a8d", op: "mul", when: () => ADI_erHas(1, 12), fn: () => new Decimal(1.02) },
	// ER2.1（直接→AM）：Tickspeed 的 effPcs ×1.02
	{ name: "er21.ts", who: "aTs", op: "mul", when: () => ADI_erHas(2, 21), fn: () => new Decimal(1.02) },
	// Nerf2.1：2 NG 点里程碑后，所有 buyable 的效果购买数 ÷(1 + 0.025 × NG点)
	{
		name: "nerf21.all", who: "all", op: "div", when: () => ADI_ngMilestone2(),
		fn: () => new Decimal(1).add(ADI_ngPoints().times(0.025)),
	},
	// EC5C：IPB（1.1–1.4）的 effPcs ×0.25（挑战内）
	{ name: "ec5c.ipbEff", who: "infIpb", op: "mul", when: () => typeof ADI_ec === "function" && ADI_ec(5), fn: () => new Decimal(0.25) },
]

const ADI_EFF_POWS = [
	// CC1C：A1D–A8D 的效果购买数 ^0.6
	{ name: "cc1c.dims", who: "aDims", op: "pow", when: () => ADI_cc(1), fn: () => new Decimal(0.6) },
]

// ===================== 价格购买数（costPcs）规则 =====================
const ADI_COST_MULS = [
	// C5C：所有反物质维度的价格购买数 ×1.25（作用于 costPcs，不是把价格整体 ^1.25）
	{ name: "c5c.dims", who: "aDims", op: "mul", when: () => ADI_c(5), fn: () => new Decimal(1.25) },
	// IC5C：DB / TB / G 的价格购买数 ×1.5
	{ name: "ic5c.dbTbG", who: "aDbTbG", op: "mul", when: () => ADI_ic(5), fn: () => new Decimal(1.5) },
	// Nerf1.3：星系价格购买数 ×1.11（仅 NG1；NG2 起被 Nerf2.1 取代）
	{ name: "nerf13.galaxy", who: "aG", op: "mul", when: () => ADI_ngMilestone1() && !ADI_ngMilestone2(), fn: () => new Decimal(1.11) },
	// Nerf2.1：所有 buyable 的价格购买数 ×(1 + 0.025 × NG点)
	{
		name: "nerf21.costAll", who: "all", op: "mul", when: () => ADI_ngMilestone2(),
		fn: () => new Decimal(1).add(ADI_ngPoints().times(0.025)),
	},
	// EC10C：RepU 价格 pcs ×3（挑战内）
	{ name: "ec10.repCostPcs", who: "repUpg", op: "mul", when: () => typeof ADI_ec === "function" && ADI_ec(10), fn: () => new Decimal(3) },
]

// ① 购买次数：走 TMT 原生读取（别直接摸 player[layer].buyables）
function ADI_pcs(layer, id) {
	if (!player[layer] || !player[layer].buyables) return new Decimal(0)
	const n = getBuyableAmount(layer, id)
	return n === undefined ? new Decimal(0) : new Decimal(n)
}

// 维度序号（A1D / ID1 / TD1 都是 1）；CC1 / PU2.2 需要。
// 只影响规则里的 ctx.dim，其它地方一律用 id。
function ADI_dimIndex(layer, id) {
	if (layer === "a" && id >= 11 && id <= 24) return id <= 14 ? id - 10 : id - 16
	if (layer === "inf" && id >= 21 && id <= 28) return id - 20
	if (layer === "e" && id >= 11 && id <= 24) return id <= 14 ? id - 10 : id - 16
	if (layer === "ctn" && id >= 11 && id <= 14) return id - 10
	return null
}

// 规则自检（加载时跑一次）：名字唯一、选择器存在、op 合法、op 与阶段匹配。
// 这样「把乘除规则贴进乘方数组」「选择器拼错」会在加载时就炸，而不是静默不生效。
function ADI_validateRules() {
	const OPS = ["add", "mul", "div", "max", "pow", "set"]
	const all = ADI_EFF_ADDS.concat(ADI_EFF_MULS, ADI_EFF_POWS, ADI_COST_MULS)
	const seen = {}
	for (const r of all) {
		if (!r.name) throw new Error("ADI 规则缺 name")
		if (seen[r.name]) throw new Error("ADI 规则重名：" + r.name)
		seen[r.name] = 1
		if (!ADI_SEL[r.who]) throw new Error("ADI 规则 " + r.name + " 的选择器不存在：" + r.who)
		if (OPS.indexOf(r.op) < 0) throw new Error("ADI 规则 " + r.name + " 的 op 非法：" + r.op)
		if (typeof r.fn !== "function") throw new Error("ADI 规则 " + r.name + " 缺 fn")
	}
	const inPows = ADI_EFF_POWS.map((r) => r.op).join(",")
	if (inPows !== "pow") throw new Error("ADI_EFF_POWS 里只能放 op:pow 的规则，实际：" + inPows)
	if (ADI_EFF_ADDS.some((r) => r.op === "mul" || r.op === "div")) throw new Error("ADI_EFF_ADDS 里不能放乘除规则")
	if (ADI_COST_MULS.some((r) => r.op === "add" || r.op === "set")) throw new Error("ADI_COST_MULS 里不能放加减规则")
	return all.length
}

// 通用执行器：选择器 → 条件 → 应用。规则顺序即数组顺序。
function ADI_applyRules(v, ctx, rules) {
	for (let i = 0; i < rules.length; i++) {
		const r = rules[i]
		if (!ADI_SEL[r.who](ctx.layer, ctx.id)) continue
		if (r.when && !r.when(ctx)) continue
		const x = r.fn(ctx)
		if (r.op === "add") v = v.add(x)
		else if (r.op === "mul") v = v.times(x)
		else if (r.op === "div") v = v.div(x)
		else if (r.op === "max") v = v.max(x)
		else if (r.op === "pow") v = v.pow(x)
		else if (r.op === "set") v = new Decimal(x)
		r.hits = (r.hits | 0) + 1   // 体检：sim 会报告从未命中的规则
	}
	return v
}

// ② 有效购买数：pcs 起算，先加减 → 后乘除 → 再乘方
function ADI_effPcs(layer, id) {
	id = Number(id)   // 引擎注入的 buyable.id 是字符串
	const ctx = { layer, id, pcs: ADI_pcs(layer, id), dim: ADI_dimIndex(layer, id) }
	let v = new Decimal(0).add(ctx.pcs)

	// —— 第一步：加减 ——
	v = ADI_applyRules(v, ctx, ADI_EFF_ADDS)
	// —— 第二步：乘除 ——
	v = ADI_applyRules(v, ctx, ADI_EFF_MULS)
	// —— 第三步：乘方 ——
	v = ADI_applyRules(v, ctx, ADI_EFF_POWS)

	return v
}

// ③ 价格购买数：pcs 起算，先加减 → 后乘除 → 再乘方（目前只有乘除段）
function ADI_costPcs(layer, id, rawOverride) {
	id = Number(id)   // 同 effPcs：引擎注入的 buyable.id 是字符串
	const ctx = { layer, id, pcs: rawOverride === undefined ? ADI_pcs(layer, id) : new Decimal(rawOverride), dim: ADI_dimIndex(layer, id) }
	let v = new Decimal(0).add(ctx.pcs)

	// —— 第二步：乘除 ——
	v = ADI_applyRules(v, ctx, ADI_COST_MULS)

	return v
}

// 调试/文档用：列出某个 buyable 当前会吃到哪些规则（不进主循环，别在 update 里调）
function ADI_rulesFor(layer, id) {
	id = Number(id)
	const out = []
	for (const r of ADI_EFF_ADDS) if (ADI_SEL[r.who](layer, id)) out.push("eff+" + r.name)
	for (const r of ADI_EFF_MULS) if (ADI_SEL[r.who](layer, id)) out.push("eff×" + r.name)
	for (const r of ADI_EFF_POWS) if (ADI_SEL[r.who](layer, id)) out.push("eff^" + r.name)
	for (const r of ADI_COST_MULS) if (ADI_SEL[r.who](layer, id)) out.push("cost×" + r.name)
	return out
}

// 体检：规则总数 + 从未命中的规则（sim 长跑后调用；控制台也可以直接敲 ADI_ruleStats()）
function ADI_ruleStats() {
	const all = ADI_EFF_ADDS.concat(ADI_EFF_MULS, ADI_EFF_POWS, ADI_COST_MULS)
	const zero = []
	for (const r of all) if (!r.hits) zero.push(r.name)
	return { total: all.length, zero: zero }
}

// 加载时自检一次：选择器拼错 / 规则重名 / op 放错阶段，都在进游戏前炸掉
ADI_validateRules()
