/* 层测试：永久升级 PU
 * 从原 test/sim.js 按行原样拆出（断言与数值未改）。
 * 顶层 const/let 已改写为 var：拆分后仍在同一个 vm 上下文里运行，var 才能跨文件共享。
 * 分片：runner 按「// ===== part N =====」切分，按 layers/index.js 的顺序执行。
 */

// ===== part 1 =====
  // ⑫ 永久升级 PU：PU0.1 = (1 + 0.25 × 自己的 effpcs)^2 × (1 + 0.1 × 总有效数)；PU0.2 = (log10(历史最高反物质))^0.75
  resetDims();
  p.pu.upgrades = [];
  p.maxPoints = new Decimal(0);
  p.points = new Decimal("1e5");
  sandbox.ADI_trackMaxPoints();
  if (!sandbox.ADI_maxPoints().eq("1e5")) fails.push("历史最高反物质应记为 1e5，实为 " + sandbox.ADI_maxPoints().toString());
  p.points = new Decimal(5);
  sandbox.ADI_trackMaxPoints();
  if (!sandbox.ADI_maxPoints().eq("1e5")) fails.push("历史最高反物质不该跌到 5，实为 " + sandbox.ADI_maxPoints().toString());

  // 没买时两个 PU 都是 ×1
  if (!sandbox.ADI_pu11Mult(1).eq(1)) fails.push("没买 PU0.1 时应 ×1，实为 " + sandbox.ADI_pu11Mult(1).toString());
  if (!sandbox.ADI_pu12Mult().eq(1)) fails.push("没买 PU0.2 时应 ×1，实为 " + sandbox.ADI_pu12Mult().toString());
  // ADI_puHas 改走原生 hasUpgrade 后，数字 / 字符串 id 都要识别
  p.pu.upgrades = ["11"];
  if (!sandbox.ADI_puHas(11)) fails.push("ADI_puHas 应识别字符串形式的 id");
  p.pu.upgrades = [11];
  if (!sandbox.ADI_puHas("11")) fails.push("ADI_puHas 应识别数字形式的存档 id");
  p.pu.upgrades = [];

  // PU0.1 = (1 + 0.25 × 自己的 effpcs)^2 × (1 + 0.1 × 同种维度总有效数)
  // A1D effpcs = 3、其余维度 0 → 自己那项 1.75^2 = 3.0625，全体那项 1 + 0.1×3 = 1.3 → 3.98125
  p.pu.upgrades = [11];
  p.a.buyables[11] = new Decimal(3);
  p.a.buyables[12] = new Decimal(0);
  if (!sandbox.ADI_dimTotalEffPcs().eq(3)) fails.push("同种维度总有效数应为 3，实为 " + sandbox.ADI_dimTotalEffPcs().toString());
  var pu11a = new Decimal(1.75).pow(2).times(new Decimal(1.3));   // 3.98125
  if (!sandbox.ADI_pu11Mult(1).eq(pu11a)) fails.push("PU0.1 A1D 倍率应为 " + pu11a.toString() + "，实为 " + sandbox.ADI_pu11Mult(1).toString());
  // A2D 自己没买过 → 只有全体那项 1.3（不是 1）
  if (!sandbox.ADI_pu11Mult(2).eq(new Decimal(1.3))) fails.push("PU0.1 A2D 应只吃全体那项 ×1.3，实为 " + sandbox.ADI_pu11Mult(2).toString());

  // 总有效数确实是「全部反物质维度相加」：再给 A2D 买 5 次 → 总 8 → 全体那项 1.8
  // A2D 自己 effpcs 也变成 5 → 自己那项 (1 + 1.25)^2 = 5.0625 → 合计 9.1125
  p.a.buyables[12] = new Decimal(5);
  if (!sandbox.ADI_dimTotalEffPcs().eq(8)) fails.push("同种维度总有效数应为 8，实为 " + sandbox.ADI_dimTotalEffPcs().toString());
  var pu11b = new Decimal(2.25).pow(2).times(new Decimal(1.8));   // 9.1125
  if (!sandbox.ADI_pu11Mult(2).sub(pu11b).abs().lt(1e-9)) fails.push("A2D 倍率应为 9.1125，实为 " + sandbox.ADI_pu11Mult(2).toString());
  p.a.buyables[12] = new Decimal(0);

  var m1 = new Decimal(2.125).pow(3).times(pu11a);       // MultpP^3 × PU0.1（DB=1、PU0.2=1）
  if (!sandbox.ADI_dimMult(1).eq(m1)) fails.push("A1D 倍率应含 PU0.1（" + m1.toString() + "），实为 " + sandbox.ADI_dimMult(1).toString());

  // PU0.2：历史最高 1e100 → log10 = 100 → ^0.75，乘到所有维度
  p.pu.upgrades = [11, 12];
  p.maxPoints = new Decimal("1e100");
  var pu12At1e100 = new Decimal(100).pow(0.75);
  if (!sandbox.ADI_pu12Mult().sub(pu12At1e100).abs().lt(1e-9)) fails.push("PU0.2 倍率应为 " + pu12At1e100.toString() + "（log10(1e100)^0.75），实为 " + sandbox.ADI_pu12Mult().toString());
  // 非完全幂：1e9 → log10 = 9 → ^0.75（证明真的开了 0.75 次方）
  p.maxPoints = new Decimal("1e9");
  var pu12At1e9 = new Decimal(9).pow(0.75);
  if (!sandbox.ADI_pu12Effect().sub(pu12At1e9).abs().lt(1e-9)) fails.push("PU0.2 效果应为 " + pu12At1e9.toString() + "（log10(1e9)^0.75），实为 " + sandbox.ADI_pu12Effect().toString());
  p.maxPoints = new Decimal("1e100");
  if (!sandbox.ADI_dimMult(1).eq(m1.times(pu12At1e100))) fails.push("A1D 倍率应含 PU0.2，实为 " + sandbox.ADI_dimMult(1).toString());
  p.a.buyables[21] = new Decimal(0);
  // A4D：自己没买过 → PU0.1 只剩全体那项 1.3；再 × PU0.2
  var a4Expect = new Decimal(1.3).times(pu12At1e100);
  if (!sandbox.ADI_dimMult(4).sub(a4Expect).abs().lt(1e-9)) fails.push("A4D 倍率应为 " + a4Expect.toString() + "（1.3 × PU0.2），实为 " + sandbox.ADI_dimMult(4).toString());

  // 重置不清：DB 把维度清干净，但 PU 购买状态与历史最高反物质都保留
  p.a.buyables[24] = new Decimal(5);
  sandbox.ADI_doDBReset();
  if (!p.pu.upgrades.includes(11) || !p.pu.upgrades.includes(12)) fails.push("DB 重置不该清掉 PU 购买状态");
  if (!sandbox.ADI_maxPoints().eq("1e100")) fails.push("DB 重置不该清掉历史最高反物质，实为 " + sandbox.ADI_maxPoints().toString());
  if (!p.timePlayed) { /* 游玩时间由引擎 addTime 累加，这里只确认字段存在 */ }
  if (p.timePlayed === undefined) fails.push("游玩时间字段不该被删掉");
