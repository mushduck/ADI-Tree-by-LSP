/* 层测试：无限挑战 IC1–IC8
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // 无限挑战 IC1–IC8（YG 给定数值）
  var icGoalWant = [new Decimal("1e308"), new Decimal("1e19712"), new Decimal("1e15092")];
  var icGoalGot = [sandbox.ADI_icGoal(1), sandbox.ADI_icGoal(7), sandbox.ADI_icGoal(8)];
  for (let k = 0; k < 3; k++) {
    if (!icGoalGot[k].sub(icGoalWant[k]).abs().div(icGoalWant[k]).lt(1e-9)) fails.push("IC 目标应为 1e(308n²)，IC7/IC8 已对调（第 " + k + " 项实为 " + icGoalGot[k].toString() + "）");
  }
  p.ic.challenges = {};
  p.ic.activeChallenge = null;
  p.pu.upgrades = [];
  p.a.buyables[11] = new Decimal(4);
  p.a.buyables[31] = new Decimal(3);
  p.a.buyables[32] = new Decimal(2);
  p.a.buyables[33] = new Decimal(2);
  p.inf.power = new Decimal(16);

  // IC1C：IC1 内 C1 限制同时生效（A1D 4 pcs → 数量 (4×0.5)^0.5）
  p.ic.activeChallenge = 11;
  if (Math.abs(sandbox.ADI_dimAmt(1).toNumber() - Math.pow(2, 0.5)) > 1e-9) fails.push("IC1C 应让 C1C 同时生效");
  p.ic.activeChallenge = null;

  // IC1B：条件 = IC1 已完成 且 该 ID 自动化开启（IC1 完成状态用 auto 层 i1 解锁标记，跨 NG 保留）
  var savedOwned = Object.assign({}, p.auto.owned);
  var savedEnabled = Object.assign({}, p.auto.enabled);
  var ic1Expect = sandbox.ADI_tsMult().log10().toNumber();
  // IC1 未完成（i1 未解锁）：即使自动化开着也不生效
  p.auto.owned = {}; p.auto.enabled = {};
  for (let i = 1; i <= 8; i++) { p.auto.owned["i" + i] = 1; p.auto.enabled["i" + i] = 1; }
  delete p.auto.owned.i1;
  if (Math.abs(sandbox.ADI_idMult(1).toNumber() - sandbox.ADI_idMult(2).toNumber()) > 1e-9) fails.push("IC1B：IC1 未完成时 ID1 不该吃到倍率");
  // IC1 完成（i1 解锁）：8 个 ID 只要自己的自动化开着就吃倍率
  p.auto.owned.i1 = 1;
  for (let i = 1; i <= 8; i++) {
    const on = sandbox.ADI_idMult(i).toNumber();
    p.auto.enabled["i" + i] = 0;
    const off = sandbox.ADI_idMult(i).toNumber();
    p.auto.enabled["i" + i] = 1;
    if (Math.abs(on / off - ic1Expect) > 1e-6) fails.push("IC1B：ID" + i + " 开启自动化后倍率应 ×log10(Tickspeed 效果)");
  }
  p.auto.owned = savedOwned; p.auto.enabled = savedEnabled;

  // IC2C：DB/G/TB 有效数量 ×0.25；DS 倍率 ×A1D^0.25
  var ic2DbBase = sandbox.ADI_effPcs("a", 32).toNumber();
  p.ic.activeChallenge = 12;
  if (Math.abs(sandbox.ADI_effPcs("a", 32).toNumber() / ic2DbBase - 0.25) > 1e-9) fails.push("IC2C：DB 有效数量应 ×0.25");
  var ic2DsIn = sandbox.ADI_dsMultGain().toNumber();
  p.ic.activeChallenge = null;
  var ic2DsOut = sandbox.ADI_dsMultGain().toNumber();
  if (!(ic2DsIn > ic2DsOut)) fails.push("IC2C：DS 倍率应乘 A1D^0.25");
  // IC2B：DS 不重置生产累积
  p.ic.challenges[12] = 1;
  p.a.buyables[24] = new Decimal(10);
  p.a.dsMult = new Decimal(1);
  p.a.prod1 = new Decimal(7);
  sandbox.ADI_doSacrifice();
  if (!p.a.prod1.eq(7)) fails.push("IC2B：DS 不应重置生产累积");
  p.ic.challenges[12] = 0;

  // IC3C：Ts 有效数量 ^0.75；IC3B：星系第二效果底数 +0.005
  var ic3TsBase = sandbox.ADI_tsEffPcs().toNumber();
  p.ic.activeChallenge = 13;
  if (Math.abs(sandbox.ADI_tsEffPcs().toNumber() - Math.pow(ic3TsBase, 0.75)) > 1e-6) fails.push("IC3C：Ts 有效数量应 ^0.75");
  p.ic.activeChallenge = null;
  var ic3GBase = sandbox.ADI_geffect2().toNumber();
  p.ic.challenges[13] = 1;
  var ic3GDon = sandbox.ADI_geffect2().toNumber();
  if (Math.abs(ic3GDon / ic3GBase - Math.pow(1.015 / 1.01, 2)) > 1e-9) fails.push("IC3B：星系第二效果底数应 +0.005");
  p.ic.challenges[13] = 0;

  // IC4C：ADMult^0.75；IC4B：ADMult^1.05
  var ic4Base = sandbox.ADI_A1Dmult().toNumber();
  p.ic.activeChallenge = 21;
  if (Math.abs(sandbox.ADI_A1Dmult().toNumber() - Math.pow(ic4Base, 0.75)) > 1e-6) fails.push("IC4C：ADMult 应 ^0.75");
  p.ic.activeChallenge = null;
  p.ic.challenges[21] = 1;
  if (Math.abs(sandbox.ADI_A1Dmult().toNumber() / ic4Base - Math.pow(ic4Base, 0.05)) > 1e-6) fails.push("IC4B：ADMult 应 ^1.05");
  p.ic.challenges[21] = 0;

// ===== part 2 =====
  // IC5C：仅 DB/TB/G 价格 pcs ×1.5（AD/Ts 不再吃）；IC5B：DB/TB/G 效果 pcs ×1.05
  var ic5PcsBase = { 11: sandbox.ADI_costPcs("a", 11).toNumber(), 31: sandbox.ADI_costPcs("a", 31).toNumber(),
    32: sandbox.ADI_costPcs("a", 32).toNumber(), 33: sandbox.ADI_costPcs("a", 33).toNumber(), 34: sandbox.ADI_costPcs("a", 34).toNumber() };
  p.ic.activeChallenge = 22;
  for (const id of [11, 31]) if (Math.abs(sandbox.ADI_costPcs("a", id).toNumber() / ic5PcsBase[id] - 1) > 1e-9) fails.push("IC5C：AD/Ts 价格 pcs 不该 ×1.5（id" + id + "）");
  for (const id of [32, 33, 34]) if (Math.abs(sandbox.ADI_costPcs("a", id).toNumber() / ic5PcsBase[id] - 1.5) > 1e-9) fails.push("IC5C：DB/TB/G 价格 pcs 应 ×1.5（id" + id + "）");
  p.ic.activeChallenge = null;
  var ic5EffBase = sandbox.ADI_effPcs("a", 32).toNumber();
  p.ic.challenges[22] = 1;
  if (Math.abs(sandbox.ADI_effPcs("a", 32).toNumber() / ic5EffBase - 1.05) > 1e-9) fails.push("IC5B：DB 效果 pcs 应 ×1.05");
  if (Math.abs(sandbox.ADI_effPcs("a", 33).toNumber() / sandbox.ADI_pcs("a", 33).toNumber() - 1.05) > 1e-9) fails.push("IC5B：G 效果 pcs 应 ×1.05");
  if (Math.abs(sandbox.ADI_effPcs("a", 34).toNumber() / sandbox.ADI_pcs("a", 34).toNumber() - 1.05) > 1e-9) fails.push("IC5B：TB 效果 pcs 应 ×1.05");
  p.ic.challenges[22] = 0;

  // IC7C：Power 指数 ×0（效果=1）、星系 effPcs ×0.3、DB effPcs ×星系effPcs；IC7B：Power 指数 +0.5（自动 I7D）
  var ic7GBase = sandbox.ADI_effPcs("a", 33).toNumber();
  var ic7DbBase = sandbox.ADI_effPcs("a", 32).toNumber();
  var ic7IdBase = sandbox.ADI_idMult(1).toString();
  p.ic.activeChallenge = 31;
  if (Math.abs(sandbox.ADI_effPcs("a", 33).toNumber() / ic7GBase - 0.3) > 1e-9) fails.push("IC7C：星系有效数量应 ×0.3");
  var ig7 = sandbox.ADI_effPcs("a", 33).toNumber();
  if (Math.abs(sandbox.ADI_effPcs("a", 32).toNumber() / ic7DbBase - ig7) > 1e-9) fails.push("IC7C：DB 有效数量应 ×星系有效数量（星系已×0.3）");
  if (!sandbox.ADI_powerMult().eq(1)) fails.push("IC7C：无限力量指数×0 后效果应为 1，实为 " + sandbox.ADI_powerMult().toString());
  if (!sandbox.ADI_idMult(1).eq(ic7IdBase)) fails.push("IC7C 不该让 ID 倍率 ×0");
  p.ic.activeChallenge = null;
  var ic7PowerBase = sandbox.ADI_powerMult().toNumber();
  p.ic.challenges[31] = 1;
  if (Math.abs(sandbox.ADI_powerMult().toNumber() / ic7PowerBase - Math.pow(16, 0.5)) > 1e-6) fails.push("IC7B：Power 指数应 +0.5");
  p.ic.challenges[31] = 0;

  // 交换后 IC6C：复制品升级效果 pcs 固定 50 + Rep 因子改除数；IC6B：复制速度 ×Ts有效数量^0.25
  p.ic.activeChallenge = 23;
  if (!sandbox.ADI_effPcs("rep", 11).eq(50)) fails.push("IC6C：复制品升级效果 pcs 应为 50");
  if (!sandbox.ADI_effPcs("rep", 12).eq(50)) fails.push("IC6C：RepU2 效果 pcs 应为 50");
  var repFactorNormal = sandbox.ADI_repMult();
  if (!sandbox.ADI_idMult(6).eq(sandbox.ADI_ID6mult().div(repFactorNormal))) fails.push("IC6C：ID 倍率应把 Rep 因子改除数");
  p.ic.activeChallenge = null;
  var ic6IntervalBase = sandbox.ADI_repInterval().toNumber();
  p.ic.challenges[23] = 1;
  if (!(sandbox.ADI_repInterval().toNumber() < ic6IntervalBase)) fails.push("IC6B：复制速度应加快");
  p.ic.challenges[23] = 0;
  // IC6C：进入挑战时复制品数量回到 1（放最后：onEnter 会 fullReset 清 a 层，避免影响上面 IC6B 基准）
  p.rep.points = new Decimal("1e50");
  if (typeof layers.ic.challenges[23].onEnter === "function") {
    layers.ic.challenges[23].onEnter();
    if (!sandbox.ADI_repAmt().eq(1)) fails.push("IC6C：进入时复制品数量应回到 1，实为 " + sandbox.ADI_repAmt().toString());
  } else fails.push("IC6 challenge 缺 onEnter");
  // onEnter 的 fullReset 清了 a 层与 InfPWR（YG 2026-12-07），重建 IC8C 所需夹具
  p.ic.activeChallenge = null;
  p.a.buyables[32] = new Decimal(2); p.a.buyables[33] = new Decimal(2);
  p.inf.power = new Decimal(16);

  // IC8C：Power 指数 ÷5（2.5→0.5）、ADMult ×Rep^0.5；IC8B：无限重置保留 Rep（自动 I8D）
  var ic8PowerBase = sandbox.ADI_powerMult().toNumber();
  var a1NoIc8 = sandbox.ADI_A1Dmult().toNumber();
  var rep8Add = sandbox.ADI_cc5RepAmt().max(1).pow(0.5).toNumber();
  p.ic.activeChallenge = 32;
  var ic8Expect = new Decimal(16).pow(0.5).toNumber();
  if (Math.abs(sandbox.ADI_powerMult().toNumber() - ic8Expect) > 1e-6) fails.push("IC8C：Power 指数应 ÷5（^0.5），实为 " + sandbox.ADI_powerMult().toString());
  // ADMult ×Rep^0.5：以 A1D 倍率为代表；同时扣掉 IC8C 对 Power 指数的 ÷5 影响
  var a1InIc8 = sandbox.ADI_A1Dmult().toNumber();
  var powerInIc8 = sandbox.ADI_powerMult().toNumber();
  var a1WantRatio = rep8Add * powerInIc8 / ic8PowerBase;
  if (Math.abs(a1InIc8 / a1NoIc8 - a1WantRatio) > 1e-6) fails.push("IC8C：ADMult 应 ×Rep^0.5");
  p.ic.activeChallenge = null;
  p.ic.challenges[32] = 1;
  p.rep.points = new Decimal(5);
  p.rep.timer = 3;
  sandbox.ADI_onInfPrestige();
  if (!p.rep.points.eq(5)) fails.push("IC8B：无限重置应保留 Rep 数量");
  p.ic.challenges[32] = 0;
  if (!(ic8PowerBase > ic8Expect)) fails.push("IC8C 基线 Power 指数应大于 0.5");

  // IC 自动化解锁：IC1–IC8 → 自动 I1D–I8D；IC2 额外解锁自动 DS
  if (sandbox.ADI_autoId(105) !== "i5" || sandbox.ADI_autoClickId(105) !== 73) fails.push("IC 自动化 id 映射错误");
  p.ic.challenges[11] = 1;
  if (!sandbox.ADI_autoOwned(101)) fails.push("完成 IC1 应解锁自动 I1D");
  p.ic.challenges[12] = 1;
  if (!sandbox.ADI_autoOwned(14)) fails.push("完成 IC2 应解锁自动 DS");
  p.ic.challenges = {}; p.auto.owned = {};
  p.ic.challenges[31] = 1;
  if (!sandbox.ADI_autoOwned(107) || sandbox.ADI_autoOwned(108)) fails.push("IC7 完成应解锁自动 I7D、不该解锁自动 I8D");
  p.ic.challenges = {}; p.auto.owned = {};
  p.ic.challenges[32] = 1;
  if (!sandbox.ADI_autoOwned(108) || sandbox.ADI_autoOwned(107)) fails.push("IC8 完成应解锁自动 I8D、不该解锁自动 I7D");
  p.ic.challenges = {};
  p.ic.activeChallenge = null;
  p.inf.power = new Decimal(0);
