// 用法: node tools/check_view
import { promises as fsp } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await fsp.readFile(path.join(DIR, 'index.html'), 'utf8');
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!m) {
  console.log('未找到 <script type="module">');
  process.exit(1);
}
const tmp = path.join(DIR, '.tmp_module_check.mjs');
await fsp.writeFile(tmp, m[1], 'utf8');
console.log(`抽取模块脚本 ${m[1].split('\n').length} 行 → ${path.basename(tmp)}`);
try {
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'inherit' });
  console.log(' index.html 模块脚本语法检查通过');
} finally {
  await fsp.rm(tmp, { force: true });
}
