/* 层测试：QoL（自动化，层 id 仍是 auto）
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // 自动化提效：维度买满每帧；重置类间隔 0.05s；同时可买按 G > TB > DB
  p.ch.activeChallenge = null;
  p.ic.activeChallenge = null;
  p.ng.points = new Decimal(1);
  p.auto.owned = { a1: 1, db: 1, g: 1, tb: 1 };
  p.auto.enabled = { a1: 1, db: 1, g: 1, tb: 1 };
  p.a.prod8 = new Decimal(0);
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[24] = new Decimal(1e6);
  p.a.autoTimer = 0;
  p.points = new Decimal(1e6);
  sandbox.ADI_autoTick(0.04);
  if (p.a.buyables[11].lte(0)) fails.push("维度买满应每帧执行，不等 0.05s 检查间隔");
  if (!p.a.buyables[33].eq(0)) fails.push("0.04s 未达 0.05s 检查间隔，不该买 G");
  sandbox.ADI_autoTick(0.01);
  if (!p.a.buyables[33].eq(1)) fails.push("DB/TB/G 同时可买时应优先买 G");
  if (!p.a.buyables[34].eq(0) || !p.a.buyables[32].eq(0)) fails.push("买 G 后不该再买 TB/DB");
  p.auto.enabled.g = 0;
  p.a.buyables[24] = new Decimal(1e6);
  p.a.autoTimer = 0;
  sandbox.ADI_autoTick(0.05);
  if (!p.a.buyables[34].eq(1) || !p.a.buyables[32].eq(0)) fails.push("G 关闭时应优先买 TB 再 DB");
  p.auto.enabled.tb = 0;
  p.a.buyables[24] = new Decimal(1e6);
  p.a.autoTimer = 0;
  sandbox.ADI_autoTick(0.05);
  if (!p.a.buyables[32].eq(1)) fails.push("只剩 DB 可用时应买 DB");

  // 免费购买：反物质 > 1.79e308 后 AD / Tkspd 不扣费（等于门槛仍照常扣）
  p.adiAmFree = false; p.adiIdFree = false;
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  p.points = new Decimal("1.79e308");
  if (sandbox.ADI_amFreeBuy()) fails.push("反物质等于门槛时不该免费购买");
  p.points = new Decimal(1000);                    // 普通量级才能看出扣费（大数会丢精度）
  sandbox.ADI_buyDim(1);
  if (!p.a.buyables[11].eq(1)) fails.push("非免费模式下 A1D 应能正常购买");
  if (!p.points.eq(new Decimal(990))) fails.push("非免费模式下买 A1D 应照常扣费 10");
  p.points = new Decimal("1e309");
  if (!sandbox.ADI_amFreeBuy()) fails.push("反物质超过门槛后应免费购买");
  sandbox.ADI_buyDim(1);
  sandbox.ADI_buyTs();
  if (!p.a.buyables[11].eq(2) || !p.a.buyables[31].eq(1)) fails.push("免费模式下 A1D / Tkspd 仍应正常购买");
  if (!p.points.eq(new Decimal("1e309"))) fails.push("免费模式下买 AD / Tkspd 不该扣反物质");

  // 免费 buyMax：一次跳到当前反物质能买得起的最高等级（不逐单位循环）
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  sandbox.ADI_buyMaxDim(1);
  var freePcs = p.a.buyables[11].toNumber();
  if (freePcs <= 1) fails.push("免费 buyMax 应买多级，实为 " + freePcs);
  // 免费=不扣钱但仍需买得起：买满后停在「价格边界」或 2000 次上限。
  // cost(pcs)=买下一级(pcs+1)的价格，终态应满足 cost(pcs) > AM（下一级买不起）
  if (freePcs < sandbox.ADI_BUYMAX_LIMIT && sandbox.ADI_A1Dcost(freePcs).lte(p.points)) {
    fails.push("免费 buyMax 未买到价格边界，实为 " + freePcs);
  }
  sandbox.ADI_buyMaxTs();
  var freeTs = p.a.buyables[31].toNumber();
  if (freeTs <= 1) fails.push("免费 buyMax Ts 应买多级，实为 " + freeTs);
  if (freeTs < sandbox.ADI_BUYMAX_LIMIT && sandbox.ADI_tsCost(freeTs).lte(p.points)) {
    fails.push("免费 buyMax Ts 未买到价格边界，实为 " + freeTs);
  }
  if (!p.points.eq(new Decimal("1e309"))) fails.push("免费 buyMax 不该扣反物质");
  // 免费二分批量 vs 逐次买满：结果必须一致（普通量级 AM 避免大数精度丢失）
  if (p.adiAmFree) {
    for (const amt of ["1e3", "1e6", "1e10"]) {
      p.points = new Decimal(amt);
      p.a.buyables[11] = new Decimal(0);
      const t = sandbox.ADI_freeMaxPcs((n) => sandbox.ADI_dimCost(1, n), 0);
      sandbox.ADI_buyMaxDim(1);
      if (!p.a.buyables[11].eq(t)) fails.push("免费二分批量应买到 pcs=" + t + "，实为 " + p.a.buyables[11].toString());
      // 逐次对照：免费不扣钱，按单级价格判定买到买不起为止
      p.a.buyables[11] = new Decimal(0);
      let g = 0;
      while (sandbox.ADI_canBuyDim(1) && g++ < 2000) p.a.buyables[11] = p.a.buyables[11].add(1);
      if (!p.a.buyables[11].eq(t)) fails.push("免费二分批量(" + t + ")与逐次买满(" + p.a.buyables[11].toString() + ")不一致，AM=" + amt);
    }
    p.points = new Decimal("1e309");
    p.a.buyables[11] = new Decimal(freePcs);   // 恢复，供下面的显示价格断言使用
  }

  // 反物质不足时（AM=0）免费也不该能买：按钮灰、买满不动
  p.points = new Decimal(0);
  if (sandbox.ADI_canBuyDim(1) || sandbox.ADI_canBuyTs()) fails.push("AM=0 时免费按钮也应不可买（价格约束）");
  var pcsBeforePoor = sandbox.ADI_pcs("a", 11);
  sandbox.ADI_buyMaxDim(1);
  if (!sandbox.ADI_pcs("a", 11).eq(pcsBeforePoor)) fails.push("AM=0 时免费 buyMax 不该买入");
  p.points = new Decimal("1e309");   // 恢复，供下面价格显示断言

  // 免费模式下按钮价格必须与实际购买同源：ADI_dimCost/ADI_tsCost 本身就是「买下一级」的价格，不能再 +1
  var dispDim = sandbox.ADI_displayDimCost(1);
  var dispTs = sandbox.ADI_displayTsCost();
  if (!dispDim.eq(sandbox.ADI_dimCost(1)) || !dispDim.eq(sandbox.ADI_A1Dcost(freePcs))) {
    fails.push("免费模式 AD 显示价格应等于实际购买价 cost(pcs)，实为 " + dispDim.toString());
  }
  if (!dispTs.eq(sandbox.ADI_tsCost())) {
    fails.push("免费模式 Ts 显示价格应等于实际购买价 cost(pcs)，实为 " + dispTs.toString());
  }

  p.timePlayed = 0;
  p.points = new Decimal(0);
  delete p.ch.challenges;
  p.a.buyables[11] = new Decimal(0);
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[32] = new Decimal(0);
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[24] = new Decimal(0);
  p.a.autoTimer = 0;
  p.a.prod8 = new Decimal(0);
  p.auto.owned = {};
  p.auto.enabled = {};

  // 里程碑的失效时机（放在末尾：这些重置会清层数据，避免污染前面的测试）
  p.adiAmFree = true; p.adiIdFree = true; p.adiDbKeepG = true;
  // 本层（a 层）重置不清除：DB / 星系走 ADI_resetLayerA
  sandbox.ADI_resetLayerA([], false);
  if (!p.adiAmFree || !p.adiIdFree || !p.adiDbKeepG) fails.push("a 层重置不该清除里程碑标记");
  // C/IC 挑战进出走 I 级重置内容：清 a 层 AM 免费标记，inf 层两个标记保留
  sandbox.ADI_fullReset();
  if (p.adiAmFree) fails.push("I 级挑战重置应清 AM 免费标记");
  if (!p.adiIdFree || !p.adiDbKeepG) fails.push("I 级挑战重置不该清 inf 层里程碑标记");
  // inf 无限重置：清 a 层标记，保留 inf 层标记（本层，含 DB 保留 G）
  sandbox.ADI_onInfPrestige(new Decimal(0));
  if (p.adiAmFree) fails.push("inf 无限重置后 a 层免费标记应清除");
  if (!p.adiIdFree) fails.push("inf 无限重置后 inf 层免费标记应保留（本层）");
  if (!p.adiDbKeepG) fails.push("inf 无限重置后 DB保留G 里程碑应保留（inf 层）");
  // NG 重置：所有标记都清
  sandbox.ADI_doNGReset();
  if (p.adiAmFree || p.adiIdFree || p.adiDbKeepG) fails.push("NG 重置后所有里程碑标记都应清除");
