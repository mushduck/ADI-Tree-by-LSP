/* 层测试：反物质 AM（维度/价格/倍率/Tkspd/DS/DB/G/TB/A0D）
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // ① 数量 = 有效购买数 + 生产累积
  p.a.buyables[11] = new Decimal(3);            // A1D 买了 3 次
  p.a.prod1 = new Decimal(5);                   // A2D 累计生产了 5 个
  if (!sandbox.ADI_dimAmt(1).eq(8)) fails.push("数量应为 3+5=8，实为 " + sandbox.ADI_dimAmt(1).toString());

  // ② 维度链：A8D 有 1 个数量 → 1 秒后 A7D 生产累积 +1
  resetDims();
  p.a.prod8 = new Decimal(1);
  sandbox.ADI_produceDims(1);
  if (!p.a.prod7.eq(1)) fails.push("A8D→A7D 应为 1，实为 " + p.a.prod7.toString());
  if (!sandbox.ADI_dimAmt(1).eq(0)) fails.push("A1D 不该凭空涨，实为 " + sandbox.ADI_dimAmt(1).toString());

  // ③ 价格：首次 = Startcost；A1D 第 2 次 = Startcost × Basecost × Basescale^((1/7)^2)
  resetDims();
  var c0 = sandbox.ADI_A1Dcost();
  if (!c0.eq(10)) fails.push("A1D 首次价格应为 10，实为 " + c0.toString());
  p.a.buyables[11] = new Decimal(1);
  var c1 = sandbox.ADI_A1Dcost();
  var expect1 = new Decimal(10).times(100).times(new Decimal(3).pow(new Decimal(1).div(7).pow(2)));
  if (!c1.eq(expect1)) fails.push("A1D 第 2 次价格应为 " + expect1.toString() + "，实为 " + c1.toString());

  // ④ 倍率：ADMult = MultpP^effpcs；产量 = 数量 × 倍率 × Tkspd
  p.a.buyables[11] = new Decimal(2);            // 数量 = 2（生产累积为 0）
  var expectM = new Decimal(2.125).pow(2);
  var m = sandbox.ADI_A1Dmult();
  if (!m.eq(expectM)) fails.push("A1D 倍率应为 " + expectM.toString() + "，实为 " + m.toString());
  var expectProd = new Decimal(2).times(expectM);
  if (!sandbox.ADI_dimProd(1).eq(expectProd)) fails.push("A1D 产量应为 数量×倍率，实为 " + sandbox.ADI_dimProd(1).toString());

  // ⑤ Tkspd：效果 = 底数^effpcs；G=0 时底数 = 1.13 + 0.015×(1+0)^1.5 = 1.145；首次价格 = Startcost（1）
  var tsBase0 = new Decimal(1.13).add(new Decimal(0.015));
  p.a.buyables[31] = new Decimal(1);
  if (!sandbox.ADI_tsMult().eq(tsBase0)) fails.push("Tkspd 1 级效果应为 1.145，实为 " + sandbox.ADI_tsMult().toString());
  var prodWithTs = sandbox.ADI_dimProd(1);
  if (!prodWithTs.eq(expectProd.times(tsBase0))) fails.push("Tkspd 未乘进产量，实为 " + prodWithTs.toString());
  p.a.buyables[31] = new Decimal(0);
  if (!sandbox.ADI_tsCost().eq(1)) fails.push("Tkspd 首次价格应为 1，实为 " + sandbox.ADI_tsCost().toString());

  // ⑥ 维度献祭 DS：DSMult = (log10(A1D数量) ÷ 7)^2；只清 A1D–A7D 生产累积（购买次数保留），A8D 全不动
  resetDims();
  p.a.dsMult = new Decimal(1);                  // 当前倍率 1（未献祭）
  p.a.dsCount = new Decimal(0);

  // 纯公式：A1D 数量 1e7 → log10 = 7 → (7/7)^2 = 1
  p.a.prod1 = new Decimal("1e7");
  if (!sandbox.ADI_dsMultGain().eq(1)) fails.push("DS 倍率应为 1，实为 " + sandbox.ADI_dsMultGain().toString());
  if (sandbox.ADI_canSacrifice()) fails.push("没有 A8D 时不该能献祭");

  p.a.prod8 = new Decimal(1);                   // 有 A8D 了
  if (sandbox.ADI_canSacrifice()) fails.push("倍率（1）不高于当前（1）时不该能献祭");

  // 1e11 → log10 = 11 → (11/7)^2 = 121/49，这一次够格
  p.a.prod1 = new Decimal("1e11");
  var gain = sandbox.ADI_dsMultGain();
  var dsExpect = new Decimal(121).div(49);
  if (!gain.sub(dsExpect).abs().lt(1e-9)) fails.push("DS 倍率应为 " + dsExpect.toString() + "，实为 " + gain.toString());
  if (!sandbox.ADI_canSacrifice()) fails.push("有 A8D 且倍率更高时应能献祭");

  p.a.buyables[11] = new Decimal(5);            // A1D 买过 5 次（保留）
  p.a.buyables[21] = new Decimal(7);            // A4D 买过 7 次（保留）
  p.a.buyables[24] = new Decimal(2);            // A8D 买过 2 次（不动）
  p.a.prod7 = new Decimal(3);                   // A7D 生产累积（清零）
  var gainNow = sandbox.ADI_dsMultGain();     // pcs 也算进 A1D 数量，取实际的
  sandbox.ADI_doSacrifice();
  if (!sandbox.ADI_dsMult().eq(gainNow)) fails.push("献祭后 DSMult 应为 " + gainNow.toString() + "，实为 " + sandbox.ADI_dsMult().toString());
  for (let i = 1; i <= 7; i++) {
    if (!p.a["prod" + i].eq(0)) fails.push("献祭后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[11].eq(5)) fails.push("献祭不该清 A1D 购买次数，实为 " + p.a.buyables[11].toString());
  if (!p.a.buyables[21].eq(7)) fails.push("献祭不该清 A4D 购买次数，实为 " + p.a.buyables[21].toString());
  if (!sandbox.ADI_dimAmt(1).eq(5)) fails.push("献祭后 A1D 数量应只剩 effPcs=5，实为 " + sandbox.ADI_dimAmt(1).toString());
  if (!p.a.prod8.eq(1)) fails.push("献祭不该动 A8D 数量");
  if (!p.a.buyables[24].eq(2)) fails.push("献祭不该动 A8D 购买次数");
  if (!p.a.dsCount.eq(1)) fails.push("献祭次数应为 1，实为 " + p.a.dsCount.toString());

  // 门槛：本次倍率不高于当前 → 不能再献祭（清完后 A1D 数量只剩 5，倍率必然更低）
  if (sandbox.ADI_canSacrifice()) fails.push("倍率不高于当前时不该能献祭");

  // ⑦ DSMult 乘在 A8D 倍率上
  p.a.dsMult = new Decimal(4);
  p.a.buyables[24] = new Decimal(0);
  if (!sandbox.ADI_dimMult(8).eq(4)) fails.push("A8D 倍率应含 DSMult（4×3^0=4），实为 " + sandbox.ADI_dimMult(8).toString());
  p.a.buyables[24] = new Decimal(1);
  if (!sandbox.ADI_dimMult(8).eq(12)) fails.push("A8D 倍率应为 4×3=12，实为 " + sandbox.ADI_dimMult(8).toString());

  // ⑧ 维度提升 DB：DBcost = 2 + 1.25×costPcs + (0.2×costPcs)^2（花 A8D）；DBMult = 3^effpcs
  resetDims();
  p.a.dsMult = new Decimal(1);
  p.a.buyables[32] = new Decimal(0);
  if (!sandbox.ADI_dbCost().eq(2)) fails.push("DB 首次价格应为 2（首价 = Startcost），实为 " + sandbox.ADI_dbCost().toString());
  p.a.buyables[32] = new Decimal(1);
  var dbC1 = new Decimal(2).add(new Decimal(1.25)).add(new Decimal(0.2).pow(2));   // 3.29
  if (!sandbox.ADI_dbCost().eq(dbC1)) fails.push("DB 第 2 次价格应为 " + dbC1.toString() + "，实为 " + sandbox.ADI_dbCost().toString());
  p.a.buyables[32] = new Decimal(10);
  var dbC10 = new Decimal(2).add(new Decimal(12.5)).add(new Decimal(2).pow(2));    // 18.5
  if (!sandbox.ADI_dbCost().eq(dbC10)) fails.push("DB 第 11 次价格应为 " + dbC10.toString() + "，实为 " + sandbox.ADI_dbCost().toString());
  p.a.buyables[32] = new Decimal(1);
  if (!sandbox.ADI_dbMult().eq(new Decimal(3))) fails.push("DB 1 级倍率应为 3，实为 " + sandbox.ADI_dbMult().toString());

  // ADMult × DBMult：A1D 买 2 次、DB 1 级 → 2.125^2 × 3
  p.a.buyables[11] = new Decimal(2);
  var expectDb = new Decimal(2.125).pow(2).times(3);
  if (!sandbox.ADI_dimMult(1).eq(expectDb)) fails.push("A1D 倍率应为 2.125^2×3，实为 " + sandbox.ADI_dimMult(1).toString());

  // 花费是 A8D：反物质再多、没有 A8D 也买不了
  p.points = new Decimal("1e30");
  if (sandbox.ADI_canBuyDB()) fails.push("没有 A8D 时不该能买 DB（花的不是反物质）");

  // 买 DB：扣 A8D → DB 次数 +1 → 全部维度/Tkspd/反物质/DSMult 重置；DB 次数保留
  p.a.dsMult = new Decimal(3.5);
  p.a.prod3 = new Decimal(7);
  p.a.buyables[21] = new Decimal(4);
  p.a.buyables[31] = new Decimal(5);
  p.a.buyables[34] = new Decimal(6);            // DB 不该重置 TB
  p.a.buyables[24] = new Decimal(9);            // A8D 数量 9 ≥ 3.3025，可以买
  sandbox.ADI_buyDB();
  if (!p.a.buyables[32].eq(2)) fails.push("买 DB 后次数应为 2，实为 " + p.a.buyables[32].toString());
  if (!p.a.buyables[34].eq(6)) fails.push("DB 重置不该清掉 TB 次数，实为 " + p.a.buyables[34].toString());
  if (!p.points.eq(0)) fails.push("买 DB 后反物质应归 0，实为 " + p.points.toString());
  for (let i = 1; i <= 8; i++) {
    const id = i <= 4 ? 10 + i : 20 + (i - 4);
    if (!p.a.buyables[id].eq(0)) fails.push("买 DB 后 A" + i + "D 购买次数应清零");
    if (!p.a["prod" + i].eq(0)) fails.push("买 DB 后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[31].eq(0)) fails.push("买 DB 后 Tkspd 等级应清零，实为 " + p.a.buyables[31].toString());
  if (!p.a.dsMult.eq(1)) fails.push("买 DB 后 DSMult 应回到 1，实为 " + p.a.dsMult.toString());

  // ⑨ 保底：没有 A1D 且买不起 A1D → 补到正好买得起 1 个；有 A1D 就不干预
  resetDims();
  p.points = new Decimal(0);
  sandbox.ADI_antiStall();
  if (!p.points.eq(10)) fails.push("保底应补到 A1D 首价 10，实为 " + p.points.toString());
  p.a.buyables[11] = new Decimal(1);            // 有 A1D 数量 1
  p.points = new Decimal(0);
  sandbox.ADI_antiStall();
  if (!p.points.eq(0)) fails.push("已有 A1D 时不该补反物质，实为 " + p.points.toString());

  // ⑩ 一键买满：每维买到买不起为止；总额与剩余反物质必须对得上
  resetDims();
  p.points = new Decimal("1e6");
  var beforePcs = sandbox.ADI_pcs("a", 11);
  sandbox.ADI_buyMaxDim(1);
  var bought = sandbox.ADI_pcs("a", 11).sub(beforePcs);
  if (bought.lte(0)) fails.push("买满应至少买到 1 个 A1D，实为 " + bought.toString());
  if (p.points.gte(sandbox.ADI_A1Dcost())) fails.push("买满后应买不起下一个 A1D，剩余 " + p.points.toString() + " / 价 " + sandbox.ADI_A1Dcost().toString());

  // 同一笔钱：逐次买 vs 一次买满，结果必须一致
  resetDims();
  p.points = new Decimal("1e6");
  var guard = 0;
  while (sandbox.ADI_canBuyDim(2) && guard++ < 1000) sandbox.ADI_buyDim(2);
  var stepPcs = sandbox.ADI_pcs("a", 12).toString();
  var stepLeft = p.points.toString();
  resetDims();
  p.points = new Decimal("1e6");
  sandbox.ADI_buyMaxDim(2);
  if (!p.a.buyables[12].eq(stepPcs)) fails.push("买满与逐次购买的 A2D 次数不一致：" + p.a.buyables[12].toString() + " vs " + stepPcs);
  if (!p.points.eq(stepLeft)) fails.push("买满与逐次购买的剩余反物质不一致：" + p.points.toString() + " vs " + stepLeft);

  // 一键买满（所有维度 + Tkspd）：走引擎 buyMaxBuyable
  resetDims();
  p.points = new Decimal("1e12");
  sandbox.ADI_buyMaxAll();
  if (sandbox.ADI_pcs("a", 11).lte(0)) fails.push("一键买满后 A1D 次数应 > 0");
  if (sandbox.ADI_pcs("a", 31).lte(0)) fails.push("一键买满后 Tkspd 等级应 > 0");

  // ⑪ 星系 G：Gcost = 4.1 + 4.5×costPcs + (0.8×costPcs)^2（花 A8D）；Geffect1/2 进 Tkspd 底数
  resetDims();
  p.a.buyables[33] = new Decimal(0);
  p.a.buyables[31] = new Decimal(0);
  if (!sandbox.ADI_gCost().eq(4.1)) fails.push("星系首价应为 4.1（= Startcost），实为 " + sandbox.ADI_gCost().toString());
  p.a.buyables[33] = new Decimal(1);
  var gC1 = new Decimal(4.1).add(new Decimal(4.5)).add(new Decimal(0.8).pow(2));   // 9.24
  if (!sandbox.ADI_gCost().eq(gC1)) fails.push("星系第 2 个价格应为 " + gC1.toString() + "，实为 " + sandbox.ADI_gCost().toString());

  // G=0：Geffect1 = 0.015×(1+0)^1.5 = 0.015、Geffect2 = 1 → 底数 1.145
  p.a.buyables[33] = new Decimal(0);
  if (!sandbox.ADI_tsUpgEffect().eq(tsBase0)) fails.push("G=0 时 Tkspd 底数应为 1.145，实为 " + sandbox.ADI_tsUpgEffect().toString());

  // G=1：Geffect1 = 0.015×(1+1)^1.5 ≈ 0.04243，Geffect2 = 1.01
  p.a.buyables[33] = new Decimal(1);
  var g1 = new Decimal(0.015).times(new Decimal(2).pow(1.5));
  var g2 = new Decimal(1.01);
  if (!sandbox.ADI_geffect1().sub(g1).abs().lt(1e-12)) fails.push("Geffect1(G=1) 应为 0.015×2^1.5，实为 " + sandbox.ADI_geffect1().toString());
  if (!sandbox.ADI_geffect2().eq(g2)) fails.push("Geffect2(G=1) 应为 1.01，实为 " + sandbox.ADI_geffect2().toString());
  var tsBase = new Decimal(1.13).add(g1).times(g2);                            // (1.13+Geffect1)×1.01
  if (!sandbox.ADI_tsUpgEffect().eq(tsBase)) fails.push("Tkspd_upg_effect 应为 (1.13+Geffect1)×1.01，实为 " + sandbox.ADI_tsUpgEffect().toString());

  // Tkspd 效果 = 底数^effpcs（Tkspd 1 级 → 底数本身）
  p.a.buyables[31] = new Decimal(1);
  if (!sandbox.ADI_tsMult().eq(tsBase)) fails.push("Tkspd 1 级效果应为底数本身，实为 " + sandbox.ADI_tsMult().toString());
  p.a.buyables[31] = new Decimal(2);
  if (!sandbox.ADI_tsMult().eq(tsBase.pow(2))) fails.push("Tkspd 2 级效果应为底数^2，实为 " + sandbox.ADI_tsMult().toString());

  // 卖/买星系的重置范围：维度 + Tkspd + DS + DB 全清，反物质与星系次数保留
  p.a.buyables[11] = new Decimal(4);
  p.a.prod2 = new Decimal(3);
  p.a.buyables[24] = new Decimal(7);            // A8D 数量 7 < 9.24，先给够
  p.a.buyables[24] = new Decimal(20);
  p.a.buyables[32] = new Decimal(3);            // DB 3 级
  p.a.dsMult = new Decimal(2.5);
  p.points = new Decimal("1e12");
  if (!sandbox.ADI_canBuyG()) fails.push("A8D 充足时应能买星系");
  sandbox.ADI_buyG();
  if (!p.a.buyables[33].eq(2)) fails.push("买星系后次数应为 2，实为 " + p.a.buyables[33].toString());
  if (!p.points.eq(0)) fails.push("买星系后反物质应归 0，实为 " + p.points.toString());
  sandbox.ADI_antiStall();                     // 保底应该把反物质补回 1 个 A1D 的价
  if (!p.points.eq(10)) fails.push("星系后保底应补到 10，实为 " + p.points.toString());
  for (let i = 1; i <= 8; i++) {
    const id = i <= 4 ? 10 + i : 20 + (i - 4);
    if (!p.a.buyables[id].eq(0)) fails.push("买星系后 A" + i + "D 购买次数应清零");
    if (!p.a["prod" + i].eq(0)) fails.push("买星系后 prod" + i + " 应清零");
  }
  if (!p.a.buyables[31].eq(0)) fails.push("买星系后 Tkspd 应清零");
  if (!p.a.buyables[32].eq(0)) fails.push("买星系后 DB 次数应清零，实为 " + p.a.buyables[32].toString());
  if (!sandbox.ADI_dbMult().eq(1)) fails.push("买星系后 DBMult 应归 1，实为 " + sandbox.ADI_dbMult().toString());
  if (!p.a.dsMult.eq(1)) fails.push("买星系后 DSMult 应回到 1，实为 " + p.a.dsMult.toString());

// ===== part 2 =====
  // ⑮ 计数频率强化 TB：价格 / 解锁（NG1）/ 效果加在 Tkspd 有效数量 / 重置范围（DB 及之前，被 G 清）
  resetDims();
  p.a.buyables[34] = new Decimal(0);
  if (!sandbox.ADI_tbCost().eq(3)) fails.push("TB 首价应为 3（= Startcost），实为 " + sandbox.ADI_tbCost().toString());
  p.a.buyables[34] = new Decimal(1);
  var tbCost1 = new Decimal(3).add(new Decimal(2)).add(new Decimal(0.4).pow(2));   // 5.16
  if (!sandbox.ADI_tbCost().sub(tbCost1).abs().lt(1e-9)) fails.push("TB 第 2 个价格应为 5.44，实为 " + sandbox.ADI_tbCost().toString());
  p.a.buyables[34] = new Decimal(0);

  p.a.buyables[24] = new Decimal(100);            // A8D 给够
  if (sandbox.ADI_canBuyTB()) fails.push("0 NG 点时不该能买 TB（应锁在 NG1 之后）");
  p.ng.points = new Decimal(1);
  if (!sandbox.ADI_canBuyTB()) fails.push("1 NG 点 + A8D 充足时应能买 TB");

  // 效果：tb = 4 → 4×4 = 16、10×4^0.75 → 总 +16+10×4^0.75
  var tb4E2 = new Decimal(10).times(new Decimal(4).pow(0.75));
  var tb4Total = new Decimal(16).add(tb4E2);
  var tsExpTB = new Decimal(2).add(tb4Total);
  p.a.buyables[34] = new Decimal(4);
  if (!sandbox.ADI_tbEff1().eq(16)) fails.push("TB 第一效果应为 16，实为 " + sandbox.ADI_tbEff1().toString());
  if (!sandbox.ADI_tbEff2().sub(tb4E2).abs().lt(1e-9)) fails.push("TB 第二效果应为 " + tb4E2.toString() + "，实为 " + sandbox.ADI_tbEff2().toString());
  if (!sandbox.ADI_tbEffect().sub(tb4Total).abs().lt(1e-9)) fails.push("TB 总效果应为 " + tb4Total.toString() + "，实为 " + sandbox.ADI_tbEffect().toString());
  p.a.buyables[31] = new Decimal(2);
  if (!sandbox.ADI_tsEffPcs().sub(tsExpTB).abs().lt(1e-9)) fails.push("Tkspd 效果指数应为 2+" + tb4Total.toString() + "，实为 " + sandbox.ADI_tsEffPcs().toString());
  var tsBaseTB = sandbox.ADI_tsUpgEffect();
  if (!sandbox.ADI_tsMult().sub(tsBaseTB.pow(tsExpTB)).abs().lt(1e-6)) fails.push("Tkspd 效果应为 底数^" + tsExpTB.toString() + "，实为 " + sandbox.ADI_tsMult().toString());

  // 购买：重置 DB 及 DB 之前的一切；保留 TB、星系
  p.a.buyables[34] = new Decimal(0);
  p.a.buyables[32] = new Decimal(3);              // DB
  p.a.buyables[33] = new Decimal(2);              // 星系
  p.a.buyables[11] = new Decimal(5);
  p.a.buyables[31] = new Decimal(4);
  p.a.prod1 = new Decimal(9);
  p.a.dsMult = new Decimal(2);
  p.points = new Decimal("1e50");
  p.a.buyables[24] = new Decimal(100);
  sandbox.ADI_buyTB();
  if (!p.a.buyables[34].eq(1)) fails.push("买 TB 后 TB 次数应为 1，实为 " + p.a.buyables[34].toString());
  if (!p.a.buyables[32].eq(0)) fails.push("TB 重置应清掉 DB 次数，实为 " + p.a.buyables[32].toString());
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[31].eq(0) || !p.a.prod1.eq(0)) fails.push("TB 重置应清维度 / Tkspd / 生产累积");
  if (!p.a.dsMult.eq(1)) fails.push("TB 重置应把 DSMult 归 1，实为 " + p.a.dsMult.toString());
  if (!p.points.eq(0)) fails.push("TB 重置应把反物质归 0，实为 " + p.points.toString());
  if (!p.a.buyables[33].eq(2)) fails.push("TB 重置不该清星系，实为 " + p.a.buyables[33].toString());

  // 星系重置会连 TB 一起清
  p.a.buyables[24] = new Decimal(1000);
  sandbox.ADI_buyG();
  if (!p.a.buyables[34].eq(0)) fails.push("星系重置应清掉 TB，实为 " + p.a.buyables[34].toString());

  // inf 层里程碑 12：DB 购买数达到 40 → DB 保留级别提高到 G（锁存，跨星系/无限重置）
  p.adiDbKeepG = false;
  p.a.buyables[32] = new Decimal(39);
  if (sandbox.ADI_dbKeepGMilestone() || sandbox.layers.inf.milestones[12].done()) fails.push("DB 39 次不该达成保留 G 里程碑");
  p.a.buyables[32] = new Decimal(40);
  sandbox.ADI_checkLatchMilestones();   // 锁存由每 tick 的检查写入（getter 只读，不再写档）
  if (!sandbox.ADI_dbKeepGMilestone() || !sandbox.layers.inf.milestones[12].done()) fails.push("DB 40 次应达成保留 G 里程碑");
  if (sandbox.ADI_keepLevel("db") !== 5) fails.push("inf 里程碑达成后 DB 保留级别应为 G(5)");
  // 达成后 DB 次数被星系清零，里程碑仍锁存
  p.a.buyables[32] = new Decimal(0);
  if (!sandbox.layers.inf.milestones[12].done()) fails.push("DB 次数清零后保留 G 里程碑应仍锁存");
  // 实际星系重置：DB 保留，TB/维度/反物质照清
  p.points = new Decimal("1e50");
  p.a.buyables[11] = new Decimal(5);
  p.a.buyables[32] = new Decimal(3);
  p.a.buyables[34] = new Decimal(7);
  sandbox.ADI_doGalaxyReset();
  if (!p.a.buyables[32].eq(3)) fails.push("保留 G 的 DB 次数应跨星系重置保留");
  if (!p.a.buyables[11].eq(0) || !p.a.buyables[34].eq(0) || !p.points.eq(0)) fails.push("星系重置仍应清维度/TB/反物质");
  p.adiDbKeepG = false;   // 还原，避免污染后续断言

// ===== part 3 =====
  // === A0D（PU1.1）：数量 ≥1、自产吃全体倍率^0.5、不吃 Ts、Ts×A0D ===
  {
    // 未解锁：a0Amt=0（中性，不乘 Ts）；prod0 初值 1 但不起作用
    p.pu.upgrades = [];
    p.a.prod0 = new Decimal(1);
    if (!sandbox.ADI_a0Amt().eq(0)) fails.push("PU1.1 未解锁时 A0D 数量应为 0（不乘 Ts）");
    if (sandbox.ADI_a0Unlocked()) fails.push("PU1.1 未购买时 a0Unlocked 应为 false");
    // 解锁：数量不低于 1（prod0 设 0 也返回 1）
    p.pu.upgrades = [21];
    if (!sandbox.ADI_a0Unlocked()) fails.push("PU1.1 购买后 a0Unlocked 应为 true");
    p.a.prod0 = new Decimal(0);
    if (!sandbox.ADI_a0Amt().eq(1)) fails.push("A0D 数量应不低于 1，实为 " + sandbox.ADI_a0Amt().toString());
    // 自产：数量^0.5 × a0Mult，不吃 Ts（Ts 很大但 prod0 增长不依赖它）
    p.a.prod0 = new Decimal(16);
    p.a.buyables[31] = new Decimal(0);   // Ts=0
    const a0Mult = sandbox.ADI_a0Mult();
    const a0Expect = new Decimal(16).pow(0.5).times(a0Mult);
    sandbox.ADI_a0Produce(1);
    if (!p.a.prod0.sub(new Decimal(16).add(a0Expect)).abs().lt(1e-9)) {
      fails.push("A0D 自产应为 16 + 16^0.5×a0Mult，实为 " + p.a.prod0.toString());
    }
    // A0D 倍率 = (DBMult×C2B×C3B×C7B×Power×PU0.1全体项×PU0.2×IU1.1×IU2.3)^0.5，IC4B 再 ^1.05；不吃 C3C/IC4C
    let expectMult = sandbox.ADI_dbMult().times(sandbox.ADI_ch2Reward()).times(sandbox.ADI_ch3Reward())
      .times(sandbox.ADI_ch7Reward()).times(sandbox.ADI_powerMult()).times(sandbox.ADI_pu12Mult())
      .times(sandbox.ADI_iu11Effect()).times(sandbox.ADI_iu23Effect());
    // p.pu.upgrades=[21]：PU0.1(11) 未买 → 不吃 pu11AllFactor
    if (!a0Mult.sub(expectMult.pow(0.5)).abs().lt(1e-9)) fails.push("A0D 倍率应为清单倍率^0.5（PU0.1未买不吃全体项），实为 " + a0Mult.toString());
    // 买 PU0.1 → 吃全体项；再完成 IC4 → ^1.05
    p.pu.upgrades = [21, 11];
    expectMult = expectMult.times(sandbox.ADI_pu11AllFactor());
    if (!sandbox.ADI_a0Mult().sub(expectMult.pow(0.5)).abs().lt(1e-9)) fails.push("A0D 买了 PU0.1 后应吃全体项");
    p.ic.challenges[sandbox.ADI_icId(4)] = 1;   // IC4 完成（ADI_icId(4)=21）
    if (!sandbox.ADI_a0Mult().sub(expectMult.pow(0.5).pow(1.05)).abs().lt(1e-9)) fails.push("A0D IC4B 后应整体再 ^1.05，实为 " + sandbox.ADI_a0Mult().toString());
    p.ic.challenges[sandbox.ADI_icId(4)] = 0;
    p.pu.upgrades = [21];
    // Ts×A0D：同 pcs 下 Ts 倍率之比 = A0D 数量
    p.a.prod0 = new Decimal(4);
    p.a.buyables[31] = new Decimal(2);
    const tsWithA0 = sandbox.ADI_tsMult();
    p.pu.upgrades = [];
    const tsNoA0 = sandbox.ADI_tsMult();
    p.pu.upgrades = [21];
    if (!tsWithA0.sub(tsNoA0.times(4)).abs().lt(1e-9)) {
      fails.push("Ts 倍率应 × A0D 数量(4)，比值实为 " + tsWithA0.div(tsNoA0).toString());
    }
    // 清理
    p.a.prod0 = new Decimal(1);
    p.a.buyables[31] = new Decimal(0);
    p.pu.upgrades = [];
  }

// ===== part 4 =====
  // DB(32)/TB(34)/G(33) 显示口径（YG 2026-12-07）：等级 = 购买次数（整数）；有效购买数 = 真实值（Nerf2.1 等会削弱成小数）
  // 顺带锁住 Nerf2.1 / IC2C / IC5B / IC5C 对三者是否真的生效
  {
    var D = Decimal;
    var ids = [32, 34, 33];
    var nm = { 32: "DB", 33: "G", 34: "TB" };
    var ngSnap = p.ng.points;
    var icChSnap = Object.assign({}, p.ic.challenges);
    var icActSnap = p.ic.activeChallenge;
    var buySnap = { 32: p.a.buyables[32], 33: p.a.buyables[33], 34: p.a.buyables[34] };

    // 基线：NG0、pcs=2 → 等级 2（整数）/ 有效购买数 2
    p.ng.points = new D(0);
    p.ic.activeChallenge = null;
    for (var id of ids) p.a.buyables[id] = new D(2);
    for (var id of ids) {
      var disp = layers.a.buyables[id].display();
      var wantLevel = "等级 " + formatWhole(sandbox.ADI_pcs("a", id));
      var wantEff = "有效购买数 " + format(sandbox.ADI_effPcs("a", id));
      if (disp.indexOf(wantLevel) !== 0) fails.push(nm[id] + "：等级应显示购买次数（整数），实为 " + disp.split("\n")[0]);
      if (disp.indexOf(wantEff) < 0) fails.push(nm[id] + "：按钮上应显示有效购买数真实值");
      if (!sandbox.ADI_pcs("a", id).eq(2)) fails.push(nm[id] + "：购买次数应为 2");
      if (!sandbox.ADI_effPcs("a", id).eq(2)) fails.push(nm[id] + "：NG0 时有效购买数应 = pcs = 2");
    }

    // Nerf2.1（NG2）：有效购买数 ÷(1+0.025×NG点)=÷1.05；价格购买数 ×1.05
    p.ng.points = new D(2);
    for (var id of ids) {
      if (!sandbox.ADI_effPcs("a", id).eq(new D(2).div(1.05))) fails.push("Nerf2.1：" + nm[id] + " 有效购买数应 ÷1.05");
      if (!sandbox.ADI_costPcs("a", id).eq(new D(2).times(1.05))) fails.push("Nerf2.1：" + nm[id] + " 价格购买数应 ×1.05");
    }
    p.ng.points = new D(0);

    // IC5B（IC5 已完成，真实 id 22）：有效购买数 ×1.05
    p.ic.challenges[22] = 1;
    for (var id of ids) {
      if (!sandbox.ADI_effPcs("a", id).eq(new D(2).times(1.05))) fails.push("IC5B：" + nm[id] + " 有效购买数应 ×1.05");
    }

    // IC5C（IC5 进行中）：价格购买数 ×1.5，有效购买数不变
    p.ic.activeChallenge = 22;
    for (var id of ids) {
      if (!sandbox.ADI_costPcs("a", id).eq(new D(3))) fails.push("IC5C：" + nm[id] + " 价格购买数应 ×1.5（2→3）");
      if (!sandbox.ADI_effPcs("a", id).eq(new D(2).times(1.05))) fails.push("IC5C：" + nm[id] + " 有效购买数不该被价格规则影响");
    }

    // IC2C（IC2 进行中，真实 id 12）：有效购买数 ×0.25
    p.ic.activeChallenge = 12;
    for (var id of ids) {
      if (!sandbox.ADI_effPcs("a", id).eq(new D(2).times(1.05).times(0.25))) fails.push("IC2C：" + nm[id] + " 有效购买数应 ×0.25");
    }

    // Dlt 三个购买项：等级 = pcs（整数），有效购买数 = 真实值
    p.dlt.buyables[11] = new D(3);
    var ddisp = layers.dlt.buyables[11].display();
    if (ddisp.indexOf("等级 3") < 0) fails.push("DltB：等级应显示购买次数 3，实为 " + ddisp.split("\n")[1]);
    if (ddisp.indexOf("有效购买数 " + format(sandbox.ADI_dltEff(11))) < 0) fails.push("DltB：应显示有效购买数真实值");
    p.dlt.buyables[11] = new D(0);

    // 恢复
    p.ic.challenges = icChSnap;
    p.ic.activeChallenge = icActSnap;
    p.ng.points = ngSnap;
    for (var id of ids) p.a.buyables[id] = buySnap[id];
  }
