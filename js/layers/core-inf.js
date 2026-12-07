/* core-inf.js —— 无限层：IP / ID1–ID8 / IPB1.1–1.4 / IU1.1–3.3
 */

// 无限 I：重置 AM 层全部内容（维度/Tkspd/DS/DB/星系/反物质），不动挑战层。
// IP gain = 10^(log10(重置前 AM) ÷ (300 + 20×NG点²))；门槛 AM ≥ 1.79e308；任何挑战中进行无限不给 IP。
const ADI_INF_THRESHOLD = new Decimal("1.79e308")

// CC5B 奖励：ID Basecost^0.9（永久；挑战因子先进 Nerf2.2 乘方）
function ADI_cc5IdBase(b) { return ADI_ccDone(5) ? new Decimal(b).pow(0.9) : new Decimal(b) }

// IP（无限点数）
function ADI_infPoints() {
	if (!player.inf || player.inf.points === undefined) return new Decimal(0)
	return new Decimal(player.inf.points)
}

// 本次无限可得 IP（= Nerf1.2 之后的 IP 收益公式）
function ADI_infGain() {
	return ADI_infIPGain()
}

// 无限门槛：当前反物质 ≥ 1.79e308（按钮会自动跟着灰显/点亮）
function ADI_canInf() {
	if (!player.inf || !player.points) return false
	return new Decimal(player.points).gte(ADI_INF_THRESHOLD)
}

// I 级重置内容（无限重置 / C、IC 挑战进出共用；不含 IP 入账与无限次数收益）。
// keepMilestones 只给挑战进出用：里程碑锁存标记已在 player.adiAmFree，保留 a.milestones 避免下 tick 重复弹窗。
function ADI_iResetContent(keepMilestones) {
	if (!player.inf) return

	// 更高层重置：清除 a 层「AM 免费」里程碑的锁存标记（adiIdFree 只在 NG 清）
	player.adiAmFree = false

	ADI_resetInfTimer()   // 先记录本次时长/峰值，再清 a 层
	layerDataReset("a", keepMilestones ? ["milestones"] : [])   // 维度次数 / 生产累积 / dsMult / dsCount / Tkspd / DB / 星系 全部回 startData
	player.points = new Decimal(0)
	updateBuyableTemp("a")
	// 重置链 I 在最高级：连带清 Ctn 全部（CP+CD+res）；core-ctn.js 在 core-inf.js 之前加载，函数已定义
	if (typeof ADI_resetCtnContent === "function") ADI_resetCtnContent(ADI_RESET_LEVELS.i)   // 重置级别 I=6

	// ID 等级保留（layerDataReset("a") 不动 inf 层）；
	// 数量/Infinity Power 保留级别 G(5)：无限重置(I=6)清（回价格次数 / 清零），星系重置(G=5)不清。
	// 用级别框架判定，避免把「清」写死；YG 2026-12-07。
	if (ADI_isResetBy("infPower", ADI_RESET_LEVELS.i)) player.inf.power = new Decimal(0)
	const clearIdAmt = ADI_isResetBy("idAmt", ADI_RESET_LEVELS.i)
	for (let i = 1; i <= 8; i++) ADI_idSetAmt(i, clearIdAmt ? ADI_pcs("inf", 20 + i) : ADI_idAmt(i))

	// 复制品数量/计时保留级别 G(5)，IC8B 后 I(6)：按 ADI_keepLevel("rep") 判定是否清。
	// 升级等级(repBuyables=I)始终保留——无限重置同级不清，只有 E/NG 清。
	if (player.rep && ADI_isResetBy("rep", ADI_RESET_LEVELS.i)) {
		player.rep.points = new Decimal(0)
		player.rep.timer = 0
	}
	if (player.a) { player.a.lastBuy = 0 }   // C3C：下次购买从 0.1% 起算
}

// 引擎原生重置的 onPrestige 钩子：只调 I 级重置内容，IP 入账由引擎 addPoints 负责。
// 注意：不动 activeChallenge（挑战层不重置，进行中的挑战不该被打断）；
//       inf 层自身不在这里复原，否则会抹掉本次要入账的 IP 与已买的 IU / IPB / ID。
function ADI_onInfPrestige(gain) {
	if (!player.inf) return
	player.inf.times = ADI_infTimes().add(ADI_infTimesGain())   // 本次无限获得的次数（C13B 可放大）
	ADI_iResetContent(false)
}

// 兼容入口：sim 里的 ADI_doInfReset() 转发到引擎原生 doReset("inf")，
// 真正流程是 prestige-button → doReset → onPrestige（范围）→ addPoints（IP 入账）。
function ADI_doInfReset() {
	if (!player.inf || typeof doReset !== "function") return false
	doReset("inf")
	return true
}

// 无限维度 ID1–ID8：花 IP 买，价格/效果同 AD 口径（表在下方），数量另存 player.inf.idAmt1..8。
// 链式 ID8→…→ID1→Infinity Power；产量 = amt × IDMult（不吃 Tickspeed）。
const ADI_ID_DIMS = [
	{ n: 1, id: 21, MultpP: new Decimal(15), Startcost: new Decimal("1e8"),   Basecost: new Decimal("1e3"),   Basescale: new Decimal(4) },
	{ n: 2, id: 22, MultpP: new Decimal(20), Startcost: new Decimal("1e11"),  Basecost: new Decimal("2e4"),   Basescale: new Decimal(10) },
	{ n: 3, id: 23, MultpP: new Decimal(25), Startcost: new Decimal("1e16"),  Basecost: new Decimal("1e6"),   Basescale: new Decimal(30) },
	{ n: 4, id: 24, MultpP: new Decimal(30), Startcost: new Decimal("1e25"),  Basecost: new Decimal("1e8"),   Basescale: new Decimal(100) },
	{ n: 5, id: 25, MultpP: new Decimal(35), Startcost: new Decimal("1e40"),  Basecost: new Decimal("3e12"),  Basescale: new Decimal(400) },
	{ n: 6, id: 26, MultpP: new Decimal(40), Startcost: new Decimal("1e90"),  Basecost: new Decimal("1e16"),  Basescale: new Decimal("2.5e3") },
	{ n: 7, id: 27, MultpP: new Decimal(45), Startcost: new Decimal("1e120"), Basecost: new Decimal("1e24"),  Basescale: new Decimal("4e4") },
	{ n: 8, id: 28, MultpP: new Decimal(50), Startcost: new Decimal("1e180"), Basecost: new Decimal("1e30"),  Basescale: new Decimal("1e6") },
]

function ADI_idCostAt(n) {
	const dim = ADI_ID_DIMS[n - 1]
	if (!dim) return new Decimal(Infinity)
	const costPcs = ADI_costPcs("inf", dim.id)

	// —— 第一步：加减 ——
	let v = new Decimal(0).add(ADI_nerf22Start(dim.Startcost))

	// —— 第二步：乘除 ——
	v = v.times(ADI_nerf22Base(ADI_cc5IdBase(dim.Basecost)).pow(costPcs))
	v = v.times(dim.Basescale.pow(costPcs.div(7).pow(2)))

	return v
}

function ADI_idMultBase(n) {
	const dim = ADI_ID_DIMS[n - 1]
	if (!dim) return new Decimal(1)
	const effPcs = ADI_effPcs("inf", dim.id)

	// —— 第一步：加减 ——
	let v = new Decimal(1)

	// —— 第二步：乘除 ——
	v = v.times(ADI_nerf24IdMultpP(dim.MultpP).pow(effPcs))
	if (ADI_erHas(2, 41)) v = v.times(10)   // ER4.1（直接→Inf）：IDMultpP ×10
	if (ADI_erHas(1, 24)) v = ADI_ec2FlipMul(v, ADI_ec2FlipPow(ADI_dsMult(), new Decimal(0.03)))   // ER2.4（DS→Inf）：DSMult^0.03；EC2C 乘→除、^x→^(1/x)
	if (ADI_erHas(1, 64)) v = v.times(ADI_repBonusAmt().pow(0.12))   // ER6.4（Rep→Inf）：IDMult ×Rep^0.12

	return v
}

// 逐维公开名：一行转发
function ADI_ID1cost() { return ADI_idCostAt(1) }
function ADI_ID2cost() { return ADI_idCostAt(2) }
function ADI_ID3cost() { return ADI_idCostAt(3) }
function ADI_ID4cost() { return ADI_idCostAt(4) }
function ADI_ID5cost() { return ADI_idCostAt(5) }
function ADI_ID6cost() { return ADI_idCostAt(6) }
function ADI_ID7cost() { return ADI_idCostAt(7) }
function ADI_ID8cost() { return ADI_idCostAt(8) }

function ADI_ID1mult() { return ADI_idMultBase(1) }
function ADI_ID2mult() { return ADI_idMultBase(2) }
function ADI_ID3mult() { return ADI_idMultBase(3) }
function ADI_ID4mult() { return ADI_idMultBase(4) }
function ADI_ID5mult() { return ADI_idMultBase(5) }
function ADI_ID6mult() { return ADI_idMultBase(6) }
function ADI_ID7mult() { return ADI_idMultBase(7) }
function ADI_ID8mult() { return ADI_idMultBase(8) }

// 无限维度倍率分发：1..8 → 各自的 IDMult，再乘复制品倍率 / PU0.1 / CU3.2 / EU1.1 / IC1B
function ADI_idMult(i) {
	if (typeof ADI_ec === "function" && ADI_ec(9) && i >= 6) return new Decimal(1)   // EC9C：I6D–I8D 倍率=1
	if (!ADI_ID_DIMS[i - 1]) return new Decimal(1)
	let v = ADI_idMultBase(i)
	// IC6C：Rep 效果改为降低 IDMult（IC7C 的 ID倍率×0 已移除，改为无限力量指数×0）
	v = ADI_ic(6) ? v.div(ADI_repMult()) : v.times(ADI_repMult())
	v = v.times(ADI_pu11IdMult(i))   // PU0.1
	v = v.times(ADI_cu32IdMult())    // CU3.2
	v = v.times(ADI_euEffect(11))    // EU1.1
	// IC1B：ID 倍率 × log10(Tickspeed 效果)；条件 = IC1 已完成 且 该 ID 的自动化开启
	if (ADI_autoOwned(101) && ADI_autoActive(100 + i)) v = v.times(ADI_tsMult().log10())
	if (typeof ADI_ec === "function" && ADI_ec(5)) v = v.pow(0.25)   // EC5C：最终 IDMult ^0.25
	return ADI_ec11DimOut("inf", 20 + i, v)   // EC11C 削弱 + EC11B 峰值奖励
}

// 无限维度价格分发
function ADI_idCost(i) {
	return ADI_idCostAt(i)
}

// PU2.2 / Continuum 用：ID 原价格公式在给定 q 处的值（q 走 ADI_costPcs 的同一套变换）
// 原实现只区分 1/2，i>=3 静默落进 ID3 的参数；改成查表后 1..8 都正确。
function ADI_idRawCostAt(i, q) {
	const dim = ADI_ID_DIMS[i - 1]
	if (!dim) return new Decimal(Infinity)
	const costPcs = ADI_costPcs("inf", dim.id, q)
	return ADI_nerf22Start(dim.Startcost)
		.times(ADI_nerf22Base(ADI_cc5IdBase(dim.Basecost)).pow(costPcs))
		.times(dim.Basescale.pow(costPcs.div(7).pow(2)))
}

// 无限维度数量（amt）：生产累积，存 player.inf.idAmt1..8（扁平字段）
function ADI_idAmt(i) {
	if (i < 1 || i > 8) return new Decimal(0)
	const v = player.inf && player.inf["idAmt" + i]
	return v === undefined ? new Decimal(0) : new Decimal(v)
}

function ADI_idSetAmt(i, v) {
	if (!player.inf) return
	player.inf["idAmt" + i] = v
}

// 单维产量（每秒）= 数量(amt) × IDMult
function ADI_idProd(i) {
	if (i < 1 || i > 8) return new Decimal(0)
	return ADI_idAmt(i).times(ADI_idMult(i))
}

// Infinity Power（ID 链的产物）
function ADI_infPower() {
	if (!player.inf || player.inf.power === undefined) return new Decimal(0)
	return new Decimal(player.inf.power)
}

// powerMult = max(1, Infinity Power)^2.5（IC8C 指数 ÷5 → 0.5；IC7C 指数 ×0；IC7B 指数 +0.5）
// 无限力量的「指数」（2.5 起，受 IC7B / ER4.4 / IC8C / IC7C 影响）；效果 = max(1, PWR)^该指数
function ADI_powerExp() {
	let exp = new Decimal(2.5)
	// —— 第一步：加减 ——
	if (ADI_icDone(7)) exp = exp.add(0.5)   // IC7B：指数 +0.5
	if (ADI_erHas(1, 44)) exp = exp.add(new Decimal(0.05).times(ADI_powerTbPcs().pow(0.5)))   // ER4.4（TB→Inf）：指数 +0.05×TB^0.5
	// —— 第二步：乘除 ——
	if (ADI_ic(8)) exp = exp.div(5)   // IC8C：指数 ÷5（2.5→0.5）
	if (ADI_ic(7)) exp = exp.times(0)  // IC7C：指数 ×0（无限力量效果归 1）
	return exp
}
function ADI_powerMult() {
	return new Decimal(1).max(ADI_infPower()).pow(ADI_powerExp())
}

// 链式生产：ID8→ID7→…→ID1→Infinity Power。
// 同一 tick 内先算完所有增量再统一累加，避免「同 tick 连锁加速」（与 AM 维度链同口径）。
function ADI_idProduce(diff) {
	const step = new Decimal(diff)
	const gains = {}
	for (let i = 8; i >= 1; i--) {
		const gain = ADI_idProd(i).times(step)
		if (!gain.gt(0)) continue
		const target = i === 1 ? "power" : i - 1
		gains[target] = (gains[target] || new Decimal(0)).add(gain)
	}
	for (let i = 1; i <= 8; i++) {
		if (gains[i] && gains[i].gt(0)) ADI_idSetAmt(i, ADI_idAmt(i).add(gains[i]))
	}
	if (gains.power && gains.power.gt(0)) player.inf.power = ADI_infPower().add(gains.power)
}

// IP 超过无限里程碑门槛后，买 ID 不再消耗 IP（严格大于，等于门槛仍照常扣费）。
// 纯读：标记未锁存时按当前 IP 判定；锁存写入在 ADI_checkLatchMilestones()（每 tick 一次）。
const ADI_ID_FREE_THRESHOLD = new Decimal("1e1000")
function ADI_idFreeBuy() {
	if (player.adiIdFree === true) return true
	return ADI_infPoints().gt(ADI_ID_FREE_THRESHOLD)
}
function ADI_canBuyId(i) {
	return ADI_idFreeBuy() || ADI_infPoints().gte(ADI_idCost(i))
}

// 单次购买（不刷 tmp）：供「买满」与自动化批量调用，本 tick 末尾统一刷一次 inf 层
function ADI_buyIdOnce(i) {
	if (i < 1 || i > 8) return false
	if (!player.inf || !player.inf.points) return false
	const free = ADI_idFreeBuy()
	const cost = ADI_idCost(i)
	if (!free && player.inf.points.lt(cost)) return false
	const id = 20 + i
	if (!free) player.inf.points = player.inf.points.sub(cost)
	setBuyableAmount("inf", id, ADI_pcs("inf", id).add(1))
	ADI_idSetAmt(i, ADI_idAmt(i).add(1))
	return true
}

// 买一个 ID：花 IP → 价格次数 +1（只改 buyable）→ 数量 +1（amt）
function ADI_buyId(i) {
	if (!ADI_buyIdOnce(i)) return false
	updateBuyableTemp("inf")
	return true
}

// 买满单维 ID：refresh=false 供自动化批量调用（以前是 while(ADI_buyId) 每买一次刷一次全层 tmp）
function ADI_buyMaxId(i, refresh = true) {
	if (!ADI_canBuyId(i)) return false
	let bought = false
	let guard = 0
	while (guard++ < ADI_BUYMAX_LIMIT && ADI_buyIdOnce(i)) bought = true
	if (refresh && bought) updateBuyableTemp("inf")
	return bought
}

// 供 row2.js 生成 ID1–ID8 的 8 个 buyable（id 21–28）：按钮逻辑写一次，文案与以前逐字相同。
// 以前这 8 个 buyable 在 row2 里手写 107 行，改一条显示要复制 8 遍。
function ADI_idBuyables() {
	const out = {}
	for (let i = 1; i <= 8; i++) {
		const id = 20 + i
		out[id] = {
			title: "无限维度 " + i,
			tooltip: function () { return "有效购买数：" + format(ADI_effPcs("inf", id)) },
			cost: function () { return ADI_idCost(i) },
			canAfford: function () { return ADI_canBuyId(i) },
			buy: function () { ADI_buyId(i) },
			display: function () {
				return "数量 " + format(ADI_idAmt(i)) +
					"\n倍率 ×" + format(ADI_idMult(i)) +
					"\n产量 " + format(ADI_idProd(i)) + "/s" +
					"\n价格 " + format(ADI_idCost(i)) + " IP"
			},
		}
	}
	return out
}

// ---- IPB1.1–1.4：花 IP 的 buyable（id 11–14）----
// 四条的差别只有「效果 / 价格 / 显示文案 / 是否 NG2 解锁」，所以统一成一张表：
// 数值改这里；界面由 row2.js 调的 ADI_ipbBuyables() 生成，不用再手抄四份 buyable。
const ADI_IPB_DEFS = [
	{
		id: 11, title: "IPB1.1",
		// 效果 = 1 + 0.2 × effPcs^0.75（DBMult 底数的倍率）
		effect: function () {
			const pcs = ADI_effPcs("inf", 11)
			return new Decimal(1).add(new Decimal(0.2).times(pcs.pow(0.75)))
		},
		// 价格 = 6^(1 + costPcs)
		cost: function () {
			return new Decimal(6).pow(new Decimal(1).add(ADI_costPcs("inf", 11)))
		},
		display: function () {
			return "DBBase ×" + format(ADI_DB_MultpP.times(ADI_ipbEffect(1))) +
				"\n当前 DBMult ×" + format(ADI_dbDimMult())
		},
	},
	{
		id: 12, title: "IPB1.2",
		// 效果 = 1 + 0.15 × effPcs（ADMult 底数的倍率）
		effect: function () {
			const pcs = ADI_effPcs("inf", 12)
			return new Decimal(1).add(new Decimal(0.15).times(pcs))
		},
		// 价格 = 10^(costPcs^2)
		cost: function () {
			return new Decimal(10).pow(ADI_costPcs("inf", 12).pow(2))
		},
		display: function () {
			return "AD MultpP ×" + format(ADI_ipbEffect(2))
		},
	},
	{
		id: 13, title: "IPB1.3",
		// 效果 = (2 + EB1.2 加值)^effPcs（乘在 IP gain 上）
		effect: function () {
			const pcs = ADI_effPcs("inf", 13)
			return new Decimal(1).times(new Decimal(2).add(ADI_ebEffect(32)).pow(pcs))
		},
		// 价格 = 16^(costPcs^1.1)
		cost: function () {
			return new Decimal(16).pow(ADI_costPcs("inf", 13).pow(1.1))
		},
		display: function () {
			return "IP gain ×" + format(ADI_ipbEffect(3))
		},
	},
	{
		id: 14, title: "IPB1.4",
		unlocked: function () { return ADI_ngMilestone2() },
		// 效果 = (log10(100+Inf Power))^(0.5×effPcs)（乘在 IP gain 上）
		effect: function () {
			if (!ADI_ngMilestone2()) return new Decimal(1)   // NG2 解锁前不生效
			const pcs = ADI_effPcs("inf", 14)
			if (pcs.lte(0)) return new Decimal(1)            // 未购买时不生效
			return new Decimal(100).add(ADI_infPower()).log10().pow(pcs.times(0.5))
		},
		// 价格 = 1e110 × (1e4)^costPcs × 4^(costPcs^1.25)
		cost: function () {
			const pcs = ADI_costPcs("inf", 14)
			return new Decimal("1e110")
				.times(new Decimal("1e4").pow(pcs))
				.times(new Decimal(4).pow(pcs.pow(1.25)))
		},
		display: function () {
			return "IP gain ×" + format(ADI_ipbEffect(4))
		},
	},
]

function ADI_ipbDef(n) { return ADI_IPB_DEFS[n - 1] }
// 对外统一入口：n = 1..4（原来的 ADI_ipb11Effect 这类具名函数已并入表）
function ADI_ipbEffect(n) { const d = ADI_ipbDef(n); return d ? d.effect() : new Decimal(1) }
function ADI_ipbCost(n) { const d = ADI_ipbDef(n); return d ? d.cost() : new Decimal(Infinity) }

// 供 row2.js 生成 4 个 buyable：文案在表里，按钮逻辑在这里写一次
function ADI_ipbBuyables() {
	const out = {}
	for (let n = 1; n <= ADI_IPB_DEFS.length; n++) {
		const d = ADI_IPB_DEFS[n - 1]
		const b = {
			title: d.title,
			tooltip: function () { return "有效购买数：" + format(ADI_effPcs("inf", d.id)) },
			cost: function () { return d.cost() },
			canAfford: function () { return ADI_infPoints().gte(d.cost()) },
			buy: function () { ADI_buyIpb(n) },
			display: function () { return d.display() + "\n价格 " + format(d.cost()) + " IP" },
		}
		if (d.unlocked) b.unlocked = function () { return d.unlocked() }
		out[d.id] = b
	}
	return out
}

// 单次购买 IPB（不刷 tmp；effPcs = costPcs = pcs，无需额外字段）
function ADI_buyIpbOnce(n) {
	const d = ADI_ipbDef(n)
	if (!d) return false
	if (!player.inf || !player.inf.points) return false
	const cost = d.cost()
	if (player.inf.points.lt(cost)) return false
	player.inf.points = player.inf.points.sub(cost)
	setBuyableAmount("inf", d.id, ADI_pcs("inf", d.id).add(1))
	return true
}

// 买一个 IPB：花 IP → 价格次数 +1
function ADI_buyIpb(n) {
	if (!ADI_buyIpbOnce(n)) return false
	updateBuyableTemp("inf")
	return true
}

// 买满单个 IPB：refresh=false 供自动化批量调用，本 tick 末尾统一刷一次 inf 层
function ADI_buyMaxIpb(n, refresh = true) {
	let bought = false
	let guard = 0
	while (guard++ < ADI_BUYMAX_LIMIT && ADI_buyIpbOnce(n)) bought = true
	if (refresh && bought) updateBuyableTemp("inf")
	return bought
}
// IU1.1–3.3：原生 upgrades（player.inf.upgrades）；未购买返回中性值（乘 1 / 加 0）。

const ADI_IU11_PRICE = new Decimal(100)
const ADI_IU12_PRICE = new Decimal(325)
const ADI_IU13_PRICE = new Decimal(2880)
const ADI_IU21_PRICE = new Decimal(666)
const ADI_IU22_PRICE = new Decimal(4444)
const ADI_IU23_PRICE = new Decimal(114514)
const ADI_IU31_PRICE = new Decimal("1e270")
const ADI_IU32_PRICE = new Decimal("1e233")
const ADI_IU33_PRICE = new Decimal("1e8")

const ADI_IU11_ID = 11
const ADI_IU12_ID = 12
const ADI_IU13_ID = 13
const ADI_IU21_ID = 21
const ADI_IU22_ID = 22
const ADI_IU23_ID = 23
const ADI_IU31_ID = 31
const ADI_IU32_ID = 32
const ADI_IU33_ID = 33

// 无限次数（player.inf.times，每次无限重置 +1；IU3.3 还会自动加）
function ADI_infTimes() {
	if (!player.inf || player.inf.times === undefined) return new Decimal(0)
	return new Decimal(player.inf.times)
}

// 无限次数在「效果公式」里的取值：ER2.1.1（表2 直接→直接）后统一按 ^3 计（YG 2026-12-06）。
// 注意：产量/存档/显示仍用 ADI_infTimes()（原始次数），只有效果公式走这里。
function ADI_infTimesEff() {
	const t = ADI_infTimes()
	// 用连乘而非 pow(3)：Decimal.pow 对整数幂会带浮点误差（2^3 → 7.999999999999999）
	return ADI_erHas(2, 11) ? t.times(t).times(t) : t
}

// 本次无限可获得的无限次数：C13B 完成后 = max(1, 本次无限最高 DB^0.5)，否则 1（IU3.3 的输入）
function ADI_infTimesGain() {
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const base = new Decimal(1)

	// —— 第二步：乘除 ——
	v = v.times(base)
	if (ADI_chDone(13)) {
		const peak = (player.a && player.a.peakDimBoost) || new Decimal(0)
		v = peak.pow(0.5).max(1)
	}

	return v
}

// C13B 的被动 IP 属于自动化（开关开启即生效，跨 NG 保留）
// 每秒 IP = 可获得IP × 0.01% / (log10(1e10 + 可获得IP))^2；
// 本函数返回「系数」，由引擎 passiveGeneration 按 resetGain(=ADI_infGain()) × 系数 × diff 入账。
function ADI_ch13PassiveIPRate() {
	if (!ADI_autoActive(13)) return new Decimal(0)
	const gain = ADI_infGain()
	// —— 第一步：加减 ——
	const base = new Decimal("1e10").add(gain)
	return new Decimal(0.0001).div(base.log10().pow(2))
}

// 已完成的挑战数（IU2.2 的输入）= 普通挑战完成数 + 2 × 无限挑战完成数。
// 挑战全部单次完成（全仓没有 completionLimit），所以「完成数」= 「完成了几个」：
//   normalDone 已含 普通 13 + CC 5；每个 IC 再额外算 2 个（YG 2026-11-29）。
function ADI_completedChallenges() {
	return ADI_normalDone() + 2 * ADI_icDoneCount()
}

// IU1.1 效果（乘进 ADMult）= (log10(10 + 4 × 游玩分钟数))^2
function ADI_iu11Effect() {
	if (!ADI_iuOn(ADI_IU11_ID)) return new Decimal(1)
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const minutes = new Decimal(player.timePlayed || 0).div(60)
	const base = new Decimal(10).add(minutes.times(4))
	// —— 第二步：乘除 ——
	v = v.times(base.log10().pow(2))
	return v
}

// IU1.2 效果（乘进 AD 价格）= 1 / (1 + IP)
function ADI_iu12Effect() {
	if (!ADI_iuOn(ADI_IU12_ID)) return new Decimal(1)
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const base = new Decimal(1).add(ADI_infPoints())
	// —— 第二步：乘除 ——
	v = v.div(base)
	return v
}

// IU1.3 加成（加到 TB 第一效果系数）= +2
function ADI_iu13TBExtra() {
	return ADI_iuOn(ADI_IU13_ID) ? new Decimal(2) : new Decimal(0)
}

// IU2.1 效果（加到 AD 的 effPcs）= 2 × log10(1 + 无限次数)
// ER2.1.1（表2 直接→直接）：无限次数在所有效果公式中按 ^3 计
function ADI_iu21Effect() {
	if (!ADI_iuOn(ADI_IU21_ID)) return new Decimal(0)
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const itBase = ADI_infTimesEff()   // ER2.1.1：无限次数按 ^3 计
	const base = new Decimal(1).add(itBase)
	// —— 第二步：乘除 ——
	v = v.times(base.log10()).times(2)
	return v
}

// IU2.2 效果（乘进 Tkspd）= 2^(已完成挑战数)
function ADI_iu22Effect() {
	if (!ADI_iuOn(ADI_IU22_ID)) return new Decimal(1)
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	// —— 第二步：乘除 ——
	v = v.times(new Decimal(2).pow(ADI_completedChallenges()))
	return v
}

// IU2.3 效果（乘进 ADMult）= IP^0.1 × (log10(100 + IP))^2
function ADI_iu23Effect() {
	if (!ADI_iuOn(ADI_IU23_ID)) return new Decimal(1)
	const ip = ADI_infPoints()
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const base = new Decimal(100).add(ip)
	// —— 第二步：乘除 ——
	v = v.times(ip.pow(new Decimal(0.1)).times(base.log10().pow(2)))
	return v
}

// IU3.1 效果（加进 Tkspd 有效购买数）= 8 × 星系有效购买数（未买则加 0）
function ADI_iu31Effect() {
	if (!ADI_iuOn(ADI_IU31_ID)) return new Decimal(0)
	return new Decimal(8).times(ADI_effPcs("a", 33))
}

// IU3.2 效果（加进 DB / TB / G 的有效购买数）= 0.4 × (log10(10 + IP))^0.4
function ADI_iu32Effect() {
	if (!ADI_iuOn(ADI_IU32_ID)) return new Decimal(0)
	const ip = ADI_infPoints()
	// —— 第一步：加减 ——
	const base = new Decimal(10).add(ip)
	return new Decimal(0.4).times(base.log10().pow(new Decimal(0.4)))
}

// IU3.3 每秒自动获得的无限次数 = 本次无限可获得的无限次数（ADI_infTimesGain，含 C13B 的 DB 峰值^0.5）× 1%
function ADI_iu33Effect() {
	if (!ADI_iuOn(ADI_IU33_ID)) return new Decimal(0)
	return ADI_infTimesGain().times(new Decimal(0.01))
}
