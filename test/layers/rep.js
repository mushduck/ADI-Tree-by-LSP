/* 层测试：复制品 Rep
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // ⑰ 复制品 Rep（数值照旧版 v0.1.20；新版口径 effPcs = costPcs = pcs）
  p.rep.points = new Decimal(1);
  p.rep.timer = 0;
  p.rep.buyables[11] = new Decimal(0);
  p.rep.buyables[12] = new Decimal(0);
  if (!sandbox.ADI_repAmt().eq(1)) fails.push("复制品初值应为 1");
  if (!sandbox.ADI_repCost(11).eq(new Decimal(10).pow(70))) fails.push("RepU1 首价应为 10^70");
  if (!sandbox.ADI_repCost(12).eq(new Decimal(10).pow(70))) fails.push("RepU2 首价应为 10^70");
  p.rep.buyables[11] = new Decimal(1);
  p.rep.buyables[12] = new Decimal(1);
  var rc11 = new Decimal(10).pow(new Decimal(70).add(10).add(new Decimal(1).div(7).pow(2)));
  var rc12 = new Decimal(10).pow(new Decimal(70).add(5).add(new Decimal(0.2).times(new Decimal(1).div(7).pow(1.5))));
  if (!sandbox.ADI_repCost(11).sub(rc11).abs().lt(rc11.times(1e-12))) fails.push("RepU1 pcs=1 价格应为 " + rc11.toString());
  if (!sandbox.ADI_repCost(12).sub(rc12).abs().lt(rc12.times(1e-12))) fails.push("RepU2 pcs=1 价格应为 " + rc12.toString());
  // 间隔：1.2 × (1+0.01×lg2^0.5) × 2^(lg2/600) × 0.9^1；能力 = 1.015
  p.rep.points = new Decimal(2);
  var repLr = new Decimal(2).log10();
  var repIv = new Decimal(1.2).times(new Decimal(1).add(repLr.pow(0.5).times(0.01)))
    .times(new Decimal(2).pow(repLr.div(600))).times(new Decimal(0.9));
  if (!sandbox.ADI_repInterval().sub(repIv).abs().lt(repIv.times(1e-12))) fails.push("Rep 间隔公式不符，实为 " + sandbox.ADI_repInterval().toString());
  if (!sandbox.ADI_repPower().sub(1.015).abs().lt(1e-12)) fails.push("Rep 能力应为 1.015，实为 " + sandbox.ADI_repPower().toString());
  p.rep.points = new Decimal(1);
  // Rep 倍率接进 ID：ID6 一级 40 × (lg(10+1))^3（YG 2026-11-28 改；此时 Rep=1）
  var repMult = new Decimal(11).log10().pow(3);
  if (!sandbox.ADI_repMult().sub(repMult).abs().lt(repMult.times(1e-12))) fails.push("Rep 倍率应为 (lg11)^3");
  p.inf.buyables[26] = new Decimal(1);
  if (!sandbox.ADI_idMult(6).sub(new Decimal(40).times(repMult)).abs().lt(1e-9)) fails.push("ID6 倍率应乘 Rep 因子");
  p.inf.buyables[26] = new Decimal(0);
  // tick：能力 2.5（pcs12=100 ×1.5%），跑一个间隔秒 → 数量 1 × 2.5
  p.rep.buyables[11] = new Decimal(0);
  p.rep.buyables[12] = new Decimal(100);
  p.rep.timer = 0;
  sandbox.ADI_repTick(sandbox.ADI_repInterval().toNumber());
  if (!sandbox.ADI_repAmt().sub(2.5).abs().lt(1e-9)) fails.push("Rep tick 后数量应为 2.5，实为 " + sandbox.ADI_repAmt().toString());
  // 购买：花 IP、pcs +1
  p.inf.points = new Decimal("1e80");
  var repIpBefore = sandbox.ADI_infPoints();
  if (!sandbox.ADI_buyRep(11)) fails.push("IP 充足时应能买 RepU1");
  if (!p.rep.buyables[11].eq(1)) fails.push("买 RepU1 后 pcs 应为 1");
  if (!sandbox.ADI_infPoints().eq(repIpBefore.sub(new Decimal(10).pow(70)))) fails.push("买 RepU1 应扣 10^70 IP");
  // 无限重置：清数量与计时，等级保留
  // 先把 IP 降回小值：1e60 + 个位数收益会被 Decimal 精度吞掉，后面「IP 应增加」的断言会假失败
  p.inf.points = new Decimal(0);
  p.rep.timer = 3;
  p.points = new Decimal("1.79e308");
  sandbox.ADI_doInfReset();
  if (!sandbox.ADI_repAmt().eq(1)) fails.push("无限重置后复制品数量下限应为 1");
  if (p.rep.timer !== 0) fails.push("无限重置应清复制品计时");
  if (!p.rep.buyables[11].eq(1) || !p.rep.buyables[12].eq(100)) fails.push("无限重置应保留复制品升级等级");
  p.rep.buyables[11] = new Decimal(0);
  p.rep.buyables[12] = new Decimal(0);
  p.rep.points = new Decimal(0);

  // powerMult = max(1,power)^2.5，且乘进 AD 倍率
  p.inf.power = new Decimal(0);
  if (!sandbox.ADI_powerMult().eq(1)) fails.push("power=0 时 powerMult 应为 1");
  var multNoPower = sandbox.ADI_A1Dmult();
  p.inf.power = new Decimal(10);
  var pm10 = new Decimal(10).pow(2.5);
  if (!sandbox.ADI_powerMult().sub(pm10).abs().lt(pm10.times(1e-12))) fails.push("power=10 时 powerMult 应为 10^2.5，实为 " + sandbox.ADI_powerMult().toString());
  var multWithPower = sandbox.ADI_A1Dmult();
  if (!multWithPower.sub(multNoPower.times(pm10)).abs().lt(multNoPower.times(pm10).times(1e-12))) {
    fails.push("A1Dmult 应乘上 powerMult（×" + pm10.toString() + "）");
  }

  // 无限重置：ID 等级保留、数量回到价格次数、power 清零、IP 入账
  p.inf.buyables[21] = new Decimal(3);
  p.inf.buyables[22] = new Decimal(2);
  p.inf["idAmt1"] = new Decimal(99);
  p.inf["idAmt2"] = new Decimal(50);
  p.inf.power = new Decimal(1e6);
  p.points = new Decimal("1.79e308");
  var ipBeforeReset = sandbox.ADI_infPoints();
  sandbox.ADI_doInfReset();
  if (!p.inf.buyables[21].eq(3) || !p.inf.buyables[22].eq(2)) fails.push("无限重置不该清 ID 等级");
  if (!sandbox.ADI_idAmt(1).eq(3) || !sandbox.ADI_idAmt(2).eq(2)) fails.push("无限重置后 ID 数量应回到价格次数");
  if (!sandbox.ADI_infPower().eq(0)) fails.push("无限重置应清 Infinity Power");
  if (!sandbox.ADI_infPoints().gt(ipBeforeReset)) fails.push("无限重置应增加 IP");
  for (let i = 1; i <= 8; i++) { p.inf.buyables[20 + i] = new Decimal(0); p.inf["idAmt" + i] = new Decimal(0); }
  p.inf.power = new Decimal(0);
  p.inf.points = new Decimal(0);
