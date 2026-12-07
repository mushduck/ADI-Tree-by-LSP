/* 无头模拟 runner —— 回归检测工具（各层断言在 test/layers/*.js）
 *
 * 用法：
 *   node test/sim.js                     全量：所有层 + 长跑参考 + 体检（四关用的就是这个）
 *   node test/sim.js ec                  只跑永恒挑战 EC 的断言（快）
 *   node test/sim.js ec dlt              只跑这两层
 *   node test/sim.js --only=ec,dlt       同上（写法等价）
 *   node test/sim.js --list              列出所有层测试文件
 *   node test/sim.js --no-long           全量但不跑长跑参考
 *
 * 说明：断言按层拆成 test/layers/<层>.js，每个文件里的 part 按原顺序执行；
 *   各层共享同一个 vm 上下文（p / fails / 沙箱），所以层与层之间仍有状态先后关系 ——
 *   单独跑某一层时，它依赖的前置层夹具不会自动重建（这是下一步要做的事）。
 *   新增内容时，先只跑自己那层：`node test/sim.js <层>`。
 */
"use strict";
const vm = require("vm");
const H = require("./harness.js");
const { sandbox, Decimal } = H;
const ORDER = require("./layers/index.js");

const argv = process.argv.slice(2);
let want = null;
let noLong = false;
for (const a of argv) {
  if (a === "--list") {
    const seen = {};
    for (const [k] of ORDER) {
      if (seen[k]) continue;
      seen[k] = 1;
      const m = require("./layers/" + k + ".js");
      console.log("  " + k.padEnd(5) + m.name);
    }
    process.exit(0);
  }
  if (a === "--no-long") { noLong = true; continue; }
  if (a.startsWith("--only=")) { want = a.slice(7).split(",").map((s) => s.trim()).filter(Boolean); continue; }
  if (!a.startsWith("--")) { (want = want || []).push(a); }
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

const mods = {};
const getMod = (k) => mods[k] || (mods[k] = require("./layers/" + k + ".js"));
const perLayer = {};
let ran = 0;

for (const [key, part] of ORDER) {
  if (want && !want.includes(key)) continue;
  const m = getMod(key);
  const before = sandbox.fails.length;
  vm.runInContext(m.parts[part], sandbox, { filename: "layers/" + key + ".js#" + (part + 1) });
  const added = sandbox.fails.length - before;
  perLayer[key] = (perLayer[key] || 0) + added;
  ran++;
}

if (ran === 0) {
  console.log("没有匹配的层：" + (want ? want.join(",") : "(空)") + "；先用 --list 看有哪些");
  process.exit(2);
}

for (const key of Object.keys(perLayer)) {
  console.log((perLayer[key] ? "[FAIL] " : "[OK]   ") + key.padEnd(5) + getMod(key).name +
    (perLayer[key] ? "（" + perLayer[key] + " 条）" : ""));
}

const fails = sandbox.fails;
const label = want ? "层测试（" + want.join(",") + "）" : "机制自测（数量口径 / 维度链 / 价格 / 倍率 / Tkspd / 献祭 / 提升 / 星系 / TB / 永久升级 / 新游戏 NG / 无限 / 无限维度 ID / 无限升级 IPB / 无限升级 IU / 连续 Ctn / 永恒 E / 永恒挑战 EC1–EC11 / 时间膨胀 Dlt+DltB+DltU / 普通挑战 C1–C13 / 连续挑战 CC1–CC5）";
console.log(label + "：" + (fails.length ? "失败：" + fails.join("；") : "通过"));
if (fails.length) process.exitCode = 1;

if (!want && !noLong) require("./longrun.js");
