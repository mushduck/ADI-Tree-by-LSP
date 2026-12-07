/* core-a.js —— 反物质层：A1D–A8D / Tkspd / DS / DB / 星系 G / TB / 保底
 * ADMult 口径（YG 2026-12-02）：一律指 A0D~A8D 的倍率统称；A1D–A8D 走本文件各自的 ADI_A<n>Dmult，
 * A0D 走 ADI_a0Mult（^0.5 专属公式），两者公式不同但都叫 ADMult。改文案时别把 ADMult 缩回 8 维。
 */

// 反物质层：8 个维度（A1D–A8D）+ Tkspd。每维常量见下方 ADI_AD_DIMS 表，公式只写在 ADI_dimCostAt / ADI_dimMultBase 里。

const ADI_DIM_COUNT = 8

// 「买满」循环的次数上限（防死循环的保险，不是玩法数值；正常每维只买几十次）
const ADI_BUYMAX_LIMIT = 2000

// 维度按钮 id：A1D–A4D = 11–14，A5D–A8D = 21–24（= 行×10 + 列）
function ADI_dimBuyableId(i) {
	return i <= 4 ? 10 + i : 20 + (i - 4)
}

// EC2C：所有基于 DSMult 的效果反转（乘→除、加→减、^x→^(1/x)）的辅助函数。
// 用 ADI_ec2FlipMul(base, x) 取代 base.times(x)：EC2 内改为 base.div(x)。
function ADI_ec2FlipMul(base, x) { return ADI_ec2Active() ? base.div(x) : base.times(x) }
// 用 ADI_ec2FlipAdd(base, x) 取代 base.add(x)：EC2 内改为 base.sub(x)。
function ADI_ec2FlipAdd(base, x) { return ADI_ec2Active() ? base.sub(x) : base.add(x) }
// 用 ADI_ec2FlipPow(base, x) 取代 base.pow(x)：EC2 内改为 base.pow(1/x)。
function ADI_ec2FlipPow(base, x) { return ADI_ec2Active() ? base.pow(new Decimal(1).div(x)) : base.pow(x) }

// C1–C13 的效果量：每个函数返回一个乘数/加数，由各计算函数按「加减→乘除→乘方」顺序取用
function ADI_dimMultpP(n) {
	const dim = ADI_AD_DIMS[n - 1]   // 表在下方定义；调用都发生在运行时，无 TDZ 问题
	return dim ? dim.MultpP : new Decimal(1)
}
// C1B：Startcost ÷ 4^已完成普通挑战数
function ADI_ch1StartDiv() { return ADI_chDone(1) ? new Decimal(4).pow(ADI_normalDone()) : new Decimal(1) }
// C2C：该维倍率 ÷ 3^序号（序号 1..8）
function ADI_ch2Curse(n) { return ADI_c(2) ? new Decimal(3).pow(n) : new Decimal(1) }
// C2B：×(1 + DB×0.1 + TB×0.25 + G×0.5)^2
function ADI_ch2Reward() {
	if (!ADI_chDone(2)) return new Decimal(1)
	const b = new Decimal(1)
		.add(ADI_pcs("a", 32).times(0.1))   // DB（buyable 32）
		.add(ADI_pcs("a", 34).times(0.25))  // TB（buyable 34）
		.add(ADI_pcs("a", 33).times(0.5))   // G（buyable 33）
	return b.pow(2)
}
// C3B：×(1 + 0.1×本次无限秒数)
function ADI_ch3Reward() { return ADI_chDone(3) ? new Decimal(1).add(new Decimal(ADI_infElapsed()).times(0.1)) : new Decimal(1) }
// C4B：MultpP +0.1；C4C：MultpP^0.75（都作用在底数上）
// EC1C：MultpP^0.1（挑战内，与 C4C 同位置、同为底数乘方）
// EC1B：所有 AD 的 MultpP 底数 ×(lg(挑战内最高A1D倍率))^0.2（与 EC1C 同位置，随后进 ^effPcs）
function ADI_ch4Base(n) {
	let b = ADI_dimMultpP(n)
	if (ADI_chDone(4)) b = b.add(0.1)
	if (ADI_c(4)) b = b.pow(0.75)
	if (ADI_ec(1)) b = b.pow(0.1)
	b = b.times(ADI_ec1Reward())   // EC1B
	return b
}
// C7B：A0D–A8D 各取 log10(100 + 该维数量)，9 项叠乘后再 ^0.5
function ADI_ch7Reward() {
	if (!ADI_chDone(7)) return new Decimal(1)
	let v = new Decimal(1)
	for (let i = 0; i <= ADI_DIM_COUNT; i++) {
		const amt = i === 0 ? ADI_a0Amt() : ADI_dimAmt(i)
		v = v.times(amt.add(100).log10())
	}
	return v.pow(0.5)
}
// C13C：偶数反物质维度倍率 ×0
function ADI_ch13Curse(n) { return (ADI_c(13) && n % 2 === 0) ? new Decimal(0) : new Decimal(1) }
// C10C：DB 效果失效，改为 ADcost ÷ DBMult^2（n 保留兼容调用点，不参与计算）
function ADI_ch10CostDiv(n) {
	if (!ADI_c(10)) return new Decimal(1)
	return ADI_dbDimMult().pow(2)
}

// Continuum（QoL 开关）：只改 A1D–A8D / Tkspd 的「效果购买数」，价格与真实 pcs 不动。
function ADI_continuumOn() {
	return player && player.adiContinuumOn === true
}

// 反解不复制价格常量：用 cost(0/1/2) 在 log10 空间拟合二次曲线再解 q。
// 按 tick 缓存（temp.js 每帧入口清），解锁 Continuum / CC1 后每帧会调上千次。
let ADI_CURVE_CACHE = {}
function ADI_continuumClearCache() { ADI_CURVE_CACHE = {} }
function ADI_decimalKey(d) { return d ? d.sign + ":" + d.mag + ":" + d.layer : "0" }

function ADI_curveFit(costAt, priceFactor) {
	if (!priceFactor || !priceFactor.isFinite() || priceFactor.lte(0)) return null
	const c0 = costAt(0), c1 = costAt(1), c2 = costAt(2)
	if (!c0 || !c1 || !c2 || !c0.isFinite() || !c1.isFinite() || !c2.isFinite()) return null
	const l0 = c0.log10(), l1 = c1.log10(), l2 = c2.log10()
	const a = l2.minus(l1.times(2)).plus(l0).div(2)
	const b = l1.minus(l0).minus(a)
	return { a: a, b: b, c: l0, priceFactor: priceFactor }
}
function ADI_curveSolve(currency, curve) {
	if (!currency || currency.lte(0) || !curve) return new Decimal(0)
	const M = currency.log10()
	let q
	if (curve.a.eq(0)) {
		if (curve.b.lte(0)) return new Decimal(0)
		q = M.minus(curve.c).div(curve.b)
	} else {
		const disc = curve.b.times(curve.b).minus(curve.a.times(4).times(curve.c.minus(M)))
		if (disc.lt(0)) return new Decimal(0)
		q = curve.b.neg().plus(disc.sqrt()).div(curve.a.times(2))
	}
	if (!q.isFinite() || q.lt(0)) return new Decimal(0)
	return q.div(curve.priceFactor).max(0)
}
function ADI_curveRealPcs(currency, costAt, priceFactor) {
	return ADI_curveSolve(currency, ADI_curveFit(costAt, priceFactor))
}
// 带缓存的调用：同一 tick 内曲线只拟合一次，同一货币值只解一次。
function ADI_curveCached(key, currency, costAt, priceFactor) {
	const valueKey = key + "|" + ADI_decimalKey(currency)
	if (ADI_CURVE_CACHE[valueKey] !== undefined) return ADI_CURVE_CACHE[valueKey]
	const curveKey = key + "|curve"
	if (ADI_CURVE_CACHE[curveKey] === undefined) ADI_CURVE_CACHE[curveKey] = ADI_curveFit(costAt, priceFactor)
	const value = ADI_curveSolve(currency, ADI_CURVE_CACHE[curveKey])
	ADI_CURVE_CACHE[valueKey] = value
	return value
}

function ADI_continuumRealPcs(layer, id) {
	if (!ADI_continuumOn() || layer !== "a") return new Decimal(0)
	const isTs = id === 31
	const isDim = id >= 11 && id <= 24
	if (!isTs && !isDim) return new Decimal(0)
	const dim = isDim ? (id <= 14 ? id - 10 : id - 16) : 0
	const costAt = (q) => isTs ? ADI_tsCost(q) : ADI_dimCost(dim, q)
	return ADI_curveCached("cont:" + layer + ":" + id, player.points, costAt, ADI_costPcs(layer, id, 1))
}

// CC1 奖励：用「前一种维度数量」按 AM 同一套价格公式反解额外 effPcs；
// 此方式 costPcs×5（价格曲线入参 q 乘 5，等效更贵）。A1D 的前一种取 A0D。
function ADI_cc1PrevDimPcs(i) {
	if (!ADI_ccDone(1)) return new Decimal(0)
	const currency = i === 1 ? ADI_a0Amt() : ADI_dimAmt(i - 1)
	const id = ADI_dimBuyableId(i)
	return ADI_curveCached("cc1:" + i, currency, (q) => ADI_dimCost(i, new Decimal(q).times(5)), ADI_costPcs("a", id, 1))
}

// 8 个反物质维度：改数值改这张表，不要逐维复制公式。extraMult 只有 A8D 有（DSMult）。
const ADI_AD_DIMS = [
	{ n: 1, id: 11, MultpP: new Decimal(2.125), Startcost: new Decimal(10),     Basecost: new Decimal("1e2"),  Basescale: new Decimal(3) },
	{ n: 2, id: 12, MultpP: new Decimal(2.25),  Startcost: new Decimal(100),    Basecost: new Decimal("1e3"),  Basescale: new Decimal(4) },
	{ n: 3, id: 13, MultpP: new Decimal(2.375), Startcost: new Decimal("1e4"),  Basecost: new Decimal("1e4"),  Basescale: new Decimal(6) },
	{ n: 4, id: 14, MultpP: new Decimal(2.5),   Startcost: new Decimal("1e7"),  Basecost: new Decimal("1e6"),  Basescale: new Decimal(9) },
	{ n: 5, id: 21, MultpP: new Decimal(2.625), Startcost: new Decimal("1e11"), Basecost: new Decimal("1e9"),  Basescale: new Decimal(13) },
	{ n: 6, id: 22, MultpP: new Decimal(2.75),  Startcost: new Decimal("1e15"), Basecost: new Decimal("1e12"), Basescale: new Decimal(18) },
	{ n: 7, id: 23, MultpP: new Decimal(2.875), Startcost: new Decimal("1e20"), Basecost: new Decimal("1e15"), Basescale: new Decimal(24) },
	{ n: 8, id: 24, MultpP: new Decimal(3),     Startcost: new Decimal("1e25"), Basecost: new Decimal("1e20"), Basescale: new Decimal(31),
	  extraMult: function () { return ADI_ec2Active() ? new Decimal(1).div(ADI_dsMult()) : ADI_dsMult() } },   // A8D：DSMult 只乘第 8 维；EC2C 反转 ×→÷
]

// 价格：Startcost × Basecost^costPcs × Basescale^((costPcs/7)^2)
function ADI_dimCostAt(n, rawPcs) {
	const dim = ADI_AD_DIMS[n - 1]
	if (!dim) return null
	const costPcs = ADI_costPcs("a", dim.id, rawPcs)

	// —— 第一步：加减 ——
	let v = new Decimal(0).add(ADI_nerf22Start(dim.Startcost).div(ADI_ch1StartDiv()))   // C1B：Startcost ÷4^完成数

	// —— 第二步：乘除 ——
	v = v.times(ADI_nerf22Base(dim.Basecost.times(ADI_chDone(5) ? 0.95 : 1).times(ADI_nerf11Mult(n))).pow(costPcs))   // C5B ×0.95 / Nerf1.1 / Nerf2.2
	v = v.times(dim.Basescale.pow(costPcs.div(7).pow(2)))
	v = v.times(ADI_iu12Effect())   // IU1.2：价格 ÷(1+IP)
	v = v.div(ADI_ch10CostDiv(n))   // C10C：ADcost ÷ DBMult^2
	if (ADI_erHas(1, 62)) v = v.div(ADI_repAmt())   // ER6.2（Rep→AM）：ADcost ÷ Rep

	// —— 第三步：乘方 ——
	v = v.pow(ADI_cu41AdCostPow())   // CU4.1：价格 ^0.98

	return v
}

// 倍率：MultpP^effPcs × 全部加成；A8D 在 DBMult 之前多乘 DSMult
function ADI_dimMultBase(n) {
	const dim = ADI_AD_DIMS[n - 1]
	if (!dim) return new Decimal(1)
	const effPcs = ADI_effPcs("a", dim.id)

	// —— 第一步：加减 ——
	let v = new Decimal(1)

	// —— 第二步：乘除 ——
	v = v.times(ADI_ch4Base(n).times(ADI_ipbEffect(2)).pow(effPcs))   // MultpP（C4B +0.1 / C4C ^0.75）× IPB1.2
		.times(dim.extraMult ? dim.extraMult() : new Decimal(1))       // A8D：DSMult
		.times(ADI_dbDimMult())      // DBMult（CC2C 下为 1）
		.times(ADI_pu11Mult(n))      // PU0.1 自己那一项
		.times(ADI_pu12Mult())       // PU0.2
		.times(ADI_powerMult())      // 无限力量
		.times(ADI_iu11Effect())     // IU1.1
		.times(ADI_iu23Effect())     // IU2.3
		.div(ADI_ch2Curse(n))        // C2C
		.times(ADI_c3Penalty())      // C3C
		.times(ADI_ch2Reward())      // C2B
		.times(ADI_ch3Reward())      // C3B
		.times(ADI_ch7Reward())      // C7B
		.times(ADI_ch13Curse(n))     // C13C
		.times(ADI_ic(8) ? ADI_repBonusAmt().max(1).pow(0.5) : 1)   // IC8C
	if (ADI_erHas(1, 22) && n <= 7) v = ADI_ec2FlipMul(v, ADI_er22AdBoost())   // ER2.2（DS→AM）：DSMult^0.1 对 A1D–A7D；EC2C 乘→除、^x→^(1/x)

	// —— 第三步：乘方 ——
	if (ADI_ic(4)) v = v.pow(0.75)       // IC4C
	if (ADI_icDone(4)) v = v.pow(1.05)   // IC4B

	return v
}

// ER2.2 的 DSMult^0.1：包成函数，避免 ADI_dimMultBase 的乘方计数超过自检上限（4）
function ADI_er22AdBoost() { return ADI_ec2FlipPow(ADI_dsMult(), new Decimal(0.1)) }   // EC2C：^x→^(1/x)

// 逐维公开名：一行转发（保留原名，便于按维断言/调试）
function ADI_A1Dcost(rawPcs) { return ADI_dimCostAt(1, rawPcs) }
function ADI_A2Dcost(rawPcs) { return ADI_dimCostAt(2, rawPcs) }
function ADI_A3Dcost(rawPcs) { return ADI_dimCostAt(3, rawPcs) }
function ADI_A4Dcost(rawPcs) { return ADI_dimCostAt(4, rawPcs) }
function ADI_A5Dcost(rawPcs) { return ADI_dimCostAt(5, rawPcs) }
function ADI_A6Dcost(rawPcs) { return ADI_dimCostAt(6, rawPcs) }
function ADI_A7Dcost(rawPcs) { return ADI_dimCostAt(7, rawPcs) }
function ADI_A8Dcost(rawPcs) { return ADI_dimCostAt(8, rawPcs) }

function ADI_A1Dmult() { return ADI_dimMultBase(1) }
function ADI_A2Dmult() { return ADI_dimMultBase(2) }
function ADI_A3Dmult() { return ADI_dimMultBase(3) }
function ADI_A4Dmult() { return ADI_dimMultBase(4) }
function ADI_A5Dmult() { return ADI_dimMultBase(5) }
function ADI_A6Dmult() { return ADI_dimMultBase(6) }
function ADI_A7Dmult() { return ADI_dimMultBase(7) }
function ADI_A8Dmult() { return ADI_dimMultBase(8) }

// 数量 = 有效购买数 + 上一维灌进来的生产累积（player.a.prod1..8），**不单独存储**。
// 买维度只涨购买次数（→ effPcs → 数量）；prod 由 ADI_produceDims 累加。
function ADI_dimProdAmt(i) {
	if (!player.a) return new Decimal(0)
	const v = player.a["prod" + i]
	return v === undefined ? new Decimal(0) : new Decimal(v)
}
function ADI_addProdAmt(i, x) {
	if (!player.a) return
	player.a["prod" + i] = ADI_dimProdAmt(i).add(x)
}
function ADI_dimAmt(i) {
	if (i < 1 || i > ADI_DIM_COUNT) return new Decimal(0)
	// 数量读效果 pcs：C1C/C7C 的数量与效果数量都走 effPcs 口径
	let v = ADI_effPcs("a", ADI_dimBuyableId(i)).add(ADI_dimProdAmt(i))
	// C1C：A1D 数量 ^0.5；C7C：奇数维度数量 ^0.75
	if (i === 1 && ADI_c(1)) v = v.pow(0.5)
	if (i % 2 === 1 && ADI_c(7)) v = v.pow(0.75)
	return v
}
// A0D（PU1.1 解锁）：无 buyable，数量存 player.a.prod0（≥1），自产 数量 += 数量^0.5 × 倍率，**不吃 Tickspeed**。
// 倍率只吃 DB/C2B/C3B/C7B/Power/PU0.1全体项/PU0.2/IU1.1/IU2.3，整体 ^0.5；不吃 C3C/IC4C/DSMult/IC8C。
function ADI_a0Unlocked() { return ADI_puHas(ADI_PU_UPG_PU21) }
function ADI_a0Amt() {
	if (!ADI_a0Unlocked() || !player.a) return new Decimal(0)
	const v = player.a.prod0
	return (v === undefined ? new Decimal(0) : new Decimal(v)).max(1)
}
function ADI_a0Mult() {
	let v = new Decimal(1)
		.times(ADI_dbDimMult())          // 维度提升：DBMult
		.times(ADI_ch2Reward())       // C2B
		.times(ADI_ch3Reward())       // C3B
		.times(ADI_ch7Reward())       // C7B
		.times(ADI_powerMult())       // 无限力量 Power
		.times(ADI_pu12Mult())        // PU0.2：全体
		.times(ADI_iu11Effect())      // IU1.1
		.times(ADI_iu23Effect())      // IU2.3
	if (ADI_puHas(ADI_PU_UPG_PU11)) v = v.times(ADI_pu11AllFactor())   // PU0.1 第二个部分（全体项；需买 PU0.1）
	v = v.pow(0.5)                    // 全部以 ^0.5 效果作用于 A0D
	if (ADI_icDone(4)) v = v.pow(1.05)  // IC4B：与 A1D–A8D 同位置（^0.5 之后再 ^1.05）
	v = v.pow(ADI_nerf23Exp())        // Nerf2.3：A0D 倍率也 ^(1/(1+0.04×NG点))（YG 2026-12-02）
	v = ADI_dltExp(v)                 // Dlt：10^x → 10^(x^0.8)
	return v.pow(ADI_dltU21Exp())     // DltU2.1：Dlt 内 A0D ^1.1
}
function ADI_a0Produce(diff) {
	if (!ADI_a0Unlocked() || !player.a) return
	const amt = ADI_a0Amt()
	const gain = amt.pow(0.5).times(ADI_a0Mult()).times(diff)
	const cur = player.a.prod0 === undefined ? new Decimal(1) : new Decimal(player.a.prod0)
	player.a.prod0 = cur.max(1).add(gain)
}

// —— 计数频率（Tkspd）——
// 与维度同构：MultpP = 1.13，价格 Startcost 1 / Basecost 20 / Basescale 3
const ADI_Tkspd_MultpP = new Decimal(1.13)
const ADI_Tkspd_Startcost = new Decimal(1)
const ADI_Tkspd_Basecost = new Decimal(20)
const ADI_Tkspd_Basescale = new Decimal(3)

function ADI_tsPcs() {
	return ADI_pcs("a", 31)
}

// Tkspd 效果 = Tkspd_upg_effect^effpcs（底数是星系加成后的 Tkspd_upg_effect）
// 星系为 0 时 Geffect1 = 0.015×(1+0)^1.5、Geffect2 = 1 → 底数 = MultpP + 0.015
function ADI_tsMult() {
	const tsEffPcs = ADI_tsEffPcs()   // = 自己买的 Tkspd 有效购买数 + TB 的总效果

	// —— 第一步：加减 / 第二步：乘除（底数在 ADI_tsUpgEffect 里：MultpP + Geffect1，再 × Geffect2）——
	// Tkspd_upg_effect^tsEffPcs 也是「来源倍率的幂」→ 归乘除
	let v = ADI_tsUpgEffect().pow(tsEffPcs).times(ADI_iu22Effect())   // IU2.2：×2^(已完成挑战数)
	if (ADI_a0Unlocked()) v = v.times(ADI_a0Amt())             // A0D：Tickspeed 倍率 × A0D 数量（PU1.1 解锁后）
	if (ADI_erHas(1, 32)) v = v.times(ADI_dbDimMult())          // ER3.2（DB→AM）：DBMult 对 Tickspeed 生效

	// —— 第三步：乘方 ——
	v = v.pow(ADI_nerf23Exp())

	v = ADI_dltExp(v)      // Dlt：10^x → 10^(x^0.8)
	return v.pow(ADI_dltU21Exp())   // DltU2.1：Dlt 内 Tickspeed ^1.1
}

// Tkspd 价格 = Startcost × Basecost^costPcs × Basescale^((costPcs/7)^2)
function ADI_tsCost(rawPcs) {
	const tsCostPcs = ADI_costPcs("a", 31, rawPcs)

	// —— 第一步：加减 ——
	let v = new Decimal(0).add(ADI_nerf22Start(ADI_Tkspd_Startcost))

	// —— 第二步：乘除 ——
	v = v.times(ADI_nerf22Base(ADI_Tkspd_Basecost.times(ADI_nerf11TsMult()).div(ADI_cu31TsBaseDiv())).pow(tsCostPcs))   // Nerf1.1：×3^(NG点)；CU3.1：÷32
	v = v.times(ADI_Tkspd_Basescale.pow(tsCostPcs.div(7).pow(2)))

	return v
}

function ADI_canBuyTs() {
	// 免费=不扣钱，但仍需「买得起」：反物质 ≥ 价格。否则按钮灰色、买满停在此级。
	return player.points.gte(ADI_tsCost())
}

// 买一次 Tkspd：扣钱 → 购买次数 +1（Tkspd 只加等级，不加任何"数量"）
function ADI_buyTsOnce() {
	const cost = ADI_tsCost()
	const free = ADI_amFreeBuy()
	if (player.points.lt(cost)) return false        // 免费=不扣钱，但仍需买得起
	if (!free) player.points = player.points.sub(cost)
	addBuyables("a", 31, new Decimal(1))
	if (player.a) player.a.lastBuy = player.timePlayed || 0   // C3C
	return true
}

function ADI_buyTs() {
	if (!ADI_buyTsOnce()) return
	updateBuyableTemp("a")
}

// 免费模式二分跳级：价格随 pcs 单调上升，二分 O(log pcs) 找「AM 买得起的最高 pcs」一次写入。
// 逐次循环 2000 次在「免费 + 自动 DB 每 0.05s 重置维度」下是掉帧主因。
const ADI_FREE_MAX_BOUND = 1e6
function ADI_freeMaxPcs(costAt, curPcs) {
	const points = player.points
	const affordable = (n) => costAt(n).lte(points)
	let lo = Math.floor(curPcs)          // 已买 pcs：视为「买得起」的起点
	let hi = lo + 1
	// 前置 ADI_canBuyDim 已保证 affordable(curPcs)（能买下一级）；
	// 若 affordable(curPcs+1) 为 false → 只能买这一个 → 目标 pcs = curPcs+1
	if (!affordable(hi)) return lo + 1
	let guard = 0
	while (affordable(hi) && guard++ < 64 && hi < ADI_FREE_MAX_BOUND) {
		lo = hi
		hi = Math.min(hi * 2, ADI_FREE_MAX_BOUND + 1)
	}
	while (lo + 1 < hi) {
		const mid = Math.floor((lo + hi) / 2)
		if (affordable(mid)) lo = mid
		else hi = mid
	}
	return lo + 1                        // 目标 pcs = 最大可买的「第 n+1 个」
}

// 按钮「价格」一行：免费与非免费都与实际购买同源 —— ADI_dimCost(i) / ADI_tsCost() 本身
// 就是「买下一级」的价格（costPcs = 当前 pcs，buyOnce 用同一个值扣费/判定）。
// 注意不要再 +1：曾按「当前 pcs + 1」显示，比实际购买价格贵一级，造成显示与实际不符。免费模式不扣费，价格仅作参考。
function ADI_displayDimCost(i) {
	return ADI_dimCost(i)
}
function ADI_displayTsCost() {
	return ADI_tsCost()
}

// refresh=false 供自动化批量调用：本 tick 末尾统一刷一次 tmp，避免每维各刷全层
function ADI_buyMaxTs(refresh = true) {
	if (!ADI_canBuyTs()) return false
	// 免费模式：二分跳级一次设置到位（O(log pcs)），避免逐次循环（见 ADI_buyMaxDim 注释）
	if (ADI_amFreeBuy()) {
		const cur = ADI_tsPcs().toNumber()
		const target = ADI_freeMaxPcs((n) => ADI_tsCost(n), cur)
		if (target <= cur) return false
		setBuyableAmount("a", 31, new Decimal(target))
		if (player.a) player.a.lastBuy = player.timePlayed || 0
		if (refresh) updateBuyableTemp("a")
		return true
	}
	let bought = false
	let guard = 0
	while (guard++ < ADI_BUYMAX_LIMIT && ADI_buyTsOnce()) bought = true
	if (refresh && bought) updateBuyableTemp("a")
	return bought
}

// 倍率分发：1..8 → ADI_dimMultBase（A0D 走 ADI_a0Mult 专属公式）
// Nerf2.3（NG2）：AD 最终倍率 ^(1 / (1 + 0.04×NG点数))，在各维 IC4C/IC4B 之后统一做
function ADI_dimMult(i) {
	if (ADI_c(6) && i >= 7) return new Decimal(0)        // C6C：A7D / A8D 倍率 ×0
	if (typeof ADI_ec === "function" && ADI_ec(9) && i >= 6) return new Decimal(1)   // EC9C：A6D–A8D 倍率=1
	if (!ADI_AD_DIMS[i - 1]) return new Decimal(1)       // 越界与旧行为一致
	let v = ADI_dimMultBase(i)
	v = v.pow(ADI_nerf23Exp())
	v = v.times(ADI_cb21AdMult())   // CtnB2.1：ADMult ×(lg(20+Continum))^effPcs
	v = ADI_ec11DimOut("a", ADI_dimBuyableId(i), v)   // EC11C 削弱 + EC11B 峰值奖励
	v = v.times(ADI_dltU11Mult())   // DltU1.1：×dt^600（Dlt 内 dt^4000）
	return v.pow(ADI_dltU21Exp())   // DltU2.1：Dlt 内 AD ^1.1
}

// —— 产量 ——
// 单维产量（每秒）= 该维数量 × 该维 ADMult × 计数频率
function ADI_dimProd(i) {
	if (i < 1 || i > ADI_DIM_COUNT) return new Decimal(0)
	return ADI_dimAmt(i).times(ADI_dimMult(i)).times(ADI_tsMult())
}

// 主资源产量：A1D 生产反物质（mod.js 的 getPointGen 调它）
function ADI_pointGen() {
	return ADI_dimProd(1)
}

// 维度链 A2D→A1D … A8D→A7D：先算完同一 tick 的全部增量再统一累加，避免同 tick 连锁加速。
function ADI_produceDims(diff) {
	const step = new Decimal(diff)
	const gains = []
	for (let i = 2; i <= ADI_DIM_COUNT; i++) {
		if (ADI_c(13) && i % 2 === 0) continue   // C13C：偶数维度不产出
		const target = ADI_c(13) ? i - 2 : i - 1 // C13C：奇数维度链式生成 A3D→A1D 等
		if (target < 1) continue
		gains.push([target, ADI_dimProd(i).times(step)])
	}
	// C13C：A1D 仍产反物质（ADI_pointGen 走 ADI_dimProd(1)，无需改这里）
	for (let k = 0; k < gains.length; k++) ADI_addProdAmt(gains[k][0], gains[k][1])
}

// 价格分发：越界返回 null（旧行为），其余转发到 ADI_dimCostAt
function ADI_dimCost(i, rawPcs) {
	return ADI_dimCostAt(i, rawPcs)
}

// 反物质超过无限门槛后，AD / Tickspeed 的购买不再消耗反物质（严格大于，等于门槛时仍照常扣费）。
// 纯读：标记未锁存时按当前反物质判定。锁存写入只在 ADI_checkLatchMilestones() 里做——
// 这个函数会被 tooltip / 里程碑 done() 在渲染期调用，不能在这里写 player。
function ADI_amFreeBuy() {
	if (player.adiAmFree === true) return true
	return !!(player.points && player.points.gt(ADI_INF_THRESHOLD))
}

function ADI_canBuyDim(i) {
	const cost = ADI_dimCost(i)
	if (cost === null) return false
	// EU1.3：A8D 可以用 IP 买（pcs 倍率 = 1，价格口径不变）
	if (i === 8 && ADI_euEffect(13)) return ADI_infPoints().gte(cost)
	// 免费=不扣钱，但仍需「买得起」：反物质 ≥ 价格。否则按钮灰色、买满停在此级。
	return player.points.gte(cost)
}

// 买一次维度：扣钱 → 购买次数 +1（原生 addBuyables）。
// 数量不单独加：数量 = 有效购买数 + 生产累积，购买次数涨了，数量自然跟着涨。
// 单次购买（不刷 tmp）：买成功返回 true。供「买满」循环内部使用，避免每次购买都重算全层 tmp
function ADI_buyDimOnce(i) {
	const cost = ADI_dimCost(i)
	if (cost === null) return false
	const free = ADI_amFreeBuy()
	if (i === 8 && ADI_euEffect(13)) {
		if (ADI_infPoints().lt(cost)) return false
		player.inf.points = ADI_infPoints().sub(cost)
	} else {
		if (player.points.lt(cost)) return false    // 免费=不扣钱，但仍需买得起
		if (!free) player.points = player.points.sub(cost)
	}
	addBuyables("a", ADI_dimBuyableId(i), new Decimal(1))
	if (player.a) player.a.lastBuy = player.timePlayed || 0   // C3C
	return true
}

function ADI_buyDim(i) {
	if (!ADI_buyDimOnce(i)) return
	updateBuyableTemp("a")
}

// refresh=false 供自动化批量调用：本 tick 末尾统一刷一次 tmp，避免每维各刷全层
function ADI_buyMaxDim(i, refresh = true) {
	if (!ADI_canBuyDim(i)) return false
	const id = ADI_dimBuyableId(i)
	// 免费模式（AM > 门槛，不扣钱）：二分找目标 pcs 一次写入，O(log pcs) 替代逐次循环。
	// C10B 下 DB 重置不清 AM → 免费 + 自动 DB 每 0.05s 买一次 → 维度反复从 0 买满，是掉帧主因。
	if (ADI_amFreeBuy()) {
		const cur = ADI_pcs("a", id).toNumber()
		const target = ADI_freeMaxPcs((n) => ADI_dimCost(i, n), cur)
		if (target <= cur) return false
		setBuyableAmount("a", id, new Decimal(target))
		if (player.a) player.a.lastBuy = player.timePlayed || 0   // C3C
		if (refresh) updateBuyableTemp("a")
		return true
	}
	// 非免费：逐次购买并扣累计价格（二分无法直接算累计扣费）
	let bought = false
	let guard = 0
	while (guard++ < ADI_BUYMAX_LIMIT && ADI_buyDimOnce(i)) bought = true
	if (refresh && bought) updateBuyableTemp("a")
	return bought
}

// 一键买满：各维传 refresh=false，最后统一刷一次 a 层 tmp（长按 M 时避免 9 次全层重算）。
function ADI_canBuyMaxAny() {
	for (let i = 1; i <= ADI_DIM_COUNT; i++) {
		if (ADI_canBuyDim(i)) return true
	}
	return ADI_canBuyTs()
}

function ADI_buyMaxAll() {
	let bought = false
	for (let i = 1; i <= ADI_DIM_COUNT; i++) {
		if (ADI_buyMaxDim(i, false)) bought = true
	}
	if (ADI_buyMaxTs(false)) bought = true
	if (bought) updateBuyableTemp("a")
}

// 维度献祭 DS：清 A1D–A7D 的生产累积（购买次数保留 → 数量降到 effPcs），A8D 不受影响。
// 收益 dsMult = (log10(A1D数量) ÷ 7)^2，乘在 A8D 倍率上；条件 = 有 A8D 且本次倍率 > 当前倍率。
// dsMult 初值必须是 1：初值 0 会让 A1D 数量为 0 时永久死锁（首次献祭要求严格变高）。

const ADI_DS_LogDivisor = new Decimal(7)   // 公式里的 ÷7
const ADI_DS_Exponent = new Decimal(2)      // 公式里的 ^2

// 表2 第2行（AM→DS）因子 1：A2D~A7D 数量连乘（都为 0 时返回 0，由调用方跳过）
function ADI_erA2to7Product() {
	let v = new Decimal(1)
	for (let i = 2; i <= 7; i++) v = v.times(ADI_dimAmt(i))
	return v
}

// ER4.5 用：TB 的有效购买数（与 ADI_tbEffPcs 同源，放在 core-a 以便 core-inf 运行时调用）
function ADI_powerTbPcs() { return ADI_effPcs("a", ADI_TB_BUYABLE_ID) }

// 当前生效的献祭倍率（上一次献祭得到的值；没献祭过是 1）
function ADI_dsMult() {
	if (!player.a) return new Decimal(1)
	const v = player.a.dsMult
	let m = v === undefined ? new Decimal(1) : new Decimal(v)
	// 以下 ER2.1.2 / 表2第2行都是「对 DSMult 的加强」，EC2C 反转不作用于它们（YG 2026-12-07）
	if (ADI_erHas(2, 12)) m = m.pow(1.15)   // 表2 1.2（直接→DS）：DSMult^1.15
	// —— 表2 第2行（AM→DS）：DSMult × 各因子；因子为 0 时不乘（否则 DSMult 归零、整局卡死）——
	if (ADI_erHas(2, 22)) {
		const p = ADI_erA2to7Product()
		if (p.gt(0)) m = m.times(p.pow(0.001))
	}
	if (ADI_erHas(2, 32)) {
		const p = ADI_erCtn5Product()
		if (p.gt(0)) m = m.times(p)
	}
	if (ADI_erHas(2, 42)) m = m.times(ADI_powerMult())
	if (ADI_erHas(2, 52)) m = m.times(ADI_tsUpgEffect().pow(ADI_tsShardEffPcs()))
	if (ADI_ec2Active()) m = m.pow(0.25)                 // EC2C：DSMult^0.25
	if (typeof ADI_ec2RewardExp === "function") m = m.pow(ADI_ec2RewardExp())   // EC2B：DSMult^(1+0.003×峰值A8D^0.5)
	return m
}

// 本次献祭能拿到的倍率 = (log10(A1D数量) ÷ 7)^2
// 用献祭前的 A1D 数量算；A1D 数量为 0 时 log10 无意义，直接返回 0
function ADI_dsMultGain() {
	const amt = ADI_dimAmt(1)
	if (amt.lte(0)) return new Decimal(0)

	// —— 第一步：加减 ——
	let v = new Decimal(1)

	// —— 第二步：乘除 ——
	const q = amt.log10().div(ADI_DS_LogDivisor)
	v = v.times(q.pow(ADI_DS_Exponent))
	if (ADI_ic(2)) v = v.times(ADI_dimAmt(1).pow(0.25))     // IC2C：×A1D^0.25
	if (ADI_icDone(2)) v = v.times(ADI_dimAmt(1).pow(0.02)) // IC2B：×A1D^0.02
	if (ADI_cc(2)) v = v.times(ADI_dbMult())                // CC2C：DB 只加成 DS
	// ER2.1（表1 直接→DS）：DS gain ×(A8D effPcs)^(DB购买数)
	if (ADI_erHas(1, 21)) v = v.times(ADI_effPcs("a", 24).pow(ADI_pcs("a", ADI_DB_BUYABLE_ID)))
	// C8B：每次献祭都吃到 ×(1 + 献祭前 A8D 有效数量)^3（放进 gain，canSacrifice 也用同一口径）
	if (ADI_chDone(8)) v = v.times(ADI_dimAmt(8).add(1).pow(3))

	return v
}

// 能否献祭：要有 A8D，且本次倍率严格高于当前倍率
function ADI_canSacrifice() {
	if (ADI_dimAmt(8).lte(0)) return false
	if (ADI_c(8)) return ADI_dsMultGain().gt(1)   // C8C：相乘制，只要本次获得倍率 >1 即可
	return ADI_dsMultGain().gt(ADI_dsMult())
}

// 执行献祭：记下新倍率 → 清空 A1D–A7D 的生产累积（购买次数保留）
function ADI_doSacrifice() {
	if (!ADI_canSacrifice()) return

	let gain = ADI_dsMultGain()   // C8B 已包含在 gain 里（见 ADI_dsMultGain）
	// C8C：本次倍率 × 当前倍率^0.8（否则替换为本次获得倍率）
	if (ADI_c(8)) gain = gain.times(ADI_dsMult().pow(0.8))

	if (ADI_c(8)) {
		// C8C：献祭重置所有维度 —— A1D–A8D 的购买次数 + 生产累积全清（A8D 也清）
		// Tkspd / DB / 星系 不在「维度」内，保持不动。gain 已在上面用献祭前的数据算好。
		for (let i = 1; i <= 8; i++) {
			if (!player.a) break
			setBuyableAmount("a", ADI_dimBuyableId(i), new Decimal(0))   // 走引擎接口，不直接摸 buyables
			player.a["prod" + i] = new Decimal(0)
		}
	} else if (!ADI_icDone(2)) {
		// 普通献祭：只清 A1D–A7D 生产累积；购买次数（→ 有效购买数 → 数量的一部分）不动，A8D 不动
		// IC2B：DS 不重置任何东西
		for (let i = 1; i <= 7; i++) {
			if (player.a) player.a["prod" + i] = new Decimal(0)
		}
	}

	player.a.dsMult = gain
	player.a.dsCount = new Decimal(player.a.dsCount || 0).add(1)
}

// 维度提升 DB：重置所有维度 + Tkspd + 反物质 + DSMult，保留 DB/TB/G 次数与 dsCount。
// 花费 A8D（C6C 改吃 A6D）；DBMult = MultpP^effpcs 乘在所有维度上（CC2C 下由 ADI_dbDimMult 返回 1）。

const ADI_DB_BUYABLE_ID = 32          // 购买项 id（与 Tkspd 的 31 同一行）
const ADI_DB_MultpP = new Decimal(3)
const ADI_DB_Startcost = new Decimal(2)
const ADI_DB_Basecost = new Decimal(1.25)
const ADI_DB_Scalebase = new Decimal(0.2)

// DBcost = Startcost + Basecost × costPcs + (Scalebase × costPcs)^2
function ADI_dbCost() {
	const dbCostPcs = ADI_costPcs("a", ADI_DB_BUYABLE_ID)

	// —— 第一步：加减 ——
	let dbBase = ADI_DB_Basecost
	if (ADI_erHas(1, 31)) dbBase = dbBase.sub(0.2)   // ER3.1（DS→直接）：DB Basecost −0.2
	let dbStart = ADI_DB_Startcost
	if (ADI_erHas(2, 43)) dbStart = dbStart.sub(new Decimal(3).times(ADI_infTimesEff().add(100).log10().pow(2))).max(0)   // ER4.3（Inf→DB）：Startcost −3×(lg(100+无限次数))^2
	let v = new Decimal(0).add(dbStart.add(dbBase.times(ADI_chDone(6) ? 0.95 : 1).times(dbCostPcs)))   // C6B：Basecost ×0.95
	const dbScale = (ADI_ec(4) ? ADI_DB_Scalebase.times(20) : ADI_DB_Scalebase).times(ADI_dltU23Scale())   // EC4C ×20；DltU2.3 ×0.9
	v = v.add(dbScale.times(dbCostPcs).pow(2))

	// —— 第二步：乘除 ——
	v = v.times(ADI_c(6) ? 2 : 1)   // C6C：价格 ×2（界面/门槛/扣款统一读这里）
	if (ADI_ec(4)) v = v.times(3)   // EC4C：价格 ×3

	return v
}

// DBMult = MultpP^effpcs（乘在所有维度倍率上）
function ADI_dbMult() {
	const dbEffPcs = ADI_effPcs("a", ADI_DB_BUYABLE_ID)

	// —— 第一步：加减 ——
	let v = new Decimal(1)

	// —— 第二步：乘除 ——
	let base = ADI_DB_MultpP.add(ADI_ccDone(2) ? 1 : 0).times(ADI_ipbEffect(1))   // CC2B：每个 DB 的基础倍率 +1（3→4）
	if (ADI_erHas(2, 23)) base = base.times(ADI_tsUpgEffect())                    // ER2.3（AM→DB）：MultpP × Tickspeed 每级效果
	if (ADI_erHas(2, 33)) base = base.times(new Decimal(3).add(ADI_ctnTimes()))   // ER3.3（Ctn→DB）：MultpP ×(3+连续次数)
	v = v.times(base.pow(dbEffPcs))
	if (ADI_erHas(2, 13)) v = v.pow(1.1)   // ER2.3（直接→DB）：DBMult^1.1

	return v
}

// CC2：DB 只加成 DS，所有维度/UI/价格里的 DBMult 都走这个壳（挑战中返回 1）
function ADI_dbDimMult() { return ADI_cc(2) ? new Decimal(1) : ADI_dbMult() }

// 花的是 A8D（C6C 改吃 A6D）；C8C 中 DB 失效
function ADI_canBuyDB() {
	if (ADI_c(8)) return false
	const need = ADI_c(6) ? 6 : 8
	return ADI_dimAmt(need).gte(ADI_dbCost())
}

// a 层重置（DB/星系/TB/Ctn 共用）：layerDataReset(layer, keep) 复用旧 buyables 对象（快路径），
// 再把本次不该保留的 id 清零——引擎没有「只保留某几个 buyable」的 API。
// ⚠ buyables 会被注入 rows/cols 等非数字键，遍历时必须过滤（见 ADI_aBuyableIds）。
function ADI_aBuyableIds() {
	const out = []
	const def = layers && layers.a && layers.a.buyables
	if (!def) return out
	for (const id in def) {
		if (!/^\d+$/.test(id)) continue
		out.push(Number(id))
	}
	return out
}

// keepBuyableIds = 要保留次数的 buyable id；resetLevel = 本次重置级别（Ctn=2 / DB=3 / TB=4 / G=5 / I=6）。
function ADI_aKeepBuyables(resetLevel) {
	const keep = []
	if (!ADI_isResetBy("db", resetLevel)) keep.push(ADI_DB_BUYABLE_ID)
	if (!ADI_isResetBy("tb", resetLevel)) keep.push(ADI_TB_BUYABLE_ID)
	if (!ADI_isResetBy("g", resetLevel)) keep.push(ADI_G_BUYABLE_ID)
	return keep
}
// 用引擎原生 layerDataReset 复用旧 buyables 对象（快路径，避免 layOver 深拷贝），再逐个清零不在 keep 里的 id。
function ADI_resetLayerA(keepBuyableIds, keepAM, resetLevel) {
	// keep milestones / infTimer / peakDimBoost：C3B 的「本次无限秒数」与 C13B 的「本次无限 DB 峰值」跨普通重置保留；
	//   只有无限重置 / 挑战进出走 ADI_resetInfTimer() 才清零
	// keep buyables：复用旧对象（引擎快路径），下面只清零本次重置范围内的 id
	layerDataReset("a", ["buyables", "dsCount", "milestones", "infTimer", "peakDimBoost"])

	const ids = ADI_aBuyableIds()
	for (let i = 0; i < ids.length; i++) {
		if (keepBuyableIds.indexOf(ids[i]) >= 0) continue
		setBuyableAmount("a", ids[i], new Decimal(0))
	}

	if (!keepAM) player.points = new Decimal(0)
	updateBuyableTemp("a")
	if (typeof ADI_resetCtnContent === "function") ADI_resetCtnContent(resetLevel)
}

// DB 的重置范围：所有维度 + Tkspd + 反物质 + DSMult
// 保留：DB 自己的次数（32）、TB 次数（34）、星系次数（33）、献祭次数（dsCount）
function ADI_doDBReset() {
	if (ADI_autoActive(17)) return   // QoL「DB 不重置」（CC2B 完成后解锁）
	// C13B 峰值在 ADI_buyDB() 买完 DB 时记录（QoL 早退时不能依赖这里）
	// C10B 改 DB 保留级别到 TB：DB 重置仍清 AM，但 DB 次数在更高级重置中保留
	ADI_resetLayerA(ADI_aKeepBuyables(ADI_RESET_LEVELS.db), false, ADI_RESET_LEVELS.db)   // 重置级别 DB=3
}

// 花「维度数量」付费：先扣生产累积、再扣购买次数（夹 ≥0）。
// 不能写成 ADI_dimAmt(n).sub(cost) 塞进 setBuyableAmount：C6C 下 prod6 由 A7D 灌入，等于把产量写进购买次数。
function ADI_spendDimAmt(n, cost) {
	if (!player.a) return
	const id = ADI_dimBuyableId(n)
	let remain = new Decimal(cost)
	const prod = ADI_dimProdAmt(n)
	if (prod.gt(0)) {
		const use = prod.min(remain)
		ADI_addProdAmt(n, use.neg())
		remain = remain.sub(use)
	}
	if (remain.gt(0)) setBuyableAmount("a", id, ADI_pcs("a", id).sub(remain).max(0))
}

// 买一次 DB：扣 A8D → DB 购买次数 +1（→ DBMult）→ 重置所有维度 / Tkspd / 反物质 / DSMult
// 注：A8D 随后也会被重置清零（"重置所有维度"），所以扣款的实际效果等价于"门槛检查"；
//     这里仍然先扣，是为了语义完整、以及以后若把 A8D 排除出重置范围时行为仍然正确。
function ADI_buyDB() {
	if (!ADI_canBuyDB()) return
	const cost = ADI_dbCost()
	ADI_spendDimAmt(ADI_c(6) ? 6 : 8, cost)
	addBuyables("a", ADI_DB_BUYABLE_ID, new Decimal(1))
	// C13B：追踪本次无限期间 DB 峰值（必须在重置前取；CC2B 下 doDBReset 早退，只有买 DB 这一条路径）
	{
		const dbNow = ADI_pcs("a", ADI_DB_BUYABLE_ID)
		if (player.a && dbNow.gt(player.a.peakDimBoost || 0)) player.a.peakDimBoost = dbNow
	}
	// 不在这里刷 tmp：紧接着的 ADI_doDBReset → ADI_resetLayerA 末尾已刷一次，
	// 买前那次是重复的（自动 DB 高频触发时白白多刷一遍全层 tmp）。ADI_dimAmt 走 player 不依赖 tmp。
	ADI_doDBReset()
}

// 星系 G：花 A8D（C6C 吃 A6D），重置所有维度 + Tkspd + DS + DB + 反物质，保留星系次数与 dsCount。
// 没有 MultpP：效果进 Tkspd 底数，Tkspd_upg_effect = (TkspdMultP + Geffect1) × Geffect2。

const ADI_G_BUYABLE_ID = 33          // 购买项 id（第 3 行：31 Tkspd / 32 DB / 33 星系）
const ADI_G_Startcost = new Decimal(4.1)
const ADI_G_Basecost = new Decimal(4.5)
const ADI_G_Scalebase = new Decimal(0.8)
const ADI_G_Eff1Coef = new Decimal(0.015)  // Geffect1 的系数
const ADI_G_Eff1Exp = new Decimal(1.5)   // Geffect1 的指数 (1+G)^1.5
const ADI_G_Eff2Base = new Decimal(1.01)   // Geffect2 的底数

// 星系数量（效果读有效购买数；当前 effPcs = pcs）
function ADI_gPcs() {
	return ADI_effPcs("a", ADI_G_BUYABLE_ID)
}

// Gcost = Startcost + Basecost × costPcs + (Scalebase × costPcs)^2
function ADI_gCost() {
	const gCostPcs = ADI_costPcs("a", ADI_G_BUYABLE_ID)

	// —— 第一步：加减 ——
	let gBase = ADI_G_Basecost
	if (ADI_erHas(2, 15)) gBase = gBase.sub(0.5)   // ER2.5（直接→G）：Basecost −0.5
	let gStart = ADI_G_Startcost
	if (ADI_erHas(2, 35)) gStart = gStart.sub(new Decimal(2).times(ADI_cdOnlySum())).max(0)   // ER2.35（E→G）：Startcost −2×所有CD有效购买数总和
	let v = new Decimal(0).add(gStart.add(gBase.times(ADI_chDone(6) ? 0.95 : 1).times(gCostPcs)))   // C6B：Basecost ×0.95
	const gScale = (ADI_ec(8) ? ADI_G_Scalebase.times(5) : ADI_G_Scalebase).times(ADI_dltU23Scale())   // EC8C ×5；DltU2.3 ×0.9
	v = v.add(gScale.times(gCostPcs).pow(2))

	// —— 第二步：乘除 ——
	v = v.times(ADI_c(6) ? 2 : 1)   // C6C：价格 ×2
	if (ADI_ec(8)) v = v.times(3)   // EC8C：价格 ×3

	return v
}

// Geffect1 = 0.015 × (1 + G)^1.5
function ADI_geffect1() {
	let G = ADI_gPcs()
	if (ADI_c(11)) G = G.times(0.2)   // C11C：计算加成时 G ×0.2

	// —— 第一步：加减 ——
	let v = new Decimal(1)
	let coef = ADI_G_Eff1Coef.add(ADI_chDone(11) ? 0.005 : 0)   // C11B：系数 +0.005
	let base = new Decimal(1).add(G)
	let exp = ADI_G_Eff1Exp
	if (ADI_erHas(2, 25)) exp = exp.add(new Decimal(0.1).times(new Decimal(1e10).add(player.points || 0).log10().log10()))   // ER2.25（E→G）：第一效果指数 +0.1×lg(lg(1e10+AM))

	// —— 第二步：乘除 ——
	v = v.times(coef.times(base.pow(exp)))

	return v
}

// Geffect2 = 1.01^G
function ADI_geffect2() {
	let G = ADI_gPcs()
	if (ADI_c(11)) G = G.times(0.2)   // C11C

	// —— 第一步：加减 ——
	let v = new Decimal(1)

	// —— 第二步：乘除 ——
	let g2base = ADI_G_Eff2Base.add(ADI_icDone(3) ? 0.005 : 0).add(ADI_cu52GBaseAdd()).add(ADI_erHas(1, 51) ? 0.005 : 0)   // ER5.1（G→直接）：底数 +0.005
	if (ADI_erHas(2, 55)) g2base = g2base.add(new Decimal(0.001).times(ADI_ebPcsSum().pow(0.5)))   // ER2.55（E→G）：第二效果底数 +0.001×EB有效数量总和^0.5
	v = v.times(g2base.pow(G))

	return v
}

// Tkspd_upg_effect = (TkspdMultP + Geffect1) × Geffect2
function ADI_tsUpgEffect() {
	// —— 第一步：加减 ——
	let v = new Decimal(0).add(ADI_Tkspd_MultpP.add(ADI_chDone(9) ? 0.01 : 0).add(ADI_geffect1()).add(ADI_pu22Effect()).add(ADI_cb31TsMultpPAdd()))   // C9B：+0.01；PU1.2：+0.01×PU数量；CtnB3.1：+0.003×effPcs

	// —— 第二步：乘除 ——
	v = v.times(ADI_geffect2())
	if (ADI_ic(3)) v = v.times(new Decimal(1.1).pow(ADI_gPcs()))   // IC3C：×1.1^G

	// —— 第三步：乘方 ——
	if (ADI_ec(1)) v = v.pow(0.1)   // EC1C：每个 Tickspeed 每级倍率（底数）^0.1

	return v
}

// 花的是 A8D（C6C 改吃 A6D）；C8C 中星系失效
function ADI_canBuyG() {
	if (ADI_c(8)) return false
	const need = ADI_c(6) ? 6 : 8
	return ADI_dimAmt(need).gte(ADI_gCost())
}

// G 级重置内容（星系购买 / CC 挑战进出共用；不含星系购买本身的 QoL 早退）
// 范围：所有维度 + Tkspd + DS + DB + 反物质；保留星系次数（33）、献祭次数（dsCount）。
function ADI_gResetContent() {
	ADI_resetLayerA(ADI_aKeepBuyables(ADI_RESET_LEVELS.g), false, ADI_RESET_LEVELS.g)   // 重置级别 G=5
}

// 星系购买触发的 G 级重置：QoL「G 不重置」开启时跳过（挑战进出不走这个早退）
function ADI_doGalaxyReset() {
	if (ADI_autoActive(19)) return   // QoL「G 不重置」（CC4B 完成后解锁）
	ADI_gResetContent()
}

// 买一次星系：扣 A8D → 星系次数 +1 → 重置维度 / Tkspd / DS / DB / **TB**（反物质与星系次数保留）
function ADI_buyG() {
	if (!ADI_canBuyG()) return
	const cost = ADI_gCost()
	ADI_spendDimAmt(ADI_c(6) ? 6 : 8, cost)
	addBuyables("a", ADI_G_BUYABLE_ID, new Decimal(1))
	// tmp 刷新交给 ADI_doGalaxyReset → ADI_resetLayerA（避免重复刷全层）
	ADI_doGalaxyReset()
}

// TB：1 NG 点后解锁，花 A8D，重置 DB 及之前的一切，保留 TB/星系/dsCount。
// 没有 MultpP：效果加在 Tkspd 的有效购买数上（第一效果 4×TB，第二效果 10×TB^0.75）。

const ADI_TB_BUYABLE_ID = 34          // 购买项 id（页面排在 DB 32 与星系 33 之间）
const ADI_TB_Startcost = new Decimal(3)
const ADI_TB_Basecost = new Decimal(2)
const ADI_TB_Scalebase = new Decimal(0.4)
const ADI_TB_Eff1Coef = new Decimal(4)     // 第一效果系数
const ADI_TB_Eff2Coef = new Decimal(10)    // 第二效果系数
const ADI_TB_Eff2Exp = new Decimal(0.75)    // 第二效果的指数
// ER2.4（表2 直接→TB）：两系数分别 +0.5 / +1
function ADI_tbEff1Coef() { return ADI_erHas(2, 14) ? ADI_TB_Eff1Coef.add(0.5) : ADI_TB_Eff1Coef }
function ADI_tbEff2Coef() { return ADI_erHas(2, 14) ? ADI_TB_Eff2Coef.add(1) : ADI_TB_Eff2Coef }

function ADI_tbPcs() {
	return ADI_pcs("a", ADI_TB_BUYABLE_ID)
}

// inf 层里程碑 12：DB 购买数达到 40 后，DB 保留级别提高到 G(5)。
// 锁存标记 adiDbKeepG 存 player 根字段（DB 次数会被无限重置清零，故必须锁存）；NG / E 重置时清。
const ADI_DB_KEEP_G_THRESHOLD = new Decimal(40)
function ADI_dbKeepGMilestone() {
	if (player.adiDbKeepG === true) return true
	return ADI_pcs("a", ADI_DB_BUYABLE_ID).gte(ADI_DB_KEEP_G_THRESHOLD)
}

// TB 有效购买数（效果读它；当前 = pcs）
function ADI_tbEffPcs() {
	return ADI_effPcs("a", ADI_TB_BUYABLE_ID)
}

// TBcost = Startcost + Basecost × costPcs + (Scalebase × costPcs)^2
function ADI_tbCost() {
	const tbCostPcs = ADI_costPcs("a", ADI_TB_BUYABLE_ID)

	// —— 第一步：加减 ——
	let tbBase = ADI_TB_Basecost
	if (ADI_erHas(1, 41)) tbBase = tbBase.sub(0.5)   // ER4.1（TB→直接）：TB Basecost −0.5
	let tbStart = ADI_TB_Startcost
	if (ADI_erHas(2, 24)) tbStart = tbStart.sub(ADI_tsEffPcs().pow(0.5)).max(0)   // ER2.24（AM→TB）：Startcost − Tickspeed effPcs^0.5
	let v = new Decimal(0).add(tbStart.add(tbBase.times(ADI_chDone(6) ? 0.95 : 1).times(tbCostPcs)))   // C6B：Basecost ×0.95
	const tbScale = (ADI_ec(6) ? ADI_TB_Scalebase.times(10) : ADI_TB_Scalebase).times(ADI_dltU23Scale())   // EC6C ×10；DltU2.3 ×0.9
	v = v.add(tbScale.times(tbCostPcs).pow(2))

	// —— 第二步：乘除 ——
	if (ADI_ec(6)) v = v.times(3)   // EC6C：价格 ×3

	return v
}

// 第一效果 = 4 × TB 有效购买数
function ADI_tbEff1() {
	if (ADI_c(12)) return new Decimal(0)   // C12C：第一效果失效
	const tb = ADI_tbEffPcs()

	// —— 第一步：加减 ——
	let v = new Decimal(1)
	let coef = ADI_tbEff1Coef().add(ADI_iu13TBExtra())   // IU1.3：系数 +2；ER2.4：+0.5
	if (ADI_erHas(2, 44)) coef = coef.add(ADI_iu13TBExtra())   // ER4.4（Inf→TB）：IU1.3 再对 TB 生效一次
	if (ADI_erHas(2, 34)) coef = coef.add(new Decimal(0.1).times(ADI_cbOnlySum().pow(0.5)))   // ER3.4（Ctn→TB）：+0.1×CtnB 总有效购买数^0.5

	// —— 第二步：乘除 ——
	v = v.times(coef.times(tb))

	return v
}

// 第二效果 = 10 × (TB 有效购买数)^0.75
function ADI_tbEff2() {
	const tb = ADI_tbEffPcs()

	// —— 第一步：加减 ——
	let v = new Decimal(1)
	let coef = ADI_tbEff2Coef().sub(ADI_c(12) ? 6 : 0).add(ADI_cu22TBCoefAdd())   // C12C：−6；CU2.2：+3；ER2.4：+1

	// —— 第二步：乘除 ——
	v = v.times(coef.times(tb.pow(ADI_TB_Eff2Exp.add(ADI_ccDone(3) ? 0.05 : 0))))

	return v
}

// 总效果（按钮上显示的就是它）：第一效果 + 第二效果 = 加给 Tkspd 有效购买数的量
function ADI_tbEffect() {
	return ADI_tbEff1().add(ADI_tbEff2())
}

// Tkspd 的效果指数 = 自己买的数量 + TB 的总效果 + IU3.1 的 8×星系有效数量
function ADI_tsEffPcs() {
	// —— 第一步：加减 ——
	let v = ADI_effPcs("a", 31).add(ADI_tbEffect()).add(ADI_iu31Effect())
	// —— 第二步：乘除 ——
	if (ADI_c(9)) v = v.times(0.5)   // C9C：有效购买数 ×0.5（不取整）
	if (ADI_cc(3)) v = v.div(5)      // CC3C：Tickspeed 效果数量 ÷5
	// —— 第三步：乘方 ——
	if (ADI_ic(3)) v = v.pow(0.75)   // IC3C：有效数量 ^0.75
	return v
}

function ADI_canBuyTB() {
	if (!ADI_ngMilestone1()) return false
	return ADI_dimAmt(8).gte(ADI_tbCost())
}

// 单次购买（不刷 tmp）：扣 A8D → TB 次数 +1
function ADI_buyTBOnce() {
	if (!ADI_canBuyTB()) return false
	ADI_spendDimAmt(8, ADI_tbCost())
	addBuyables("a", ADI_TB_BUYABLE_ID, new Decimal(1))
	return true
}

function ADI_buyTB() {
	if (!ADI_buyTBOnce()) return
	// tmp 刷新交给 ADI_doTBReset → ADI_resetLayerA（避免重复刷全层）
	ADI_doTBReset()
}

// TB 的重置范围：DB 及 DB 之前的一切；保留 TB 自己、星系、献祭次数
function ADI_doTBReset() {
	if (ADI_autoActive(18)) return   // QoL「TB 不重置」（CC3B 完成后解锁）
	// C12B 改为 TB 保留级别提升到 G，由 ADI_keepLevel("tb") 统一判定
	ADI_resetLayerA(ADI_aKeepBuyables(ADI_RESET_LEVELS.tb), false, ADI_RESET_LEVELS.tb)   // 重置级别 TB=4
}

// 三个「达成即锁存」标记的唯一写入口：每 tick 在 a 层 update() 里跑一次（见 row1.js）。
// 以前这些写入散在 ADI_amFreeBuy / ADI_dbKeepGMilestone（本文件）和 ADI_idFreeBuy（core-inf）三个 getter 里，
// 而 getter 会被 tooltip、按钮 unlocked()、milestone done() 在**渲染期**调用 —— 等于一边渲染一边改存档：
// Vue 会多一轮重渲染，同一个函数读两次结果不同，sim 里也无法稳定复现。
function ADI_checkLatchMilestones() {
	if (!player) return
	if (!player.adiAmFree && player.points && player.points.gt(ADI_INF_THRESHOLD)) player.adiAmFree = true
	if (!player.adiIdFree && typeof ADI_infPoints === "function" && ADI_infPoints().gt(ADI_ID_FREE_THRESHOLD)) player.adiIdFree = true
	if (!player.adiDbKeepG && ADI_pcs("a", ADI_DB_BUYABLE_ID).gte(ADI_DB_KEEP_G_THRESHOLD)) player.adiDbKeepG = true
}

// 保底：没有 A1D 且 AM 不够买 1 个 A1D 时，把 AM 补到正好能买一个（DB 会清空维度，否则死锁）。
function ADI_antiStall() {
	if (!player.a) return
	if (ADI_dimAmt(1).gt(0)) return          // 还有 A1D 就不干预
	const cost = ADI_A1Dcost()
	if (player.points.lt(cost)) player.points = cost
}
