/* 层测试：普通挑战 C1–C13（+ C8C / 挑战中不给 IP / IC 完成数折算）
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // ⑱ 普通挑战 C1–C13（CnC 进行中 / CnB 完成奖励）
  var CH_IDS = [11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43, 51];
  if (sandbox.ADI_chId(13) !== 51 || sandbox.ADI_chNum(51) !== 13 || sandbox.ADI_chId(12) !== 43) fails.push("挑战 id 表错位，c12=43 / c13=51");
  if (!sandbox.ADI_chGoal().eq(new Decimal("1.79e308"))) fails.push("挑战目标应为 1.79e308");
  if (!sandbox.layers.ch.challenges || Object.keys(sandbox.layers.ch.challenges).length !== 13) fails.push("ch 层应有 13 个挑战卡");
  // EC12/EC13 已删：ec 层应只有 11 张卡，id 43/51 不存在
  if (!sandbox.layers.ec.challenges || Object.keys(sandbox.layers.ec.challenges).length !== 11) fails.push("ec 层应有 11 张挑战卡（EC12/13 已删）");
  if (sandbox.ADI_ecDoneCount() !== 0 || sandbox.ADI_ecId(12) !== undefined || sandbox.ADI_ecId(13) !== undefined) fails.push("EC12/EC13 不该还有 id 映射");

  // 复位到干净状态
  p.ch.challenges = {};
  for (const cid of CH_IDS) p.ch.challenges[cid] = 0;
  p.ch.activeChallenge = null;
  for (let i = 1; i <= 8; i++) { p.a.buyables[10 + (i <= 4 ? i : i)] = new Decimal(0); }
  for (const bid of [11,12,13,14,21,22,23,24,31,32,33,34]) p.a.buyables[bid] = new Decimal(0);
  for (let i = 1; i <= 8; i++) p.a["prod" + i] = new Decimal(0);
  p.a.dsMult = new Decimal(1);
  p.a.infTimer = 0;
  p.a.lastBuy = 0;
  p.timePlayed = 0;
  p.points = new Decimal("1e40");

  // 基准值：A1D 买 4 次 → 数量 4、效果数 4
  p.a.buyables[11] = new Decimal(4);
  var baseAmt1 = sandbox.ADI_dimAmt(1).toNumber();
  var baseEff1 = sandbox.ADI_effPcs("a", 11).toNumber();
  if (Math.abs(baseAmt1 - 4) > 1e-9 || Math.abs(baseEff1 - 4) > 1e-9) fails.push("挑战基准：A1D 数量/效果数应为 4");

  // C1C：A1D 数量 ^0.5、效果数量 ×0.5（数量也读 effPcs：4×0.5=2 → 2^0.5）
  p.ch.activeChallenge = 11;
  if (!sandbox.ADI_c(1)) fails.push("ADI_c(1) 应识别当前 c1");
  if (Math.abs(sandbox.ADI_dimAmt(1).toNumber() - Math.pow(2, 0.5)) > 1e-9) fails.push("C1C：A1D 数量应 (4×0.5)^0.5");
  if (Math.abs(sandbox.ADI_effPcs("a", 11).toNumber() - 2) > 1e-9) fails.push("C1C：A1D 效果数应 4×0.5=2");
  p.ch.activeChallenge = null;

  // C5C：价格 costPcs ×1.25（A1D pcs=4 → 5）
  p.ch.activeChallenge = 22;
  if (Math.abs(sandbox.ADI_costPcs("a", 11).toNumber() - 5) > 1e-9) fails.push("C5C：costPcs 应 4×1.25=5");
  p.ch.activeChallenge = null;

  // C10C：DB 效果失效，AD 价格 ÷ DBMult^2
  var dbSavedC10 = p.a.buyables[32];
  p.a.buyables[32] = new Decimal(2);
  p.ch.activeChallenge = 41;
  var c10Div = sandbox.ADI_dbMult().pow(2);
  if (!sandbox.ADI_ch10CostDiv(1).sub(c10Div).abs().lt(1e-9)) fails.push("C10C：除子应为 DBMult²");
  var c10Cost = sandbox.ADI_A1Dcost();
  p.ch.activeChallenge = null;
  var normalCost10 = sandbox.ADI_A1Dcost();
  if (!c10Cost.times(c10Div).sub(normalCost10).abs().lt(normalCost10.times(1e-9))) fails.push("C10C：AD 价格应 ÷ DBMult²");
  p.a.buyables[32] = dbSavedC10;

  // C7C：奇数维度数量 ^0.75、效果数量 ×0.5（数量也读 effPcs：A3D pcs=4 → amt (4×0.5)^0.75、eff 2）
  p.a.buyables[13] = new Decimal(4);
  p.ch.activeChallenge = 31;
  if (Math.abs(sandbox.ADI_effPcs("a", 13).toNumber() - 2) > 1e-9) fails.push("C7C：A3D 效果数应 4×0.5=2");
  if (Math.abs(sandbox.ADI_dimAmt(3).toNumber() - Math.pow(2, 0.75)) > 1e-9) fails.push("C7C：A3D 数量应 (4×0.5)^0.75");
  p.ch.activeChallenge = null;
  p.a.buyables[13] = new Decimal(0);

  // C2C：AD 倍率 ÷3^序号（用 ADI_ch2Curse 直接验乘数）
  p.ch.activeChallenge = 12;
  if (!sandbox.ADI_ch2Curse(3).sub(27).abs().lt(1e-9)) fails.push("C2C：序号 3 应 ÷3^3=27");
  p.ch.activeChallenge = null;

  // C12C：TB 第一效果 ×0、第二效果系数 −6
  p.a.buyables[34] = new Decimal(4);
  p.ch.activeChallenge = 43;
  if (!sandbox.ADI_tbEff1().eq(0)) fails.push("C12C：TB 第一效果应为 0");
  var tbEff2Curse = new Decimal(4).pow(0.75).times(4);
  if (!sandbox.ADI_tbEff2().sub(tbEff2Curse).abs().lt(1e-9)) fails.push("C12C：TB 第二效果系数应 10−6=4");
  p.ch.activeChallenge = null;

  // C9C：Tkspd 有效购买数 ×0.5
  p.a.buyables[31] = new Decimal(3);
  var tsPcsBase = sandbox.ADI_tsEffPcs().toNumber();
  p.ch.activeChallenge = 33;
  if (Math.abs(sandbox.ADI_tsEffPcs().toNumber() - tsPcsBase / 2) > 1e-9) fails.push("C9C：Ts 有效数应减半");
  p.ch.activeChallenge = null;
  p.a.buyables[31] = new Decimal(0);

  // C13C：偶数维度倍率 ×0；9 个 IU 全失效
  p.a.buyables[12] = new Decimal(2);
  var a2Before = sandbox.ADI_A2Dmult().toNumber();
  p.ch.activeChallenge = 51;
  if (!sandbox.ADI_A2Dmult().eq(0)) fails.push("C13C：A2D 倍率应为 0");
  if (a2Before <= 0) fails.push("C13C 基准：A2D 倍率应 >0");
  p.inf.upgrades = [11, 12, 13, 21, 22, 23, 31, 32, 33];
  if (!sandbox.ADI_iu11Effect().eq(1) || !sandbox.ADI_iu21Effect().eq(0)) fails.push("C13C：IU 效果应全部失效");
  // IU3.3 的 update 守卫也要走 ADI_iuOn（C13C 期间不自动加次数）
  var c13Times = p.inf.times;
  sandbox.layers.inf.update(1);
  if (!p.inf.times.eq(c13Times)) fails.push("C13C：IU3.3 不该自动加无限次数，实为 " + p.inf.times.toString());
  p.ch.activeChallenge = null;
  p.inf.upgrades = [];
  p.a.buyables[12] = new Decimal(0);

  // C1B：完成数 ≥1 → Startcost ÷4^完成数
  p.ch.challenges[11] = 1;
  if (!sandbox.ADI_ch1StartDiv().eq(4)) fails.push("C1B：完成 1 个应 Startcost ÷4");
  p.ch.challenges[11] = 0;

  // C2B：(1+DB×0.1+TB×0.25+G×1.5)^2
  p.a.buyables[32] = new Decimal(2);
  p.a.buyables[34] = new Decimal(4);
  p.a.buyables[33] = new Decimal(1);
  p.ch.challenges[12] = 1;
  var c2Expect = new Decimal(1).add(0.2).add(1).add(0.5).pow(2);
  if (!sandbox.ADI_ch2Reward().sub(c2Expect).abs().lt(1e-9)) fails.push("C2B：奖励倍率应 (1+0.2+1+0.5)^2");
  p.ch.challenges[12] = 0;

  // C3B：×(1+0.1×本次无限秒数)
  p.a.infTimer = 10;
  p.ch.challenges[13] = 1;
  if (!sandbox.ADI_ch3Reward().eq(2)) fails.push("C3B：10 秒应 ×2");
  p.ch.challenges[13] = 0;
  p.a.infTimer = 0;

  // C7B：A0D–A8D 各 log10(100+该维数量)，9 项叠乘后再 ^0.5
  p.pu.upgrades = [21];                 // 解锁 A0D
  p.a.prod0 = new Decimal(4);
  for (let i = 1; i <= 8; i++) {
    p.a.buyables[sandbox.ADI_dimBuyableId(i)] = new Decimal(i);
    p.a["prod" + i] = new Decimal(0);
  }
  p.ch.challenges[31] = 1;              // C7 完成的 id
  var c7Prod = new Decimal(1);
  for (let i = 0; i <= 8; i++) c7Prod = c7Prod.times(new Decimal(i === 0 ? 4 : i).add(100).log10());
  if (!sandbox.ADI_ch7Reward().sub(c7Prod.pow(0.5)).abs().lt(1e-9)) {
    fails.push("C7B：应为 A0D–A8D log10(100+数量) 叠乘 ^0.5，实为 " + sandbox.ADI_ch7Reward().toString());
  }
  p.ch.challenges[31] = 0;
  p.pu.upgrades = [];

  // C9B：Tkspd MultpP +0.01
  p.ch.challenges[33] = 1;
  var ch9Base = sandbox.ADI_tsUpgEffect().toNumber();
  p.ch.challenges[33] = 0;
  var ch9No = sandbox.ADI_tsUpgEffect().toNumber();
  var ch9G2 = sandbox.ADI_geffect2().toNumber();
  if (Math.abs(ch9Base - ch9No - 0.01 * ch9G2) > 1e-9) fails.push("C9B：Tkspd 底数应 +0.01（再乘星系效果）");
  p.ch.challenges[33] = 1;

  // C11B / C12B（完成奖励）
  if (!sandbox.ADI_chDone(9)) fails.push("C9B 完成判定失败");
  if (sandbox.ADI_chDone(11)) fails.push("C11B 未完成时不应生效");
  // C11B：星系第一效果系数 +0.005（底数 1+G 的 G=1 → 系数从 0.015 变 0.02）
  p.a.buyables[33] = new Decimal(1);
  var c11Off = sandbox.ADI_geffect1().toNumber();
  p.ch.challenges[42] = 1;
  var c11On = sandbox.ADI_geffect1().toNumber();
  p.ch.challenges[42] = 0;
  p.a.buyables[33] = new Decimal(0);
  if (Math.abs(c11On / c11Off - 0.02 / 0.015) > 1e-9) fails.push("C11B：星系第一效果系数应 +0.005");
  p.ch.challenges[33] = 0;

  // C13B：无限次数 = max(1, 最高DB^0.5)；被动 IP 系数 = 0.0001/(lg(1e10+gain))^2
  p.ch.challenges[51] = 1;
  p.a.peakDimBoost = new Decimal(16);
  if (!sandbox.ADI_infTimesGain().sub(4).abs().lt(1e-9)) fails.push("C13B：最高 DB 16 应给 4 次无限次数（16^0.5）");
  p.a.peakDimBoost = new Decimal(0);
  if (!sandbox.ADI_infTimesGain().eq(1)) fails.push("C13B：峰值为 0 应保底 1 次");
  // 峰值须跨 DB/G/TB 等 a 层普通重置保留（否则 C13B 永远读到 0）
  p.a.peakDimBoost = new Decimal(16);
  p.a.infTimer = 7;
  sandbox.ADI_doDBReset();
  if (!p.a.peakDimBoost.eq(16)) fails.push("C13B：DB 重置不该清 DB 峰值，实为 " + (p.a.peakDimBoost || 0).toString());
  if (p.a.infTimer !== 7) fails.push("C3B：DB 重置不该清本次无限计时，实为 " + p.a.infTimer);
  if (!sandbox.ADI_infTimesGain().sub(4).abs().lt(1e-9)) fails.push("C13B：DB 重置后峰值仍应给 4 次");
  // CC2B 下 doDBReset 早退：峰值必须在买 DB 时记录，否则 C13B 放大失效
  p.cc.challenges[12] = 1;
  p.a.peakDimBoost = new Decimal(0);
  p.a.buyables[32] = new Decimal(15);
  p.a.buyables[24] = new Decimal("1e100");   // A8D = 24
  sandbox.ADI_buyDB();
  if (!p.a.peakDimBoost.eq(16)) fails.push("C13B：CC2B 下买 DB 仍应更新峰值，实为 " + p.a.peakDimBoost.toString());
  p.cc.challenges[12] = 0;
  p.a.peakDimBoost = new Decimal(0);
  p.a.infTimer = 0;
  p.points = new Decimal("1.79e308");
  var ipGain = sandbox.ADI_infGain();
  var passiveExpect = new Decimal(0.0001).div(ipGain.add("1e10").log10().pow(2));
  if (!sandbox.ADI_ch13PassiveIPRate().sub(passiveExpect).abs().lt(passiveExpect.times(1e-9))) fails.push("C13B：被动 IP 系数不符");
  p.ch.challenges[51] = 0;

  // 进出挑战的 fullReset 不崩、不给 IP / 无限次数
  p.inf.points = new Decimal(0);
  p.inf.times = new Decimal(0);
  p.a.infTimer = 12;
  sandbox.ADI_fullReset();
  if (!p.inf.points.eq(0) || !p.inf.times.eq(0)) fails.push("挑战进出不该给 IP / 无限次数");
  if (Number(p.inf.lastDuration) !== 12) fails.push("fullReset 应先记本次时长 12s");
  if (p.a.infTimer !== 0) fails.push("fullReset 应清本次计时");

  // C/IC 进出直接走 I 级重置内容：AM 免费标记 / Rep 数量计时 / ID 数量 / InfPWR / Ctn 全按级别清，挑战完成状态保留
  var iSnap = { amFree: p.adiAmFree, rep: p.rep.points, repTimer: p.rep.timer, power: p.inf.power,
    idAmt: p.inf.idAmt1, idPcs: p.inf.buyables[21], chDone: p.ch.challenges[11], ctn: p.ctn.points };
  p.adiAmFree = true; p.rep.points = new Decimal(50); p.rep.timer = 7;
  p.inf.power = new Decimal(16); p.inf.buyables[21] = new Decimal(3);
  p.inf.idAmt1 = new Decimal(9); p.ctn.points = new Decimal(5); p.ch.challenges[11] = 1;
  sandbox.ADI_fullReset();
  if (p.adiAmFree) fails.push("I 级挑战重置应清 AM 免费标记");
  if (!p.rep.points.eq(0) || p.rep.timer !== 0) fails.push("I 级挑战重置应清复制品数量/计时");
  if (!p.inf.power.eq(0)) fails.push("I 级挑战重置应清 InfPWR");
  if (!p.inf.idAmt1.eq(3)) fails.push("I 级挑战重置应把 ID 数量回价格购买数");
  if (!p.ctn.points.eq(0)) fails.push("I 级挑战重置应清 Ctn");
  if (!p.ch.challenges[11]) fails.push("I 级挑战重置不应清挑战完成状态");
  p.adiAmFree = iSnap.amFree; p.rep.points = iSnap.rep; p.rep.timer = iSnap.repTimer;
  p.inf.power = iSnap.power; p.inf.idAmt1 = iSnap.idAmt; p.inf.buyables[21] = iSnap.idPcs;
  p.ch.challenges[11] = iSnap.chDone; p.ctn.points = iSnap.ctn;

  // QoL（原自动化，层 id / 函数 / 存档字段仍为 auto）：完成挑战永久解锁开关；NG 清 ch 不清 auto；倍率奖励仍随 NG 失效
  if (layers.auto.name !== "QoL" || layers.auto.symbol !== "QoL") fails.push("auto 层显示名应为 QoL（层 id 不变）");
  if (sandbox.ADI_ngResetLayers().indexOf("auto") >= 0) fails.push("auto 层不该被 NG 重置");
  if (Object.keys(layers.auto.clickables).length !== 28) fails.push("自动化页应有 28 个开关（含 Continuum / CC5 三项 / CC2–CC4 三项）");
  p.auto.owned = {};
  p.auto.enabled = {};
  if (sandbox.ADI_autoOwned(1)) fails.push("未完成时不该已解锁自动化");
  p.ch.challenges = p.ch.challenges || {};
  p.ch.challenges[11] = 1;
  sandbox.ADI_checkAutoUnlocks();   // 补登记由每 tick 的检查做（getter 只读）
  if (!sandbox.ADI_autoOwned(1) || !sandbox.ADI_autoActive(1)) fails.push("完成 c1 应解锁并默认开启自动 A1D");
  if (!p.auto.owned.a1) fails.push("完成 c1 应写入 player.auto.owned.a1");
  sandbox.layerDataReset("ch");
  if (sandbox.ADI_chDone(1)) fails.push("NG 后挑战完成状态应清空");
  if (!sandbox.ADI_autoOwned(1) || !sandbox.ADI_autoActive(1)) fails.push("NG 后自动化解锁应永久保留");
  sandbox.ADI_toggleAuto(1);
  if (sandbox.ADI_autoActive(1) || p.auto.enabled.a1 !== 0) fails.push("自动化开关应能关闭");
  sandbox.ADI_toggleAuto(1);
  if (!sandbox.ADI_autoActive(1)) fails.push("自动化开关应能重新开启");
  p.auto.owned.ip = 1;
  p.auto.enabled.ip = 1;
  p.ch.challenges[51] = 0;
  if (sandbox.ADI_ch13PassiveIPRate().lte(0)) fails.push("被动 IP 属于自动化，解锁且开关开启即生效");
  sandbox.ADI_toggleAuto(13);
  if (!sandbox.ADI_ch13PassiveIPRate().eq(0)) fails.push("被动 IP 开关关闭后应归 0");
  sandbox.ADI_toggleAuto(13);
  // 无限次数增加才是奖励：未完成 c13 时恒 1，完成后按最高 DB ^0.5
  p.a.peakDimBoost = new Decimal(16);
  if (!sandbox.ADI_infTimesGain().eq(1)) fails.push("未完成 c13 时无限次数应恒 1");
  p.ch.challenges[51] = 1;
  if (!sandbox.ADI_infTimesGain().sub(4).abs().lt(1e-9)) fails.push("完成 c13 后无限次数应按最高 DB^0.5");
  p.ch.challenges[51] = 0;

// ===== part 2 =====
  // === YG 2026-11-29 三条新机制（放末尾，避免污染前面测试）===

  // ① C8C：献祭重置所有维度（A1D–A8D 购买次数 + 生产累积全清），Tkspd/DB/G 不动；倍率 = 本次 × 当前^0.8
  resetDims();
  for (let i = 1; i <= 8; i++) { p.a.buyables[sandbox.ADI_dimBuyableId(i)] = new Decimal("1e8"); p.a["prod" + i] = new Decimal(2); }
  p.a.buyables[31] = new Decimal(5);   // Tkspd
  p.a.buyables[32] = new Decimal(4);   // DB
  p.a.buyables[33] = new Decimal(2);   // G
  p.a.dsMult = new Decimal(7);
  p.ch.activeChallenge = 32;           // C8（ADI_CH_IDS[7] = 32）
  if (!sandbox.ADI_c(8)) fails.push("应处于 C8 挑战中");
  var dsGainBefore = sandbox.ADI_dsMultGain();
  if (!dsGainBefore.gt(1)) fails.push("C8C 断言前需保证本次献祭倍率 >1");
  var expectedDs = dsGainBefore.times(new Decimal(7).pow(0.8));
  sandbox.ADI_doSacrifice();
  for (let i = 1; i <= 8; i++) {
    if (!p.a.buyables[sandbox.ADI_dimBuyableId(i)].eq(0)) fails.push("C8C：献祭后 A" + i + "D 购买次数应清零");
    if (!p.a["prod" + i].eq(0)) fails.push("C8C：献祭后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[31].eq(5) || !p.a.buyables[32].eq(4) || !p.a.buyables[33].eq(2)) fails.push("C8C：献祭不该动 Tkspd / DB / G");
  if (!p.a.dsMult.sub(expectedDs).abs().lt(1e-9)) fails.push("C8C：献祭倍率应为本次×当前^0.8 = " + expectedDs.toString() + "，实为 " + p.a.dsMult.toString());
  p.ch.activeChallenge = null;

  // C8B：完成后每次献祭的 gain 都吃到 ×(1+A8D amt)^3（canSacrifice 同口径）
  {
    const snapC8Done = p.ch.challenges[32];
    for (let i = 1; i <= 8; i++) {
      p.a.buyables[sandbox.ADI_dimBuyableId(i)] = new Decimal("1e8");
      p.a["prod" + i] = new Decimal(2);
    }
    p.ch.challenges[32] = 0;
    const rawGain = sandbox.ADI_dsMultGain();
    p.ch.challenges[32] = 1;
    const a8Amt = sandbox.ADI_dimAmt(8);
    const c8bWant = rawGain.times(a8Amt.add(1).pow(3));
    if (!sandbox.ADI_dsMultGain().sub(c8bWant).abs().div(c8bWant).lt(1e-9)) {
      fails.push("C8B：gain 应每次都 ×(1+A8D amt)^3");
    }
    if (!sandbox.ADI_canSacrifice()) fails.push("C8B：gain 抬高后本次应可献祭");
    p.ch.challenges[32] = snapC8Done;
  }

  // ② 挑战中进行无限重置不获得 IP（普通挑战 / 无限挑战），退出后恢复
  resetDims();
  p.pu.upgrades = [];
  p.points = new Decimal("1e300");
  var ipGainNormal = sandbox.ADI_infGain();
  if (!ipGainNormal.gt(0)) fails.push("非挑战中 IP 收益应 >0");
  p.ch.activeChallenge = 11;
  if (!sandbox.ADI_infGain().eq(0)) fails.push("普通挑战中无限重置 IP 应为 0");
  p.ch.activeChallenge = null;
  p.ic.activeChallenge = 11;
  if (!sandbox.ADI_infGain().eq(0)) fails.push("无限挑战中无限重置 IP 应为 0");
  p.ic.activeChallenge = null;
  if (!sandbox.ADI_infGain().eq(ipGainNormal)) fails.push("退出挑战后 IP 收益应恢复");

  // ③ 每个无限挑战完成数视为 2 个额外普通挑战完成数（IU2.2 = 2^完成数）
  p.ch.challenges = {}; for (const cid of CH_IDS) p.ch.challenges[cid] = 0;
  p.ic.challenges = p.ic.challenges || {};
  for (const iid of [11, 12, 13, 21, 22, 23, 31, 32]) p.ic.challenges[iid] = 0;
  p.ch.challenges[11] = 1;
  p.ic.challenges[11] = 1;
  p.ic.challenges[12] = 1;
  if (sandbox.ADI_completedChallenges() !== 5) fails.push("挑战完成数应为 1 + 2×2 = 5，实为 " + sandbox.ADI_completedChallenges());
  p.inf.upgrades = [22];
  if (!sandbox.ADI_iu22Effect().sub(32).abs().lt(1e-9)) fails.push("IU2.2 效果应为 2^5=32，实为 " + sandbox.ADI_iu22Effect().toString());
  p.inf.upgrades = [];
  p.ic.challenges = {};
  p.ch.challenges[11] = 0;

  // YG 2026-12-07：进入 C / IC 重置 InfPWR（保留级别 G5 < 挑战重置级别 I6）
  p.inf.power = new Decimal(16);
  if (typeof sandbox.layers.ch.challenges[11].onEnter === "function") {
    sandbox.layers.ch.challenges[11].onEnter();
    if (!p.inf.power.eq(0)) fails.push("进入 C 应重置 InfPWR，实为 " + p.inf.power.toString());
  } else fails.push("C1 挑战卡缺 onEnter");
  p.inf.power = new Decimal(16);
  if (typeof sandbox.layers.ic.challenges[11].onEnter === "function") {
    sandbox.layers.ic.challenges[11].onEnter();
    if (!p.inf.power.eq(0)) fails.push("进入 IC 应重置 InfPWR，实为 " + p.inf.power.toString());
  } else fails.push("IC1 挑战卡缺 onEnter");
  p.inf.power = new Decimal(0);
