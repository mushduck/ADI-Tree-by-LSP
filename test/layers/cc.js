/* 层测试：连续挑战 CC1–CC5
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // ⑲ 连续挑战 CC1–CC5：元数据 / 保留级别 / 挑战中限制 / 完成奖励
  {
    sandbox.ADI_continuumClearCache()
    if (sandbox.ADI_ccId(1) !== 11 || sandbox.ADI_ccId(5) !== 22) fails.push("CC id 表应为 11/12/13/21/22");
    if (!sandbox.ADI_ccGoal(5).eq(500)) fails.push("CC5 目标应为 500 个 A8D");
    if (Object.keys(layers.cc.challenges).length !== 5) fails.push("CC 应有 5 个挑战");

    const snapPoints = p.points, snapCtn = p.ctn.points, snapRep = p.rep.points;
    const snapABuy = {}, snapAProd = {}, snapIBuy = {}, snapCC = {}, snapCCActive = p.cc.activeChallenge;
    const snapCh = {}, snapIC = {}, snapIU = p.inf.upgrades.slice();
    for (const k in (p.ch.challenges || {})) snapCh[k] = p.ch.challenges[k];
    for (const k in (p.ic.challenges || {})) snapIC[k] = p.ic.challenges[k];
    for (const k in p.a.buyables) snapABuy[k] = p.a.buyables[k];
    for (let i = 1; i <= 8; i++) snapAProd[i] = p.a["prod" + i];
    for (const k in p.inf.buyables) snapIBuy[k] = p.inf.buyables[k];
    for (const k in (p.cc.challenges || {})) snapCC[k] = p.cc.challenges[k];

    p.points = new Decimal("1e12");
    p.a.prod1 = new Decimal("1e12");
    p.a.buyables[11] = new Decimal(16); p.a.buyables[12] = new Decimal(0);
    for (let i = 1; i <= 8; i++) if (i > 2) p.a["prod" + i] = new Decimal(0);

    const a1Base = sandbox.ADI_A1Dcost();
    const a1EffBase = sandbox.ADI_effPcs("a", 11);
    const dsBase = sandbox.ADI_dsMultGain();
    const tsBase = sandbox.ADI_tsEffPcs();
    const gBase = sandbox.ADI_effPcs("a", 33);
    p.a.buyables[31] = new Decimal(10); p.a.buyables[32] = new Decimal(10);
    p.a.buyables[33] = new Decimal(10); p.a.buyables[34] = new Decimal(10);
    p.inf.buyables[11] = new Decimal(10); p.inf.buyables[21] = new Decimal(10);
    const tsBase10 = sandbox.ADI_tsEffPcs();
    const tbBase = sandbox.ADI_tbEffect();
    const ipbBase = sandbox.ADI_effPcs("inf", 11);
    const idEffBase = sandbox.ADI_effPcs("inf", 21);
    const idBase = sandbox.ADI_idCost(1);
    const dbMultBase1 = (p.a.buyables[32] = new Decimal(1), sandbox.ADI_dbMult());
    p.a.buyables[32] = new Decimal(10);
    const dbCostBase10 = sandbox.ADI_dbCost();

    p.cc.activeChallenge = 11;
    if (!sandbox.ADI_cc(1)) fails.push("CC1 进行中判定失败");
    if (!sandbox.ADI_effPcs("a", 11).sub(a1EffBase.pow(0.6)).abs().lt(1e-8)) fails.push("CC1C：AD effPcs 应 ^0.6");
    if (!sandbox.ADI_A1Dcost().eq(a1Base)) fails.push("CC1C：价格不应改变");
    p.cc.activeChallenge = null;

    p.cc.challenges[11] = 1;
    if (!sandbox.ADI_ccDone(1)) fails.push("CC1 完成判定失败");
    if (!sandbox.ADI_cc1PrevDimPcs(2).gt(0)) fails.push("CC1B：前维反解额外 effPcs 应 >0");
    if (!sandbox.ADI_effPcs("a", 12).gt(0)) fails.push("CC1B：A2D effPcs 应因前维数量增加");

    p.cc.activeChallenge = 12;
    if (!sandbox.ADI_dbDimMult().eq(1) || sandbox.ADI_dbMult().lte(1)) fails.push("CC2C：DB 应只加成 DS，不再进维度倍率");
    if (!sandbox.ADI_dsMultGain().gt(dsBase)) fails.push("CC2C：DS 增益应吃到 DBMult");
    if (!sandbox.ADI_dbCost().sub(dbCostBase10).abs().lt(1e-8)) fails.push("CC2C：DB 价格不应受挑战影响");
    p.cc.activeChallenge = null;
    p.cc.challenges[12] = 1;
    const dbMultDone1 = (p.a.buyables[32] = new Decimal(1), sandbox.ADI_dbMult());
    if (!dbMultDone1.div(dbMultBase1).sub(new Decimal(4).div(3)).abs().lt(1e-8)) fails.push("CC2B：每个 DB 的基础倍率应 +1（3→4）");
    p.a.buyables[32] = new Decimal(10);
    if (!sandbox.ADI_dbCost().sub(dbCostBase10).abs().lt(1e-8)) fails.push("CC2B 不应加花费：完成后 DB 价格应回到基线");
    {
      const snapBuy = {}, snapProd = {}, snapPts = p.points, snapDs = p.a.dsMult;
      for (const k in p.a.buyables) snapBuy[k] = p.a.buyables[k];
      for (let i = 1; i <= 8; i++) snapProd[i] = p.a["prod" + i];
      sandbox.ADI_doDBReset();
      if (!p.points.eq(snapPts) || !p.a.dsMult.eq(snapDs)) fails.push("CC2B：DB 不应重置 AM / DSMult");
      for (const k in snapBuy) if (!p.a.buyables[k].eq(snapBuy[k])) fails.push("CC2B：DB 不应重置 buyable " + k);
      for (let i = 1; i <= 8; i++) if (!p.a["prod" + i].eq(snapProd[i])) fails.push("CC2B：DB 不应重置 prod" + i);
    }

    p.cc.activeChallenge = 13;
    if (!sandbox.ADI_tsEffPcs().sub(tsBase10.div(5)).abs().div(tsBase10).lt(1e-8)) fails.push("CC3C：Tickspeed 效果数量应 ÷5");
    p.cc.activeChallenge = null;
    p.cc.challenges[13] = 1;
    if (!sandbox.ADI_tbEffect().gt(tbBase)) fails.push("CC3B：TB 第二效果指数应 +0.05");
    if (sandbox.ADI_keepLevel("ctn") !== 2) fails.push("CC4 未完成时 Ctn 保留级别仍应为 2");

    const gBefore4 = sandbox.ADI_effPcs("a", 33);
    p.cc.activeChallenge = 21;
    {
      const cc4Want = gBefore4.times(sandbox.ADI_ctnPoints().add(10).log10()).pow(0.25);
      if (!sandbox.ADI_effPcs("a", 33).sub(cc4Want).abs().div(cc4Want).lt(1e-9)) fails.push("CC4C：星系有效数量应为 (G×lg(10+CP))^0.25");
    }
    if (!sandbox.ADI_cc(4) || !sandbox.ADI_effPcs("a", 33).gt(0)) fails.push("CC4C：星系有效数量变换失败");
    p.cc.activeChallenge = null;
    p.cc.challenges[21] = 1;
    if (sandbox.ADI_keepLevel("ctn") !== 6) fails.push("CC4B：Ctn 保留级别应提高到 I(6)");
    {
      const cd1Id = sandbox.ADI_cdBuyableId(1), snapCd1 = p.ctn.buyables[cd1Id];
      p.ctn.buyables[cd1Id] = new Decimal(1);
      const cd1Before = sandbox.ADI_cdRes(1);
      const cd1Want = cd1Before.add(sandbox.ADI_cdAmt(1).times(sandbox.ADI_cdMult(1))
        .times(sandbox.ADI_tsEffPcs().pow(new Decimal(1).add(sandbox.ADI_gPcs().times(0.025)))));
      sandbox.ADI_cdProduce(1);
      if (!sandbox.ADI_cdRes(1).sub(cd1Want).abs().div(cd1Want).lt(1e-9)) fails.push("CC4B：CD 产量应 ×TsEffPcs^(1+星系×0.025)");
      p.ctn.buyables[cd1Id] = snapCd1;
    }

    p.cc.activeChallenge = 22;
    if (!sandbox.ADI_cc5RepAmt().sub(sandbox.ADI_repAmt().pow(0.2)).abs().lt(1e-8)) fails.push("CC5C：复制品加成数量应 ^0.2");
    if (!sandbox.ADI_effPcs("inf", 11).sub(ipbBase.times(0.25)).abs().div(ipbBase).lt(1e-8)) fails.push("CC5C：IPB 效果数量应 ×0.25");
    if (!sandbox.ADI_effPcs("inf", 21).sub(idEffBase.times(0.25)).abs().div(idEffBase).lt(1e-8)) fails.push("CC5C：ID 效果数量应 ×0.25");
    p.cc.activeChallenge = null;
    p.cc.challenges[22] = 1;
    if (!sandbox.ADI_idCost(1).lt(idBase)) fails.push("CC5B：ID Basecost 应 ^0.9（更便宜）");
    if (!sandbox.ADI_autoDone(15) || !sandbox.ADI_autoDone(16)) fails.push("CC5B：应解锁自动 IPB 与复制品升级");
    // 自动 IPB 应覆盖新加的 IPB1.4
    const ipbAutoOwnSnap = p.auto.owned, ipbAutoEnSnap = p.auto.enabled;
    const ipbAutoPtsSnap = p.inf.points, ipbAuto14Snap = p.inf.buyables[14], ipbAutoTimerSnap = p.a.autoTimer;
    p.auto.owned = { ipb: 1 }; p.auto.enabled = { ipb: 1 };
    p.inf.points = new Decimal("1e120"); p.inf.buyables[14] = new Decimal(0); p.a.autoTimer = 0;
    sandbox.ADI_autoTick(0.05);
    if (!p.inf.buyables[14].gt(0)) fails.push("CC5B：自动 IPB 应覆盖 IPB1.4，实为 " + p.inf.buyables[14].toString());
    p.auto.owned = ipbAutoOwnSnap; p.auto.enabled = ipbAutoEnSnap;
    p.inf.points = ipbAutoPtsSnap; p.inf.buyables[14] = ipbAuto14Snap; p.a.autoTimer = ipbAutoTimerSnap;

    // 每个完成的 CC = 1 个普通挑战完成数（C1B / IU2.2 共用 ADI_normalDone）
    p.ch.challenges = {}; p.ic.challenges = {}; p.cc.challenges = {11: 1, 12: 1, 13: 1};
    if (sandbox.ADI_normalDone() !== 3) fails.push("3 个 CC 完成应视为 3 个普通挑战完成数，实为 " + sandbox.ADI_normalDone());
    p.ch.challenges[11] = 1;
    if (!sandbox.ADI_ch1StartDiv().eq(new Decimal(4).pow(4))) fails.push("C1B 应按普通1+CC3=4 个完成数除 4^4");
    p.inf.upgrades = [22];
    if (!sandbox.ADI_iu22Effect().eq(16)) fails.push("IU2.2 应按完成数 4 给 2^4=16");
    p.ch.challenges = snapCh; p.ic.challenges = snapIC; p.inf.upgrades = snapIU;

    // CC 进出直接走 G 级重置内容：DB/TB 按级别清、G 保留、Ctn/InfPWR/Rep 不动
    var ccResetSnap = { power: p.inf.power, ctn: p.ctn.points, rep: p.rep.points, g: p.a.buyables[33] };
    p.a.buyables[32] = new Decimal(4); p.a.buyables[34] = new Decimal(3); p.a.buyables[33] = new Decimal(2);
    p.inf.power = new Decimal(16);
    sandbox.ADI_ccReset();
    if (sandbox.ADI_isResetBy("db", 5) && !p.a.buyables[32].eq(0)) fails.push("G 级挑战重置应清 DB");
    if (sandbox.ADI_isResetBy("tb", 5) && !p.a.buyables[34].eq(0)) fails.push("G 级挑战重置应清 TB");
    if (!p.a.buyables[33].eq(2)) fails.push("G 级挑战重置应保留星系次数");
    if (!p.inf.power.eq(16) || !p.rep.points.eq(ccResetSnap.rep)) fails.push("G 级挑战重置不应清 InfPWR / Rep");
    if (!sandbox.ADI_isResetBy("ctn", 5) && !p.ctn.points.eq(ccResetSnap.ctn))
      fails.push("G 级挑战重置不应清未达清理条件的 Ctn");
    p.inf.power = ccResetSnap.power; p.a.buyables[33] = ccResetSnap.g;

    p.cc.activeChallenge = snapCCActive;
    p.cc.challenges = {};
    for (const k in snapCC) p.cc.challenges[k] = snapCC[k];
    for (const k in snapABuy) p.a.buyables[k] = snapABuy[k];
    for (const k in snapIBuy) p.inf.buyables[k] = snapIBuy[k];
    for (let i = 1; i <= 8; i++) p.a["prod" + i] = snapAProd[i];
    p.points = snapPoints; p.ctn.points = snapCtn; p.rep.points = snapRep;
  }
