// 3D 模型资产检视器本地服务端
import http from 'node:http';
import { promises as fsp } from 'node:fs';
import { existsSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { scanModels, compileRules, resolveRoots, COMPOSITION_RULES_FILE } from './scan.mjs';
import { getGlbBuffer, clearCache } from './live_builder.mjs';

const __filename = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(__filename);

// 读取配置
const configPath = path.join(SCRIPT_DIR, 'model-viewer.config.json');
let config = { port: 5180 };
try {
  config = JSON.parse(await fsp.readFile(configPath, 'utf8'));
} catch (e) {
  console.warn('[Server] 未能加载 model-viewer.config.json，使用默认配置:', e.message);
}

// 命令行参数覆盖
const args = process.argv.slice(2);
let port = config.port || 5180;
let autoOpen = true;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port' && args[i + 1]) {
    port = parseInt(args[++i], 10);
  } else if (args[i] === '--no-open') {
    autoOpen = false;
  }
}

// 根目录与规则解析
const roots = resolveRoots(config, SCRIPT_DIR);
const rootMap = new Map(roots.map((r) => [r.id, r]));
const rules = compileRules(config);

// 查找 node_modules/three 路径
let threeDir = null;
const candidateThree = [
  path.resolve(SCRIPT_DIR, '../../000base/qianlinchaguan-base/node_modules/three'),
  path.resolve(SCRIPT_DIR, '../../../000base/qianlinchaguan-base/node_modules/three'),
  path.resolve(SCRIPT_DIR, '../../node_modules/three'),
  path.resolve(SCRIPT_DIR, '../../../node_modules/three'),
];
for (const p of candidateThree) {
  if (existsSync(p)) {
    threeDir = p;
    break;
  }
}

// 扫描缓存与自更新机制
let cachedScan = null;
let lastScanTime = 0;
let scanningPromise = null;

async function getScanResult(forceRefresh = false) {
  const now = Date.now();
  // 5秒后自动过期重新扫描，确保外部修改/导出模型后随
  if (!forceRefresh && cachedScan && (now - lastScanTime < 5000)) return cachedScan;
  if (scanningPromise) return scanningPromise;
  scanningPromise = scanModels(roots, rules)
    .then((res) => {
      cachedScan = res;
      lastScanTime = Date.now();
      scanningPromise = null;
      return res;
    })
    .catch((err) => {
      scanningPromise = null;
      throw err;
    });
  return scanningPromise;
}

// MIME 映射
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  // 内置字体：旗帜文字 / emoji 测试台用 Fo
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(data));
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${port}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  // CORS 支持
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // 1. API: 获取扫描结果
    if (pathname === '/api/scan') {
      const refresh = reqUrl.searchParams.get('refresh') === '1';
      if (refresh) clearCache();
      const result = await getScanResult(refresh);
      sendJson(res, 200, result);
      return;
    }

    // 2. API: 获取当前配置
    if (pathname === '/api/config') {
      sendJson(res, 200, {
        port,
        roots: roots.map((r) => ({ id: r.id, label: r.label, abs: r.abs })),
        rules: {
          interfacePrefixes: config.interfacePrefixes,
          statePrefixes: config.statePrefixes,
          detachablePrefixes: config.detachablePrefixes,
          stateWords: config.stateWords,
        },
      });
      return;
    }

    // 2.5 API: 获取某模型系列自带的组合规则 /
    // 规则文件位于各系列文件夹内（<cat>/compo
    if (pathname === '/api/composition') {
      const cat = reqUrl.searchParams.get('cat') || '';
      const rootId = reqUrl.searchParams.get('root') || roots[0]?.id;
      const rootDef = rootMap.get(rootId) || roots[0];
      if (!cat || !rootDef) {
        sendError(res, 400, '缺少 cat 参数或未配置扫描根目录');
        return;
      }
      const normalizedCat = path.normalize(cat).replace(/^(\.\.[\/\\])+/, '').replace(/^[\/\\]+/, '');
      const baseAbs = path.resolve(rootDef.abs);
      const rel = path.join(normalizedCat, COMPOSITION_RULES_FILE);
      const absPath = path.resolve(baseAbs, rel);
      if (!absPath.toLowerCase().startsWith(baseAbs.toLowerCase()) || !existsSync(absPath)) {
        sendError(res, 404, `未找到 ${cat} 的组合规则文件 (${COMPOSITION_RULES_FILE})`);
        return;
      }
      sendJson(res, 200, {
        root: rootDef.id,
        category: normalizedCat.replace(/\\/g, '/'),
        rel: rel.replace(/\\/g, '/'),
        rules: JSON.parse(await fsp.readFile(absPath, 'utf8')),
      });
      return;
    }

    // 3. API: 获取模型/材质文件数据 /api/
    if (pathname === '/api/file') {
      const rootId = reqUrl.searchParams.get('root');
      const rel = reqUrl.searchParams.get('rel');
      if (!rootId || !rel) {
        sendError(res, 400, '缺少 root 或 rel 参数');
        return;
      }
      const rootDef = rootMap.get(rootId);
      if (!rootDef) {
        sendError(res, 404, `未知的根目录 ID: ${rootId}`);
        return;
      }
      // 路径安全性检查（防逃逸，Windows 大小写不敏
      const normalizedRel = path.normalize(rel).replace(/^(\.\.[\/\\])+/, '');
      const baseAbs = path.resolve(rootDef.abs);
      const absPath = path.resolve(baseAbs, normalizedRel);
      if (!absPath.toLowerCase().startsWith(baseAbs.toLowerCase())) {
        sendError(res, 403, '禁止访问根目录外文件');
        return;
      }

      if (!existsSync(absPath)) {
        const normalizedSlashRel = normalizedRel.replace(/\\/g, '/');
        const glbMatch = normalizedSlashRel.match(/^([^/]+)\/models\/glb\/([^/]+)\.glb$/i);
        if (glbMatch) {
          const [, cat, unitId] = glbMatch;
          try {
            const liveBuffer = await getGlbBuffer(cat, unitId);
            if (liveBuffer && liveBuffer.byteLength > 0) {
              res.writeHead(200, {
                'Content-Type': 'model/gltf-binary',
                'Content-Length': liveBuffer.byteLength,
                'Cache-Control': 'no-cache',
              });
              res.end(liveBuffer);
              return;
            }
          } catch (err) {
            console.error(`[LiveBuilder] 实时生成模型失败 [${cat}/${unitId}]:`, err);
          }
        }
        sendError(res, 404, `文件不存在: ${rel}`);
        return;
      }

      const ext = path.extname(absPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const stat = await fsp.stat(absPath);

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Cache-Control': 'no-cache',
      });
      createReadStream(absPath).pipe(res);
      return;
    }

    // 4. Vendor: 静态映射 three.js
    if (pathname.startsWith('/vendor/three/')) {
      if (!threeDir) {
        sendError(res, 500, '未找到本地 node_modules/three 目录');
        return;
      }
      const sub = pathname.slice('/vendor/three/'.length);
      const baseThree = path.resolve(threeDir);
      const absPath = path.resolve(baseThree, path.normalize(sub));
      if (!absPath.toLowerCase().startsWith(baseThree.toLowerCase())) {
        sendError(res, 403, '禁止访问非法路径');
        return;
      }
      if (!existsSync(absPath)) {
        sendError(res, 404, 'Three.js 资源不存在');
        return;
      }
      const ext = path.extname(absPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      });
      createReadStream(absPath).pipe(res);
      return;
    }

    // 5. 静态前端页面 index.html 及同目录
    let filePath = path.join(SCRIPT_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!existsSync(filePath)) {
      filePath = path.join(SCRIPT_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'text/plain; charset=utf-8';
    const content = await fsp.readFile(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch (err) {
    console.error(`[Server] 处理请求出错 [${pathname}]:`, err);
    sendError(res, 500, err.message || '内部服务错误');
  }
});

function startListen(p) {
  server.listen(p, () => {
    const url = `http://localhost:${p}`;
    console.log('\n=============================================================');
    console.log('   3D 模型资产与接口状态检视器已就绪');
    console.log('=============================================================');
    console.log(`\n  ▸ 本地服务地址:  \x1b[36m${url}\x1b[0m`);
    console.log(`  ▸ 扫描根目录:`);
    roots.forEach((r) => {
      console.log(`    - [${r.id}] ${r.label} -> ${r.abs}`);
    });
    console.log(`  ▸ Three.js 支持: ${threeDir ? '[OK] 本地 node_modules/three' : '[WARN] 未找到本地 three'}`);
    console.log('\n  (提示: 按 Ctrl+C 可停止服务)\n');

    if (autoOpen) {
      const cmd = process.platform === 'win32'
        ? `start "" "${url}"`
        : process.platform === 'darwin'
          ? `open "${url}"`
          : `xdg-open "${url}"`;
      exec(cmd, (err) => {
        if (err) console.log('  请在浏览器中手动打开上述地址');
      });
    }
  });
}

server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE') {
    // 检查是否已有本检视器服务在当前端口运行
    try {
      const checkRes = await fetch(`http://localhost:${port}/api/config`, { signal: AbortSignal.timeout(1200) });
      if (checkRes.ok) {
        const targetUrl = `http://localhost:${port}`;
        console.log('\n=============================================================');
        console.log('   3D 模型资产与接口状态检视器');
        console.log('=============================================================');
        console.log(`\n  ▸ [提示] 服务已在运行: \x1b[36m${targetUrl}\x1b[0m`);
        console.log('  ▸ 正在为您重新打开浏览器...\n');
        if (autoOpen) {
          const cmd = process.platform === 'win32'
            ? `start "" "${targetUrl}"`
            : process.platform === 'darwin'
              ? `open "${targetUrl}"`
              : `xdg-open "${targetUrl}"`;
          exec(cmd, () => process.exit(0));
        } else {
          process.exit(0);
        }
        return;
      }
    } catch {
    }

    console.warn(`[Server] 端口 ${port} 已被占用，正在自动切换至下一个可用端口 ${port + 1}...`);
    port++;
    startListen(port);
  } else {
    console.error('[Server] 启动异常:', err);
    process.exit(1);
  }
});

startListen(port);
