/* core-ctn.js —— 连续层 Ctn（CP / 4 个 CD / CBuyable / CU）。CC 挑战的定义在 core-challenges.js。
 *
 * 重置链（YG 定，名字的唯一定义在 core-ng.js 的 ADI_RESET_CHAIN）：ad — ds — ctn — db — tb — g — i — e。
 *   「保留级别」= 该层内容能扛到哪一级；判定 ADI_isResetBy(id, resetLevel) = 级别(resetLevel) > keepLevel(id)。
 *   Ctn 自己的重置只清 DS 及之前，CP/CD/res/升级与 CC 全部保留（同级保留）；DB 及以上才连带清 Ctn。
 */

// 连续点数（ctn 层原生资源 player.ctn.points）
function ADI_ctnPoints() {
	if (!player.ctn || player.ctn.points === undefined) return new Decimal(0)
	return new Decimal(player.ctn.points)
}

// EC3C：连续层级的 5 种资源（CP + res1..4）在「计算加成时」^0.05。
// 只用于加成公式（不作为价格/门槛/扣费）；i=0 为 CP，i=1..4 为 res1..4。
function ADI_cResBonus(i) {
	const raw = i === 0 ? ADI_ctnPoints() : ADI_cdRes(i)
	return (typeof ADI_ec === "function" && ADI_ec(3)) ? raw.pow(0.05) : raw
}

// 本次连续重置可得 CP = (A8DeffPcs^e)^(A8DeffPcs^e)，e = 0.5 + CU5.1(0.15)
// 未满足门槛（A8DeffPcs ≤ 1）返回 0，引擎按钮据此灰显。
function ADI_ctnGain() {
	const a8 = ADI_effPcs("a", 24)
	if (a8.lte(1)) return new Decimal(0)

	// —— 第一步：加减 ——
	let root = a8.pow(ADI_cu51A8Exp())
	const ec3On = (typeof ADI_ec === "function" && ADI_ec(3))
	const cpExp = ec3On ? root.times(0.75) : root   // EC3C：CP = root^(root×0.75)

	// —— 第二步：乘除 ——
	let v = new Decimal(1).times(root.pow(cpExp))
	v = v.times(ADI_cu11Mult())   // CU1.1：×(1+连续次数)^2
	v = v.times(ADI_cu12Mult())   // CU1.2：×1.2^(5 个 CBuyable + 4 个 CD 的 effPcs 总和)
	v = v.times(ADI_euEffect(11)) // EU1.1：×lg(100+当前EP)^2
	if (ADI_erHas(1, 43)) v = v.times(new Decimal(6).pow(ADI_tbEffPcs()))   // ER4.3（TB→Ctn）：CPgain ×6^TB
	if (ADI_erHas(1, 63)) v = v.times(ADI_repBonusAmt().pow(0.33))   // ER6.3（Rep→Ctn）：CPgain ×Rep^0.33

	return ADI_dltExp(v)   // Dlt：10^x → 10^(x^0.8)
}

// 连续次数（player.ctn.times，初值 1）：参考无限次数，Ctn 重置累加（同级保留），DB 及以上清回初值。
function ADI_ctnTimes() {
	if (!player.ctn || player.ctn.times === undefined) return new Decimal(1)
	return new Decimal(player.ctn.times)
}

// 本次连续重置获得的连续次数 = 1 × CU2.1 效果（A8D effPcs^0.75；CU2.1 未买则 ×1）
function ADI_ctnTimesGain() {
	return new Decimal(1).times(ADI_cu21Mult())
}

// 门槛：A8DeffPcs > 1
function ADI_canCtn() {
	return ADI_effPcs("a", 24).gt(1)
}

// 清 Ctn 层内容：按重置级别判定（Ctn 自己重置不清）；CP 随后由引擎 addPoints 入账本次 gain。
function ADI_resetCtnContent(resetLevel) {
	if (!player.ctn) return
	if (ADI_isResetBy("ctn", resetLevel)) {
		// 连续次数的保留级别 = Ctn(2)：Ctn 自己重置时由 onPrestige 写回 old+gain（累加），DB 及以上重置清回初值 1
		const keepTimes = !ADI_isResetBy("ctnTimes", resetLevel)
		layerDataReset("ctn", keepTimes ? ["times"] : [])
		updateBuyableTemp("ctn")
	}
	// CC 与三类挑战同为保留级别 I：Ctn/DB/TB/G/I 都不清，只有 E 与 NG 清（YG 2026-12-03）
	if (player.cc && ADI_isResetBy("cc", resetLevel)) layerDataReset("cc")
}

// 引擎原生重置的 onPrestige 钩子：只做重置范围，CP 入账由引擎 addPoints 负责。
// 重置链 AD/Tkspd —— DS —— Ctn —— DB —— TB —— G —— I：Ctn 在 DS 之上、DB 之下，
// 故只清 DS 及之前（= DB 重置的 a 层范围，保留 DB/TB/G）；同级保留，自己的 CP/CD/res/升级不清；本次 gain 由引擎累加。
function ADI_onCtnPrestige() {
	if (!player.ctn) return

	// gain 依赖 A8D effPcs（CU2.1），而本次重置会清 A8D → 必须在重置前先算好连续次数收益
	const timesGain = ADI_ctnTimesGain()
	// 重置会清 times（保留级别=Ctn 自身级别），先存旧值以便末尾写回 old+gain
	const oldTimes = ADI_ctnTimes()

	player.adiAmFree = false        // 更高层重置：清 AM 免费购买锁存标记
	ADI_resetInfTimer()             // 先记录本次时长 / 峰值，再清 a 层
	// 复用 DB 的 a 层重置范围：保留 DB(32)/TB(34)/G(33)，清维度/Tkspd/DS/反物质；
	// 第三参不传 → ADI_resetLayerA 末尾按保留级别判定：Ctn 同级(2) → 连带清 Ctn 全部被跳过，CP/CD/res/升级保留；
	// CP 随后由引擎 addPoints 入账本次 gain（累加到保留的 CP 上）
	ADI_resetLayerA(ADI_aKeepBuyables(ADI_RESET_LEVELS.ctn), false, ADI_RESET_LEVELS.ctn)   // 重置级别 Ctn=2
	if (player.a) player.a.lastBuy = 0   // C3C：下次购买从 0.1% 起算

	// 连续次数：本层重置时旧次数 + 本次收益累加（保留级别 = Ctn 层级，本层不清旧值）
	player.ctn.times = oldTimes.add(timesGain)
}

// 兼容入口：sim 里的 ADI_doCtnReset() 转发到引擎 doReset("ctn")
function ADI_doCtnReset() {
	if (!player.ctn || typeof doReset !== "function") return false
	doReset("ctn")
	return true
}

const ADI_CD_COUNT = 4
const ADI_CD_BUYABLE_BASE = 11       // CD1..CD4 的 buyable id = 11..14
const ADI_CTN_BUYMAX_LIMIT = 2000

// 四组常量（顺序 CD1..CD4）；资源名：Continum / Square / exponent / circle
const ADI_CD_INFO = [
	{ name: "CD1 虚数 i",     resource: "Continum", multpP: new Decimal(1.25),
	  start: new Decimal(1),    base: new Decimal(25),    scale: new Decimal(5) },
	{ name: "CD2 根号 2",     resource: "Square",    multpP: new Decimal(2).sqrt(),
	  start: new Decimal(128),  base: new Decimal(300),   scale: new Decimal(9) },
	{ name: "CD3 自然对数 e", resource: "exponent", multpP: new Decimal(1).exp(),
	  start: new Decimal(5000), base: new Decimal(2560),  scale: new Decimal(36) },
	{ name: "CD4 圆周率 π",   resource: "circle",    multpP: new Decimal(Math.PI),
	  start: new Decimal(2e5),  base: new Decimal(2e5),   scale: new Decimal(100) },
]

function ADI_cdBuyableId(i) { return ADI_CD_BUYABLE_BASE + i - 1 }

// CD 价格 = Startcost × Basecost^costPcs × Basescale^((costPcs/7)^2)
function ADI_cdCost(i) {
	const info = ADI_CD_INFO[i - 1]
	const costPcs = ADI_costPcs("ctn", ADI_cdBuyableId(i))

	// —— 第一步：加减 ——
	let v = new Decimal(0).add(ADI_nerf22Start(info.start))

	// —— 第二步：乘除 ——
	v = v.times(ADI_nerf22Base(info.base).pow(costPcs))
	v = v.times(info.scale.pow(costPcs.div(7).pow(2)))

	return v
}

// CD 效果数量 = 自己的 effPcs
function ADI_cdEffPcs(i) {
	return ADI_effPcs("ctn", ADI_cdBuyableId(i))
}

// CD 效果 = (MultpP + CtnB1.1加值)^effPcs × CtnB4.1倍率 × EU1.1倍率
function ADI_cdMult(i) {
	// —— 第二步：乘除 ——
	const base = ADI_CD_INFO[i - 1].multpP.add(ADI_cb11MultpPAdd())   // CtnB1.1：MultpP + 0.25×effPcs
	let m = base.pow(ADI_cdEffPcs(i)).times(ADI_cb41CdMult()).times(ADI_euEffect(11))   // CtnB4.1 + EU1.1
	if (ADI_erHas(1, 13)) m = m.times(2)   // ER1.3（直接→Ctn）：连续维度 MultpP ×2
	if (ADI_erHas(1, 23)) m = ADI_ec2FlipMul(m, ADI_ec2FlipPow(ADI_dsMult().add("1e10").log10(), new Decimal(4)))   // ER2.3（DS→Ctn）；EC2C 乘→除、^x→^(1/x)
	if (ADI_erHas(1, 33)) m = m.times(ADI_dbDimMult().pow(0.07))   // ER3.3（DB→Ctn）：DBMult^0.07
	if (ADI_erHas(1, 53)) m = m.times(ADI_tsUpgEffect().pow(ADI_gPcs()))   // ER5.3（G→Ctn）：G 有效数量个 Tickspeed
	m = m.times(ADI_ec3Reward())   // EC3B：连续维度 Mult ×(挑战中最高连续点)^0.1
	return ADI_ec11DimOut("ctn", ADI_cdBuyableId(i), m)   // EC11C 削弱 + EC11B 峰值奖励
}

// CD amt（数量口径）：独立维度没有链式输入，amt = 自己的 effPcs
function ADI_cdAmt(i) {
	return ADI_cdEffPcs(i)
}

// 表2 3.2 因子：Ctn 层 5 种资源（CP + 4 个 CD 资源）连乘
function ADI_erCtn5Product() {
	let v = ADI_cResBonus(0)
	for (let i = 1; i <= 4; i++) v = v.times(ADI_cResBonus(i))
	return v
}

// 已产出的资源数量（Continum / Square / exponent / circle）
function ADI_cdRes(i) {
	if (!player.ctn || player.ctn["res" + i] === undefined) return new Decimal(0)
	return new Decimal(player.ctn["res" + i])
}

// 每 tick 产出 = amt × 效果 × diff（四者独立，不链式）
function ADI_cdProduce(diff) {
	if (!player.ctn) return
	for (let i = 1; i <= ADI_CD_COUNT; i++) {
		let gain = ADI_cdAmt(i).times(ADI_cdMult(i)).times(diff)
		// CC4B：连续维度产量 × Tickspeed 效果数量^(1 + 星系 × 0.025)
		if (ADI_ccDone(4)) gain = gain.times(ADI_tsEffPcs().pow(new Decimal(1).add(ADI_gPcs().times(0.025))))
		player.ctn["res" + i] = ADI_cdRes(i).add(gain)
	}
}

function ADI_canBuyCd(i) {
	return ADI_ctnPoints().gte(ADI_cdCost(i))
}

// 手改 pcs 后必须 updateBuyableTemp("ctn")（坑表 #5）
function ADI_buyCd(i) {
	const id = ADI_cdBuyableId(i)
	const cost = ADI_cdCost(i)
	if (ADI_ctnPoints().lt(cost)) return
	player.ctn.points = ADI_ctnPoints().sub(cost)
	setBuyableAmount("ctn", id, ADI_pcs("ctn", id).add(1))
	updateBuyableTemp("ctn")
}

// 一键买满：循环数学自己写（buyBuyable / buyMaxBuyable 不扣费，坑表 #5）
// 循环内不刷 tmp：价格/余额都走 player 与 pcs，不读 tmp；买完统一刷一次（同 AD 的批量购买）。
function ADI_buyMaxCd(i) {
	const id = ADI_cdBuyableId(i)
	let n = 0
	while (n < ADI_CTN_BUYMAX_LIMIT && ADI_canBuyCd(i)) {
		player.ctn.points = ADI_ctnPoints().sub(ADI_cdCost(i))
		setBuyableAmount("ctn", id, ADI_pcs("ctn", id).add(1))
		n++
	}
	if (n > 0) updateBuyableTemp("ctn")
}

// 5 个 CBuyable（buyable 21..25）+ 10 个 CU（upgrade 11..20）。
// 消耗资源按组：组1 CP、组2 Continum、组3 Square、组4 exponent、组5 circle。
// CBuyable 用自定义 buy 扣费（引擎 buyBuyable 不扣费，坑表）；CU 用引擎原生 currency 机制扣费。
const ADI_CBUY_ID_BASE = 21        // CBuyable1.1..5.1 → buyable id 21..25
const ADI_CU_ID_BASE = 11          // CU1.1..5.2 → upgrade id 11..20（每组 2 个）

// 组号 i=1..5 对应的消耗资源名（组1=CP，组2-5 = CD1-4 产出）
function ADI_cGroupResource(i) {
	return i === 1 ? "CP" : ADI_CD_INFO[i - 2].resource
}
function ADI_cBuyId(i) { return ADI_CBUY_ID_BASE + i - 1 }        // 21..25
function ADI_cuId(i, j) { return ADI_CU_ID_BASE + 2 * (i - 1) + j - 1 }   // 11..20

// 是否已购某 CU（hasUpgrade 兼容数字/字符串 id）
function ADI_cuHas(i, j) { return hasUpgrade("ctn", ADI_cuId(i, j)) }

// CBuyable 的有效购买数 / 价格购买数
function ADI_cbEffPcs(i) { return ADI_effPcs("ctn", ADI_cBuyId(i)) }
function ADI_cbCostPcs(i) { return ADI_costPcs("ctn", ADI_cBuyId(i)) }
// CU1.2 口径的有效购买数总和 = 5 个 CBuyable effPcs + 4 个 CD effPcs
// 仅 5 个 CtnB 的有效购买数之和（3.4 的「CtnB 总有效购买数」，不含 CD）
function ADI_cbOnlySum() {
	let sum = new Decimal(0)
	for (let i = 1; i <= 5; i++) sum = sum.add(ADI_cbEffPcs(i))
	return sum
}
// 仅 4 个 CD 的有效购买数之和（2.3.5 的「所有CD有效购买数总和」）
function ADI_cdOnlySum() {
	let sum = new Decimal(0)
	for (let i = 1; i <= ADI_CD_COUNT; i++) sum = sum.add(ADI_cdEffPcs(i))
	return sum
}
function ADI_cbEffPcsSum() {
	let sum = new Decimal(0)
	for (let i = 1; i <= 5; i++) sum = sum.add(ADI_cbEffPcs(i))
	for (let i = 1; i <= ADI_CD_COUNT; i++) sum = sum.add(ADI_cdEffPcs(i))
	return sum
}

// ER2.3（直接→Ctn）：连续层升级效果里所有 log10() 改为 1.5×log10()（CU + CBuyable 全部，YG 2026-12-05）
function ADI_cLog10(x) {
	const v = x.log10()
	return ADI_erHas(2, 31) ? v.times(1.5) : v
}

// 10 个 CU 的效果量（未买则中性值）
function ADI_cu11Mult() { return ADI_cuHas(1, 1) ? ADI_ctnTimes().times(0.2).add(1).pow(4) : new Decimal(1) }
function ADI_cu12Mult() {
	if (!ADI_cuHas(1, 2)) return new Decimal(1)
	return new Decimal(1.2).pow(ADI_cbEffPcsSum())
}
function ADI_cu21Mult() { return ADI_cuHas(2, 1) ? ADI_effPcs("a", 24).pow(0.75) : new Decimal(1) }
function ADI_cu22TBCoefAdd() { return ADI_cuHas(2, 2) ? new Decimal(3) : new Decimal(0) }
function ADI_cu31TsBaseDiv() { return ADI_cuHas(3, 1) ? new Decimal(9) : new Decimal(1) }
function ADI_cu32IdMult() {
	if (!ADI_cuHas(3, 2)) return new Decimal(1)
	const g = ADI_gPcs()
	return ADI_tsEffPcs().pow(new Decimal(0.5).add(g.times(0.02)))
}
function ADI_cu41AdCostPow() { return ADI_cuHas(4, 1) ? new Decimal(0.98) : new Decimal(1) }
function ADI_cu42RepPowerAdd() { return ADI_cuHas(4, 2) ? ADI_cLog10(ADI_cResBonus(3).add(100)).pow(0.75).times(0.01) : new Decimal(0) }
function ADI_cu51A8Exp() { return ADI_cuHas(5, 1) ? new Decimal(0.65) : new Decimal(0.5) }
function ADI_cu52GBaseAdd() { return ADI_cuHas(5, 2) ? new Decimal(0.005) : new Decimal(0) }

// 5 个 CBuyable 的效果量（乘除段接入各既有公式）
// CtnB1.1：所有 CD 的 MultpP + 0.25×effPcs^0.5
function ADI_cb11MultpPAdd() { return new Decimal(0.25).times(ADI_cbEffPcs(1).pow(0.5)) }
// CtnB2.1：ADMult ×(lg(20+Continum))^effPcs
function ADI_cb21AdMult() { return ADI_cLog10(ADI_cResBonus(1).add(20)).pow(ADI_cbEffPcs(2)) }
// CtnB3.1：Tickspeed MultpP + 0.003×effPcs
function ADI_cb31TsMultpPAdd() { return new Decimal(0.003).times(ADI_cbEffPcs(3)) }
// CtnB4.1：所有 CD 产物的 lg(100+res) 再连乘 lg(100+CP)，整体 ^(0.5×effPcs)
function ADI_cb41CdMult() {
	let prod = ADI_cLog10(ADI_cResBonus(0).add(100))
	for (let i = 1; i <= ADI_CD_COUNT; i++) prod = prod.times(ADI_cLog10(ADI_cResBonus(i).add(100)))
	return prod.pow(ADI_cbEffPcs(4).times(0.5))
}
// CtnB5.1：IP gain ×circle^(0.25×effPcs^0.5)（circle = CD4）
function ADI_cb51IpGainMult() { return ADI_cResBonus(4).pow(ADI_cbEffPcs(5).pow(0.5).times(0.25)) }

// 5 个 CBuyable 的价格（一律用 costPcs = 价格购买数）
function ADI_cbCost(i) {
	const cp = ADI_cbCostPcs(i)
	switch (i) {
		case 1: return new Decimal(100).pow(cp.pow(1.25))
		case 2: return new Decimal(10).pow(cp).times(new Decimal(5).pow(cp.div(4).pow(2)))
		case 3: return new Decimal(125).pow(cp.pow(1.25))
		case 4: return new Decimal(1e4).pow(cp).times(new Decimal(343).pow(cp.pow(1.5)))
		case 5: return new Decimal(125).pow(cp).times(new Decimal(36).pow(cp.pow(1.5)))
	}
	return new Decimal("1e999")
}

// CBuyable 按钮上简略显示的效果（YG 2026-12-02：在按钮上显示效果）
const ADI_CB_SHORT_DESC = {
	1: "所有CD MultpP +0.25×等级^0.5",
	2: "ADMult ×lg(20+Continum)^等级",
	3: "Tickspeed MultpP +0.003×等级",
	4: "所有CD倍率 ×[lg(100+CP)×∏lg(100+res)]^(0.5×等级)",
	5: "IP gain ×circle^(0.25×等级^0.5)",
}

// YG 2026-12-02：Ctn 升级 / buyable 显示当前效果。下表返回各 CtnB 效果量的当前值（与接入公式同源）。
function ADI_cbEffectNow(i) {
	switch (i) {
		case 1: return "+" + format(ADI_cb11MultpPAdd()) + " MultpP"
		case 2: return "×" + format(ADI_cb21AdMult()) + " ADMult"
		case 3: return "+" + format(ADI_cb31TsMultpPAdd()) + " Ts MultpP"
		case 4: return "×" + format(ADI_cb41CdMult()) + " CD倍率"
		case 5: return "×" + format(ADI_cb51IpGainMult()) + " IP gain"
	}
	return ""
}

// 当前组资源余额 / 扣费（组1 = CP=player.ctn.points；组2-5 = res1..4）
function ADI_cGroupBal(i) { return i === 1 ? ADI_ctnPoints() : ADI_cdRes(i - 1) }
function ADI_cGroupSpend(i, cost) {
	if (i === 1) player.ctn.points = ADI_ctnPoints().sub(cost)
	else player.ctn["res" + (i - 1)] = ADI_cdRes(i - 1).sub(cost)
}

// CBuyable 定义（buyable id = 20+i）
function ADI_cBuyable(i) {
	return {
		title: "CtnB" + i + ".1",
		tooltip: function () { return "消耗 " + ADI_cGroupResource(i) + "；价格随购买数增长" },
		cost: function () { return ADI_cbCost(i) },
		canAfford: function () { return ADI_cGroupBal(i).gte(ADI_cbCost(i)) },
		buy: function () {
			const cost = ADI_cbCost(i)
			if (ADI_cGroupBal(i).lt(cost)) return
			ADI_cGroupSpend(i, cost)
			setBuyableAmount("ctn", ADI_cBuyId(i), ADI_pcs("ctn", ADI_cBuyId(i)).add(1))
			updateBuyableTemp("ctn")
		},
		style: { width: "150px", fontSize: "12px", margin: "0 10px" },
		display: function () {
			return "等级 " + formatWhole(ADI_pcs("ctn", ADI_cBuyId(i))) +
				"\n" + ADI_CB_SHORT_DESC[i] +
				"\n当前：" + ADI_cbEffectNow(i) +
				"\n价格 " + format(ADI_cbCost(i)) + " " + ADI_cGroupResource(i)
		},
	}
}

// CU 价格表（一次性买断）：按 id 索引
const ADI_CU_COSTS = {
	11: new Decimal(100),        // CU1.1：CP
	12: new Decimal(1e6),        // CU1.2：CP
	13: new Decimal(100),        // CU2.1：Continum
	14: new Decimal("1e24"),     // CU2.2：Continum（指数 ×1.5）
	15: new Decimal(141),        // CU3.1：Square
	16: new Decimal("1.414e21"), // CU3.2：Square（指数 ×1.5）
	17: new Decimal(271),        // CU4.1：exponent
	18: new Decimal("2.718e28"), // CU4.2：exponent
	19: new Decimal(314),        // CU5.1：circle
	20: new Decimal("3.14e31"),  // CU5.2：circle
}

// CU 描述表
const ADI_CU_DESCS = {
	11: "连续点获取 ×(1+连续次数)^2",
	12: "连续点获取 ×1.2^(5个CBuyable + 4个CD 的有效购买数总和)",
	13: "连续次数获取 ×A8D有效数量^0.75",
	14: "TB 第二效果系数 +3",
	15: "Tickspeed Basecost ÷9",
	16: "IDMult ×(Tickspeed有效数量)^(0.5+0.02×星系)",
	17: "ADcost 最终值 ^0.98",
	18: "复制能力 +0.01×(lg(100+Exponent))^0.75",
	19: "CP 公式中 A8D 的指数 0.5→0.65（底数与指数都加）",
	20: "星系第二效果的底数 +0.005",
}

// YG 2026-12-02：CU 也显示当前效果。用引擎原生 effectDisplay（components.js:181 渲染「Currently:」），
// 数值直接取各效果量函数，与接入公式同源；未买时返回中性值。
function ADI_cuEffectNow(id) {
	switch (id) {
		case 11: return "×" + format(ADI_cu11Mult()) + " CP gain"
		case 12: return "×" + format(ADI_cu12Mult()) + " CP gain"
		case 13: return "×" + format(ADI_cu21Mult()) + " 连续次数"
		case 14: return "+" + format(ADI_cu22TBCoefAdd()) + " TB第二系数"
		case 15: return "÷" + format(ADI_cu31TsBaseDiv()) + " Ts Basecost"
		case 16: return "×" + format(ADI_cu32IdMult()) + " IDMult"
		case 17: return "^" + format(ADI_cu41AdCostPow()) + " ADcost"
		case 18: return "+" + format(ADI_cu42RepPowerAdd()) + " 复制能力"
		case 19: return "指数 " + format(ADI_cu51A8Exp()) + "（A8D）"
		case 20: return "+" + format(ADI_cu52GBaseAdd()) + " G底数"
	}
	return ""
}

// CU 定义（引擎原生 upgrade：currencyLayer=ctn / currencyInternalName=points 或 resN）
function ADI_cu(i, j) {
	const id = ADI_cuId(i, j)
	return {
		title: "CU" + i + "." + j,
		description: function () { return ADI_CU_DESCS[id] + "<br><i>价格 " + format(ADI_CU_COSTS[id]) + " " + ADI_cGroupResource(i) + "</i>" },
		effectDisplay: function () { return ADI_cuEffectNow(id) },
		cost: ADI_CU_COSTS[id],
		currencyLayer: "ctn",
		currencyInternalName: i === 1 ? "points" : ("res" + (i - 1)),
		currencyDisplayName: ADI_cGroupResource(i),
		style: { width: "150px", fontSize: "12px", minHeight: "54px" },
	}
}

// 生成 5 个 CBuyable 与 10 个 CU 的对象（供 row3.js 展开进层定义）
function ADI_cBuyables() {
	const out = {}
	for (let i = 1; i <= 5; i++) out[ADI_cBuyId(i)] = ADI_cBuyable(i)
	return out
}
function ADI_cuUpgrades() {
	const out = {}
	for (let i = 1; i <= 5; i++) {
		for (let j = 1; j <= 2; j++) out[ADI_cuId(i, j)] = ADI_cu(i, j)
	}
	return out
}
