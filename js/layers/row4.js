/* row4.js —— 树第 4 行：永恒 E `e` / ER `er` / EC `ec` / 时间膨胀 `dlt`（displayRow 3）
 * 树链 …→I→E；重置/保留级别 7（见 core-ng.js ADI_RESET_LEVELS）；公式见 core-eternity.js / GAME-MECHANICS §3.2。
 * ER 已实装两张研究表（子页面）+ 4 种 ET 购买项（价格/效果待 YG）；EC/Dlt 为骨架占位；NG2 后显示。
 */
// 永恒升级 EU / 购买项 EB：标题、描述、价格、效果都在 core-eternity.js 的
// ADI_EU_DEFS / ADI_EB_DEFS 里。这里只把它们转成 TMT 需要的对象形状——
// 数值或文案要改就改 core-eternity.js，不要再在这里写第二份。
function ADI_eUpgrades() {
	const out = {}
	for (const d of ADI_EU_DEFS) {
		out[d.id] = {
			title: d.title,
			description: d.desc,
			cost: d.cost,
			tooltip() { return d.desc + "；价格 " + format(d.cost) + " EP" },
		}
	}
	return out
}

function ADI_eBuyables() {
	const out = {}
	for (const d of ADI_EB_DEFS) {
		out[d.id] = {
			title: d.title,
			tooltip() { return d.desc + "；价格 " + format(d.cost()) + " EP" },
			cost() { return d.cost() },
			canAfford() { return ADI_eternityPoints().gte(d.cost()) },
			buy() {
				const cost = d.cost()
				if (ADI_eternityPoints().lt(cost)) return
				player.e.points = ADI_eternityPoints().sub(cost)
				addBuyables("e", d.id, new Decimal(1))
				updateBuyableTemp("e")
			},
			display() {
				return d.desc + "\n等级 " + formatWhole(ADI_ebPcs(d.id)) +
					"\n价格 " + format(d.cost()) + " EP"
			},
		}
	}
	return out
}

addLayer("e", {
	name: "永恒",
	symbol: "E",
	color: "#b06ad6",   // 紫
	row: 1,
	displayRow: 3,
	position: 0,
	branches: ["er", "ec", "dlt"],   // E 是层级链顶；右侧三项为支线（纯视觉连线）
	type: "normal",
	tooltip: "永恒",
	resource: "EP",
	baseResource: "IP",

	// 原生 prestige：EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1，门槛 IP ≥ 1e308
	getResetGain() { return ADI_eternityGain() },
	getNextAt() { return ADI_E_IP_THRESHOLD },
	canReset() { return ADI_canEternity() },
	baseAmount() { return ADI_infPoints() },
	requires: ADI_E_IP_THRESHOLD,
	exponent: new Decimal(1),
	resetsNothing: true,
	onPrestige() { ADI_onEternityPrestige() },
	prestigeButtonText() {
		return "永恒重置<br>+" + format(ADI_eternityGain()) + " EP（当前 " + format(ADI_eternityPoints()) + "）<br>" +
			(ADI_canEternity() ? "条件已满足" : "门槛：IP ≥ 1e308")
	},

	// NG2 后显示
	layerShown() { return ADI_ngMilestone2() },

	// 时间维度 TD：每 tick 产出时间碎片，碎片给 Tickspeed 效果 pcs 加成
	update(diff) { ADI_tdProduce(diff) },

	upgrades: ADI_eUpgrades(),

	buyables: Object.assign((function () {
		const out = {}
		for (let i = 1; i <= ADI_TD_COUNT; i++) {
			out[ADI_tdBuyableId(i)] = {
				title: "第" + i + "时间维度",
				tooltip: function () { return "有效购买数：" + format(ADI_effPcs("e", ADI_tdBuyableId(i))) },
				cost: function () { return ADI_tdCost(i) },
				canAfford: function () { return ADI_eternityPoints().gte(ADI_tdCost(i)) },
				buy: function () {
					const cost = ADI_tdCost(i)
					if (ADI_eternityPoints().lt(cost)) return
					player.e.points = ADI_eternityPoints().sub(cost)
					addBuyables("e", ADI_tdBuyableId(i), new Decimal(1))
					updateBuyableTemp("e")
				},
				buyMax: function () {
					let guard = 0
					while (this.canAfford() && guard++ < 1000) this.buy()
				},
				display: function () {
					return "数量 " + format(ADI_tdAmt(i)) +
						"\n倍率 ×" + format(ADI_tdMult(i)) +
						"\n产量 " + format(ADI_tdProd(i)) + "/s" +
						"\n价格 " + format(ADI_tdCost(i)) + " EP"
				},
			}
		}
		return out
	})(), ADI_eBuyables()),

	startData() {
		const d = { unlocked: true, points: new Decimal(0), times: new Decimal(0), shards: new Decimal(0) }
		for (let i = 1; i <= ADI_TD_COUNT; i++) d["tdProd" + i] = new Decimal(0)
		return d
	},

	tabFormat: {
		"主页": {
			content: [
				["display-text", function () {
					const color = layers.e.color
					return '<div class="side-note">' +
						"你拥有 <b style=\"color:" + color + ";font-size:1.6em\">" +
						format(ADI_eternityPoints()) + "</b> 永恒点数（EP）<br>" +
					"你拥有 <b style=\"color:" + color + ";font-size:1.6em\">" +
					formatWhole(ADI_eternityTimes()) + "</b> 永恒次数<br>" +
					"时间碎片：<b>" + format(ADI_timeShards()) + "</b>（TD 产出）<br>" +
					"Tickspeed 效果 pcs + (lg(10+碎片))^0.85 = " + format(ADI_tsShardEffPcs()) + "<br>" +
					"EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1；门槛 IP ≥ 1e308" +
					"</div>"
				}],
				"blank",
				"prestige-button",
				"blank",
				["row", [1, 2, 3, 4].map(function (i) { return ["buyable", ADI_tdBuyableId(i)] })],
				["row", [5, 6, 7, 8].map(function (i) { return ["buyable", ADI_tdBuyableId(i)] })],
				"blank",
				["row", [31, 32, 33].map(function (id) { return ["buyable", id] })],
				"blank",
				"upgrades",
			],
		},
		"说明": {
			content: [["display-text", function () { return ADI_ui_text_e() }]],
		},
	},
})

// 永恒研究 ER 两页表（YG 2026-12-05）
// 每个研究效果 = 「所在行代表的内容」增强「所在列代表的内容」；表2 为表1 的转置。
// 两表列数不同（5 / 6），单套 upgrades 无法共用，故各用一个原生嵌入层承载。
// 行列名用 GLOSSARY 标准简称；价格与效果的具体公式待 YG 下一批，节点先占位。
const ADI_ER_TABLES = {
	ert1: {
		title: "永恒研究表1",
		rows: ["直接", "DS", "DB", "TB", "G", "Rep"],
		cols: ["直接", "AM", "Ctn", "Inf", "E"],
	},
	ert2: {
		title: "永恒研究表2",
		rows: ["直接", "AM", "Ctn", "Inf", "E"],
		cols: ["直接", "DS", "DB", "TB", "G", "Rep"],
	},
}
// ER 研究是否已购（表1/表2 共用 hasUpgrade）
function ADI_erHas(table, id) {
	if (typeof hasUpgrade !== "function") return false
	return hasUpgrade(table === 1 ? "ert1" : "ert2", id)
}
// 已购研究数（表1+表2 合计），用于价格公式
function ADI_erBoughtCount() {
	if (typeof hasUpgrade !== "function") return 0
	let n = 0
	for (const id of [11, 12, 13, 14, 15, 21, 22, 23, 24, 25, 31, 32, 33, 34, 35, 41, 42, 43, 44, 45, 51, 52, 53, 54, 55, 61, 62, 63, 64, 65]) if (ADI_erHas(1, id)) n++
	for (const id of [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56]) if (ADI_erHas(2, id)) n++
	return n
}
// ER 有效数量（YG 2026-12-06）：每个已购研究记 1，效果公式里的「ER 数量」走这里；
// 涨价公式仍用 ADI_erBoughtCount()（购买数量口径）。
function ADI_erEffPcs(table, id) { return ADI_erHas(table, id) ? new Decimal(1) : new Decimal(0) }
function ADI_erEffCount() {
	let n = new Decimal(0)
	for (const id of [11, 12, 13, 14, 15, 21, 22, 23, 24, 25, 31, 32, 33, 34, 35, 41, 42, 43, 44, 45, 51, 52, 53, 54, 55, 61, 62, 63, 64, 65]) n = n.add(ADI_erEffPcs(1, id))
	for (const id of [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56]) n = n.add(ADI_erEffPcs(2, id))
	return n
}
// ER 递增项 = 已购ER数×(0.5 + 0.02×已购ER数)，购买时单独从 ET 扣（YG 2026-12-05）
function ADI_erExtraCost() {
	// 涨价用的 ER 购买数量再乘 (1 + 0.025×NG点)（YG 2026-12-06）
	const n = new Decimal(ADI_erBoughtCount())
		.times(new Decimal(1).add(new Decimal(0.025).times(ADI_ngPoints())))
	return n.times(new Decimal(0.5).add(n.times(0.02)))
}
// 节点标价 = 基础价（不再含递增项）；总扣费 = 标价 + 递增项
function ADI_erCost(base) { return new Decimal(base) }
// 表1 第1行（直接行）5 项：基础价与效果描述；其他节点仍待 YG
const ADI_ER1_ROW1 = {
	11: { base: 1,  desc: "T1D effPcs + (lg(10+DSMult))^0.1" },
	12: { base: 4,  desc: "A8D effPcs ×1.02" },
	13: { base: 6,  desc: "连续维度 MultpP ×2" },
	14: { base: 10, desc: "IPgain 中 NG 点系数 −5" },
	15: { base: 16, desc: "EB1.1 效果底数 +0.5" },
}
// 表1 第2行（DS 行）第2~5列（YG 2026-12-05）
const ADI_ER1_ROW2 = {
	22: { base: 8,  desc: "A1D–A7D 倍率 ×DSMult^0.1" },
	23: { base: 12, desc: "连续维度 Mult ×(lg(1e10+DSMult))^4" },
	24: { base: 17, desc: "ID 倍率 ×DSMult^0.03" },
	25: { base: 25, desc: "T1D–T3D 倍率 ×DSMult^0.01" },
}
// 表1 第3行（DB 行）第2~5列（YG 2026-12-06）
const ADI_ER1_ROW3 = {
	32: { base: 9,  desc: "DBMult 对 Tickspeed 生效" },
	33: { base: 14, desc: "DBMult^0.07 对连续维度生效" },
	34: { base: 20, desc: "IPgain ×20^DB" },
	35: { base: 32, desc: "EPgain ×(1+DB)^1.5" },
}
// 表1 第4行（TB 行）第2~5列（YG 2026-12-06）
const ADI_ER1_ROW4 = {
	42: { base: 11, desc: "所有 AD effPcs +0.11×TB" },
	43: { base: 18, desc: "CPgain ×6^TB" },
	44: { base: 27, desc: "Inf PWR 指数 +0.05×TB^0.5" },
	45: { base: 38, desc: "Time Shards 系数 +0.02×TB^0.5" },
}
// 表1 第5行（G 行）第2~5列（YG 2026-12-06）
const ADI_ER1_ROW5 = {
	52: { base: 17, desc: "Tickspeed effPcs +星系有效数量^2" },
	53: { base: 24, desc: "G 有效数量个 Tickspeed 对 CD 生效" },
	54: { base: 30, desc: "复制品升级 effPcs +2×星系有效数量" },
	55: { base: 40, desc: "EPgain ×(2+星系有效数量)^4" },
}
// 表1 第6行（Rep 行）第2~5列（YG 2026-12-06）
const ADI_ER1_ROW6 = {
	62: { base: 21, desc: "ADcost ÷ Rep" },
	63: { base: 33, desc: "CPgain ×Rep^0.33" },
	64: { base: 60, desc: "IDMult ×Rep^0.12" },
	65: { base: 78, desc: "EPgain ×lg(Rep)" },
}
// 表1 第2~6行第1列：按你 2026-12-05 的编号
const ADI_ER1_COL1 = {
	21: { base: 3,  desc: "DS gain ×(A8D effPcs)^(DB购买数)" },
	31: { base: 4,  desc: "DB Basecost −0.2" },
	41: { base: 7,  desc: "TB Basecost −0.5" },
	51: { base: 11, desc: "G 第二效果底数 +0.005" },
	61: { base: 18, desc: "复制能力 ^3" },
}
// 表2 第1行（直接行）6 项（YG 2026-12-05）
const ADI_ER2_ROW1 = {
	11: { base: 2,  desc: "无限次数在所有效果公式中按 ^3 计算" },
	12: { base: 5,  desc: "DSMult ^1.15" },
	13: { base: 8,  desc: "DBMult ^1.1" },
	14: { base: 11, desc: "TB 第一/第二效果系数 +0.5/+1" },
	15: { base: 14, desc: "G Basecost −0.5" },
	16: { base: 16, desc: "复制速度 ×8" },
}
// 表2 第2行（AM 行）第2~5列（YG 2026-12-06）
const ADI_ER2_ROW2 = {
	22: { base: 7,  desc: "DSMult ×(A2D–A7D 数量连乘)^0.001" },
	32: { base: 9,  desc: "DSMult ×(Ctn 五资源连乘)" },
	42: { base: 13, desc: "DSMult × 无限力量效果" },
	52: { base: 25, desc: "DSMult × 时间碎片带来的 Tickspeed" },
}
// 表2 第3列 DB（第2~5行，YG 2026-12-06）
const ADI_ER2_COL3 = {
	23: { base: 11, desc: "DB MultpP × Tickspeed 每级效果" },
	33: { base: 15, desc: "DB MultpP ×(3+连续次数)" },
	43: { base: 23, desc: "DB cost −3×(lg(100+无限次数))^2" },
	53: { base: 30, desc: "DB 有效购买数 +永恒次数^0.5" },
}
// 表2 第4列 TB（第2~5行，YG 2026-12-06）
const ADI_ER2_COL4 = {
	24: { base: 16, desc: "TB Startcost − Tickspeed effPcs^0.5" },
	34: { base: 20, desc: "TB 第一效果系数 +0.1×CtnB总有效购买数^0.5" },
	44: { base: 27, desc: "IU1.3/2.1/3.2 对 TB 再生效一次" },
	54: { base: 35, desc: "TB effPcs +0.5×lg(1e10+EP)" },
}
// 表2 第5列 E（第2~5行，YG 2026-12-06）
const ADI_ER2_COL5 = {
	25: { base: 19, desc: "G 第一效果指数 +0.1×lg(lg(1e10+AM))" },
	35: { base: 25, desc: "G Startcost −2×所有CD有效购买数总和" },
	45: { base: 35, desc: "G 有效数量 +lg(10+无限次数)" },
	55: { base: 48, desc: "G 第二效果底数 +0.001×EB有效数量总和^0.5" },
}
// 表2 第6列 Rep（第2~5行，YG 2026-12-06）
const ADI_ER2_COL6 = {
	26: { base: 21, desc: "复制速度 ×Tickspeed有效数量^0.75" },
	36: { base: 30, desc: "计算加成时 Rep 数量 ×(Ctn4资源连乘)^2" },
	46: { base: 50, desc: "复制能力 ^(Inf PWR 的指数)" },
	56: { base: 69, desc: "RepU 价格 ÷ EP^9" },
}
// 表2 第2~5行第1列（YG 2026-12-05）
const ADI_ER2_COL1 = {
	21: { base: 5,  desc: "Tickspeed effPcs ×1.02" },
	31: { base: 8,  desc: "连续升级所有 log10() ×1.5" },
	41: { base: 10, desc: "IDMultpP ×10" },
	51: { base: 18, desc: "EPgain ×(3+ER购买数)^2" },
}
// 表1/表2 节点数据统一查找：按 id 依次查各数据表（避免嵌套三元漏分支）
function ADI_er1Data(id) {
	return ADI_ER1_ROW1[id] || ADI_ER1_ROW2[id] || ADI_ER1_ROW3[id] || ADI_ER1_ROW4[id] || ADI_ER1_ROW5[id] || ADI_ER1_ROW6[id] || ADI_ER1_COL1[id] || undefined
}
function ADI_er2Data(id) {
	return ADI_ER2_ROW1[id] || ADI_ER2_ROW2[id] || ADI_ER2_COL3[id] || ADI_ER2_COL4[id] || ADI_ER2_COL5[id] || ADI_ER2_COL6[id] || ADI_ER2_COL1[id] || undefined
}
function ADI_erData(tableId, id) { return tableId === "ert1" ? ADI_er1Data(id) : ADI_er2Data(id) }

// 节点名 = 表号.行.列（表1 前缀 1.、表2 前缀 2.），如 1.2.3 = 表1 第2行第3列
function ADI_erNodeName(tableId, i, j) {
	return (tableId === "ert1" ? "1." : "2.") + i + "." + j
}

function ADI_erGrid(layerId) {
	const def = ADI_ER_TABLES[layerId]
	const out = { rows: def.rows.length, cols: def.cols.length }
	for (let i = 1; i <= def.rows.length; i++) {
		for (let j = 1; j <= def.cols.length; j++) {
			const who = def.rows[i - 1], what = def.cols[j - 1]
			const id = i * 10 + j
			const r1 = ADI_erData(layerId, id)
			if (r1) {
				out[id] = {
					title: ADI_erNodeName(layerId, i, j),
					description: r1.desc,
					cost() { return ADI_erCost(r1.base).add(ADI_erExtraCost()) },
					// 字段仅供引擎 canAfford 判定；实际购买走 ADI_erBuyResearch（ET 为实时导出值）
					currencyInternalName: "points",
					currencyLayer: "er",
					currencyDisplayName: "ET",
					unlocked() { return true },
					tooltip() { return "效果：" + r1.desc + "；标价 " + format(r1.base) + " ET + 递增 " + format(ADI_erExtraCost()) + " ET" },
				}
			} else {
				out[id] = {
					title: ADI_erNodeName(layerId, i, j),
					description: who + " 增强 " + what,
					cost: new Decimal("1e999"),
					canAfford: false,
					unlocked() { return true },
					tooltip() { return "效果：" + who + " 增强 " + what + "；价格与效果数值待 YG 给定" },
				}
			}
		}
	}
	return out
}

// 永恒挑战 EC 编号（YG 2026-12-05）：以表1 为基准，编号绑定内容、不随表2 转置改变。
// 先忽略「直接」行/列：第 n 列 = 2n-1、第 n 行 = 2n；直接列 = 9、直接行 = 11 最后编号。
const ADI_ER_EC_BY_NAME = {
	"AM": 1, "DS": 2, "Ctn": 3, "DB": 4, "Inf": 5, "TB": 6, "E": 7, "G": 8,
	"直接列": 9, "Rep": 10, "直接行": 11,
}
function ADI_erEcName(name, kind) {
	const key = (name === "直接") ? ("直接" + (kind === "row" ? "行" : "列")) : name
	const n = ADI_ER_EC_BY_NAME[key]
	return n === undefined ? "EC?" : "EC" + n
}

// 研究购买：ET 是实时导出值，player.er.points 记作已花费，不能走引擎原生余额扣费。
function ADI_erNodeBase(tableId, id) {
	const d = ADI_erData(tableId, id)
	return d ? d.base : undefined
}
function ADI_erNodeCost(tableId, id) {
	const base = ADI_erNodeBase(tableId, id)
	if (base === undefined) return null
	return ADI_erCost(base).add(ADI_erExtraCost())
}
function ADI_erBuyResearch(tableId, id) {
	if (typeof hasUpgrade === "function" && hasUpgrade(tableId, id)) return false
	if (!player[tableId] || !player.er) return false
	const cost = ADI_erNodeCost(tableId, id)
	if (cost === null || ADI_etAvailable().lt(cost)) return false
	player.er.points = ADI_etSpent().add(cost)
	player[tableId].upgrades.push(Number(id))
	needCanvasUpdate = true
	if (typeof ADI_erPresetSave === "function") ADI_erPresetSave()   // 买 ER 即记入当前场景预设
	return true
}

// ER 主页「重置永恒研究」按钮：清空当前场景 ER + 返还 ET + 无收益永恒重置（预设后台功能）
const ADI_ER_CLICKABLES = {
	11: {
		title: "重置永恒研究",
		display: "清空当前场景的 ER 并返还 ET<br>（相当于一次无收益永恒）",
		tooltip: "清空当前场景已购 ER 并全额返还 ET；同时执行一次 E 级重置（清 I 及以下、不给 EP、不涨永恒次数、不结算 Dlt）。其他场景的 ER 预设不受影响。",
		unlocked() { return true },
		canClick() { return true },
		onClick() { ADI_erResetPreset() },
	},
}

// ET 横幅：主页与两张表上方共用；数字放大并用 ER 层色（#d59ac4）
function ADI_erEtBanner() {
	return '<div style="text-align:center;font-size:18px;margin-bottom:8px">你当前拥有 ' +
		'<b style="color:#d59ac4;font-size:26px">' + format(ADI_etAvailable()) + '</b> 个 ET</div>'
}

// 带四边标注的研究表：左=行内容、上=列内容、右=行挑战、下=列挑战。
// 节点按钮走原生 buyUpg / hasUpgrade，保留购买能力；样式与引擎 .upg 一致。
function ADI_erTableHtml(tableId) {
	const def = ADI_ER_TABLES[tableId]
	const cellW = 180, gap = 4
	const style = "border-collapse:separate;border-spacing:" + gap + "px;margin:0 auto;"
	const corner = 'border:0;text-align:center;color:var(--muted-foreground);font-size:12px;font-weight:400;'
	const lab = 'border:0;text-align:center;font-size:12px;font-weight:500;'
	let h = ADI_erEtBanner()
	h += '<table style="' + style + '">'
	// 第一行：左上角空白 + 每列内容（上方标注）
	h += '<tr><td style="' + corner + '"></td>'
	for (const c of def.cols) h += '<td style="' + lab + '">' + c + '</td>'
	h += '<td style="' + corner + '"></td></tr>'
	// 每行：左=行内容，格子按钮，右=行挑战
	for (let i = 1; i <= def.rows.length; i++) {
		const r = def.rows[i - 1]
		h += '<tr><td style="' + lab + '">' + r + '</td>'
		for (let j = 1; j <= def.cols.length; j++) {
			const id = i * 10 + j
			const bought = typeof hasUpgrade === "function" && hasUpgrade(tableId, id)
			const upgDef = ADI_ER_TABLES[tableId].rows && layers[tableId].upgrades[id]
			const nodeCost = ADI_erNodeCost(tableId, id)
			const afford = !bought && nodeCost !== null && ADI_etAvailable().gte(nodeCost)
			// 三态走引擎原生 class：可买 can / 买不起 locked / 已买 bought（不要再用行内 opacity，避免双重变暗）
			const cls = "upg " + tableId + (bought ? " bought" : (afford ? " can" : " locked"))
			const detail = upgDef && upgDef.description ? upgDef.description : ""
			const nameLine = '<span style="font-size:12px;color:var(--muted-foreground);display:block;margin-bottom:2px">' +
				ADI_erNodeName(tableId, i, j) + '</span>'
			const price = nodeCost !== null
				? ("<br><span style=\"font-size:12px;color:var(--muted-foreground)\">标价 " + format(ADI_erCost(ADI_erNodeBase(tableId, id))) +
					" + 递增 " + format(ADI_erExtraCost()) + " ET</span>") : ""
			h += '<td style="padding:0"><button id="upgrade-' + tableId + '-' + id + '" class="' + cls +
				'" style="width:' + cellW + 'px;min-height:120px;border-radius:25%;border:2px solid;font-size:13px;line-height:1.35;padding:6px;overflow:visible;" onclick="ADI_erBuyResearch(\'' + tableId + '\',' + id + ')">' +
				nameLine + detail + price + '</button></td>'
		}
		h += '<td style="' + lab + '">' + ADI_erEcName(r, "row") + '</td></tr>'
	}
	// 最后一行：每列下方标注挑战名
	h += '<tr><td style="' + corner + '"></td>'
	for (const c of def.cols) h += '<td style="' + lab + '">' + ADI_erEcName(c, "col") + '</td>'
	h += '<td style="' + corner + '"></td></tr>'
	return h
}

// 两张表各一个嵌入层：不在树里显示，只在 ER 子页面里渲染自己的网格。
for (const tableId of ["ert1", "ert2"]) {
	const def = ADI_ER_TABLES[tableId]
	addLayer(tableId, {
		name: def.title,
		symbol: "ER" + tableId.slice(-1),
		color: "#d59ac4",
		row: 1,
		type: "none",
		layerShown() { return false },
		startData() { return { unlocked: true } },
		upgrades: ADI_erGrid(tableId),
		tabFormat: [
			["display-text", function () { return ADI_erTableHtml(tableId) }],
		],
	})
}

// ER 主页上方 4 个 ET 购买项：分别消耗 AM / IP / CP / EP
function ADI_erEtBuyables() {
	const out = {}
	for (let i = 1; i <= 4; i++) {
		const res = ADI_etResourceName(i)
		out[ADI_etBuyableId(i)] = {
			title: "ET ← " + res,
			tooltip() { return "消耗 " + res + " 购买 1 永恒定理；价格 " + format(ADI_etCost(i)) },
			cost() { return ADI_etCost(i) },
			canAfford() { return ADI_etCanBuy(i) },
			buy() { ADI_etBuy(i) },
			display() { return "永恒定理 +1\n消耗 " + res + "\n价格 " + format(ADI_etCost(i)) + " " + res },
		}
	}
	return out
}

// Dlt 六个升级：花 dt，固定价格买一次永久生效（currencyLayer=dlt / currencyInternalName=dt）
function ADI_dltUpgrades() {
	const out = {}
	for (const d of ADI_DLTU_DEFS) {
		out[d.id] = {
			title: d.title,
			description: function () { return d.desc + "<br><i>价格 " + d.cost.toString() + " dt</i>" },
			cost: d.cost,
			currencyDisplayName: "dt",   // 花 dlt 层原生资源 points(=dt)
		}
	}
	return out
}

// Dlt 三个购买项：花 dt，各自效果见 core-challenges.js（B1.1 DPgain×3^eff、B1.2 dt速率×2^eff、B1.3 星系effPcs）
function ADI_dltBuyables() {
	const out = {}
	const defs = [
		[11, "DltB1.1", "DPgain ×3^effPcs"],
		[12, "DltB1.2", "dt 生产速率 ×2^effPcs"],
		[13, "DltB1.3", "星系有效pcs +(1+0.05×effPcs)×(lg(最高dt))^0.85"],
	]
	for (const [id, title, desc] of defs) {
		out[id] = {
			title: title,
			tooltip() { return desc + "；价格 " + format(ADI_dltCost(id)) + " dt" },
			cost() { return ADI_dltCost(id) },
			canAfford() { return ADI_dltDt().gte(ADI_dltCost(id)) },
			buy() {
				const cost = ADI_dltCost(id)
				if (ADI_dltDt().lt(cost)) return
				player.dlt.points = ADI_dltDt().sub(cost)
				addBuyables("dlt", id, new Decimal(1))
				updateBuyableTemp("dlt")
			},
			// 等级 = 购买次数（整数）；有效购买数 = 真实值（可被 Nerf2.1 等削弱成小数）
			display() { return desc + "\n等级 " + formatWhole(ADI_pcs("dlt", id)) + "\n有效购买数 " + format(ADI_dltEff(id)) + "\n价格 " + format(ADI_dltCost(id)) + " dt" },
		}
	}
	return out
}

// E 右侧三层的骨架占位（YG 2026-12-02 指定）
// 三项都只搭骨架：type:"none" 自带 tooltip、NG2 显示、主页占位说明 + 说明页；公式/内容待 YG 给定。
const ADI_E_SIDE_LAYERS = [
	{ id: "er",  name: "永恒研究", symbol: "ER",  color: "#d59ac4", position: 1, text: ADI_ui_text_er },
	{ id: "ec",  name: "永恒挑战", symbol: "EC",  color: "#c99ad6", position: 2, text: ADI_ui_text_ec },
	{ id: "dlt", name: "时间膨胀", symbol: "Dlt", color: "#a89ad6", position: 3, text: ADI_ui_text_dlt },
]
for (const def of ADI_E_SIDE_LAYERS) {
	const isER = def.id === "er"
	const isEC = def.id === "ec"
	const isDlt = def.id === "dlt"
	addLayer(def.id, {
		name: def.name,
		symbol: def.symbol,
		color: def.color,
		row: 1,
		displayRow: 3,
		position: def.position,
		type: "none",
		tooltip: def.name,
		layerShown() { return ADI_ngMilestone2() },
		startData() {
			if (isER) return {
				unlocked: true,
				points: new Decimal(0),   // 已花费 ET（ET 总量实时导出 = 4 个 ET Buyable 之和）
				presets: {},              // ER 场景预设：key=none/ec1..ec11/dlt，value={t1,t2,spent}
				curScene: undefined,      // 当前场景 key（切换时自动存档/加载）
			}
			if (isDlt) return {
				unlocked: true,
				points: new Decimal(0),   // dt = Dlt 层原生资源（仅 Dlt 内累积，进出清零）
				dp: new Decimal(0),       // DP（不累积，每次结算覆盖）
				peakDt: new Decimal(0),   // 最高 dt（B1.3 用）
			}
			if (isEC) return {
				unlocked: true,
				peakA1D: new Decimal(1),   // EC1B：A1D 倍率峰值
				peakA8D: new Decimal(0),   // EC2B：A8D 数量峰值
				peakCP: new Decimal(0),    // EC3B：连续点峰值
				peakDbPcs: new Decimal(0), // EC4B：主动购买 DB 数峰值
				peakTbPcs: new Decimal(0), // EC6B：主动购买 TB 数峰值
				peakGPcs: new Decimal(0),  // EC8B：主动购买 G 数峰值
				peakIP: new Decimal(0),    // EC5B：IP 峰值
				peakTsMult: new Decimal(1),// EC7B：Tickspeed 最终倍率峰值
				peakEffPcs: {},            // EC9B：每维最高 effPcs（key = layer_id）
				peakRepEff: {},            // EC10B：RepU 每维最高 effPcs
				peakDimMult: {},           // EC11B：每维最高倍率（削弱后实际值）
			}
			return { unlocked: true }
		},
		// EC 每 tick：峰值追踪（EC1 取 A1D 倍率、EC2 取 A8D 数量）+ EC2C 强制献祭
		update(diff) {
			if (isER) ADI_erPresetSync()   // 场景切换：自动存档旧场景 / 加载新场景 ER 预设
			if (isEC) {
				ADI_ecTrackPeak()
				ADI_ec2ForceSacrifice()
			}
			if (isDlt) ADI_dltTick(diff)
		},
		upgrades: undefined,
		upgrades: isDlt ? ADI_dltUpgrades() : undefined,
		buyables: isER ? ADI_erEtBuyables() : isDlt ? ADI_dltBuyables() : undefined,
		clickables: isER ? ADI_ER_CLICKABLES : undefined,
		challenges: isEC ? ADI_EC_CHALLENGES : isDlt ? ADI_DLT_CHALLENGES : undefined,
		tabFormat: isER ? {
			"主页": {
				style: {
					"max-height": "calc(100vh - 150px)",
					"overflow-x": "auto",
					"overflow-y": "auto",
					"-webkit-overflow-scrolling": "touch",
					"overscroll-behavior": "contain",
					"padding-right": "6px",
				},
				content: [
					["display-text", function () {
						return '<div class="side-note">永恒研究（ER）<br>' + ADI_erEtBanner() +
							'每个研究 = 所在行内容增强所在列内容<br>' +
							'左=行内容　上=列内容　右=行挑战　下=列挑战<br>' +
							'两张研究表在上方子页面；表2 为表1 的转置</div>'
					}],
					"blank",
					["row", [1, 2, 3, 4].map(function (i) { return ["buyable", 10 + i] })],
					"blank",
					["clickable", 11],
				],
			},
			"永恒研究表1": { embedLayer: "ert1" },
			"永恒研究表2": { embedLayer: "ert2" },
			"说明": {
				content: [["display-text", function () { return def.text() }]],
			},
		} : isDlt ? {
			"主页": {
				content: [
					["display-text", function () {
						return '<div class="side-note">时间膨胀（Dlt）：DP <b>' + format(ADI_dltPoints()) + '</b>' +
							(ADI_inDlt() ? '　<b style="color:#a89ad6">膨胀中</b>' : '　（未进入）') +
							'<br>dt <b>' + format(ADI_dltDt()) + '</b>　+ ' + format(ADI_dltDtRate()) + '/s　峰值 ' + format(ADI_dltPeakDt()) +
							'<br>—— 挑战卡说明（点下方卡片进入/退出，可随时退出）——' +
							'<br>限制：所有维度倍率/Tickspeed、IP/CP/EP gain 从 10^x 变 10^(x^0.8)' +
							'<br>目标：进入膨胀（可随时退出）' +
							'<br>结算：DP = 5^((lg EPgain)/20)，不累积，每次永恒重置覆盖</div>'
					}],
					"blank",
					"challenges",
					"blank",
					["row", [11, 12, 13].map(function (i) { return ["buyable", i] })],
					"blank",
					["row", [11, 12, 13].map(function (i) { return ["upgrade", i] })],
					["row", [21, 22, 23].map(function (i) { return ["upgrade", i] })],
				],
			},
			"说明": {
				content: [["display-text", function () { return def.text() }]],
			},
		} : isEC ? {
			"主页": {
				content: [
					["display-text", function () {
						return '<div class="side-note">永恒挑战（EC）：已完成 <b>' + ADI_ecDoneCount() + ' / 11</b>' +
							(player.ec && player.ec.activeChallenge ? '　当前：EC' + ADI_ecNum(player.ec.activeChallenge) : '') +
							'<br>挑战内最高 A1D 倍率：' + format(ADI_ec1Peak()) + '</div>'
					}],
					"blank",
					"challenges",
				],
			},
			"说明": {
				content: [["display-text", function () { return def.text() }]],
			},
		} : {
			"主页": {
				content: [["display-text", function () {
					return '<div class="side-note">' + def.name + '（' + def.symbol + '）<br>内容待定，由 YG 后续给定。</div>'
				}]],
			},
			"说明": {
				content: [["display-text", function () { return def.text() }]],
			},
		},
	})
}
