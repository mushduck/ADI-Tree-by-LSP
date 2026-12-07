/* 层测试：永恒 E
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // 永恒 E：层已注册、级别 7 > I 的 6、EP gain = 9^(lg(IP)/300)、门槛 IP≥1e308、永恒次数
  if (!layers.e) fails.push("永恒层 e 未注册");
  // YG 2026-12-02：Ctn 右侧 CC；E 右侧 ER / EC / Dlt（骨架占位，位置与显示条件固定）
  var sideNodes = [
    { id: "cc",  name: "连续挑战", symbol: "CC",  displayRow: 1, position: 1 },
    { id: "er",  name: "永恒研究", symbol: "ER",  displayRow: 3, position: 1 },
    { id: "ec",  name: "永恒挑战", symbol: "EC",  displayRow: 3, position: 2 },
    { id: "dlt", name: "时间膨胀", symbol: "Dlt", displayRow: 3, position: 3 },
  ];
  for (const n of sideNodes) {
    const def = layers[n.id];
    if (!def) { fails.push("层 " + n.id + " 未注册"); continue; }
    if (def.name !== n.name || def.symbol !== n.symbol) fails.push(n.id + " 显示名/符号不符");
    if (def.displayRow !== n.displayRow || def.position !== n.position) {
      fails.push(n.id + " 树位置应为 displayRow " + n.displayRow + " / position " + n.position);
    }
    if ((def.type || "none") !== "none" || !def.tooltip) fails.push(n.id + " 应为自带 tooltip 的占位层");
  }
  if ((layers.ctn.branches || []).indexOf("cc") < 0) fails.push("ctn.branches 应含 cc（右侧支线）");
  if ((layers.e.branches || []).join(",") !== "er,ec,dlt") fails.push("e.branches 应为 er,ec,dlt");
  if (sandbox.ADI_baseKeepLevel("e") !== 7 || sandbox.ADI_keepLevel("e") !== 7) fails.push("E 保留级别应为 7");
  if (sandbox.ADI_baseKeepLevel("eTimes") !== 7 || sandbox.ADI_baseKeepLevel("ctnTimes") !== 2 ||
      sandbox.ADI_baseKeepLevel("infTimes") !== 6) fails.push("三种次数的保留级别应等于所属层级 2/6/7");
  // EP gain：IP=1e300 → 9^1=9；IP=1e600 → 9^2=81
  p.inf.points = new Decimal("1e300");
  if (!sandbox.ADI_eternityGain().sub(9).abs().lt(1e-9)) fails.push("EP gain(IP=1e300) 应为 9，实为 " + sandbox.ADI_eternityGain().toString());
  if (sandbox.ADI_canEternity() !== false) fails.push("IP=1e300 不该达到永恒门槛");
  p.inf.points = new Decimal("1e308");
  if (sandbox.ADI_canEternity() !== true) fails.push("IP=1e308 应达到永恒门槛");
  if (!sandbox.ADI_eternityGain().sub(new Decimal(9).pow(1.0266666666666666)).abs().div(9).lt(1e-9)) {
    fails.push("EP gain(IP=1e308) 应为 9^(308/300)");
  }
  // 永恒次数：初值 0、E 重置累加 +1、NG 清回 0
  if (!sandbox.ADI_eternityTimes().eq(0)) fails.push("永恒次数初值应为 0");
  p.e.times = new Decimal(5);
  p.ctn.points = new Decimal("1e50"); p.ctn.buyables[11] = new Decimal(2);
  p.inf.points = new Decimal("1e50"); p.inf.times = new Decimal(9);
  p.rep.points = new Decimal("1e50");
  p.a.buyables[11] = new Decimal(3);
  p.points = new Decimal("1e50");
  p.e.shards = new Decimal(7);
  sandbox.ADI_onEternityPrestige();
  if (!p.e.shards.eq(0)) fails.push("E 级重置内容应清时间碎片，实为 " + p.e.shards.toString());
  // Rep 的 startData 初值是 1（复制品数量初值），重置后回到 1 即为清干净
  if (!p.points.eq(0) || !p.ctn.points.eq(0) || !p.ctn.buyables[11].eq(0) ||
      !p.inf.points.eq(0) || !p.inf.times.eq(0) || !p.rep.points.eq(1) || !p.a.buyables[11].eq(0)) {
    fails.push("E 重置应清 I 及以下全部（a/ctn/inf/rep）");
  }
  if (!sandbox.ADI_eternityTimes().eq(6)) fails.push("E 重置后永恒次数应 5+1=6，实为 " + sandbox.ADI_eternityTimes().toString());
  p.ng.points = new Decimal(3);
  sandbox.ADI_doNGReset();
  if (!sandbox.ADI_ngPoints().eq(3)) fails.push("NG 重置不该清 NG 点");
  if (!sandbox.ADI_eternityTimes().eq(0)) fails.push("NG 应清永恒次数回初值 0，实为 " + sandbox.ADI_eternityTimes().toString());
  p.ng.points = new Decimal(0);
  p.ctn.points = new Decimal(0);
  for (let i = 1; i <= 4; i++) { p.ctn.buyables[10 + i] = new Decimal(0); p.ctn["res" + i] = new Decimal(0); }

  // TD 倍率 = MultpP^effPcs × EU2.2（YG 2026-12-07）：effPcs 0 时倍率 = 1；链式产出不进指数
  {
    var tdMultp = [3, 4, 5, 6, 7, 8, 9, 10];
    var tdSnap = { buy: {}, prod: {}, eu: p.e.upgrades.slice(), er1: p.ert1.upgrades.slice(), er2: p.ert2.upgrades.slice(),
      ec: p.ec.activeChallenge, dlt: p.dlt.activeChallenge, peakTs: p.ec.peakTsMult };
    for (var ti = 1; ti <= 8; ti++) {
      var tid = sandbox.ADI_tdBuyableId(ti);
      tdSnap.buy[tid] = p.e.buyables[tid]; tdSnap.prod[ti] = p.e["tdProd" + ti];
      p.e.buyables[tid] = new Decimal(0); p.e["tdProd" + ti] = new Decimal(0);
    }
    p.e.upgrades = []; p.ert1.upgrades = []; p.ert2.upgrades = [];
    p.ec.activeChallenge = null; p.dlt.activeChallenge = null; p.ec.peakTsMult = new Decimal(0);
    // 数量 0：MultpP^0 = 1（EU2.2 未买中性值 1）
    for (var ti = 1; ti <= 8; ti++) {
      if (!sandbox.ADI_tdMult(ti).eq(1)) fails.push("T" + ti + "D 数量0时倍率应为1，实为 " + sandbox.ADI_tdMult(ti).toString());
    }
    // 数量 1：倍率 = MultpP；数量 2：倍率 = MultpP^2
    for (var n = 1; n <= 2; n++) {
      for (var ti = 1; ti <= 8; ti++) p.e.buyables[sandbox.ADI_tdBuyableId(ti)] = new Decimal(n);
      for (var ti = 1; ti <= 8; ti++) {
        var want = new Decimal(tdMultp[ti - 1]).pow(n);
        if (!sandbox.ADI_tdMult(ti).sub(want).abs().div(want).lt(1e-12))
          fails.push("T" + ti + "D 数量" + n + "时倍率应为 MultpP^" + n + "=" + want.toString() + "，实为 " + sandbox.ADI_tdMult(ti).toString());
      }
    }
    // 链式产出不进指数：主动购买 0、tdProd=2 时倍率仍 = 1（只有 effPcs 决定指数）
    for (var ti = 1; ti <= 8; ti++) { p.e.buyables[sandbox.ADI_tdBuyableId(ti)] = new Decimal(0); p.e["tdProd" + ti] = new Decimal(2); }
    for (var ti = 1; ti <= 8; ti++) {
      if (!sandbox.ADI_tdMult(ti).eq(1)) fails.push("T" + ti + "D 链式产出不该影响倍率（effPcs=0 应=1），实为 " + sandbox.ADI_tdMult(ti).toString());
    }
    // 恢复快照
    for (var ti = 1; ti <= 8; ti++) { var tid = sandbox.ADI_tdBuyableId(ti); p.e.buyables[tid] = tdSnap.buy[tid]; p.e["tdProd" + ti] = tdSnap.prod[ti]; }
    p.e.upgrades = tdSnap.eu; p.ert1.upgrades = tdSnap.er1; p.ert2.upgrades = tdSnap.er2;
    p.ec.activeChallenge = tdSnap.ec; p.dlt.activeChallenge = tdSnap.dlt; p.ec.peakTsMult = tdSnap.peakTs;
  }
