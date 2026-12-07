/* 层测试：永恒挑战 EC1–EC11
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // EC1C：ADMultpP 底数 ^0.1（ch4Base）、Tickspeed 每级倍率底数 ^0.1（tsUpgEffect）
  // EC1B：所有 AD 的 MultpP 底数 ×(lg(挑战内最高A1D倍率))^0.2（ch4Base，随后进 ^effPcs）
  {
    const ch4Normal = sandbox.ADI_ch4Base(1).toNumber();
    const tsNormal = sandbox.ADI_tsUpgEffect().toNumber();
    p.ec.activeChallenge = 11;
    if (Math.abs(sandbox.ADI_ch4Base(1).toNumber() - Math.pow(ch4Normal, 0.1)) > 1e-9) fails.push("EC1C：ADMultpP 底数应 ^0.1");
    if (Math.abs(sandbox.ADI_tsUpgEffect().toNumber() - Math.pow(tsNormal, 0.1)) > 1e-9) fails.push("EC1C：Tickspeed 每级倍率底数应 ^0.1");
    // 峰值追踪：进挑战后由 update 记录，再退出
    sandbox.ADI_ecTrackPeak();
    const peak = sandbox.ADI_ec1Peak().toNumber();
    if (peak < 1) fails.push("EC1B：峰值应 ≥1");
    p.ec.activeChallenge = null;
    if (!sandbox.ADI_ec1Reward().eq(1)) fails.push("EC1B：未完成时奖励应为 1");
    p.ec.challenges[11] = 1;
    p.ec.peakA1D = new Decimal(peak);
    // EC1B 乘在 MultpP 底数 ch4Base 上（not 最终 ADMult）
    const factor = Math.pow(Math.log10(peak), 0.2);
    if (Math.abs(sandbox.ADI_ch4Base(1).toNumber() - ch4Normal * factor) > 1e-9) fails.push("EC1B：MultpP 底数应 ×(lg(峰值))^0.2");
    // 确认不再是「乘在最终倍率」的旧行为：ch4Base 已含因子，最终倍率应 = 基础倍率×factor^effPcs
    if (Math.abs(sandbox.ADI_ec1Reward().toNumber() - factor) > 1e-9) fails.push("EC1B：奖励因子应为 (lg(峰值))^0.2");
    p.ec.challenges[11] = 0;
    p.ec.peakA1D = new Decimal(1);
  }

  // EC2C 反转辅助函数 + EC2B 峰值奖励：dsMult 基础值取自当前 player.a.dsMult
  {
    p.ec.challenges[12] = 0;   // 确保未完成态
    const base = new Decimal(3), x = new Decimal(2);
    // 非 EC2 时原样
    if (!sandbox.ADI_ec2FlipMul(base, x).eq(6)) fails.push("EC2C：非挑战时 flipMul 应 ×");
    if (!sandbox.ADI_ec2FlipAdd(base, x).eq(5)) fails.push("EC2C：非挑战时 flipAdd 应 +");
    if (!sandbox.ADI_ec2FlipPow(base, new Decimal(2)).eq(9)) fails.push("EC2C：非挑战时 flipPow 应 ^x");
    p.ec.activeChallenge = 12;
    if (!sandbox.ADI_ec2FlipMul(base, x).eq(1.5)) fails.push("EC2C：挑战内 flipMul 应 ÷");
    if (!sandbox.ADI_ec2FlipAdd(base, x).eq(1)) fails.push("EC2C：挑战内 flipAdd 应 −");
    if (Math.abs(sandbox.ADI_ec2FlipPow(base, new Decimal(2)).toNumber() - Math.sqrt(3)) > 1e-9) fails.push("EC2C：挑战内 flipPow 应 ^(1/x)");
    // DSMult^0.25：挑战内 dsMult 出口应为原值^0.25（无 ER2 加成时）
    const rawDs = p.a.dsMult.toNumber();
    const ec2Ds = sandbox.ADI_dsMult().toNumber();
    if (Math.abs(ec2Ds - Math.pow(rawDs, 0.25)) > 1e-6) fails.push("EC2C：挑战内 DSMult 应 ^0.25");
    p.ec.activeChallenge = null;
    // EC2B：峰值追踪（A8D 数量）
    if (!sandbox.ADI_ec2Peak().eq(0)) fails.push("EC2B：初始 A8D 峰值应为 0");
    p.ec.activeChallenge = 12;
    p.a.buyables[24] = new Decimal(5);   // A8D pcs=5 → 数量至少 5
    sandbox.ADI_ecTrackPeak();
    const peak8 = sandbox.ADI_ec2Peak().toNumber();
    if (peak8 < 5) fails.push("EC2B：A8D 峰值应记录 ≥5");
    p.ec.activeChallenge = null;
    if (!sandbox.ADI_ec2RewardExp().eq(1)) fails.push("EC2B：未完成时奖励指数应为 1");
    p.ec.challenges[12] = 1;
    const wantExp = 1 + 0.003 * Math.pow(peak8, 0.5);
    if (Math.abs(sandbox.ADI_ec2RewardExp().toNumber() - wantExp) > 1e-9) fails.push("EC2B：奖励指数应为 1+0.003×峰值^0.5");
    p.ec.challenges[12] = 0;
    p.ec.peakA8D = new Decimal(0);
    p.a.buyables[24] = new Decimal(0);
  }

  // EC3/4/6/8：资源加成 ^0.05、CP=root^(root×0.75)、峰值奖励、DB/TB/G 价格乘数
  {
    // EC3C 资源加成：cResBonus 在 EC3 内 CP/res ^0.05
    p.ctn.points = new Decimal(100);
    p.ctn.res1 = new Decimal(50);
    const cpNormal = sandbox.ADI_cResBonus(0).toNumber();
    const r1Normal = sandbox.ADI_cResBonus(1).toNumber();
    p.ec.activeChallenge = 13;
    if (Math.abs(sandbox.ADI_cResBonus(0).toNumber() - Math.pow(cpNormal, 0.05)) > 1e-9) fails.push("EC3C：CP 加成应 ^0.05");
    if (Math.abs(sandbox.ADI_cResBonus(1).toNumber() - Math.pow(r1Normal, 0.05)) > 1e-9) fails.push("EC3C：res 加成应 ^0.05");
    p.ec.activeChallenge = null;
    // EC3C：CP = root^(root×0.75)（对比 root^root）
    {
      const snapA8Ec3 = p.a.buyables[24];
      p.a.buyables[24] = new Decimal(5);
      p.ec.activeChallenge = null;
      const cpNorm = sandbox.ADI_ctnGain();
      p.ec.activeChallenge = 13;
      const cpEC3 = sandbox.ADI_ctnGain();
      p.ec.activeChallenge = null;
      p.a.buyables[24] = snapA8Ec3;
      const rootV = new Decimal(5).pow(sandbox.ADI_cu51A8Exp());
      const wantRatio = rootV.pow(rootV.times(0.75)).div(rootV.pow(rootV));
      if (!cpEC3.div(cpNorm).sub(wantRatio).abs().div(wantRatio).lt(1e-9)) fails.push("EC3C：CP 应为 root^(root×0.75)");
    }
    // EC3B：连续维度 Mult ×(峰值CP)^0.1
    p.ec.challenges[13] = 0;
    const cdNormal = sandbox.ADI_cdMult(1).toNumber();
    if (!sandbox.ADI_ec3Reward().eq(1)) fails.push("EC3B：未完成时奖励应为 1");
    p.ec.challenges[13] = 1;
    p.ec.peakCP = new Decimal(100);
    if (Math.abs(sandbox.ADI_ec3Reward().toNumber() - Math.pow(100, 0.1)) > 1e-9) fails.push("EC3B：奖励应为 峰值CP^0.1");
    if (Math.abs(sandbox.ADI_cdMult(1).toNumber() - cdNormal * Math.pow(100, 0.1)) > 1e-6) fails.push("EC3B：CD Mult 应 ×峰值CP^0.1");
    p.ec.challenges[13] = 0;
    p.ec.peakCP = new Decimal(0);
    // EC4/6/8C：价格 = 原线性部分×3 + (Scalebase×倍数×pcs)^2×3，故不是整体 ×3（scale 项被平方放大）
    const dbCostN = sandbox.ADI_dbCost().toNumber();
    const tbCostN = sandbox.ADI_tbCost().toNumber();
    const gCostN = sandbox.ADI_gCost().toNumber();
    p.ec.activeChallenge = 21;
    if (sandbox.ADI_dbCost().lte(dbCostN)) fails.push("EC4C：DB 价格应变贵（Basescale×20 且价格×3）");
    p.ec.activeChallenge = 23;
    if (sandbox.ADI_tbCost().lte(tbCostN)) fails.push("EC6C：TB 价格应变贵（Basescale×10 且价格×3）");
    p.ec.activeChallenge = 32;
    if (sandbox.ADI_gCost().lte(gCostN)) fails.push("EC8C：G 价格应变贵（Basescale×5 且价格×3）");
    p.ec.activeChallenge = null;
    // EC4/6/8B：effPcs +峰值×0.1
    for (const [ch, key, id, num] of [[21,"peakDbPcs",32,4],[23,"peakTbPcs",34,6],[32,"peakGPcs",33,8]]) {
      p.ec.challenges[ch] = 0;
      p.ec[key] = new Decimal(10);
      const effN = sandbox.ADI_effPcs("a", id).toNumber();
      p.ec.challenges[ch] = 1;
      const effB = sandbox.ADI_effPcs("a", id).toNumber();
      if (Math.abs(effB - effN - 1) > 1e-9) fails.push("EC" + num + "B：effPcs 应 +峰值×0.1");
      p.ec.challenges[ch] = 0;
      p.ec[key] = new Decimal(0);
    }
    p.ctn.points = new Decimal(0);
    p.ctn.res1 = new Decimal(0);
  }

  // EC5/EC7：IDMult^0.25、IPB effPcs×0.25、峰值 IP/TsMult 奖励、TDMult^0.1
  {
    // EC5C：IDMult 最终 ^0.25（挑战内）
    p.inf.buyables[21] = new Decimal(1);   // ID1 买 1 级
    p.ec.activeChallenge = null;
    const idN = sandbox.ADI_idMult(1).toNumber();
    p.ec.activeChallenge = 22;             // EC5
    if (Math.abs(sandbox.ADI_idMult(1).toNumber() - Math.pow(idN, 0.25)) > 1e-6) fails.push("EC5C：最终 IDMult 应 ^0.25");
    // EC5C：IPB effPcs ×0.25（IPB1.1–1.4）
    p.inf.buyables[11] = new Decimal(4);
    p.ec.activeChallenge = null;   // 先退出 EC5 再读基准
    const ipbEffN = sandbox.ADI_effPcs("inf", 11).toNumber();
    p.ec.activeChallenge = 22;
    if (Math.abs(sandbox.ADI_effPcs("inf", 11).toNumber() - ipbEffN * 0.25) > 1e-9) fails.push("EC5C：IPB effPcs 应 ×0.25");
    p.ec.activeChallenge = null;
    // EC5B：峰值 IP 奖励
    p.ec.challenges[22] = 0;
    if (!sandbox.ADI_ec5EffAdd().eq(0)) fails.push("EC5B：未完成时 eff 加值应为 0");
    p.ec.challenges[22] = 1;
    p.ec.peakIP = new Decimal(1e6);
    const want5 = 0.15 * Math.pow(6, 0.5);
    if (Math.abs(sandbox.ADI_ec5EffAdd().toNumber() - want5) > 1e-9) fails.push("EC5B：eff 加值应为 0.15×lg(峰值IP)^0.5");
    // ID 与 IPB effPcs 都吃到（对比未完成时基准）
    p.ec.challenges[22] = 0;
    const idEffN = sandbox.ADI_effPcs("inf", 21).toNumber();
    const ipbEffN2 = sandbox.ADI_effPcs("inf", 11).toNumber();
    p.ec.challenges[22] = 1;
    if (Math.abs(sandbox.ADI_effPcs("inf", 21).toNumber() - idEffN - want5) > 1e-9) fails.push("EC5B：ID effPcs 应吃峰值加值");
    if (Math.abs(sandbox.ADI_effPcs("inf", 11).toNumber() - ipbEffN2 - want5) > 1e-9) fails.push("EC5B：IPB effPcs 应吃峰值加值");
    p.ec.challenges[22] = 0;
    p.ec.peakIP = new Decimal(0);
    // EC7C：TDMult ^0.1（挑战内）
    p.ec.activeChallenge = null;
    const tdN = sandbox.ADI_tdMult(1).toNumber();
    p.ec.activeChallenge = 31;   // EC7
    if (Math.abs(sandbox.ADI_tdMult(1).toNumber() - Math.pow(tdN, 0.1)) > 1e-6) fails.push("EC7C：TDMult 应 ^0.1");
    p.ec.activeChallenge = null;
    // EC7B：峰值 TsMult 奖励
    p.ec.challenges[31] = 0;
    if (!sandbox.ADI_ec7Reward().eq(1)) fails.push("EC7B：未完成时奖励应为 1");
    p.ec.challenges[31] = 1;
    p.ec.peakTsMult = new Decimal(100);
    const want7 = Math.pow(8, Math.pow(2, 0.5) / 100);
    if (Math.abs(sandbox.ADI_ec7Reward().toNumber() - want7) > 1e-9) fails.push("EC7B：奖励应为 8^((lg(峰值Ts))^0.5/100)");
    p.ec.challenges[31] = 0;
    p.ec.peakTsMult = new Decimal(1);
    p.inf.buyables[21] = new Decimal(0);
    p.inf.buyables[11] = new Decimal(0);
  }

  // EC9C：AD/ID/TD 各第6–8维倍率=1（CD 仅4维不参与）
  {
    p.a.buyables[24] = new Decimal(1); p.inf.buyables[26] = new Decimal(1); p.e.buyables[24] = new Decimal(1);
    p.ec.activeChallenge = null;
    const n6 = [sandbox.ADI_dimMult(6).toNumber(), sandbox.ADI_idMult(6).toNumber(), sandbox.ADI_tdMult(6).toNumber()];
    const n8 = [sandbox.ADI_dimMult(8).toNumber(), sandbox.ADI_idMult(8).toNumber(), sandbox.ADI_tdMult(8).toNumber()];
    p.ec.activeChallenge = 33;   // EC9
    if ([sandbox.ADI_dimMult(6).toNumber(), sandbox.ADI_idMult(6).toNumber(), sandbox.ADI_tdMult(6).toNumber()]
      .some((v) => Math.abs(v - 1) > 1e-12)) fails.push("EC9C：AD/ID/TD 第6维倍率应为 1");
    if ([sandbox.ADI_dimMult(8).toNumber(), sandbox.ADI_idMult(8).toNumber(), sandbox.ADI_tdMult(8).toNumber()]
      .some((v) => Math.abs(v - 1) > 1e-12)) fails.push("EC9C：AD/ID/TD 第8维倍率应为 1");
    if (Math.abs(sandbox.ADI_dimMult(5).toNumber() - (function () { p.ec.activeChallenge = null; const v = sandbox.ADI_dimMult(5).toNumber(); p.ec.activeChallenge = 33; return v })()) > 1e-12) fails.push("EC9C：第5维倍率不该被削");
    p.ec.activeChallenge = null;
    if (!(n6[0] > 1 || n8[0] > 1)) fails.push("EC9C：前提失效——非挑战时第6/8维倍率应 >1");
    // EC9B：每维 effPcs + 峰值×0.01
    p.ec.challenges[33] = 0;
    const effN = sandbox.ADI_effPcs("a", 11).toNumber();
    p.ec.challenges[33] = 1;
    p.ec.peakEffPcs = { "a_11": new Decimal(100) };
    if (Math.abs(sandbox.ADI_effPcs("a", 11).toNumber() - effN - 1) > 1e-9) fails.push("EC9B：A1D effPcs 应 +峰值×0.01");
    const effOtherN = sandbox.ADI_effPcs("a", 12).toNumber();
    p.ec.peakEffPcs["a_11"] = new Decimal(0);
    if (Math.abs(sandbox.ADI_effPcs("a", 12).toNumber() - effOtherN) > 1e-9) fails.push("EC9B：其他维不该吃到 A1D 峰值");
    p.ec.challenges[33] = 0; p.ec.peakEffPcs = {};
    p.a.buyables[24] = new Decimal(0); p.inf.buyables[26] = new Decimal(0); p.e.buyables[24] = new Decimal(0);
  }

  // EC10C：RepU 价格 pcs×3 且整体^2；间隔^(4/3)；能力^0.75
  {
    p.ec.activeChallenge = null;
    const costN = sandbox.ADI_repCost(11).toNumber();
    const intervalN = sandbox.ADI_repInterval().toNumber();
    const powerN = sandbox.ADI_repPower().toNumber();
    p.ec.activeChallenge = 41;   // EC10
    const costEc = sandbox.ADI_repCost(11).toNumber();
    if (!(costEc > costN)) fails.push("EC10C：RepU 价格应变贵（pcs×3 且^2）");
    if (Math.abs(sandbox.ADI_repInterval().toNumber() - Math.pow(intervalN, 4 / 3)) > 1e-6) fails.push("EC10C：间隔应 ^(4/3)（速度^0.75）");
    if (Math.abs(sandbox.ADI_repPower().toNumber() - Math.pow(powerN, 0.75)) > 1e-6) fails.push("EC10C：复制能力应 ^0.75");
    p.ec.activeChallenge = null;
    // EC10B：每维 effPcs + 峰值×0.1
    p.ec.challenges[41] = 0;
    const repEffN = sandbox.ADI_effPcs("rep", 11).toNumber();
    p.ec.challenges[41] = 1;
    p.ec.peakRepEff = { "rep_11": new Decimal(10) };
    if (Math.abs(sandbox.ADI_effPcs("rep", 11).toNumber() - repEffN - 1) > 1e-9) fails.push("EC10B：RepU1 effPcs 应 +峰值×0.1");
    p.ec.challenges[41] = 0; p.ec.peakRepEff = {};
  }

  // EC11C：维度倍率 min(原, (lg原)^5 × 原^0.05)；EC11B：×峰值^0.2
  {
    p.ec.activeChallenge = null;
    p.a.buyables[11] = new Decimal(5);
    const raw = sandbox.ADI_dimMult(1).toNumber();
    const wantCap = Math.min(raw, Math.pow(Math.log10(raw), 5) * Math.pow(raw, 0.05));
    p.ec.activeChallenge = 42;   // EC11
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - wantCap) > 1e-6) fails.push("EC11C：倍率应 min(原, (lg原)^5×原^0.05)");
    p.ec.activeChallenge = null;
    // EC11B：完成后 ×峰值^0.2（用非 EC11 的基准 × 奖励）
    p.ec.challenges[42] = 0;
    const base = sandbox.ADI_dimMult(1).toNumber();
    p.ec.challenges[42] = 1;
    p.ec.peakDimMult = { "a_11": new Decimal(1e10) };
    const want11 = base * Math.pow(1e10, 0.2);
    if (Math.abs(sandbox.ADI_dimMult(1).toNumber() - want11) > 1e-6) fails.push("EC11B：倍率应 ×峰值^0.2");
    p.ec.challenges[42] = 0; p.ec.peakDimMult = {};
    p.a.buyables[11] = new Decimal(0);
  }

  // EC 进出直接复用 E 级重置内容（不再自带一份手工清单）；只额外重置本次计时
  {
    var realEContent = sandbox.ADI_eResetContent, eCalls = 0;
    var infTimerSnap = p.a.infTimer, lastDurSnap = p.inf.lastDuration;
    sandbox.ADI_eResetContent = function () { eCalls++ };
    sandbox.ADI_ecReset();
    sandbox.ADI_eResetContent = realEContent;
    p.a.infTimer = infTimerSnap; p.inf.lastDuration = lastDurSnap;
    if (eCalls !== 1) fails.push("EC 进出应调用一次 ADI_eResetContent，实为 " + eCalls);
  }
