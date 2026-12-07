/* core-ng.js —— 新游戏 NG、NG 里程碑、Nerf1.1 / 1.2 / 1.3 / 2.1
 */

// 新游戏 NG：每次 +1 NG 点，只保留 stat/pu/ng/auto 四层，其余层一律 layerDataReset 回 startData。
// 门槛：已购 PU 数 ≥ ADI_NG_REQUIREMENTS[已完成 NG 次数]（逐档由 YG 指定，超出表尾沿用末档）。
// NG 点存 ng 层原生资源 player.ng.points，永不因其它重置减少。
const ADI_NG_GAIN = new Decimal(1)                       // 每次 NG 重置获得的 NG 点
const ADI_NG_KEEP_LAYERS = ["stat", "pu", "ng", "auto"]          // 只保留这四层
// NG 门槛逐档由 YG 指定；索引 = 已完成的 NG 次数（当前 NG 点数）。超出表尾则沿用最后一档，直到 YG 给下一档。
const ADI_NG_REQUIREMENTS = [2, 4, 6, 9]

// NG 点（ng 层原生资源 player.ng.points，初值 0；永不因其它重置减少）
// 兼容未跑过 fixOldSave 迁移的旧存档：仍读 ngPoints，迁移后该字段会被删掉
function ADI_ngPoints() {
	if (!player.ng) return new Decimal(0)
	if (player.ng.points !== undefined) return new Decimal(player.ng.points)
	if (player.ng.ngPoints !== undefined) return new Decimal(player.ng.ngPoints)
	return new Decimal(0)
}

// 会被 NG 重置清空的层：所有已注册层 − 保留层 − 树页（tree-tab 不是玩法层）
function ADI_ngResetLayers() {
	const out = []
	for (const id in layers) {
		if (ADI_NG_KEEP_LAYERS.indexOf(id) >= 0) continue
		if (id.indexOf("tree") === 0) continue
		out.push(id)
	}
	return out
}

// NG 门槛：**已购买的 PU 数量 ≥ 逐档需求数**（`ADI_NG_REQUIREMENTS = [2,4,6,9]`）。
// 门槛实现：已购 PU 数 ≥ 逐档需求（ADI_NG_REQUIREMENTS），不再按已解锁 PU 数自增。
function ADI_puUnlockedIds() {
	const out = []
	const upg = layers.pu && layers.pu.upgrades
	if (!upg) return out
	for (const id in upg) {
		// 引擎 layerSupport 会给 upgrades 对象注入 rows / cols 等非升级属性，必须滤掉
		if (!/^\d+$/.test(id)) continue
		const u = upg[id]
		const visible = (typeof u.unlocked === "function") ? !!u.unlocked() : (u.unlocked !== false)
		if (visible) out.push(id)
	}
	return out
}

// 已定价的 PU id（工具函数；NG 门槛用逐档需求表，不依赖它）
function ADI_puGateIds() {
	const out = []
	const ids = ADI_puUnlockedIds()
	for (let i = 0; i < ids.length; i++) {
		const u = layers.pu.upgrades[ids[i]]
		const cost = (typeof u.cost === "function") ? u.cost() : u.cost
		if (cost === undefined || cost === null) continue
		if (!isFinite(Number(cost.toString()))) continue
		out.push(ids[i])
	}
	return out
}

// 重置需求数：按已完成 NG 次数查表（YG 逐档指定），不再按已解锁 PU 数自增。
// player.ng.puRequirement / seenPUs 保留为旧存档字段，不再参与计算。
function ADI_ngRequiredPUs() {
	if (!player.ng) return new Decimal(0)
	const done = Math.floor(ADI_ngPoints().toNumber())
	const idx = Math.max(0, Math.min(done, ADI_NG_REQUIREMENTS.length - 1))
	return new Decimal(ADI_NG_REQUIREMENTS[idx])
}

// 已购买且已解锁的 PU 数量
function ADI_ngPurchasedPUs() {
	const ids = ADI_puUnlockedIds()
	let n = 0
	for (let i = 0; i < ids.length; i++) if (ADI_puHas(ids[i])) n++
	return new Decimal(n)
}

// 还差哪些 PU 没买（界面提示用；空数组 = 门槛已满足）
function ADI_ngMissingPUs() {
	const need = ADI_ngRequiredPUs().sub(ADI_ngPurchasedPUs())
	if (need.lte(0)) return []
	const out = []
	const ids = ADI_puUnlockedIds()
	for (let i = 0; i < ids.length; i++) {
		if (ADI_puHas(ids[i])) continue
		out.push(ids[i])
		if (new Decimal(out.length).gte(need)) break
	}
	return out
}

// NG 门槛：已购买 PU 数 >= 需求数
function ADI_canNG() {
	if (!player.ng) return false
	const need = ADI_ngRequiredPUs()
	return need.gt(0) && ADI_ngPurchasedPUs().gte(need)
}

// 执行 NG 的**范围重置**：由 ng 层的 onPrestige 调用（game.js:189-192，在 addPoints 之前）。
// +1 NG 点由引擎原生 doReset("ng") 在 onPrestige 之后 addPoints 入账，这里只负责清层。
function ADI_doNGReset() {
	if (!player.ng) return false

	// 最高层重置：里程碑锁存标记都清除
	player.adiAmFree = false
	player.adiIdFree = false
	player.adiDbKeepG = false

	const ids = ADI_ngResetLayers()
	for (let i = 0; i < ids.length; i++) {
		layerDataReset(ids[i])
		// 层数据复原不会清 activeChallenge（引擎只在 rowReset 里清），这里跟着清，避免重置后卡在挑战里
		if (player[ids[i]] && player[ids[i]].activeChallenge !== undefined) {
			player[ids[i]].activeChallenge = null
		}
	}

	// 无限次数不再永久保留：NG 清 inf 层时随 player.inf.times 一起归零（YG 2026-12-01 定）

	player.points = new Decimal(0)     // 反物质归 0（下一 tick 保底补回 1 个 A1D 的价钱）
	updateBuyableTemp("a")

	return true
}

// —— NG 里程碑 ——
// 里程碑按 NG 点判定（只增不减）：1 点开无限/复制品/IC、Nerf1.1–1.3 与 PU1.1/1.2；2 点开 Nerf2.x 并让 Nerf1.3 失效。
const ADI_NG_MILESTONE_1 = new Decimal(1)
const ADI_NG_MILESTONE_2 = new Decimal(2)

function ADI_ngMilestone1() {
	return ADI_ngPoints().gte(ADI_NG_MILESTONE_1)
}

function ADI_ngMilestone2() {
	return ADI_ngPoints().gte(ADI_NG_MILESTONE_2)
}

// —— 重置级别 / 保留级别通用框架（YG 2026-12-02 定）——
// 级别 = 在 ADI_RESET_CHAIN 里的位置。加一层只在数组里加一个名字：
// 不用重编号、不用改 6 个重置入口传的级别、里程碑也只写名字。
// 判定：本次重置级别**严格高于**保留级别才清（同级保留）；侧栏四层在链外（99）。
// 目前只有一条链（不做多条分支链）。
const ADI_RESET_CHAIN = ["ad", "ds", "ctn", "db", "tb", "g", "i", "e"]
const ADI_OFF_CHAIN = 99

// 级别名 / 序号 → 序号；未知名字（含 undefined）返回 -1 = 不触发任何清理（与旧行为一致）
function ADI_level(lv) {
	if (typeof lv === "number") return lv
	const i = ADI_RESET_CHAIN.indexOf(lv)
	return i < 0 ? -1 : i
}

// 每个层 / 机制归在哪一级（写名字）。次数是资源，按「所属层级」保留。
const ADI_RESET_LEVELS = {
	// 反物质层与它的机制
	a: "ad", ad: "ad", ts: "ad", ds: "ds",
	// 层级链成员
	ctn: "ctn", db: "db", tb: "tb", g: "g", i: "i", e: "e",
	// 次数（资源）：保留级别 = 所属层级
	ctnTimes: "ctn", infTimes: "i", eTimes: "e",
	// 无限层资源（YG 2026-12-07）：InfPWR / IDamt 保留级别 = G(5)，星系重置不清、无限(I=6)及以上才清
	infPower: "g", idAmt: "g",
	// 复制品数量/计时保留级别 = G(5)，IC8B 后提升到 I(6)；升级等级(repBuyables)始终 I(6) 保留
	rep: "g", repBuyables: "i",
	// 侧栏四层：链外（99），任何层级重置都碰不到；NG 点只有 NG 自己改
	ng: "off", pu: "off", auto: "off", stat: "off",
	// 三类挑战：保留级别 = I
	ch: "i", ic: "i", cc: "i",
	// 支线层沿用 E
	er: "e", ec: "e", dlt: "e",
}

// 各层级 / 机制的初始保留级别（数字；未登记视为 0 = 任何重置都清；"off" = 链外 99）
function ADI_baseKeepLevel(id) {
	const name = ADI_RESET_LEVELS[id]
	if (name === undefined) return 0
	if (name === "off") return ADI_OFF_CHAIN
	return ADI_level(name)
}

// 保留级别的动态提升：每条 = 一个奖励 / 里程碑，达成条件就把该实体的保留级别提到某层。
// 多条同时成立取最高；加一条只加一行（与 effPcs 的规则表同一套思路）。
const ADI_KEEP_BOOSTS = [
	{ who: "ctn", to: "i", when: () => typeof ADI_ccDone === "function" && ADI_ccDone(4) },
	{ who: "ctn", to: "g", when: () => typeof ADI_ctnPoints === "function" && ADI_ctnPoints().gte(ADI_CTN_KEEP_MILESTONE_2) },
	{ who: "ctn", to: "tb", when: () => typeof ADI_ctnPoints === "function" && ADI_ctnPoints().gte(ADI_CTN_KEEP_MILESTONE_1) },
	{ who: "db", to: "g", when: () => typeof ADI_dbKeepGMilestone === "function" && ADI_dbKeepGMilestone() },
	{ who: "db", to: "tb", when: () => typeof ADI_chDone === "function" && ADI_chDone(10) },
	{ who: "tb", to: "g", when: () => typeof ADI_chDone === "function" && ADI_chDone(12) },
	// 复制品数量/计时：IC8B 后保留级别从 G(5) 提到 I(6)（无限重置不清）
	{ who: "rep", to: "i", when: () => typeof ADI_icDone === "function" && ADI_icDone(8) },
]

// 当前保留级别（数字）= 初始值 + 动态提升里的最高值
function ADI_keepLevel(id) {
	let best = ADI_baseKeepLevel(id)
	for (const b of ADI_KEEP_BOOSTS) {
		if (b.who !== id || !b.when()) continue
		const lv = ADI_level(b.to)
		if (lv > best) best = lv
	}
	return best
}

// 本次重置（resetLevel 可为名字或序号）是否会清掉目标（id）的内容
// YG 2026-12-02：同级不清——只有重置级别**严格高于**保留级别才清该内容。
// 旧口径 >= 会让本层重置清掉自己的内容（如 Ctn 重置清 CP/CD/res/升级）；改为 > 后同级内容保留。
function ADI_isResetBy(id, resetLevel) {
	return ADI_level(resetLevel) > ADI_keepLevel(id)
}

const ADI_CTN_KEEP_MILESTONE_1 = new Decimal(100)
const ADI_CTN_KEEP_MILESTONE_2 = new Decimal("1e10")

// —— Nerf（削弱）：NG 解锁的反向效果，达成「1 NG 点」里程碑后开始生效 ——
// Nerf：NG 解锁的反向效果。编号与 PU 是两套（Nerf1.1 ≠ PU1.1），全部接在各计算函数里。
function ADI_nerf11Mult(i) {
	if (!ADI_ngMilestone1()) return new Decimal(1)

	// —— 第一步：加减 ——
	let v = new Decimal(0).add(new Decimal(5).times(new Decimal(2).pow(i)))

	// —— 第二步：乘除 ——
	v = v.pow(ADI_ngPoints())

	return v
}

// Tickspeed 的 Nerf1.1 Basecost 倍率：3^(NG点)
function ADI_nerf11TsMult() {
	if (!ADI_ngMilestone1()) return new Decimal(1)
	return new Decimal(3).pow(ADI_ngPoints())
}

// Nerf1.2：IP gain 分母 = 300 + 20×NG点²（越大 IP 越少）。
// Nerf1.3：星系 costPcs ×1.11，仅 NG1，NG2 起被 Nerf2.1 取代。
// Nerf2.1：所有 buyable 的 effPcs ÷(1+0.025×NG点)、costPcs ×(1+0.025×NG点)。
// Nerf2.2：AD/ID/CD/TD/Ts 的 Startcost'=(Startcost×5)^1.25、Basecost'=(Basecost×49)^1.1（包裹挑战因子与 Nerf1.1）。
// Nerf2.3：AD/Ts/A0D 最终倍率 ^(1/(1+0.04×NG点))；Nerf2.4：ID 的 MultpP ÷2.5。均在 NG2 解锁。
const ADI_NERF22_START_MULT = new Decimal(5)
const ADI_NERF22_START_EXP = new Decimal(1.25)
const ADI_NERF22_BASE_MULT = new Decimal(49)
const ADI_NERF22_BASE_EXP = new Decimal(1.1)

function ADI_nerf22Start(start) {
	if (!ADI_ngMilestone2()) return new Decimal(start)
	// —— 第一步：加减 ——
	let v = new Decimal(0).add(new Decimal(start).times(ADI_NERF22_START_MULT))
	// —— 第二步：乘除 ——
	v = v.pow(ADI_NERF22_START_EXP)
	// —— 第三步：乘方 ——
	return v
}

function ADI_nerf22Base(base) {
	if (!ADI_ngMilestone2()) return new Decimal(base)
	// —— 第一步：加减 ——
	let v = new Decimal(0).add(new Decimal(base).times(ADI_NERF22_BASE_MULT))
	// —— 第二步：乘除 ——
	v = v.pow(ADI_NERF22_BASE_EXP)
	// —— 第三步：乘方 ——
	return v
}

// Nerf2.3 的倍率指数：1 / (1 + 0.04×NG点数)，NG2 里程碑解锁；未解锁返回 1（= 不削弱）
function ADI_nerf23Exp() {
	if (!ADI_ngMilestone2()) return new Decimal(1)
	return new Decimal(1).div(new Decimal(1).add(new Decimal(0.04).times(ADI_ngPoints())))
}

// Nerf2.4（YG 2026-12-03）：所有 ID 的 MultpP ÷2.5（NG2 里程碑解锁）；未解锁返回原值
function ADI_nerf24IdMultpP(multpP) {
	return ADI_ngMilestone2() ? new Decimal(multpP).div(2.5) : new Decimal(multpP)
}

const ADI_INF_IPGainBase = new Decimal(300)      // 分母底数
const ADI_INF_IPGainNGCoef = new Decimal(20)     // 每个 NG 点加多少分母

function ADI_infIPGain() {
	const am = (player && player.points) ? player.points : new Decimal(0)
	if (am.lte(0)) return new Decimal(0)
	// 任何挑战中（普通 / 无限）进行无限重置都不获得 IP；重置本身照常执行。
	if (ADI_inAnyChallenge()) return new Decimal(0)

	// —— 第一步：加减 ——
	let v = new Decimal(1)
	const ngCoef = ADI_erHas(1, 14) ? ADI_INF_IPGainNGCoef.sub(5) : ADI_INF_IPGainNGCoef   // ER1.4 追加：NG 点系数 −5
	const divisor = ADI_INF_IPGainBase.add(ngCoef.times(ADI_ngPoints().pow(2)))

	// —— 第二步：乘除 ——
	const exp = am.log10().div(divisor)
	v = v.times(new Decimal(10).pow(exp).times(ADI_ipbEffect(3)).times(ADI_ipbEffect(4)))
	v = v.times(ADI_cb51IpGainMult())   // CtnB5.1：×circle^(0.25×effPcs^0.5)
	v = v.times(ADI_euEffect(11))       // EU1.1：×lg(100+当前EP)^2
	if (ADI_erHas(1, 34)) v = v.times(new Decimal(20).pow(ADI_effPcs("a", 32)))   // ER3.4（DB→Inf）：×20^DB

	return ADI_dltExp(v).times(ADI_dltU22Mult())   // Dlt：10^x → 10^(x^0.8)；DltU2.2 ×dt^50（Dlt 内 ^200）
}
