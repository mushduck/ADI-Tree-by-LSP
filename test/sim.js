/* 无头模拟 runner —— 回归检测工具（各层断言在 test/layers/*.js）
 *
 * 用法：
 *   node test/sim.js                     全量：所有层 + 600s 长跑参考 + 体检（四关用的就是这个）
 *   node test/sim.js ec                  只跑永恒挑战 EC 的断言（秒级）
 *   node test/sim.js ec dlt              只跑这两层
 *   node test/sim.js --only=ec,dlt       同上（写法等价）
 *   node test/sim.js --list              列出所有层测试文件
 *   node test/sim.js --no-long           全量但不跑长跑参考
 *
 * 层文件里的「// ===== part N =====」是分片标记：一个层可能被拆成多段，
 * 因为原文件里各层的断言是交错的（例如 a 的 TB 段夹在 inf 的 ID 段之前），
 * 执行顺序以 layers/index.js 的 order 为准。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const H = require("./harness.js");
const { sandbox, Decimal } = H;
const REG = require("./layers/index.js");

const argv = process.argv.slice(2);
let want = null;
let noLong = false;
for (const a of argv) {
  if (a === "--list") {
    for (const key of Object.keys(REG.meta)) {
      console.log("  " + key.padEnd(5) + REG.meta[key].name);
    }
    process.exit(0);
  }
  if (a === "--no-long") { noLong = true; continue; }
  if (a.startsWith("--only=")) { want = a.slice(7).split(",").map((s) => s.trim()).filter(Boolean); continue; }
  if (!a.startsWith("--")) { (want = want || []).push(a); }
}

// 层文件按 part 切口缓存（文件头注释在 [0]，part N 在 [N]）
const CACHE = {};
function parts(key) {
  if (CACHE[key]) return CACHE[key];
  const file = path.join(__dirname, "layers", key + ".js");
  const chunks = fs.readFileSync(file, "utf8").split(/^\/\/ ===== part \d+ =====$/m);
  const out = chunks.slice(1).map((s) => s.replace(/^\n+/, "").replace(/\s+$/, ""));
  if (!out.length) throw new Error("层文件没有 part 分片标记：" + key);
  return (CACHE[key] = out);
}

H.newPlayer();
sandbox.fails = [];
vm.runInContext(
  "var p = sandbox.player;" +
  "var resetDims = function () {" +
  "  for (let i = 1; i <= 8; i++) p.a['prod' + i] = new Decimal(0);" +
  "  for (const id in p.a.buyables) p.a.buyables[id] = new Decimal(0);" +
  "};",
  sandbox
);

const perLayer = {};
let ran = 0;
for (const [key, part] of REG.order) {
  if (want && !want.includes(key)) continue;
  const body = parts(key)[part];
  if (body === undefined) continue;
  const before = sandbox.fails.length;
  vm.runInContext(body, sandbox, { filename: "layers/" + key + ".js#" + (part + 1) });
  perLayer[key] = (perLayer[key] || 0) + (sandbox.fails.length - before);
  ran++;
}

if (ran === 0) {
  console.log("没有匹配的层：" + (want ? want.join(",") : "(空)") + "；先用 --list 看有哪些");
  process.exit(2);
}

for (const key of Object.keys(perLayer)) {
  console.log((perLayer[key] ? "[FAIL] " : "[OK]   ") + key.padEnd(5) + REG.meta[key].name +
    (perLayer[key] ? "（" + perLayer[key] + " 条）" : ""));
}

const fails = sandbox.fails;
const label = want
  ? "层测试（" + want.join(",") + "）"
  : "机制自测（数量口径 / 维度链 / 价格 / 倍率 / Tkspd / 献祭 / 提升 / 星系 / TB / 永久升级 / 新游戏 NG / 无限 / 无限维度 ID / 无限升级 IPB / 无限升级 IU / 连续 Ctn / 永恒 E / 永恒挑战 EC1–EC11 / 时间膨胀 Dlt+DltB+DltU / 普通挑战 C1–C13 / 连续挑战 CC1–CC5）";
console.log(label + "：" + (fails.length ? "失败：" + fails.join("；") : "通过"));
if (fails.length) process.exitCode = 1;

if (!want && !noLong) require("./longrun.js");
