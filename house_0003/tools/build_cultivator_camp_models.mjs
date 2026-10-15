import fs from 'node:fs';

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

const __filename = fileURLToPath(import.meta.url);
const TOOLS_DIR = path.dirname(__filename);
const HOUSE_DIR = path.resolve(TOOLS_DIR, '..');
const ROOT_PROJECT_DIR = [path.resolve(HOUSE_DIR, '../../../..'), path.resolve(HOUSE_DIR, '../../..'), 'E:/501develop'].find((p) => { try { return fs.existsSync(path.resolve(p, '000base/qianlinchaguan-base')); } catch { return false; } }) || path.resolve(HOUSE_DIR, '../../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');

const THREE_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/build/three.module.js')).href;
const GLTF_EXP_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;
const OBJ_EXP_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/exporters/OBJExporter.js')).href;

const THREE = await import(THREE_PATH);
const { GLTFExporter } = await import(GLTF_EXP_PATH);
const { OBJExporter } = await import(OBJ_EXP_PATH);

console.log(`[house_0003] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (Low Poly 原始农耕大地与
const MAT_DEFS = {
  // 垦平地面（用户指定规范：0.3m深灰褐色垦平地面及
  DirtClearing: { color: 0x4A3B2C, roughness: 0.98, metalness: 0.02, desc: '深灰褐色垦平地面及泥土' },
  DirtMud: { color: 0x3D2E20, roughness: 0.92, metalness: 0.05, desc: '垄沟与边缘湿润泥土' },
  SoilTilled: { color: 0x56422F, roughness: 0.95, metalness: 0.02, desc: '起垄翻松耕作土' },

  // 原木结构与木构件体系
  WoodLog: { color: 0x5C422D, roughness: 0.88, metalness: 0.05, desc: '粗圆木角柱与大梁' },
  WoodPlank: { color: 0x765437, roughness: 0.84, metalness: 0.06, desc: '原木壁板与门板' },
  WoodPlankDark: { color: 0x4D3624, roughness: 0.9, metalness: 0.05, desc: '老旧暗木板/压檐板' },
  WoodBranch: { color: 0x886241, roughness: 0.82, metalness: 0.04, desc: '搭架细木/农具手柄' },
  WoodShake: { color: 0x694B32, roughness: 0.86, metalness: 0.05, desc: '木顶木瓦' },
  ThatchRidge: { color: 0x8A6A34, roughness: 0.95, metalness: 0.0, desc: '屋脊压草' },
  WoodCharred: { color: 0x22201E, roughness: 0.96, metalness: 0.04, desc: '焦炭烤黑柴火' },

  // 植物、菜叶与收获谷物体系（采自 qianlinch
  LeafFoliage: { color: 0x5F8A3C, roughness: 0.82, metalness: 0.0, desc: '健康阔叶/青菜叶' },
  LeafDark: { color: 0x436B30, roughness: 0.85, metalness: 0.0, desc: '深绿老叶片' },
  LeafSprout: { color: 0x7AB547, roughness: 0.8, metalness: 0.0, desc: '初生嫩绿幼苗' },
  DriedCrop: { color: 0xC2A25D, roughness: 0.88, metalness: 0.0, desc: '风干谷穗/麦穗束' },
  CropGrain: { color: 0xD4B36A, roughness: 0.85, metalness: 0.0, desc: '收获谷物金黄粒' },
  VegRed: { color: 0xB83424, roughness: 0.65, metalness: 0.0, desc: '成熟瓜红野果' },
  VegYellow: { color: 0xE08826, roughness: 0.72, metalness: 0.0, desc: '金黄熟南瓜/干葫芦' },

  // 织物与绳索体系
  FabricCoarse: { color: 0xC2B295, roughness: 0.92, metalness: 0.0, desc: '粗糙亚麻原色布' },
  FabricDyeBlue: { color: 0x3E5C76, roughness: 0.88, metalness: 0.0, desc: '蓝草植物染色织物' },
  RopeFiber: { color: 0xA4844D, roughness: 0.92, metalness: 0.0, desc: '草藤麻绳捆扎' },
  HideLeather: { color: 0x885132, roughness: 0.85, metalness: 0.02, desc: '拉门皮绳/垫皮' },

  // 石材、陶土与工具
  StoneBasalt: { color: 0x585B5D, roughness: 0.9, metalness: 0.04, desc: '玄武岩工具台石砧' },
  StoneFlint: { color: 0x3B3D40, roughness: 0.75, metalness: 0.1, desc: '打制燧石刃/石锄刃' },
  StoneRiver: { color: 0x797C77, roughness: 0.86, metalness: 0.05, desc: '河卵石圈/压屋石' },
  ClayPot: { color: 0x8C523A, roughness: 0.86, metalness: 0.04, desc: '粗陶储种罐/水瓮' },

  // 火焰与阴影
  FlameOrange: { color: 0xF39C12, roughness: 0.3, metalness: 0.0, emissive: 0xE67E22, desc: '明火' },
  EmberRed: { color: 0xBF392A, roughness: 0.5, metalness: 0.0, emissive: 0x962D22, desc: '红炭余烬' },
  InteriorDark: { color: 0x161412, roughness: 1.0, metalness: 0.0, desc: '屋内阻光遮阴' },
};

const MATERIALS = {};
for (const [name, def] of Object.entries(MAT_DEFS)) {
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.roughness,
    metalness: def.metalness,
    flatShading: true,
  });
  if (def.emissive) {
    mat.emissive = new THREE.Color(def.emissive);
    mat.emissiveIntensity = 0.85;
  }
  mat.name = name;
  MATERIALS[name] = mat;
}

// 2. 基础几何构建辅助函数
function addBox(group, w, h, d, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCylinder(group, rTop, rBot, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.CylinderGeometry(rTop, rBot, h, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCone(group, radius, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.ConeGeometry(radius, h, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addSocket(group, name, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const empty = new THREE.Group();
  empty.name = name;
  empty.position.set(...pos);
  empty.rotation.set(...rot);
  group.add(empty);
  return empty;
}

// 3. 统一叶片/花瓣几何单位 (Strictly
function createPetalGeometry(center, bearing, length, width, opts = {}) {
  const [cx, cy, cz] = center;
  const pitch = opts.pitch ?? 0.3;
  const cup = opts.cup ?? 0.3;
  const len = length;
  const wid = width;
  const dx = Math.cos(bearing), dz = Math.sin(bearing);
  const sx = -dz, sz = dx;
  const lift = Math.sin(pitch) * len;
  const midY = cy + lift * 0.52 + wid * cup * 0.5;
  const midX = cx + dx * len * 0.52;
  const midZ = cz + dz * len * 0.52;

  const base = [cx, cy, cz];
  const tip = [cx + dx * len, cy + lift, cz + dz * len];
  const left = [midX - sx * wid * 0.5, midY, midZ - sz * wid * 0.5];
  const right = [midX + sx * wid * 0.5, midY, midZ + sz * wid * 0.5];

  // 4 顶点四边形（由正面 2 个三角面 + 反面 2
  const positions = [
    // 正面三角面 1
    ...base, ...right, ...tip,
    // 正面三角面 2
    ...base, ...tip, ...left,
    // 反面三角面 1
    ...base, ...tip, ...right,
    // 反面三角面 2
    ...base, ...left, ...tip,
  ];

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

function addPetalLeaf(group, center, bearing, length, width, matName, opts = {}) {
  const geom = createPetalGeometry(center, bearing, length, width, opts);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addBentLeaf(group, start, bearing, len, wid, rise, drop, matName) {
  const dx = Math.cos(bearing), dz = Math.sin(bearing);
  const mid = [start[0] + dx * len * 0.5, start[1] + rise, start[2] + dz * len * 0.5];
  addPetalLeaf(group, start, bearing, len * 0.56, wid, matName, { pitch: Math.atan2(rise, len * 0.5) + 0.14, cup: 0.34 });
  addPetalLeaf(group, mid, bearing, len * 0.56, wid * 0.72, matName, { pitch: Math.atan2(rise - drop, len * 0.5) - 0.04, cup: 0.3 });
}

// 4. 地基规范：屋单位与菜圃下方负向轴 0.3m
function addClearingFoundation(group) {
  // 厚度 0.3m，位于 Y: -0.30 ~ 0.0
  addBox(group, 7.8, 0.30, 7.8, 'DirtClearing', [0, -0.15, 0]);

  // 边缘深色翻土自然倒角
  const rimOffsets = [
    [0, -0.15, -3.95, 7.9, 0.28, 0.2],
    [0, -0.15, 3.95, 7.9, 0.28, 0.2],
    [-3.95, -0.15, 0, 0.2, 0.28, 7.9],
    [3.95, -0.15, 0, 0.2, 0.28, 7.9],
  ];
  for (const [x, y, z, w, h, d] of rimOffsets) {
    addBox(group, w, h, d, 'DirtMud', [x, y, z]);
  }
}

// 5. 原始耕作者木屋通用基础构型 (Rectang
function buildCultivatorHouseBase() {
  const group = new THREE.Group();

  addClearingFoundation(group);

  // 2. 粗圆木角柱（4根，直径 0.26m，柱脚深入
  const cornerPosts = [
    [-2.6, 1.7, -2.2],
    [2.6, 1.7, -2.2],
    [-2.6, 1.7, 2.2],
    [2.6, 1.7, 2.2],
  ];
  for (const pos of cornerPosts) {
    addCylinder(group, 0.13, 0.15, 3.9, 7, 'WoodLog', pos);
  }

  // 3. 墙体水平叠原木/木板墙体（高度达 2.4m）
  // 北后墙 (Z: -2.2)
  for (let y = 0.3; y <= 2.2; y += 0.45) {
    addCylinder(group, 0.11, 0.11, 5.2, 6, 'WoodLog', [0, y, -2.2], [0, 0, Math.PI / 2]);
  }
  // 西侧墙 (X: -2.6)
  for (let y = 0.3; y <= 2.2; y += 0.45) {
    addCylinder(group, 0.11, 0.11, 4.4, 6, 'WoodLog', [-2.6, y, 0], [Math.PI / 2, 0, 0]);
  }
  // 东侧墙 (X: 2.6)
  for (let y = 0.3; y <= 2.2; y += 0.45) {
    addCylinder(group, 0.11, 0.11, 4.4, 6, 'WoodLog', [2.6, y, 0], [Math.PI / 2, 0, 0]);
  }
  // 南正墙（留出中间宽 2.0m 的门洞）
  for (let y = 0.3; y <= 2.2; y += 0.45) {
    // 左段
    addCylinder(group, 0.11, 0.11, 1.6, 6, 'WoodLog', [-1.8, y, 2.2], [0, 0, Math.PI / 2]);
    // 右段
    addCylinder(group, 0.11, 0.11, 1.6, 6, 'WoodLog', [1.8, y, 2.2], [0, 0, Math.PI / 2]);
  }

  // 门楣横木 (Y: 2.3)
  addCylinder(group, 0.12, 0.12, 2.4, 6, 'WoodLog', [0, 2.3, 2.2], [0, 0, Math.PI / 2]);
  // 门框立柱
  addCylinder(group, 0.11, 0.12, 2.5, 6, 'WoodLog', [-1.05, 1.15, 2.2]);
  addCylinder(group, 0.11, 0.12, 2.5, 6, 'WoodLog', [1.05, 1.15, 2.2]);

  // 4. 三角山墙填充木板 (东西两端)
  addBox(group, 0.15, 0.9, 3.6, 'WoodPlank', [-2.6, 2.9, 0]);
  addBox(group, 0.15, 0.9, 3.6, 'WoodPlank', [2.6, 2.9, 0]);

  // 5. 双坡人字木屋顶 (覆木瓦/木板与防风横压木)
  // 顶大脊木梁 (Y: 3.65)
  addCylinder(group, 0.14, 0.14, 6.2, 7, 'WoodLog', [0, 3.65, 0], [0, 0, Math.PI / 2]);

  // 北坡木板屋面 (倾斜 -32 度)
  addBox(group, 6.0, 0.12, 2.9, 'WoodShake', [0, 2.95, -1.25], [0.55, 0, 0]);
  // 南坡木板屋面 (倾斜 32 度)
  addBox(group, 6.0, 0.12, 2.9, 'WoodShake', [0, 2.95, 1.25], [-0.55, 0, 0]);

  // 屋脊压草与防风木横梁
  addBox(group, 6.1, 0.22, 0.45, 'ThatchRidge', [0, 3.75, 0]);
  addCylinder(group, 0.08, 0.08, 6.2, 5, 'WoodLog', [0, 3.88, 0], [0, 0, Math.PI / 2]);

  // 屋顶防风斜压木杆（两侧各两根）
  for (const x of [-1.8, 1.8]) {
    addCylinder(group, 0.05, 0.05, 2.7, 4, 'WoodBranch', [x, 3.0, -1.25], [0.55, 0, 0]);
    addCylinder(group, 0.05, 0.05, 2.7, 4, 'WoodBranch', [x, 3.0, 1.25], [-0.55, 0, 0]);
    // 屋檐防风压石
    addCylinder(group, 0.16, 0.2, 0.15, 5, 'StoneRiver', [x, 2.2, 2.6]);
    addCylinder(group, 0.16, 0.2, 0.15, 5, 'StoneRiver', [x, 2.2, -2.6]);
  }

  // 6. 门内阻光遮阴板
  addBox(group, 1.9, 2.2, 0.15, 'InteriorDark', [0, 1.1, 1.95]);

  // 7. 门挂点接口 (socket_door)
  addSocket(group, 'socket_door', [0, 0, 2.2], [0, 0, 0]);

  return group;
}

// 6. 屋单位 1~5 具体实现 (5种外侧装饰不同

/* 1. 谷穗悬挂木屋 (room_hut_grain */
function buildHutGrain() {
  const group = buildCultivatorHouseBase();

  // 南面门檐下悬挂一排金黄干燥谷穗/麦穗束
  const earXs = [-1.8, -1.4, -0.6, 0.6, 1.4, 1.8];
  for (const ex of earXs) {
    // 悬挂细麻绳
    addCylinder(group, 0.012, 0.012, 0.35, 4, 'RopeFiber', [ex, 2.35, 2.45]);
    // 丰满下垂的麦穗/谷穗束 (Low Poly 圆锥+
    addCone(group, 0.12, 0.5, 5, 'DriedCrop', [ex, 2.05, 2.45], [Math.PI, 0, 0]);
    addCylinder(group, 0.08, 0.12, 0.25, 5, 'CropGrain', [ex, 2.2, 2.45]);
  }

  // 门前右侧置有两个藤编储谷囤/谷篓
  addCylinder(group, 0.45, 0.4, 0.75, 7, 'RopeFiber', [1.8, 0.38, 2.9]);
  addCylinder(group, 0.38, 0.38, 0.12, 7, 'CropGrain', [1.8, 0.72, 2.9]); // 囤内溢满谷粒
  addCylinder(group, 0.35, 0.3, 0.55, 6, 'RopeFiber', [2.5, 0.28, 2.7]);

  // 门前左侧斜倚木谷锨与编织簸箕
  addCylinder(group, 0.03, 0.03, 1.8, 4, 'WoodBranch', [-1.8, 0.9, 2.7], [0.2, 0, 0.15]);
  addBox(group, 0.3, 0.38, 0.04, 'WoodPlank', [-1.95, 0.22, 2.85], [0.3, 0, 0.15]);
  // 浅簸箕
  addBox(group, 0.55, 0.08, 0.45, 'RopeFiber', [-1.4, 0.06, 2.9]);

  return group;
}

/* 2. 农具木架木屋 (room_hut_tools */
function buildHutTools() {
  const group = buildCultivatorHouseBase();

  // 房屋东侧外壁架设“人”字型农具靠木架
  const tx = 2.9, tz = 0.0;
  addCylinder(group, 0.04, 0.05, 2.4, 5, 'WoodBranch', [tx, 1.1, -1.2], [0.2, 0, -0.15]);
  addCylinder(group, 0.04, 0.05, 2.4, 5, 'WoodBranch', [tx, 1.1, 1.2], [-0.2, 0, -0.15]);
  addCylinder(group, 0.04, 0.04, 2.6, 5, 'WoodBranch', [tx - 0.05, 1.6, 0], [Math.PI / 2, 0, 0]);

  // 架上斜靠农具：
  // 1. 尖木耒（原始翻土掘地双齿尖棒）
  addCylinder(group, 0.035, 0.04, 2.1, 5, 'WoodBranch', [tx + 0.1, 1.0, -0.6], [0, 0, -0.2]);
  addBox(group, 0.18, 0.45, 0.08, 'WoodLog', [tx + 0.28, 0.25, -0.6], [0, 0, -0.2]);

  // 2. 绑石锄（曲木手柄 + 绑缚燧石锄头）
  addCylinder(group, 0.035, 0.035, 1.6, 4, 'WoodBranch', [tx + 0.1, 0.9, 0.3], [0, 0, -0.22]);
  addBox(group, 0.14, 0.08, 0.26, 'StoneFlint', [tx + 0.26, 1.6, 0.3]);
  addBox(group, 0.12, 0.1, 0.12, 'RopeFiber', [tx + 0.24, 1.6, 0.3]);

  // 3. 原始长木耙
  addCylinder(group, 0.03, 0.03, 2.3, 4, 'WoodBranch', [tx + 0.12, 1.1, 0.8], [0, 0, -0.18]);
  addBox(group, 0.1, 0.08, 0.6, 'WoodPlank', [tx + 0.32, 2.1, 0.8]);

  // 门前左角置有研磨农具的天然大磨石
  addCylinder(group, 0.35, 0.4, 0.3, 6, 'StoneRiver', [-1.8, 0.15, 2.8]);
  addBox(group, 0.2, 0.04, 0.1, 'StoneFlint', [-1.8, 0.32, 2.8], [0, 0.3, 0]);

  return group;
}

/* 3. 葫芦陶罐木屋 (room_hut_gourd */
function buildHutGourds() {
  const group = buildCultivatorHouseBase();

  // 门楣外挑出原木挂杆，悬挂大小风干葫芦水壶
  addCylinder(group, 0.04, 0.04, 2.6, 5, 'WoodBranch', [0, 2.45, 2.5], [0, 0, Math.PI / 2]);
  const gourdOffsets = [-0.9, -0.3, 0.3, 0.9];
  for (const gx of gourdOffsets) {
    // 吊绳
    addCylinder(group, 0.012, 0.012, 0.25, 4, 'RopeFiber', [gx, 2.35, 2.5]);
    // 葫芦上腹
    addCylinder(group, 0.07, 0.09, 0.16, 6, 'VegYellow', [gx, 2.18, 2.5]);
    // 葫芦下腹
    addCylinder(group, 0.12, 0.13, 0.22, 6, 'VegYellow', [gx, 2.0, 2.5]);
  }

  // 门前右侧堆放多口粗陶储种罐与水瓮
  // 大陶瓮
  addCylinder(group, 0.42, 0.3, 0.8, 8, 'ClayPot', [1.8, 0.4, 2.8]);
  addCylinder(group, 0.44, 0.44, 0.06, 8, 'WoodPlank', [1.8, 0.82, 2.8]); // 木盖
  // 中陶罐
  addCylinder(group, 0.28, 0.22, 0.55, 7, 'ClayPot', [2.4, 0.28, 2.6]);
  // 小泥罐
  addCylinder(group, 0.2, 0.15, 0.4, 6, 'ClayPot', [1.6, 0.2, 3.4]);

  // 门前左侧矮木架上摆放带塞小陶罐
  addBox(group, 0.8, 0.35, 0.4, 'WoodPlank', [-1.8, 0.18, 2.8]);
  addCylinder(group, 0.14, 0.1, 0.3, 6, 'ClayPot', [-1.8, 0.5, 2.8]);

  return group;
}

/* 4. 编织草席木屋 (room_hut_woven */
function buildHutWoven() {
  const group = buildCultivatorHouseBase();

  // 门洞上方挑挂编织粗苇席遮阳帘
  addBox(group, 1.8, 0.65, 0.04, 'FabricCoarse', [0, 2.0, 2.3], [-0.15, 0, 0]);
  // 席子下端编织麻带加固
  addCylinder(group, 0.02, 0.02, 1.85, 4, 'RopeFiber', [0, 1.68, 2.35], [0, 0, Math.PI / 2]);

  // 房屋西侧外壁披挂一领大尺寸手工编织晒谷草席
  addBox(group, 0.04, 1.6, 2.4, 'FabricCoarse', [-2.72, 1.3, 0]);
  addBox(group, 0.06, 0.06, 2.5, 'WoodBranch', [-2.73, 2.1, 0], [Math.PI / 2, 0, 0]);

  // 门侧立着一卷收拢的芦苇席卷
  addCylinder(group, 0.18, 0.18, 1.8, 6, 'FabricCoarse', [1.7, 0.9, 2.4], [0.1, 0, -0.15]);
  addCylinder(group, 0.19, 0.19, 0.06, 6, 'RopeFiber', [1.7, 1.1, 2.4]);

  // 门檐侧悬挂野生草药束与麻绳圈
  addCylinder(group, 0.02, 0.02, 0.3, 4, 'RopeFiber', [-1.6, 2.2, 2.4]);
  addCone(group, 0.15, 0.45, 5, 'LeafDark', [-1.6, 1.9, 2.4], [Math.PI, 0, 0]);

  return group;
}

/* 5. 柴火堆垛木屋 (room_hut_firew */
function buildHutFirewood() {
  const group = buildCultivatorHouseBase();

  // 房屋东侧山墙外下，整齐码放两层劈好的烧饭取暖干柴堆
  const logZStarts = [-1.4, -0.7, 0.0, 0.7, 1.4];
  for (const lz of logZStarts) {
    // 底层劈柴
    addCylinder(group, 0.11, 0.11, 1.4, 6, 'WoodPlank', [3.1, 0.12, lz], [Math.PI / 2, 0, 0]);
    // 中层劈柴
    addCylinder(group, 0.1, 0.1, 1.4, 6, 'WoodLog', [3.1, 0.32, lz + 0.08], [Math.PI / 2, 0, 0]);
    // 顶层劈柴
    addCylinder(group, 0.09, 0.09, 1.4, 6, 'WoodPlankDark', [3.1, 0.51, lz], [Math.PI / 2, 0, 0]);
  }
  // 柴堆两端的固定立木桩 (深入地下)
  addCylinder(group, 0.06, 0.07, 1.5, 5, 'WoodLog', [3.1, 0.45, -1.8]);
  addCylinder(group, 0.06, 0.07, 1.5, 5, 'WoodLog', [3.1, 0.45, 1.8]);

  // 门前右角置有砍柴砧木与粗燧石手斧
  addCylinder(group, 0.3, 0.35, 0.55, 7, 'WoodLog', [1.8, 0.18, 2.8]);
  addBox(group, 0.22, 0.08, 0.12, 'StoneFlint', [1.8, 0.5, 2.8], [0.3, 0.4, 0]);

  // 门前左角斜倚木叉
  addCylinder(group, 0.035, 0.035, 2.1, 4, 'WoodBranch', [-1.8, 1.0, 2.6], [-0.1, 0, 0.2]);

  return group;
}

// 7. 院单位 1~8 构建器 (完全无围栏，起伏地

/* 1. 篝火堆 (yard_campfire - 无 */
function buildYardCampfire() {
  const group = new THREE.Group();

  // 自然河卵石圈 (10块卵石，入土 -0.15m)
  const stoneCount = 10;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2;
    const r = 0.95 + (i % 2) * 0.12;
    const sx = Math.cos(a) * r;
    const sz = Math.sin(a) * r;
    addCylinder(group, 0.18, 0.22, 0.3, 6, 'StoneRiver', [sx, 0.08, sz], [0.1, a, 0.1]);
  }

  // 圈内焦黑炭木与柴火
  addCylinder(group, 0.11, 0.12, 1.4, 6, 'WoodCharred', [0, 0.12, 0], [0.2, 0.4, Math.PI / 2]);
  addCylinder(group, 0.11, 0.12, 1.4, 6, 'WoodCharred', [0, 0.16, 0], [Math.PI / 2, 0.5, 0.3]);
  addCylinder(group, 0.1, 0.11, 1.3, 5, 'WoodCharred', [0, 0.2, 0], [0.3, 1.2, Math.PI / 2]);

  // 暗红余烬与跳动火焰
  addCylinder(group, 0.65, 0.65, 0.1, 7, 'EmberRed', [0, 0.08, 0]);
  addCone(group, 0.45, 0.95, 7, 'FlameOrange', [0, 0.58, 0]);
  addCone(group, 0.3, 0.7, 6, 'FlameOrange', [0.15, 0.72, -0.1], [0.1, 0, 0.15]);

  // 三脚木支架（吊煮粗陶汤锅，三足深深扎入地下 -0.
  const legAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  for (const la of legAngles) {
    const lx = Math.cos(la) * 0.9;
    const lz = Math.sin(la) * 0.9;
    addCylinder(group, 0.04, 0.05, 2.3, 5, 'WoodBranch', [lx * 0.5, 0.85, lz * 0.5], [
      -Math.cos(la) * 0.45,
      0,
      -Math.sin(la) * 0.45,
    ]);
  }
  // 顶端吊绳与陶锅
  addCylinder(group, 0.015, 0.015, 0.6, 4, 'RopeFiber', [0, 1.5, 0]);
  addCylinder(group, 0.26, 0.2, 0.35, 7, 'ClayPot', [0, 1.05, 0]);

  // 两个劈整原木坐桩 (下沉入土，适应倾斜)
  addCylinder(group, 0.26, 0.28, 0.7, 7, 'WoodLog', [-1.8, 0.15, 1.4], [0.06, 0, -0.05]);
  addCylinder(group, 0.25, 0.27, 0.7, 7, 'WoodLog', [1.7, 0.15, 1.5], [-0.05, 0, 0.06]);

  addSocket(group, 'socket_campfire', [0, 0, 0]);
  return group;
}

/* 2. 木材架 (yard_woodrack - 无 */
function buildYardWoodrack() {
  const group = new THREE.Group();

  // 左右两组“X”型交叉粗树干支撑架 (桩脚入土 -0
  for (const z of [-1.5, 1.5]) {
    // 交叉支杆 A
    addCylinder(group, 0.07, 0.09, 2.4, 6, 'WoodLog', [-0.65, 0.85, z], [0, 0, 0.6]);
    // 交叉支杆 B
    addCylinder(group, 0.07, 0.09, 2.4, 6, 'WoodLog', [0.65, 0.85, z], [0, 0, -0.6]);
    // 交叉中心捆扎绳
    addBox(group, 0.22, 0.22, 0.22, 'RopeFiber', [0, 0.95, z]);
  }

  // 架内三层整齐码放的建筑用粗原木与横梁
  const logTiers = [
    { y: 0.95, count: 5, r: 0.12 },
    { y: 1.18, count: 4, r: 0.11 },
    { y: 1.4, count: 3, r: 0.1 },
  ];
  for (const tier of logTiers) {
    const spacing = 0.25;
    const startX = -((tier.count - 1) * spacing) / 2;
    for (let i = 0; i < tier.count; i++) {
      const lx = startX + i * spacing;
      addCylinder(group, tier.r, tier.r, 3.4, 6, 'WoodLog', [lx, tier.y, 0], [Math.PI / 2, 0, 0]);
    }
  }

  // 木架前方置粗树桩砍木砧与散落劈柴 (下扎入土)
  addCylinder(group, 0.32, 0.36, 0.75, 7, 'WoodLog', [0, 0.15, 2.4]);
  // 嵌入树桩的黑灰石斧
  addBox(group, 0.25, 0.08, 0.15, 'StoneFlint', [0, 0.55, 2.4], [0.2, 0.3, 0]);
  addCylinder(group, 0.03, 0.03, 0.65, 4, 'WoodBranch', [0.1, 0.75, 2.4], [0.3, 0, 0.2]);

  // 散落劈柴
  addCylinder(group, 0.08, 0.09, 0.8, 5, 'WoodPlank', [-0.8, 0.08, 2.2], [0, 0.4, Math.PI / 2]);
  addCylinder(group, 0.08, 0.09, 0.8, 5, 'WoodPlank', [0.8, 0.08, 2.5], [0, -0.5, Math.PI / 2]);

  addSocket(group, 'socket_woodrack', [0, 0, 0]);
  return group;
}

/* 3. 晾晒架 (yard_dryingrack - */
function buildYardDryingrack() {
  const group = new THREE.Group();

  // 三根直立粗原木主立柱 (X: -2.0, 0, 2
  for (const x of [-2.0, 0.0, 2.0]) {
    addCylinder(group, 0.08, 0.1, 2.8, 6, 'WoodLog', [x, 1.1, 0]);
    // 侧向人字斜支撑木 (抗风)
    addCylinder(group, 0.04, 0.05, 1.8, 5, 'WoodBranch', [x, 0.65, 0.6], [-0.5, 0, 0]);
    addCylinder(group, 0.04, 0.05, 1.8, 5, 'WoodBranch', [x, 0.65, -0.6], [0.5, 0, 0]);
  }

  // 上下两道双跨晾架横木杆
  addCylinder(group, 0.06, 0.06, 4.8, 6, 'WoodBranch', [0, 2.2, 0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.05, 0.05, 4.8, 6, 'WoodBranch', [0, 1.3, 0], [0, 0, Math.PI / 2]);

  // 挂上晾晒作物：
  // 上杆：挂满大捆金黄谷穗与野果串
  const topHangs = [-1.5, -0.8, -0.2, 0.4, 1.1, 1.6];
  for (const hx of topHangs) {
    addCylinder(group, 0.012, 0.012, 0.3, 4, 'RopeFiber', [hx, 2.05, 0]);
    addCone(group, 0.14, 0.55, 5, 'DriedCrop', [hx, 1.7, 0], [Math.PI, 0, 0]);
  }

  // 下杆：挂绿叶干草药与串干瓜
  const botHangs = [-1.2, -0.5, 0.7, 1.4];
  for (const hx of botHangs) {
    addCylinder(group, 0.012, 0.012, 0.25, 4, 'RopeFiber', [hx, 1.18, 0]);
    addCone(group, 0.12, 0.45, 5, 'LeafDark', [hx, 0.9, 0], [Math.PI, 0, 0]);
  }

  // 架前地面置浅腿藤编晒谷垫 (晒豆/谷粒)
  addBox(group, 1.6, 0.08, 1.1, 'FabricCoarse', [0, 0.08, 1.6]);
  addBox(group, 1.3, 0.04, 0.8, 'CropGrain', [0, 0.13, 1.6]);

  addSocket(group, 'socket_dryingrack', [0, 0, 0]);
  return group;
}

/* 4. 石制工具台 (yard_stonework */
function buildYardStonework() {
  const group = new THREE.Group();

  // 中心巨型平顶玄武岩石砧台 (石基深埋入地下 -0.
  addCylinder(group, 0.95, 1.15, 1.15, 8, 'StoneBasalt', [0, 0.3, 0]);
  // 精磨平整台面
  addCylinder(group, 0.9, 0.95, 0.18, 8, 'StoneFlint', [0, 0.84, 0]);

  // 台面上陈设打磨农具石器与器具：
  // 1. 燧石锄头粗胚
  addBox(group, 0.32, 0.06, 0.18, 'StoneFlint', [0.15, 0.96, 0.1], [0, 0.25, 0]);
  // 2. 带凹槽的砂岩磨石
  addBox(group, 0.28, 0.08, 0.22, 'StoneRiver', [-0.28, 0.96, -0.15], [0, -0.3, 0]);
  // 3. 圆形敲击石锤
  addCylinder(group, 0.12, 0.13, 0.16, 6, 'StoneRiver', [0.32, 1.0, -0.22]);
  // 4. 石臼与研磨石棒 (研碎谷粒与植物种子)
  addCylinder(group, 0.22, 0.18, 0.22, 7, 'StoneBasalt', [-0.15, 1.0, 0.3]);
  addCylinder(group, 0.04, 0.04, 0.35, 5, 'StoneRiver', [-0.15, 1.15, 0.3], [0.3, 0, 0.2]);

  // 工具台旁堆放未加工原料河石与燧石块
  addCylinder(group, 0.3, 0.35, 0.35, 6, 'StoneRiver', [-1.4, 0.15, 0.8]);
  addCylinder(group, 0.25, 0.3, 0.3, 6, 'StoneBasalt', [-1.7, 0.12, 0.4]);

  // 工匠原木圆凳 (下扎深入地面 -0.25m)
  addCylinder(group, 0.28, 0.3, 0.7, 7, 'WoodLog', [0, 0.15, 1.5]);

  addSocket(group, 'socket_stonework', [0, 0, 0]);
  return group;
}

/* 5. 空菜圃 (yard_garden_empty */
function buildYardGardenEmpty() {
  const group = new THREE.Group();

  addClearingFoundation(group);

  // 4 条平行起垄耕作土垄台 (沿 Z 轴排列，垄高
  const ridgeZs = [-2.1, -0.7, 0.7, 2.1];
  for (const rz of ridgeZs) {
    // 翻松隆起的菜畦土
    addBox(group, 5.6, 0.18, 1.0, 'SoilTilled', [0, 0.09, rz]);
    // 垄沟深色湿泥
    addBox(group, 5.6, 0.04, 0.3, 'DirtMud', [0, 0.02, rz - 0.65]);
  }

  // 四角标界木桩 (细木枝深入土中)
  const cornerStakes = [
    [-3.0, 0.3, -3.0],
    [3.0, 0.3, -3.0],
    [-3.0, 0.3, 3.0],
    [3.0, 0.3, 3.0],
  ];
  for (const sp of cornerStakes) {
    addCylinder(group, 0.035, 0.04, 0.8, 5, 'WoodBranch', sp);
  }

  // 菜畦垄头置有原始点播打穴尖木棒与陶浇水瓮
  addCylinder(group, 0.025, 0.03, 1.4, 4, 'WoodBranch', [2.7, 0.45, 0.7], [0.3, 0, 0.2]);
  addCylinder(group, 0.28, 0.22, 0.55, 7, 'ClayPot', [2.6, 0.28, -0.7]);

  addSocket(group, 'socket_garden_empty', [0, 0, 0]);
  return group;
}

/* 6. 简易菜圃1：初生幼苗畦 (yard_gard */
function buildYardGardenSimple1() {
  const group = new THREE.Group();

  addClearingFoundation(group);

  // 4 条平行起垄耕作土垄台
  const ridgeZs = [-2.1, -0.7, 0.7, 2.1];
  for (const rz of ridgeZs) {
    addBox(group, 5.6, 0.18, 1.0, 'SoilTilled', [0, 0.09, rz]);
    addBox(group, 5.6, 0.04, 0.3, 'DirtMud', [0, 0.02, rz - 0.65]);

    // 在每条土垄上，成行点缀整齐出土的嫩绿双叶幼苗（使用
    const sproutXs = [-2.2, -1.4, -0.6, 0.2, 1.0, 1.8, 2.4];
    for (const sx of sproutXs) {
      const baseY = 0.18;
      // 嫩苗细茎
      addCylinder(group, 0.01, 0.01, 0.08, 4, 'LeafSprout', [sx, baseY + 0.04, rz]);
      // 第一片嫩叶（向东侧微翘）
      addPetalLeaf(group, [sx, baseY + 0.08, rz], 0, 0.14, 0.08, 'LeafSprout', { pitch: 0.35, cup: 0.3 });
      // 第二片嫩叶（向西侧对生微翘）
      addPetalLeaf(group, [sx, baseY + 0.08, rz], Math.PI, 0.14, 0.08, 'LeafSprout', { pitch: 0.35, cup: 0.3 });
    }
  }

  // 畦边小木插签与陶浇水瓮
  addBox(group, 0.06, 0.4, 0.02, 'WoodBranch', [-2.9, 0.2, 0.7], [0, 0, 0.1]);
  addCylinder(group, 0.26, 0.2, 0.5, 7, 'ClayPot', [2.5, 0.25, 2.1]);

  addSocket(group, 'socket_garden_simple_1', [0, 0, 0]);
  return group;
}

/* 7. 简易菜圃2：阔叶绿菜畦 (yard_gard */
function buildYardGardenSimple2() {
  const group = new THREE.Group();

  addClearingFoundation(group);

  // 4 条平行起垄耕作土垄台
  const ridgeZs = [-2.1, -0.7, 0.7, 2.1];
  for (const rz of ridgeZs) {
    addBox(group, 5.6, 0.18, 1.0, 'SoilTilled', [0, 0.09, rz]);
    addBox(group, 5.6, 0.04, 0.3, 'DirtMud', [0, 0.02, rz - 0.65]);

    // 每垄上种植蓬勃生长的阔叶菜团簇（青白菜/芥菜雏形）
    const plantXs = [-2.0, -1.0, 0.0, 1.0, 2.0];
    for (const px of plantXs) {
      const baseY = 0.18;
      // 菜心矮茎
      addCylinder(group, 0.03, 0.04, 0.08, 5, 'LeafDark', [px, baseY + 0.04, rz]);

      // 围绕中心呈辐射状开展的 5 片大叶瓣（严格采用统一
      for (let i = 0; i < 5; i++) {
        const bearing = (i / 5) * Math.PI * 2 + (px % 2) * 0.2;
        const mat = i % 2 === 0 ? 'LeafFoliage' : 'LeafDark';
        addPetalLeaf(group, [px, baseY + 0.06, rz], bearing, 0.32, 0.2, mat, {
          pitch: 0.25 + (i % 2) * 0.08,
          cup: 0.38,
        });
      }
      // 菜心嫩直内叶
      addPetalLeaf(group, [px, baseY + 0.08, rz], 0.8, 0.2, 0.12, 'LeafSprout', { pitch: 0.65, cup: 0.4 });
      addPetalLeaf(group, [px, baseY + 0.08, rz], -2.2, 0.2, 0.12, 'LeafSprout', { pitch: 0.65, cup: 0.4 });
    }
  }

  // 菜畦角边竹签标与收菜编筐
  addCylinder(group, 0.35, 0.3, 0.35, 6, 'RopeFiber', [2.5, 0.18, -2.1]);

  addSocket(group, 'socket_garden_simple_2', [0, 0, 0]);
  return group;
}

/* 8. 简易菜圃3：搭架瓜豆攀爬畦 (yard_ga */
function buildYardGardenSimple3() {
  const group = new THREE.Group();

  addClearingFoundation(group);

  // 3 条宽耕作土垄台 (Z: -1.8, 0, 1.
  const ridgeZs = [-1.8, 0.0, 1.8];
  for (const rz of ridgeZs) {
    addBox(group, 5.6, 0.2, 1.2, 'SoilTilled', [0, 0.1, rz]);
    addBox(group, 5.6, 0.04, 0.35, 'DirtMud', [0, 0.02, rz - 0.75]);

    // 每垄上架设 3 组“人”字型树枝攀爬豆架 (X:
    for (const sx of [-1.6, 0.0, 1.6]) {
      // 人字两枝斜撑 (高约 1.8m)
      addCylinder(group, 0.03, 0.04, 2.0, 4, 'WoodBranch', [sx, 0.9, rz - 0.4], [0.35, 0, 0]);
      addCylinder(group, 0.03, 0.04, 2.0, 4, 'WoodBranch', [sx, 0.9, rz + 0.4], [-0.35, 0, 0]);
      // 顶端绑绳
      addBox(group, 0.1, 0.1, 0.1, 'RopeFiber', [sx, 1.7, rz]);
    }
    // 连接 3 组架子的顶部长横木
    addCylinder(group, 0.03, 0.03, 4.4, 4, 'WoodBranch', [0, 1.7, rz], [0, 0, Math.PI / 2]);

    // 沿支架攀爬的绿叶藤蔓与垂挂瓜果（使用统一 bent
    for (const sx of [-1.6, 0.0, 1.6]) {
      // 向上攀附的弯曲阔叶
      addBentLeaf(group, [sx, 0.5, rz - 0.2], 0.4, 0.35, 0.18, 0.1, 0.05, 'LeafFoliage');
      addBentLeaf(group, [sx, 1.0, rz + 0.1], -0.6, 0.32, 0.16, 0.08, 0.04, 'LeafDark');
      addBentLeaf(group, [sx, 1.4, rz], 1.2, 0.3, 0.15, 0.08, 0.04, 'LeafFoliage');

      // 垂挂的成熟小红果/黄南瓜
      addCylinder(group, 0.01, 0.01, 0.2, 4, 'LeafDark', [sx + 0.1, 1.3, rz]);
      addCone(group, 0.1, 0.24, 6, 'VegYellow', [sx + 0.1, 1.1, rz]);
      if (sx === 0) {
        addCone(group, 0.09, 0.22, 6, 'VegRed', [sx - 0.1, 0.9, rz]);
      }
    }
  }

  // 畦边放刚摘下装有瓜果的藤编菜篮
  addCylinder(group, 0.35, 0.28, 0.35, 7, 'RopeFiber', [-2.5, 0.18, 1.8]);
  addCone(group, 0.1, 0.18, 5, 'VegYellow', [-2.5, 0.38, 1.8]);
  addCone(group, 0.08, 0.16, 5, 'VegRed', [-2.35, 0.36, 1.8]);

  addSocket(group, 'socket_garden_simple_3', [0, 0, 0]);
  return group;
}

// 8. 门单位构建器 (木板门、织物装饰的木板门、叶

/* 1. 木板门 (door_woodplank - */
function buildDoorWoodplank() {
  const group = new THREE.Group();

  // 粗原木门柱与门楣横梁 (柱脚扎入土中 -0.25m
  addCylinder(group, 0.11, 0.13, 2.45, 6, 'WoodLog', [-1.0, 0.98, 0]);
  addCylinder(group, 0.11, 0.13, 2.45, 6, 'WoodLog', [1.0, 0.98, 0]);
  addCylinder(group, 0.11, 0.11, 2.3, 6, 'WoodLog', [0, 2.15, 0], [0, 0, Math.PI / 2]);

  // 厚木板双开门扇 (微开透光)
  // 左门叶
  addBox(group, 0.9, 1.95, 0.11, 'WoodPlank', [-0.48, 1.05, 0.03], [0, 0.06, 0]);
  // 右门叶
  addBox(group, 0.9, 1.95, 0.11, 'WoodPlank', [0.48, 1.05, -0.03], [0, -0.06, 0]);

  // 上下两道木加固横条
  addBox(group, 1.85, 0.12, 0.15, 'WoodBranch', [0, 0.5, 0]);
  addBox(group, 1.85, 0.12, 0.15, 'WoodBranch', [0, 1.6, 0]);

  // 皮绳拉环与原木转轴套
  addBox(group, 0.08, 0.18, 0.12, 'HideLeather', [-0.16, 1.05, 0.09]);
  addBox(group, 0.08, 0.18, 0.12, 'HideLeather', [0.16, 1.05, 0.09]);

  return group;
}

/* 2. 织物装饰的木板门 (door_woodpla */
function buildDoorWoodplankFabric() {
  // 继承实木木板门基础结构
  const group = buildDoorWoodplank();

  // 门楣悬挂粗织亚麻布与蓝草染土布垂帘 (挂在木门楣下
  // 上部靛蓝门檐布帘
  addBox(group, 1.9, 0.35, 0.03, 'FabricDyeBlue', [0, 2.05, 0.12]);
  // 粗亚麻布流苏飘带（门两侧垂挂）
  addBox(group, 0.22, 0.9, 0.02, 'FabricCoarse', [-0.85, 1.5, 0.13], [0.05, 0, 0.08]);
  addBox(group, 0.22, 0.9, 0.02, 'FabricCoarse', [0.85, 1.5, 0.13], [0.05, 0, -0.08]);

  // 门扇中间系绑的斜跨染布饰带
  addBox(group, 0.12, 1.4, 0.02, 'FabricDyeBlue', [-0.45, 1.05, 0.1], [0, 0, 0.25]);
  addBox(group, 0.12, 1.4, 0.02, 'FabricCoarse', [0.45, 1.05, 0.1], [0, 0, -0.25]);

  return group;
}

/* 3. 叶片装饰的木板门 (door_woodpla */
function buildDoorWoodplankLeaves() {
  // 继承实木木板门基础结构
  const group = buildDoorWoodplank();

  // 门楣横梁上拱装一圈茂密的低多边形编织绿叶桂冠/植物
  // 沿圆弧密集排布统一 petal 单位
  const leafCount = 9;
  for (let i = 0; i < leafCount; i++) {
    const angle = ((i - (leafCount - 1) / 2) / (leafCount - 1)) * 1.8;
    const lx = Math.sin(angle) * 0.9;
    const ly = 2.2 + Math.cos(angle) * 0.22;
    const lz = 0.14;
    const mat = i % 2 === 0 ? 'LeafFoliage' : 'LeafDark';

    // 采用统一 petal 几何单位构建门头花叶
    addPetalLeaf(group, [lx, ly, lz], angle, 0.32, 0.18, mat, {
      pitch: 0.25,
      cup: 0.35,
    });
  }

  // 左右立柱悬挂垂瀑式青翠藤蔓与弯曲叶片 (bentL
  // 左门柱垂蔓
  addBentLeaf(group, [-0.95, 2.1, 0.12], Math.PI / 2 + 0.2, 0.45, 0.2, -0.25, 0.2, 'LeafFoliage');
  addBentLeaf(group, [-0.98, 1.6, 0.12], Math.PI / 2 + 0.15, 0.42, 0.18, -0.22, 0.18, 'LeafDark');
  addBentLeaf(group, [-0.95, 1.15, 0.12], Math.PI / 2 + 0.3, 0.38, 0.16, -0.2, 0.15, 'LeafSprout');

  // 右门柱垂蔓
  addBentLeaf(group, [0.95, 2.1, 0.12], Math.PI / 2 - 0.2, 0.45, 0.2, -0.25, 0.2, 'LeafFoliage');
  addBentLeaf(group, [0.98, 1.6, 0.12], Math.PI / 2 - 0.15, 0.42, 0.18, -0.22, 0.18, 'LeafDark');
  addBentLeaf(group, [0.95, 1.15, 0.12], Math.PI / 2 - 0.3, 0.38, 0.16, -0.2, 0.15, 'LeafSprout');

  // 门扇门环处绑扎迎祥嫩叶花束
  addPetalLeaf(group, [-0.16, 1.15, 0.12], -0.6, 0.22, 0.12, 'LeafSprout', { pitch: 0.4, cup: 0.3 });
  addPetalLeaf(group, [0.16, 1.15, 0.12], 0.6, 0.22, 0.12, 'LeafSprout', { pitch: 0.4, cup: 0.3 });

  return group;
}

// 9. 组合模型装配器 (16x16 营地四合一，无
function assembleCompoundCamp(config, registry) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const slotCoords = {
    TL: { offsetX: -4, offsetZ: -4 },
    TR: { offsetX: 4, offsetZ: -4 },
    BL: { offsetX: -4, offsetZ: 4 },
    BR: { offsetX: 4, offsetZ: 4 },
  };

  for (const [slotId, modelId] of Object.entries(config.slots)) {
    const coord = slotCoords[slotId];
    const unitDef = registry[modelId];
    if (!unitDef) continue;

    const cloneMesh = unitDef.mesh.clone(true);
    cloneMesh.position.set(coord.offsetX, 0, coord.offsetZ);
    cloneMesh.name = `${slotId}_${modelId}`;
    compound.add(cloneMesh);
  }

  // 门放置
  if (config.door) {
    const doorDef = registry[config.door.modelId];
    if (doorDef) {
      const doorMesh = doorDef.mesh.clone(true);
      doorMesh.position.set(...config.door.position);
      doorMesh.rotation.y = config.door.rotationY || 0;
      doorMesh.name = `compound_door_${config.door.modelId}`;
      compound.add(doorMesh);
    }
  }

  return compound;
}

// 10. 统计与导出管道
function computeMeshStats(object3d) {
  let triangles = 0;
  let vertices = 0;
  const bbox = new THREE.Box3().setFromObject(object3d);

  object3d.traverse((child) => {
    if (child.isMesh && child.geometry) {
      const geom = child.geometry;
      if (geom.index) {
        triangles += geom.index.count / 3;
      } else if (geom.attributes.position) {
        triangles += geom.attributes.position.count / 3;
      }
      if (geom.attributes.position) {
        vertices += geom.attributes.position.count;
      }
    }
  });

  const size = new THREE.Vector3();
  bbox.getSize(size);

  return {
    vertices: Math.round(vertices),
    triangles: Math.round(triangles),
    bounds: {
      min: [parseFloat(bbox.min.x.toFixed(2)), parseFloat(bbox.min.y.toFixed(2)), parseFloat(bbox.min.z.toFixed(2))],
      max: [parseFloat(bbox.max.x.toFixed(2)), parseFloat(bbox.max.y.toFixed(2)), parseFloat(bbox.max.z.toFixed(2))],
      size: [parseFloat(size.x.toFixed(2)), parseFloat(size.y.toFixed(2)), parseFloat(size.z.toFixed(2))],
    },
  };
}

async function exportGlb(object3d, outFilePath) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      object3d,
      (gltf) => {
        const buffer = Buffer.from(gltf);
        writeFile(outFilePath, buffer).then(resolve).catch(reject);
      },
      (error) => reject(error),
      { binary: true, embedImages: true }
    );
  });
}

function generateMtlContent() {
  let lines = ['# Wavefront MTL file for Primitive Cultivator Camp Low Poly (house_0003)', ''];
  for (const [name, def] of Object.entries(MAT_DEFS)) {
    const c = new THREE.Color(def.color);
    lines.push(`newmtl ${name}`);
    lines.push(`  Ns ${(1 - def.roughness) * 100}`);
    lines.push(`  Ka 0.200000 0.200000 0.200000`);
    lines.push(`  Kd ${c.r.toFixed(6)} ${c.g.toFixed(6)} ${c.b.toFixed(6)}`);
    lines.push(`  Ks 0.100000 0.100000 0.100000`);
    lines.push(`  Ni 1.000000`);
    lines.push(`  d 1.000000`);
    lines.push(`  illum 2`);
    lines.push('');
  }
  return lines.join('\n');
}

async function exportObjWithMtl(object3d, outObjPath, mtlFileName) {
  const exporter = new OBJExporter();
  let objResult = exporter.parse(object3d);
  objResult = `mtllib ${mtlFileName}\n` + objResult;
  await writeFile(outObjPath, objResult, 'utf8');
}

// 11. 主执行流程
// 10. 模型注册表与主执行流程
export function createRegistry() {
  const registry = {
    // 5 种外侧装饰不同的木屋
    room_hut_grain: {
      mesh: buildHutGrain(),
      nameZh: '谷穗悬挂木屋',
      type: 'room',
      size: [8, 8],
    },
    room_hut_tools: {
      mesh: buildHutTools(),
      nameZh: '农具木架木屋',
      type: 'room',
      size: [8, 8],
    },
    room_hut_gourds: {
      mesh: buildHutGourds(),
      nameZh: '葫芦陶罐木屋',
      type: 'room',
      size: [8, 8],
    },
    room_hut_woven: {
      mesh: buildHutWoven(),
      nameZh: '编织草席木屋',
      type: 'room',
      size: [8, 8],
    },
    room_hut_firewood: {
      mesh: buildHutFirewood(),
      nameZh: '柴火堆垛木屋',
      type: 'room',
      size: [8, 8],
    },

    // 8 种院单位 (完全无围栏，起伏地势适配)
    yard_campfire: {
      mesh: buildYardCampfire(),
      nameZh: '篝火堆',
      type: 'yard',
      size: [8, 8],
    },
    yard_woodrack: {
      mesh: buildYardWoodrack(),
      nameZh: '木材架',
      type: 'yard',
      size: [8, 8],
    },
    yard_dryingrack: {
      mesh: buildYardDryingrack(),
      nameZh: '晾晒架',
      type: 'yard',
      size: [8, 8],
    },
    yard_stonework: {
      mesh: buildYardStonework(),
      nameZh: '石制工具台',
      type: 'yard',
      size: [8, 8],
    },
    yard_garden_empty: {
      mesh: buildYardGardenEmpty(),
      nameZh: '空菜圃',
      type: 'yard',
      size: [8, 8],
    },
    yard_garden_simple_1: {
      mesh: buildYardGardenSimple1(),
      nameZh: '简易菜圃1(幼苗)',
      type: 'yard',
      size: [8, 8],
    },
    yard_garden_simple_2: {
      mesh: buildYardGardenSimple2(),
      nameZh: '简易菜圃2(阔叶菜)',
      type: 'yard',
      size: [8, 8],
    },
    yard_garden_simple_3: {
      mesh: buildYardGardenSimple3(),
      nameZh: '简易菜圃3(搭架瓜豆)',
      type: 'yard',
      size: [8, 8],
    },

    // 3 种门
    door_woodplank: {
      mesh: buildDoorWoodplank(),
      nameZh: '木板门',
      type: 'door',
      size: [2.2, 2.2, 0.2],
    },
    door_woodplank_fabric: {
      mesh: buildDoorWoodplankFabric(),
      nameZh: '织物装饰的木板门',
      type: 'door',
      size: [2.2, 2.2, 0.2],
    },
    door_woodplank_leaves: {
      mesh: buildDoorWoodplankLeaves(),
      nameZh: '叶片装饰的木板门',
      type: 'door',
      size: [2.2, 2.2, 0.2],
    },
  };

  return registry;
}

async function main() {
  console.log('\n=== house_0003 原始耕作者营地 Low Poly 模型套件 (纯代码真源规范) ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(HOUSE_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_0003',
      name: '原始耕作者营地 Low Poly 组合模型套件 (house_0003)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在统计单体单元元数据 ---');
  for (const [id, def] of Object.entries(registry)) {
    const stats = computeMeshStats(def.mesh);
    if (shouldExportGlb) {
      const glbPath = path.resolve(glbDir, `${id}.glb`);
      await exportGlb(def.mesh, glbPath);
    }

    manifest.units[id] = {
      id,
      nameZh: def.nameZh,
      type: def.type,
      size: def.size,
      stats,
      files: {
        glb: `models/glb/${id}.glb`,
      },
    };

    console.log(
      `[OK] ${id.padEnd(24)} | ${def.nameZh.padEnd(14)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`
    );
  }

  // 写入更新后的 manifest.json
  const manifestPath = path.resolve(HOUSE_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已更新: ${path.relative(HOUSE_DIR, manifestPath)}`);

  console.log('\n=== house_0003 原始耕作者营地单体构建与元数据更新完毕！ ===\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
