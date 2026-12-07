// ADI-Tree-by-LSP（TMT 2.7 引擎，含 break_eternity 大数）
// 铁律：所有数值 / 公式由 YG 指定。这里不放任何「平衡参数」，也不从旧项目照抄数值。
// 本文件只管 mod 级配置、文件加载顺序、版本号；机制常量与计算函数在 js/layers/core.js。

const modInfo = {
	name: "ADI-Tree-by-LSP",
	id: "adi-tree-by-lsp",   // localStorage 存档 key；与旧项目（lsps-adi-tree）完全隔离
	author: "LSP",
	pointsName: "反物质",
	// 加载顺序不能乱：core（通用口径）→ 各 core-*（挑战/PU/NG/AM/Ctn/自动/无限/Rep/永恒/调试）
	// → ui-text（说明页文字）→ side（侧边栏层）→ 按树行 row1/row2/row3/row4 → tree.js 最后。
	// test/sim.js 的 LAYER_FILES 必须与此同序。
	modFiles: [
		"layers/core.js",
		"layers/core-challenges.js",
		"layers/core-pu.js",
		"layers/core-ng.js",
		"layers/core-a.js",
		"layers/core-ctn.js",
		"layers/core-auto.js",
		"layers/core-inf.js",
		"layers/core-rep.js",
		"layers/core-eternity.js",
		"layers/core-stat.js",
		"layers/ui-text.js",
		"layers/side.js",
		"layers/row1.js",
		"layers/row2.js",
		"layers/row3.js",
		"layers/row4.js",
		"tree.js",
	],

	discordName: "",
	discordLink: "",
	initialStartPoints: new Decimal(10),
	offlineLimit: 1,
}

let VERSION = {
	// 与 git tag 同步；YG 未指定版本号时每次对话只递增最后一位
	num: "0.3.56",
	name: "ADI-Tree-by-LSP",
}

let changelog = `<h1>更新日志</h1><br>
	<h3>v0.3.56</h3><br>
	QQ: 226885014 移到顶端反物质/每秒产量下方（走引擎原生 displayThings，反物质层主页不再重复显示）；IC8B 奖励文案改为「复制品的保留级别提升到无限(I6)」（挑战卡/说明页/规则文档同步，机制不变）。<br>
	<h3>v0.3.55</h3><br>
	所有挑战进出直接复用所属级别的重置内容：C/IC 走 I 级（连 Rep / ID 数量 / AM 免费标记一起清）、CC 走 G 级、EC/Dlt 走 E 级（含时间碎片）；不给 IP/EP/次数。ER 预设按钮的 E 级重置同步清碎片。<br>
	<h3>v0.3.54</h3><br>
	进入 C / IC 挑战重置 Infinity Power（InfPWR 保留级别 G5 < 挑战重置 I6，ADI_fullReset 按级别框架清）；CC 进出(G5)不清，ID 数量不重置。<br>
	<h3>v0.3.53</h3><br>
	主界面反物质数量下方加上「QQ: 226885014」。<br>
	<h3>v0.3.52</h3><br>
	CtnB3.1 系数 0.003 → 0.008（Tickspeed MultpP +0.008×effPcs；公式 / 描述表 / UI / 文档 / sim 断言同步，EC2B 的 0.003 不动）。<br>
	<h3>v0.3.51</h3><br>
	级别登记：InfPWR/IDamt 保留级别=G(5)（星系不清、无限清）；复制品数量/计时=G(5)、IC8B 后 I(6)，RepU 等级恒 I(6)；C/IC 重置+保留级别=无限、CC 重置=星系/保留=无限（固化断言）。<br>
	<h3>v0.3.50</h3><br>
	显示口径：所有 buyable 按钮删除「购买数」行，统一显示「有效购买数」= effPcs 真值（直接购买来源）；tooltip 的有效购买数显示总有效数——Tickspeed 用 ADI_tsEffPcs()（含 TB 等加成），其他用 ADI_effPcs()。Ts 按钮去掉等级行。<br>
	<h3>v0.3.49</h3><br>
	RepU1/RepU2 价格指数基数 70 → 60（首价 1e70 → 1e60；公式 / UI / 文档 / sim 断言同步）。<br>
	<h3>v0.3.48</h3><br>
	I6D/I7D/I8D Startcost 改为 1e90 / 1e120 / 1e180（原 1e100 / 1e150 / 1e240；公式 / UI / 文档 / sim 断言同步）。<br>
	<h3>v0.3.47</h3><br>
	TD 倍率口径修正：MultpP^effPcs × EU2.2（指数只取主动购买的有效购买数，链式产出不进指数；effPcs=0 时倍率=1）。<br>
	<h3>v0.3.46</h3><br>
	永恒(E)重置：ER 不再清空，恢复到 none 基础预设；时间碎片清零。ER 预设加载时 ET 不足则按节点标价从便宜到贵依次购买（实际扣费仍含递增项）。<br>
	<h3>v0.3.45</h3><br>
	TD 倍率改为 MultpP^数量 × EU2.2（数量 = ADI_tdAmt 含链式产出；数量 0 时倍率 = 1，修复原 MultpP 常数乘数导致 0 个仍有 3–10 倍）。<br>
	<h3>v0.3.44</h3><br>
	IPB1.4 价格：1e110×(1e4)^costPcs×4^(costPcs^1.25)（中间底数 1e5 → 1e4；公式 / 文档 / sim 断言同步，首价仍 1e110）。<br>
	<h3>v0.3.43</h3><br>
	显示口径统一（YG 2026-12-07）：按钮「等级」一律 = 购买数 pcs（整数），新增一行「有效购买数」= effPcs 真实值（可为小数）；DB/TB/G 与 DltB 都按此改。已核对并加断言：Nerf2.1（effPcs÷1.05、costPcs×1.05）、IC2C（effPcs×0.25）、IC5B（effPcs×1.05）、IC5C（costPcs×1.5）对 DB/TB/G 三者全部生效。数值零改动。<br>
	<br>
	<h3>v0.3.42</h3><br>
	<h3>v0.3.42</h3><br>
	CU4.2 复制能力加值 0.01 → 0.03×lg(100+Exponent)^0.75；RepU2 复制能力系数 0.015 → 0.04（公式 / UI / 文档 / sim 断言同步）。<br>
	<h3>v0.3.41</h3><br>
	DB/TB/G 按钮「等级」改显示有效购买数 effPcs（原显示原始 pcs 且 formatWhole 取整），与购买数区分开（Nerf2.1 等削弱后可见差异）。<br>
	<h3>v0.3.40</h3><br>
	IC6C：两个 RepU 的 effPcs 固定值 10 → 50（公式 / 挑战卡描述 / UI / 文档 / sim 断言同步）。<br>
	<h3>v0.3.39</h3><br>
	无限里程碑（DB 保留 G）：DB 购买数门槛 75 → 40（公式 / UI / 文档 / sim 断言同步）。<br>
	<h3>v0.3.38</h3><br>
	ER 场景预设（后台）：每个 EC / 不在EC / Dlt 各存一套 ER 清单与 ET 花费，切场景自动切换、买 ER 即记、仅玩家重置清空；ER 主页加「重置永恒研究」按钮（清当前场景 ER 返还 ET + 无收益永恒）。<br>
	<h3>v0.3.37</h3><br>
	测试层文件改成可读源码（v0.3.36 里是分片字符串）：每个 test/layers/层.js 现在是正常缩进的代码，用「// ===== part N =====」标记分片，runner 读文件切分后在同一 vm 上下文执行。行为与断言不变，14 层单跑仍全绿。<br>
	<br>
	<h3>v0.3.36</h3><br>
	<h3>v0.3.36</h3><br>
	测试脚本按层拆分：test/sim.js 变 runner，test/harness.js 放引擎 shim 与静态自检，test/layers/ 每层一个文件（a/pu/ng/inf/rep/ch/ic/ec/dlt/qol/ctn/e/er/cc，共 14 个），test/longrun.js 放 600s 长跑与体检；新增 node test/sim.js <层> 只跑相关层（14 层单独跑全绿）。断言与数值零改动。<br>
	<br>
	<h3>v0.3.35</h3><br>
	<h3>v0.3.35</h3><br>
	EC/Dlt 按 YG 2026-12-07 定稿：① EC 峰值一律取历史最高（进出/重开都不清零），说明页补「当前峰值」清单；② 膨胀峰值 dt 不再随进出清零（U1.2 的 ET 加值、B1.3 的星系加值因此永久生效）；③ EC4/6/8B 文案统一为「挑战内来源于玩家购买的最高有效购买数（=购买数 pcs）」；④ EC 不需要专属目标，目标沿用普通挑战 1.79e308。EC/Dlt 内仍可正常获得 IP（不刷 IP 就没法堆加成）。sim 补 3 条断言锁住峰值 dt 保留。<br>
	<br>
	<h3>v0.3.34</h3><br>
	<h3>v0.3.34</h3><br>
	DltB 效果改读 effPcs（原 getBuyableAmount=pcs，数值不变，符合四类数量口径）；sim 补 3 条 Dlt 断言（dt=0 时 U1.1/U2.2 必须 ×1、ADI_dltEff 读 effPcs）+ 自测清单补 EC/Dlt；GAME-MECHANICS §7.2 的 DP 存档字段改正（points→dp，points 现已改存 dt）。<br>
	<br>
	<h3>v0.3.33</h3><br>
	<h3>v0.3.33</h3><br>
	UI：时间膨胀挑战卡介绍移到主页显示（卡片压矮后文字被裁，卡片只留标题+Start按钮）<br>
	<h3>v0.3.32</h3><br>
	UI：时间膨胀开关挑战卡调成长方形（260×130、圆角8px）；DltU 六个升级从一行改为两行（U1.x 一行、U2.x 一行）。<br>
	<h3>v0.3.31</h3><br>
	Dlt 层资源改为 dt（player.dlt.points=dt，DP 另存 player.dlt.dp）；修正 DltU1.2：ET 指 ER 永恒定理总数（+lg 峰值dt，接 ADI_eternityTheorems，同步影响可用 ET），不再误接永恒次数。<br>
	<h3>v0.3.30</h3><br>
	DltU 六个升级（花 dt、固定价格）：U1.1 ADMult×dt^600（Dlt内^4000）；U1.2 ET+lg峰值dt；U1.3 dt速率×TD总eff；U2.1 Dlt内 AD(含A0D)/Ts ^1.1；U2.2 IPgain×dt^50（Dlt内^200）；U2.3 DB/TB/G Basescale×0.9。<br>
	<h3>v0.3.29</h3><br>
	Dlt 新增 dt（dilated time）：Dlt 内每秒 += DP×2^(B1.2 eff)，峰值存 peakDt；三个 DltB 花 dt 购买——B1.1 DPgain×3^eff（cost=(25+costPcs)^pcs）、B1.2 dt 速率×2^eff（cost=(10+costPcs)^pcs）、B1.3 星系 effPcs+(1+0.05×eff)×(lg峰值dt)^0.85（cost=10^(costPcs^1.5)）。进出 Dlt 清 dt/峰值，DP 与 DltB 保留。<br>
	<h3>v0.3.28</h3><br>
	新机制时间膨胀（Dlt）：挑战式开关单卡进入/退出（E 级重置）；膨胀中所有维度倍率/Tickspeed/IP/CP/EP gain 由 10^x 变 10^(x^0.8)；DP=5^((lg EPgain)/20)，Dlt 内每次永恒重置覆盖（不累积），退出保留。<br>
	<h3>v0.3.27</h3><br>
	删除 EC12/EC13 两张占位卡（EC 从 13 张减为 11 张，EC1–EC11 编号与内容不变）；EC4/6/8B 文案明确峰值口径 = 挑战中来源于主动购买的最高有效购买数（只取主动购买 pcs 本身，不含 IU/ER/星系等外部加成，数值实现未变）。<br>
	<h3>v0.3.26</h3><br>
	EC9/10/11 实装：EC9C A/I/T 各第6–8维倍率=1；EC9B 四类维度每维 effPcs +该维挑战内最高 effPcs×0.01。EC10C RepU 价格 pcs×3 且整体^2、复制速度^0.75（间隔^(4/3)）、复制能力^0.75；EC10B RepU 每维 effPcs +峰值×0.1。EC11C 所有维度倍率=min(原, (lg原)^5×原^0.05)；EC11B 每维倍率×(该维挑战内最高倍率)^0.2。EC12/EC13 待 YG。<br>
	<h3>v0.3.25</h3><br>
	EC5/EC7 实装：EC5C 最终 IDMult^0.25 + IPB1.1–1.4 effPcs×0.25；EC5B ID 与 IPB effPcs +0.15×(lg(峰值IP))^0.5；EC7C TDMult^0.1；EC7B TDMult×8^((lg(峰值Tickspeed最终倍率))^0.5/100)。EC9–EC13 待 YG。<br>
	<h3>v0.3.23</h3><br>
	EC3/4/6/8 实装：EC3C 连续层 5 资源计算加成时 ^0.05、连续点 root×0.75；EC3B 连续维度 Mult×(峰值CP)^0.1；EC4/6/8C DB/TB/G Basescale×20/10/20 且价格×3；EC4/6/8B 有效数量 +挑战中最高主动购买数×0.1。EC5/7/9–13 待 YG。<br>
	<h3>v0.3.22</h3><br>
	EC2 实装：C = 强制每 tick 献祭 DS、DSMult^0.25、所有来源于 DSMult 的效果反转（乘→除、加→减、^x→^(1/x)，不含对 DSMult 自身的加强）；B = DSMult^(1+0.003×挑战内最高A8D数量^0.5)。EC3–EC13 待 YG。<br>
	<h3>v0.3.21</h3><br>
	EC1B 改为「所有 AD 的 MultpP 底数 ×(lg(挑战内最高 A1D 倍率))^0.2」：落点从最终 ADMult 移到 MultpP 底数（ADI_ch4Base，与 EC1C 同位置、随后进 ^effPcs），A0D 无 MultpP 不参与。<br>
	<h3>v0.3.20</h3><br>
	EC 永恒挑战实装：13 张挑战卡（EC1–EC13，编号绑定 ER 表1 内容，保留级别 = E）；EC1C = ADMultpP 底数 ^0.1 与每个 Tickspeed 每级倍率底数 ^0.1；EC1B = 最终 ADMult ×(挑战内最高 A1D 倍率)^0.003（峰值只在 EC1 内记录）。EC2–EC13 内容待 YG。<br>
	<h3>v0.3.0</h3><br>
	ER 表2 第1行 6 项实装：1.1 IU2.1 无限次数^3（价2）；1.2 DSMult^1.15（5）；1.3 DBMult^1.1（8）；1.4 TB 系数+0.5/+1（11）；1.5 G Basecost−0.5（14）；1.6 复制速度×8（16）。价格拆分：标价=基础价，递增项单独从 ET 扣；按钮上同步显示效果与价格。<br>
	<br>
	<h3>v0.2.99</h3><br>
	ER 表1 第1行（直接行）5 项实装：1.1 T1D effPcs+(lg(10+DSMult))^0.1（基础价1）；1.2 A8D effPcs×1.02（4）；1.3 连续维度 MultpP×2（6）；1.4 IPgain×EP（9）；1.5 EPgain×lg(10+IP)（13）。价格 = 基础价 + 已购ER数×(0.5+0.02×已购ER数)，已购数按表1+表2 合计，花 ET。其余 55 节点仍占位。<br>
	<br>
	<h3>v0.2.98</h3><br>
	ER 两张研究表加四边标注：左=行内容、上=列内容、右=行挑战、下=列挑战，表2 同格式。EC 编号绑定内容、不随表2 转置改变（AM1/DS2/Ctn3/DB4/Inf5/TB6/E7/G8/直接列9/Rep10/直接行11）；节点仍占位不可购买。<br>
	<br>
	<h3>v0.2.97</h3><br>
	ER 改两页表：主页只留介绍 + 4 种 ET 购买；新增「永恒研究表1」「永恒研究表2」两个子页面，各用独立嵌入层 ert1/ert2（表1 6 行×5 列、表2 为表1 转置 5 行×6 列）。每个研究效果 = 所在行内容增强所在列内容；价格与效果的具体公式待 YG 下一批，节点仍占位不可购买。<br>
	<br>
	<h3>v0.2.96</h3><br>
	重置级别框架改成「按名字」：链只在 core-ng.js 的 ADI_RESET_CHAIN 里声明一次，数字由数组位置算。以后在链中间插一层，只需加一个名字——不用把上面的层重编号、不用改 6 个重置入口传的级别、里程碑也只写名字（tb / g / i）而不是 4/5/6。<br>
	保留级别的动态提升改成一张表 ADI_KEEP_BOOSTS（CC4→i、100CP→tb、1e10CP→g、DB≥75→g、C10B→tb、C12B→g），ADI_keepLevel 从三段 if 变成「初始值 + 取最高」。重置次数属于资源，保留级别 = 所属层级，仍记录在同一张表里。<br>
	顺带修正 core-ctn 一条过时注释（CC 的保留级别是 I(6)，不是 Ctn(2)）。玩法数值零改动（sim 输出与 v0.2.95 逐行一致）。<br>
	<br>
	<h3>v0.2.95</h3><br>
	ET 四种购买项（AM / IP / CP / EP）表化：资源取值、价格、扣费收进 ADI_ET_DEFS，ADI_etResAmt / ADI_etCost / ADI_etBuy 都变成查表（与 IPB / EU 同一套写法）。<br>
	挑战完成数合并：ADI_completedChallenges 改为 ADI_normalDone() + 2×已完成 IC 数——挑战全部单次完成（全仓没有 completionLimit），原来 25 行的三重循环可以整段删掉。<br>
	玩法数值零改动（sim 输出与 v0.2.91 基线逐行一致）。<br>
	<br>
	<h3>v0.2.94</h3><br>
	ID1–ID8 的 8 个 buyable 从 row2.js 手写的 107 行改成 core-inf 的 ADI_idBuyables() 生成（与 IPB 同一套写法），按钮标题/数字/文案逐字不变。row2.js 425 → 319 行。玩法数值零改动（sim 输出与 v0.2.93 逐行一致）。<br>
	<br>
	<h3>v0.2.93</h3><br>
	文档精简（不涉及游戏内容）：删除草稿文件 做层级公式.txt；README 的 Pages 部署步骤压成两行、版本号对齐；AGENTS 的「三关」更正为实际的四道门（多了单文件版同步检查）、删掉已被门覆盖的坑条目；CONTENT-CHECKLIST 删掉「以前对话里好用的写法」整节（历史抄写，不是规范）。<br>
	<br>
	<h3>v0.2.92</h3><br>
	游戏内「说明」页精简：删掉解释性文字（注记、括号里的后果补充、状态提示），并把与 NG 页完全重复的 Nerf2.1–2.4 段落从无限页 / 复制品页删除（Nerf 只在 NG 页保留一份）；EC / Dlt 的「内容待定，由 YG 后续给定」缩成「待定」。文本条目 323 → 291 条。<br>
	公式、数值、条件一字未改（sim 里「说明页与代码一致」的静态检查全部通过；参考数值不变）。<br>
	<br>
	<h3>v0.2.91</h3><br>
	永恒层 EU / EB 表化：把 6 个 EU 与 3 个 EB 的「标题 / 描述 / 价格 / 效果」收进 core-eternity.js 的 ADI_EU_DEFS / ADI_EB_DEFS，row2 式的第二份文案（row4 里的 ADI_EU_INFO / ADI_EB_INFO）删除，row4 只负责把表转成 TMT 的对象形状。对外取值统一成 ADI_euEffect(id) / ADI_ebEffect(id) / ADI_ebCost(id)（旧的 ADI_eu11Effect 这类具名函数并入表）。<br>
	另外 ADI_ebPcs / ADI_ebCostPcs 改为直接收 buyable id（31–33），不再在内部做 id-30。玩法数值零改动（sim 输出与 v0.2.90 逐行一致）。<br>
	<br>
	<h3>v0.2.90</h3><br>
	IPB1.1–1.4 表化：四条 buyable 的效果 / 价格 / 显示文案 / 解锁条件收进一张 ADI_IPB_DEFS，row2.js 不再手写四份 buyable（改由 ADI_ipbBuyables() 生成），对外入口统一成 ADI_ipbEffect(n) / ADI_ipbCost(n)（旧的 ADI_ipb11Effect 这类具名函数并入表）。<br>
	resetLevel 具名化：DB/TB/G/Ctn/I 的 3/4/5/6 改为 ADI_RESET_LEVELS.db / .tb / .g / .ctn / .i，改层级顺序不用再全仓搜数字。玩法数值零改动（sim 输出与 v0.2.89 逐行一致）。<br>
	<br>
	<h3>v0.2.89</h3><br>
	重构「有效购买数 / 价格购买数」的实现，玩法数值零改动（sim 输出与 v0.2.88 逐行一致）。原来是 50 行条件墙，加一条效果要手动找位置、抄 id 区间、还要保证放进正确的三段；现在改成「选择器表 ADI_SEL + 四张规则数组」：一条效果 = 一行 { name, who, op, when, fn }，数组位置决定阶段（加减/乘除/乘方），数组内顺序决定应用顺序；ADI_effPcs / ADI_costPcs 只剩「建 ctx → 跑三段」。<br>
	加载时自检：选择器不存在 / 规则重名 / op 放错阶段都会在进游戏前抛错；sim 新增「25 条规则是否都命中」的体检（当前全部命中）。控制台可直接用 ADI_rulesFor("a", 32) 查某个 buyable 吃到哪些效果。<br>
	<br>
	<h3>v0.2.88</h3><br>
	性能：自动买 ID / IPB / 复制品以前是「每买一次就重刷一次整层 tmp」，外面套着 1000 次循环，IP 免费时单帧最多 12,000 次 inf 层全量重算（和 v0.1.63 在 AD 维度上修掉的是同一个 bug，当时漏了这三条）。改为 ADI_buyIdOnce / ADI_buyIpbOnce / ADI_buyRepOnce（不刷）+ ADI_buyMaxId / ADI_buyMaxIpb / ADI_buyMaxRep，tick 末尾每层只刷一次。<br>
	架构：「达成即锁存」的三个标记（AM 免费 / ID 免费 / DB 保留 G）和自动化开关补登记，原本写在 ADI_amFreeBuy / ADI_idFreeBuy / ADI_dbKeepGMilestone / ADI_autoOwned 这些 getter 里；而它们会被 tooltip、按钮 unlocked()、里程碑 done() 在渲染期调用 —— 等于一边渲染一边改存档。现在 getter 改为纯读（未锁存时按当前数值判定，行为不变），写入统一到每 tick 一次的 ADI_checkLatchMilestones / ADI_checkAutoUnlocks。<br>
	门：断言失败现在会真的返回非 0（以前机制自测失败只打印一行，CI 照样绿）；新增「*Once 单次购买不得刷 tmp」静态检查与「updateBuyableTemp 调用次数」预算；长跑起点改为重建全新存档，参考数值不再随测试改动漂移。<br>
	玩法数值零改动；sim 的 600s 参考值因起点固定而变化（旧值 1e69 带着测试残留，新值 7.77e42）。<br>
	<br>
	<h3>v0.2.87</h3><br>
	注释清理，纯注释改动（代码、数值、存档零变动）：删掉没有代码的三段标记、占位「暂无」、装饰性分隔线、重复的规格复述与被新表取代的旧说明；各 core-*.js 顶部的大段说明压成几行契约（重置范围 / 初值死锁 / 存档键 / 性能坑）。注释行 1006 → 660。<br>
	sim 里「ADI_infTimesGain 必须带三段标记」这条断言的是注释而非行为，改为只断言收益为 1。<br>
	<br>
	<h3>v0.2.86</h3><br>
	工程重构，数值 / 存档 / 加载顺序零改动：AD 与 ID 的 8 份克隆改成「一张表 + 通用公式」（−614 行），C1–C13 改成工厂（−112 行）；ADI_effPcs / ADI_costPcs 的 id 区间改用具名谓词，并把 buyable.id 统一转数字（引擎注入的是字符串，31–34 的 tooltip 口径此前实际没生效）。<br>
	修：CBuyable1.3 文案 0.002→0.003；CD 头注释常量按代码更正；买 DB / 星系 / TB 改为按「数量」扣费（先扣生产累积再扣购买次数，C6C 下不再把 A6D 的生产写进购买次数）；C8C 献祭改走 setBuyableAmount；复制品计时触顶不再清零（保留余数）；CD 一键买满不再每级刷 tmp。<br>
	工程：sim 的写法自检改为断言通用函数 + 断言转发；gates 增加单文件版同步检查（不再静默重建）。<br>
	<br>
	<h3>v0.2.85</h3><br>
	复制间隔成长项 1.8^(lg(Rep)/500) → 2^(lg(Rep)/600)（其余项不变）。<br>
	<br>
	<h3>v0.2.84</h3><br>
	修 onbeforeunload 的报错：原来读的是 player.autosave（不存在的字段），关页面时会抛 Cannot read properties of undefined；改为读 options.autosave 并加 undefined 保护，同时让关闭页面时真的按开关存档一次。数值与机制零改动。<br>
	<br>
	<h3>v0.2.83</h3><br>
	新增 GitHub Pages 部署：.github/workflows/deploy-pages.yml 在 push 时只发布游戏本体（index / css / js / 图片），不公开 docs-ai、test、tools、saves；补 README（在线地址、本地运行、存档说明）。游戏内容与数值零改动。<br>
	<br>
	<h3>v0.2.82</h3><br>
	所有 buyable 的默认显示统一：tooltip 追加有效购买数(effPcs)与价格购买数(costPcs)、按钮追加购买数(pcs)；在引擎 setupBuyables 统一包装，数值不变。<br>
	<br>
	<h3>v0.2.81</h3><br>
	CONTENT-TEMPLATES 开头加各层级初始重置/保留级别表，buyable 显示设为默认规则；纯模板改动。<br>
	<br>
	<h3>v0.2.80</h3><br>
	价格购买数口径统一改名：pricePcs → costPcs（含 ADI_costPcs 函数、局部变量、文档与说明页）；数值不变。<br>
	<br>
	<h3>v0.2.79</h3><br>
	新增 CONTENT-TEMPLATES.md：新层级/维度/Buyable/升级/挑战 5 类填空模板，只填内容不需概括。<br>
	<br>
	<h3>v0.2.78</h3><br>
	CONTENT-CHECKLIST 按实际对话习惯重写：最短格式 + 完整格式 + 8 类抄用段 + 铁律 + 历史好用示例，只写玩法与玩家可见文字，不含执行细节。<br>
	<br>
	<h3>v0.2.77</h3><br>
	更新日志改回按版本号流水账：每项游戏内容只保留首次出现与最后一次更改，中间迭代删除（完整历史见 git log）。<br>
	<br>
	<h3>v0.2.76</h3><br>
	CONTENT-CHECKLIST.md 重写为创作内容时的对话模板。<br>
	<br>
	<h3>v0.2.75</h3><br>
	changelog 曾按内容项归并（每项只列首次与当前形态）；v0.2.77 改回流水账。<br>
	<br>
	<h3>v0.2.74</h3><br>
	新增创作内容防遗漏清单（docs-ai/CONTENT-CHECKLIST.md）；无玩法数值变更
	<br>
	<h3>v0.2.71</h3><br>
	清理 docs-ai 旧描述与 layers 中未使用的函数/常量/过时注释；无玩法数值变更
	<br>
	<h3>v0.2.70</h3><br>
	QoL 新增 CC2B/CC3B/CC4B「DB/TB/G 不重置」开关（完成一次后永久解锁）；C10B/C12B 改保留级别；无限里程碑1 改 DB≥75、奖励 DB 保留级别到 G
	<br>
	<h3>v0.2.69</h3><br>
	PU2.2 取消 costPcs 加倍（I1D–I3D / T1D–T3D 反推因子均改为 1），保留 ^20 / ^5000 与 2%
	<br>
	<h3>v0.2.67</h3><br>
	ET 实装 AM / IP / CP / EP 四种购买方式及价格；ER 主页、说明页与文档同步
	<br>
	<h3>v0.2.66</h3><br>
	树节点尺寸略微缩小（桌面 100→90 / 手机 84px）；侧边栏移到右上角版本号下方（桌面与手机一致）
	<br>
	<h3>v0.2.65</h3><br>
	EU1.1 改 CD倍率/ID倍率/CP/IP ×lg(100+当前EP)^2；全游戏文本审计并同步：EP gain、RepU 价格、CU1.2、ID/CD 倍率、IC7/IC8 目标文本等
	<br>
	<h3>v0.2.64</h3><br>
	EU1.1 改 CP / IP / IDMult ×(10+当前EP)，价格 2EP；EU1.2 改 EPgain ×(1+永恒次数)^2，价格 8EP
	<br>
	<h3>v0.2.63</h3><br>
	一键买满改为批量购买、末尾只统一刷一次 a 层 tmp（缓解长按 M 掉帧）；IPB1.4 改 lg(100+Inf Power)^(0.5×effPcs)、价格 1e110×(1e5)^costPcs×4^(costPcs^1.25)
	<br>
	<h3>v0.2.61</h3><br>
	新增 NG2 解锁的 IPB1.4：IPgain ×lg(100+Inf Power)^(1+0.25×effPcs)，价格 1e120×(1e5)^costPcs×10^(costPcs^1.5)；IPB 按钮尺寸与无限维度统一
	<br>
	<h3>v0.2.60</h3><br>
	RepU1 价格 16→10、效果底数 0.95→0.9；RepU2 价格 8→5；复制间隔改 1.2×(1+0.01×lg(Rep)^0.5)×1.8^(lg(Rep)/500)×0.9^effPcs；复制能力每级 1%→1.5%
	<br>
	<h3>v0.2.58</h3><br>
	新增 PU2.1（星系effpcs +lg(Rep)/300，1.79e308 Rep）与 PU2.2（AM买ID1-3/TD，价格^30/^4000，1.79e308 EP）；EU1.1 改 IDMult 与 IP gain ×(10+EP)^1.5（10EP）
	<br>
	<h3>v0.2.57</h3><br>
	CC5C 改为 IPB 与 ID 效果数量都 ×0.25；CU5.2 星系第二效果底数 +0.002→+0.005
	<br>
	<h3>v0.2.56</h3><br>
	CU5.2 价格改 3.14e31；IC7/IC8 目标对调、自动 ID 序号回到同序号；NG 说明页补 Nerf2.4
	<br>
	<h3>v0.2.55</h3><br>
	IC7 / IC8 内容与奖励完整对调（含自动 I7D/I8D 解锁映射）
	<br>
	<h3>v0.2.54</h3><br>
	CU4.2 价格改为 2.718e28；CU5.2 价格改为 1e34
	<br>
	<h3>v0.2.53</h3><br>
	Nerf2.2 扩展到 TD：T1D–T8D 的 Start/Base 与 A/ID/CD/Ts 同口径变换
	<br>
	<h3>v0.2.52</h3><br>
	时间碎片加成×7；CP公式改(A8D^e)^(A8D^e)；CtnB5.1改circle^0.25；CU2.2+3/CU3.1÷9/CU3.2系数0.02/CU5.1指数+0.15；CC4B系数0.025
	<br>
	<h3>v0.2.51</h3><br>
	修复 C13B 无限次数放大：DB 峰值改在买 DB 时记录，CC2B 下不再丢失
	<br>
	<h3>v0.2.50</h3><br>
	CU4.2 效果 ×0.01；TD 购买改花 EP；新增 Nerf2.4（ID MultpP÷2.5）；无限层说明列出各 ID 原 MultpP
	<br>
	<h3>v0.2.49</h3><br>
	CC3B +0.15→+0.05；CU2.2–5.2 价格指数×1.5；CtnB1.1/5.1 效果与价格调整；CU1.2 底数 1.25→1.2
	<br>
	<h3>v0.2.48</h3><br>
	CC4C 星系有效数量变换指数 0.5→0.25
	<br>
	<h3>v0.2.47</h3><br>
	连续挑战 CC 的重置级别改回星系 G(5)；普通/IC 挑战保持 I(6)
	<br>
	<h3>v0.2.46</h3><br>
	挑战进出（普通/IC/CC）重置级别统一设为 I(6)，按保留级别连带重置 Ctn
	<br>
	<h3>v0.2.45</h3><br>
	C8C 献祭倍率改为 本次倍率 × 当前倍率^0.8
	<br>
	<h3>v0.2.44</h3><br>
	去除 CC2C 的 DB Basecost +1 惩罚；CC2B 保留每个 DB 基础倍率 +1
	<br>
	<h3>v0.2.43</h3><br>
	CC2B 明确为「每个 DB 的基础倍率 +1」；DB Basecost +1 归 CC2C 挑战惩罚
	<br>
	<h3>v0.2.42</h3><br>
	补 CC2B 回归断言：DB 不重置 AM/DSMult/维度购买数与生产累积
	<br>
	<h3>v0.2.41</h3><br>
	CtnB4.1 价格改 1e4^costPcs×343^(costPcs^1.5)；CtnB5.1 价格第二项指数 2→1.5
	<br>
	<h3>v0.2.38</h3><br>
	C8B 改为每次献祭都生效（倍数并入 ADI_dsMultGain，canSacrifice 同口径）
	<br>
	<h3>v0.2.37</h3><br>
	每个完成的 CC 视为 1 个普通挑战完成数（计入 C1B / IU2.2）
	<br>
	<h3>v0.2.36</h3><br>
	CU1.2 底数 1.1→1.25；CC2B 由 DBMultpP+1 改为 DB Basecost+1
	<br>
	<h3>v0.2.35</h3><br>
	CU2.1 价格降至 100 Continum；CU5.1 价格降至 314 circle
	<br>
	<h3>v0.2.34</h3><br>
	PU1.2 改 +0.01×PU数量；Nerf2.1 改 (1+0.025×NG点)；Nerf2.3 改 ^(1/(1+0.04×NG点))
	<br>
	<h3>v0.2.33</h3><br>
	EB 效果用 effPcs / 价格用 costPcs；EB1.3 改为时间碎片效果系数×(1+0.05×effPcs)，价格 10^(3×costPcs+2^(costPcs/10))；ER 按钮恢复正常大小
	<br>
	<h3>v0.2.32</h3><br>
	ER 主页加横向滚动条；TD1–TD8 填 Start/Base/Scale/MultpP；新增 EU1.1–2.3 与 EBuyable1.1–1.3
	<br>
	<h3>v0.2.31</h3><br>
	CtnB3.1 改 0.003/125^(costPcs^1.25)；TD 扩至 8 个并链式生产；TR 更名 ER 严格 6×6 + 滚动条；时间定理更名永恒定理 ET；ER 主页加 4 个 ET 购买项（AM/IP/CP/EP）
	<br>
	<h3>v0.2.30</h3><br>
	连续层说明页补全 CtnB1.1–5.1 / CD1–CD4 / CU 的效果与价格
	<br>
	<h3>v0.2.29</h3><br>
	手机端侧边栏移到右上角版本号下方
	<br>
	<h3>v0.2.28</h3><br>
	手机端侧边栏按钮缩小并移到右侧，避免遮挡 AM / i 树节点
	<br>
	<h3>v0.2.27</h3><br>
	E 主页新增时间维度 TD1–TD6 与时间碎片（Tickspeed 效果 pcs +(lg(10+碎片))^0.85）；ER 主页新增 6×6 时间研究表与时间定理占位
	<br>
	<h3>v0.2.26</h3><br>
	CD1/2/3 Basecost 改 25/300/2560；CD4 Startcost/Basecost 改 2e5；CU4.1 价格 271；CC1C 改 ^0.6；Continuum/CC1 反解按 tick 缓存，缓解解锁后卡顿
	<br>
	<h3>v0.2.25</h3><br>
	连续层主页显示连续次数；永恒次数初值改 0；CU1.1 改 ×(1+0.2×连续次数)^4；CtnB4.1/5.1 效果与价格公式互换（消耗资源不变）
	<br>
	<h3>v0.2.24</h3><br>
	修复存档导出/导入：改用与 save() 一致的 UTF-8 安全 base64（中文 tab 名曾导致导出抛 InvalidCharacterError）
	<br>
	<h3>v0.2.22</h3><br>
	修正 CC1C：Startcost 改为 (log10 Startcost)^0.2（原 ^0.5）
	<br>
	<h3>v0.2.21</h3><br>
	连续挑战 CC1–CC5 实装：目标为 A8D 数量；保留级别 ch/ic/cc=6，进出重置级别 G(5)；含价格/效果限制与永久 QoL 奖励
	<br>
	<h3>v0.2.20</h3><br>
	QoL 页新增 Continuum 开关（默认关、跨重置保留）：A1D–A8D / Tickspeed 按当前反物质反解有效购买数，效果取 max(已购, continuum)，价格与购买数仍走整数 pcs
	<br>
	<h3>v0.2.19</h3><br>
	Nerf2.2 调整：Startcost'=(Startcost×5)^1.25、Basecost'=(Basecost×49)^1.1；Nerf2.3 调整：AD / Tickspeed / A0D 最终倍率 ^(1/(1+0.06×NG点))
	<br>
	<h3>v0.2.18</h3><br>
	文案：明确 dsCount 只在 IC2C 自动献祭间隔有用（无其它玩法用途）；审计 A0D 倍率缺口并登记文档
	<br>
	<h3>v0.2.17</h3><br>
	重置一致性：E 重置按同级保留判定（不清 ER/EC/Dlt），CC 随 Ctn 层级连带清；ADMult 口径统一为 A0D~A8D；Ctn 的 CU / CtnB 显示当前效果、CD 显示产量
	<br>
	<h3>v0.2.16</h3><br>
	同级保留：重置级别不再清相同保留级别的内容（Ctn 重置保留 CP/CD/资源/升级）；Ctn 右侧新增连续挑战（CC）占位层；E 右侧新增永恒研究（ER）/ 永恒挑战（EC）/ 时间膨胀（Dlt）占位层
	<br>
	<h3>v0.2.15</h3><br>
	NG / PU / QoL（原自动化）/ 统计四层的重置级别与保留级别均视为 99；「自动化」显示名改为 QoL（Quality of Life），层 id 与存档字段不变
	<br>
	<h3>v0.2.14</h3><br>
	三种次数保留级别对齐层级；IC6C 进入时 Rep 数量回到 1；永恒层实装（NG2 显示、永恒次数、EP gain=9^(lg(IP)/300)）；CtnB 按钮显示效果
	<br>
	<h3>v0.2.13</h3><br>
	Ctn 5 个 CBuyable + 10 个 CU 全部实装（价格/效果按 YG 给定）；新增连续次数；CU1.1/1.2 改在 CBuyable1.1 右侧横排
	<br>
	<h3>v0.2.12</h3><br>
	连续 Ctn 升级改为在 Buyable 下方竖排；新增永恒 E 占位骨架层（重置/保留级别 7，高于 I）
	<br>
	<h3>v0.2.11</h3><br>
	建立通用重置级别/保留级别框架（AD0—DS1—Ctn2—DB3—TB4—G5—I6，初始保留级别=重置级别）；新增 Ctn 两个保留级别里程碑（100 CP→TB、1e10 CP→G，当前 CP 实时判定，保护整个连续层）；Ctn 加 5 个 CBuyable + 10 个 CU 占位（价格/效果待定，按指定布局分组摆放）。<br>
	<h3>v0.2.9</h3><br>
	Nerf2.2 定稿：AD/ID/CD/Tickspeed 共 21 项的 Startcost'=(Startcost×9)^1.5、Basecost'=(Basecost×256)^1.25（挑战因子与 Nerf1.1 先进乘方）。新增 Nerf2.3：AD 与 Tickspeed 最终倍率 ^(1/(1+0.1×NG点))。<br>
	<h3>v0.2.8</h3><br>
	Nerf2.2（2 NG 点解锁）：AD/ID/CD 共 20 个维度的 Startcost ×16 后 ^1.5。Ctn 重置不再保留 CP（本次 gain 由引擎入账）。PU1.2 改为 +0.005×已购 PU 数量。取消无限次数的永久保留（NG 重置会清零），统计页删除「无限次数」整行。<br>
	<h3>v0.2.7</h3><br>
	重置链改为 AD/Tkspd — DS — Ctn — DB — TB — G — I（高层重置清低层所有内容）：Ctn 重置只清 DS 及之前、保留 DB/TB/G 与 CP，但清 CD 与 4 种资源；DB/TB/G/I 重置连带清 Ctn 全部。Ctn 层 NG2 前隐藏，NG1 时 AM 仍直连 I；CD 按钮横向间隔排列、文本调大，上方两行显示资源名与数量。<br>
	<h3>v0.2.6</h3><br>
	新层级连续（Ctn）：树链改为 AM→Ctn→I；CP gain = A8D effPcs^(A8D effPcs^0.5+0.1×lg(10+AM)^0.5)，门槛 A8D effPcs>1；4 个独立连续维度（i/√2/e/π）花 CP 买，产出 Continum/Square/exponent/circle；重置按钮上方只显示连续点数。<br>
	<h3>v0.2.5</h3><br>
	工程：sim 新增静态防坑自检（modFiles 顺序 / loader.async / head 外链 / 存储封装 / tooltip / side-note），精简 AGENTS 坑表；玩法无变化。<br>
	<h3>v0.2.4</h3><br>
	工程重构（玩法无变化）：core.js 按层拆成 9 个 core-*.js，加载顺序与 sim 自检同步；数值与公式不变。<br>
	<h3>v0.2.3</h3><br>
	NG2 新 Nerf：Nerf1.3 仅 NG1 生效、NG2 起失效；Nerf2.1 在 NG2 生效——所有 buyable 的效果购买数 ÷(1+0.04×NG点)、价格购买数 ×(1+0.04×NG点)。<br>
	<h3>v0.2.2</h3><br>
	NG 门槛改为逐档指定（2/4/6/9，下一档等 YG 给）；两个 NG 里程碑文案改为「解锁很多新的内容」；PU1.2 效果接 Tickspeed MultpP +0.02×PU 数量；Nerf1.1 指数改 NG 点、Nerf1.2 分母改 300+20×NG点²；游戏内说明页所有星号改乘号。<br>
	<h3>v0.2.1</h3><br>
	UI：删除 PU 主页全部说明文字与四个升级的 tooltip（只保留升级按钮，纯文案）。<br>
	<h3>v0.2.0</h3><br>
	NG / PU 说明页按草稿重写；NG 里程碑文本改为「解锁一些新升级、新层级、新机制、新削弱、新永久升级」并新增 2 NG 点同文案里程碑；PU1.2 定价 1e320 IP（花 IP、效果仍待定）；统计页文案精简并补 PU 永久保留一句。<br>
	<h3>v0.1.119</h3><br>
	UI 文案：NG 主页只留 NG 点（本层色放大）与重置按钮下方一句说明，删除其余文案；自动化主页删解锁数与解锁说明，自动化说明页补两句总述；复制品说明页标题去「花 IP」（纯文案）。<br>
	<h3>v0.1.118</h3><br>
	UI 文案：IPB1.1 按钮显示加成后 DBBase、IPB1.2 显示 AD MultpP；说明页补 ID 的 Startcost/Basecost/Basescale、删 IPB 小标题；复制品主页精简为三句（数量与 ID 倍率放大并上本层色）、两个 Buyable tooltip 只留有效购买数；无限挑战主页删目标文案（纯文案）。<br>
	<h3>v0.1.117</h3><br>
	UI：IPB/ID tooltip 只显示有效购买数、IPB 公式移入说明页、ID 按钮文字放大、无限层两里程碑交换显示顺序（纯文案/样式）。<br>
	<h3>v0.1.116</h3><br>
	UI 文案：DB/TB/G tooltip 加有效购买数；8 个层级 tooltip 只留名称；13 个挑战元数据按说明页重写；无限界面顶端改三句、底端清空；无限说明删「买 ID 不扣 IP」（纯文案）。<br>
	<h3>v0.1.115</h3><br>
	UI 调整：一键买满 / Tickspeed / DS / DB / TB / G 按钮文本加大；顶端只留反物质与产量（反物质用本层级颜色、数字放大）；DB 按钮显示当前倍率（纯文案/样式）。<br>
	<h3>v0.1.114</h3><br>
	UI 调整：维度按钮字号调大、维度/Tickspeed tooltip 只显示有效购买数、A0D 解锁前不显示、DS/DB/TB/G tooltip 精简、里程碑去掉 tooltip 与括号说明（纯文案/样式）。<br>
	<h3>v0.1.113</h3><br>
	IC8C 星系效果数量 ×0.2 → ×0.3；策略模拟的无限挑战改为遍历轮（未完成 IC 依次试、失败下轮重试）。<br>
	<h3>v0.1.112</h3><br>
	策略模拟工具修正四个漏算：inf 层 update 恢复（Power 不再恒 0）、C13B 被动 IP 入账、自动 13 解锁后开启、诊断 id 修正（不改玩法数值）。<br>
	<h3>v0.1.111</h3><br>
	策略模拟工具更新：测试时 DB/TB 不重置、自动化只开不关、IP 够就买 ID、IC 按 DB/TB/G 停滞 1min 放弃。<br>
	<h3>v0.1.110</h3><br>
	策略模拟工具更新：无限后立刻买 IU/IPB/RepU；1 IU 或 3 次 IPB 触发一轮挑战轮（未完成普通挑战依次试 1min），轮结束后回到无限。<br>
	<h3>v0.1.109</h3><br>
	策略模拟工具补 NG 流程：买够 PU 立刻 NG、NG0 忽略 TB / 不做无限与 IC（修正「没 NG 就无限」的错误模拟）。<br>
	<h3>v0.1.108</h3><br>
	新增策略流程模拟工具 tools/sim_strategy.mjs（不改玩法数值）。<br>
	<h3>v0.1.107</h3><br>
	条件效果写法统一：ADI_puHas 改走原生 hasUpgrade；IU3.3 的 update 守卫改走 ADI_iuOn（修复 C13C 绕过）。<br>
	<h3>v0.1.106</h3><br>
	代码全量重命名：ADL→ADI；存档锁存字段 ad*→adi*；购买数/价格购买数/有效购买数局部变量加内容前缀。<br>
	<h3>v0.1.105</h3><br>
	C7B 改为 A0D–A8D 各取 log10(100+该维数量)，9 项叠乘后 ^0.5，对所有反物质维度生效。<br>
	<h3>v0.1.104</h3><br>
	按新草稿重写 C / 无限 / 复制品 / 无限挑战四页说明；统计页说明清空，Auto 说明只留执行频率。<br>
	<h3>v0.1.103</h3><br>
	9 个说明页统一 pre 左对齐排版：字体 15px、长行自动折行不再横向滚动；其余 8 页也转为紧凑清单格式。<br>
	
	PU 四个升级按钮统一尺寸/字号，PU1.2 改用标准 title+description 字段。<br>
	<h3>v0.1.102</h3><br>
	- AM 说明页严格按新草稿重排（乘号改 *），改用 &lt;pre&gt; + 等宽字体 + text-align:left 实现网页内左对齐，换行与全角空格缩进原样保留。纯文案改动，不改数值。<br>
	<h3>v0.1.101</h3><br>
	- 其余 8 个说明页（Stat / Auto / NG / PU / C / I / Rep / IC）统一改为 AM 层的紧凑清单格式，按代码补全此前缺的项（IPB1.3、Rep 因子、IC6/IC7 分支、C13C 的 c3Penalty 公式等），并修正三处过时文案（NG 保留层含 auto、Rep 页 IC6/IC7 已接入、C8B 用 A8D 数量非有效数量）。纯文案改动，不改数值。<br>
	<h3>v0.1.100</h3><br>
	- AM 层「说明」页重写为紧凑公式清单格式（口径 → effpcs/costPcs/amt → 倍率 → 价格 → DB/TB/G → Ts → A0D → 产量），按代码补全此前缺的 IU / IC / IPB / Power / C9B·C11B·C13C 等修正项，并修正草稿三处笔误（DSMult 用 log10(A1D数量)、G 无 IC8C、DB/TB/G 价格用 costPcs）。纯文案改动，不改数值。<br>
	<h3>v0.1.99</h3><br>
	- IU3.1 改为「Tkspd 有效数量 +8×星系有效数量」（原价格 ÷log10(100+AM)^2），价格改为 1e270 IP（原 9961）。加项在 C9C/IC3C 之前并入 Ts 有效数量。<br>
	<h3>v0.1.98</h3><br>
	- IU3.2 公式改为 0.4×(log10(10 + IP))^0.4（原 0.1×(log10(IP))^0.25）；IP=0 时加项为 0.4，不再按 0 处理。价格仍 1e233 IP。<br>
	<h3>v0.1.96</h3><br>
	- 无限层新增里程碑「TB 购买数达到 30」：达成后 TB 重置保留反物质数量（达成一次永久锁存，TB 次数被星系/无限重置清零也不失效，只在 NG 重置时清除）。里程碑状态在 TB 卡片悬停显示；与 C12B 保留 DB 可叠加。<br>
	<h3>v0.1.95</h3><br>
	- IC8C 改为：无限力量效果指数 ×0（效果归 1）、星系效果数量 ×0.2、DB 效果数量 ×星系效果数量；移除原「ID 倍率 ×0」。IC8B 完成奖励「自动 I8D + Power 指数 +0.5」不变。<br>
	<h3>v0.1.94</h3><br>
	- PU0.1 现对无限维度 ID1–ID8 也生效：与反物质维度同款两项，ID倍率 × (1+0.25×该ID effpcs)^2 × (1+0.1×8个ID effpcs总和)，两组各自独立求和（需买 PU0.1）。<br>
	<h3>v0.1.93</h3><br>
	- A0D 倍率清单重定：吃维度提升 DBMult、C2B、C3B、C7B、无限力量、PU0.1 第二个部分（全体项 1+0.1×8维总有效数，需买 PU0.1）、PU0.2、IU1.1、IU2.3 与 IC4B（整体 ^0.5 后再 ^1.05）；移除 C3C 惩罚，不吃 IC4C 与专属倍率。<br>
	<h3>v0.1.92</h3><br>
	- 性能：修复自动购买 DB 掉帧——免费模式（AM 超门槛）下维度与 Tickspeed 买满改用二分批量跳级，一次写入替代逐次循环最多 2000 次；并去掉 DB / 星系 / TB 购买时重复的全层 tmp 刷新。C10B 免费 + 自动 DB 场景 20 tick 从约 61ms 降到约 19ms，购买结果与逐次买满一致。<br>
	<h3>v0.1.91</h3><br>
	- 界面排版：A0D 显示块移到反物质层 Tickspeed 按钮左边；自动化页改为显式分组——Tickspeed + A1D–A8D 两行、自动献祭/DB/TB/G 一行、被动 IP + I1D–I8D 两行，组间空一行。<br>
	<h3>v0.1.90</h3><br>
	- PU1.1 实装：花 1e85 IP 解锁第 0 反物质维度 A0D（初始数量 1）。A0D 自产 = 数量^0.5 × (全体维度倍率)^0.5，不吃 Tickspeed；A0D 数量乘进 Tickspeed 倍率。全体倍率 = DBMult × PU0.2 × Power × IU1.1 × IU2.3 × C2B × C3B × C7B × C3C 惩罚，再整体 ^0.5；专属倍率不作用于 A0D。<br>
	<h3>v0.1.89</h3><br>
	- IC6 与 IC7 除自动化外的效果互换：IC6C 变「Rep 效果改除数 + 复制品升级 pcs=10」、IC6B 变「复制速度 ×Ts^0.25」；IC7C 变「Power 指数 ÷5 + ADMult ×Rep^0.5」、IC7B 变「无限重置保留复制品」。自动 I6D / 自动 I7D 不变。<br>
	<h3>v0.1.88</h3><br>
	- IC5C 价格 pcs ×1.5 的范围从 AD/Ts/DB/TB/G 缩小为 DB/TB/G；IPB1.1 系数 0.25→0.2。<br>
	<h3>v0.1.86</h3><br>
	- IU1.2 改为 AD 价格 ÷(1+IP)（原 ÷(1+无限次数)^2）；IU1.3 加成 +1→+2（TB 第一效果系数 4→6）。<br>
	<h3>v0.1.85</h3><br>
	- 修复 8 张无限维度卡片的「倍率」只显示基础 IDMult（漏掉 Rep 因子与 IC1B），改为显示实际生效的完整倍率，与产量同源。<br>
	<h3>v0.1.84</h3><br>
	- IC1B 倍率改为对所有开启对应自动化的 ID 生效（原依赖 IC1 完成状态，NG 后失效）；IU2.3 公式改为 IP^0.1×(lg(100+IP))^2。<br>
	<h3>v0.1.83</h3><br>
	- 修复 C13B 的「本次无限最高 DB 峰值」被 DB / G / TB 重置清零的 bug（IU3.3 因此拿不到加成）；C3B 的本次无限计时一并保留。<br>
	<h3>v0.1.82</h3><br>
	- 无限升级按钮显示统一为「当前：」；小于 1 的价格系数（IU1.2 / IU3.1）改显示倒数避免精度问题；IU3.3 显示 +[n]/s。<br>
	<h3>v0.1.81</h3><br>
	- IU2.1 改为 effPcs + 2×log10(1+无限次数)；IU2.3 的 IP^0.1→IP^0.04；无限次数加入统计且永不重置（NG 也保留）；IU1.2/IU3.1 按钮显示倍率形式。<br>
	<h3>v0.1.80</h3><br>
	- C9B Tickspeed MultpP 加成 +0.02→+0.01；C11B 星系第一效果系数加成 +0.01→+0.005。<br>
	<h3>v0.1.78</h3><br>
	- 星系参数改 4.1/4.5/0.8；Nerf1.3 改为星系价格 pcs ×1.11；Rep 升级首价 1e70 IP；ID6-8 起始 1e100/1e150/1e240；无限力量 ^4→^2.5；IC3B 底数 +0.005；IC5B DB/TB/G 效果 pcs ×1.05；IC6C 力量指数 ÷5。<br>
	<h3>v0.1.76</h3><br>
	- 取消 Nerf1.1 的价格购买数 ×1.05；新增 Nerf1.3：Tickspeed 与星系的效果购买数 ×0.9。<br>
	<h3>v0.1.75</h3><br>
	- Nerf1.1 新增：所有反物质维度与 Tickspeed 的价格购买数 ×1.05；AD/Ts/ID/Rep 价格 Basescale 除数 8→7；ID1–8 价格参数与 Rep 升级系数调整。<br>
	<h3>v0.1.74</h3><br>
	- AI 文档收敛为 1 份速览 + 3 份参考，删去交接与提示词模板；完整坑表转入 git 历史。<br>
	<h3>v0.1.73</h3><br>
	- AI 文档集中到 docs-ai 并精简约一半：常驻速览瘦身，规则/命名/交接/引擎手册按需查阅；同步修正维度价格与复制品口径的文本偏差。<br>
	<h3>v0.1.72</h3><br>
	- 游戏规则与公式迁至 docs/GAME-MECHANICS.md 并精简；HANDOFF 只保留交接与工程约定。<br>
	<h3>v0.1.71</h3><br>
	- 清理 HANDOFF 过时状态描述与已完成待办；更新日志只保留玩法/数值/机制变更。<br>
	<h3>v0.1.70</h3><br>
	- DB / TB / G 价格公式改为 Startcost + Basecost×pcs + (ScaleBase×pcs)^2；参数 DB 2/1.25/0.2、TB 3/2/0.4、G 5.05/4.25/0.75。<br>
	<h3>v0.1.69</h3><br>
	- C8C：献祭重置所有维度（A1D–A8D 购买次数 + 生产累积全清），倍率仍为 当前 × 获得。<br>
	
		- 任何挑战中（普通 / 无限）进行无限重置都不获得 IP；重置本身照常执行。<br>
	
		- 常量：星系价格 4.5/3.5→4.25/3.75；PU0.2 指数 0.5→0.75。<br>
	<h3>v0.1.68</h3><br>
	- 修复：免费模式下 AD / Tickspeed 按钮价格改为与实际购买同源（原先多显示一级）。<br>
	
		- TB 第二效果指数 0.5 → 0.75（系数 10 不变）。<br>
	<h3>v0.1.67</h3><br>
	- 星系价格 Startcost 5→4.5 / Basecost 3→3.5。<br>
	
		- TB 第二效果 12×TB^0.75 → 10×TB^0.5（C12C 的 −6 不变）。<br>
	<h3>v0.1.66</h3><br>
	- 修复：DB 重置后不再重复弹「里程碑达成」窗（本层重置保留里程碑数组）。<br>
	
		- 修复：一键买满恢复；免费=只免花费、不免价格门槛——反物质不足时按钮变灰、买满停在买得起的最高等级。<br>
	<h3>v0.1.65</h3><br>
	- 免费购买里程碑改为「达成一次即锁存」：AM 免费在无限重置 / NG 重置后失效，ID 免费只在 NG 重置后失效（本层重置不失效）。<br>
	
		- 免费模式下 AD/Ts 按钮价格改为显示当前购买数 +1 对应的价格。<br>
	
		- 复制品两条升级价格分母 (pcs÷10) 改为 (pcs÷8)。<br>
	<h3>v0.1.64</h3><br>
	- 反物质 >1.79e308 后 AD/Ts 按钮价格改为显示「下次买满会跳到的等级」的价格。<br>
	
		- IP >1e1000 后买 ID 不消耗 IP；免费购买效果做成里程碑（a 层 AM 免费 / inf 层 ID 免费）。<br>
	<h3>v0.1.62</h3><br>
	- Geffect1 改为 0.015 × (1+G)^1.5（G=0 时也有 0.015 加成）；C11B 的系数 +0.01 不变。<br>
	<h3>v0.1.61</h3><br>
	- 星系第一效果系数 0.01→0.02（C11B 的 +0.01 奖励不变）。<br>
	<h3>v0.1.59</h3><br>
	- 复制品数量下限改为 1；ID 价格指数 ^1.7→^2；新增 NG1 开局存档（PU0.1 / PU1.1，最高反物质 1e400，游玩 1h）。<br>
	<h3>v0.1.58</h3><br>
	- 免费购买改为一次跳到当前反物质能买得起的最高 AD / Tickspeed 等级（二分求上限，不逐单位循环）；价格函数支持对假设等级求价。<br>
	<h3>v0.1.57</h3><br>
	- 反物质超过 1.79e308 后购买 AD / Tickspeed 不扣反物质（等于门槛仍扣）。自动化买满优化：买不起提前跳过、单次购买价格只算一次、每 tick 末尾只刷一次 tmp。<br>
	<h3>v0.1.55</h3><br>
	- 自动化提效：A1D–A8D / Tickspeed 买满改为每帧；重置类 / DS / ID 检查间隔 0.25s→0.05s；DB/TB/G 同时可买时按 G > TB > DB 顺序各自买满。<br>
	<h3>v0.1.53</h3><br>
	- IC1B 改为 ID倍率 ×log10(Tickspeed 效果)；Nerf1.1 改 AD Basecost ×(3×5^序号)^(1+0.5NG)、Tickspeed Basecost ×4^(1+0.5NG)；TB 系数 8→4 / 20→12、C12C −15→−6、IU1.3 +2→+1；同步 YG 新 IU 价格，9 张 IU 卡显示实际效果值。<br>
	<h3>v0.1.52</h3><br>
	- 维度提升（DB）不再重置 TB：保留 DB / TB / 星系次数与 dsCount。<br>
	<h3>v0.1.51</h3><br>
	- C13 被动 IP 归为自动化（开关开启即生效、跨 NG），无限次数增加才是挑战奖励。<br>
	
		- 无限挑战 IC1–IC8 实装：目标 1e(308×n²)；进行中限制与完成奖励按 YG 数值接入；自动 I1D–I8D / 自动 DS 加入自动化页（共 22 个开关）。<br>
	<h3>v0.1.50</h3><br>
	- 自动化层实装：C1–C13 完成时永久解锁对应开关（player.auto.owned），开关在自动化页显示并可随时开/关；auto 层加入 NG 保留层，已解锁自动化永久保留、挑战倍率奖励仍随 NG 失效。<br>
	<h3>v0.1.49</h3><br>
	- 同步 YG 改动：C2B 的 G 系数 1.5→0.5；NG / PU / AM / 无限 / 挑战说明页文案精简，挑战目标文案去空格；NG 里程碑文案补上 TB。<br>
	<h3>v0.1.43</h3><br>
	- C1C / C7C 数量口径改按效果 pcs（effPcs）：A1D 数量 = (pcs×0.5)^0.5，奇数维度数量 = (pcs×0.5)^0.75。<br>
	<h3>v0.1.42</h3><br>
	- 普通挑战 C1–C13 实装：13 张挑战卡（目标 1.79e308 反物质），进出做 fullReset（不给 IP / 无限次数）；完成数驱动自动购买与各项永久奖励。<br>
	
		- CnC：数量/效果数打折、倍率 ÷3^序号、买后倍率 0.1% 每秒 +0.1%、MultpP^0.75、costPcs ×1.25、A7D/A8D ×0、奇数维度链式、DB/星系失效、Ts 减半、TB 系数 −15、IU 全失效等。<br>
	
		- CnB：AD Startcost ÷4^完成数、倍率 ×(1+DB×0.1+TB×0.25+G×0.5)^2、自动 A1D–A8D/Ts/DB/G/TB、C13B 被动 IP 与无限次数获取（DB 峰值^0.75）。<br>
	
		- Rep 倍率按 YG 改动同步为 (lg(10+Rep))^3。<br>
	<h3>v0.1.41</h3><br>
	- 复制品 Rep 实装：初值 1，两条升级花 IP；间隔 2×(1+0.01×lg(1+Rep))×2^(lg(1+Rep)/500)×0.95^pcs，能力 1+pcs/100，每间隔秒数量×能力。<br>
	
		- 价格 RepU1 = 10^(50+20×pcs+(pcs÷10)^2)、RepU2 = 10^(50+10×pcs+0.2×(pcs÷10)^1.5)；Rep 倍率 (lg(10+Rep))^3 接进 ID 倍率。<br>
	
		- 无限重置清 Rep 数量与计时、等级保留。<br>
	<h3>v0.1.40</h3><br>
	- 无限维度产量按 YG 定：「效果就是 IDMult」，删除旧版 ADI_prodFactor() 带来的固定 ×2.5；产量 = amt × IDMult（仍不吃 Tickspeed）。<br>
	
		- 界面 tooltip「效果 = IDMult = MultpP^effPcs」、主页/说明同步。<br>
	<h3>v0.1.38</h3><br>
	- 9 个无限升级 IU1.1–3.3：固定价格、一次性买断（原生 upgrades，花 IP）；新增「无限次数」player.inf.times，每次无限重置 +1，IU3.3 还会每秒自动加 1%。<br>
	
		- 效果：IU1.1 AD倍率×log10(10+游玩分钟)；IU1.2 AD价÷(1+无限次数)^2；IU1.3 TB第一系数+2；IU2.1 AD effPcs+log10(1+无限次数)；IU2.2 Tkspd×2^完成挑战数；IU2.3 AD倍率×IP^0.1×log10(100+IP)；IU3.1 TS价÷log10(100+AM)^2；IU3.2 DB/TB/G Startcost−1.5；IU3.3 每秒自动次数。<br>
	<h3>v0.1.37</h3><br>
	- 无限升级 IPB1.1–1.3：花 IP 买，效果分别抬 DBMult 底数 ×(1+0.5×effPcs^0.25)、ADMult 底数 ×(1+0.25×effPcs^0.5)、IP gain ×2^effPcs。<br>
	
		- 价格：IPB1.1 = (1+costPcs)^(1+costPcs^0.75)、IPB1.2 = 10^(costPcs²)、IPB1.3 = 16^(costPcs^1.1)。<br>
	<h3>v0.1.36</h3><br>
	- 无限维度 ID1–ID8 实装：数值照旧版 v0.1.20（multpP 15..50、start/base/scale 逐维给定）。<br>
	
		- 价格 = Startcost × Basecost^costPcs × Basescale^((costPcs/5)^1.7)；效果 = IDMult = MultpP^effPcs；产量 = amt × IDMult（不吃 Tickspeed）。<br>
	
		- 链式生产 ID8→…→ID1→Infinity Power；AD 倍率 × max(1,power)^4；无限重置时等级保留、数量回到价格次数、power 清零。<br>
	
		- Rep / IC 相关倍率因子暂不接（对应层仍是占位）。<br>
	<h3>v0.1.35</h3><br>
	- 无限重置门槛落地：当前反物质 ≥ 1.79e308 才能重置（此前无条件）。<br>
	
		- IP 公式与重置范围不变：IP = 10^(log10(当前反物质) ÷ (300 + 20×NG点))；完全重置 AM 层，不重置挑战层。<br>
	<h3>v0.1.34</h3><br>
	- NG 重置门槛改为「已购买 PU 数 ≥ 需求数」：需求初值 = 当前已解锁 PU 数，每次 NG 后 += 本次新解锁的 PU 数（NG1 解锁 2 个 → 需求 2→4）。<br>
	
		- 价格待定的 PU 计入需求（YG 指定）——PU1.1/PU1.2 给价格前会卡住第二次 NG；NG 页与按钮改显示「已购 X / 需求 Y」。<br>
	<h3>v0.1.28</h3><br>
	- 新增 <b>TB（Tickspeed Boost / 计数频率强化）</b>：花 A8D 购买，按钮排在 DB 与星系之间。<br>
	
		- 解锁条件：<b>1 NG 点里程碑</b>；价格 = 2 + 2×costPcs + (1 + 0.1×costPcs)^2。<br>
	
		- 重置 <b>DB 及 DB 之前</b>的一切（维度 / Tkspd / DS / DB / 反物质），保留 TB 与星系；<b>星系会重置 TB</b>。<br>
	
		- 没有 MultpP；效果加在 Tkspd 的有效购买数上：第一效果 +8×TB，第二效果 +20×TB^0.5，按钮显示总效果。<br>
	<h3>v0.1.27</h3><br>
	- 无限（I）层实装：重置<b>反物质层（AM）的所有内容</b>（维度购买次数与生产累积、Tkspd、DS、DB、星系、反物质归 0），<b>不重置挑战层</b>。<br>
	
		- IP 收益 = 10^(log10(当前反物质) ÷ (300 + 20 × NG点))，即 Nerf1.2 的公式（NG 点越多 IP 越少）。<br>
	
		- 无限层在「1 NG 点」里程碑后显示；门槛 YG 尚未给定，目前无条件可重置；IP 存在 player.inf.points，NG 会把它清掉。<br>
	<h3>v0.1.26</h3><br>
	- 永久升级重新编号（只改显示名，存档不动）：PU1.1/1.2 → <b>PU0.1/0.2</b>，PU2.1/2.2 → <b>PU1.1/1.2</b>。<br>
	
		- <b>Nerf1.1</b> 生效：AD 的 Basecost × (2 + 序号²)^(1 + NG点) —— 1 NG 点后所有维度变贵。<br>
	
		- <b>Nerf1.2</b> 生效：IP gain = 10^(log10(当前反物质) ÷ (300 + 20 × NG点)) —— 分母随 NG 点变大，IP 变少（无限层实装后接上）。<br>
	<h3>v0.1.25</h3><br>
	- NG 门槛实装：<b>已购买当前所有 PU</b> 才能 NG；价格待定的 PU 不计入门槛（避免死锁），NG 页会写出还差哪几个。<br>
	
		- NG 里程碑上线：<b>1 NG 点</b> → 无限 / 复制品 / 无限挑战 三层开始显示，Nerf1.1、Nerf1.2 开始生效，PU2.1、PU2.2 开始显示。<br>
	
		- Nerf1.1 / Nerf1.2 与 PU2.1 / PU2.2 先做占位（效果/价格待 YG 给定），Nerf 现为 ×1 且未挂载到任何公式。<br>
	<h3>v0.1.24</h3><br>
	- 新游戏（NG）层实装：每次 NG 重置 <b>+1 NG 点</b>；重置 stat / pu / ng 之外的所有层级（反物质全部内容、挑战、无限、复制品、无限挑战、自动化），反物质归 0 由保底补回。<br>
	
		- 保留项：游玩时间、历史最高反物质、已买的 PU、NG 点；NG 点存在 player.ng.ngPoints，任何重置都不减少。<br>
	
		- NG 点的用途与重置门槛 YG 尚未给定——目前只累计显示、无条件可点。<br>
	<h3>v0.1.23</h3><br>
	- Tickspeed 按钮新增一行「每个有效购买数 ×Tkspd_upg_effect」，悬停提示同步说明每级倍率。<br>
	<h3>v0.1.21</h3><br>
	- 调整各层配色：AM 浅绿、C 更浅的绿、I 土黄、IC 更浅的土黄、Rep 天蓝、PU 灰、NG 白。<br>
	<h3>v0.1.20</h3><br>
	- 永久升级 PU1.1（1e67 反物质）：所有维度倍率 ×(1 + 0.2 × 自己的 effpcs)^2。<br>
	
		- 永久升级 PU1.2（1.79e308 反物质）：所有反物质维度倍率 × log10(历史最高反物质)，倍率显示在按钮上。<br>
	
		- 新增 player.maxPoints（历史最高反物质）；它和游玩时间永不重置，统计页已标出。<br>
	<h3>v0.1.19</h3><br>
	- 新增测试工具「游戏倍速」：统计页 8 档按钮（1–1000）+ 快捷键 [ 减速 / ] 加速 / 0 复位，走引擎原生 devSpeed。<br>
	
		- 反物质页在倍速 ≠ 1 时显示「测试倍速 ×N」提示；统计说明页补原理与注意事项。<br>
	<h3>v0.1.18</h3><br>
	- 快捷键 M = 一键买满（引擎原生 hotkeys，输入框内不会触发）。<br>
	
		- 修正星系卡提示里过期的「反物质保留」文字。<br>
	
		- HANDOFF 新增「数值 / 公式 / 文本位置索引」，方便手动调平衡与改文案。<br>
	<h3>v0.1.17</h3><br>
	- 新增「一键买满」：用引擎 buyMaxBuyable 把 8 个维度和 Tkspd 各买到买不起为止。<br>
	
		- 反物质页重排：Tkspd 加宽独立一行（右侧一键买满），8 个维度 4×2，DS/DB/星系隔开单独一行。<br>
	<h3>v0.1.16</h3><br>
	- 星系也重置反物质（归 0，由保底补回）。<br>
	
		- DB 与星系的重置保留 DB/星系次数与献祭次数。<br>
	<h3>v0.1.15</h3><br>
	- 新机制：星系 G —— 花 A8D，重置所有维度/Tkspd/DS/DB（反物质保留）。<br>
	
		- Geffect1 = 0.01×G^1.25，Geffect2 = 1.01^G；Tkspd_upg_effect = (1.13 + Geffect1) × Geffect2。<br>
	
		- Tkspd 效果由 1.13^effpcs 改为 Tkspd_upg_effect^effpcs（G=0 时数值不变）。<br>
	<h3>v0.1.14</h3><br>
	- DB 改为花费 A8D（不是反物质），线性项与平方项统一用价格购买数 costPcs。<br>
	
		- 新增保底：没有 A1D 又买不起 A1D 时，自动把反物质补到 1 个 A1D 的价格。<br>
	<h3>v0.1.13</h3><br>
	- 新机制：维度提升 DB —— 重置所有维度/Tkspd/反物质（反物质回 10），DBMult = 2.5^effpcs 乘在所有维度倍率上。<br>
	
		- DBcost = 1 + 1.2×costPcs + (1 + 0.05×pcs)^2；DB 次数保留、DSMult 保留。<br>
	<h3>v0.1.12</h3><br>
	- 维度献祭改为只清 A1D–A7D 的生产累积，购买次数保留（价格不回落，数量降到有效购买数）。<br>
	
		- 献祭按钮文案简化：只显示本次倍率与当前倍率，条件不满足时不可点。<br>
	<h3>v0.1.11</h3><br>
	- 新机制：维度献祭 DS —— 清 A1D–A7D 数量，获得 DSMult = (log10(A1D数量) ÷ 10)^2，乘在 A8D 倍率上。<br>
	
		- DS 条件：有 A8D 且本次倍率高于上次；存档 player.a.dsMult（初值 1）/ dsCount。<br>
	<h3>v0.1.10</h3><br>
	- 数量口径定案：A[n]D数量 = effpcs + 上一维度生产出来的数量；数量不再单独存储（生产累积存 prod1–8），买维度只涨购买次数。<br>
	<h3>v0.1.9</h3><br>
	- 维度倍率 ADMult = MultpP^effpcs；产量 = 数量 × ADMult × Tkspd。<br>
	
		- 计数频率实装：MultpP 1.13 / 价格 1 × 20^costPcs × 2.5^((costPcs÷5)^1.7)，效果 1.13^effpcs。<br>
	<h3>v0.1.8</h3><br>
	- 维度价格实装：A[n]Dcost = Startcost × Basecost^costPcs × Basescale^((costPcs ÷ 5)^1.7)。<br>
	
		- 每维的 MultpP / Startcost / Basecost / Basescale 与价格函数各自单列（A1D–A8D 共 8 组），不共用参数表。<br>
	<h3>v0.1.7</h3><br>
	- 反物质层实装结构：8 个反物质维度（A1D–A8D）+ 计数频率（Tkspd）。<br>
	
		- 产量：A1D→反物质，A(n)D→A(n−1)D，8 个维度都 × Tkspd；数量存 amt1…amt8。<br>
	
		- 价格与 Tkspd 效果数值待定：未给时按钮禁用、显示「待定」。<br>
	<h3>v0.1.3</h3><br>
	- 四类数量定口径：购买次数（pcs）/ 有效购买数（effPcs）/ 价格购买数（costPcs）/ 数量（amt）。<br>
	
		- 价格只读 costPcs、效果只读 effPcs、生产只读 amt。<br>
`

let winText = `待 YG 给定。`

// 副作用函数清单：不在引擎 activeFunctions 白名单里的函数必须登记在此，否则会被每 tick 误调
var doNotCallTheseFunctionsEveryTick = []

function getStartPoints() {
	return new Decimal(modInfo.initialStartPoints)
}

function canGenPoints() {
	return true
}

// 主资源产量。由 core.js 提供 ADI_pointGen()；未实现时返回 0（骨架阶段不产出）
function getPointGen() {
	if (typeof ADI_pointGen !== "function") return new Decimal(0)
	return ADI_pointGen()
}

function addedPlayerData() {
	// player 根字段（不属于任何层 → 任何 layerDataReset 都不会清）
	// maxPoints = 历史最高反物质：PU1.2 的效果读它，统计页展示它；只涨不跌
	// ⚠️ 要写成 Decimal，getStartPlayer → fixSave → fixData 才会在读档时把字符串转回 Decimal
	return {
		maxPoints: new Decimal(0),
		// 免费购买里程碑的达成标记：一旦达成一次就锁存（跨本层重置保留），只在更高层重置时清除。
		// adiAmFree：a 层「反物质 > 1.79e308 → AD/Ts 免费」，在 inf 无限重置 / NG 重置时清。
		// adiIdFree：inf 层「IP > 1e1000 → ID 免费」，只在 NG 重置时清。
		// adiDbKeepG：inf 层里程碑「DB 购买数达到 75 → DB 保留级别提高到 G」，跨 TB/星系/无限重置保留，只在 NG/E 重置时清。
		adiAmFree: false,
		adiIdFree: false,
		adiDbKeepG: false,
		// Continuum 开关：玩家自选，跨所有重置保留（QoL 性质，不属于任何里程碑）
		adiContinuumOn: false,
	}
}

// 引擎 overlay-head 原生钩子：渲染在顶端反物质/每秒产量下方
var displayThings = ["QQ: 226885014"]

function isEndgame() {
	return false
}

var backgroundStyle = {}

function maxTickLength() {
	return 3600
}

// 旧存档迁移：机制逐批实装后再按需写（每次改存档结构时记得在这里补迁移）
function fixOldSave(oldVersion) {
	// v0.1.33：NG 点从自定义字段 player.ng.ngPoints 迁到 ng 层原生资源 player.ng.points。
	// 新存档的 startData 已有 points；旧存档只有 ngPoints → 搬过去并删旧字段，避免两处并存。
	if (player && player.ng) {
		if (player.ng.points === undefined && player.ng.ngPoints !== undefined) {
			player.ng.points = new Decimal(player.ng.ngPoints)
		}
		delete player.ng.ngPoints
	}
	// 挑战 ID 改为 3+3+3+3+1：旧 51(c12)→43，旧 52(c13)→51
	if (player && player.ch && player.ch.challenges) {
		const c = player.ch.challenges
		if (c[51] !== undefined && c[43] === undefined) { c[43] = c[51]; delete c[51] }
		if (c[52] !== undefined) { if (c[51] === undefined) c[51] = c[52]; delete c[52] }
		if (player.ch.activeChallenge === 51) player.ch.activeChallenge = 43
		else if (player.ch.activeChallenge === 52) player.ch.activeChallenge = 51
	}
}
