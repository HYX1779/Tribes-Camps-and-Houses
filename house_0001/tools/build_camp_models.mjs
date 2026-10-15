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

console.log(`[house_0001] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (Low Poly 原始部落大地色
const MAT_DEFS = {
  // 垦平地面（用户指定：0.3m深灰褐色垦平地面及泥土
  DirtClearing: { color: 0x4A3B2C, roughness: 0.98, metalness: 0.02, desc: '深灰褐色垦平地面及泥土' },
  DirtMud: { color: 0x3D2E20, roughness: 0.9, metalness: 0.05, desc: '踩踏泥泞土' },
  
  // 茅草与枯草体系
  ThatchMain: { color: 0xD2A153, roughness: 0.92, metalness: 0.0, desc: '金黄野山茅草' },
  ThatchDark: { color: 0x9E722C, roughness: 0.95, metalness: 0.0, desc: '老陈茅草/草檐' },
  ThatchRidge: { color: 0x7E5820, roughness: 0.95, metalness: 0.0, desc: '压顶茅草脊' },
  StrawBed: { color: 0xE0BE6E, roughness: 0.9, metalness: 0.0, desc: '松散乱草铺垫' },
  
  // 原木树干与树枝体系
  WoodRough: { color: 0x5C4028, roughness: 0.86, metalness: 0.08, desc: '粗皮原木树干/大树叉' },
  WoodBranch: { color: 0x7B5838, roughness: 0.82, metalness: 0.05, desc: '支架细木/斜撑树枝' },
  WoodPlank: { color: 0x6E4D30, roughness: 0.84, metalness: 0.06, desc: '厚重粗木板' },
  WoodCharred: { color: 0x24201E, roughness: 0.95, metalness: 0.05, desc: '焦炭烤黑原木' },
  
  // 石材与矿物体系
  StoneBasalt: { color: 0x616668, roughness: 0.9, metalness: 0.04, desc: '粗面玄武岩/石砧台' },
  StoneRiver: { color: 0x7A7E78, roughness: 0.85, metalness: 0.05, desc: '河卵石/篝火石圈' },
  StoneFlint: { color: 0x3F4245, roughness: 0.72, metalness: 0.12, desc: '黑灰燧石刃/磨石' },
  
  // 兽皮、骨骼与纤维体系
  BoneIvory: { color: 0xE6DDCA, roughness: 0.65, metalness: 0.04, desc: '雄鹿角/兽骨/肋骨' },
  HideLeather: { color: 0x8C5230, roughness: 0.88, metalness: 0.02, desc: '熟制风干红棕兽皮' },
  HideFur: { color: 0xBA996E, roughness: 0.9, metalness: 0.0, desc: '浅棕野兽毛皮' },
  RopeFiber: { color: 0xAA8B55, roughness: 0.9, metalness: 0.0, desc: '藤蔓麻绳捆扎' },
  
  // 火焰与余烬
  FlameOrange: { color: 0xF39C12, roughness: 0.3, metalness: 0.0, emissive: 0xE67E22, desc: '炽热橙黄明火' },
  EmberRed: { color: 0xC0392B, roughness: 0.5, metalness: 0.0, emissive: 0x962D22, desc: '暗红余烬' },
  
  // 原始食物与草药
  DriedMeat: { color: 0x8E3B2F, roughness: 0.78, metalness: 0.0, desc: '风干生肉条' },
  DriedFish: { color: 0x9E8B75, roughness: 0.8, metalness: 0.0, desc: '晾晒鱼干' },
  DriedHerb: { color: 0x5B6D3B, roughness: 0.85, metalness: 0.0, desc: '灰绿干草药束' },
  WildBerry: { color: 0xB83226, roughness: 0.6, metalness: 0.0, desc: '野山红果串' },
  
  // 部落彩绘与器物
  TotemRed: { color: 0x9E2A2B, roughness: 0.85, metalness: 0.0, desc: '红赭石矿物颜料' },
  TotemYellow: { color: 0xD4AC0D, roughness: 0.85, metalness: 0.0, desc: '黄土矿物颜料' },
  ClayPot: { color: 0x8C543B, roughness: 0.85, metalness: 0.05, desc: '粗陶火盆/陶钵' },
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
    mat.emissiveIntensity = 0.8;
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

function addCylinderBetween(group, p1, p2, rBot, rTop, segs, matName) {
  const v1 = new THREE.Vector3(...p1);
  const v2 = new THREE.Vector3(...p2);
  const dir = new THREE.Vector3().subVectors(v2, v1);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
  const geom = new THREE.CylinderGeometry(rTop, rBot, len, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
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

// 3. 茅草屋底座：0.3m 深灰褐色垦平地面（及泥
function addHutClearingGround(group) {
  // Y 范围: -0.30 ~ 0.00，厚度 0.3
  // 主地台: 7.8 x 0.3 x 7.8
  addBox(group, 7.8, 0.30, 7.8, 'DirtClearing', [0, -0.15, 0]);
  
  // 周围略带自然起伏倒角的泥土收边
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

// 4. 原始茅草屋主体通用构建器
function buildPrimitiveHutBase(doorOpenAngle = 0) {
  const group = new THREE.Group();
  
  // 1. 0.3m 深灰褐色垦平地面
  addHutClearingGround(group);

  // 2. 粗原木支撑主骨架（四根倾斜大树叉柱，柱底深扎
  // 顶端汇聚在 Y: 3.8
  const pillarDefs = [
    { pos: [-2.6, 1.8, -2.6], rot: [0.18, 0, -0.18] },
    { pos: [2.6, 1.8, -2.6], rot: [0.18, 0, 0.18] },
    { pos: [-2.6, 1.8, 2.6], rot: [-0.18, 0, -0.18] },
    { pos: [2.6, 1.8, 2.6], rot: [-0.18, 0, 0.18] },
  ];
  for (const p of pillarDefs) {
    addCylinder(group, 0.14, 0.18, 4.3, 7, 'WoodRough', p.pos, p.rot);
  }

  // 3. 顶部十字原木梁与捆扎藤蔓
  addCylinder(group, 0.12, 0.12, 5.4, 6, 'WoodRough', [0, 3.75, 0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.11, 0.11, 5.4, 6, 'WoodRough', [0, 3.85, 0], [Math.PI / 2, 0, 0]);
  // 顶端藤蔓绳球
  addBox(group, 0.45, 0.35, 0.45, 'RopeFiber', [0, 3.8, 0]);

  // 4. 原始茅草屋顶披覆（三层金黄与老茅草，多棱倾角
  // 下层大茅草锥披棚
  addCone(group, 3.85, 2.8, 10, 'ThatchMain', [0, 1.5, 0]);
  // 中层厚茅草披棚
  addCone(group, 3.1, 2.4, 9, 'ThatchDark', [0, 2.3, 0]);
  // 顶层茅草冠
  addCone(group, 2.0, 1.9, 8, 'ThatchRidge', [0, 3.1, 0]);

  // 5. 参差不齐的草檐下摆（Low Poly 错落草
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    if (Math.abs(a - Math.PI / 2) < 0.35) continue; // 避开正面门洞
    const ex = Math.cos(a) * 3.4;
    const ez = Math.sin(a) * 3.4;
    addBox(group, 0.7, 0.4, 0.2, 'ThatchDark', [ex, 0.35, ez], [0.2, -a, 0]);
  }

  // 6. 朝南正面门洞 (Z: 2.8 ~ 3.3,
  // 两侧粗原木门立柱
  addCylinder(group, 0.13, 0.15, 2.5, 7, 'WoodRough', [-1.05, 1.05, 3.1], [0, 0, 0.05]);
  addCylinder(group, 0.13, 0.15, 2.5, 7, 'WoodRough', [1.05, 1.05, 3.1], [0, 0, -0.05]);
  // 门楣粗横木
  addCylinder(group, 0.12, 0.12, 2.5, 6, 'WoodRough', [0, 2.25, 3.1], [0, 0, Math.PI / 2]);
  // 藤蔓捆扎绑节点
  addBox(group, 0.28, 0.28, 0.28, 'RopeFiber', [-1.05, 2.25, 3.1]);
  addBox(group, 0.28, 0.28, 0.28, 'RopeFiber', [1.05, 2.25, 3.1]);

  // 内部阻光阴影板（阻隔视线穿透）
  addBox(group, 1.9, 2.1, 0.15, 'InteriorDark', [0, 1.05, 2.8]);

  // 7. 门挂点接口 (socket_door)
  addSocket(group, 'socket_door', [0, 0, 3.1], [0, 0, 0]);

  return group;
}

// 5. 屋单位 1~5 具体实现

/* 1. 鹿角/骨饰茅草屋 (house_0001_r */
function buildHutAntler() {
  const group = buildPrimitiveHutBase();
  
  // 门楣正上方横绑巨型鹿角与骨饰基座
  // 鹿角底座横木（严密贴合门楣原木横梁 Y: 2.25
  addBox(group, 0.95, 0.12, 0.15, 'WoodBranch', [0, 2.39, 3.14]);
  // 麻绳捆扎固件（两端捆绑在门楣梁上）
  addBox(group, 0.14, 0.15, 0.17, 'RopeFiber', [-0.32, 2.39, 3.14]);
  addBox(group, 0.14, 0.15, 0.17, 'RopeFiber', [0.32, 2.39, 3.14]);
  // 中央兽首骨板底座（承托左右鹿角生根点）
  addBox(group, 0.22, 0.16, 0.16, 'BoneIvory', [0, 2.47, 3.17]);
  addCone(group, 0.08, 0.16, 5, 'BoneIvory', [0, 2.56, 3.19], [0.2, 0, 0]);

  // 左右雄鹿角主梁与分叉（点对点连续柱体连接，100%
  for (const s of [-1, 1]) {
    const p0 = [s * 0.10, 2.48, 3.17];        // 鹿角根部（深植骨板）
    const p1 = [s * 0.38, 2.82, 3.21];        // 第一主分叉点
    const p2 = [s * 0.65, 3.16, 3.22];        // 第二主分叉点
    const browTine = [s * 0.52, 3.08, 3.32];  // 眉枝（前扬尖刺）
    const trezTine = [s * 0.45, 3.46, 3.24];  // 内挺枝（向上微向内）
    const outerTine = [s * 0.88, 3.36, 3.20]; // 外挺枝（向外展开）
    const crownTip = [s * 0.72, 3.52, 3.18];  // 主角尖冠

    // 主干基段与中段
    addCylinderBetween(group, p0, p1, 0.065, 0.052, 5, 'BoneIvory');
    addCylinderBetween(group, p1, browTine, 0.038, 0.018, 4, 'BoneIvory');
    addCylinderBetween(group, p1, p2, 0.052, 0.040, 5, 'BoneIvory');
    // 冠部分叉
    addCylinderBetween(group, p2, trezTine, 0.032, 0.015, 4, 'BoneIvory');
    addCylinderBetween(group, p2, outerTine, 0.030, 0.015, 4, 'BoneIvory');
    addCylinderBetween(group, p2, crownTip, 0.040, 0.020, 4, 'BoneIvory');
  }

  // 门左侧吊挂兽肋骨串
  for (let i = 0; i < 4; i++) {
    const y = 2.0 - i * 0.32;
    addCylinder(group, 0.025, 0.035, 0.5, 4, 'BoneIvory', [-1.4, y, 3.0], [0, 0, 0.6 + i * 0.1]);
  }
  // 吊绳
  addCylinder(group, 0.015, 0.015, 1.4, 4, 'RopeFiber', [-1.4, 1.6, 3.0]);

  // 门右侧斜插兽骨猎矛与兽皮小风幡（组合装配为一个完整
  const spearGroup = new THREE.Group();
  spearGroup.name = 'spear_hunting';
  // 矛杆
  addCylinder(spearGroup, 0.03, 0.04, 2.5, 5, 'WoodRough', [0, 1.25, 0]);
  // 骨质矛头
  addCone(spearGroup, 0.075, 0.40, 4, 'BoneIvory', [0, 2.68, 0]);
  // 矛头结合处麻绳捆扎
  addCylinder(spearGroup, 0.046, 0.046, 0.14, 6, 'RopeFiber', [0, 2.46, 0]);
  // 悬挂风干兽皮小风幡
  addBox(spearGroup, 0.28, 0.40, 0.02, 'HideLeather', [0.16, 2.18, 0], [0, 0.25, -0.15]);
  // 风幡挂绳环
  addCylinder(spearGroup, 0.038, 0.038, 0.05, 5, 'RopeFiber', [0, 2.32, 0]);
  addCylinder(spearGroup, 0.038, 0.038, 0.05, 5, 'RopeFiber', [0, 2.05, 0]);

  // 猎矛整体定位：矛底扎入泥地 (Y: -0.15)，
  spearGroup.position.set(1.42, -0.15, 3.20);
  spearGroup.rotation.set(-0.10, 0.06, -0.14);
  group.add(spearGroup);

  return group;
}

/* 2. 图腾木雕茅草屋 (room_hut_tote */
function buildHutTotem() {
  const group = buildPrimitiveHutBase();

  // 门洞右侧前方立粗大原木图腾柱 (高 3.2m，底部
  const tx = 1.6, tz = 3.3;
  // 图腾主干
  addCylinder(group, 0.24, 0.28, 3.4, 8, 'WoodRough', [tx, 1.5, tz]);
  // 三道红色矿物彩绘环
  addCylinder(group, 0.29, 0.29, 0.2, 8, 'TotemRed', [tx, 0.9, tz]);
  addCylinder(group, 0.28, 0.28, 0.2, 8, 'TotemRed', [tx, 1.8, tz]);
  addCylinder(group, 0.27, 0.27, 0.25, 8, 'TotemRed', [tx, 2.7, tz]);
  // 图腾原始面具凸起特征 (凸出眼鼻木块)
  addBox(group, 0.4, 0.12, 0.15, 'TotemYellow', [tx, 2.8, tz + 0.22]);
  addBox(group, 0.12, 0.25, 0.18, 'TotemRed', [tx, 2.65, tz + 0.24]);
  addBox(group, 0.35, 0.1, 0.15, 'WoodCharred', [tx, 2.48, tz + 0.22]);
  // 柱顶三根斜插羽毛 (Low Poly 彩色片)
  addBox(group, 0.08, 0.6, 0.02, 'BoneIvory', [tx, 3.35, tz], [0.2, 0, -0.3]);
  addBox(group, 0.08, 0.65, 0.02, 'TotemRed', [tx, 3.4, tz], [0, 0, 0]);
  addBox(group, 0.08, 0.6, 0.02, 'TotemYellow', [tx, 3.35, tz], [-0.2, 0, 0.3]);

  // 门楣处垂挂图腾彩绘红幡与羽毛骨符流苏（紧密系于门楣
  // 门楣麻绳捆扎套环
  addBox(group, 0.16, 0.28, 0.28, 'RopeFiber', [0.05, 2.25, 3.1]);
  addBox(group, 0.16, 0.28, 0.28, 'RopeFiber', [-0.15, 2.25, 3.1]);
  // 骨质挂环
  addCylinder(group, 0.03, 0.03, 0.08, 6, 'BoneIvory', [0.05, 2.22, 3.23], [Math.PI / 2, 0, 0]);
  addCylinder(group, 0.03, 0.03, 0.08, 6, 'BoneIvory', [-0.15, 2.22, 3.23], [Math.PI / 2, 0, 0]);
  // 门楣垂挂图腾红色彩幡（从门楣横梁向下垂挂）
  addBox(group, 0.18, 0.6, 0.03, 'TotemRed', [0.05, 1.88, 3.23], [0.08, 0, 0.06]);
  // 门楣垂挂骨白羽毛骨饰流苏
  addBox(group, 0.14, 0.5, 0.03, 'BoneIvory', [-0.15, 1.93, 3.22], [0.08, 0, -0.06]);

  return group;
}

/* 3. 兽皮风干茅草屋 (room_hut_pelt */
function buildHutPelts() {
  const group = buildPrimitiveHutBase();

  // 茅草屋东侧外壁披挂大块斑驳熟兽皮
  addBox(group, 0.04, 1.6, 1.8, 'HideLeather', [3.1, 1.6, -0.2], [0, 0, -0.35]);
  // 兽皮上的骨质固定钉
  addBox(group, 0.08, 0.08, 0.08, 'BoneIvory', [3.15, 2.3, 0.6]);
  addBox(group, 0.08, 0.08, 0.08, 'BoneIvory', [3.15, 2.3, -0.9]);

  // 茅草屋西侧外壁披挂浅色野兽毛皮
  addBox(group, 0.04, 1.4, 1.6, 'HideFur', [-3.1, 1.7, -0.1], [0, 0, 0.35]);

  // 门侧立一副“人”字型天然晾皮木支架
  // 两根斜支撑杆
  addCylinder(group, 0.05, 0.06, 2.2, 5, 'WoodRough', [-1.8, 1.0, 3.3], [0, 0, 0.25]);
  addCylinder(group, 0.05, 0.06, 2.2, 5, 'WoodRough', [-2.6, 1.0, 3.3], [0, 0, -0.25]);
  // 上下横木
  addCylinder(group, 0.04, 0.04, 1.4, 5, 'WoodBranch', [-2.2, 1.7, 3.3], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.04, 0.04, 1.4, 5, 'WoodBranch', [-2.2, 0.4, 3.3], [0, 0, Math.PI / 2]);
  // 紧绷在架上的生兽皮
  addBox(group, 0.9, 1.1, 0.03, 'HideLeather', [-2.2, 1.05, 3.3]);
  // 四角绑绳
  addBox(group, 0.1, 0.1, 0.05, 'RopeFiber', [-2.6, 1.6, 3.3]);
  addBox(group, 0.1, 0.1, 0.05, 'RopeFiber', [-1.8, 1.6, 3.3]);

  // 旁边一捆收拢的毛皮卷
  addCylinder(group, 0.2, 0.2, 0.8, 6, 'HideFur', [-2.3, 0.15, 2.6], [0, 0.3, Math.PI / 2]);

  return group;
}

/* 4. 草药挂束茅草屋 (room_hut_herb */
function buildHutHerbs() {
  const group = buildPrimitiveHutBase();

  // 门楣外挑出横木晾枝
  addCylinder(group, 0.05, 0.06, 2.8, 5, 'WoodBranch', [0, 2.45, 3.4], [0, 0, Math.PI / 2]);
  // 悬挂 5 串干燥草药束、野红果串与大蒜野葱
  const hangList = [
    { x: -1.0, mat: 'DriedHerb', h: 0.55 },
    { x: -0.5, mat: 'WildBerry', h: 0.45 },
    { x: 0.0, mat: 'DriedHerb', h: 0.6 },
    { x: 0.5, mat: 'WildBerry', h: 0.5 },
    { x: 1.0, mat: 'DriedHerb', h: 0.55 },
  ];
  for (const item of hangList) {
    // 吊绳
    addCylinder(group, 0.01, 0.01, 0.25, 4, 'RopeFiber', [item.x, 2.3, 3.4]);
    // 草药/果实簇
    addBox(group, 0.18, item.h, 0.18, item.mat, [item.x, 2.3 - item.h / 2 - 0.1, 3.4]);
  }

  // 门侧立双层晾药粗木席 (摊晒药草)
  addCylinder(group, 0.04, 0.05, 1.3, 5, 'WoodBranch', [2.0, 0.55, 3.2], [0, 0, 0]);
  addCylinder(group, 0.04, 0.05, 1.3, 5, 'WoodBranch', [2.8, 0.55, 3.2], [0, 0, 0]);
  // 药席竹排
  addBox(group, 1.1, 0.05, 0.6, 'ThatchDark', [2.4, 0.75, 3.2]);
  addBox(group, 0.8, 0.04, 0.4, 'DriedHerb', [2.4, 0.8, 3.2]);

  // 门旁捣药凹面石臼与粗木研杵
  addCylinder(group, 0.28, 0.22, 0.35, 7, 'StoneBasalt', [1.5, 0.18, 2.7]);
  addCylinder(group, 0.04, 0.05, 0.5, 5, 'WoodRough', [1.5, 0.35, 2.7], [0.3, 0, 0.2]);

  return group;
}

/* 5. 祭祀陶盆/火塘茅草屋 (room_hut_f */
function buildHutFirepot() {
  const group = buildPrimitiveHutBase();

  // 移至门洞右侧前方开阔处 (X: 2.4, Z: 3
  const fpx = 2.4, fpz = 3.3;
  // 粗陶大火盆基座 (底深入垦平地面)
  addCylinder(group, 0.65, 0.5, 0.4, 8, 'ClayPot', [fpx, 0.15, fpz]);
  // 盆内冷却焦黑炭火余灰（火苗已彻底熄灭）
  addCylinder(group, 0.55, 0.55, 0.1, 8, 'WoodCharred', [fpx, 0.28, fpz]);
  // 盆内余留的几根焦黑木炭残料（无明火无余烬）
  addCylinder(group, 0.07, 0.08, 0.6, 5, 'WoodCharred', [fpx, 0.32, fpz], [0.2, 0.4, Math.PI / 2]);
  addCylinder(group, 0.06, 0.07, 0.55, 5, 'WoodCharred', [fpx, 0.34, fpz], [Math.PI / 2, 0.3, 0.5]);
  addCylinder(group, 0.05, 0.06, 0.4, 5, 'WoodCharred', [fpx, 0.35, fpz], [0.3, 1.1, Math.PI / 2]);

  // 屋顶防风粗压木与压顶卵石 (防止强风掀顶)
  addCylinder(group, 0.07, 0.08, 4.2, 6, 'WoodRough', [0, 2.6, 0.4], [0.4, 0, Math.PI / 2]);
  addCylinder(group, 0.07, 0.08, 4.2, 6, 'WoodRough', [0, 2.6, -0.4], [-0.4, 0, Math.PI / 2]);
  addCylinder(group, 0.22, 0.26, 0.2, 6, 'StoneRiver', [-0.8, 2.8, 0]);
  addCylinder(group, 0.22, 0.26, 0.2, 6, 'StoneRiver', [0.8, 2.8, 0]);

  // 门侧堆叠原始祈福石堆 (玛尼石堆雏形)
  addCylinder(group, 0.35, 0.42, 0.25, 6, 'StoneRiver', [-1.8, 0.12, 3.2]);
  addCylinder(group, 0.25, 0.32, 0.22, 6, 'StoneRiver', [-1.8, 0.32, 3.2]);
  addCylinder(group, 0.16, 0.22, 0.18, 5, 'StoneRiver', [-1.8, 0.5, 3.2]);

  // 粗陶大火盆火焰起燃挂载点
  addSocket(group, 'socket_fire', [fpx, 0.38, fpz]);

  return group;
}

// 6. 院单位 1~6 构建器 (完全无围栏，起伏地

/* 1. 篝火堆院落 (yard_campfire) */
function buildYardCampfire() {
  const group = new THREE.Group();
  
  // 中心卵石圈篝火 (直径约 1.8m)
  const stoneCount = 10;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2;
    const r = 0.85 + (i % 2) * 0.1;
    const sx = Math.cos(a) * r;
    const sz = Math.sin(a) * r;
    // 卵石半埋入地下 (Y: -0.05 ~ 0.2)
    addCylinder(group, 0.18, 0.22, 0.25, 6, 'StoneRiver', [sx, 0.08, sz], [0.1, a, 0.1]);
  }

  // 圈内焦黑交叉原木炭火
  addCylinder(group, 0.11, 0.12, 1.3, 6, 'WoodCharred', [0, 0.15, 0], [0.2, 0.4, Math.PI / 2]);
  addCylinder(group, 0.11, 0.12, 1.3, 6, 'WoodCharred', [0, 0.18, 0], [Math.PI / 2, 0.5, 0.3]);
  addCylinder(group, 0.10, 0.11, 1.2, 5, 'WoodCharred', [0, 0.22, 0], [0.3, 1.2, Math.PI / 2]);

  // 圈内焦黑炭火底床与火焰挂载点（去除静态明火，统一改
  addCylinder(group, 0.55, 0.55, 0.08, 7, 'WoodCharred', [0, 0.08, 0]);
  addSocket(group, 'socket_fire', [0, 0.45, 0]);

  // 烤肉木叉支架 (两根人字双叉木桩深深扎入土中 -0
  addCylinder(group, 0.05, 0.06, 1.4, 5, 'WoodRough', [-1.1, 0.4, 0], [0, 0, 0]);
  addCylinder(group, 0.05, 0.06, 1.4, 5, 'WoodRough', [1.1, 0.4, 0], [0, 0, 0]);
  // 横穿烤肉木签
  addCylinder(group, 0.03, 0.03, 2.5, 4, 'WoodBranch', [0, 0.9, 0], [0, 0, Math.PI / 2]);
  // 穿在签上的大块风干烤肉
  addBox(group, 0.7, 0.25, 0.28, 'DriedMeat', [0, 0.9, 0]);

  // 散落原木坐桩 (下沉入土，可斜置)
  addCylinder(group, 0.25, 0.28, 0.65, 7, 'WoodRough', [-1.8, 0.15, 1.6], [0.08, 0, -0.05]);
  addCylinder(group, 0.24, 0.27, 0.65, 7, 'WoodRough', [1.6, 0.15, 1.8], [-0.05, 0, 0.08]);

  // 挂点
  addSocket(group, 'socket_campfire', [0, 0, 0]);

  return group;
}

/* 2. 木材架院落 (yard_woodrack) */
function buildYardWoodrack() {
  const group = new THREE.Group();

  // 双跨粗树干十字绑扎原木储料架
  const rackXList = [-1.4, 1.4];
  for (const rx of rackXList) {
    // 交叉“X”型原木支柱 (柱脚深入地下 -0.3m)
    addCylinder(group, 0.09, 0.11, 2.2, 6, 'WoodRough', [rx, 0.8, -0.6], [0.45, 0, 0]);
    addCylinder(group, 0.09, 0.11, 2.2, 6, 'WoodRough', [rx, 0.8, 0.6], [-0.45, 0, 0]);
    // 交叉点绑扎麻绳
    addBox(group, 0.26, 0.26, 0.26, 'RopeFiber', [rx, 0.8, 0]);
  }
  // 底部两根水平承重托木
  addCylinder(group, 0.08, 0.09, 3.4, 6, 'WoodRough', [0, 0.75, -0.2], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.08, 0.09, 3.4, 6, 'WoodRough', [0, 0.75, 0.2], [0, 0, Math.PI / 2]);

  // 架上整齐堆叠的多根粗原木料 (分三层堆叠)
  // 底层 3 根
  addCylinder(group, 0.13, 0.14, 3.0, 7, 'WoodRough', [0, 0.95, -0.25], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.14, 0.15, 3.0, 7, 'WoodRough', [0, 0.95, 0.0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.13, 0.14, 3.0, 7, 'WoodRough', [0, 0.95, 0.25], [0, 0, Math.PI / 2]);
  // 中层 2 根
  addCylinder(group, 0.12, 0.13, 2.9, 7, 'WoodRough', [0, 1.2, -0.13], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.12, 0.13, 2.9, 7, 'WoodRough', [0, 1.2, 0.13], [0, 0, Math.PI / 2]);
  // 顶层 1 根
  addCylinder(group, 0.11, 0.12, 2.8, 6, 'WoodRough', [0, 1.42, 0.0], [0, 0, Math.PI / 2]);

  // 木架旁地面上的散乱劈柴堆
  for (let i = 0; i < 6; i++) {
    const angle = i * 0.7;
    const px = -1.2 + (i % 3) * 0.4;
    const pz = 1.6 + Math.floor(i / 3) * 0.4;
    addBox(group, 0.15, 0.15, 0.8, 'WoodBranch', [px, 0.1, pz], [0.1, angle, 0.05]);
  }

  // 粗树桩砧木与劈砍石斧 (砧木深入泥土 -0.25m
  addCylinder(group, 0.32, 0.35, 0.65, 8, 'WoodRough', [1.5, 0.15, 1.6]);
  // 石斧木柄
  addCylinder(group, 0.035, 0.04, 0.9, 5, 'WoodBranch', [1.5, 0.65, 1.6], [0.35, 0, 0.2]);
  // 紧嵌在木桩上的黑灰燧石斧头
  addBox(group, 0.28, 0.18, 0.08, 'StoneFlint', [1.5, 0.5, 1.6], [0.35, 0, 0.2]);
  addBox(group, 0.12, 0.12, 0.1, 'RopeFiber', [1.5, 0.53, 1.6]);

  addSocket(group, 'socket_woodrack', [0, 0, 0]);

  return group;
}

/* 3. 晾晒架院落 (yard_dryingrack */
function buildYardDryingrack() {
  const group = new THREE.Group();

  // 三根粗树叉立柱搭建的双跨长条高架 (柱脚下扎 -0
  const posts = [-2.2, 0.0, 2.2];
  for (const px of posts) {
    addCylinder(group, 0.08, 0.10, 2.6, 6, 'WoodRough', [px, 1.0, 0]);
    // 人字斜撑
    addCylinder(group, 0.05, 0.06, 1.8, 5, 'WoodBranch', [px, 0.65, -0.6], [0.5, 0, 0]);
    addCylinder(group, 0.05, 0.06, 1.8, 5, 'WoodBranch', [px, 0.65, 0.6], [-0.5, 0, 0]);
  }
  // 上部主横木杆 (长 5.2m)
  addCylinder(group, 0.06, 0.07, 5.0, 6, 'WoodRough', [0, 2.1, 0], [0, 0, Math.PI / 2]);
  // 中部副横木杆 (挂物用)
  addCylinder(group, 0.05, 0.05, 4.8, 5, 'WoodBranch', [0, 1.5, 0], [0, 0, Math.PI / 2]);

  // 挂物：生肉条、鱼干串、草药束
  const hangItems = [
    { x: -1.7, type: 'meat', y: 1.4 },
    { x: -1.1, type: 'fish', y: 1.4 },
    { x: -0.5, type: 'herb', y: 1.4 },
    { x: 0.5, type: 'meat', y: 1.4 },
    { x: 1.1, type: 'fish', y: 1.4 },
    { x: 1.7, type: 'herb', y: 1.4 },
  ];

  for (const item of hangItems) {
    // 垂挂麻绳
    addCylinder(group, 0.01, 0.01, 0.35, 4, 'RopeFiber', [item.x, item.y + 0.1, 0]);
    if (item.type === 'meat') {
      addBox(group, 0.18, 0.65, 0.12, 'DriedMeat', [item.x, item.y - 0.25, 0]);
    } else if (item.type === 'fish') {
      addCylinder(group, 0.07, 0.1, 0.6, 5, 'DriedFish', [item.x, item.y - 0.25, 0]);
    } else {
      addBox(group, 0.2, 0.55, 0.2, 'DriedHerb', [item.x, item.y - 0.25, 0]);
    }
  }

  // 晾架下方地面上的编织草席 (摊晒浆果)
  addBox(group, 1.6, 0.03, 1.0, 'ThatchDark', [0, 0.02, 1.4]);
  addBox(group, 1.2, 0.03, 0.7, 'WildBerry', [0, 0.05, 1.4]);

  addSocket(group, 'socket_dryingrack', [0, 0, 0]);

  return group;
}

/* 4. 草垛院落 (yard_haystack) */
function buildYardHaystack() {
  const group = new THREE.Group();

  // 三个大小高低错落的自然圆锥形野草垛 (底部深入地表
  // 1. 主草垛 (高 2.2m，底径 2.6m)
  addCone(group, 1.3, 2.3, 10, 'ThatchMain', [-0.8, 1.05, -0.6]);
  // 顶部老草冠
  addCone(group, 0.8, 1.0, 8, 'ThatchDark', [-0.8, 1.75, -0.6]);
  // 主草垛十字防风麻绳
  addCylinder(group, 0.015, 0.015, 2.4, 4, 'RopeFiber', [-0.8, 1.4, -0.6], [0.4, 0, 0]);
  addCylinder(group, 0.015, 0.015, 2.4, 4, 'RopeFiber', [-0.8, 1.4, -0.6], [0, 0, 0.4]);

  // 2. 次草垛 (高 1.6m，底径 1.8m)
  addCone(group, 0.9, 1.7, 9, 'ThatchMain', [1.3, 0.75, 0.4]);
  addCone(group, 0.55, 0.7, 7, 'ThatchDark', [1.3, 1.25, 0.4]);

  // 3. 小草垛 (高 1.1m，底径 1.3m)
  addCone(group, 0.65, 1.2, 8, 'ThatchRidge', [-1.6, 0.5, 1.3]);

  // 周围散落的干草捆与乱草堆 (Low Poly 散落
  addCylinder(group, 0.25, 0.25, 0.8, 6, 'StrawBed', [0.3, 0.15, 1.5], [0, 0.4, Math.PI / 2]);
  addBox(group, 0.9, 0.15, 0.7, 'StrawBed', [0.6, 0.08, -1.5], [0, 0.2, 0]);

  addSocket(group, 'socket_haystack', [0, 0, 0]);

  return group;
}

/* 5. 拴绳/系兽桩院落 (yard_tether) */
function buildYardTether() {
  const group = new THREE.Group();

  // 中心两根深埋于地底的粗壮系绳木桩 (桩底深扎 -0
  // 木桩 A
  addCylinder(group, 0.16, 0.19, 1.5, 7, 'WoodRough', [-0.7, 0.5, 0]);
  // 防脱凹槽
  addCylinder(group, 0.14, 0.14, 0.12, 7, 'WoodCharred', [-0.7, 0.95, 0]);
  // 桩上缠绕的粗麻绳
  addCylinder(group, 0.18, 0.18, 0.2, 7, 'RopeFiber', [-0.7, 0.9, 0]);

  // 木桩 B
  addCylinder(group, 0.15, 0.18, 1.4, 7, 'WoodRough', [0.8, 0.45, 0.3], [0.08, 0, -0.05]);
  addCylinder(group, 0.17, 0.17, 0.18, 7, 'RopeFiber', [0.8, 0.85, 0.3]);

  // 跨桩系绳 (松弛下垂弧度感)
  addBox(group, 1.6, 0.06, 0.06, 'RopeFiber', [0.05, 0.65, 0.15], [0, 0.2, -0.15]);

  // 原木掏空饮水长槽 (深埋入地)
  addBox(group, 1.8, 0.35, 0.7, 'WoodRough', [0, 0.12, -1.4]);
  addBox(group, 1.5, 0.15, 0.45, 'DirtMud', [0, 0.22, -1.4]); // 水槽内泥水面

  // 巨兽头骨骨架残骸 (兽角清晰)
  addBox(group, 0.5, 0.35, 0.65, 'BoneIvory', [1.6, 0.18, -0.8], [0.15, 0.4, 0]);
  // 巨兽双角
  addCylinder(group, 0.05, 0.08, 0.8, 5, 'BoneIvory', [1.9, 0.4, -0.6], [0.4, 0, 0.6]);
  addCylinder(group, 0.05, 0.08, 0.8, 5, 'BoneIvory', [1.3, 0.4, -1.0], [-0.4, 0, -0.6]);

  addSocket(group, 'socket_tether', [0, 0, 0]);

  return group;
}

/* 6. 石器台院落 (yard_stonework) */
function buildYardStonework() {
  const group = new THREE.Group();

  // 中心巨型平顶玄武岩石砧台 (巨石感，基底深入地下
  addCylinder(group, 0.95, 1.15, 1.1, 8, 'StoneBasalt', [0, 0.3, 0]);
  // 平坦的工作台顶
  addCylinder(group, 0.9, 0.95, 0.2, 8, 'StoneFlint', [0, 0.82, 0]);

  // 石砧台上放置的打制工具与半成品
  // 打制中的石斧粗胚
  addBox(group, 0.35, 0.06, 0.18, 'StoneFlint', [0.15, 0.95, 0.1], [0, 0.3, 0]);
  // 燧石小刮削刃
  addBox(group, 0.18, 0.04, 0.1, 'StoneFlint', [-0.25, 0.94, -0.15], [0, -0.4, 0]);
  // 圆形花岗岩敲击石锤
  addCylinder(group, 0.12, 0.14, 0.15, 6, 'StoneRiver', [0.35, 0.98, -0.2]);

  // 台旁毛石原料堆
  addCylinder(group, 0.28, 0.32, 0.3, 6, 'StoneBasalt', [-1.4, 0.15, 0.8]);
  addCylinder(group, 0.24, 0.28, 0.25, 6, 'StoneRiver', [-1.7, 0.12, 0.5]);

  // 工匠原木坐桩 (下沉扎地)
  addCylinder(group, 0.28, 0.3, 0.65, 7, 'WoodRough', [0, 0.15, 1.4]);

  // 散落碎石片
  for (let i = 0; i < 5; i++) {
    const rx = (i % 2 === 0 ? 1 : -1) * (0.6 + i * 0.15);
    const rz = (i % 3 === 0 ? 1 : -1) * (0.5 + i * 0.1);
    addBox(group, 0.1, 0.02, 0.08, 'StoneFlint', [rx, 0.02, rz], [0, i * 0.5, 0]);
  }

  addSocket(group, 'socket_stonework', [0, 0, 0]);

  return group;
}

// 7. 门单位构建器 (草门、木板门，标准尺寸 2.

/* 1. 草门 (door_grass) */
function buildDoorGrass() {
  const group = new THREE.Group();

  // 天然粗原木门柱立柱 (两侧，柱脚下扎 -0.2m)
  addCylinder(group, 0.11, 0.13, 2.4, 6, 'WoodRough', [-1.0, 1.0, 0]);
  addCylinder(group, 0.11, 0.13, 2.4, 6, 'WoodRough', [1.0, 1.0, 0]);
  // 上部门楣粗横木
  addCylinder(group, 0.1, 0.1, 2.3, 6, 'WoodRough', [0, 2.15, 0], [0, 0, Math.PI / 2]);
  // 门楣藤蔓绑扣
  addBox(group, 0.24, 0.24, 0.24, 'RopeFiber', [-1.0, 2.15, 0]);
  addBox(group, 0.24, 0.24, 0.24, 'RopeFiber', [1.0, 2.15, 0]);

  // 茅草门扇 (厚编织金黄草帘，双扇微开)
  // 左扇
  addBox(group, 0.9, 1.95, 0.1, 'ThatchMain', [-0.48, 1.05, 0.04], [0, 0.08, 0]);
  // 右扇
  addBox(group, 0.9, 1.95, 0.1, 'ThatchMain', [0.48, 1.05, -0.04], [0, -0.08, 0]);
  // 三道横向麻绳加固扎带
  for (const y of [0.4, 1.1, 1.8]) {
    addCylinder(group, 0.02, 0.02, 1.9, 4, 'RopeFiber', [0, y, 0], [0, 0, Math.PI / 2]);
  }
  // 草绳拉手扣
  addBox(group, 0.06, 0.15, 0.12, 'RopeFiber', [-0.15, 1.1, 0.12]);
  addBox(group, 0.06, 0.15, 0.12, 'RopeFiber', [0.15, 1.1, 0.12]);

  return group;
}

/* 2. 木板门 (door_woodplank) */
function buildDoorWoodplank() {
  const group = new THREE.Group();

  // 粗原木门柱与门头
  addCylinder(group, 0.12, 0.14, 2.4, 7, 'WoodRough', [-1.0, 1.0, 0]);
  addCylinder(group, 0.12, 0.14, 2.4, 7, 'WoodRough', [1.0, 1.0, 0]);
  addCylinder(group, 0.11, 0.11, 2.3, 6, 'WoodRough', [0, 2.15, 0], [0, 0, Math.PI / 2]);

  // 原木厚板并列门扇 (双开)
  // 左门叶 (三块厚木板拼合)
  addBox(group, 0.9, 1.95, 0.12, 'WoodPlank', [-0.48, 1.05, 0.03], [0, 0.06, 0]);
  // 右门叶
  addBox(group, 0.9, 1.95, 0.12, 'WoodPlank', [0.48, 1.05, -0.03], [0, -0.06, 0]);

  // 背面与正面加固横木条
  addBox(group, 1.85, 0.12, 0.16, 'WoodBranch', [0, 0.5, 0]);
  addBox(group, 1.85, 0.12, 0.16, 'WoodBranch', [0, 1.6, 0]);

  // 皮绳拉环与原木转轴套
  addBox(group, 0.08, 0.18, 0.12, 'HideLeather', [-0.16, 1.05, 0.1]);
  addBox(group, 0.08, 0.18, 0.12, 'HideLeather', [0.16, 1.05, 0.1]);
  addCylinder(group, 0.08, 0.08, 0.22, 6, 'WoodRough', [-0.92, 1.8, 0]);
  addCylinder(group, 0.08, 0.08, 0.22, 6, 'WoodRough', [0.92, 1.8, 0]);

  return group;
}

// 8. 组合模型装配器 (16x16 营地四合一，无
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

  // 门放置：朝向院落的连通口放置门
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

// 9. 统计与导出管道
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
  let lines = ['# Wavefront MTL file for Primitive Camp Low Poly (house_0001)', ''];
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

// 10. 模型注册表与主执行流程
// 注册全部单体模型（采用规范化 ID 前缀 hous
export function createRegistry() {
  return {
    // 5 种外侧装饰不同的茅草屋
    house_0001_room_1_hut_antler: { mesh: buildHutAntler(), nameZh: '鹿角骨饰茅草屋', type: 'room', size: [8, 8], desc: '门楣悬挂粗壮公鹿角，檐下挂兽肋骨串与骨猎矛，下设0.3m深灰褐色垦平泥土地面' },
    house_0001_room_1_hut_totem: { mesh: buildHutTotem(), nameZh: '图腾立柱茅草屋', type: 'room', size: [8, 8], desc: '门侧立粗大彩绘原木图腾柱，雕刻面具纹与羽毛饰，门楣垂挂图腾彩幡与羽毛流苏，下设0.3m深灰褐色垦平泥土地面' },
    house_0001_room_1_hut_pelts: { mesh: buildHutPelts(), nameZh: '兽皮风干茅草屋', type: 'room', size: [8, 8], desc: '外壁披大块斑驳熟兽皮，门侧立人字晾皮木架与毛皮卷，下设0.3m深灰褐色垦平泥土地面' },
    house_0001_room_1_hut_herbs: { mesh: buildHutHerbs(), nameZh: '草药挂束茅草屋', type: 'room', size: [8, 8], desc: '檐下挂满野生草药束与红果串，配晾药木席与石药臼，下设0.3m深灰褐色垦平泥土地面' },
    house_0001_room_1_hut_firepot: { mesh: buildHutFirepot(), nameZh: '祭祀火盆茅草屋', type: 'room', size: [8, 8], desc: '门侧置原始粗陶大火塘（火苗已熄灭，残留焦黑炭屑），顶覆防风压木与祈福石堆，下设0.3m深灰褐色垦平泥土地面' },

    // 6 种院单位 (完全无围栏，起伏地势适配)
    house_0001_yard_1_campfire: { mesh: buildYardCampfire(), nameZh: '篝火堆', type: 'yard', size: [8, 8], desc: '河卵石圈篝火堆、跳动火光、烤肉支架与原木坐桩，无围栏，柱脚深入地下' },
    house_0001_yard_1_woodrack: { mesh: buildYardWoodrack(), nameZh: '木材架', type: 'yard', size: [8, 8], desc: 'X型粗树枝绑扎储木架、分层堆叠原木、劈柴堆与嵌石斧树桩，无围栏，柱脚深入地下' },
    house_0001_yard_1_dryingrack: { mesh: buildYardDryingrack(), nameZh: '晾晒架', type: 'yard', size: [8, 8], desc: '双跨人字斜撑高木架、悬挂肉条鱼干草药与晒果草席，无围栏，柱脚深入地下' },
    house_0001_yard_1_haystack: { mesh: buildYardHaystack(), nameZh: '草垛', type: 'yard', size: [8, 8], desc: '三座高低错落圆锥野草垛、防风绳扣与散落草捆，无围栏，自适应起伏地势' },
    house_0001_yard_1_tether: { mesh: buildYardTether(), nameZh: '拴绳桩', type: 'yard', size: [8, 8], desc: '深埋粗木系兽桩、松散麻绳、掏空原木水槽与巨兽头骨，无围栏，柱脚深入地下' },
    house_0001_yard_1_stonework: { mesh: buildYardStonework(), nameZh: '石器台', type: 'yard', size: [8, 8], desc: '平顶玄武岩石砧台、燧石斧粗胚、击打石锤与备料石堆，无围栏，石基深入地下' },

    // 2 种门
    house_0001_door_1_grass: { mesh: buildDoorGrass(), nameZh: '草门', type: 'door', size: [2.2, 2.2, 0.2], desc: '原木门框立柱，密集金黄草帘门扇带三道麻绳加固扎带' },
    house_0001_door_1_woodplank: { mesh: buildDoorWoodplank(), nameZh: '木板门', type: 'door', size: [2.2, 2.2, 0.2], desc: '粗原木门框，粗糙厚木板双开门扇带横木加固与皮绳拉环' },
  };
}

async function main() {
  console.log('\n=== 开始生成 house_0001 原始人营地 Low Poly 模型套件 ===\n');

  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(HOUSE_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();

  const manifest = {
    meta: {
      category: 'house_0001',
      name: '原始人营地 Low Poly 组合模型套件 (house_0001)',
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
      const glbPath = path.resolve(glbDir, id + '.glb');
      await exportGlb(def.mesh, glbPath);
    }

    manifest.units[id] = {
      id,
      nameZh: def.nameZh,
      type: def.type,
      size: def.size,
      stats,
      files: {
        glb: 'models/glb/' + id + '.glb',
      },
    };

    console.log('[OK] ' + id.padEnd(32) + ' | ' + def.nameZh.padEnd(12) + ' | 三角面: ' + String(stats.triangles).padStart(5) + ' | 顶点: ' + String(stats.vertices).padStart(5));
  }

  // 写入更新后的 manifest.json
  const manifestPath = path.resolve(HOUSE_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log('\n[OK] 清单已生成: ' + path.relative(HOUSE_DIR, manifestPath));

  console.log('\n=== house_0001 原始人营地模型导出完毕！ ===\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
