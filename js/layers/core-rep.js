/* core-rep.js —— 复制品 Rep
 */

// 复制品 Rep：数量存 player.rep.points（≥1），timer 累加；每 interval 秒数量 × 复制能力。
// 两条升级花 IP；Rep 倍率 (lg(10+Rep))^3 乘进 ID 倍率；无限重置清数量与计时（IC8B 例外）。

const ADI_REP_INTERVAL_ID = 11
const ADI_REP_POWER_ID = 12

function ADI_repAmt() {
	if (!player.rep || player.rep.points === undefined) return new Decimal(1)
	return new Decimal(player.rep.points).max(1)   // 数量下限 1（重置后为 0 时也按 1 计）
}
// CC5C：计算加成时的复制品数量 ^0.2（只影响加成，不影响复制间隔/成长）
function ADI_cc5RepAmt() { return ADI_cc(5) ? ADI_repAmt().pow(0.2) : ADI_repAmt() }
// 计算「加成」时用的复制品数量：在 CC5C 口径之上，ER2.36（Ctn→Rep）再 × (Ctn 4 种资源连乘)^2。
// 只用于加成公式（Rep 倍率 / IC8C / ER6.3-6.5），不用于复制间隔与成长。
function ADI_repBonusAmt() {
	let a = ADI_cc5RepAmt()
	if (ADI_erHas(2, 36)) {
		let prod = new Decimal(1)
		for (let i = 1; i <= 4; i++) prod = prod.times(ADI_cResBonus(i))
		a = a.times(prod.pow(2))
	}
	return a
}

// 价格（花 IP）：指数按三段式构造，有底数的幂全归乘除步
function ADI_repCost(id) {
	const repPcs = ADI_costPcs("rep", id)

	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const expBase = id === ADI_REP_INTERVAL_ID
		? new Decimal(70).add(repPcs.times(10))
		: new Decimal(70).add(repPcs.times(5))

	// —— 第二步：乘除 ——
	const divPart = repPcs.div(7)
	const tail = id === ADI_REP_INTERVAL_ID
		? divPart.pow(2)
		: new Decimal(0.2).times(divPart.pow(1.5))
	const exp = expBase.add(tail)
	v = v.times(new Decimal(10).pow(exp))
	if (ADI_erHas(2, 56)) v = v.div(ADI_eternityPoints().pow(9))   // ER2.56（E→Rep）：RepU 价格 ÷ EP^9

	// —— 第三步：乘方 ——
	if (typeof ADI_ec === "function" && ADI_ec(10)) v = v.pow(2)   // EC10C：价格整体 ^2（pcs×3 已在 costPcs 规则表）

	return v
}

// 复制间隔（秒）= 1.2 × (1+0.01×lg(Rep)^0.5) × 2^(lg(Rep)/600) × 0.9^effPcs
function ADI_repInterval() {
	const lr = ADI_repAmt().log10()

	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const base = new Decimal(1).add(lr.pow(0.5).times(0.01))

	// —— 第二步：乘除 ——
	v = v.times(new Decimal(1.2).times(base))
		.times(new Decimal(2).pow(lr.div(600)))
		.times(new Decimal(0.9).pow(ADI_effPcs("rep", ADI_REP_INTERVAL_ID)))
	if (ADI_icDone(6)) v = v.div(ADI_tsEffPcs().pow(0.25).max(1))   // IC6B：复制速度 ×Ts有效数量^0.25（间隔取倒数）
	if (ADI_erHas(2, 16)) v = v.div(8)   // ER2.6（直接→Rep）：复制速度 ×8（间隔 ÷8）
	if (ADI_erHas(2, 26)) v = v.div(ADI_tsEffPcs().pow(0.75).max(1))   // ER2.26（AM→Rep）：复制速度 ×Ts有效数量^0.75（间隔取倒数）

	// —— 第三步：乘方 ——
	// EC10C：复制速度 ^0.75 → 间隔 ^(1/0.75)=^(4/3)（速度=1/间隔）
	if (typeof ADI_ec === "function" && ADI_ec(10)) v = v.pow(new Decimal(4).div(3))

	return v
}

// 复制能力 = 1 + 0.015×effPcs
function ADI_repPower() {
	// —— 第一步：加减 ——
	let v = new Decimal(1).add(ADI_effPcs("rep", ADI_REP_POWER_ID).times(0.015)).add(ADI_cu42RepPowerAdd())   // CU4.2：+0.01×(lg(100+Exponent))^0.75
	if (ADI_erHas(1, 61)) v = v.pow(3)   // ER6.1（Rep→直接）：复制能力 ^3
	if (ADI_erHas(2, 46)) v = v.pow(ADI_powerExp())   // ER2.46（Inf→Rep）：复制能力 ^(Inf PWR 的指数)
	if (typeof ADI_ec === "function" && ADI_ec(10)) v = v.pow(0.75)   // EC10C：复制能力 ^0.75
	return v
}

// 复制品倍率 = (lg(10+Rep))^3，乘进每个 ID 的倍率
function ADI_repMult() {
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const base = new Decimal(10).add(ADI_repBonusAmt()).log10()

	// —— 第二步：乘除 ——
	v = v.times(base.pow(3))

	return v
}

// 每 interval 秒 Rep 数量 × 能力（guard 防止极端小间隔死循环）
// 旧写法在触发 guard 时把 timer 直接清零 —— 会静默丢掉「本次所有未处理的复制时间」，
// 长离线补帧时表现为复制品少涨一大截。改为保留余数（下一帧继续消化）+ 只提示一次。
let ADI_REP_GUARD_WARNED = false
function ADI_repTick(diff) {
	if (!player.rep) return
	player.rep.timer = (player.rep.timer || 0) + diff
	let guard = 0
	const interval = ADI_repInterval().toNumber()
	if (!(interval > 0)) { player.rep.timer = 0; return }   // 间隔异常（0/NaN）时不进入循环
	while (player.rep.timer >= interval && guard++ < 1000) {
		player.rep.timer -= interval
		player.rep.points = ADI_repAmt().times(ADI_repPower())
	}
	if (guard >= 1000) {
		if (!ADI_REP_GUARD_WARNED) {
			ADI_REP_GUARD_WARNED = true
			console.warn("[ADI] Replicanti 单帧复制次数达到上限 1000，剩余 " + player.rep.timer + " 秒将顺延到后续帧（不再清零）")
		}
	}
}

// 单次购买复制品升级（不刷 tmp；口径 effPcs = costPcs = pcs）
function ADI_buyRepOnce(id) {
	if (id !== ADI_REP_INTERVAL_ID && id !== ADI_REP_POWER_ID) return false
	const cost = ADI_repCost(id)
	if (!player.rep || !player.inf || !player.inf.points || player.inf.points.lt(cost)) return false
	player.inf.points = player.inf.points.sub(cost)
	setBuyableAmount("rep", id, ADI_pcs("rep", id).add(1))
	return true
}

// 买一次：花 IP → pcs +1
function ADI_buyRep(id) {
	if (!ADI_buyRepOnce(id)) return false
	updateBuyableTemp("rep")
	return true
}

// 买满单个复制品升级：refresh=false 供自动化批量调用
function ADI_buyMaxRep(id, refresh = true) {
	let bought = false
	let guard = 0
	while (guard++ < ADI_BUYMAX_LIMIT && ADI_buyRepOnce(id)) bought = true
	if (refresh && bought) updateBuyableTemp("rep")
	return bought
}
