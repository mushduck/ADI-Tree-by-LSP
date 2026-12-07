/* ui-text.js —— 各层「说明」页公式文字（modFiles 第 2 项，层定义 tabFormat 引用）
 * 函数名 ADI_ui_text_<层id>() → HTML 串；外层包 <div class="side-note">（防 flex 列撑开裁字）。
 * 写法：一条一行 `机制名 = 公式`，只放公式 / 数值 / 条件，不写解释性说明（为什么、会怎样、注意事项）。
 * 口径细则见 docs-ai/GAME-MECHANICS.md §1。下面 9 个说明页统一用 ADI_NOTE_PRE_STYLE。
 */
const ADI_NOTE_PRE_STYLE = "white-space:pre-wrap;overflow-wrap:break-word;text-align:left;font-family:Consolas,Monaco,monospace;font-size:15px;line-height:1.45;margin:0;padding:0;";

function ADI_ui_text_stat() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"只有和PU相关的量永远不会重置",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_auto() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"QoL（Quality of Life）：",
			"QoL 解锁后永不重置。",
			"",
			"执行频率：",
			"　维度 / Tkspd：每帧买满",
			"　重置类 / DS / ID：每 0.05 秒一轮；单轮每种上限 1000 次",
			"　DB / TB / G 顺序：G > TB > DB",
			"",
			"Continuum：effPcs = max(已购, 当前反物质反解 pcs)",
			"　价格与购买仍按整数 pcs；A0D 不受影响",
			"CC2B / CC3B / CC4B / CC5B：DB 不重置 / TB 不重置 / G 不重置 / 自动 IPB",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_ng() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"新游戏（NG）：",
			"重置要求：购买当前所有PU",
			"",
			"当前解锁新内容：",
			"计数频率提升（TB）",
			"无限层级（I）",
			"复制品（Rep）",
			"无限挑战（IC）",
			"",
			"当前Nerf：",
			"Nerf1.1：AD Basecost × (5 × 2^序号)^(NG点)",
			"　　　　  Ts Basecost × 3^(NG点)",
			"　　 序号 = 维度序号（A1D = 1 … A8D = 8）",
			"Nerf1.2：IP gain = 10^(log10(当前反物质) ÷ (300 + 20 × NG点^2))",
			"Nerf1.3：星系 costPcs ×1.11（仅 NG1）",
			"Nerf2.1（2 NG 点解锁）：Nerf1.3 失效",
			"　所有 buyable 的 effpcs ÷ (1 + 0.025 × NG点)",
			"　所有 buyable 的 costPcs × (1 + 0.025 × NG点)",
			"Nerf2.2（2 NG 点解锁）：AD/ID/CD/TD/Tickspeed 的",
			"　Startcost' = (Startcost × 5)^1.25",
			"　Basecost' = (Basecost × 49)^1.1",
			"Nerf2.3（2 NG 点解锁）：AD / Tickspeed / A0D 最终倍率 ^(1/(1+0.04×NG点))",
			"Nerf2.4（2 NG 点解锁）：所有 ID 的 MultpP ÷2.5",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_pu() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"永久升级（PU）：",
			"PU0.1 维度自强：效果 = (1 + 0.25 × 自己的effpcs)^2 × (1 + 0.1 × 同种维度effpcs总和)",
			"　对 A0D–A8D 与 I1D–I8D 分别生效",
			"PU0.2 历史之力：效果 = (log10(maxPoints))^0.75",
			"PU1.1 第零维度：解锁 A0D",
			"　产量 = A0D数量^0.5 × A0D倍率；Tickspeed × A0D数量",
			"　A0D倍率 = (DBMult × C2B × C3B × C7B × Power × PU0.1全体项 × PU0.2 × IU1.1 × IU2.3)^0.5",
			"　　^ IC4B（^1.05）",
			"PU1.2：Tickspeed MultpP +0.01×PU数量，价格 1e320IP",
			"PU2.1　星系effpcs + log10(Replicanti)/300，价格 1.79e308 Replicanti",
			"PU2.2　按AM额外获得 I1D–I3D（原价格^20）",
			"　　　 / T1D–T3D（原价格^5000）的effpcs的2%，价格 1.79e308 EP",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_ctn() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"连续（Ctn）：",
			"连续点数 CP = (A8D effPcs^[CU5.1后0.65]) ^ (A8D effPcs^[CU5.1后0.65])",
			"　× (1+0.2×连续次数)^4 [CU1.1] × 1.2^(5个CBuyable的effPcs和) [CU1.2] × EU1.1",
			"重置条件：A8D effPcs > 1",
			"重置链：AD/Tkspd — DS — Ctn — DB — TB — G — I",
			"　Ctn 重置只清 DS 及之前，保留 DB/TB/G 与 Ctn 自身的 CP/CD/资源/升级",
			"　DB/TB/G/I 重置按保留级别判定是否清 Ctn；NG2 前本层隐藏",
			"保留级别：100 CP → TB；1e10 CP → G；初始 Ctn",
			"",
			"连续次数（初值 1）：连续重置获得 1×[CU2.1: A8D effPcs^0.75]；保留级别 Ctn(2)",
			"Ctn 购买项 / 升级（组1 消耗 CP / 组2 Continum / 组3 Square / 组4 exponent / 组5 circle）：",
			"　CtnB1.1 效果：所有CD MultpP +0.25×effPcs^0.5；价格：100^(costPcs^1.25) CP",
			"　CtnB2.1 效果：ADMult×(lg(20+Continum))^effPcs；价格：10^costPcs × 5^((costPcs/4)²) Continum",
			"　CtnB3.1 效果：TsMultpP +0.008effPcs；价格：125^(costPcs^1.25) Square",
			"　CtnB4.1 效果：所有CD倍率=[lg(100+CP)×∏lg(100+resi)]^(0.5effPcs)；价格：1e4^costPcs × 343^(costPcs^1.5) exponent",
			"　CtnB5.1 效果：IPgain×circle^(0.25×effPcs^0.5)；价格：125^costPcs × 36^(costPcs^1.5) circle",
			"　CU1.1 CP×(1+0.2×次数)^4（100 CP）；CU1.2 CP×1.2^(ΣCBuyable effPcs + ΣCD effPcs)（1e6 CP）",
			"　CU2.1 次数×A8D effPcs^0.75（100 Continum）；CU2.2 TB效果2系数+3（1e24 Continum）",
			"　CU3.1 TsBase÷9（141 Square）；CU3.2 IDMult×TsEffPcs^(0.5+0.02星系)（1.414e21 Square）",
			"　CU4.1 ADcost^0.98（271 exponent）；CU4.2 复制能力+0.03×(lg(100+Exponent))^0.75（2.718e28 exponent）",
			"　CU5.1 CP公式A8D指数0.5→0.65（底数与指数都加，314 circle）；CU5.2 星系效果2底数+0.005（3.14e31 circle）",
			"",
			"连续维度 CD1–CD4（buyable，互相独立，都花 CP 买）：",
			"CD1 虚数 i：MultpP 1.25 / Start 1 / Base 25 / Scale 5 → Continum",
			"CD2 根号 2：MultpP √2 / Start 128 / Base 300 / Scale 9 → Square",
			"CD3 自然对数 e：MultpP e / Start 5000 / Base 2560 / Scale 36 → exponent",
			"CD4 圆周率 π：MultpP π / Start 2e5 / Base 2e5 / Scale 100 → circle",
			"CDcost = Startcost × Basecost^costPcs × Basescale^((costPcs/7)^2)",
			"CD效果 = (MultpP + CtnB1.1加值)^effPcs × CtnB4.1倍率 × EU1.1倍率；产量 = amt × 效果（amt = effPcs）",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_cc() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"连续挑战（CC）：保留级别 = 无限层级(6)；进出重置级别 = 星系(5)",
			"目标均为 A8D 数量；挑战中进行无限重置不获得 IP",
			"",
			"CC1：A1D–A8D 效果购买数 ^0.6；目标 2 个 A8D",
			"　奖励：解锁 AD/Ts 的 Continuum；AD 按前维数量得额外 effPcs（价格同 AM，此方式 costPcs×5）",
			"CC2：DB 只加成 DS；目标 8 个 A8D",
			"　奖励：QoL「DB 不重置」开关；每个 DB 的基础倍率 +1",
			"CC3：Tickspeed 效果数量 ÷5；目标 15 个 A8D",
			"　奖励：QoL「TB 不重置」开关；TB 第二效果指数 +0.05",
			"CC4：星系有效数量 ×lg(10+CP) 后 ^0.25；目标 70 个 A8D",
			"　奖励：QoL「G 不重置」开关；Ctn 保留级别提高到 I(6)",
			"　连续维度产量 ×Tickspeed效果数量^(1+星系×0.025)",
			"CC5：计算加成时的复制品数量 ^0.2；IPB 与 ID 效果数量 ×0.25；目标 500 个 A8D",
			"　奖励：自动购买 IPB 和复制品升级；ID Basecost^0.9",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_e() {
	return '<div class="side-note"><pre>' +
		[
			"永恒（Eternity / E）：",
			"资源：永恒点 EP；时间碎片（TD 产出）",
			"EP gain = 9^(lg(IP)/300) × EU1.2 × EB1.1；门槛 IP ≥ 1e308",
			"重置级别 / 保留级别：7（高于 I=6）；NG2 后显示",
			"永恒次数（初值 0）：每次 E 重置 +1；保留级别 E(7)",
			"时间碎片：Tickspeed 效果 pcs + 7×(lg(10+碎片))^0.85",
			"时间维度 TD1–TD8：链式生产 TD8→…→TD1→碎片；价格 = Start×Base^pcs×Scale^((pcs/7)^2) EP（NG2 起 Start/Base 吃 Nerf2.2）",
			"　TD 倍率 = MultpP^effPcs × EU2.2（指数只算主动购买的有效数，链式产出不进指数；0 个时倍率=1）；产量 = 含链式产出的数量×倍率",
			"　T1D 10/5/2/M3　T2D 32/16/5/M4　T3D 500/125/20/M5　T4D 1e4/2.7e3/128/M6",
			"　T5D 1e7/1e4/1000/M7　T6D 1e12/1e10/1e5/M8　T7D 1e25/1e15/1e7/M9　T8D 1e50/1e20/1e10/M10",
			"EU1.1 CD倍率/ID倍率/CP/IP×lg(100+当前EP)^2（2EP）；EU1.2 EPgain×(1+永恒次数)^2（8EP）",
			"EU1.3 可用IP买A8D，pcs倍率1（1e14EP）；EU2.1 次数获取×lg(100+无限次数)（32768EP）",
			"EU2.2 TD倍率×游玩时间(h)×永恒次数（1e8EP）；EU2.3 Inf Buyable pcs+(lg(100+EP))^0.75（1e25EP）",
			"EBuyable1.1 EPgain×3^(effPcs^0.9)，花EP 32^costPcs",
			"EBuyable1.2 IPB1.3底数+0.05×effPcs^0.5，花EP 10^(costPcs²)",
			"EBuyable1.3 Time Shards效果系数×(1+0.05×effPcs)，花EP 10^(3×costPcs+2^(costPcs/10))",
			"ER 主页 ET 四种购买项；两张永恒研究表在子页面（表2 为表1 转置）",
		].join("\n") + '</pre></div>'
}

function ADI_ui_text_er() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"永恒研究（ER）：两张表在子页面；每个研究 = 所在行内容增强所在列内容",
			"表1 行：直接/DS/DB/TB/G/Rep，列：直接/AM/Ctn/Inf/E；表2 为表1 转置",
			"标注：左=行内容，上=列内容，右=行挑战，下=列挑战；EC 编号绑定内容，不随转置改变",
			"EC：AM1/DS2/Ctn3/DB4/Inf5/TB6/E7/G8/直接列9/Rep10/直接行11",
			"研究价格 = 基础价 + 已购ER数×(0.5 + 0.02×已购ER数)，花 ET（已购数=表1+表2 合计）",
			"表1 第1行：1.1 基础价1 T1D effPcs+(lg(10+DSMult))^0.1；1.2 基础价4 A8D effPcs×1.02",
			"1.3 基础价6 CD MultpP×2；1.4 基础价9 IPgain×EP；1.5 基础价13 EPgain×lg(10+IP)",
			"表2 第1行：1.1 价2 无限次数在所有效果公式中按^3；1.2 价5 DSMult^1.15；1.3 价8 DBMult^1.1",
			"1.4 价11 TB系数+0.5/+1；1.5 价14 G Basecost−0.5；1.6 价16 复制速度×8",
			"递增项 = 已购ER数×(0.5+0.02×已购ER数)，标价不含递增；购买时两笔合计从 ET 扣",
			"主页「重置永恒研究」按钮：清空当前场景 ER 并返还 ET，同时执行一次无收益永恒（清 I 及以下，不给 EP / 不涨次数）",
			"永恒时：ER 恢复到基础预设（不随永恒清空），时间碎片清零",
			"永恒定理（ET）：在主页通过下方 4 种购买项获得",
			"ET←AM：1e((25600+1600×costPcs)×costPcs)；ET←IP：1e((80+4×costPcs)×costPcs)",
			"ET←CP：1e((32+costPcs)×costPcs)；ET←EP：(4+costPcs)^(costPcs^1.5)",
		].join("\n") + '</pre></div>'
}

function ADI_ui_text_ec() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"永恒挑战（EC）：EC1–EC11；编号绑定 ER 表1 内容、不随表2 转置改变",
			"　AM=EC1、DS=EC2、Ctn=EC3、DB=EC4、Inf=EC5、TB=EC6、E=EC7、G=EC8、直接列=EC9、Rep=EC10、直接行=EC11",
			"　保留级别 = E（永恒）：E 重置同级保留，只有 NG 清；进出 EC 按 E 级重置 I 及以下",
			"",
			"EC1C：ADMultpP 底数 ^0.1；每个 Tickspeed 每级倍率（底数）^0.1",
			"EC1B：所有 AD 的 MultpP 底数 ×(lg(挑战内最高 A1D 倍率))^0.2（永久；A0D 无 MultpP 不参与）",
			"　峰值只在 EC1 内进行中记录，存 player.ec.peakA1D",
			"EC2C：强制每 tick 献祭 DS（可献祭就献祭）；DSMult^0.25；所有来源于 DSMult 的效果反转：",
			"　乘→除、加→减、乘方^x→^(1/x)（含 A8D 自身 ×DSMult→÷DSMult、ER1.1/ER2.x 各使用点）",
			"　不包括对 DSMult 自身的加强（ER2.1.2 的 ^1.15、表2第2行的 ×各因子不反转）",
			"EC2B：DSMult^(1+0.003×挑战内最高 A8D 数量^0.5)（永久；存 player.ec.peakA8D）",
			"EC3C：连续层 5 种资源（CP + res1–4）计算加成时 ^0.05；连续点 = root^(root×0.75)",
			"EC3B：连续维度 Mult ×(挑战中最高连续点)^0.1",
			"EC4C：DB Basescale×20 且价格×3；EC4B：DB 有效购买数 +挑战内来源于玩家购买的最高有效购买数×0.1",
			"EC6C：TB Basescale×10 且价格×3；EC6B：TB 有效购买数 +挑战内来源于玩家购买的最高有效购买数×0.1",
			"EC8C：G Basescale×5 且价格×3；EC8B：G 有效购买数 +挑战内来源于玩家购买的最高有效购买数×0.1",
			"　（EC4/6/8B 的峰值 = 挑战内来源于玩家购买的有效购买数，即购买数 pcs；不含 IU/ER/星系等外部加成）",
			"EC5C：最终 IDMult^0.25；IPB1.1–1.4 的 effPcs ×0.25",
			"EC5B：ID 和 IPB effPcs +0.15×(lg(挑战内最高IP))^0.5",
			"EC7C：TDMult^0.1",
			"EC7B：TDMult ×8^((lg(挑战内最高Tickspeed 最终倍率))^0.5/100)",
			"EC9C：A/I/T 各第6–8维倍率=1（CD 仅4维不参与）",
			"EC9B：四类维度每维 effPcs + 该维挑战内最高 effPcs×0.01",
			"EC10C：RepU 价格 pcs×3 且价格^2；复制速度^0.75（间隔^(4/3)）、复制能力^0.75",
			"EC10B：RepU 每维 effPcs + 该维挑战内最高 effPcs×0.1",
			"EC11C：所有维度倍率 = min(原倍率, (lg原倍率)^5 × 原倍率^0.05)",
			"EC11B：每维倍率 ×(该维挑战内最高倍率)^0.2（削弱后实际值）",
			"",
			"—— 峰值（历史最高，进出挑战 / 重开一轮都不清零）——",
		].concat(ADI_ecPeakLines()).join("\n") + '</pre></div>'
}

// EC 说明页的峰值清单：EC1–EC8 是单个数字；EC9/10/11 是「每维各自」，这里只报记录条数与最大的一条。
function ADI_ecPeakLines() {
	const pick = function (k, d) {
		return (typeof player !== "undefined" && player.ec && player.ec[k] !== undefined)
			? new Decimal(player.ec[k]) : new Decimal(d)
	}
	const rows = [
		"EC1 A1D 倍率峰值：" + format(pick("peakA1D", 1)),
		"EC2 A8D 数量峰值：" + format(pick("peakA8D", 0)),
		"EC3 连续点峰值：" + format(pick("peakCP", 0)),
		"EC4 DB 购买数峰值：" + format(pick("peakDbPcs", 0)),
		"EC5 IP 峰值：" + format(pick("peakIP", 0)),
		"EC6 TB 购买数峰值：" + format(pick("peakTbPcs", 0)),
		"EC7 Tickspeed 最终倍率峰值：" + format(pick("peakTsMult", 1)),
		"EC8 G 购买数峰值：" + format(pick("peakGPcs", 0)),
	]
	const dump = function (store, label) {
		const o = (typeof player !== "undefined" && player.ec && player.ec[store]) ? player.ec[store] : {}
		const keys = Object.keys(o)
		let best = null
		for (const k of keys) {
			const v = new Decimal(o[k])
			if (best === null || v.gt(best.v)) best = { k: k, v: v }
		}
		return label + "：" + keys.length + " 项已记录" + (best ? "（最高 " + best.k + " = " + format(best.v) + "）" : "")
	}
	rows.push(dump("peakEffPcs", "EC9B 每维 effPcs 峰值"))
	rows.push(dump("peakRepEff", "EC10B RepU effPcs 峰值"))
	rows.push(dump("peakDimMult", "EC11B 每维倍率峰值"))
	return rows
}

function ADI_ui_text_dlt() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"时间膨胀（Dlt）：挑战式开关（主页点卡片进入/退出；NG2 显示）",
			"进入/退出均按 E 级重置 I 及以下（与 EC 同级）",
			"膨胀中：所有维度倍率（A/ID/TD/CD+A0D）、Tickspeed、IP/CP/EP gain",
			"　由 10^x 变 10^(x^0.8)，即 v → 10^((lg v)^0.8)",
			"DP = 5^((lg EPgain)/20)；不累积——在 Dlt 内每次永恒重置覆盖 player.dlt.dp",
			"　退出 Dlt 后 DP 保留；指数削弱只在进行中生效",
			"dt（dilated time）：Dlt 内每秒 += DP×2^(B1.2 effPcs)×U1.3；dt 为 player.dlt.points，峰值存 player.dlt.peakDt",
			"DltB1.1：DPgain ×3^effPcs，cost=(25+costPcs)^pcs",
			"DltB1.2：dt 生产 ×2^effPcs，cost=(10+costPcs)^pcs",
			"DltB1.3：星系有效pcs +(1+0.05×effPcs)×(lg(最高dt))^0.85，cost=10^(costPcs^1.5)",
			"Dlt 重置/保留级别同 E；进出 Dlt 只清 dt，峰值 dt 保留（历史最高）→ B1.3 与 U1.2 永久生效；DP/DltB/DltU 保留",
			"DltU1.1：ADMult ×dt^600（Dlt 内 dt^4000），1000dt",
			"DltU1.2：ET（ER 永恒定理）总数 +lg(峰值dt)，1e6dt",
			"DltU1.3：dt 生产 ×TD 总有效购买数，1e8dt",
			"DltU2.1：Dlt 内 AD(含A0D)与 Tickspeed ^1.1，1e13dt",
			"DltU2.2：IPgain ×dt^50（Dlt 内 dt^200），1e19dt",
			"DltU2.3：DB/TB/G Basescale ×0.9，1e28dt",
		].join("\n") + '</pre></div>'
}

function ADI_ui_text_a() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
		"反物质（AM）：",
		"ADMult = A0D~A8D 倍率；A1D–A8D = MultpP^effPcs；A0D = 专属 ^0.5 公式",
		"pcs = 购买数；costPcs = 价格购买数；effpcs = 有效购买数；amt = 数量",
		"按钮「有效购买数」= effPcs 真实值（直接购买来源，可含小数），不再显示「购买数」行；Ts 按钮无等级行",
		"tooltip 有效购买数显示总有效数：Ts = 含 TB 等加成的 ADI_tsEffPcs()，其他 = ADI_effPcs()",
		"Nerf2.1（2 NG 点）：所有 effpcs ÷ (1 + 0.025 × NG点)、costPcs × (1 + 0.025 × NG点)",
		"",
		"AD effpcs =（0 + ADpcs + IU2.1）",
		"　× C1C × C7C",
		"　÷ Nerf2.1",
		"AD costPcs =（0 + ADpcs）",
		"　× C5C × Nerf2.1",
		"AD amt =（0 + AD effpcs + 上一维度生产amt）",
		"　^ C1C",
		"　^ C7C",
		"",
		"AD MultpP Base：2.125 / 2.25 / 2.375 / 2.5 / 2.625 / 2.75 / 2.875 / 3",
		"ADMultpP =（（Base + C4B）",
		"　× IPB1.2）",
		"　^ C4C",
		"AD Mult = （1",
		"　× MultpP ^ effpcs",
		"　× DBMult",
		"　× DSMult（仅 A8D）",
		"　× PU0.1　× PU0.2",
		"　× Power　× IU1.1　× IU2.3",
		"　× C2C × C2B",
		"　× C3C × C3B",
		"　× C6C × C7B × C13C",
		"　× IC8C）",
		"　^ IC4C　^ IC4B（^1.05）",
		"",
		"各 AD Startcost / Basecost / Basescale：",
		"A1D 10 / 1e2 / 3　　A2D 100 / 1e3 / 4",
		"A3D 1e4 / 1e4 / 6　　A4D 1e7 / 1e6 / 9",
		"A5D 1e11 / 1e9 / 13　A6D 1e15 / 1e12 / 18",
		"A7D 1e20 / 1e15 / 24　A8D 1e25 / 1e20 / 31",
		"AD Costformula = Startcost",
		"　× (Basecost × Nerf1.1) ^ costPcs",
		"　× Basescale ^ ((costPcs / 7)^2)",
		"AD Cost = 1",
		"　× Costformula",
		"　× C1B",
		"　× IU1.2",
		"　× C10C",
		"Continuum：effPcs = max(已购, 当前AM反解pcs)；价格/购买仍整数",
		"",
		"DSMult = 1",
		"　× (log10(A1Damt) ÷ 7)^2",
		"　× IC2C × IC2B",
		"　× C8B",
		"　× C8C",
		"",
		"DBBase = 3　× IPB1.1",
		"DB effpcs =（0 + pcs + IU3.2）",
		"　× IC2C × IC7C × IC5B",
		"　÷ Nerf2.1",
		"DB costPcs =（0 + pcs ）× IC5C × Nerf2.1",
		"DBMult = Base ^ effpcs",
		"",
		"TB effpcs =（0 + pcs + IU3.2）",
		"　× IC2C × IC5B",
		"　÷ Nerf2.1",
		"TB costPcs =（0 + pcs）× IC5C × Nerf2.1",
		"TBeffect1 =（4 + IU1.3）× effpcs × C12C",
		"TBeffect2 =（10 + C12C）× effpcs ^0.75",
		"",
		"G effpcs =（0 + pcs + IU3.2）",
		"　× IC2C × IC5B",
		"　÷ Nerf2.1",
		"G costPcs =（0 + pcs）× IC5C × Nerf1.3（NG1）/ Nerf2.1（NG2）",
		"Geffect1 =（0.015 + C11B）× (1 + effpcs)^1.5　× C11C",
		"Geffect2 =（1.01 + IC3B）^ effpcs　× C11C",
		"",
		"DB/TB/G Costformula =（Startcost + Basecost × costPcs + (Basescale × costPcs)^2）",
		"　× C6B × C6C",
		"Startcost / Basecost / Basescale：DB 2 / 1.25 / 0.2　TB 3 / 2 / 0.4　G 4.1 / 4.5 / 0.8",
		"",
		"Tkspd_upg_effect =（1.13 + C9B + Geffect1 + PU1.2）× Geffect2",
		"　× IC3C",
		"Ts effpcs =（（（0 + Tspcs）÷ Nerf2.1 + TBeffect1 + TBeffect2 + IU3.1）",
		"　× C9C）",
		"　^ IC3C",
		"TsMult = Tkspd_upg_effect ^ Ts effpcs",
		"　× IU2.2 × A0Damt",
		"TsCost = 1 × (20 × Nerf1.1)^costPcs × 3^((costPcs / 7)^2)",
		"",
		"A0D倍率 = (DBMult × C2B × C3B × C7B × Inf Power × PU0.1全体项 × PU0.2 × IU1.1 × IU2.3)^0.5",
		"　^ IC4B",
		"保底：没有 A1D 且买不起 A1D 时，补到 1 个 A1D 的价格",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_ch() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"普通挑战（C） ：",
			"进入和退出挑战重置AM层",
			"挑战中无限重置不获得任何东西",
			"CnC = 进行中限制；CnB = 完成奖励",
			"",
			"C1C：A1D amt ^0.5、effpcs ×0.5",
			"C1B：自动 A1D；AD Startcost ÷ 4^完成数",
			"C2C：AD Mult ÷ 3^序号",
			"C2B：自动 A2D；AD Mult × (1+DB×0.1+TB×0.25+G×0.5)^2",
			"C3C：买入后 c3Penalty = min(1, 0.001+0.001×距上次买入秒数)",
			"C3B：自动 A3D；AD Mult × (1+0.1×本次无限秒数)",
			"C4C：MultpP ^0.75",
			"C4B：自动 A4D；AD MultpP +0.1",
			"C5C：AD costPcs ×1.25",
			"C5B：自动 A5D；AD Basecost ×0.95",
			"C6C：A7D/A8D Mult → 0；DB/G 改吃 A6D 且价格 ×2",
			"C6B：自动 A6D；DB/TB/G Basecost ×0.95",
			"C7C：奇数维 amt ^0.75、effpcs ×0.5",
			"C7B：自动 A7D；AD Mult × (Π(n=0..8) log10(100+AnD数量))^0.5",
			"C8C：DB/G 失效；献祭 = 本次倍率 × 当前倍率^0.8；清 A1D–A8D pcs + 生产累积",
			"C8B：自动 A8D；献祭倍率 × (1+献祭前 A8D amt)^3",
			"C9C：Ts effpcs ×0.5（不取整）",
			"C9B：自动 Ts；Ts MultpP +0.01",
			"C10C：DB 效果失效；AD Cost ÷ DBMult^2",
			"C10B：自动 DB；DB 保留级别提高到 TB(4)",
			"C11C：星系 effpcs ×0.2（进 Geffect）",
			"C11B：自动 G；Geffect1 系数 +0.005",
			"C12C：TBeffect1 → 0、TBeffect2 系数 −6",
			"C12B：自动 TB；TB 保留级别提高到 G(5)",
			"C13C：偶数 AD Mult → 0；奇数维链式 A[n]D → A[n−2]D；IU 全失效",
			"C13B：被动 IP 获取，产量为可获得IP的0.0001/(lg(1e10+可获IP))^2倍",
			"　　　　无限次数获取 × max(1, 本次最高DB^0.5)",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_inf() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"无限（I）：",
			"当前反物质 ≥ 1.79e308可重置",
			"重置 AM 层、ID 数量、Infinity Power、复制品",
			"ID 数量 / Infinity Power 保留级别=星系(G5)：星系重置不清；复制品保留级别=G5、IC8B 后 I6",
			"进入 C / IC 挑战会重置 Infinity Power（ID 数量不重置）",
			"",
			"IP gain = 10^(log10(重置前反物质) ÷ (300 + 20 × NG点^2))",
			"　× IPB1.3 × IPB1.4 × CtnB5.1 × EU1.1",
			"",
			"IPB1.1 效果 = 1 + 0.2×effPcs^0.75；价格 = 6^(1+costPcs)",
			"IPB1.2 效果 = 1 + 0.15×effPcs；价格 = 10^(costPcs^2)",
			"IPB1.3 效果 = 2^effPcs（乘 IP gain）；价格 = 16^(costPcs^1.1)",
			"IPB1.4（NG2）效果 = lg(100+Inf Power)^(0.5×effPcs)（乘 IP gain）",
			"　　　价格 = 1e110×(1e5)^costPcs×4^(costPcs^1.25)",
			"",
			"无限维度 ID1–ID8：",
			"各 ID Startcost / Basecost / Basescale：",
			"ID1 1e8 / 1e3 / 4　　ID2 1e11 / 2e4 / 10",
			"ID3 1e16 / 1e6 / 30　ID4 1e25 / 1e8 / 100",
			"ID5 1e40 / 3e12 / 400　ID6 1e90 / 1e16 / 2.5e3",
			"ID7 1e120 / 1e24 / 4e4　ID8 1e180 / 1e30 / 1e6",
			"各 ID 原本 MultpP（Nerf2.4 前）：15 / 20 / 25 / 30 / 35 / 40 / 45 / 50（NG2 后 ÷2.5）",
			"IDcost = Startcost × Basecost^costPcs × Basescale^((costPcs/7)^2)",
			"IDmult = MultpP^effPcs × RepMult × PU0.1 × CU3.2 × EU1.1 × IC1B",
			"产量 = amt × IDmult；ID8 → … → ID1 → Infinity Power",
			"ADMult ×= max(1, Power)^2.5",
			"Power 指数 =（2.5 + IC7B）× IC7C × IC8C",
			"",
			"无限次数获取 = 1 ×C13B",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_rep() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"复制品（Rep）：",
			"复制品数量不低于1；保留级别=星系(G5)：星系重置不清、无限重置清；IC8B 后升到无限(I6)不清",
			"复制品升级等级保留级别=I(6)：无限重置不清，始终保留",
			"复制间隔 = 1.2 × (1 + 0.01×lg(Rep)^0.5) × 2^(lg(Rep)÷600) × 0.9^effpcs",
			"　× IC6B",
			"复制能力 = 1 + effpcs×0.04",
			"每 interval 秒：Rep = Rep × 复制能力",
			"Rep倍率 = (lg(10+Rep))^3",
			"",
			"复制品升级：",
			"RepU1 间隔：cost = 10^(60 + 10×pcs + (pcs÷7)^2)",
			"RepU2 能力：cost = 10^(60 + 5×pcs + 0.2×(pcs÷7)^1.5)",
			"IC6C： effpcs 固定 = 50；进入时复制品数量回到 1",
		].join("\n") +
		'</pre></div>'
}

function ADI_ui_text_ic() {
	return '<div class="side-note"><pre style="' + ADI_NOTE_PRE_STYLE + '">' +
		[
			"无限挑战（IC）：",
			"每个 IC 完成 = 2 个额外普通挑战完成数；每个 CC 完成 = 1 个普通挑战完成数",
			"ICnC = 进行中限制；ICnB = 完成奖励（自动 I n D + 倍率）",
			"",
			"IC1C：同时进行 C1/C2/C3/C4/C5/C9/C11/C12",
			"IC1B：自动 I1D；IDmult × log10 (TsMult)",
			"IC2C：只能自动献祭（间隔 0.2×DS次数 秒）",
			"\t    DS倍率 ×A1D^0.25、DB/TB/G effpcs ×0.25",
			"IC2B：自动 I2D 和 DS；DS倍率 ×A1D^0.02；DS 不重置任何东西",
			"IC3C：Ts effpcs ^0.75、TsUpgEffect ×1.1^G",
			"IC3B：自动 I3D；Geffect2 底数 +0.005",
			"IC4C：ADMult ^0.75",
			"IC4B：自动 I4D；ADMult ^1.05",
			"IC5C：DB/TB/G costPcs ×1.5",
			"IC5B：自动 I5D；DB/TB/G effpcs ×1.05",
			"IC6C：Rep 升级 effpcs = 50、Rep 倍率改除数、进入时 Rep 数量回到 1",
			"IC6B：自动 I6D；复制间隔 ÷ max(1,Ts有效数^0.25)",
			"IC7C：Power 指数 ×0、星系 effpcs ×0.3",
			"　　　DB effpcs ×星系effpcs",
			"IC7B：自动 I7D；Power 指数 +0.5",
			"IC8C：Power 指数 ÷5、ADMult × Rep^0.5",
			"IC8B：自动 I8D；复制品的保留级别提升到无限(I6)",
		].join("\n") +
		'</pre></div>'
}
