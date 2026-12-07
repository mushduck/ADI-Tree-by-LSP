/* 层测试：连续层 Ctn / CD / CBuyable / CU / 重置链
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // 连续层 Ctn：CP gain / 门槛 / 4 CD 价格效果产量 / 购买 / 重置范围
  p.ng.points = new Decimal(0);
  p.a.buyables[24] = new Decimal(0);
  p.points = new Decimal("1e40");
  if (sandbox.ADI_canCtn()) fails.push("A8DeffPcs=0 时不该能连续重置");
  if (!sandbox.ADI_ctnGain().eq(0)) fails.push("未达门槛时 CP gain 应为 0");
  p.a.buyables[24] = new Decimal(4);
  if (!sandbox.ADI_canCtn()) fails.push("A8DeffPcs=4 时应能连续重置");
  var ctnA8 = new Decimal(4);
  var ctnRoot = ctnA8.pow(0.5);
  var ctnWant = ctnRoot.pow(ctnRoot);
  if (!sandbox.ADI_ctnGain().sub(ctnWant).abs().div(ctnWant).lt(1e-9)) {
    fails.push("CP gain 公式不符：期望 " + ctnWant.toString() + "，实为 " + sandbox.ADI_ctnGain().toString());
  }
  // 4 CD 常量：价格 = start×base^pcs×scale^((pcs/7)^2)，效果 = mult^effPcs，产量 = amt×效果
  var cdMult = [new Decimal(1.25), new Decimal(2).sqrt(), new Decimal(1).exp(), new Decimal(Math.PI)];
  var cdStart = [1, 128, 5000, 2e5], cdBase = [25, 300, 2560, 2e5], cdScale = [5, 9, 36, 100];
  p.ctn.points = new Decimal("1e300");
  for (let i = 1; i <= 4; i++) {
    const id = sandbox.ADI_cdBuyableId(i);
    p.ctn.buyables[id] = new Decimal(0);
    const cost0 = new Decimal(cdStart[i - 1]);
    if (!sandbox.ADI_cdCost(i).sub(cost0).abs().lt(1e-9)) fails.push("CD" + i + " 首价应为 " + cost0.toString());
    p.ctn.buyables[id] = new Decimal(2);
    const cost2 = cdStart[i - 1] * Math.pow(cdBase[i - 1], 2) * Math.pow(cdScale[i - 1], Math.pow(2 / 7, 2));
    if (!sandbox.ADI_cdCost(i).sub(cost2).abs().div(cost2).lt(1e-9)) fails.push("CD" + i + " pcs=2 价格不符");
    if (!sandbox.ADI_cdMult(i).sub(cdMult[i - 1].pow(2)).abs().div(cdMult[i - 1].pow(2)).lt(1e-9)) fails.push("CD" + i + " 效果应为 mult^2");
    p.ctn["res" + i] = new Decimal(0);
    sandbox.ADI_cdProduce(1);
    const wantRes = new Decimal(2).times(cdMult[i - 1].pow(2));
    if (!sandbox.ADI_cdRes(i).sub(wantRes).abs().div(wantRes).lt(1e-9)) fails.push("CD" + i + " 产量应为 amt×效果");
  }
  // 购买扣 CP、pcs+1
  p.ctn.points = new Decimal("1e300");
  sandbox.ADI_buyCd(1);
  if (!sandbox.ADI_pcs("ctn", 11).eq(3)) fails.push("买 CD1 后 pcs 应为 3（原 2+1）");
  if (!sandbox.ADI_ctnPoints().eq(new Decimal("1e300").sub(new Decimal(1).times(25).times(Math.pow(2, Math.pow(3/7,2)))))) {
    fails.push("买 CD1 应扣 CP = 当前价格");
  }
  // 重置链 AD/Tkspd —— DS —— Ctn —— DB —— TB —— G —— I（YG 2026-12-01 定）
  // Ctn 重置：清 DS 及之前（AD/Tkspd/DS + 反物质），保留 DB/TB/G；同级保留——自己的 CP/CD/res/升级都不清
  p.inf.points = new Decimal("1e50");
  p.a.buyables[11] = new Decimal(3);
  p.a.buyables[31] = new Decimal(3);
  p.a.dsMult = new Decimal(5);
  p.a.buyables[32] = new Decimal(2);   // DB
  p.a.buyables[34] = new Decimal(4);   // TB
  p.a.buyables[33] = new Decimal(6);   // G
  p.ctn["res1"] = new Decimal("1e9");
  p.ctn.points = new Decimal(50);   // 未达 100 CP 里程碑 → Ctn 保留级别 = 2
  p.ctn.upgrades = [11];            // 同级保留：CU 升级不该被 Ctn 重置清掉
  sandbox.ADI_onCtnPrestige();
  if (!p.points.eq(0)) fails.push("Ctn 重置后反物质应归 0");
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.dsMult.eq(1)) {
    fails.push("Ctn 重置应清 AD/Tkspd/DS（DS 及之前）");
  }
  if (!p.a.buyables[32].eq(2) || !p.a.buyables[34].eq(4) || !p.a.buyables[33].eq(6)) {
    fails.push("Ctn 重置不该清 DB/TB/G（Ctn 在 DB 之下）");
  }
  // YG 2026-12-02 同级保留：Ctn 重置(2) 不清 Ctn 自己的 CP/CD/res/升级
  if (!sandbox.ADI_ctnPoints().eq(50)) fails.push("Ctn 重置应保留 CP 50，实为 " + sandbox.ADI_ctnPoints().toString());
  if (!p.ctn.buyables[11].eq(3) || !p.ctn.res1.eq("1e9")) fails.push("Ctn 重置应保留 CD 购买数与 4 种资源");
  if (p.ctn.upgrades.indexOf(11) < 0) fails.push("Ctn 重置应保留自己的升级（CU）");
  if (!sandbox.ADI_infPoints().eq("1e50")) fails.push("Ctn 重置不该清 IP");
  // 连续次数保留级别=Ctn(2)：本层重置累加（旧+1），DB 及以上重置清回初值 1
  p.ctn.times = new Decimal(7); p.ctn.upgrades = [];   // CU2.1 未买 → gain=1
  sandbox.ADI_onCtnPrestige();
  if (!sandbox.ADI_ctnTimes().eq(8)) fails.push("Ctn 重置后连续次数应 7+1=8，实为 " + sandbox.ADI_ctnTimes().toString());
  sandbox.ADI_doDBReset();
  if (!sandbox.ADI_ctnTimes().eq(1)) fails.push("DB 重置应清连续次数回初值 1，实为 " + sandbox.ADI_ctnTimes().toString());
  p.ctn.times = new Decimal(1);
  // 通用保留级别框架：初始所有层级/机制的保留级别 = 重置级别；YG「同级保留」→ resetLevel > keepLevel 才清
  if (sandbox.ADI_isResetBy("db", 3) !== false || sandbox.ADI_isResetBy("ctn", 2) !== false ||
      sandbox.ADI_isResetBy("ctn", 3) !== true) fails.push("同级判定应严格 >：同级不清、更高层才清");
  if (sandbox.ADI_baseKeepLevel("ctn") !== 2 || sandbox.ADI_baseKeepLevel("db") !== 3 ||
      sandbox.ADI_baseKeepLevel("tb") !== 4 || sandbox.ADI_baseKeepLevel("g") !== 5 ||
      sandbox.ADI_baseKeepLevel("i") !== 6 || sandbox.ADI_baseKeepLevel("ad") !== 0 ||
      sandbox.ADI_baseKeepLevel("ds") !== 1) fails.push("重置级别表初始值与 AD0/DS1/Ctn2/DB3/TB4/G5/I6 不符");
  // 侧栏四层（NG / PU / QoL / 统计）：重置级别与保留级别都视为 99，不参与层级链
  for (const sideId of ["ng", "pu", "auto", "stat"]) {
    if (sandbox.ADI_baseKeepLevel(sideId) !== 99 || sandbox.ADI_keepLevel(sideId) !== 99) {
      fails.push(sideId + " 的重置/保留级别应为 99，实为 " + sandbox.ADI_baseKeepLevel(sideId) + "/" + sandbox.ADI_keepLevel(sideId));
    }
    if (sandbox.ADI_isResetBy(sideId, 7) !== false) fails.push(sideId + " 不该被最高游戏层级 E(7) 重置");
  }
  // 三类挑战保留级别 = I(6)（YG 2026-12-03）；支线 ER/EC/Dlt = E(7)；E 重置列表由 ADI_isResetBy 统一判定
  if (sandbox.ADI_baseKeepLevel("ch") !== 6 || sandbox.ADI_baseKeepLevel("ic") !== 6 ||
      sandbox.ADI_baseKeepLevel("cc") !== 6 || sandbox.ADI_baseKeepLevel("er") !== 7 ||
      sandbox.ADI_baseKeepLevel("ec") !== 7 || sandbox.ADI_baseKeepLevel("dlt") !== 7) {
    fails.push("保留级别应为 ch/ic/cc=6、ER7 / EC7 / Dlt7");
  }
  var eResetIds = sandbox.ADI_eResetLayers();
  for (const keepId of ["e", "er", "ec", "dlt", "stat", "pu", "ng", "auto"]) {
    if (eResetIds.indexOf(keepId) >= 0) fails.push("E 重置不该清同级的 " + keepId);
  }
  if (eResetIds.indexOf("a") < 0 || eResetIds.indexOf("ctn") < 0 || eResetIds.indexOf("cc") < 0) {
    fails.push("E 重置应清 a/ctn/cc（保留级别低于 7）");
  }
  // YG 2026-12-07 新增级别登记：
  // C/IC 重置级别=无限、保留级别=无限；CC 重置级别=星系、保留级别=无限（ch/ic/cc 保留级别均 6）
  if (sandbox.ADI_baseKeepLevel("ch") !== 6 || sandbox.ADI_baseKeepLevel("ic") !== 6 ||
      sandbox.ADI_baseKeepLevel("cc") !== 6) fails.push("C/IC/CC 保留级别应为 I(6)");
  // InfPWR/IDamt 保留级别 = G(5)：星系(G=5)同级不清、无限(I=6)才清
  if (sandbox.ADI_baseKeepLevel("infPower") !== 5 || sandbox.ADI_baseKeepLevel("idAmt") !== 5) {
    fails.push("InfPWR/IDamt 保留级别应为 G(5)");
  }
  if (sandbox.ADI_isResetBy("infPower", 5) !== false || sandbox.ADI_isResetBy("infPower", 6) !== true ||
      sandbox.ADI_isResetBy("idAmt", 5) !== false || sandbox.ADI_isResetBy("idAmt", 6) !== true) {
    fails.push("InfPWR/IDamt 应星系(G5)不清、无限(I6)清");
  }
  // 复制品：数量/计时保留级别 G(5)，IC8B 后 I(6)；升级等级始终 I(6)
  if (sandbox.ADI_baseKeepLevel("rep") !== 5) fails.push("复制品基础保留级别应为 G(5)");
  if (sandbox.ADI_keepLevel("repBuyables") !== 6) fails.push("RepU 等级保留级别应始终 I(6)");
  {
    const snapDone8 = p.ic.challenges[sandbox.ADI_icId(8)];
    p.ic.challenges[sandbox.ADI_icId(8)] = 0;
    if (sandbox.ADI_keepLevel("rep") !== 5) fails.push("IC8 未完成时复制品保留级别应为 G(5)");
    if (sandbox.ADI_isResetBy("rep", 6) !== true) fails.push("IC8 未完成：无限重置应清复制品数量");
    p.ic.challenges[sandbox.ADI_icId(8)] = 1;
    if (sandbox.ADI_keepLevel("rep") !== 6) fails.push("IC8B 后复制品保留级别应升到 I(6)");
    if (sandbox.ADI_isResetBy("rep", 6) !== false) fails.push("IC8B 后无限重置应保留复制品数量");
    p.ic.challenges[sandbox.ADI_icId(8)] = snapDone8;
  }
  // 未达成里程碑（CP<100）：Ctn 保留级别=2，Ctn/DB/TB/G/I 都清
  var seedCtn = function (cp) {
    p.ctn.points = new Decimal(cp);
    p.ctn.buyables[12] = new Decimal(2);
    p.ctn["res2"] = new Decimal("1e7");
  };
  var ctnCleared = function (who) {
    if (!sandbox.ADI_ctnPoints().eq(0) || !p.ctn.buyables[12].eq(0) || !p.ctn.res2.eq(0)) {
      fails.push(who + " 重置应连带清 Ctn 全部（CP+CD+res）");
    }
  };
  var ctnKept = function (who) {
    if (sandbox.ADI_ctnPoints().lt(1) || !p.ctn.buyables[12].eq(2) || !p.ctn.res2.eq("1e7")) {
      fails.push(who + " 重置不该清 Ctn（保留级别已提高）");
    }
  };
  seedCtn(50); sandbox.ADI_doGalaxyReset(); ctnCleared("G");
  seedCtn(50); sandbox.ADI_doTBReset(); ctnCleared("TB");
  seedCtn(50); sandbox.ADI_doDBReset(); ctnCleared("DB");
  seedCtn(50); p.points = new Decimal("1.79e308"); sandbox.ADI_doInfReset(); ctnCleared("I");
  // 里程碑 1：100 CP → Ctn 保留级别提到 TB(4)，Ctn/DB 不清、TB/G/I 清
  seedCtn(100);
  if (sandbox.ADI_keepLevel("ctn") !== 4) fails.push("100 CP 时 Ctn 保留级别应为 TB(4)，实为 " + sandbox.ADI_keepLevel("ctn"));
  seedCtn(100); sandbox.ADI_onCtnPrestige(); ctnKept("Ctn");
  seedCtn(100); sandbox.ADI_doDBReset(); ctnKept("DB");
  seedCtn(100); sandbox.ADI_doTBReset(); ctnKept("TB");   // 同级保留：保留级别 TB(4)，TB 重置也不清
  seedCtn(100); sandbox.ADI_doGalaxyReset(); ctnCleared("G");
  // 里程碑 2：1e10 CP → Ctn 保留级别提到 G(5)，Ctn/DB/TB 不清、G/I 清
  seedCtn("1e10");
  if (sandbox.ADI_keepLevel("ctn") !== 5) fails.push("1e10 CP 时 Ctn 保留级别应为 G(5)，实为 " + sandbox.ADI_keepLevel("ctn"));
  seedCtn("1e10"); sandbox.ADI_onCtnPrestige(); ctnKept("Ctn");
  seedCtn("1e10"); sandbox.ADI_doDBReset(); ctnKept("DB");
  seedCtn("1e10"); sandbox.ADI_doTBReset(); ctnKept("TB");
  seedCtn("1e10"); sandbox.ADI_doGalaxyReset(); ctnKept("G");   // 同级保留：保留级别 G(5)，G 重置也不清
  seedCtn("1e10"); p.points = new Decimal("1.79e308"); sandbox.ADI_doInfReset(); ctnCleared("I");   // I=6 高于 G 级保留
  // 挑战进出：普通/IC 重置级别 = I(6)，清 Ctn；CC 仍为 G(5)，Ctn 保留 G(5) 时同级不清
  seedCtn(50); sandbox.ADI_fullReset(); ctnCleared("C 挑战");
  seedCtn("1e10"); sandbox.ADI_fullReset(); ctnCleared("IC 挑战");
  seedCtn("1e10"); sandbox.ADI_ccReset(); ctnKept("CC 挑战");
  {
    const snapCc4 = p.cc.challenges[21];
    p.cc.challenges[21] = 1;
    seedCtn("1e10"); sandbox.ADI_ccReset(); ctnKept("CC4B");
    p.cc.challenges[21] = snapCc4;
  }
  // 当前 CP 实时判定：掉回门槛以下保留级别回退
  seedCtn(50);
  if (sandbox.ADI_keepLevel("ctn") !== 2) fails.push("CP 掉回 50 后 Ctn 保留级别应回退到 2");
  p.a.buyables[24] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.ctn.points = new Decimal(0);
  for (let i = 1; i <= 4; i++) { p.ctn.buyables[10 + i] = new Decimal(0); p.ctn["res" + i] = new Decimal(0); }
  // 连续层升级：5 个 CBuyable + 10 个 CU，价格公式 + 效果 + 消耗资源映射
  var cBuyables = sandbox.ADI_cBuyables(), cUpgrades = sandbox.ADI_cuUpgrades();
  var cBuyIds = Object.keys(cBuyables).map(Number).sort((a, b) => a - b);
  var cUpgIds = Object.keys(cUpgrades).map(Number).sort((a, b) => a - b);
  if (cBuyIds.length !== 5) fails.push("CBuyable 应有 5 个，实为 " + cBuyIds.length);
  if (cUpgIds.length !== 10) fails.push("CU 应有 10 个，实为 " + cUpgIds.length);
  // 价格公式：pcs=0 时首价 = 100^0=1 / 10^0×5^0=1 / 1e5^0=1 / 125^0×16^0=1 / 1e15^0×1000^0=1
  for (let i = 1; i <= 5; i++) {
    const b = cBuyables[cBuyIds[i - 1]];
    if (b.title !== "CtnB" + i + ".1") fails.push("CtnB" + i + ".1 标题不符");
    if (!sandbox.ADI_cbCost(i).eq(1)) fails.push("CtnB" + i + ".1 首价应为 1，实为 " + sandbox.ADI_cbCost(i).toString());
    // canAfford 读当前资源余额：临时给 1 验证够钱时可买
    if (i === 1) p.ctn.points = new Decimal(1); else p.ctn["res" + (i - 1)] = new Decimal(1);
    if (!b.canAfford()) fails.push("CtnB" + i + ".1 余额 1 时首价应买得起");
    if (i === 1) p.ctn.points = new Decimal(0); else p.ctn["res" + (i - 1)] = new Decimal(0);
    for (let j = 1; j <= 2; j++) {
      const u = cUpgrades[cUpgIds[2 * (i - 1) + j - 1]];
      if (u.title !== "CU" + i + "." + j) fails.push("CU" + i + "." + j + " 标题不符");
      if (u.currencyDisplayName !== sandbox.ADI_cGroupResource(i)) fails.push("CU" + i + "." + j + " 消耗资源名不符");
      const expectName = i === 1 ? "points" : "res" + (i - 1);
      if (u.currencyInternalName !== expectName) fails.push("CU" + i + "." + j + " 消耗字段不符");
    }
  }
  // YG 2026-12-02：Ctn 升级/CBuyable 显示当前效果；CD 显示产量
  for (const bId of [11, 12, 13, 14]) {
    const txt = sandbox.layers.ctn.buyables[bId].display();
    if (txt.indexOf("产量 ") < 0 || txt.indexOf("/s") < 0) fails.push("CD" + (bId - 10) + " 按钮应显示产量");
  }
  for (let i = 1; i <= 5; i++) {
    const txt = sandbox.layers.ctn.buyables[sandbox.ADI_cBuyId(i)].display();
    if (txt.indexOf("当前：") < 0) fails.push("CtnB" + i + ".1 按钮应显示当前效果");
  }
  for (const uId of cUpgIds) {
    const u = sandbox.layers.ctn.upgrades[uId];
    if (typeof u.effectDisplay !== "function") fails.push("CU" + uId + " 缺 effectDisplay（当前效果）");
    else if (!String(u.effectDisplay())) fails.push("CU" + uId + " 当前效果为空");
  }
  // CU 固定价格表
  var cuCosts = {11:100,12:1e6,13:100,14:"1e24",15:141,16:"1.414e21",17:271,18:"2.718e28",19:314,20:"3.14e31"};
  for (const id in cuCosts) {
    if (!cUpgrades[id] || !cUpgrades[id].cost.eq(cuCosts[id])) fails.push("CU" + id + " 价格不符");
  }
  // CU 效果：未买中性、买后生效（用数字 id 写入 upgrades）
  p.ctn.upgrades = [];
  if (!sandbox.ADI_cu11Mult().eq(1) || !sandbox.ADI_cu12Mult().eq(1) ||
      !sandbox.ADI_cu21Mult().eq(1) || !sandbox.ADI_cu51A8Exp().eq(0.5) ||
      !sandbox.ADI_cu41AdCostPow().eq(1)) fails.push("CU 未买时应为中性值");
  p.ctn.upgrades = [11, 12, 13, 14, 15, 17, 19];   // CU1.1/1.2/2.1/2.2/3.1/4.1/5.1
  p.ctn.times = new Decimal(3);
  if (!sandbox.ADI_cu11Mult().sub(new Decimal(1).add(new Decimal(3).times(0.2)).pow(4)).abs().lt(1e-8)) fails.push("CU1.1 应为 (1+0.2×3)^4");
  if (!sandbox.ADI_cu51A8Exp().eq(0.65)) fails.push("CU5.1 应把 A8D 指数改 0.65（底数与指数都加）");
  if (!sandbox.ADI_cu41AdCostPow().eq(0.98)) fails.push("CU4.1 应把 ADcost 幂改 0.98");
  if (!sandbox.ADI_cu22TBCoefAdd().eq(3)) fails.push("CU2.2 应给 TB 第二效果系数 +3");
  if (!sandbox.ADI_cu31TsBaseDiv().eq(9)) fails.push("CU3.1 应把 Ts Basecost ÷9");
  p.ctn.upgrades = [];
  p.ctn.times = new Decimal(1);
  // 连续次数 gain：初值 1，未买 CU2.1 时每次 +1
  if (!sandbox.ADI_ctnTimes().eq(1) || !sandbox.ADI_ctnTimesGain().eq(1)) fails.push("连续次数初值/基础 gain 应为 1");
  if (!layers.ctn.upgrades[13].cost.eq(100) || !layers.ctn.upgrades[19].cost.eq(314)) {
    fails.push("CU2.1/CU5.1 价格应为 100/314");
  }
  // CtnB 价格增长：pcs=1 时各价格
  p.ctn.buyables[21] = new Decimal(1); p.ctn.buyables[22] = new Decimal(1);
  p.ctn.buyables[23] = new Decimal(1); p.ctn.buyables[24] = new Decimal(1); p.ctn.buyables[25] = new Decimal(1);
  var cbWant = [new Decimal(100), new Decimal(10).times(new Decimal(5).pow(new Decimal(0.25).pow(2))),
    new Decimal(125), new Decimal(1e4).times(343), new Decimal(125).times(36)];
  for (let i = 1; i <= 5; i++) {
    if (!sandbox.ADI_cbCost(i).sub(cbWant[i - 1]).abs().div(cbWant[i - 1]).lt(1e-9)) {
      fails.push("CtnB" + i + ".1 二级价格不符：期望 " + cbWant[i - 1].toString() + " 实为 " + sandbox.ADI_cbCost(i).toString());
    }
  }
  // 剩余效果函数：CtnB1.1/2.1/3.1/4.1/5.1 与 CU1.2/2.1/3.2/4.2/5.2（给资源后应为非中性）
  p.ctn["res1"] = new Decimal(100); p.ctn["res2"] = new Decimal(10); p.ctn["res3"] = new Decimal(1000); p.ctn["res4"] = new Decimal(5);
  p.ctn.buyables[21] = new Decimal(2); p.ctn.buyables[22] = new Decimal(2);
  p.ctn.buyables[23] = new Decimal(2); p.ctn.buyables[24] = new Decimal(2); p.ctn.buyables[25] = new Decimal(2);
  p.ctn.upgrades = [12, 13, 16, 18, 20];   // CU1.2 / CU2.1 / CU3.2 / CU4.2 / CU5.2
  p.a.buyables[24] = new Decimal(5);   // A8D：供 CU2.1
  p.a.buyables[31] = new Decimal(3);   // Tkspd：供 CU3.2
  {
    const cb11Want = new Decimal(0.25).times(sandbox.ADI_cbEffPcs(1).pow(0.5));
    if (!sandbox.ADI_cb11MultpPAdd().sub(cb11Want).abs().div(cb11Want).lt(1e-9)) fails.push("CtnB1.1 应为 0.25×effPcs^0.5");
  }
  if (!sandbox.ADI_cb21AdMult().gt(1)) fails.push("CtnB2.1 效果应 >1");
  if (!sandbox.ADI_cb31TsMultpPAdd().sub(new Decimal(2).times(0.008)).abs().lt(1e-9)) fails.push("CtnB3.1 效果应为 0.008×effPcs");
  {
    let prod = sandbox.ADI_ctnPoints().add(100).log10();
    for (let i = 1; i <= 4; i++) prod = prod.times(sandbox.ADI_cdRes(i).add(100).log10());
    const want41 = prod.pow(sandbox.ADI_cbEffPcs(4).times(0.5));
    if (!sandbox.ADI_cb41CdMult().sub(want41).abs().div(want41).lt(1e-9)) fails.push("CtnB4.1 应为 [lg(100+CP)×∏lg(100+res)]^(0.5×effPcs)");
  }
  {
    const cb51Want = sandbox.ADI_cdRes(4).pow(sandbox.ADI_cbEffPcs(5).pow(0.5).times(0.25));
    if (!sandbox.ADI_cb51IpGainMult().sub(cb51Want).abs().div(cb51Want).lt(1e-9)) fails.push("CtnB5.1 应为 circle^(0.25×effPcs^0.5)");
  }
  var cbEffSum = new Decimal(0);
  for (let i = 1; i <= 5; i++) cbEffSum = cbEffSum.add(sandbox.ADI_cbEffPcs(i));
  var cu12EffSum = cbEffSum;
  for (let i = 1; i <= 4; i++) cu12EffSum = cu12EffSum.add(sandbox.ADI_cdEffPcs(i));
  var cu12Want = new Decimal(1.2).pow(cu12EffSum);
  if (!sandbox.ADI_cu12Mult().sub(cu12Want).abs().div(cu12Want).lt(1e-9)) fails.push("CU1.2 应为 1.2^(5个CBuyable + 4个CD 的 effPcs 总和)，实为 " + sandbox.ADI_cu12Mult().toString());
  {
    const cdEffWant = sandbox.ADI_effPcs("ctn", sandbox.ADI_cdBuyableId(1));
    if (!sandbox.ADI_cdAmt(1).sub(cdEffWant).abs().lt(1e-9)) fails.push("CD 效果数量应只为自己的 effPcs");
  }
  if (!sandbox.ADI_cu21Mult().gt(0)) fails.push("CU2.1 效果应 >0");
  {
    const cu32Want = sandbox.ADI_tsEffPcs().pow(new Decimal(0.5).add(sandbox.ADI_gPcs().times(0.02)));
    if (!sandbox.ADI_cu32IdMult().sub(cu32Want).abs().div(cu32Want).lt(1e-9)) fails.push("CU3.2 应为 TsEffPcs^(0.5+0.02×星系)");
  }
  {
    const cu42Want = sandbox.ADI_cdRes(3).add(100).log10().pow(0.75).times(0.03);
    if (!sandbox.ADI_cu42RepPowerAdd().sub(cu42Want).abs().div(cu42Want).lt(1e-9)) fails.push("CU4.2 应为 0.03×(lg(100+Exponent))^0.75");
  }
  if (!sandbox.ADI_cu52GBaseAdd().eq(0.005)) fails.push("CU5.2 应给星系底数 +0.005");
  // 还原
  p.ctn.upgrades = []; p.ctn.times = new Decimal(1);
  p.a.buyables[24] = new Decimal(0); p.a.buyables[31] = new Decimal(0);
  for (let i = 1; i <= 5; i++) { p.ctn.buyables[20 + i] = new Decimal(0); p.ctn["res" + i] = new Decimal(0); }
