#!/usr/bin/env node
/**
 * tools/smoke.mjs —— 可选：Node 下离线冒烟验证（不需要浏览器 DOM、不联网）
 *
 * 做法：把 js/rules.js、js/runner.js、js/smartq-client.js、js/tests-unit.js 放进一个
 * vm 上下文（模拟浏览器的 globalThis），加载 tests-unit.js 的 70 条离线规则测试并逐条执行。
 *
 * 用法：
 *   node tools/smoke.mjs
 * 退出码：0 = 全部通过；1 = 有失败/错误。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  Blob,
  FormData,
  URL,
  performance: { now: () => Date.now() }
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const rel of ['js/rules.js', 'js/runner.js', 'js/smartq-client.js', 'js/tests-unit.js', 'js/tests-api.js', 'js/tests-manual.js']) {
  const file = path.join(ROOT, rel);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: rel });
}

const RUN = sandbox.SmartQRunner;
const all = RUN.listTests();
const unitTests = all.filter((t) => t.mode === 'unit');
let pass = 0, fail = 0, skip = 0, err = 0;
for (const t of unitTests) {
  const r = await RUN.runOne(t, { config: {}, created: { knowledgeIds: [] } });
  if (r.status === 'pass') pass++;
  else if (r.status === 'fail') { fail++; console.log('FAIL ' + t.id + ': ' + r.message); }
  else if (r.status === 'skip') { skip++; console.log('SKIP ' + t.id + ': ' + r.message); }
  else { err++; console.log('ERROR ' + t.id + ': ' + r.message); }
}
console.log(`离线规则测试：共 ${unitTests.length} 条，通过 ${pass}，失败 ${fail}，跳过 ${skip}，错误 ${err}`);
console.log(`（注册测试总数 ${all.length}：unit ${all.filter(t=>t.mode==='unit').length}, api ${all.filter(t=>t.mode==='api').length}, manual ${all.filter(t=>t.mode==='manual').length}）`);
process.exit(fail + err > 0 ? 1 : 0);
