import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const ROOT_PROJECT_DIR = [
  path.resolve(ROOT_DIR, '../../..'),
  path.resolve(ROOT_DIR, '../..'),
  'E:/501develop',
].find((p) => fs.existsSync(path.resolve(p, '000base/qianlinchaguan-base'))) || path.resolve(ROOT_DIR, '../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');
const RECYCLE_DIR = path.resolve(ROOT_PROJECT_DIR, '901recycle/1013-建筑模型GLB归档');
const BACKUP_DIR = path.resolve(ROOT_PROJECT_DIR, '003backup/1007-tent生成器复原前资产快照');

// 统一载入 Three.js 与 GLTFExpor
const THREE_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/build/three.module.js')).href;
const GLTF_EXP_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend();
      }).catch((err) => {
        if (this.onerror) this.onerror(err);
      });
    }
  };
}

const THREE = await import(THREE_PATH);
const { GLTFExporter } = await import(GLTF_EXP_PATH);
const exporter = new GLTFExporter();

// 各分类构建脚本入口映射
const BUILDER_FILES = {
  house_0001: 'house_0001/tools/build_camp_models.mjs',
  house_0002: 'house_0002/tools/build_barbarian_models.mjs',
  house_0003: 'house_0003/tools/build_cultivator_camp_models.mjs',
  house_0004: 'house_0004/tools/build_fisherman_models.mjs',
  house_1001: 'house_1001/tools/build_models.mjs',
  house_1002: 'house_1002/tools/build_models.mjs',
  house_1003: 'house_1003/tools/build_models.mjs',
  house_1004: 'house_1004/tools/build_models.mjs',
  house_1005: 'house_1005/tools/build_models.mjs',
  house_2001: 'house_2001/tools/build_models.mjs',
  house_2002: 'house_2002/tools/build_models.mjs',
  house_3001: 'house_3001/tools/build_models.mjs',
  tent_1002:  'tent_1002/tools/build_tent_models.mjs',
};

// 内存中的 GLB 二进制缓存与模型注册表缓存
const glbBufferCache = new Map();
const categoryRegistryCache = new Map();

export async function getCategoryRegistry(cat) {
  if (categoryRegistryCache.has(cat)) {
    return categoryRegistryCache.get(cat);
  }
  const relScript = BUILDER_FILES[cat];
  if (!relScript) return null;

  const scriptAbs = path.resolve(ROOT_DIR, relScript);
  if (!fs.existsSync(scriptAbs)) return null;

  const scriptUrl = pathToFileURL(scriptAbs).href + '?rev=' + Date.now();
  const mod = await import(scriptUrl);
  if (typeof mod.createRegistry !== 'function') {
    throw new Error(`构建脚本 ${relScript} 未导出 createRegistry() 函数`);
  }

  const reg = mod.createRegistry();
  categoryRegistryCache.set(cat, reg);
  return reg;
}

export async function getUnitMesh(cat, unitId) {
  if (cat === 'tent_1001') {
    return null; // tent_1001 使用已归档静态快照
  }
  const reg = await getCategoryRegistry(cat);
  if (!reg) return null;

  // 1. 直接精确查找
  if (reg[unitId]?.mesh) return reg[unitId].mesh;

  // 2. 剥离前缀/别名查找（例如 house_000
  const stripped = unitId.replace(/^(?:house|tent)_\d+_/, '');
  if (reg[stripped]?.mesh) return reg[stripped].mesh;

  // 3. 反向加前缀查找
  for (const [key, val] of Object.entries(reg)) {
    if (key.endsWith(stripped) && val?.mesh) {
      return val.mesh;
    }
  }

  return null;
}

export async function getGlbBuffer(cat, unitId) {
  const cacheKey = `${cat}:${unitId}`;
  if (glbBufferCache.has(cacheKey)) {
    return glbBufferCache.get(cacheKey);
  }

  // 1. tent_1001: 从 901recycl
  if (cat === 'tent_1001') {
    const candidates = [
      path.resolve(RECYCLE_DIR, 'tent_1001/models/glb', `${unitId}.glb`),
      path.resolve(BACKUP_DIR, 'tent_1001/models/glb', `${unitId}.glb`),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        glbBufferCache.set(cacheKey, buf);
        return buf;
      }
    }
    return null;
  }

  // 2. 其它 12 个分类：纯代码在内存中动态生成
  const mesh = await getUnitMesh(cat, unitId);
  if (!mesh) {
    // 降级检查：如果 recycle 中存在同名归档文件
    const fallbackPath = path.resolve(RECYCLE_DIR, cat, 'models/glb', `${unitId}.glb`);
    if (fs.existsSync(fallbackPath)) {
      const buf = fs.readFileSync(fallbackPath);
      glbBufferCache.set(cacheKey, buf);
      return buf;
    }
    return null;
  }

  // 确保 Mesh 正确包含阴影设置并导出为 GLB
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      mesh,
      resolve,
      reject,
      { binary: true, embedImages: true }
    );
  });

  const buf = Buffer.from(arrayBuffer);
  glbBufferCache.set(cacheKey, buf);
  return buf;
}

export function clearCache() {
  glbBufferCache.clear();
  categoryRegistryCache.clear();
  console.log('[LiveBuilder] 内存模型与注册表缓存已重置清空');
}
