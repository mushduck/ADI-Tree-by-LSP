/* core-eternity.js —— [20] 永恒 E 层
 *
 * YG 2026-12-02：永恒 Eternity / E 层，重置级别与保留级别都高于 I（框架级别 7）。
 * 资源 = 永恒点 EP（player.e.points）；永恒次数 = player.e.times（初值 0，每次 E 重置 +1）。
 *   · EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1，门槛 IP ≥ 1e308
 *   · onPrestige 清 I 及以下全部（所有游戏层），保留 NG 侧栏四层；times 本层累加、只有 NG 清
 *   · NG2 显示；ET 可用 AM / IP / CP / EP 四种方式购买（er 层 buyable 11–14）
 */
const ADI_E_RESET_LEVEL = "e"
const ADI_E_IP_THRESHOLD = new Decimal("1e308")   // 永恒重置门槛：IP ≥ 1e308

// 本层资源：永恒点 EP
function ADI_eternityPoints() {
	return (player && player.e && player.e.points) ? new Decimal(player.e.points) : new Decimal(0)
}

// 永恒次数（player.e.times，初值 0）：保留级别 E(7)，本层重置累加，只有 NG 清
function ADI_eternityTimes() {
	if (!player.e || player.e.times === undefined) return new Decimal(0)
	return new Decimal(player.e.times)
}

// 本次永恒重置获得的永恒次数 = 1 × EU2.1
function ADI_eternityTimesGain() {
	// —— 第一步：加减 ——
	let v = new Decimal(1)
	// —— 第二步：乘除 ——
	v = v.times(ADI_euEffect(21))
	return v
}

// 时间维度 TD / 时间碎片 TS / 永恒定理 ET
const ADI_TD_COUNT = 8
// 与 AD 同布局：TD1–TD4 用 11–14，TD5–TD8 用 21–24（按钮排成 2 行 × 4 列）
function ADI_tdBuyableId(i) { return i <= 4 ? 10 + i : 20 + (i - 4) }
// YG 2026-12-03 给定：T1D–T8D 的 Start / Base / Scale / MultpP
const ADI_TD_INFO = [
	{ start: new Decimal(10),   base: new Decimal(5),     scale: new Decimal(2),    multpP: new Decimal(3) },
	{ start: new Decimal(32),   base: new Decimal(16),    scale: new Decimal(5),    multpP: new Decimal(4) },
	{ start: new Decimal(500),  base: new Decimal(125),   scale: new Decimal(20),   multpP: new Decimal(5) },
	{ start: new Decimal(1e4),  base: new Decimal(2.7e3), scale: new Decimal(128),  multpP: new Decimal(6) },
	{ start: new Decimal(1e7),  base: new Decimal(1e4),   scale: new Decimal(1000), multpP: new Decimal(7) },
	{ start: new Decimal(1e12), base: new Decimal(1e10),  scale: new Decimal(1e5),  multpP: new Decimal(8) },
	{ start: new Decimal(1e25), base: new Decimal(1e15),  scale: new Decimal(1e7),  multpP: new Decimal(9) },
	{ start: new Decimal(1e50), base: new Decimal(1e20),  scale: new Decimal(1e10), multpP: new Decimal(10) },
]
function ADI_timeShards() {
	if (!player.e || player.e.shards === undefined) return new Decimal(0)
	return new Decimal(player.e.shards)
}
// ET 总量（YG 2026-12-06）：= 4 个 ET Buyable 的有效数量总和（实时导出，不再是 player.er.points）
function ADI_eternityTheorems() {
	let v = new Decimal(0)
	for (let i = 11; i <= 14; i++) v = v.add(ADI_effPcs("er", i))
	if (typeof ADI_dltU12Add === "function") v = v.add(ADI_dltU12Add())   // DltU1.2：ET 总数 +lg(峰值dt)
	return v
}
// 已花费 ET 存在 player.er.points；可用 ET = 总量 − 已花费
function ADI_etSpent() {
	if (!player.er || player.er.points === undefined) return new Decimal(0)
	return new Decimal(player.er.points)
}
function ADI_etAvailable() { return ADI_eternityTheorems().sub(ADI_etSpent()) }

// ET 四种购买项（er 层 buyable 11–14）：资源、价格、扣费都在这一张表里（改哪一种只改一条）
const ADI_ET_DEFS = [
	{
		id: 11, resName: "AM",
		amt: function () { return (player && player.points) ? new Decimal(player.points) : new Decimal(0) },
		spend: function (cost) { player.points = ADI_etResAmt(1).sub(cost) },
		// 价格 = 1e((25600 + 1600×costPcs) × costPcs)
		cost: function (pcs) { return new Decimal(10).pow(new Decimal(25600).add(pcs.times(1600)).times(pcs)) },
	},
	{
		id: 12, resName: "IP",
		amt: function () { return ADI_infPoints() },
		spend: function (cost) { player.inf.points = ADI_infPoints().sub(cost) },
		// 价格 = 1e((80 + 4×costPcs) × costPcs)
		cost: function (pcs) { return new Decimal(10).pow(new Decimal(80).add(pcs.times(4)).times(pcs)) },
	},
	{
		id: 13, resName: "CP",
		amt: function () { return ADI_ctnPoints() },
		spend: function (cost) { player.ctn.points = ADI_ctnPoints().sub(cost) },
		// 价格 = 1e((32 + costPcs) × costPcs)
		cost: function (pcs) { return new Decimal(10).pow(new Decimal(32).add(pcs).times(pcs)) },
	},
	{
		id: 14, resName: "EP",
		amt: function () { return ADI_eternityPoints() },
		spend: function (cost) { player.e.points = ADI_eternityPoints().sub(cost) },
		// 价格 = (4 + costPcs)^(costPcs^1.5)
		cost: function (pcs) { return new Decimal(4).add(pcs).pow(pcs.pow(1.5)) },
	},
]
const ADI_ET_RESOURCES = ADI_ET_DEFS.map(function (d) { return d.resName })

function ADI_etDef(i) { return ADI_ET_DEFS[i - 1] }
function ADI_etBuyableId(i) { return 10 + i }
function ADI_etResourceName(i) { const d = ADI_etDef(i); return d ? d.resName : "" }
function ADI_etResAmt(i) { const d = ADI_etDef(i); return d ? d.amt() : new Decimal(0) }
// 价格用 costPcs；AM/IP/CP = 1e((常数+系数×costPcs)×costPcs)，EP = (4+costPcs)^(costPcs^1.5)
function ADI_etCost(i) { const d = ADI_etDef(i); return d ? d.cost(ADI_costPcs("er", ADI_etBuyableId(i))) : new Decimal(1) }
function ADI_etCanBuy(i) { return ADI_etResAmt(i).gte(ADI_etCost(i)) }
function ADI_etBuy(i) {
	const d = ADI_etDef(i)
	if (!d || !player.er) return false
	const cost = ADI_etCost(i)
	if (ADI_etResAmt(i).lt(cost)) return false
	d.spend(cost)
	const id = ADI_etBuyableId(i)
	setBuyableAmount("er", id, ADI_pcs("er", id).add(1))
	updateBuyableTemp("er")
	return true
}
function ADI_tdProdAmt(i) { return (player.e && player.e["tdProd" + i]) ? new Decimal(player.e["tdProd" + i]) : new Decimal(0) }
function ADI_tdAmt(i) { return ADI_effPcs("e", ADI_tdBuyableId(i)).add(ADI_tdProdAmt(i)) }
// TD 倍率 = MultpP^effPcs × EU2.2 / 产量 = 数量 × 倍率（YG 2026-12-07：数量 0 时倍率=1）
// 指数只取主动购买的有效购买数 effPcs，不含链式产出 tdProdAmt（与 TD 数量口径分开）
function ADI_tdMult(i) {
	if (typeof ADI_ec === "function" && ADI_ec(9) && i >= 6) return new Decimal(1)   // EC9C：T6D–T8D 倍率=1
	let v = ADI_TD_INFO[i - 1].multpP.pow(ADI_effPcs("e", ADI_tdBuyableId(i))).times(ADI_euEffect(22))   // MultpP^effPcs × EU2.2（effPcs=0 时 ^0=1）
	if (ADI_erHas(1, 25) && i <= 3) v = ADI_ec2FlipMul(v, ADI_ec2FlipPow(ADI_dsMult(), new Decimal(0.01)))   // ER2.5（DS→E）：DSMult^0.01 对 T1D–T3D；EC2C 乘→除、^x→^(1/x)
	if (typeof ADI_ec === "function" && ADI_ec(7)) v = v.pow(0.1)   // EC7C：TDMult ^0.1
	v = v.times(ADI_ec7Reward())   // EC7B：×(lg(挑战内最高Tickspeed))^0.5/100 的 8 次方
	return ADI_ec11DimOut("e", ADI_tdBuyableId(i), v)   // EC11C 削弱 + EC11B 峰值奖励
}
function ADI_tdProd(i) { return ADI_tdAmt(i).times(ADI_tdMult(i)) }
// TD 价格 = Start × Base^costPcs × Scale^((costPcs/7)^2)，花 EP（YG 2026-12-03）
// NG2 起 Start/Base 吃 Nerf2.2（与 A/ID/CD/Ts 同口径；costPcs 的 Nerf2.1 在 ADI_costPcs 里已生效）
// PU2.2 用：TD 原价格公式在给定 q 处的值（q 走 ADI_costPcs 的同一套变换）
function ADI_tdRawCostAt(i, q) {
	const info = ADI_TD_INFO[i - 1]
	const costPcs = ADI_costPcs("e", ADI_tdBuyableId(i), q)
	return ADI_nerf22Start(info.start)
		.times(ADI_nerf22Base(info.base).pow(costPcs))
		.times(info.scale.pow(costPcs.div(7).pow(2)))
}
function ADI_tdCost(i) { return ADI_tdRawCostAt(i, ADI_pcs("e", ADI_tdBuyableId(i))) }
// 链式生产（YG 2026-12-03）：TD8→TD7→…→TD1→时间碎片，仿 AD 维度链
function ADI_tdProduce(diff) {
	if (!player.e) return
	for (let i = ADI_TD_COUNT; i >= 2; i--) {
		const key = "tdProd" + (i - 1)
		player.e[key] = ADI_tdProdAmt(i - 1).add(ADI_tdProd(i).times(diff))
	}
	player.e.shards = ADI_timeShards().add(ADI_tdProd(1).times(diff))
}
// Tickspeed 效果 pcs 加成：7 × (lg(10 + 时间碎片))^0.85（YG 2026-12-03）
function ADI_tsShardEffPcs() {
	// 0 碎片时不加成：否则公式在 0 处等于 1，会白送 Tickspeed 一级（基础机制回归会全动）
	if (ADI_timeShards().lte(0)) return new Decimal(0)
	// —— 第一步：加减 ——
	const coef = ADI_erHas(1, 45) ? new Decimal(7).add(new Decimal(0.02).times(ADI_tbEffPcs().pow(0.5))) : new Decimal(7)   // ER4.5（TB→E）：系数 +0.02×TB^0.5
	let v = new Decimal(10).add(ADI_timeShards())
	// —— 第二步：乘除 ——
	v = v.log10()
	// —— 第三步：乘方 ——
	v = v.pow(0.85).times(coef).times(ADI_ebEffect(33))
	return v
}

// ===================== 永恒升级 EU / 购买项 EB =====================
// 一条 = 一个升级：效果、价格、标题与描述都在同一个表项里（改一个 EU 只改一条）。
// neutral = 未购买时 effect() 的返回值（乘性给 1、加性给 0、开关型给 false）。
const ADI_EU_DEFS = [
	{
		id: 11, title: "EU1.1", cost: new Decimal(2), neutral: new Decimal(1),
		desc: "CD倍率、ID倍率、CP、IP ×(lg(100+当前EP))^2",
		effect: function () { return ADI_eternityPoints().add(100).log10().pow(2) },
	},
	{
		id: 12, title: "EU1.2", cost: new Decimal(8), neutral: new Decimal(1),
		desc: "EP gain ×(1+永恒次数)^2",
		effect: function () { return ADI_eternityTimes().add(1).pow(2) },
	},
	{
		id: 13, title: "EU1.3", cost: new Decimal("1e14"), neutral: false,
		desc: "可用 IP 买 A8D（pcs 倍率 1）",
		effect: function () { return true },
	},
	{
		id: 21, title: "EU2.1", cost: new Decimal(32768), neutral: new Decimal(1),
		desc: "永恒次数获取 × lg(100+无限次数)",
		effect: function () { return new Decimal(100).add(ADI_infTimesEff()).log10() },
	},
	{
		id: 22, title: "EU2.2", cost: new Decimal("1e8"), neutral: new Decimal(1),
		desc: "TD 倍率 × 游玩时间(h) × 永恒次数",
		effect: function () { return new Decimal(player.timePlayed || 0).div(3600).times(ADI_eternityTimes()) },
	},
	{
		id: 23, title: "EU2.3", cost: new Decimal("1e25"), neutral: new Decimal(0),
		desc: "Inf Buyable pcs +(lg(100+EP))^0.75",
		effect: function () { return new Decimal(100).add(ADI_eternityPoints()).log10().pow(0.75) },
	},
]

// 永恒购买项 EB（花 EP，价格随购买数增长）；每条 effect 用 effPcs、cost 用 costPcs，id = 31..33
const ADI_EB_DEFS = [
	{
		id: 31, title: "EBuyable1.1", desc: "EP gain ×3^(effPcs^0.9)",
		effect: function () {
			const base = ADI_erHas(1, 15) ? new Decimal(3.5) : new Decimal(3)   // ER1.5 追加：EB1.1 底数 +0.5
			return base.pow(ADI_ebPcs(31).pow(0.9))
		},
		cost: function () { return new Decimal(32).pow(ADI_ebCostPcs(31)) },
	},
	{
		id: 32, title: "EBuyable1.2", desc: "IPB1.3 底数 +0.05×effPcs^0.5",
		effect: function () { return new Decimal(0.05).times(ADI_ebPcs(32).pow(0.5)) },
		cost: function () { return new Decimal(10).pow(ADI_ebCostPcs(32).pow(2)) },
	},
	{
		id: 33, title: "EBuyable1.3", desc: "Time Shards 效果系数 ×(1+0.05×effPcs)",
		effect: function () { return ADI_ebPcs(33).times(0.05).add(1) },
		cost: function () {
			const pcs = ADI_ebCostPcs(33)
			return new Decimal(10).pow(pcs.times(3).add(new Decimal(2).pow(pcs.div(10))))
		},
	},
]

function ADI_euDef(id) { for (let i = 0; i < ADI_EU_DEFS.length; i++) if (ADI_EU_DEFS[i].id === Number(id)) return ADI_EU_DEFS[i]; return null }
function ADI_ebDef(id) { for (let i = 0; i < ADI_EB_DEFS.length; i++) if (ADI_EB_DEFS[i].id === Number(id)) return ADI_EB_DEFS[i]; return null }

// EU 是否已购买（原生 upgrades）
function ADI_euHas(id) { return hasUpgrade("e", id) }
// 统一取值入口：未购买返回该条目的 neutral（乘 1 / 加 0 / false）
function ADI_euEffect(id) {
	const d = ADI_euDef(id)
	if (!d) return new Decimal(0)
	return ADI_euHas(d.id) ? d.effect() : d.neutral
}
// EB 效果与价格（id = 31..33）
function ADI_ebPcs(id) { return ADI_effPcs("e", id) }
// 3 个 EBuyable 的有效购买数总和（2.5.5 的「EB有效数量总和」）
function ADI_ebPcsSum() {
	let sum = new Decimal(0)
	for (let id = 31; id <= 33; id++) sum = sum.add(ADI_ebPcs(id))
	return sum
}
function ADI_ebCostPcs(id) { return ADI_costPcs("e", id) }
function ADI_ebEffect(id) { const d = ADI_ebDef(id); return d ? d.effect() : new Decimal(1) }
function ADI_ebCost(id) { const d = ADI_ebDef(id); return d ? d.cost() : new Decimal(Infinity) }
// EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1
function ADI_eternityGain() {
	const ip = ADI_infPoints()
	if (ip.lte(0)) return new Decimal(0)
	// —— 第二步：乘除 ——
	let v = new Decimal(9).pow(ip.log10().div(300))
	v = v.times(ADI_euEffect(12)).times(ADI_ebEffect(31))
	if (ADI_erHas(2, 51)) v = v.times(new Decimal(3).add(ADI_erEffCount()).pow(2))   // ER5.1（直接→E）：×(3+ER有效数量)^2
	if (ADI_erHas(1, 35)) v = v.times(new Decimal(1).add(ADI_effPcs("a", 32)).pow(1.5))   // ER3.5（DB→E）：×(1+DB)^1.5
	if (ADI_erHas(1, 55)) v = v.times(new Decimal(2).add(ADI_gPcs()).pow(4))   // ER5.5（G→E）：×(2+星系有效数量)^4
	if (ADI_erHas(1, 65)) v = v.times(ADI_repBonusAmt().log10())   // ER6.5（Rep→E）：EPgain ×lg(Rep)
	return ADI_dltExp(v)   // Dlt：10^x → 10^(x^0.8)
}

// 门槛：IP ≥ 1e308
function ADI_canEternity() { return ADI_infPoints().gte(ADI_E_IP_THRESHOLD) }

// 永恒重置要清的层：按同级保留判定——只有保留级别 < E(7) 的层才清。
// 清 a / ctn / cc / inf / rep / ic / ch；保留侧栏四层、e 自身与 E 同级的 er/ec/dlt、tree*。
function ADI_eResetLayers() {
	const out = []
	for (const id in layers) {
		if (id.indexOf("tree") === 0) continue
		if (!ADI_isResetBy(id, ADI_E_RESET_LEVEL)) continue
		out.push(id)
	}
	return out
}

// E 级重置内容（永恒重置 / EC、Dlt 挑战进出 / ER 重置预设共用）：
// 清 I 及以下全部层，清锁存标记与时间碎片；不含 EP 入账、永恒次数、DP 结算与 ER 预设恢复。
function ADI_eResetContent() {
	const ids = ADI_eResetLayers()
	for (let i = 0; i < ids.length; i++) {
		layerDataReset(ids[i])
		if (player[ids[i]] && player[ids[i]].activeChallenge !== undefined) {
			player[ids[i]].activeChallenge = null
		}
	}
	// 锁存标记：E 高于 I，全部清除
	player.adiAmFree = false
	player.adiIdFree = false
	player.adiDbKeepG = false
	player.points = new Decimal(0)
	updateBuyableTemp("a")
	// YG 2026-12-07：时间碎片属于 E 级内容，任何 E 级重置都清
	if (player.e) player.e.shards = new Decimal(0)
}

// 引擎原生 onPrestige：调 E 级重置内容；EP 入账由引擎 addPoints 负责。
function ADI_onEternityPrestige() {
	// Dlt 结算：必须在重置前用当前 IP 读 EPgain，覆盖写 DP（不累积）
	if (typeof ADI_dltSettle === "function") ADI_dltSettle()
	// 永恒次数：本层重置累加（resetsNothing:true，引擎不清 e 层，这里直接写 old+1；只有 NG 的 layerDataReset 会清回初值 0）
	const oldTimes = ADI_eternityTimes()
	const timesGain = ADI_eternityTimesGain()

	ADI_eResetContent()

	player.e.times = oldTimes.add(timesGain)
	// YG 2026-12-07：ER 不随 E 重置清空——恢复到 none 基础预设（清单+花费按当前 ET 重买）
	if (player.er && typeof ADI_erPresetApply === "function") {
		const base = (player.er.presets && player.er.presets["none"]) ? player.er.presets["none"] : { t1: [], t2: [], spent: new Decimal(0) }
		ADI_erPresetApply(base)
		player.er.skipPresetSaveOnce = true
	}
}
