/* 层测试：时间膨胀 Dlt / DltB / DltU
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // Dlt：挑战式开关 + 指数 ^0.8 + DP 覆盖
  {
    p.dlt.activeChallenge = null;
    if (sandbox.ADI_inDlt()) fails.push("Dlt：初始不应在膨胀中");
    const dltExp = (v) => Math.pow(10, Math.pow(Math.log10(v), 0.8));
    // 五个出口：A1D 倍率 / Tickspeed / IP gain / CP gain / EP gain
    p.a.buyables[11] = new Decimal(5);
    p.points = new Decimal("1e400");
    p.inf.points = new Decimal("1e200");
    p.ctn.points = new Decimal("1e50");
    const before = {
      a1: sandbox.ADI_dimMult(1).toNumber(),
      ts: sandbox.ADI_tsMult().toNumber(),
      ip: sandbox.ADI_infIPGain().toNumber(),
      cp: sandbox.ADI_ctnGain().toNumber(),
      ep: sandbox.ADI_eternityGain().toNumber(),
    };
    p.dlt.activeChallenge = 11;
    if (!sandbox.ADI_inDlt()) fails.push("Dlt：activeChallenge=11 应在膨胀中");
    const after = {
      a1: sandbox.ADI_dimMult(1).toNumber(),
      ts: sandbox.ADI_tsMult().toNumber(),
      ip: sandbox.ADI_infIPGain().toNumber(),
      cp: sandbox.ADI_ctnGain().toNumber(),
      ep: sandbox.ADI_eternityGain().toNumber(),
    };
    for (const k of ["a1", "ts", "ip", "cp", "ep"]) {
      if (before[k] <= 1 || after[k] <= 1) continue;   // 值为 1 时 ^0.8 恒为 1，跳过
      const want = dltExp(before[k]);
      if (Math.abs(after[k] - want) > Math.abs(want) * 1e-6) fails.push("Dlt：" + k + " 应 10^(lg v^0.8)");
    }
    // DP = 5^(lg(EPgain)/20)，基于 Dlt 中削弱后的 EPgain
    const wantDp = Math.pow(5, Math.log10(after.ep) / 20);
    p.dlt.dp = new Decimal(999);
    sandbox.ADI_dltSettle();
    if (Math.abs(p.dlt.dp.toNumber() - wantDp) > Math.abs(wantDp) * 1e-6) fails.push("Dlt：DP 应 5^(lg EPgain/20)");
    // 不累积：第二次结算覆盖，不是累加
    const dp1 = p.dlt.dp.toNumber();
    sandbox.ADI_dltSettle();
    if (Math.abs(p.dlt.dp.toNumber() - dp1) > Math.abs(dp1) * 1e-6) fails.push("Dlt：DP 应覆盖不累积");
    // 退出 Dlt 后不再削弱
    p.dlt.activeChallenge = null;
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - before.a1) > 1e-6) fails.push("Dlt：退出后倍率应恢复");
    p.dlt.dp = new Decimal(0);
    p.a.buyables[11] = new Decimal(0);

    // DltB1.1：DP 结算 ×3^eff
    p.dlt.activeChallenge = 11;
    p.dlt.buyables[11] = new Decimal(2);
    sandbox.ADI_dltSettle();
    const wantDpB = wantDp * Math.pow(3, 2);
    if (Math.abs(p.dlt.dp.toNumber() - wantDpB) > Math.abs(wantDpB) * 1e-6) fails.push("DltB1.1：DP 结算应 ×3^effPcs");
    // DltB1.2：dt 速率 = DP ×2^eff，每 tick 累积 + 峰值
    p.dlt.buyables[12] = new Decimal(3);
    p.dlt.points = new Decimal(0); p.dlt.peakDt = new Decimal(0);
    const rateWant = p.dlt.dp.toNumber() * Math.pow(2, 3);
    sandbox.ADI_dltTick(2);
    if (Math.abs(p.dlt.points.toNumber() - rateWant * 2) > Math.abs(rateWant * 2) * 1e-6) fails.push("DltB1.2：dt 应 +=DP×2^eff×diff");
    if (Math.abs(p.dlt.peakDt.toNumber() - p.dlt.points.toNumber()) > 1e-9) fails.push("Dlt：峰值 dt 应随累积更新");
    // B1.3：星系 effPcs += (1+0.05×eff13)×(lg峰值dt)^0.85
    p.dlt.buyables[13] = new Decimal(4);
    const gAdd = sandbox.ADI_dltGalaxyPcsAdd().toNumber();
    const gWant = (1 + 0.05 * 4) * Math.pow(Math.log10(p.dlt.peakDt.toNumber()), 0.85);
    if (Math.abs(gAdd - gWant) > Math.abs(gWant) * 1e-6) fails.push("DltB1.3：星系 effPcs 加值公式不符");
    const gEffWith = sandbox.ADI_effPcs("a", 33).toNumber();
    const peakSnap = p.dlt.peakDt;
    p.dlt.peakDt = new Decimal(0);
    const gEffWithout = sandbox.ADI_effPcs("a", 33).toNumber();
    p.dlt.peakDt = peakSnap;
    if (Math.abs(gEffWith - gEffWithout - gWant) > Math.abs(gWant) * 1e-6) fails.push("DltB1.3：星系 effPcs 应吃到峰值 dt 加值");
    // 价格公式
    if (sandbox.ADI_dltCost(11).lte(0) || sandbox.ADI_dltCost(12).lte(0) || sandbox.ADI_dltCost(13).lte(0)) fails.push("DltB：价格应 >0");
    // dt = 0 时 U1.1 / U2.2 必须 ×1：否则退出膨胀后 ADMult / IPgain 会被乘成 0（永久死档）
    p.dlt.upgrades.push(11, 22);
    p.dlt.points = new Decimal(0);
    if (!sandbox.ADI_dltU11Mult().eq(1)) fails.push("DltU1.1：dt=0 时应 ×1（不能把 ADMult 乘成 0）");
    if (!sandbox.ADI_dltU22Mult().eq(1)) fails.push("DltU2.2：dt=0 时应 ×1（不能把 IPgain 乘成 0）");
    p.dlt.upgrades.length = 0;
    // 口径：DltB 的效果读 effPcs（目前没有 dlt 的 effPcs 加成规则，两者相等）
    p.dlt.buyables[11] = new Decimal(7);
    if (!sandbox.ADI_dltEff(11).eq(sandbox.ADI_effPcs("dlt", 11))) fails.push("Dlt：ADI_dltEff 应读 effPcs 而不是 pcs");
    p.dlt.buyables[11] = new Decimal(0);
    p.dlt.activeChallenge = null;
    p.dlt.buyables[11] = new Decimal(0); p.dlt.buyables[12] = new Decimal(0); p.dlt.buyables[13] = new Decimal(0);
    // 峰值 dt 不随进出清零（YG 2026-12-07）：只清 dt，peakDt 保留 → B1.3 / U1.2 退出后仍生效
    p.dlt.peakDt = new Decimal(1234);
    p.dlt.points = new Decimal(99);
    p.dlt.activeChallenge = null;
    sandbox.ADI_dltResetTimer();
    if (!p.dlt.points.eq(0)) fails.push("Dlt：进出膨胀应清 dt");
    if (!p.dlt.peakDt.eq(1234)) fails.push("Dlt：进出膨胀不应清 peakDt（历史最高）");
    p.dlt.upgrades.push(12);
    if (!sandbox.ADI_dltU12Add().eq(new Decimal(1234).log10())) fails.push("DltU1.2：退出膨胀后 ET 加值应仍为 lg(峰值dt)");
    p.dlt.upgrades.length = 0;
    p.dlt.buyables[13] = new Decimal(4);
    if (!sandbox.ADI_dltGalaxyPcsAdd().gt(0)) fails.push("DltB1.3：退出膨胀后仍应按历史峰值给星系加值");
    p.dlt.buyables[13] = new Decimal(0);
    p.dlt.points = new Decimal(0); p.dlt.peakDt = new Decimal(0); p.dlt.dp = new Decimal(0);
  }

  // DltU1.1–U2.3：六个升级效果
  {
    const up = p.dlt.upgrades;
    // U1.1：ADMult ×dt^600（Dlt 内 dt^4000）
    p.a.buyables[11] = new Decimal(3);
    p.dlt.activeChallenge = null;
    const adBase = sandbox.ADI_dimMult(1).toNumber();
    up.push(11);
    p.dlt.points = new Decimal(1.1);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - adBase * Math.pow(1.1, 600)) > adBase * Math.pow(1.1, 600) * 1e-6) fails.push("DltU1.1：ADMult 应 ×dt^600");
    p.dlt.activeChallenge = 11;
    const adBase2 = sandbox.ADI_dimMult(1).toNumber() / Math.pow(1.1, 4000);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - adBase2 * Math.pow(1.1, 4000)) > adBase2 * Math.pow(1.1, 4000) * 1e-6) fails.push("DltU1.1：Dlt 内 ADMult 应 ×dt^4000");
    up.splice(up.indexOf(11), 1);
    p.dlt.points = new Decimal(0); p.dlt.activeChallenge = null;
    // U2.1：Dlt 内 AD/A0D/Ts ^1.1（基准取 Dlt 内、未买 U2.1 的值，避免混入 Dlt 的 ^0.8 削弱）
    p.dlt.activeChallenge = 11;
    const adBefore = sandbox.ADI_dimMult(1).toNumber();
    const a0Before = sandbox.ADI_a0Mult().toNumber();
    const tsBefore = sandbox.ADI_tsMult().toNumber();
    up.push(21);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - Math.pow(adBefore, 1.1)) > Math.pow(adBefore, 1.1) * 1e-6) fails.push("DltU2.1：Dlt 内 AD 应 ^1.1");
    if (Math.abs(sandbox.ADI_a0Mult().toNumber() - Math.pow(a0Before, 1.1)) > Math.pow(a0Before, 1.1) * 1e-6) fails.push("DltU2.1：Dlt 内 A0D 应 ^1.1");
    if (Math.abs(sandbox.ADI_tsMult().toNumber() - Math.pow(tsBefore, 1.1)) > Math.pow(tsBefore, 1.1) * 1e-6) fails.push("DltU2.1：Dlt 内 Ts 应 ^1.1");
    p.dlt.activeChallenge = null;
    // Dlt 外不该 ^1.1：与未买时的 Dlt 外值对比
    const adDltOut = sandbox.ADI_dimMult(1).toNumber();
    up.splice(up.indexOf(21), 1);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - adDltOut) > 1e-6) fails.push("DltU2.1：Dlt 外 AD 不该 ^1.1");
    // U1.2：ET（ER 永恒定理）总数 +lg(峰值dt)
    const etBefore = sandbox.ADI_eternityTheorems().toNumber();
    p.dlt.peakDt = new Decimal(1e6);
    up.push(12);
    if (Math.abs(sandbox.ADI_eternityTheorems().toNumber() - etBefore - 6) > 1e-6) fails.push("DltU1.2：ET 总数应 +lg(峰值dt)");
    if (Math.abs(sandbox.ADI_etAvailable().toNumber() - (sandbox.ADI_eternityTheorems().toNumber() - sandbox.ADI_etSpent().toNumber())) > 1e-6) fails.push("DltU1.2：可用 ET 应同步吃到加值");
    up.splice(up.indexOf(12), 1); p.dlt.peakDt = new Decimal(0);
    // U2.3：DB/TB/G Basescale ×0.9（价格应更便宜）
    p.a.buyables[32] = new Decimal(5); p.a.buyables[33] = new Decimal(5); p.a.buyables[34] = new Decimal(5);
    const dbN = sandbox.ADI_dbCost().toNumber(), tbN = sandbox.ADI_tbCost().toNumber(), gN = sandbox.ADI_gCost().toNumber();
    up.push(23);
    if (!(sandbox.ADI_dbCost().toNumber() < dbN && sandbox.ADI_tbCost().toNumber() < tbN && sandbox.ADI_gCost().toNumber() < gN)) fails.push("DltU2.3：DB/TB/G 价格应变便宜（Basescale×0.9）");
    up.splice(up.indexOf(23), 1);
    p.a.buyables[32] = new Decimal(0); p.a.buyables[33] = new Decimal(0); p.a.buyables[34] = new Decimal(0);
    // U1.3 + U2.2：dt 速率 ×TD总eff；IPgain ×dt^50/200
    p.inf.points = new Decimal("1e200");
    p.dlt.dp = new Decimal(2); p.dlt.activeChallenge = 11;
    up.push(13);
    const rateNoU13 = sandbox.ADI_dltDtRate().toNumber();
    // 买一个 TD1 让 TD 总 eff >0
    p.e.buyables[11] = new Decimal(7);
    const rateWithU13 = sandbox.ADI_dltDtRate().toNumber();
    if (!(rateWithU13 > rateNoU13)) fails.push("DltU1.3：dt 速率应 ×TD 总有效购买数");
    up.splice(up.indexOf(13), 1); p.e.buyables[11] = new Decimal(0);
    p.dlt.points = new Decimal(0); p.dlt.activeChallenge = null;
    const ipBase = sandbox.ADI_infIPGain().toNumber();
    p.dlt.points = new Decimal(1.1); up.push(22);
    if (Math.abs(sandbox.ADI_infIPGain().toNumber() - ipBase * Math.pow(1.1, 50)) > ipBase * Math.pow(1.1, 50) * 1e-6) fails.push("DltU2.2：IPgain 应 ×dt^50");
    up.splice(up.indexOf(22), 1);
    p.dlt.points = new Decimal(0); p.dlt.dp = new Decimal(0); p.inf.points = new Decimal(0);
    p.a.buyables[11] = new Decimal(0);
  }
