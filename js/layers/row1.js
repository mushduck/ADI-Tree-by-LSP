/* row1.js —— 树第 1 行：反物质 AM `a` / 挑战 C `ch`（displayRow 0）
 * 反物质 = player.points；A1D 产 AM、A(n)D→A(n−1)D、全乘 Tkspd；公式见 core-a.js。
 * type:"none" 层节点必须自带 tooltip（否则显示「0 undefined」）。
 */

// 维度按钮：id = 11/12/13/14（第 1 行）+ 21/22/23/24（第 2 行）
const ADI_DIM_BUYABLES = {}
for (let i = 1; i <= 8; i++) {
	const dim = i
	const id = i <= 4 ? 10 + i : 20 + (i - 4)
	ADI_DIM_BUYABLES[id] = {
		title: "第" + dim + "反物质维度",
		tooltip: function () {
			return "有效购买数：" + format(ADI_effPcs("a", id))
		},
		cost: function () { return ADI_dimCost(dim) },
		canAfford: function () { return ADI_canBuyDim(dim) },
		buy: function () { ADI_buyDim(dim) },
		buyMax: function () { ADI_buyMaxDim(dim) },
		display: function () {
			const cost = ADI_displayDimCost(dim)
			return "数量 " + format(ADI_dimAmt(dim)) +
				"\n倍率 ×" + format(ADI_dimMult(dim)) +
				"\n产量 " + format(ADI_dimProd(dim)) + "/s" +
				"\n价格 " + (cost === null ? "待定" : format(cost)) + (ADI_amFreeBuy() ? "（下一级价格，免费）" : "")
		},
	}
}

// 反物质 / Antimatter / AM
addLayer("a", {
	name: "反物质",
	symbol: "AM",
	color: "#8fd97a",   // 浅绿
	row: 0,
	displayRow: 0,
	position: 0,
	// 树连线（引擎 canvas 按 tmp[layer].branches 画直线，纯视觉）
	// YG：NG1 时 AM 仍直连 I；NG2 达成、Ctn 层显示后才改为 AM→Ctn→I
	branches() { return ADI_ngMilestone2() ? ["ch", "ctn"] : ["ch", "inf"] },
	type: "none",
	tooltip: "反物质",

	layerShown() { return true },

	// 快捷键：M = 一键买满（引擎原生 hotkeys，按键处理在 js/utils.js 的 document.onkeydown）
	// 说明文字会出现在「信息 → 快捷键」里；在输入框打字时引擎会自动屏蔽
	hotkeys: [
		{
			key: "m",
			description: "M：一键买满（所有维度 + Tickspeed）",
			onPress() { ADI_buyMaxAll() },
		},
	],

	// 里程碑：反物质超过无限门槛后 AD / Tickspeed 免费购买（数值判定，与 ADI_amFreeBuy 同源；永久不倒退）
	milestones: {
		11: {
			requirementDescription: "反物质 > 1.79e308",
			effectDescription: "购买 A1D–A8D / Tickspeed 不再消耗反物质",
			done() { return ADI_amFreeBuy() },
		},
	},

	startData() {
		// 生产累积存 prod1…prod8；数量不单独存（= 有效购买数 + 生产累积，见 core.js 的 ADI_dimAmt）
		// dsMult = 上一次维度献祭拿到的倍率（初值 1 = 未献祭；0 会让 A8D 停产，见 core.js 注释）
		// dsCount = 献祭次数（YG 2026-12-02：只在 IC2C 的自动献祭间隔 0.2×max(1,dsCount) 有用，无其它玩法用途）
		const d = { unlocked: true, dsMult: new Decimal(1), dsCount: new Decimal(0),
			infTimer: 0, lastBuy: 0, autoTimer: 0, peakDimBoost: new Decimal(0),   // C3B/C3C/C13B/自动购买用
			prod0: new Decimal(1) }   // A0D 数量（PU1.1 解锁后 ≥1；没有 buyable，靠自产增长）
		for (let i = 1; i <= 8; i++) d["prod" + i] = new Decimal(0)
		return d
	},

	// 维度链生产：A2D→A1D … A8D→A7D（A1D 产反物质走 getPointGen）
	update(diff) {
		ADI_trackMaxPoints()     // 历史最高反物质（PU1.2 与统计页用；先记，避免把保底补的钱算进历史）
		ADI_checkLatchMilestones()   // 里程碑锁存（AM/IP 免费、DB 保留 G）的唯一写入口
		ADI_checkAutoUnlocks()       // 挑战已完成但还没登记的自动化开关补登记
		ADI_antiStall()          // 保底：没有 A1D 又买不起 A1D 时把反物质补到 1 个 A1D 的价
		ADI_a0Produce(diff)      // A0D 自产：数量 += 数量^0.5 × A0D倍率（PU1.1 解锁后；不吃 Tickspeed）
		ADI_produceDims(diff)
		player.a.infTimer = (player.a.infTimer || 0) + diff   // 本次无限经过秒数（C3B）
		ADI_repTick(diff)        // 复制品 tick：每 interval 秒数量 × 复制能力（在 AM 层 update 驱动）
		ADI_autoTick(diff)       // 自动购买：维度每帧买满 / 重置类每 0.05s 按 G>TB>DB 买满
	},

	buyables: Object.assign(ADI_DIM_BUYABLES, {
		// 计数频率：买等级，效果乘在 8 个维度的产量上
		31: {
			title: "Tickspeed 计数频率",
			// 单独一行放在所有维度上方，所以加宽（引擎会用这里的 style 覆盖按钮宽度）
			style: { width: "330px" },
			tooltip: function () {
				return "有效购买数：" + format(ADI_tsEffPcs())
			},
			cost: function () { return ADI_tsCost() },
			canAfford: function () { return ADI_canBuyTs() },
			buy: function () { ADI_buyTs() },
			buyMax: function () { ADI_buyMaxTs() },
			display: function () {
				// YG 2026-12-07：等级/购买数行由 temp.js 统一去掉，只留「有效购买数」（直接购买 effPcs，统一追加）
				return "每个有效购买数 ×" + format(ADI_tsUpgEffect()) +
					"\n当前计数频率 ×" + format(ADI_tsMult()) +
					"\n价格 " + format(ADI_displayTsCost()) + (ADI_amFreeBuy() ? "（下一级价格，免费）" : "")
			},
		},
		// 维度提升：买一次就重置所有维度 / Tkspd / 反物质 / DSMult，换来 DBMult（乘在所有维度倍率上）
		32: {
			title: "维度提升",
			tooltip: function () { return "重置DS及之前内容，给所有维度倍率。<br>有效购买数：" + format(ADI_effPcs("a", 32)) },
			cost: function () { return ADI_dbCost() },
			canAfford: function () { return ADI_canBuyDB() },
			buy: function () { ADI_buyDB() },
			display: function () {
				return "等级 " + formatWhole(ADI_pcs("a", 32)) +
					"\n有效购买数 " + format(ADI_effPcs("a", 32)) +
					"\n当前：×" + format(ADI_dbDimMult()) +
					"\n花费 " + format(ADI_dbCost()) + " A8D"
			},
		},
		// 计数频率强化（TB）：NG1 解锁；花 A8D；重置 DB 及 DB 之前的一切；效果加在 Tkspd 有效数量上
		// 页面位置排在 DB(32) 与星系(33) 之间，所以 id 用 34
		34: {
			title: "TB 计数频率强化",
			unlocked: function () { return ADI_ngMilestone1() },
			tooltip: function () { return "重置DB及之前内容，获得免费Tickspeed。<br>有效购买数：" + format(ADI_effPcs("a", 34)) },
			cost: function () { return ADI_tbCost() },
			canAfford: function () { return ADI_canBuyTB() },
			buy: function () { ADI_buyTB() },
			display: function () {
				return "等级 " + formatWhole(ADI_pcs("a", 34)) +
					"\n有效购买数 " + format(ADI_effPcs("a", 34)) +
					"\n总效果 +" + format(ADI_tbEffect()) + " Tkspd有效数" +
					"\n花费 " + format(ADI_tbCost()) + " A8D"
			},
		},
		// 星系：买一次重置维度 / Tkspd / DS / DB / TB（反物质保留），提升 Tkspd 的底数
		33: {
			title: "G 星系",
			tooltip: function () { return "重置本层级所有内容，加强每个Tickspeed升级的效果<br>有效购买数：" + format(ADI_effPcs("a", 33)) },
			cost: function () { return ADI_gCost() },
			canAfford: function () { return ADI_canBuyG() },
			buy: function () { ADI_buyG() },
			display: function () {
				return "等级 " + formatWhole(ADI_pcs("a", 33)) +
					"\n有效购买数 " + format(ADI_effPcs("a", 33)) +
					"\n花费 " + format(ADI_gCost()) + " A8D" 
			},
		},
	}),

	// 维度献祭（DS）：清 A1D–A7D 生产累积，换 A8D 倍率（公式见 core.js 的 ADI_dsMultGain）
	// 文案只显示「本次倍率 / 当前倍率」；条件不满足时按钮直接不可点（引擎自动置灰）
	clickables: {
		// 一键买满：用引擎 buyMaxBuyable 把所有维度 + Tkspd 买到买不起为止
		12: {
			title: "一键买满",
			tooltip: function () {
				return "把所有反物质维度和 Tickspeed 一键买到买不起为止<br>"
			},
			display: function () {
				return "维度 + Tkspd\n买到买不起"
			},
			canClick: function () { return ADI_canBuyMaxAny() },
			onClick: function () { ADI_buyMaxAll() },
		},
		11: {
			title: "维度献祭 DS",
			tooltip: function () { return "A1D到A7D的生产清空。" },
			display: function () {
				return "本次 ×" + format(ADI_dsMultGain()) +
					"\n当前 ×" + format(ADI_dsMult())
			},
			canClick: function () { return ADI_canSacrifice() },
			onClick: function () { ADI_doSacrifice() },
		},
	},

	tabFormat: {
		"主页": {
			content: [
				["display-text", function () {
					const color = layers.a.color   // 本层级颜色（#8fd97a 浅绿）
					return '<div class="side-note">' +
						"你拥有 <b style=\"color:" + color + ";font-size:1.6em\">" + format(player.points) + "</b> 反物质<br>" +
						"QQ: 226885014<br>" +
						"每秒产量：" + format(getPointGen()) + " / 秒" +
						// 只有开了测试倍速才显示，平时不占地方
						(ADI_devSpeed() !== 1 ? "<br><b>测试倍速：×" + format(ADI_devSpeed()) + "</b>" : "") +
						"</div>"
				}],
				"blank",
				// A0D 显示块（PU1.1 解锁后显示数量/倍率）在左，Tickspeed 按钮居中，右侧一键买满
				["row", [
				["display-text", function () {
					if (!ADI_a0Unlocked()) return ''
					return '<div class="side-note" style="width:120px;text-align:center">' +
							"<b>A0D 第零维度</b><br>" +
							"数量 " + format(ADI_a0Amt()) + "<br>" +
							"倍率 ×" + format(ADI_a0Mult()) + "<br>" +
							"<i>自产，不吃 Ts</i></div>"
					}],
					["buyable", 31],
					["clickable", 12],
				]],
				["blank", 14],
				// 8 个维度：4 列 × 2 行
				["row", [["buyable", 11], ["buyable", 12], ["buyable", 13], ["buyable", 14]]],
				["row", [["buyable", 21], ["buyable", 22], ["buyable", 23], ["buyable", 24]]],
				// 与维度隔开：DS / DB / TB / 星系 四个重置项单独一行（TB 夹在 DB 与星系之间）
				["blank", 26],
				["row", [["clickable", 11], ["buyable", 32], ["buyable", 34], ["buyable", 33]]],
				"blank",
				"milestones",
			],
		},
		"说明": {
			content: [
				["display-text", function () { return ADI_ui_text_a() }],
			],
		},
	},
})

// 挑战 / Challenge / C
addLayer("ch", {
	name: "挑战",
	symbol: "C",
	color: "#b8e8a6",   // 比 AM 更浅的绿（YG 指定）
	row: 0,
	displayRow: 0,
	position: 1,
	type: "none",
	tooltip: "挑战",

	layerShown() { return true },

	startData() {
		return { unlocked: true }
	},

	challenges: ADI_CHALLENGES,

	tabFormat: {
		"主页": {
			content: [
				["display-text", function () {
					return '<div class="side-note">已完成 <b>' + ADI_normalDone() + ' / 18</b>（普通 13 + CC 5，每个 CC 算 1）' +
						(player.ch.activeChallenge ? '　当前：c' + ADI_chNum(player.ch.activeChallenge) : '') +
						'</div>'
				}],
				"blank",
				"challenges",
			],
		},
		"说明": {
			content: [
				["display-text", function () { return ADI_ui_text_ch() }],
			],
		},
	},
})
