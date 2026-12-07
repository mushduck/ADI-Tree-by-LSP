/* 层测试：无限 I（无限重置/IP/ID/IPB/IU/里程碑12）
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // ⑭ 无限：重置 AM 层全部内容、不碰挑战层；IP = 10^(log10(AM) ÷ (300 + 20×NG点))
  resetDims();
  p.ng.points = new Decimal(0);
  p.pu.upgrades = [11, 12];
  p.inf.points = new Decimal(0);
  p.a.buyables[11] = new Decimal(4);
  p.a.buyables[31] = new Decimal(3);
  p.a.buyables[32] = new Decimal(2);
  p.a.buyables[33] = new Decimal(1);
  p.a.prod5 = new Decimal(9);
  p.a.dsMult = new Decimal(2);
  p.a.dsCount = new Decimal(3);
  p.points = new Decimal("1e300");
  p.ch.marker = "keep-me";      // 代表"挑战层里的数据"

  // v0.1.39：inf 改 type:"normal" + 原生 prestige 配置；ADI_doInfReset 只转发 doReset
  if (sandbox.layers.inf.type !== "normal") fails.push("inf 层类型应为 normal");
  if (sandbox.layers.inf.clickables && sandbox.layers.inf.clickables[11]) fails.push("inf 不该再留 clickable 11，按钮走原生 prestige-button");
  if (!sandbox.layers.inf.resetsNothing) fails.push("inf 需 resetsNothing 才能保住 ch 层并让反物质归 0");
  if (typeof sandbox.layers.inf.getResetGain !== "function" || typeof sandbox.layers.inf.onPrestige !== "function") {
    fails.push("inf 缺原生重置钩子 getResetGain / onPrestige");
  }
  if (!sandbox.layers.inf.getResetGain().eq(sandbox.ADI_infGain())) fails.push("inf getResetGain 应与 ADI_infGain 一致");
  if (!sandbox.layers.inf.baseAmount().eq(p.points)) fails.push("inf baseAmount 应为当前反物质");
  if (!sandbox.layers.inf.requires.eq(new Decimal("1.79e308"))) fails.push("inf requires 应为 1.79e308");
  var ipBeforeGate = sandbox.ADI_infPoints();
  sandbox.doReset("inf");
  if (!sandbox.ADI_infPoints().eq(ipBeforeGate)) fails.push("门槛未达时原生 doReset 不该入账 IP");
  // 无限次数收益当前固定为 1（后续升级从这里接）
  if (!sandbox.ADI_infTimesGain().eq(1)) fails.push("无限次数收益当前应固定为 1");

  // 门槛（YG 2026-11-28）：当前反物质 ≥ 1.79e308 才能重置
  if (sandbox.ADI_canInf()) fails.push("AM=1e300 时不该能无限重置（门槛 1.79e308）");
  if (!sandbox.ADI_infGain().sub(10).abs().lt(1e-9)) {
    fails.push("AM=1e300、NG=0 时 IP 收益应为 10，实为 " + sandbox.ADI_infGain().toString());
  }
  // 门槛处：AM = 1.79e308 → 可重置；IP 按重置前的 AM 重算
  p.points = new Decimal("1.79e308");
  if (!sandbox.ADI_canInf()) fails.push("AM=1.79e308 时应能无限重置");
  var infExpect = new Decimal(10).pow(p.points.log10().div(300));
  sandbox.ADI_doInfReset();
  if (!sandbox.ADI_infPoints().sub(infExpect).abs().lt(1e-6)) {
    fails.push("无限后 IP 应 +" + infExpect.toString() + "，实为 " + sandbox.ADI_infPoints().toString());
  }
  if (!p.points.eq(0)) fails.push("无限后反物质应归 0，实为 " + p.points.toString());
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.buyables[32].eq(0) || !p.a.buyables[33].eq(0)) {
    fails.push("无限后 AM 层的购买次数应全为 0");
  }
  if (!p.a.prod5.eq(0)) fails.push("无限后生产累积应归 0，实为 " + p.a.prod5.toString());
  if (!p.a.dsMult.eq(1)) fails.push("无限后 DSMult 应回 1，实为 " + p.a.dsMult.toString());
  if (!p.a.dsCount.eq(0)) fails.push("无限后献祭次数应归 0，实为 " + p.a.dsCount.toString());
  if (p.ch.marker !== "keep-me") fails.push("无限不该重置挑战层");
  if (!p.pu.upgrades.includes(11)) fails.push("无限不该清 PU");
  if (!p.ng.points.eq(0)) fails.push("无限不该动 NG 点");

  // NG 的**范围重置**会把无限层一起清掉（层级链 NG > I > AM）：IP 归 0
  // 此时需求 4 未满足（PU1.1/1.2 待定价），直接走范围重置函数验范围，不走 doReset 门槛
  p.pu.upgrades = [11, 12];
  p.inf.times = new Decimal(42);
  sandbox.ADI_doNGReset();
  if (!sandbox.ADI_infPoints().eq(0)) fails.push("NG 重置应把 IP 清零，实为 " + sandbox.ADI_infPoints().toString());
  if (!sandbox.ADI_infTimes().eq(0)) fails.push("NG 重置应清无限次数（不再永久保留），实为 " + sandbox.ADI_infTimes().toString());
  delete p.ch.marker;
  p.ng.points = new Decimal(0);
  p.inf.points = new Decimal(0);

// ===== part 2 =====
  // C10B / C12B 保留级别与 QoL「不重置」开关
  {
    const snapCh = {}, snapCc = {}, snapOwned = {}, snapEnabled = {};
    for (const k in (p.ch.challenges || {})) snapCh[k] = p.ch.challenges[k];
    for (const k in (p.cc.challenges || {})) snapCc[k] = p.cc.challenges[k];
    for (const k in (p.auto.owned || {})) snapOwned[k] = p.auto.owned[k];
    for (const k in (p.auto.enabled || {})) snapEnabled[k] = p.auto.enabled[k];

    // C10B：DB 保留级别 → TB(4)，TB 重置保留 DB 次数但不保留 AM
    p.ch.challenges = {}; p.ch.challenges[sandbox.ADI_chId(10)] = 1;
    if (sandbox.ADI_keepLevel("db") !== 4) fails.push("C10B 应让 DB 保留级别提到 TB(4)");
    p.points = new Decimal("1e50"); p.a.buyables[32] = new Decimal(3); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doTBReset();
    if (!p.a.buyables[32].eq(3)) fails.push("C10B 下 TB 重置应保留 DB 次数");
    if (!p.points.eq(0) || !p.a.buyables[11].eq(0)) fails.push("C10B 下 TB 重置仍应清反物质/维度");
    p.ch.challenges = {};

    // C12B：TB 保留级别 → G(5)，星系重置保留 TB 次数
    p.ch.challenges[sandbox.ADI_chId(12)] = 1;
    if (sandbox.ADI_keepLevel("tb") !== 5) fails.push("C12B 应让 TB 保留级别提到 G(5)");
    p.a.buyables[34] = new Decimal(7); p.a.buyables[32] = new Decimal(0);
    sandbox.ADI_doGalaxyReset();
    if (!p.a.buyables[34].eq(7)) fails.push("C12B 下星系重置应保留 TB 次数");
    p.ch.challenges = {};

    // QoL：CC2B / CC3B / CC4B 各完成一次后解锁「不重置」开关，默认开且永久保留
    p.cc.challenges = {}; p.auto.owned = {}; p.auto.enabled = {};
    p.cc.challenges[12] = 1;
    if (!sandbox.ADI_autoOwned(17) || !sandbox.ADI_autoActive(17)) fails.push("完成 CC2 应解锁 QoL「DB 不重置」");
    p.points = new Decimal("1e50"); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doDBReset();
    if (!p.points.eq("1e50") || !p.a.buyables[11].eq(5)) fails.push("QoL「DB 不重置」开启时 DB 重置应完全跳过");
    sandbox.ADI_toggleAuto(17);
    sandbox.ADI_doDBReset();
    if (!p.points.eq(0) || !p.a.buyables[11].eq(0)) fails.push("关闭 QoL「DB 不重置」后 DB 重置应照常");

    p.cc.challenges = {}; p.auto.owned = {}; p.auto.enabled = {};
    p.cc.challenges[13] = 1;
    if (!sandbox.ADI_autoOwned(18) || !sandbox.ADI_autoActive(18)) fails.push("完成 CC3 应解锁 QoL「TB 不重置」");
    p.points = new Decimal("1e50"); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doTBReset();
    if (!p.points.eq("1e50") || !p.a.buyables[11].eq(5)) fails.push("QoL「TB 不重置」开启时 TB 重置应完全跳过");

    p.cc.challenges = {}; p.auto.owned = {}; p.auto.enabled = {};
    p.cc.challenges[21] = 1;
    if (!sandbox.ADI_autoOwned(19) || !sandbox.ADI_autoActive(19)) fails.push("完成 CC4 应解锁 QoL「G 不重置」");
    p.points = new Decimal("1e50"); p.a.buyables[11] = new Decimal(5);
    sandbox.ADI_doGalaxyReset();
    if (!p.points.eq("1e50") || !p.a.buyables[11].eq(5)) fails.push("QoL「G 不重置」开启时星系重置应完全跳过");

    p.ch.challenges = snapCh; p.cc.challenges = snapCc; p.auto.owned = snapOwned; p.auto.enabled = snapEnabled;
  }

  p.ng.points = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);

  resetDims();
  p.pu.upgrades = [];
  p.maxPoints = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  resetDims();
  p.a.dsMult = new Decimal(1);
  p.a.dsCount = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);

// ===== part 3 =====
  // ⑯ 无限维度 ID1–ID8（数值照旧版 v0.1.20，写法按新版四类口径）
  p.rep.points = new Decimal(0);   // 数量下限 1 → repMult = (lg11)^3，下面期望乘该因子
  var repFactor = sandbox.ADI_repMult();
  var ID_TABLE = [
    { mult: 15, start: "1e8",   base: "1e3",  scale: 4 },
    { mult: 20, start: "1e11",  base: "2e4",  scale: 10 },
    { mult: 25, start: "1e16",  base: "1e6",  scale: 30 },
    { mult: 30, start: "1e25",  base: "1e8",  scale: 100 },
    { mult: 35, start: "1e40",  base: "3e12", scale: 400 },
    { mult: 40, start: "1e100", base: "1e16", scale: "2.5e3" },
    { mult: 45, start: "1e150", base: "1e24", scale: "4e4" },
    { mult: 50, start: "1e240", base: "1e30", scale: "1e6" },
  ];
  for (let i = 1; i <= 8; i++) {
    const t = ID_TABLE[i - 1];
    const id = 20 + i;
    p.inf.buyables[id] = new Decimal(0);
    if (!sandbox["ADI_ID" + i + "cost"]().eq(t.start)) fails.push("ID" + i + " 首价应为 " + t.start);
    if (!sandbox["ADI_ID" + i + "mult"]().eq(1)) fails.push("ID" + i + " 零级倍率应为 1");
    p.inf.buyables[id] = new Decimal(1);
    const idExpect = new Decimal(t.start).times(new Decimal(t.base)).times(new Decimal(t.scale).pow(new Decimal(1).div(7).pow(2)));
    const idGot = sandbox["ADI_ID" + i + "cost"]();
    if (!idGot.sub(idExpect).abs().lt(idExpect.times(1e-12))) {
      fails.push("ID" + i + " pcs=1 价格应为 " + idExpect.toString() + "，实为 " + idGot.toString());
    }
    if (!sandbox["ADI_ID" + i + "mult"]().eq(t.mult)) fails.push("ID" + i + " 一级倍率应为 " + t.mult);
    p.inf.buyables[id] = new Decimal(0);
  }
  if (!sandbox.ADI_idCost(3).eq(sandbox.ADI_ID3cost())) fails.push("ADI_idCost(3) 应转发 ID3cost");
  if (!sandbox.ADI_idMult(6).eq(sandbox.ADI_ID6mult().times(repFactor))) fails.push("ADI_idMult(6) 应转发 ID6mult 并乘 Rep 因子");

  // PU0.1 对 ID 生效：完整复刻 AD 两项 —— (1+0.25×该ID effpcs)^2 × (1+0.1×8个ID effpcs总和)
  if (!sandbox.ADI_pu11IdMult(1).eq(1)) fails.push("没买 PU0.1 时 ID 不该吃倍率");
  p.pu.upgrades = [11];
  p.inf.buyables[21] = new Decimal(3);
  p.inf.buyables[22] = new Decimal(0);
  if (!sandbox.ADI_idTotalEffPcs().eq(3)) fails.push("8个ID 总有效数应为 3，实为 " + sandbox.ADI_idTotalEffPcs().toString());
  var idPu11a = new Decimal(1.75).pow(2).times(new Decimal(1.3));   // 3.98125
  if (!sandbox.ADI_pu11IdMult(1).sub(idPu11a).abs().lt(1e-9)) fails.push("PU0.1 ID1 倍率应为 " + idPu11a.toString() + "，实为 " + sandbox.ADI_pu11IdMult(1).toString());
  if (!sandbox.ADI_pu11IdMult(2).sub(new Decimal(1.3)).abs().lt(1e-9)) fails.push("PU0.1 ID2 应只吃全体那项 ×1.3");
  var id1Full = new Decimal(15).pow(3).times(repFactor).times(idPu11a);
  if (!sandbox.ADI_idMult(1).sub(id1Full).abs().lt(1e-9)) fails.push("ID1 倍率应含 PU0.1 两项");
  p.inf.buyables[21] = new Decimal(0);
  p.pu.upgrades = [];

  // 购买：花 IP、价格次数 +1、数量 +1
  p.inf.points = new Decimal("1e10");
  var ipBeforeBuy = sandbox.ADI_infPoints();
  var id1Cost = sandbox.ADI_ID1cost();
  if (!sandbox.ADI_buyId(1)) fails.push("IP 充足时应能买 ID1");
  if (!p.inf.buyables[21].eq(1)) fails.push("买 ID1 后 pcs 应为 1，实为 " + p.inf.buyables[21].toString());
  if (!sandbox.ADI_idAmt(1).eq(1)) fails.push("买 ID1 后 amt 应为 1，实为 " + sandbox.ADI_idAmt(1).toString());
  if (!p.inf.points.eq(ipBeforeBuy.sub(id1Cost))) fails.push("买 ID1 应扣 IP = " + id1Cost.toString());

  // IP > 1e1000 后买 ID 不消耗 IP（等于门槛仍扣）
  p.inf.points = new Decimal("1e1000");
  if (sandbox.ADI_idFreeBuy()) fails.push("IP 等于门槛时不该免费买 ID");
  p.inf.points = new Decimal("1e1001");
  if (!sandbox.ADI_idFreeBuy()) fails.push("IP 超过门槛后应免费买 ID");
  var ipBeforeFree = sandbox.ADI_infPoints();
  var pcsBeforeFree = sandbox.ADI_pcs("inf", 21);
  if (!sandbox.layers.inf.buyables[21].canAfford()) fails.push("IP 免费模式下 ID1 按钮应可买");
  if (!sandbox.ADI_buyId(1)) fails.push("IP 免费模式下应能买 ID1");
  if (!sandbox.ADI_pcs("inf", 21).eq(pcsBeforeFree.add(1))) fails.push("IP 免费模式下买 ID1 应加一级");
  if (!sandbox.ADI_infPoints().eq(ipBeforeFree)) fails.push("IP 免费模式下买 ID1 不该扣 IP");

  // 里程碑锁存：a 层 / inf 层 done() 读标记，达成一次后数值回落不失效，只在更高层重置时清
  if (sandbox.layers.a.milestones[11].done() !== sandbox.ADI_amFreeBuy()) fails.push("a 层免费里程碑 done 应与 ADI_amFreeBuy 一致");
  if (sandbox.layers.inf.milestones[11].done() !== sandbox.ADI_idFreeBuy()) fails.push("inf 层免费里程碑 done 应与 ADI_idFreeBuy 一致");
  p.adiAmFree = false; p.adiIdFree = false;
  p.points = new Decimal("1e309"); p.inf.points = new Decimal("1e1001");
  sandbox.ADI_checkLatchMilestones();   // 锁存由每 tick 的检查写入，getter 只读
  if (!p.adiAmFree || !p.adiIdFree) fails.push("里程碑达成后应锁存根字段标记");
  // 数值回落后仍生效（本层重置不清除）
  p.points = new Decimal(0); p.inf.points = new Decimal(0);
  if (!sandbox.ADI_amFreeBuy()) fails.push("AM 回落后免费效果应因锁存标记保持");
  if (!sandbox.ADI_idFreeBuy()) fails.push("IP 回落后免费效果应因锁存标记保持");
  if (!sandbox.layers.a.milestones[11].done() || !sandbox.layers.inf.milestones[11].done()) fails.push("数值回落后里程碑 done 应保持已达成");
  // 更高层重置清标记的断言放在文件末尾（避免污染后续测试状态）
  p.adiAmFree = false; p.adiIdFree = false;
  p.inf.points = new Decimal(0);

  // 链式生产：ID8→…→ID2→ID1→power；不吃 Tickspeed
  for (let i = 1; i <= 8; i++) { p.inf.buyables[20 + i] = new Decimal(0); p.inf["idAmt" + i] = new Decimal(0); }
  p.inf.power = new Decimal(0);
  p.a.buyables[31] = new Decimal(5);              // Tickspeed 有值，ID 产量仍不吃 Tickspeed
  p.inf["idAmt2"] = new Decimal(10);
  sandbox.ADI_idProduce(2);                       // diff = 2s
  var id2Gain = new Decimal(10).times(2).times(repFactor);   // 产量 = amt × IDMult（含 Rep 因子）
  if (!sandbox.ADI_idAmt(1).sub(id2Gain).abs().lt(1e-6)) {
    fails.push("ID2 产 ID1 应为 " + id2Gain.toString() + "，实为 " + sandbox.ADI_idAmt(1).toString());
  }
  if (!sandbox.ADI_infPower().eq(0)) fails.push("ID1 起始量为 0 时 power 不该增加（同 tick 不连锁）");
  p.inf["idAmt1"] = new Decimal(4);
  p.inf["idAmt2"] = new Decimal(0);
  sandbox.ADI_idProduce(1);
  var expectedPower = new Decimal(4).times(repFactor);
  if (!sandbox.ADI_infPower().sub(expectedPower).abs().lt(1e-6)) {
    fails.push("ID1 产 power 应为 4×Rep 因子，实为 " + sandbox.ADI_infPower().toString());
  }

// ===== part 4 =====
  // ⑰ 无限升级 IPB1.1–1.3（效果 / 价格 / 购买 / 三处接入）
  for (let id = 11; id <= 13; id++) p.inf.buyables[id] = new Decimal(0);
  if (!sandbox.ADI_ipbEffect(1).eq(1) || !sandbox.ADI_ipbEffect(2).eq(1) || !sandbox.ADI_ipbEffect(3).eq(1)) {
    fails.push("IPB 零级效果都应为 1");
  }
  if (!sandbox.ADI_ipbCost(1).eq(6) || !sandbox.ADI_ipbCost(2).eq(1) || !sandbox.ADI_ipbCost(3).eq(1)) {
    fails.push("IPB 首价应为 6 / 1 / 1（IPB1.1 = 6^(1+0) = 6），实为 " + sandbox.ADI_ipbCost(1).toString());
  }
  p.inf.buyables[11] = new Decimal(1);
  p.inf.buyables[12] = new Decimal(1);
  p.inf.buyables[13] = new Decimal(1);
  if (!sandbox.ADI_ipbEffect(1).sub(1.2).abs().lt(1e-9)) fails.push("IPB1.1 一级效果应为 1+0.2=1.2，实为 " + sandbox.ADI_ipbEffect(1).toString());
  if (!sandbox.ADI_ipbEffect(2).sub(1.15).abs().lt(1e-9)) fails.push("IPB1.2 一级效果应为 1+0.15=1.15，实为 " + sandbox.ADI_ipbEffect(2).toString());
  if (!sandbox.ADI_ipbEffect(3).eq(2)) fails.push("IPB1.3 一级效果应为 2，实为 " + sandbox.ADI_ipbEffect(3).toString());
  if (!sandbox.ADI_ipbCost(1).sub(36).abs().lt(1e-9)) fails.push("IPB1.1 pcs=1 价格应为 6^2=36");
  if (!sandbox.ADI_ipbCost(2).sub(10).abs().lt(1e-9)) fails.push("IPB1.2 pcs=1 价格应为 10^1=10");
  if (!sandbox.ADI_ipbCost(3).sub(16).abs().lt(1e-9)) fails.push("IPB1.3 pcs=1 价格应为 16^1=16");

  // 接入：IPB1.1 抬 DBMult 底数（DB 次数 1 → 3×1.2=3.6）
  p.pu.upgrades = [];
  p.inf.power = new Decimal(0);
  p.a.buyables[32] = new Decimal(1);
  if (!sandbox.ADI_dbMult().sub(3.6).abs().lt(1e-9)) {
    fails.push("IPB1.1 接入后 DBMult 应为 3×1.2=3.6，实为 " + sandbox.ADI_dbMult().toString());
  }
  // 接入：IPB1.2 抬 ADMult 底数（A1D 次数 1、DB=0、PU 空、power=0 → 2.125×1.1）
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[11] = new Decimal(1);
  var ipb12Expect = new Decimal("2.125").times(1.15);
  if (!sandbox.ADI_A1Dmult().sub(ipb12Expect).abs().lt(1e-9)) {
    fails.push("IPB1.2 接入后 A1Dmult 应为 " + ipb12Expect.toString() + "，实为 " + sandbox.ADI_A1Dmult().toString());
  }
  // 接入：IPB1.3 抬 IP gain（AM=1e300、NG=0、IPB13=1 → 10×2=20）
  p.points = new Decimal("1e300");
  p.ng.points = new Decimal(0);
  if (!sandbox.ADI_infGain().sub(20).abs().lt(1e-9)) {
    fails.push("IPB1.3 接入后 IP gain 应为 20，实为 " + sandbox.ADI_infGain().toString());
  }

  // IPB1.4：NG2 解锁；IP gain ×lg(100+Inf Power)^(1+0.25×effPcs)
  var ipb14NgSnap = p.ng.points, ipb14PowSnap = p.inf.power, ipb14ChSnap = p.cc.activeChallenge;
  if (!sandbox.ADI_ipbEffect(4).eq(1)) fails.push("IPB1.4 在 NG2 前应不生效");
  p.ng.points = new Decimal(2);
  p.inf.power = new Decimal(900);
  p.inf.buyables[14] = new Decimal(0);
  if (!sandbox.ADI_ipbCost(4).eq(new Decimal("1e110"))) fails.push("IPB1.4 首价应为 1e110");
  var ipb14Eff0 = sandbox.ADI_ipbEffect(4);
  var ipWith14_0 = sandbox.ADI_infGain();
  p.inf.buyables[14] = new Decimal(1);
  var ipb14Nerf = new Decimal(1).add(p.ng.points.times(0.025));   // NG2 的 Nerf2.1
  var ipb14CostPcs = new Decimal(1).times(ipb14Nerf);   // Nerf2.1：costPcs ×1.05
  var ipb14Want = new Decimal(3).pow(new Decimal(0.5).div(ipb14Nerf));
  if (!sandbox.ADI_ipbEffect(4).sub(ipb14Want).abs().div(ipb14Want).lt(1e-9)) fails.push("IPB1.4 一级效果应为 lg(1000)^(0.5×effPcs)");
  var ipb14CostWant = new Decimal("1e110").times(new Decimal("1e4").pow(ipb14CostPcs))
    .times(new Decimal(4).pow(ipb14CostPcs.pow(1.25)));
  if (!sandbox.ADI_ipbCost(4).sub(ipb14CostWant).abs().div(ipb14CostWant).lt(1e-9)) fails.push("IPB1.4 pcs=1 价格不符");
  if (!sandbox.ADI_infGain().sub(ipWith14_0.times(sandbox.ADI_ipbEffect(4).div(ipb14Eff0))).abs().div(ipWith14_0).lt(1e-9)) fails.push("IPB1.4 应乘进 IP gain");
  p.cc.activeChallenge = 22;
  if (!sandbox.ADI_effPcs("inf", 14).eq(new Decimal(0.25).div(ipb14Nerf))) fails.push("CC5C：IPB1.4 effPcs 应 ×0.25");
  p.cc.activeChallenge = ipb14ChSnap;
  p.inf.buyables[14] = new Decimal(0);
  p.ng.points = ipb14NgSnap; p.inf.power = ipb14PowSnap;

  // 购买：花 IP、价格次数 +1
  for (let id = 11; id <= 13; id++) p.inf.buyables[id] = new Decimal(0);
  p.inf.points = new Decimal(1000);
  var ipBeforeIpb = sandbox.ADI_infPoints();
  if (!sandbox.ADI_buyIpb(1)) fails.push("IP 充足时应能买 IPB1.1");
  if (!p.inf.buyables[11].eq(1)) fails.push("买 IPB1.1 后次数应为 1");
  if (!p.inf.points.eq(ipBeforeIpb.sub(6))) fails.push("买 IPB1.1（首价 6）应扣 6 IP");
  for (let id = 11; id <= 13; id++) p.inf.buyables[id] = new Decimal(0);
  p.inf.points = new Decimal(0);
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.points = new Decimal(0);

// ===== part 5 =====
  // ⑱ 无限升级 IU1.1–3.3（固定价格、一次性买断；无限次数 + 九处接入）
  var iuClear = () => { p.inf.upgrades = []; };
  iuClear();
  if (!sandbox.ADI_iu11Effect().eq(1) || !sandbox.ADI_iu12Effect().eq(1) ||
      !sandbox.ADI_iu13TBExtra().eq(0) || !sandbox.ADI_iu21Effect().eq(0) ||
      !sandbox.ADI_iu22Effect().eq(1) || !sandbox.ADI_iu23Effect().eq(1) ||
      !sandbox.ADI_iu31Effect().eq(0) || !sandbox.ADI_iu32Effect().eq(0) ||
      !sandbox.ADI_iu33Effect().eq(0)) {
    fails.push("IU 未购买时应全部为中性值（乘=1、加=0）");
  }
  // 夹具：游玩 10 分钟 / 无限 2 次 / IP 1e4 / AM=0 / 已完成 1 个挑战
  p.timePlayed = 600;
  p.inf.times = new Decimal(2);
  p.inf.points = new Decimal("1e4");
  p.points = new Decimal(0);
  p.ch.challenges = { 11: 1 };
  p.inf.upgrades = [11, 12, 13, 21, 22, 23, 31, 32, 33];
  var iu11E = new Decimal(50).log10().pow(2);   // 10 分钟 → (log10(10+4×10))^2
  var iu12E = new Decimal(1).div(new Decimal(1).add(p.inf.points));  // 1/(1+IP)
  var iu21E = new Decimal(3).log10().times(2);
  var iu23E = new Decimal("1e4").pow(0.1).times(new Decimal(10100).log10().pow(2));
  if (!sandbox.ADI_iu11Effect().sub(iu11E).abs().lt(1e-9)) fails.push("IU1.1 效果应为 (log10 50)^2，实为 " + sandbox.ADI_iu11Effect().toString());
  if (!sandbox.ADI_iu12Effect().sub(iu12E).abs().lt(1e-9)) fails.push("IU1.2 效果应为 1/(1+IP)，实为 " + sandbox.ADI_iu12Effect().toString());
  if (!sandbox.ADI_iu13TBExtra().eq(2)) fails.push("IU1.3 加成应为 +2");
  if (!sandbox.ADI_iu21Effect().sub(iu21E).abs().lt(1e-9)) fails.push("IU2.1 效果应为 2×log10(3)，实为 " + sandbox.ADI_iu21Effect().toString());
  if (!sandbox.ADI_iu22Effect().eq(2)) fails.push("IU2.2 效果应为 2^1=2，实为 " + sandbox.ADI_iu22Effect().toString());
  if (!sandbox.ADI_iu23Effect().sub(iu23E).abs().lt(1e-9)) fails.push("IU2.3 效果应为 " + iu23E.toString());
  var iu31E = new Decimal(8).times(sandbox.ADI_effPcs("a", 33));   // 8 × 星系有效数量
  if (!sandbox.ADI_iu31Effect().sub(iu31E).abs().lt(1e-9)) fails.push("IU3.1 效果应为 8×星系有效数量，实为 " + sandbox.ADI_iu31Effect().toString());
  var iu32E = new Decimal(0.4).times(new Decimal(10010).log10().pow(0.4));   // IP=1e4 → log10(10+1e4)=log10(10010) → 0.4×^0.4
  if (!sandbox.ADI_iu32Effect().sub(iu32E).abs().lt(1e-9)) fails.push("IU3.2 效果应为 0.4×(log10(10+IP))^0.4，实为 " + sandbox.ADI_iu32Effect().toString());
  if (!sandbox.ADI_iu33Effect().sub(0.01).abs().lt(1e-9)) fails.push("IU3.3 每秒次数应为 0.01");

  // 九处接入：effPcs / ADcost / ADMult / TB 系数 / Tkspd / Tkspd 价格 / DB·TB·G Startcost
  p.a.buyables[11] = new Decimal(5);
  if (!sandbox.ADI_effPcs("a", 11).sub(new Decimal(5).add(iu21E)).abs().lt(1e-9)) {
    fails.push("IU2.1 应让 A1D 的 effPcs = 5 + log10(3)");
  }
  if (!sandbox.ADI_effPcs("inf", 21).eq(sandbox.ADI_pcs("inf", 21))) {
    fails.push("IU2.1 不该改 inf 层的 buyable effPcs");
  }
  p.ng.points = new Decimal(0);   // Nerf1.1 未生效，A1D 价格只吃 IU1.2
  var ad1WithIu = sandbox.ADI_A1Dcost();
  iuClear();
  var ad1NoIu = sandbox.ADI_A1Dcost();
  if (!ad1WithIu.sub(ad1NoIu.times(iu12E)).abs().lt(ad1NoIu.times(1e-12))) {
    fails.push("IU1.2 应让 A1D 价格 × 1/(1+IP)");
  }
  // 只买 IU1.1 / IU2.3：排除 IU2.1 对 effPcs 的改变（上面已单独验证），使 A1Dmult 的比值恰好等于这两个效果
  p.inf.upgrades = [11, 23];
  p.inf.power = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.pu.upgrades = [];
  var a1WithIu = sandbox.ADI_A1Dmult();
  iuClear();
  var a1NoIu = sandbox.ADI_A1Dmult();
  var iuMultExpect = iu11E.times(iu23E);
  if (!a1WithIu.sub(a1NoIu.times(iuMultExpect)).abs().lt(a1NoIu.times(1e-12))) {
    fails.push("IU1.1 + IU2.3 应让 A1Dmult × (log10 50)^2 × IP^0.1×(log10(10100))^2");
  }
  p.inf.upgrades = [13];
  p.a.buyables[34] = new Decimal(2);
  if (!sandbox.ADI_tbEff1().eq(12)) fails.push("IU1.3 接入后 TB 第一效果应为 (4+2)×2=12，实为 " + sandbox.ADI_tbEff1().toString());
  p.inf.upgrades = [22];
  if (!sandbox.ADI_tsMult().sub(sandbox.ADI_tsUpgEffect().pow(sandbox.ADI_tsEffPcs()).times(2)).abs().lt(1e-9)) {
    fails.push("IU2.2 应让 Tkspd × 2^(完成挑战数)");
  }
  p.inf.upgrades = [31];
  // IU3.1 加进 Ts 有效数量（+8×星系有效数量），不改价格
  p.a.buyables[33] = new Decimal(2);
  var tsPcsIu = sandbox.ADI_tsEffPcs();
  var tsCostIu = sandbox.ADI_tsCost();
  iuClear();
  var tsPcsPlain = sandbox.ADI_tsEffPcs();
  var tsCostPlain = sandbox.ADI_tsCost();
  if (!tsPcsIu.sub(tsPcsPlain.add(new Decimal(8).times(2))).abs().lt(1e-9)) {
    fails.push("IU3.1 应让 Ts 有效数量 +8×星系有效数量，实为 " + tsPcsIu.minus(tsPcsPlain).toString());
  }
  if (!tsCostIu.eq(tsCostPlain)) {
    fails.push("IU3.1 不该改 Tkspd 价格");
  }
  p.inf.upgrades = [32];
  // IU3.2 加进 DB/TB/G 的 effPcs（+iu32E），不改价格；先设三维 pcs=1 便于比较
  p.a.buyables[32] = new Decimal(1);
  p.a.buyables[33] = new Decimal(1);
  p.a.buyables[34] = new Decimal(1);
  var effDbIu = sandbox.ADI_effPcs("a", 32), effTbIu = sandbox.ADI_effPcs("a", 34), effGIu = sandbox.ADI_effPcs("a", 33);
  var dbIu = sandbox.ADI_dbCost(), tbIu = sandbox.ADI_tbCost(), gIu = sandbox.ADI_gCost();
  iuClear();
  if (!effDbIu.sub(new Decimal(1).add(iu32E)).abs().lt(1e-9) ||
      !effTbIu.sub(new Decimal(1).add(iu32E)).abs().lt(1e-9) ||
      !effGIu.sub(new Decimal(1).add(iu32E)).abs().lt(1e-9)) {
    fails.push("IU3.2 应让 DB/TB/G 的 effPcs +0.4×(log10(10+IP))^0.4");
  }
  if (!dbIu.eq(sandbox.ADI_dbCost()) || !tbIu.eq(sandbox.ADI_tbCost()) || !gIu.eq(sandbox.ADI_gCost())) {
    fails.push("IU3.2 不该改 DB/TB/G 的价格");
  }

  // 无限次数：重置 +1；IU3.3 每 tick 自动 +0.01
  p.inf.upgrades = [];
  p.inf.times = new Decimal(5);
  p.points = new Decimal("1.79e308");
  sandbox.ADI_doInfReset();
  if (!p.inf.times.eq(6)) fails.push("无限重置后次数应为 6，实为 " + p.inf.times.toString());
  p.inf.upgrades = [33];
  p.inf.times = new Decimal(10);
  sandbox.layers.inf.update(1);
  if (!p.inf.times.sub(10.01).abs().lt(1e-9)) fails.push("IU3.3 每秒应自动 +0.01 次，实为 " + p.inf.times.toString());

  // 清理夹具
  iuClear();
  p.inf.times = new Decimal(0);
  p.inf.points = new Decimal(0);
