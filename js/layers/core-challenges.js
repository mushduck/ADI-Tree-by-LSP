/* core-challenges.js —— 普通挑战 C1–C13 / 无限挑战 IC1–IC8：元数据、判定、fullReset
 */

// 普通挑战 C1–C13 / 无限挑战 IC1–IC8 / 连续挑战 CC1–CC5：元数据 + 判定 + 进出重置。
const ADI_CH_IDS = [11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43, 51]
const ADI_CH_GOAL = new Decimal("1.79e308")

function ADI_chId(n) { return ADI_CH_IDS[n - 1] }
function ADI_chNum(id) { return ADI_CH_IDS.indexOf(Number(id)) + 1 }
function ADI_chGoal() { return ADI_CH_GOAL }
function ADI_c(n) { return inChallenge("ch", ADI_chId(n)) || (ADI_ic(1) && ADI_IC1_CHS.indexOf(n) >= 0) }
function ADI_chDone(n) { return hasChallenge("ch", ADI_chId(n)) }

// 无限挑战 IC1–IC8：id 按 3 列排布；IC1 内 8 个普通挑战的限制同时生效（奖励不叠加）
const ADI_IC_IDS = [11, 12, 13, 21, 22, 23, 31, 32]
const ADI_IC1_CHS = [1, 2, 3, 4, 5, 9, 11, 12]
const ADI_IC_INFO = {
	11: { name: "IC1", desc: "同时进行 C1/C2/C3/C4/C5/C9/C11/C12", reward: "自动 I1D；ID 倍率 ×lg(Tickspeed)" },
	12: { name: "IC2", desc: "只能自动献祭，间隔 0.2×DS次数 秒；DS倍率 ×A1D^0.25；DB/TB/G 有效数量 ×0.25", reward: "自动 I2D / 自动 DS；DS倍率 ×A1D^0.02；DS 不重置任何东西" },
	13: { name: "IC3", desc: "Tickspeed 有效数量^0.75；Tickspeed upg 效果 ×1.1^G", reward: "自动 I3D；星系第二效果的底数 +0.005" },
	21: { name: "IC4", desc: "ADMult^0.75", reward: "自动 I4D；ADMult^1.05" },
	22: { name: "IC5", desc: "DB / TB / G 的价格 pcs ×1.5", reward: "自动 I5D；DB/TB/G 的效果 pcs ×1.05" },
	23: { name: "IC6", desc: "复制品两个升级的效果 pcs=50；Rep 效果改为降低 IDMult", reward: "自动 I6D；复制速度 ×(Tickspeed 有效数量^0.25)" },
	31: { name: "IC7", desc: "无限力量效果指数 ×0；星系效果数量 ×0.3；DB 效果数量 ×星系效果数量", reward: "自动 I7D；Infinity Power 效果 +0.5" },
	32: { name: "IC8", desc: "Infinity Power 指数 ÷5（^0.5）；ADMult ×Replicanti^0.5", reward: "自动 I8D；复制器不被无限重置" },
}
function ADI_icId(n) { return ADI_IC_IDS[n - 1] }
function ADI_ic(n) { return inChallenge("ic", ADI_icId(n)) }
function ADI_icDone(n) { return hasChallenge("ic", ADI_icId(n)) }
// 已完成的无限挑战数（IC1–IC8）：IU2.2 的输入要用它乘 2
function ADI_icDoneCount() {
	let n = 0
	for (const id of ADI_IC_IDS) if (hasChallenge("ic", id)) n++
	return n
}
// 是否处于任意挑战中（普通 C1–C13 或无限 IC1–IC8）；含 IC1 内同时生效的普通挑战。
// 用途：挑战中进行无限重置不获得 IP。
function ADI_inAnyChallenge() {
	for (let n = 1; n <= 13; n++) if (ADI_c(n)) return true
	for (let n = 1; n <= 8; n++) if (ADI_ic(n)) return true
	for (let n = 1; n <= 5; n++) if (ADI_cc(n)) return true
	return false
}
// 目标：1e(308×n²) 反物质；IC7/IC8 目标随内容/奖励一起对调
function ADI_icGoal(n) {
	if (n === 7) n = 8
	else if (n === 8) n = 7
	return new Decimal(10).pow(308 * n * n)
}

// 连续挑战 CC1–CC5（cc 层）：目标均为 A8D 数量；保留级别 = I(6)，进出重置级别 = G(5)
const ADI_CC_IDS = [11, 12, 13, 21, 22]
const ADI_CC_GOALS = [2, 8, 15, 70, 500]
const ADI_CC_INFO = {
	11: { name: "CC1", desc: "A1D–A8D 效果购买数 ^0.6", goal: "2 个 A8D", reward: "解锁 AD/Ts 的 Continuum；AD 按前维数量获得额外 effPcs（价格公式同 AM，此方式 costPcs×5）" },
	12: { name: "CC2", desc: "DB 只加成 DS", goal: "8 个 A8D", reward: "QoL 开关「DB 不重置」；每个 DB 的基础倍率 +1" },
	13: { name: "CC3", desc: "Tickspeed 效果数量 ÷5", goal: "15 个 A8D", reward: "QoL 开关「TB 不重置」；TB 第二效果指数 +0.05" },
	21: { name: "CC4", desc: "星系有效数量 ×lg(10+CP) 后 ^0.25", goal: "70 个 A8D", reward: "QoL 开关「G 不重置」；Ctn 保留级别提高到与无限相同；连续维度产量 ×Ts效果数量^(1+星系×0.025)" },
	22: { name: "CC5", desc: "复制品加成数量 ^0.2；IPB 与 ID 效果数量 ×0.25", goal: "500 个 A8D", reward: "自动购买 IPB 和复制品升级；ID Basecost^0.9" },
}
function ADI_ccId(n) { return ADI_CC_IDS[n - 1] }
function ADI_ccGoal(n) { return new Decimal(ADI_CC_GOALS[n - 1] || 0) }
function ADI_cc(n) { return inChallenge("cc", ADI_ccId(n)) }
function ADI_ccDone(n) { return hasChallenge("cc", ADI_ccId(n)) }
function ADI_ccChallenge(n) {
	const id = ADI_ccId(n)
	const info = ADI_CC_INFO[id]
	return {
		name: info.name,
		challengeDescription: info.desc,
		goalDescription: "拥有 " + info.goal,
		rewardDescription: info.reward,
		goal: ADI_ccGoal(n),
		canComplete() { return ADI_dimAmt(8).gte(this.goal) },
		onEnter() { ADI_ccReset() },
		onExit() { ADI_ccReset() },
		onComplete() {
			if (n === 2) ADI_unlockAuto(17)
			if (n === 3) ADI_unlockAuto(18)
			if (n === 4) ADI_unlockAuto(19)
			if (n === 5) { ADI_unlockAuto(15); ADI_unlockAuto(16) }
		},
	}
}

// IC 挑战卡元数据（进/出都 fullReset；完成解锁对应自动化）
function ADI_icChallenge(n, goalText) {
	const id = ADI_IC_IDS[n - 1]
	return {
		name: "IC" + n,
		challengeDescription: ADI_IC_INFO[id].desc,
		goalDescription: "达到" + goalText + "反物质",
		rewardDescription: ADI_IC_INFO[id].reward,
		goal: ADI_icGoal(n),
		onEnter() {
			ADI_fullReset()
			if (n === 6 && player.rep) player.rep.points = new Decimal(1)   // IC6C：进入时复制品数量回到 1
		},
		onExit() { ADI_fullReset() },
		onComplete() {
			ADI_unlockAuto(100 + n)
			if (n === 2) ADI_unlockAuto(14)   // IC2 额外解锁自动 DS
		},
	}
}
// 已完成的普通挑战数（C1B 的 4^完成数、IU2.2 的 2^完成数用）
// YG 2026-12-03：每个完成的 CC 视为 1 个普通挑战完成数。
function ADI_normalDone() {
	let n = 0
	for (const id of ADI_CH_IDS) if (hasChallenge("ch", id)) n++
	for (const id of ADI_CC_IDS) if (hasChallenge("cc", id)) n++
	return n
}
// 本次无限经过秒数 / 本次无限中 DB 峰值（C3B / C13B 用）
function ADI_infElapsed() { return (player.a && player.a.infTimer) || 0 }
function ADI_resetInfTimer() {
	if (player.inf) player.inf.lastDuration = ADI_infElapsed()
	if (player.a) { player.a.infTimer = 0; player.a.peakDimBoost = new Decimal(0) }
}
// IU 统一开关：C13C 进行中全部失效（9 个 IU 效果函数都走这里）
function ADI_iuOn(id) {
	if (ADI_c(13)) return false
	return hasUpgrade("inf", id)
}
// C3C：买维度 / Tickspeed 后倍率降到 0.1%，每秒 +0.1%（上限 100%）
function ADI_c3Penalty() {
	if (!ADI_c(3)) return new Decimal(1)
	const since = Math.max(0, (player.timePlayed || 0) - ((player.a && player.a.lastBuy) || 0))
	return new Decimal(1).min(new Decimal(0.001).add(new Decimal(0.001).times(since)))
}

const ADI_CH_INFO = {
	11: { name: "c1", desc: "A1D amt ^0.5、effpcs ×0.5", reward: "自动 A1D；AD Startcost ÷ 4^完成数" },
	12: { name: "c2", desc: "AD Mult ÷ 3^序号", reward: "自动 A2D；AD Mult × (1+DB×0.1+TB×0.25+G×0.5)^2" },
	13: { name: "c3", desc: "买入后 c3Penalty = min(1, 0.001+0.001×距上次买入秒数)", reward: "自动 A3D；AD Mult × (1+0.1×本次无限秒数)" },
	21: { name: "c4", desc: "MultpP ^0.75", reward: "自动 A4D；AD MultpP +0.1" },
	22: { name: "c5", desc: "AD costPcs ×1.25", reward: "自动 A5D；AD Basecost ×0.95" },
	23: { name: "c6", desc: "A7D/A8D Mult → 0；DB/G 改吃 A6D 且价格 ×2", reward: "自动 A6D；DB/TB/G Basecost ×0.95" },
	31: { name: "c7", desc: "奇数维 amt ^0.75、effpcs ×0.5", reward: "自动 A7D；AD Mult × (Π(n=0..8) log10(100+AnD数量))^0.5" },
	32: { name: "c8", desc: "DB/G 失效；献祭 = 本次倍率 × 当前倍率^0.8，且清全部维度（A1D–A8D pcs + 生产累积）", reward: "自动 A8D；献祭倍率 × (1+献祭前 A8D amt)^3" },
	33: { name: "c9", desc: "Ts effpcs ×0.5（不取整）", reward: "自动 Tickspeed；Ts MultpP +0.01" },
	41: { name: "c10", desc: "DB 效果失效；AD Cost ÷ DBMult^2", reward: "自动 DB；DB 保留级别提高到 TB(4)" },
	42: { name: "c11", desc: "星系 effpcs ×0.2（进 Geffect）", reward: "自动星系；Geffect1 系数 +0.005" },
	43: { name: "c12", desc: "TBeffect1 → 0、TBeffect2 系数 −6", reward: "自动 TB；TB 保留级别提高到 G(5)" },
	51: { name: "c13", desc: "偶数 AD Mult → 0；奇数维链式 A[n]D → A[n−2]D；IU 全失效", reward: "被动 IP 获取，产量为可获得IP的0.0001/(lg(1e10+可获IP))^2倍；无限次数获取 × max(1, 本次最高DB^0.5)" },
}

// 13 张普通挑战卡：结构完全相同，只有展示文案与 onComplete 的序号不同 → 工厂 + 循环生成
// （ADI_ccChallenge / ADI_icChallenge 早就是这种写法，这里只是把剩下的 13 份拷贝统一掉）
function ADI_challenge(n) {
	const id = ADI_chId(n)
	const info = ADI_CH_INFO[id]
	return {
		name: info.name,
		challengeDescription: info.desc,
		goalDescription: "达到1.79e308反物质",
		rewardDescription: info.reward,
		goal: ADI_CH_GOAL,
		onEnter() { ADI_fullReset() },
		onExit() { ADI_fullReset() },
		onComplete() { ADI_unlockAuto(n) },
	}
}
const ADI_CHALLENGES = {}
for (let n = 1; n <= ADI_CH_IDS.length; n++) ADI_CHALLENGES[ADI_chId(n)] = ADI_challenge(n)

// 挑战进出的完整重置（不给 IP / 无限次数，只重置计时）
function ADI_fullReset() {
	ADI_resetInfTimer()   // 先记录本次时长/峰值，再清 a 层（否则读到的是 startData 的 0）
	// keep milestones：本层重置不清里程碑（标记锁存在 player.adiAmFree），避免下 tick done() 仍为真而重复弹「达成」窗
	layerDataReset("a", ["milestones"])
	player.points = new Decimal(0)
	updateBuyableTemp("a")
	ADI_resetCtnContent(ADI_RESET_LEVELS.i)   // 挑战重置级别 = I(6)：高于 Ctn 星系级保留(5) 时连带清 Ctn
	// YG 2026-12-07：进入 C / IC 重置 InfPWR（保留级别 G=5 < I=6，按级别框架判定该清）
	if (player.inf && ADI_isResetBy("infPower", ADI_RESET_LEVELS.i)) player.inf.power = new Decimal(0)
}

// CC 进出：重置级别与星系相同（G=5），同级保留 Ctn（保留级别 G(5) 时不清）。
function ADI_ccReset() {
	ADI_resetInfTimer()
	ADI_resetLayerA(ADI_aKeepBuyables(ADI_RESET_LEVELS.g), false, ADI_RESET_LEVELS.g)
}

// —— 永恒挑战 EC1–EC11（ec 层）——
// 编号绑定 ER 表1 内容、不随表2 转置改变（YG 2026-12-05）：
// AM=EC1, DS=EC2, Ctn=EC3, DB=EC4, Inf=EC5, TB=EC6, E=EC7, G=EC8, 直接列=EC9, Rep=EC10, 直接行=EC11。
// EC12/EC13 已按 YG 要求删除（2026-12-07）。
// 保留级别 = E(7)：与永恒层级相同，E 重置同级保留（不清），只有 NG 清；进出挑战按 E 级重置 I 及以下。
const ADI_EC_IDS = [11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42]
const ADI_EC_INFO = {
	11: { name: "EC1", desc: "ADMultpP^0.1、Tickspeed 倍率^0.1", reward: "所有 AD 的 MultpP ×(lg(挑战内最高A1D倍率))^0.2" },
	12: { name: "EC2", desc: "强制献祭 DS；DSMult^0.25；所有来源于 DSMult 的效果反转（乘→除、加→减、^x→^(1/x)；不含对 DSMult 自身的加强）", reward: "DSMult^(1+0.003×挑战内最高A8D数量^0.5)" },
	13: { name: "EC3", desc: "连续层 5 种资源计算加成时 ^0.05；连续点 = root^(root×0.75)", reward: "连续维度 Mult ×(挑战中最高连续点)^0.1" },
	21: { name: "EC4", desc: "DB Basescale ×20 且价格 ×3", reward: "DB 有效购买数 +挑战内来源于玩家购买的最高有效购买数×0.1（=购买数 pcs，不含 IU/ER/星系等外部加成）" },
	22: { name: "EC5", desc: "IDMult^0.25；IPB effPcs ×0.25", reward: "ID 和 IPB effPcs +0.15×(lg(挑战内最高IP))^0.5" },
	23: { name: "EC6", desc: "TB Basescale ×10 且价格 ×3", reward: "TB 有效购买数 +挑战内来源于玩家购买的最高有效购买数×0.1（=购买数 pcs，不含外部加成）" },
	31: { name: "EC7", desc: "TDMult^0.1", reward: "TDMult ×8^((lg(挑战内最高Tickspeed))^0.5/100)" },
	32: { name: "EC8", desc: "G Basescale ×5 且价格 ×3", reward: "G 有效购买数 +挑战内来源于玩家购买的最高有效购买数×0.1（=购买数 pcs，不含外部加成）" },
	33: { name: "EC9", desc: "AD/ID/TD 各第6–8维倍率=1（CD仅4维不参与）", reward: "每维各自：挑战内最高有效pcs的1%保留到挑战外（加进该维 effPcs）" },
	41: { name: "EC10", desc: "RepU 价格 pcs×3 且价格整体^2；复制速度^0.75（间隔^(4/3)）、复制能力^0.75", reward: "每维各自：挑战内最高有效pcs的10%保留到挑战外（加进 RepU effPcs）" },
	42: { name: "EC11", desc: "所有维度倍率 = min(原倍率, (lg(原倍率))^5 × 原倍率^0.05)", reward: "每维各自：挑战内最高维度倍率的^0.2保留到挑战外（乘进该维倍率）" },
}
function ADI_ecId(n) { return ADI_EC_IDS[n - 1] }
function ADI_ecNum(id) { return ADI_EC_IDS.indexOf(Number(id)) + 1 }
function ADI_ec(n) { return inChallenge("ec", ADI_ecId(n)) }
function ADI_ecDone(n) { return hasChallenge("ec", ADI_ecId(n)) }
// 已完成 EC 数（展示用）
function ADI_ecDoneCount() {
	let n = 0
	for (const id of ADI_EC_IDS) if (hasChallenge("ec", id)) n++
	return n
}
// EC9B/EC10B/EC11B 的「每维各自峰值」：key = layer + "_" + id。
// 覆盖四类维度的 buyable id（A0D 无 effPcs/无 buyable，按惯例不参与）。
const ADI_EC_DIM_SLOTS = [
	["a",   [11, 12, 13, 14, 21, 22, 23, 24]],   // A1D–A8D
	["inf", [21, 22, 23, 24, 25, 26, 27, 28]],   // ID1–ID8
	["e",   [11, 12, 13, 14, 21, 22, 23, 24]],   // TD1–TD8
	["ctn", [11, 12, 13, 14]],                    // CD1–CD4
]
function ADI_ecPeakSet(store, key, val) {
	if (!player.ec[store]) player.ec[store] = {}
	const cur = player.ec[store][key]
	if (cur === undefined || val.gt(new Decimal(cur))) player.ec[store][key] = val
}
function ADI_ecPeakGet(store, key, fallback) {
	const v = player.ec && player.ec[store] ? player.ec[store][key] : undefined
	return v === undefined ? new Decimal(fallback) : new Decimal(v)
}
// 按 layer+id 取该维当前倍率（EC11B 峰值追踪用；各倍率函数已含 EC11C 削弱后的实际值）
function ADI_ecDimMult(L, id) {
	if (L === "a") return ADI_dimMult(ADI_dimIndex("a", id))
	if (L === "inf") return ADI_idMult(id - 20)
	if (L === "e") return ADI_tdMult(ADI_dimIndex("e", id))
	if (L === "ctn") return ADI_cdMult(id - 10)
	return new Decimal(1)
}

// EC 挑战内峰值追踪（EC1B 用 A1D 倍率、EC2B 用 A8D 数量）：只在对应挑战进行中更新。
// 保留级别 = E(7)：E 重置同级保留、只有 NG 清（player.ec 由 NG 的 layerDataReset 清）。
// 峰值口径（YG 2026-12-07）：player.ec.peak* 一律取「历史最高」，进出挑战与重开一轮都不清零。
function ADI_ecTrackPeak() {
	if (!player.ec) return
	if (ADI_ec(1)) {
		const cur = ADI_A1Dmult()
		if (!player.ec.peakA1D || cur.gt(player.ec.peakA1D)) player.ec.peakA1D = cur
	}
	if (ADI_ec(2)) {
		const cur = ADI_dimAmt(8)
		if (!player.ec.peakA8D || cur.gt(player.ec.peakA8D)) player.ec.peakA8D = cur
	}
	if (ADI_ec(3)) {
		const cur = ADI_ctnPoints()
		if (!player.ec.peakCP || cur.gt(player.ec.peakCP)) player.ec.peakCP = cur
	}
	if (ADI_ec(4)) {
		const cur = ADI_pcs("a", ADI_DB_BUYABLE_ID)
		if (!player.ec.peakDbPcs || cur.gt(player.ec.peakDbPcs)) player.ec.peakDbPcs = cur
	}
	if (ADI_ec(6)) {
		const cur = ADI_pcs("a", ADI_TB_BUYABLE_ID)
		if (!player.ec.peakTbPcs || cur.gt(player.ec.peakTbPcs)) player.ec.peakTbPcs = cur
	}
	if (ADI_ec(8)) {
		const cur = ADI_pcs("a", ADI_G_BUYABLE_ID)
		if (!player.ec.peakGPcs || cur.gt(player.ec.peakGPcs)) player.ec.peakGPcs = cur
	}
	if (ADI_ec(5)) {
		const cur = ADI_infPoints()
		if (!player.ec.peakIP || cur.gt(player.ec.peakIP)) player.ec.peakIP = cur
	}
	if (ADI_ec(7)) {
		const cur = ADI_tsMult()
		if (!player.ec.peakTsMult || cur.gt(player.ec.peakTsMult)) player.ec.peakTsMult = cur
	}
	// EC9B/EC10B/EC11B：每维各自的峰值（key = layer + "_" + id），只在对应挑战内更新
	if (ADI_ec(9)) {
		for (const [L, ids] of ADI_EC_DIM_SLOTS) {
			for (const id of ids) ADI_ecPeakSet("peakEffPcs", L + "_" + id, ADI_effPcs(L, id))
		}
	}
	if (ADI_ec(10)) {
		for (const id of [11, 12]) ADI_ecPeakSet("peakRepEff", "rep_" + id, ADI_effPcs("rep", id))
	}
	if (ADI_ec(11)) {
		for (const [L, ids] of ADI_EC_DIM_SLOTS) {
			for (const id of ids) ADI_ecPeakSet("peakDimMult", L + "_" + id, ADI_ecDimMult(L, id))
		}
	}
}
function ADI_ec1Peak() { return (player.ec && player.ec.peakA1D) ? new Decimal(player.ec.peakA1D) : new Decimal(1) }
function ADI_ec2Peak() { return (player.ec && player.ec.peakA8D) ? new Decimal(player.ec.peakA8D) : new Decimal(0) }
// EC1B 完成奖励：所有 AD 的 MultpP 底数 ×(lg(挑战内最高A1D倍率))^0.2
// 乘在 MultpP 底数上（与 EC1C 同位置），随后进 ADI_dimMultBase 的 ^effPcs；A0D 无 MultpP，不参与。
function ADI_ec1Reward() {
	if (!ADI_ecDone(1)) return new Decimal(1)
	return ADI_ec1Peak().log10().pow(0.2)
}
// EC2 活跃标记：EC2C 的所有 DSMult 反转 + 强制献祭都走这里
function ADI_ec2Active() { return ADI_ec(2) }
// EC2C：每 tick 强制献祭——可献祭就立即献祭（无视 IC2C 的 0.2s 间隔）
function ADI_ec2ForceSacrifice() {
	if (!ADI_ec2Active()) return
	if (typeof ADI_canSacrifice === "function" && ADI_canSacrifice()) ADI_doSacrifice()
}
// EC2B 完成奖励：DSMult^(1 + 0.003×挑战内最高A8D数量^0.5)
// 乘在 DSMult 的最终出口 ADI_dsMult()（所有用到 DSMult 的效果都会吃到）。
function ADI_ec2RewardExp() {
	if (!ADI_ecDone(2)) return new Decimal(1)
	return new Decimal(1).add(new Decimal(0.003).times(ADI_ec2Peak().pow(0.5)))
}
// EC3B：连续维度 Mult ×(挑战中最高连续点)^0.1
function ADI_ec3Reward() {
	if (!ADI_ecDone(3)) return new Decimal(1)
	const peak = (player.ec && player.ec.peakCP) ? new Decimal(player.ec.peakCP) : new Decimal(0)
	return peak.pow(0.1)
}
// EC4B/EC6B/EC8B：有效购买数 + 挑战中最高主动购买数 ×0.1
function ADI_ecBuyableReward(id, peakKey) {
	if (!ADI_ecDone(id)) return new Decimal(0)
	const peak = (player.ec && player.ec[peakKey]) ? new Decimal(player.ec[peakKey]) : new Decimal(0)
	return peak.times(0.1)
}
// EC5B：ID 与 IPB 的 effPcs +0.15×(lg(挑战内最高IP))^0.5
function ADI_ec5EffAdd() {
	if (!ADI_ecDone(5)) return new Decimal(0)
	const peak = (player.ec && player.ec.peakIP) ? new Decimal(player.ec.peakIP) : new Decimal(0)
	if (peak.lte(0)) return new Decimal(0)
	return new Decimal(0.15).times(peak.log10().pow(0.5))
}
// EC7B：TDMult ×8^((lg(挑战内最高Tickspeed))^0.5/100)
function ADI_ec7Reward() {
	if (!ADI_ecDone(7)) return new Decimal(1)
	const peak = (player.ec && player.ec.peakTsMult) ? new Decimal(player.ec.peakTsMult) : new Decimal(1)
	if (peak.lte(0)) return new Decimal(1)
	return new Decimal(8).pow(peak.log10().pow(0.5).div(100))
}
// EC9B：每维「挑战内最高 effPcs ×0.01」保留到挑战外，加进该维 effPcs（规则表 ADI_EFF_ADDS 读）
function ADI_ec9EffAdd(L, id) {
	if (!ADI_ecDone(9)) return new Decimal(0)
	return ADI_ecPeakGet("peakEffPcs", L + "_" + id, 0).times(0.01)
}
// EC10B：RepU 每维「挑战内最高 effPcs ×0.1」保留到挑战外，加进该 RepU effPcs
function ADI_ec10EffAdd(id) {
	if (!ADI_ecDone(10)) return new Decimal(0)
	return ADI_ecPeakGet("peakRepEff", "rep_" + id, 0).times(0.1)
}
// EC11C：所有维度倍率降低到 min(原倍率, (lg(原倍率))^5 × 原倍率^0.05)；原倍率 ≤1 时 log≤0，cap 退化为原倍率
// EC11B：再乘该维「挑战内最高倍率（削弱后实际值）^0.2」（永久）
function ADI_ec11DimOut(L, id, v) {
	if (ADI_ec(11)) {
		if (v.gt(1)) {
			const cap = v.log10().pow(5).times(v.pow(0.05))
			v = v.min(cap)
		}
	}
	return ADI_dltExp(v.times(ADI_ec11MultReward(L, id)))   // Dlt：10^x → 10^(x^0.8)
}
// EC11B：每维「挑战内最高倍率（削弱后实际值）^0.2」保留到挑战外，乘进该维倍率
function ADI_ec11MultReward(L, id) {
	if (!ADI_ecDone(11)) return new Decimal(1)
	const peak = ADI_ecPeakGet("peakDimMult", L + "_" + id, 1)
	return peak.lte(0) ? new Decimal(1) : peak.pow(0.2)
}

// EC 进出：重置级别 = E(7)，清 I 及以下（a/ctn/cc/inf/rep/ic/ch），保留 e/er/ec/dlt 与侧栏。
function ADI_ecReset() {
	ADI_resetInfTimer()
	const ids = (typeof ADI_eResetLayers === "function") ? ADI_eResetLayers() : []
	for (const id of ids) {
		layerDataReset(id)
		if (player[id] && player[id].activeChallenge !== undefined) player[id].activeChallenge = null
	}
	player.adiAmFree = false
	player.adiIdFree = false
	player.adiDbKeepG = false
	player.points = new Decimal(0)
	updateBuyableTemp("a")
}
// EC 目标：沿用普通挑战目标 1.79e308（YG 2026-12-07：EC 不需要专属目标）
function ADI_ecGoal() { return ADI_CH_GOAL }
function ADI_ecChallenge(n) {
	const id = ADI_EC_IDS[n - 1]
	const info = ADI_EC_INFO[id]
	return {
		name: info.name,
		challengeDescription: info.desc,
		goalDescription: "达到1.79e308反物质",
		rewardDescription: info.reward,
		goal: ADI_ecGoal(),
		onEnter() { ADI_ecReset() },
		onExit() { ADI_ecReset() },
	}
}
const ADI_EC_CHALLENGES = {}
for (let n = 1; n <= ADI_EC_IDS.length; n++) ADI_EC_CHALLENGES[ADI_ecId(n)] = ADI_ecChallenge(n)

// —— 时间膨胀 Dlt（挑战式开关；NG2 显示）——
// 单张挑战卡 id=11 作为进入/退出开关：inChallenge("dlt",11) 即「在 Dlt 中」。
// 进入/退出都按 E 级重置 I 及以下（与 EC 同级），DP 在 Dlt 内的永恒重置时结算。
const ADI_DLT_ID = 11
function ADI_inDlt() { return inChallenge("dlt", ADI_DLT_ID) }

// —— ER 场景预设（后台功能，不展示给玩家）——
// 场景 key 优先级：Dlt > 当前 EC > none。每个场景各自记录 ER 购买清单（ert1/ert2 两表）与 ET 花费。
// 生命周期：切换场景自动存旧/载新；买 ER 即写入当前场景；只有玩家点「重置永恒研究」才清空该场景预设。
function ADI_erSceneKey() {
	if (ADI_inDlt()) return "dlt"
	if (player.ec && player.ec.activeChallenge !== null && player.ec.activeChallenge !== undefined) {
		return "ec" + ADI_ecNum(player.ec.activeChallenge)
	}
	return "none"
}
function ADI_erPresetBlank() { return { t1: [], t2: [], spent: new Decimal(0) } }
function ADI_erPresetSnapshot() {
	return {
		t1: (player.ert1 && player.ert1.upgrades) ? player.ert1.upgrades.slice() : [],
		t2: (player.ert2 && player.ert2.upgrades) ? player.ert2.upgrades.slice() : [],
		spent: ADI_etSpent(),
	}
}
function ADI_erPresetApply(snap) {
	if (!snap) return
	// YG 2026-12-07：ET 不足时按「节点标价（不含递增项）」从便宜到贵依次购买；
	// 实际扣费仍用 ADI_erNodeCost（标价+递增项，随已购数动态变化），买不起的跳过。
	player.ert1.upgrades = []
	player.ert2.upgrades = []
	const list = []
	for (const id of (snap.t1 || [])) {
		const base = ADI_erNodeBase("ert1", Number(id))
		if (base !== undefined) list.push({ t: "ert1", id: Number(id), base: new Decimal(base) })
	}
	for (const id of (snap.t2 || [])) {
		const base = ADI_erNodeBase("ert2", Number(id))
		if (base !== undefined) list.push({ t: "ert2", id: Number(id), base: new Decimal(base) })
	}
	list.sort(function (a, b) { return a.base.cmp(b.base) })
	const total = ADI_eternityTheorems()
	let spent = new Decimal(0)
	for (const it of list) {
		const cost = ADI_erNodeCost(it.t, it.id)
		if (cost === null) continue
		if (total.sub(spent).lt(cost)) continue
		player[it.t].upgrades.push(it.id)
		spent = spent.add(cost)
	}
	player.er.points = spent
	needCanvasUpdate = true
}
// 买 ER 后调用：把当前 ER 状态写进当前场景预设
function ADI_erPresetSave() {
	if (!player.er) return
	player.er.presets = player.er.presets || {}
	const key = ADI_erSceneKey()
	player.er.curScene = key
	player.er.presets[key] = ADI_erPresetSnapshot()
}
// 每 tick 调用：检测场景变化并切换 ER 预设
function ADI_erPresetSync() {
	if (!player.er) return
	player.er.presets = player.er.presets || {}
	const key = ADI_erSceneKey()
	const prev = player.er.curScene
	if (prev === undefined) {
		// 首次（含老存档迁移）：把当前 ER 状态作为当前场景基线，不清空
		player.er.curScene = key
		if (player.er.presets[key] === undefined) player.er.presets[key] = ADI_erPresetSnapshot()
		return
	}
	if (prev === key) {
		// E 重置恢复 none 预设后首次同场景 tick 跳过存档：避免把恢复的 none ER 误写进当前场景预设
		if (player.er.skipPresetSaveOnce) { player.er.skipPresetSaveOnce = false; return }
		ADI_erPresetSave(); return
	}
	// 场景切换：存旧场景 → 载新场景（新场景首次为空预设）
	player.er.presets[prev] = ADI_erPresetSnapshot()
	player.er.curScene = key
	if (player.er.presets[key] === undefined) player.er.presets[key] = ADI_erPresetBlank()
	ADI_erPresetApply(player.er.presets[key])
}
// ER 主页「重置永恒研究」：清空当前场景 ER + 返还 ET，并执行一次无收益的永恒重置
function ADI_erResetPreset() {
	if (!player.er) return
	player.er.presets = player.er.presets || {}
	const key = ADI_erSceneKey()
	player.er.curScene = key
	player.er.presets[key] = ADI_erPresetBlank()
	ADI_erPresetApply(player.er.presets[key])
	// 相当于一次永恒但无收益：复用 E 级重置链（清 I 及以下、不给 EP / 不涨永恒次数 / 不结算 Dlt）
	ADI_ecReset()
}

// DP（膨胀点数）：层资源 points 已改存 dt，DP 另存 player.dlt.dp
function ADI_dltPoints() {
	return (player.dlt && player.dlt.dp !== undefined) ? new Decimal(player.dlt.dp) : new Decimal(0)
}
// —— Dlt 升级 U1.1–U2.3（引擎原生 upgrade，花 dt；固定价格买一次永久生效）——
const ADI_DLTU_DEFS = [
	{ id: 11, title: "DltU1.1", cost: new Decimal(1000),  desc: "ADMult ×dt^600（Dlt 内 ×dt^4000）" },
	{ id: 12, title: "DltU1.2", cost: new Decimal("1e6"),  desc: "ET 总数 +lg(峰值dt)" },
	{ id: 13, title: "DltU1.3", cost: new Decimal("1e8"),  desc: "dt 生产 ×TD 总有效购买数" },
	{ id: 21, title: "DltU2.1", cost: new Decimal("1e13"), desc: "Dlt 内 AD(含 A0D) 与 Tickspeed ^1.1" },
	{ id: 22, title: "DltU2.2", cost: new Decimal("1e19"), desc: "IPgain ×dt^50（Dlt 内 ×dt^200）" },
	{ id: 23, title: "DltU2.3", cost: new Decimal("1e28"), desc: "DB/TB/G Basescale ×0.9" },
]
function ADI_dltuHas(id) { return hasUpgrade("dlt", id) }
function ADI_dltUEffect(id) {
	const d = ADI_DLTU_DEFS.find(function (x) { return x.id === Number(id) })
	return d && ADI_dltuHas(d.id)
}
function ADI_dltU() {
	return (player && player.dlt && player.dlt.upgrades) ? player.dlt.upgrades : []
}
// U1.1：ADMult 乘数 = dt^600（Dlt 内 dt^4000），未买则 1
function ADI_dltU11Mult() {
	if (!ADI_dltUEffect(11)) return new Decimal(1)
	const dt = ADI_dltDt()
	if (dt.lte(0)) return new Decimal(1)
	return dt.pow(ADI_inDlt() ? 4000 : 600)
}
// U1.2：ET 加值 = lg(峰值dt)，未买则 0
function ADI_dltU12Add() {
	if (!ADI_dltUEffect(12)) return new Decimal(0)
	const peak = ADI_dltPeakDt()
	return peak.lte(1) ? new Decimal(0) : peak.log10()
}
// U1.3：dt 速率乘数 = TD 总有效购买数（未买则 1）
function ADI_dltU13Mult() {
	if (!ADI_dltUEffect(13)) return new Decimal(1)
	return ADI_tdEffTotal()
}
// U2.1：Dlt 内 AD/A0D/Ts 的 ^1.1 指数（未买或不在 Dlt 则 1）
function ADI_dltU21Exp() { return (ADI_inDlt() && ADI_dltUEffect(21)) ? new Decimal(1.1) : new Decimal(1) }
// U2.2：IPgain 乘数 = dt^50（Dlt 内 dt^200），未买则 1
function ADI_dltU22Mult() {
	if (!ADI_dltUEffect(22)) return new Decimal(1)
	const dt = ADI_dltDt()
	if (dt.lte(0)) return new Decimal(1)
	return dt.pow(ADI_inDlt() ? 200 : 50)
}
// U2.3：DB/TB/G Basescale ×0.9（未买则 1）
function ADI_dltU23Scale() { return ADI_dltUEffect(23) ? new Decimal(0.9) : new Decimal(1) }
// TD 总有效购买数（U1.3 用）
function ADI_tdEffTotal() {
	let s = new Decimal(0)
	for (let i = 1; i <= 8; i++) s = s.add(ADI_effPcs("e", ADI_tdBuyableId(i)))
	return s
}

// —— Dlt 资源与购买项 ——
// dt（dilated time）：仅 Dlt 内累积，速率 = DP × B1.2 倍率；重置级别同 E（进出 Dlt / E 重置清，NG 清）
// dt（dilated time）= dlt 层原生资源 player.dlt.points
function ADI_dltDt() {
	return (player.dlt && player.dlt.points !== undefined) ? new Decimal(player.dlt.points) : new Decimal(0)
}
function ADI_dltPeakDt() {
	return (player.dlt && player.dlt.peakDt !== undefined) ? new Decimal(player.dlt.peakDt) : new Decimal(0)
}
// 效果读 effPcs（四类数量口径：效果只认有效购买数）；dlt 目前没有 effPcs 加成规则，数值与 pcs 相同
function ADI_dltEff(id) { return ADI_effPcs("dlt", id) }
// 三个 DltB 的 cost：costPcs = ADI_costPcs("dlt", id)
function ADI_dltCost(id) {
	const pcs = ADI_costPcs("dlt", id)
	if (id === 11) return new Decimal(25).add(pcs).pow(pcs)          // (25+costPcs)^pcs
	if (id === 12) return new Decimal(10).add(pcs).pow(pcs)          // (10+costPcs)^pcs
	if (id === 13) return new Decimal(10).pow(pcs.pow(1.5))          // 10^(costPcs^1.5)
	return new Decimal(Infinity)
}
// B1.1：DP 结算 ×3^effPcs；B1.2：dt 速率 ×2^effPcs
function ADI_dltDpMult() { return new Decimal(3).pow(ADI_dltEff(11)) }
function ADI_dltDtRate() {
	if (!ADI_inDlt()) return new Decimal(0)
	return ADI_dltPoints().times(new Decimal(2).pow(ADI_dltEff(12))).times(ADI_dltU13Mult())   // U1.3：×TD 总有效购买数
}
// B1.3：星系 effPcs 加值 = (1+0.05×eff13)×(lg(峰值dt))^0.85
function ADI_dltGalaxyPcsAdd() {
	const peak = ADI_dltPeakDt()
	if (peak.lte(1)) return new Decimal(0)
	return new Decimal(1).add(ADI_dltEff(13).times(0.05)).times(peak.log10().pow(0.85))
}
// 每 tick：dt 累积 + 峰值追踪（仅 Dlt 内）
function ADI_dltTick(diff) {
	if (!ADI_inDlt() || !player.dlt) return
	const rate = ADI_dltDtRate()
	if (rate.lte(0)) return
	player.dlt.points = ADI_dltDt().add(rate.times(diff))
	if (player.dlt.points.gt(ADI_dltPeakDt())) player.dlt.peakDt = player.dlt.points
}
// Dlt 指数削弱：把「10^x」变成「10^(x^0.8)」，即 v → 10^((lg v)^0.8)。
// 统一封装在统一出口，非 Dlt 中原样返回。v≤0 或 v=1 时按原样（lg(1)=0 → 10^0=1 本就一致）。
function ADI_dltExp(v) {
	if (!ADI_inDlt()) return v
	if (v.lte(0)) return v
	return new Decimal(10).pow(v.log10().pow(0.8))
}
// DP = 5^(lg(EPgain)/20)；log 按项目惯例取 log10。EPgain≤1 时 lg≤0，5^负数<1，照公式字面。
function ADI_dltDpFrom(epGain) {
	const g = new Decimal(epGain)
	if (g.lte(0)) return new Decimal(0)
	return new Decimal(5).pow(g.log10().div(20))
}
// Dlt 结算：在 Dlt 内的永恒重置时调用，覆盖写 player.dlt.dp（不累积）
function ADI_dltSettle() {
	if (!ADI_inDlt()) return
	const gain = ADI_eternityGain()
	player.dlt.dp = ADI_dltDpFrom(gain).times(ADI_dltDpMult())   // B1.1：DPgain ×3^effPcs
}
const ADI_DLT_CHALLENGES = {
	[ADI_DLT_ID]: {
		name: "时间膨胀",
		challengeDescription: "所有维度倍率/Tickspeed、IP/CP/EP gain 从 10^x 变 10^(x^0.8)；DP 不累积，每次永恒重置覆盖",
		goalDescription: "进入膨胀（可随时退出）",
		rewardDescription: "DP = 5^(lg(EPgain)/20)",
		goal: new Decimal(0),
		style: { width: "260px", height: "130px", borderRadius: "8px" },   // 长方形（覆盖默认 200×280 椭圆）
		// 卡片压矮后默认的挑战描述/Goal/Reward 三行会被裁掉；用 fullDisplay 留空，介绍统一写到主页
		fullDisplay: () => "",
		canComplete: () => false,   // 纯开关：永不自动完成，退出走「Exit Early」按钮触发 onExit
		// 进入/退出按 E 级重置 I 及以下；每轮只清 dt（peakDt 保留），DP 与 DltB/DltU 保留（保留级别同 E）
		onEnter() { ADI_ecReset(); ADI_dltResetTimer() },
		onExit() { ADI_ecReset(); ADI_dltResetTimer() },
	},
}

// 每轮膨胀只清 dt（玩家当前手上这笔）；peakDt 保留 —— YG 2026-12-07 定「峰值不清」，
// 于是 DltU1.2 的 ET 加值、DltB1.3 的星系 effPcs 加值在退出膨胀后依然生效（永久）。
function ADI_dltResetTimer() {
	if (!player.dlt) return
	player.dlt.points = new Decimal(0)   // dt（层资源），peakDt 不动
}
