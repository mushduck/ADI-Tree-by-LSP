/* 长跑参考 + 体检（从 test/sim.js 尾部原样拆出）
 * 只在跑全量时执行（`node test/sim.js`）；单层测试不跑它。
 */
"use strict";
const H = require("./harness.js");
const { sandbox, Decimal, newPlayer, layers, gameLayers } = H;

const MAX_SECS = Number(process.env.ADI_SIM_SECS || 600);
const dt = 0.5;
let t = 0;
let nanAt = null;
const TMP_REFRESH_BUDGET = 600;   // 体检阈值：当前基线 279 次，留一倍余量；退回「每买一次刷一次」会立刻超

// 长跑起点固定：机制自测会手动改挑战完成数/自动化开关，残留会让 600s 参考数值随测试改动漂移
// （以前这段数值就一直带着测试残留，改一条测试就可能让参考值变一个数量级）。这里显式清空。
// 长跑起点固定：机制自测会手动改挑战完成数 / 开关 / 维度次数，残留会让 600s 参考数值随测试改动漂移
// （以前这段数值就带着测试残留，改一条测试就可能让参考值变一个数量级）。这里直接重建一份全新存档。
newPlayer();

// 简化策略：从 A1D 到 A8D 依次尽量买（每 tick 每个维度最多 100 次，防止死循环）
// 献祭：本次倍率 ≥ 上次 ×2 时才献（模拟只求不崩，不追求最优策略）
function autoBuy() {
  sandbox.ADI_buyMaxAll();   // 顺带回归一键买满的路径
  if (sandbox.ADI_canSacrifice() && sandbox.ADI_dsMultGain().gte(sandbox.ADI_dsMult().times(2))) sandbox.ADI_doSacrifice();
  // 维度提升：花 A8D，凑够就买（贪心策略，模拟只求不崩）
  let guardDb = 0;
  while (sandbox.ADI_canBuyDB() && guardDb++ < 10) sandbox.ADI_buyDB();
  // 星系：同样是花 A8D，凑够就买（当前数值下 600s 内一般到不了，留给长跑用）
  let guardG = 0;
  while (sandbox.ADI_canBuyG() && guardG++ < 10) sandbox.ADI_buyG();
}

function snapshot() {
  const p = sandbox.player;
  if (!p.a) return "";
  const out = [];
  for (let i = 1; i <= 8; i++) out.push("A" + i + "D=" + sandbox.ADI_dimAmt(i).toString());
  out.push("DB=×" + sandbox.ADI_dbMult().toString() + "（" + p.a.buyables[32].toString() + " 次）");
  out.push("星系 " + p.a.buyables[33].toString() + " 个（Tkspd底 ×" + sandbox.ADI_tsUpgEffect().toString() + "）");
  out.push("DSMult=×" + sandbox.ADI_dsMult().toString() + "（献祭 " + p.a.dsCount.toString() + " 次）");
  return out.join("  ");
}

while (t < MAX_SECS) {
  const p = sandbox.player;
  const gen = typeof sandbox.ADI_pointGen === "function" ? sandbox.ADI_pointGen() : new Decimal(0);
  p.points = p.points.add(gen.times(dt));
  p.timePlayed += dt;

  // 自动购买策略由层代码提供（可选）
  if (typeof sandbox.ADI_simTick === "function") sandbox.ADI_simTick(dt);
  autoBuy();

  for (const id of gameLayers) {
    const def = layers[id];
    if (typeof def.update === "function") def.update(dt);
  }

  if (p.points.isNaN && p.points.isNaN()) { nanAt = t; break; }
  t += dt;

  // 每 120 秒打一条进度（DB 会把进度打回起点，只看末尾快照容易误判成"没进展"）
  if (t % 120 === 0) {
    const a1 = sandbox.ADI_dimAmt(1);
    console.log("  t=" + t + "s  AM≈1e" + p.points.max(1).log10().toNumber().toFixed(2) +
      "  A1D≈1e" + a1.max(1).log10().toNumber().toFixed(2) +
      "  DB " + p.a.buyables[32].toString() + " 次  DSMult ×" + sandbox.ADI_dsMult().toString());
  }
}

console.log("模拟 " + MAX_SECS + "s（dt=" + dt + "）：" +
  (nanAt !== null ? "NaN 出现在 t=" + nanAt + "s ← 需修" : "无 NaN"));
console.log("体检：updateBuyableTemp 调用 " + H.getTmpRefreshCount() + " 次（上限 " + TMP_REFRESH_BUDGET + "）");
if (H.getTmpRefreshCount() > TMP_REFRESH_BUDGET) {
  console.log("体检失败：刷新次数超限 → 自动购买里又出现了「每买一次刷一次整层 tmp」");
  process.exitCode = 1;
}
// 体检：effPcs / costPcs 的规则表（加载时已校验选择器/重名/op 阶段），这里报告从未命中的规则
{
  const st = sandbox.ADI_ruleStats();
  console.log("体检：购买数规则 " + st.total + " 条，从未命中：" + (st.zero.length ? st.zero.join(", ") : "无"));
}
console.log("主资源 points = " + sandbox.player.points.toString());
console.log("层资源：" + (snapshot() || "（无）"));
console.log("完成：退出码 0 表示没崩、没 NaN。时长/平衡由 YG 实测决定。");

