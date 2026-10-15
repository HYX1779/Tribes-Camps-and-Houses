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
const ROOT_DIR = path.resolve(TOOLS_DIR, '..');
const ROOT_PROJECT_DIR = [path.resolve(ROOT_DIR, '../../../..'), path.resolve(ROOT_DIR, '../../..'), 'E:/501develop'].find(p => fs.existsSync(path.resolve(p, '000base/qianlinchaguan-base'))) || path.resolve(ROOT_DIR, '../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');

const THREE_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/build/three.module.js')).href;
const GLTF_EXP_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;

const THREE = await import(THREE_PATH);
const { GLTFExporter } = await import(GLTF_EXP_PATH);

import {
  resolveHouse2002Layout,
  validateHouse2002Layout,
  buildYardWallSegments,
  verifyHouse2002Contracts,
  isRoom2UnitId,
  FACE_ZH,
  fmtDeg,
} from '../house2002_orientation.mjs';

console.log(`[house_2002] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质库定义 (水乡水乡粉墙黛瓦色系)
const MAT_DEFS = {
  WallPlaster: { color: 0xF3EFE8, roughness: 0.92, metalness: 0.02, desc: '粉墙(白灰抹面墙)' },
  WallPlasterDark: { color: 0xDCD6CB, roughness: 0.95, metalness: 0.02, desc: '背阴粉墙' },
  BrickBase: { color: 0x5D646B, roughness: 0.9, metalness: 0.05, desc: '青砖勒脚/下碱' },
  TileRoof: { color: 0x383D43, roughness: 0.72, metalness: 0.08, desc: '小青瓦(黛瓦屋面)' },
  TileRidge: { color: 0x24282D, roughness: 0.78, metalness: 0.1, desc: '屋脊/鸱吻/瓦当' },
  TileEaves: { color: 0x2D3237, roughness: 0.75, metalness: 0.08, desc: '滴水瓦檐' },
  WoodTimber: { color: 0x563C28, roughness: 0.82, metalness: 0.08, desc: '栗壳色木梁柱' },
  WoodDark: { color: 0x3B2519, roughness: 0.85, metalness: 0.1, desc: '老深木/门框窗棂' },
  WoodPlank: { color: 0x7C583A, roughness: 0.8, metalness: 0.06, desc: '原木板材/门板' },
  WoodLight: { color: 0x9D7A56, roughness: 0.78, metalness: 0.05, desc: '浅色木板/家具' },
  Bamboo: { color: 0x9E8652, roughness: 0.7, metalness: 0.05, desc: '水乡竹竿/竹帘/篾筛' },
  Stone: { color: 0x7E868D, roughness: 0.88, metalness: 0.06, desc: '水乡青石板/台基/柱础' },
  StoneDark: { color: 0x575E64, roughness: 0.9, metalness: 0.05, desc: '深青石/水槽/石臼' },
  Ground: { color: 0x8C8880, roughness: 0.95, metalness: 0.02, desc: '院落地面青石与细砂' },
  MudGround: { color: 0x5E4C38, roughness: 0.45, metalness: 0.06, desc: '圈舍泥洼地' },
  Water: { color: 0x2A4652, roughness: 0.15, metalness: 0.3, desc: '水井/水缸清透水面' },
  WindowPaper: { color: 0xFDF6EA, roughness: 0.58, metalness: 0.0, desc: '透光高丽窗纸' },
  DyeIndigo: { color: 0x1A355A, roughness: 0.88, metalness: 0.02, desc: '传统靛蓝印花布' },
  DyeWhite: { color: 0xF5F3EC, roughness: 0.9, metalness: 0.02, desc: '白坯布匹' },
  DyeLiquid: { color: 0x183D68, roughness: 0.25, metalness: 0.15, desc: '靛蓝蓝草染液' },
  DyeRed: { color: 0x8F221E, roughness: 0.25, metalness: 0.15, desc: '茜草大红染料液' },
  DyeYellow: { color: 0xCC9016, roughness: 0.25, metalness: 0.15, desc: '姜黄/栀子黄染料液' },
  ClothRed: { color: 0x982620, roughness: 0.88, metalness: 0.02, desc: '茜草红染布匹' },
  ClothYellow: { color: 0xD0991A, roughness: 0.88, metalness: 0.02, desc: '姜黄黄染布匹' },
  CeramicVat: { color: 0x4A3E34, roughness: 0.8, metalness: 0.05, desc: '粗陶大染缸/水缸' },
  VegGreen: { color: 0x3B7E30, roughness: 0.82, metalness: 0.0, desc: '青菜/油菜翠叶' },
  VegRadish: { color: 0xF0EFEA, roughness: 0.75, metalness: 0.0, desc: '白萝卜' },
  PlantLeaf: { color: 0x2F6826, roughness: 0.82, metalness: 0.0, desc: '常春藤叶片' },
  PlantFlower: { color: 0xEA94B5, roughness: 0.72, metalness: 0.0, desc: '五瓣粉桃花' },
  FlowerGold: { color: 0xEFAB32, roughness: 0.72, metalness: 0.0, desc: '秋菊黄花' },
  FlowerRed: { color: 0xC83C3C, roughness: 0.72, metalness: 0.0, desc: '山茶红花' },
  IronMetal: { color: 0x2E3033, roughness: 0.45, metalness: 0.6, desc: '黑铁锁环/农具' },
  BrassMetal: { color: 0xCA9B3F, roughness: 0.4, metalness: 0.6, desc: '黄铜门环与铜钉' },
  DoorRed: { color: 0xA82D24, roughness: 0.65, metalness: 0.08, desc: '朱红大漆门' },
  DoorRedDark: { color: 0x7A1E17, roughness: 0.7, metalness: 0.08, desc: '深红门框' },
  LanternRed: { color: 0xD32F2F, roughness: 0.6, metalness: 0.05, desc: '红灯笼锦缎' },
  LanternGold: { color: 0xF1C40F, roughness: 0.4, metalness: 0.4, desc: '灯笼金穗金顶' },
  LanternLight: { color: 0xFFE082, roughness: 0.3, metalness: 0.0, desc: '灯笼内光暖黄' },
  Straw: { color: 0xC6A665, roughness: 0.92, metalness: 0.0, desc: '干稻草堆/鸡窝' },
  InteriorVoid: { color: 0x18191B, roughness: 1.0, metalness: 0.0, desc: '室内暗部遮光板' },
};

const MATERIALS = {};
for (const [name, def] of Object.entries(MAT_DEFS)) {
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.roughness,
    metalness: def.metalness,
    flatShading: true,
    side: def.side || (name.startsWith('Tile') ? THREE.DoubleSide : THREE.FrontSide),
  });
  mat.name = name;
  MATERIALS[name] = mat;
}

// 2. 几何构建通用基础辅助
// 2. 几何构建通用基础辅助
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

function addCyl(group, rt, rb, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.CylinderGeometry(rt, rb, h, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCylinderBetween(group, p1, p2, r1, r2, segs, matName) {
  const v1 = new THREE.Vector3(...p1);
  const v2 = new THREE.Vector3(...p2);
  const dist = v1.distanceTo(v2);
  if (dist < 1e-4) return null;
  const geom = new THREE.CylinderGeometry(r1, r2, dist, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  const mid = v1.clone().add(v2).multiplyScalar(0.5);
  mesh.position.copy(mid);
  const dir = v2.clone().sub(v1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCone(group, r, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.ConeGeometry(r, h, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addSphere(group, r, segs = 6, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.SphereGeometry(r, segs, segs);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addTrapezoidPrism(group, p0, p1, p2, p3, yBot, yTop, matName) {
  // 检查顶面外轮廓绕向：若顺时针，交换 q1 与 q3
  const crossY = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
  let [q0, q1, q2, q3] = [p0, p1, p2, p3];
  if (crossY < 0) {
    [q1, q3] = [q3, q1];
  }

  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array([
    q0[0], yTop, q0[1], // 0
    q1[0], yTop, q1[1], // 1
    q2[0], yTop, q2[1], // 2
    q3[0], yTop, q3[1], // 3
    q0[0], yBot, q0[1], // 4
    q1[0], yBot, q1[1], // 5
    q2[0], yBot, q2[1], // 6
    q3[0], yBot, q3[1], // 7
  ]);

  const indices = [
    // Top
    0, 1, 2,  0, 2, 3,
    // Bottom
    4, 6, 5,  4, 7, 6,
    // Left (0->1)
    0, 4, 5,  0, 5, 1,
    // Front/Eaves (1->2)
    1, 5, 6,  1, 6, 2,
    // Right (2->3)
    2, 6, 7,  2, 7, 3,
    // Back/Ridge (3->0)
    3, 7, 4,  3, 4, 0,
  ];

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addUnifiedPetal(group, center, bearing, length, width, matName, opts = {}) {
  const pitch = opts.pitch ?? 0.35;
  const cup = opts.cup ?? 0.38;
  const [cx, cy, cz] = center;
  const dx = Math.cos(bearing), dz = Math.sin(bearing);
  const sx = -dz, sz = dx;
  const lift = Math.sin(pitch) * length;
  const midY = cy + lift * 0.52 + width * cup * 0.5;
  const midX = cx + dx * length * 0.52;
  const midZ = cz + dz * length * 0.52;

  const base = [cx, cy, cz];
  const tip = [cx + dx * length, cy + lift, cz + dz * length];
  const left = [midX - sx * width * 0.5, midY, midZ - sz * width * 0.5];
  const right = [midX + sx * width * 0.5, midY, midZ + sz * width * 0.5];

  const positions = new Float32Array([
    // 正面
    ...base, ...right, ...tip,
    ...base, ...tip, ...left,
    // 反面 (双面可见)
    ...base, ...tip, ...right,
    ...base, ...left, ...tip,
  ]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function addWatersideLatticeWindow(group, w, h, d, pos, rot = [0, 0, 0], opts = {}) {
  const sub = new THREE.Group();
  sub.position.set(...pos);
  sub.rotation.set(...rot);

  // 内部深色视线阻断板
  addBox(sub, w - 0.04, h - 0.04, 0.02, 'InteriorVoid', [0, 0, -0.02]);
  // 透光高丽窗纸
  addBox(sub, w - 0.06, h - 0.06, 0.02, 'WindowPaper', [0, 0, 0]);

  // 四周边框 (深栗壳色老红木)
  const fThick = 0.07;
  addBox(sub, w, fThick, d, 'WoodDark', [0, h / 2 - fThick / 2, 0]);
  addBox(sub, w, fThick, d, 'WoodDark', [0, -h / 2 + fThick / 2, 0]);
  addBox(sub, fThick, h - fThick * 2, d, 'WoodDark', [-w / 2 + fThick / 2, 0, 0]);
  addBox(sub, fThick, h - fThick * 2, d, 'WoodDark', [w / 2 - fThick / 2, 0, 0]);

  // 十字花棂与内框
  const barThick = 0.035;
  addBox(sub, barThick, h - fThick * 2, d * 0.9, 'WoodDark', [0, 0, 0]);
  addBox(sub, w - fThick * 2, barThick, d * 0.9, 'WoodDark', [0, 0, 0]);

  if (opts.extraGrid) {
    addBox(sub, barThick, h - fThick * 2, d * 0.85, 'WoodDark', [-w * 0.25, 0, 0]);
    addBox(sub, barThick, h - fThick * 2, d * 0.85, 'WoodDark', [w * 0.25, 0, 0]);
    addBox(sub, w - fThick * 2, barThick, d * 0.85, 'WoodDark', [0, -h * 0.25, 0]);
    addBox(sub, w - fThick * 2, barThick, d * 0.85, 'WoodDark', [0, h * 0.25, 0]);
  }

  // 可撑开的支摘窗 (撑窗，竹竿支起)
  if (opts.propped) {
    const shutter = new THREE.Group();
    shutter.position.set(0, h / 2 - fThick / 2, 0);
    addBox(shutter, w - 0.08, h - 0.08, 0.04, 'WoodPlank', [0, -(h - 0.08) / 2, 0]);
    shutter.rotation.x = -0.52;
    sub.add(shutter);
    addCyl(sub, 0.02, 0.02, h * 0.82, 4, 'Bamboo', [0, 0, 0.28], [0.55, 0, 0]);
  }

  group.add(sub);
  return sub;
}

function createPetalGeometry(length = 0.28, width = 0.16, pitch = 0.28, cup = 0.32) {
  const lift = Math.sin(pitch) * length;
  const midY = lift * 0.52 + width * cup * 0.5;
  const midZ = length * 0.52;
  const halfW = width * 0.5;

  const base = [0, 0, 0];
  const right = [halfW, midY, midZ];
  const tip = [0, lift, length];
  const left = [-halfW, midY, midZ];

  const positions = new Float32Array([
    ...base, ...right, ...tip,
    ...base, ...tip, ...left,
    ...base, ...tip, ...right,
    ...base, ...left, ...tip,
  ]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/* 嵌入白粉墙体的标准门洞门框与 socket_doo */
function addWatersideDoorway(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
  const doorway = new THREE.Group();
  doorway.name = 'airtight_unbolted_door';
  doorway.position.set(...pos);
  doorway.rotation.set(...rot);

  const frameW = 2.20;
  const frameH = 2.16;
  const jambThick = 0.14;
  const jambDepth = 0.36;

  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW, 0.16, jambDepth + 0.02, 'WoodDark', [0, frameH / 2 - 0.08, 0]);
  addBox(doorway, frameW, 0.12, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.06, 0]);
  addBox(doorway, frameW + 0.1, 0.08, jambDepth * 0.6, 'WoodDark', [0, frameH / 2 + 0.04, 0]);

  const clearW = frameW - jambThick * 2;
  const clearH = frameH - 0.16 - 0.12;
  addBox(doorway, clearW + 0.08, clearH + 0.08, 0.04, 'InteriorVoid', [0, -0.02, -0.08]);

  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  const lightSocket2 = new THREE.Group();
  lightSocket2.name = 'socket_light_house_2';
  lightSocket2.position.set(0, frameH / 2 + 0.12, jambDepth / 2 + 0.10);
  doorway.add(lightSocket2);

  group.add(doorway);
  return doorway;
}

/* 构建水乡小青瓦双坡悬山/硬山屋顶 */
function createWatersideTileRoof(cx, cz, spanW, spanD, ridgeLen, ridgeDir = 'X') {
  const roof = new THREE.Group();
  roof.position.set(cx, 0, cz);

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;

  addBox(roof, spanW, 0.16, spanD, 'WoodDark', [0, baseH + 0.08, 0]);

  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.15, t);
    let curW, curD;
    if (ridgeDir === 'X') {
      curW = THREE.MathUtils.lerp(spanW, ridgeLen + 0.6, t);
      curD = THREE.MathUtils.lerp(spanD, 0.85, t);
    } else {
      curW = THREE.MathUtils.lerp(spanW, 0.85, t);
      curD = THREE.MathUtils.lerp(spanD, ridgeLen + 0.6, t);
    }
    addBox(roof, curW, 0.36, curD, 'TileRoof', [0, curY, 0]);
  }

  addBox(roof, spanW + 0.12, 0.08, spanD + 0.12, 'TileEaves', [0, eavesH + 0.04, 0]);

  if (ridgeDir === 'X') {
    addBox(roof, ridgeLen + 0.8, 0.28, 0.65, 'TileRidge', [0, peakH, 0]);
    const upturnW = 0.35;
    addBox(roof, upturnW, 0.26, 0.55, 'TileRidge', [-(ridgeLen + 0.8) / 2 + 0.15, peakH + 0.12, 0], [0, 0, 0.35]);
    addBox(roof, upturnW, 0.26, 0.55, 'TileRidge', [(ridgeLen + 0.8) / 2 - 0.15, peakH + 0.12, 0], [0, 0, -0.35]);
    addCone(roof, 0.18, 0.32, 6, 'TileRidge', [0, peakH + 0.25, 0]);

    const ribCount = Math.max(4, Math.floor(ridgeLen / 1.1));
    for (let r = 0; r <= ribCount; r++) {
      const rx = -ridgeLen / 2 + (ridgeLen / ribCount) * r;
      addBox(roof, 0.08, 0.06, (spanD - 0.8) / 2, 'TileRidge', [rx, (peakH + eavesH) / 2, -(spanD / 4 + 0.2)], [-0.36, 0, 0]);
      addBox(roof, 0.08, 0.06, (spanD - 0.8) / 2, 'TileRidge', [rx, (peakH + eavesH) / 2, (spanD / 4 + 0.2)], [0.36, 0, 0]);
    }
  } else {
    addBox(roof, 0.65, 0.28, ridgeLen + 0.8, 'TileRidge', [0, peakH, 0]);
    addBox(roof, 0.55, 0.26, 0.35, 'TileRidge', [0, peakH + 0.12, -(ridgeLen + 0.8) / 2 + 0.15], [-0.35, 0, 0]);
    addBox(roof, 0.55, 0.26, 0.35, 'TileRidge', [0, peakH + 0.12, (ridgeLen + 0.8) / 2 - 0.15], [0.35, 0, 0]);
    addCone(roof, 0.18, 0.32, 6, 'TileRidge', [0, peakH + 0.25, 0]);

    const ribCount = Math.max(4, Math.floor(ridgeLen / 1.1));
    for (let r = 0; r <= ribCount; r++) {
      const rz = -ridgeLen / 2 + (ridgeLen / ribCount) * r;
      addBox(roof, (spanW - 0.8) / 2, 0.06, 0.08, 'TileRidge', [-(spanW / 4 + 0.2), (peakH + eavesH) / 2, rz], [0, 0, 0.36]);
      addBox(roof, (spanW - 0.8) / 2, 0.06, 0.08, 'TileRidge', [(spanW / 4 + 0.2), (peakH + eavesH) / 2, rz], [0, 0, -0.36]);
    }
  }

  return roof;
}

/* 构建 3 房真正 L 型合抱水乡瓦顶 */
function createWatersideLShapedTileRoof(missingSlot = 'BR') {
  const root = new THREE.Group();
  root.name = 'waterside_l_shaped_tile_roof';

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;
  const stepH = 0.36;

  const sub = new THREE.Group();

  addBox(sub, 16.4, 0.16, 8.4, 'WoodDark', [0, baseH + 0.08, -4.0]);
  addBox(sub, 8.4, 0.16, 8.0, 'WoodDark', [-4.0, baseH + 0.08, 4.2]);

  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.20, t);
    const curD = THREE.MathUtils.lerp(8.4, 0.85, t);
    const halfD = curD / 2;
    const endCoord = THREE.MathUtils.lerp(8.2, 8.0, t);
    const len = endCoord - (-4.0 - halfD);
    const posCenter = (-4.0 - halfD + endCoord) / 2;

    addBox(sub, len, stepH, curD, 'TileRoof', [posCenter, curY, -4.0]);
    addBox(sub, curD, stepH, len, 'TileRoof', [-4.0, curY, posCenter]);
  }

  addBox(sub, 16.4, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, -8.2]);
  addBox(sub, 0.22, 0.08, 16.4, 'TileEaves', [-8.2, eavesH + 0.04, 0]);
  addBox(sub, 8.0, 0.08, 0.20, 'TileEaves', [4.0, eavesH + 0.04, 0.2]);
  addBox(sub, 0.20, 0.08, 8.0, 'TileEaves', [0.2, eavesH + 0.04, 4.0]);

  addBox(sub, 12.0, 0.28, 0.65, 'TileRidge', [2.0, peakH, -4.0]);
  addBox(sub, 0.65, 0.28, 11.35, 'TileRidge', [-4.0, peakH, 2.325]);

  addBox(sub, 0.85, 0.32, 0.85, 'TileRidge', [-4.0, peakH + 0.02, -4.0]);
  addCone(sub, 0.20, 0.38, 4, 'TileRidge', [-4.0, peakH + 0.32, -4.0]);

  addBox(sub, 0.35, 0.26, 0.55, 'TileRidge', [8.0, peakH + 0.12, -4.0], [0, 0, -0.35]);
  addCone(sub, 0.14, 0.24, 6, 'TileRidge', [4.0, peakH + 0.22, -4.0]);
  addBox(sub, 0.55, 0.26, 0.35, 'TileRidge', [-4.0, peakH + 0.12, 8.0], [0.35, 0, 0]);
  addCone(sub, 0.14, 0.24, 6, 'TileRidge', [-4.0, peakH + 0.22, 4.0]);

  const distHorizOut = Math.hypot(-8.2 - (-4.0), -8.2 - (-4.0));
  const dist3DOut = Math.hypot(distHorizOut, peakH - eavesH);
  const hipMesh = addBox(sub, 0.44, 0.22, dist3DOut, 'TileRidge', [(-4.0 - 8.2) / 2, (peakH + eavesH) / 2 + 0.08, (-4.0 - 8.2) / 2]);
  hipMesh.lookAt(-8.2, eavesH, -8.2);

  const tipMesh = addBox(sub, 0.35, 0.20, 0.70, 'TileRidge', [-8.2, eavesH + 0.12, -8.2]);
  tipMesh.rotation.y = Math.PI * 0.75;
  tipMesh.rotation.x = -0.42;

  const distHorizIn = Math.hypot(0.2 - (-4.0), 0.2 - (-4.0));
  const dist3DIn = Math.hypot(distHorizIn, peakH - eavesH);
  const valleyMesh = addBox(sub, 0.36, 0.15, dist3DIn, 'TileRidge', [(-4.0 + 0.2) / 2, (peakH + eavesH) / 2 - 0.02, (-4.0 + 0.2) / 2]);
  valleyMesh.lookAt(0.2, eavesH, 0.2);

  const ribStep = 1.1;
  for (let rx = -3.2; rx <= 7.6; rx += ribStep) {
    addBox(sub, 0.08, 0.06, 3.8, 'TileRidge', [rx, (peakH + eavesH) / 2, -4.0 - 1.9], [-0.36, 0, 0]);
    addBox(sub, 0.08, 0.06, 3.8, 'TileRidge', [rx, (peakH + eavesH) / 2, -4.0 + 1.9], [0.36, 0, 0]);
  }
  for (let rz = -3.2; rz <= 7.6; rz += ribStep) {
    addBox(sub, 3.8, 0.06, 0.08, 'TileRidge', [-4.0 - 1.9, (peakH + eavesH) / 2, rz], [0, 0, 0.36]);
    addBox(sub, 3.8, 0.06, 0.08, 'TileRidge', [-4.0 + 1.9, (peakH + eavesH) / 2, rz], [0, 0, -0.36]);
  }

  const rotMap = {
    BR: 0,
    BL: -Math.PI / 2,
    TL: Math.PI,
    TR: Math.PI / 2,
  };
  sub.rotation.y = rotMap[missingSlot] || 0;

  root.add(sub);
  return root;
}

/* 构建 4 房四水归堂回字形大青瓦顶 */
function createWatersideQuadMiteredTileRoof() {
  const roof = new THREE.Group();
  roof.name = 'waterside_quad_mitered_tile_roof';

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;
  const innerEavesH = 2.92;
  const stepH = 0.36;

  addBox(roof, 16.4, 0.16, 7.2, 'WoodDark', [0, baseH + 0.08, -4.6]);
  addBox(roof, 16.4, 0.16, 7.2, 'WoodDark', [0, baseH + 0.08, 4.6]);
  addBox(roof, 7.2, 0.16, 2.0, 'WoodDark', [-4.6, baseH + 0.08, 0]);
  addBox(roof, 7.2, 0.16, 2.0, 'WoodDark', [4.6, baseH + 0.08, 0]);

  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.20, t);
    const dOut = THREE.MathUtils.lerp(4.2, 0.425, t);
    const dIn = THREE.MathUtils.lerp(3.0, 0.425, t);
    const span = 2 * (4.0 + dOut);
    const thick = dOut + dIn;
    const off = (dIn - dOut) / 2;

    addBox(roof, span, stepH, thick, 'TileRoof', [0, curY, -4.0 + off]);
    addBox(roof, span, stepH, thick, 'TileRoof', [0, curY, 4.0 - off]);
    addBox(roof, thick, stepH, span, 'TileRoof', [-4.0 + off, curY, 0]);
    addBox(roof, thick, stepH, span, 'TileRoof', [4.0 - off, curY, 0]);
  }

  addBox(roof, 16.4 + 0.12, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, -8.2]);
  addBox(roof, 16.4 + 0.12, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, 8.2]);
  addBox(roof, 0.22, 0.08, 16.4 + 0.12, 'TileEaves', [-8.2, eavesH + 0.04, 0]);
  addBox(roof, 0.22, 0.08, 16.4 + 0.12, 'TileEaves', [8.2, eavesH + 0.04, 0]);

  addBox(roof, 2.4, 0.08, 0.18, 'TileEaves', [0, innerEavesH + 0.04, -1.0]);
  addBox(roof, 2.4, 0.08, 0.18, 'TileEaves', [0, innerEavesH + 0.04, 1.0]);
  addBox(roof, 0.18, 0.08, 2.0, 'TileEaves', [-1.0, innerEavesH + 0.04, 0]);
  addBox(roof, 0.18, 0.08, 2.0, 'TileEaves', [1.0, innerEavesH + 0.04, 0]);

  addBox(roof, 8.0, 0.28, 0.65, 'TileRidge', [0, peakH, -4.0]);
  addBox(roof, 8.0, 0.28, 0.65, 'TileRidge', [0, peakH, 4.0]);
  addBox(roof, 0.65, 0.28, 7.35, 'TileRidge', [-4.0, peakH, 0]);
  addBox(roof, 0.65, 0.28, 7.35, 'TileRidge', [4.0, peakH, 0]);

  const cornerCoords = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
  for (const [cx, cz] of cornerCoords) {
    addBox(roof, 0.85, 0.32, 0.85, 'TileRidge', [cx, peakH + 0.02, cz]);
    addCone(roof, 0.18, 0.32, 4, 'TileRidge', [cx, peakH + 0.28, cz]);
  }
  addCone(roof, 0.14, 0.24, 6, 'TileRidge', [0, peakH + 0.22, -4.0]);
  addCone(roof, 0.14, 0.24, 6, 'TileRidge', [0, peakH + 0.22, 4.0]);
  addCone(roof, 0.14, 0.24, 6, 'TileRidge', [-4.0, peakH + 0.22, 0]);
  addCone(roof, 0.14, 0.24, 6, 'TileRidge', [4.0, peakH + 0.22, 0]);

  return roof;
}

/* 连续平滑大屋顶 (单层屋平滑接续为大屋顶，双层楼阁 */
function createConnectedWatersideCompoundRoof(roomSlots, slots = {}) {
  const roof = new THREE.Group();
  roof.name = 'connected_compound_roof';

  const singleStorySlots = roomSlots.filter((s) => !isRoom2UnitId(slots[s]));
  const twoStorySlots = roomSlots.filter((s) => isRoom2UnitId(slots[s]));
  const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };

  // 1. 单层房屋顶连通 (标高 Y = 0)
  const singleSet = new Set(singleStorySlots);
  if (singleStorySlots.length === 1) {
    const [cx, cz] = coords[singleStorySlots[0]];
    roof.add(createWatersideTileRoof(cx, cz, 8.4, 8.4, 5.2, 'X'));
  } else if (singleStorySlots.length === 2) {
    if (singleSet.has('TL') && singleSet.has('TR')) {
      roof.add(createWatersideTileRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
    } else if (singleSet.has('BL') && singleSet.has('BR')) {
      roof.add(createWatersideTileRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
    } else if (singleSet.has('TL') && singleSet.has('BL')) {
      roof.add(createWatersideTileRoof(-4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else if (singleSet.has('TR') && singleSet.has('BR')) {
      roof.add(createWatersideTileRoof(4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else {
      for (const s of singleStorySlots) {
        const [cx, cz] = coords[s];
        roof.add(createWatersideTileRoof(cx, cz, 8.4, 8.4, 5.2, 'X'));
      }
    }
  } else if (singleStorySlots.length === 3) {
    const missingSlot = ['TL', 'TR', 'BL', 'BR'].find((s) => !singleSet.has(s));
    roof.add(createWatersideLShapedTileRoof(missingSlot));
  } else if (singleStorySlots.length === 4) {
    roof.add(createWatersideQuadMiteredTileRoof());
  }

  // 2. 双层楼阁屋顶自动连通接续 (标高提升 Y =
  const twoSet = new Set(twoStorySlots);
  if (twoStorySlots.length === 1) {
    const [cx, cz] = coords[twoStorySlots[0]];
    const r = createWatersideTileRoof(cx, cz, 8.4, 8.4, 5.2, 'X');
    r.position.y = 2.25;
    roof.add(r);
  } else if (twoStorySlots.length === 2) {
    if (twoSet.has('TL') && twoSet.has('TR')) {
      const r = createWatersideTileRoof(0, -4, 16.4, 8.4, 13.2, 'X');
      r.position.y = 2.25;
      roof.add(r);
    } else if (twoSet.has('BL') && twoSet.has('BR')) {
      const r = createWatersideTileRoof(0, 4, 16.4, 8.4, 13.2, 'X');
      r.position.y = 2.25;
      roof.add(r);
    } else if (twoSet.has('TL') && twoSet.has('BL')) {
      const r = createWatersideTileRoof(-4, 0, 8.4, 16.4, 13.2, 'Z');
      r.position.y = 2.25;
      roof.add(r);
    } else if (twoSet.has('TR') && twoSet.has('BR')) {
      const r = createWatersideTileRoof(4, 0, 8.4, 16.4, 13.2, 'Z');
      r.position.y = 2.25;
      roof.add(r);
    } else {
      for (const s of twoStorySlots) {
        const [cx, cz] = coords[s];
        const r = createWatersideTileRoof(cx, cz, 8.4, 8.4, 5.2, 'X');
        r.position.y = 2.25;
        roof.add(r);
      }
    }
  } else if (twoStorySlots.length === 3) {
    const missingSlot = ['TL', 'TR', 'BL', 'BR'].find((s) => !twoSet.has(s));
    const r = createWatersideLShapedTileRoof(missingSlot);
    r.position.y = 2.25;
    roof.add(r);
  } else if (twoStorySlots.length === 4) {
    const r = createWatersideQuadMiteredTileRoof();
    r.position.y = 2.25;
    roof.add(r);
  }

  return roof;
}

/* 组装合宅连贯外围腰檐 (无缝连通外立面，彻底移除室 */
function createCompoundWatersideWaistEaves(roomSlots, slots = {}) {
  const eavesGroup = new THREE.Group();
  eavesGroup.name = 'connected_waist_eaves';

  const twoStorySlots = roomSlots.filter((s) => isRoom2UnitId(slots[s]));
  if (twoStorySlots.length === 0) return eavesGroup;

  const twoSet = new Set(twoStorySlots);
  const roomSet = new Set(roomSlots);

  function addWaistEaveX(xMin, xMax, cz, facingDir) {
    const len = xMax - xMin;
    const cx = (xMin + xMax) / 2;
    const dripZ = cz + facingDir * 0.40;
    const tileZ = cz + facingDir * 0.18;
    const ridgeZ = cz - facingDir * 0.15;
    const rafterZ = cz + facingDir * 0.12;

    addBox(eavesGroup, len, 0.07, 0.86, 'WoodDark', [cx, 2.60, rafterZ]);
    addBox(eavesGroup, len + 0.16, 0.06, 0.20, 'TileEaves', [cx, 2.645, dripZ]);
    addBox(eavesGroup, len + 0.06, 0.08, 0.72, 'TileRoof', [cx, 2.71, tileZ]);
    addBox(eavesGroup, len + 0.10, 0.06, 0.22, 'TileRidge', [cx, 2.77, ridgeZ]);
  }

  function addWaistEaveZ(zMin, zMax, cx, facingDir) {
    const len = zMax - zMin;
    const cz = (zMin + zMax) / 2;
    const dripX = cx + facingDir * 0.40;
    const tileX = cx + facingDir * 0.18;
    const ridgeX = cx - facingDir * 0.15;
    const rafterX = cx + facingDir * 0.12;

    addBox(eavesGroup, 0.86, 0.07, len, 'WoodDark', [rafterX, 2.60, cz]);
    addBox(eavesGroup, 0.20, 0.06, len + 0.16, 'TileEaves', [dripX, 2.645, cz]);
    addBox(eavesGroup, 0.72, 0.08, len + 0.06, 'TileRoof', [tileX, 2.71, cz]);
    addBox(eavesGroup, 0.22, 0.06, len + 0.10, 'TileRidge', [ridgeX, 2.77, cz]);
  }

  // 1. 北侧外墙腰檐 (Z = -7.60, 朝向
  if (twoSet.has('TL') && twoSet.has('TR')) {
    addWaistEaveX(-8.0, 8.0, -7.60, -1);
  } else if (twoSet.has('TL')) {
    addWaistEaveX(-8.0, 0.0, -7.60, -1);
  } else if (twoSet.has('TR')) {
    addWaistEaveX(0.0, 8.0, -7.60, -1);
  }

  // 2. 南侧外墙腰檐 (Z = 7.60, 朝向 +
  if (twoSet.has('BL') && twoSet.has('BR')) {
    addWaistEaveX(-8.0, 8.0, 7.60, 1);
  } else if (twoSet.has('BL')) {
    addWaistEaveX(-8.0, 0.0, 7.60, 1);
  } else if (twoSet.has('BR')) {
    addWaistEaveX(0.0, 8.0, 7.60, 1);
  }

  // 3. 西侧外墙腰檐 (X = -7.60, 朝向
  if (twoSet.has('TL') && twoSet.has('BL')) {
    addWaistEaveZ(-8.0, 8.0, -7.60, -1);
  } else if (twoSet.has('TL')) {
    addWaistEaveZ(-8.0, 0.0, -7.60, -1);
  } else if (twoSet.has('BL')) {
    addWaistEaveZ(0.0, 8.0, -7.60, -1);
  }

  // 4. 东侧外墙腰檐 (X = 7.60, 朝向 +
  if (twoSet.has('TR') && twoSet.has('BR')) {
    addWaistEaveZ(-8.0, 8.0, 7.60, 1);
  } else if (twoSet.has('TR')) {
    addWaistEaveZ(-8.0, 0.0, 7.60, 1);
  } else if (twoSet.has('BR')) {
    addWaistEaveZ(0.0, 8.0, 7.60, 1);
  }

  // 5. 内侧院落朝向腰檐 (仅当面对院落时生成，绝不
  if (twoSet.has('TL') && !roomSet.has('BL')) {
    addWaistEaveX(-8.0, 0.0, -0.40, 1);
  }
  if (twoSet.has('TR') && !roomSet.has('BR')) {
    addWaistEaveX(0.0, 8.0, -0.40, 1);
  }
  if (twoSet.has('BL') && !roomSet.has('TL')) {
    addWaistEaveX(-8.0, 0.0, 0.40, -1);
  }
  if (twoSet.has('BR') && !roomSet.has('TR')) {
    addWaistEaveX(0.0, 8.0, 0.40, -1);
  }
  if (twoSet.has('TL') && !roomSet.has('TR')) {
    addWaistEaveZ(-8.0, 0.0, -0.40, 1);
  }
  if (twoSet.has('TR') && !roomSet.has('TL')) {
    addWaistEaveZ(-8.0, 0.0, 0.40, -1);
  }
  if (twoSet.has('BL') && !roomSet.has('BR')) {
    addWaistEaveZ(0.0, 8.0, -0.40, 1);
  }
  if (twoSet.has('BR') && !roomSet.has('BL')) {
    addWaistEaveZ(0.0, 8.0, 0.40, -1);
  }

  return eavesGroup;
}

/* 二层双层楼阁墙体、楼板与回廊连接桥 (填补相邻双层 */
function createCompoundWatersideL2Bridges(twoStorySlots, roomSlots = []) {
  const bridge = new THREE.Group();
  bridge.name = 'connecting_l2_bridges';
  const twoStorySet = new Set(twoStorySlots);
  const beamY2 = 4.80;
  const railingH = 0.65;
  const railY = 2.86 + railingH / 2;

  // 1. 北侧水平连通 (TL + TR 均为双层楼阁
  if (twoStorySet.has('TL') && twoStorySet.has('TR')) {
    // 跨格位木楼板缝合 (填补 X: [-0.5, 0.
    addBox(bridge, 1.0, 0.12, 7.2, 'WoodPlank', [0, 2.80, -4]);

    // 北外立面外墙缝合 (封闭 X: [-1.02, 1
    addBox(bridge, 2.04, 0.16, 0.20, 'WoodTimber', [0, beamY2, -7.1]);
    addBox(bridge, 2.04, 1.86, 0.24, 'WallPlaster', [0, 3.79, -7.1]);

    // 南侧：若南侧无两间相连的双层房，则封闭二层室内南墙
    if (!twoStorySet.has('BL') || !twoStorySet.has('BR')) {
      addBox(bridge, 2.04, 0.16, 0.20, 'WoodTimber', [0, beamY2, -0.9]);
      addBox(bridge, 2.04, 1.86, 0.24, 'WallPlaster', [0, 3.79, -0.9]);

      // 南外廊美人靠雕花木栏杆贯通
      addBox(bridge, 1.30, 0.08, 0.08, 'WoodDark', [0, 2.86 + railingH, -0.45]);
      addBox(bridge, 1.30, 0.08, 0.08, 'WoodDark', [0, 2.86 + 0.10, -0.45]);
      addBox(bridge, 0.06, railingH + 0.05, 0.06, 'WoodTimber', [0, railY, -0.45]);
    }
  }

  // 2. 南侧水平连通 (BL + BR 均为双层楼阁
  if (twoStorySet.has('BL') && twoStorySet.has('BR')) {
    // 跨格位木楼板缝合
    addBox(bridge, 1.0, 0.12, 7.2, 'WoodPlank', [0, 2.80, 4]);

    // 南外立面外墙缝合
    addBox(bridge, 2.04, 0.16, 0.20, 'WoodTimber', [0, beamY2, 7.1]);
    addBox(bridge, 2.04, 1.86, 0.24, 'WallPlaster', [0, 3.79, 7.1]);

    // 北向内侧若无北侧双层大套间，则封闭二层内墙
    if (!twoStorySet.has('TL') || !twoStorySet.has('TR')) {
      addBox(bridge, 2.04, 0.16, 0.20, 'WoodTimber', [0, beamY2, 0.9]);
      addBox(bridge, 2.04, 1.86, 0.24, 'WallPlaster', [0, 3.79, 0.9]);
    }
  }

  // 3. 西侧垂直连通 (TL + BL 均为双层楼阁
  if (twoStorySet.has('TL') && twoStorySet.has('BL')) {
    // 跨格位木楼板缝合
    addBox(bridge, 7.2, 0.12, 1.0, 'WoodPlank', [-4, 2.80, 0]);

    // 西外立面外墙缝合
    addBox(bridge, 0.20, 0.16, 2.04, 'WoodTimber', [-7.1, beamY2, 0]);
    addBox(bridge, 0.24, 1.86, 2.04, 'WallPlaster', [-7.1, 3.79, 0]);

    // 东向内侧若无东侧双层套间，则封闭二层内墙
    if (!twoStorySet.has('TR') || !twoStorySet.has('BR')) {
      addBox(bridge, 0.20, 0.16, 2.04, 'WoodTimber', [-0.9, beamY2, 0]);
      addBox(bridge, 0.24, 1.86, 2.04, 'WallPlaster', [-0.9, 3.79, 0]);
    }
  }

  // 4. 东侧垂直连通 (TR + BR 均为双层楼阁
  if (twoStorySet.has('TR') && twoStorySet.has('BR')) {
    // 跨格位木楼板缝合
    addBox(bridge, 7.2, 0.12, 1.0, 'WoodPlank', [4, 2.80, 0]);

    // 东外立面外墙缝合
    addBox(bridge, 0.20, 0.16, 2.04, 'WoodTimber', [7.1, beamY2, 0]);
    addBox(bridge, 0.24, 1.86, 2.04, 'WallPlaster', [7.1, 3.79, 0]);

    // 西向内侧若无西侧双层套间，则封闭二层内墙
    if (!twoStorySet.has('TL') || !twoStorySet.has('BL')) {
      addBox(bridge, 0.20, 0.16, 2.04, 'WoodTimber', [0.9, beamY2, 0]);
      addBox(bridge, 0.24, 1.86, 2.04, 'WallPlaster', [0.9, 3.79, 0]);
    }
  }

  // 5. 多栋二层转角中心楼板补齐与承重柱 (3间或4
  if (twoStorySlots.length >= 3) {
    addBox(bridge, 1.0, 0.12, 1.0, 'WoodPlank', [0, 2.80, 0]);

    // L 型内转角立柱（消除拐角处悬空与穿透空隙）
    if (twoStorySet.has('TL') && twoStorySet.has('TR') && twoStorySet.has('BR') && !twoStorySet.has('BL')) {
      addCyl(bridge, 0.14, 0.16, 1.95, 8, 'WoodTimber', [0.9, 2.86 + 1.95 / 2, -0.9]);
    }
    if (twoStorySet.has('TL') && twoStorySet.has('TR') && twoStorySet.has('BL') && !twoStorySet.has('BR')) {
      addCyl(bridge, 0.14, 0.16, 1.95, 8, 'WoodTimber', [-0.9, 2.86 + 1.95 / 2, -0.9]);
    }
    if (twoStorySet.has('TR') && twoStorySet.has('BR') && twoStorySet.has('BL') && !twoStorySet.has('TL')) {
      addCyl(bridge, 0.14, 0.16, 1.95, 8, 'WoodTimber', [0.9, 2.86 + 1.95 / 2, 0.9]);
    }
    if (twoStorySet.has('TL') && twoStorySet.has('BL') && twoStorySet.has('BR') && !twoStorySet.has('TR')) {
      addCyl(bridge, 0.14, 0.16, 1.95, 8, 'WoodTimber', [-0.9, 2.86 + 1.95 / 2, 0.9]);
    }
  }

  return bridge;
}

/* 封闭墙体非门开洞 */
function makeWatersideWallSolidWindow(roomGroup, wallName = 'wall_south') {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;
  const door = wall.getObjectByName('airtight_unbolted_door');
  const steps = wall.getObjectByName('entrance_steps');
  if (door) wall.remove(door);
  if (steps) wall.remove(steps);

  if (wallName === 'wall_south') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.40, 3.4]);
    addBox(wall, 2.24, 1.86, 0.30, 'WallPlaster', [0, 1.53, 3.4]);
    addWatersideLatticeWindow(wall, 1.4, 1.1, 0.38, [0, 1.40, 3.4], [0, 0, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
    addBox(wall, 2.24, 1.86, 0.30, 'WallPlaster', [0, 1.53, -3.4]);
    addWatersideLatticeWindow(wall, 1.4, 1.1, 0.38, [0, 1.40, -3.4], [0, Math.PI, 0]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [3.4, 0.40, 0]);
    addBox(wall, 0.30, 1.86, 2.24, 'WallPlaster', [3.4, 1.53, 0]);
    addWatersideLatticeWindow(wall, 1.4, 1.1, 0.38, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [-3.4, 0.40, 0]);
    addBox(wall, 0.30, 1.86, 2.24, 'WallPlaster', [-3.4, 1.53, 0]);
    addWatersideLatticeWindow(wall, 1.4, 1.1, 0.38, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  }
}

/* 安装通院主门洞与青石踏步 */
function setWatersideCourtyardDoor(roomGroup, wallName) {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;

  const wallH = 2.26;
  const wallY = 0.20 + wallH / 2;
  const beamY = 2.56;

  while (wall.children.length > 0) {
    wall.remove(wall.children[0]);
  }

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';

  if (wallName === 'wall_south') {
    addBox(wall, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 3.4]);
    addBox(wall, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.40, 3.4]);
    addBox(wall, 2.12, 1.86, 0.30, 'WallPlaster', [-2.16, 1.53, 3.4]);
    addBox(wall, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.40, 3.4]);
    addBox(wall, 2.12, 1.86, 0.30, 'WallPlaster', [2.16, 1.53, 3.4]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [-2.16, 1.40, 3.4]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [2.16, 1.40, 3.4]);
    addWatersideDoorway(wall, [0, wallY, 3.4]);
    addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.24, 0.20, 6.56, 'WoodTimber', [3.4, beamY, 0]);
    addBox(wall, 0.32, 0.40, 2.12, 'BrickBase', [3.4, 0.40, -2.16]);
    addBox(wall, 0.30, 1.86, 2.12, 'WallPlaster', [3.4, 1.53, -2.16]);
    addBox(wall, 0.32, 0.40, 2.12, 'BrickBase', [3.4, 0.40, 2.16]);
    addBox(wall, 0.30, 1.86, 2.12, 'WallPlaster', [3.4, 1.53, 2.16]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [3.4, 1.40, -2.16], [0, Math.PI / 2, 0]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [3.4, 1.40, 2.16], [0, Math.PI / 2, 0]);
    addWatersideDoorway(wall, [3.4, wallY, 0], [0, Math.PI / 2, 0]);
    addBox(steps, 0.35, 0.12, 2.4, 'Stone', [3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'Stone', [4.125, 0.095, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.24, 0.20, 6.56, 'WoodTimber', [-3.4, beamY, 0]);
    addBox(wall, 0.32, 0.40, 2.12, 'BrickBase', [-3.4, 0.40, -2.16]);
    addBox(wall, 0.30, 1.86, 2.12, 'WallPlaster', [-3.4, 1.53, -2.16]);
    addBox(wall, 0.32, 0.40, 2.12, 'BrickBase', [-3.4, 0.40, 2.16]);
    addBox(wall, 0.30, 1.86, 2.12, 'WallPlaster', [-3.4, 1.53, 2.16]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [-3.4, 1.40, -2.16], [0, -Math.PI / 2, 0]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [-3.4, 1.40, 2.16], [0, -Math.PI / 2, 0]);
    addWatersideDoorway(wall, [-3.4, wallY, 0], [0, -Math.PI / 2, 0]);
    addBox(steps, 0.35, 0.12, 2.4, 'Stone', [-3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'Stone', [-4.125, 0.095, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -3.4]);
    addBox(wall, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.40, -3.4]);
    addBox(wall, 2.12, 1.86, 0.30, 'WallPlaster', [-2.16, 1.53, -3.4]);
    addBox(wall, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.40, -3.4]);
    addBox(wall, 2.12, 1.86, 0.30, 'WallPlaster', [2.16, 1.53, -3.4]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [-2.16, 1.40, -3.4], [0, Math.PI, 0]);
    addWatersideLatticeWindow(wall, 1.1, 1.0, 0.38, [2.16, 1.40, -3.4], [0, Math.PI, 0]);
    addWatersideDoorway(wall, [0, wallY, -3.4], [0, Math.PI, 0]);
    addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, -3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, -4.125]);
  }
}

/* 单体院落基础四方粉墙黛瓦矮围墙 (独立预览自带，1 */
function addStandaloneWatersideYardFence(group) {
  const fence = new THREE.Group();
  fence.name = 'standalone_fence';

  const borders = [
    { p: [0, -3.85], s: [7.8, 0.28] },
    { p: [0, 3.85], s: [7.8, 0.28] },
    { p: [-3.85, 0], s: [0.28, 7.8] },
    { p: [3.85, 0], s: [0.28, 7.8] },
  ];

  for (const b of borders) {
    const isX = b.s[0] >= b.s[1];
    const len = isX ? b.s[0] : b.s[1];
    const thick = isX ? b.s[1] : b.s[0];

    addBox(fence, isX ? len : thick, 0.25, isX ? thick : len, 'Stone', [b.p[0], 0.225, b.p[1]]);
    addBox(fence, isX ? len : thick * 0.90, 1.03, isX ? thick * 0.90 : len, 'WallPlaster', [b.p[0], 0.865, b.p[1]]);
    addBox(fence, isX ? len : thick + 0.08, 0.10, isX ? thick + 0.08 : len, 'TileRoof', [b.p[0], 1.41, b.p[1]]);
    addBox(fence, isX ? len : thick * 0.55, 0.06, isX ? thick * 0.55 : len, 'TileRidge', [b.p[0], 1.49, b.p[1]]);
  }

  const corners = [
    [-3.85, -3.85],
    [3.85, -3.85],
    [-3.85, 3.85],
    [3.85, 3.85],
  ];
  for (const [cx, cz] of corners) {
    addBox(fence, 0.38, 1.45, 0.38, 'Stone', [cx, 0.10 + 1.45 / 2, cz]);
    addCone(fence, 0.16, 0.25, 4, 'TileRidge', [cx, 0.10 + 1.45 + 0.12, cz]);
  }

  group.add(fence);
  return fence;
}

/* 16x16 智能合并院落外围连续粉墙黛瓦围墙 */
function createMergedWatersidePerimeterWall(yardSlots, gaps = []) {
  const wallGroup = new THREE.Group();
  wallGroup.name = 'merged_perimeter_wall';

  const yardSet = new Set(yardSlots);
  const gapSet = new Set(gaps);
  const capY = 1.43;

  function addWallPart(sizeX, sizeZ, pos) {
    const isX = sizeX >= sizeZ;
    addBox(wallGroup, sizeX, 0.25, sizeZ, 'Stone', [pos[0], 0.225, pos[2]]);
    addBox(wallGroup, isX ? sizeX : sizeX * 0.88, 1.00, isX ? sizeZ * 0.88 : sizeZ, 'WallPlaster', [pos[0], 0.85, pos[2]]);
    addBox(wallGroup, isX ? sizeX + 0.12 : sizeX + 0.20, 0.12, isX ? sizeZ + 0.20 : sizeZ + 0.12, 'TileRoof', [pos[0], capY, pos[2]]);
    addBox(wallGroup, isX ? sizeX + 0.12 : sizeX * 0.6, 0.08, isX ? sizeZ * 0.6 : sizeZ + 0.12, 'TileRidge', [pos[0], capY + 0.06, pos[2]]);
  }

  function addCornerPillar(cx, cz) {
    addBox(wallGroup, 0.38, 1.45, 0.38, 'Stone', [cx, 0.825, cz]);
    addCone(wallGroup, 0.18, 0.26, 4, 'TileRidge', [cx, 1.55 + 0.13, cz], [0, Math.PI / 4, 0]);
  }

  const CORNERS = {
    TL: [-7.85, -7.85],
    TR: [7.85, -7.85],
    BL: [-7.85, 7.85],
    BR: [7.85, 7.85],
  };
  for (const s of yardSlots) {
    if (CORNERS[s]) addCornerPillar(...CORNERS[s]);
  }

  const nTL = yardSet.has('TL'), nTR = yardSet.has('TR');
  if (nTL && nTR) {
    if (gapSet.has('wall_north')) {
      addWallPart(6.65, 0.28, [-4.525, 0, -7.85]);
      addWallPart(6.65, 0.28, [4.525, 0, -7.85]);
      addCornerPillar(-1.2, -7.85);
      addCornerPillar(1.2, -7.85);
      addBox(wallGroup, 2.4, 0.12, 0.38, 'Stone', [0, 0.06, -7.85]);
    } else {
      addWallPart(15.7, 0.28, [0, 0, -7.85]);
    }
  } else if (nTL) {
    addWallPart(7.85, 0.28, [-3.925, 0, -7.85]);
    addWallPart(0.28, 0.45, [0, 0, -7.625]);
    addWallPart(0.60, 0.28, [0.30, 0, -7.4]);
    addCornerPillar(0, -7.85);
  } else if (nTR) {
    addWallPart(7.85, 0.28, [3.925, 0, -7.85]);
    addWallPart(0.28, 0.45, [0, 0, -7.625]);
    addWallPart(0.60, 0.28, [-0.30, 0, -7.4]);
    addCornerPillar(0, -7.85);
  }

  const sBL = yardSet.has('BL'), sBR = yardSet.has('BR');
  if (sBL && sBR) {
    if (gapSet.has('wall_south')) {
      addWallPart(6.65, 0.28, [-4.525, 0, 7.85]);
      addWallPart(6.65, 0.28, [4.525, 0, 7.85]);
      addCornerPillar(-1.2, 7.85);
      addCornerPillar(1.2, 7.85);
      addBox(wallGroup, 2.4, 0.12, 0.38, 'Stone', [0, 0.06, 7.85]);
    } else {
      addWallPart(15.7, 0.28, [0, 0, 7.85]);
    }
  } else if (sBL) {
    addWallPart(7.85, 0.28, [-3.925, 0, 7.85]);
    addWallPart(0.28, 0.45, [0, 0, 7.625]);
    addWallPart(0.60, 0.28, [0.30, 0, 7.4]);
    addCornerPillar(0, 7.85);
  } else if (sBR) {
    addWallPart(7.85, 0.28, [3.925, 0, 7.85]);
    addWallPart(0.28, 0.45, [0, 0, 7.625]);
    addWallPart(0.60, 0.28, [-0.30, 0, 7.4]);
    addCornerPillar(0, 7.85);
  }

  const wTL = yardSet.has('TL'), wBL = yardSet.has('BL');
  if (wTL && wBL) {
    if (gapSet.has('wall_west')) {
      addWallPart(0.28, 6.65, [-7.85, 0, -4.525]);
      addWallPart(0.28, 6.65, [-7.85, 0, 4.525]);
      addCornerPillar(-7.85, -1.2);
      addCornerPillar(-7.85, 1.2);
      addBox(wallGroup, 0.38, 0.12, 2.4, 'Stone', [-7.85, 0.06, 0]);
    } else {
      addWallPart(0.28, 15.7, [-7.85, 0, 0]);
    }
  } else if (wTL) {
    addWallPart(0.28, 7.85, [-7.85, 0, -3.925]);
    addWallPart(0.45, 0.28, [-7.625, 0, 0]);
    addWallPart(0.28, 0.60, [-7.4, 0, 0.30]);
    addCornerPillar(-7.85, 0);
  } else if (wBL) {
    addWallPart(0.28, 7.85, [-7.85, 0, 3.925]);
    addWallPart(0.45, 0.28, [-7.625, 0, 0]);
    addWallPart(0.28, 0.60, [-7.4, 0, -0.30]);
    addCornerPillar(-7.85, 0);
  }

  const eTR = yardSet.has('TR'), eBR = yardSet.has('BR');
  if (eTR && eBR) {
    if (gapSet.has('wall_east')) {
      addWallPart(0.28, 6.65, [7.85, 0, -4.525]);
      addWallPart(0.28, 6.65, [7.85, 0, 4.525]);
      addCornerPillar(7.85, -1.2);
      addCornerPillar(7.85, 1.2);
      addBox(wallGroup, 0.38, 0.12, 2.4, 'Stone', [7.85, 0.06, 0]);
    } else {
      addWallPart(0.28, 15.7, [7.85, 0, 0]);
    }
  } else if (eTR) {
    addWallPart(0.28, 7.85, [7.85, 0, -3.925]);
    addWallPart(0.45, 0.28, [7.625, 0, 0]);
    addWallPart(0.28, 0.60, [7.4, 0, 0.30]);
    addCornerPillar(7.85, 0);
  } else if (eBR) {
    addWallPart(0.28, 7.85, [7.85, 0, 3.925]);
    addWallPart(0.45, 0.28, [7.625, 0, 0]);
    addWallPart(0.28, 0.60, [7.4, 0, -0.30]);
    addCornerPillar(7.85, 0);
  }

  return wallGroup;
}

/* 房单元墙体与基座连接桥 */
function createCompoundWatersideBridges(roomSlots) {
  const bridge = new THREE.Group();
  bridge.name = 'connecting_room_walls';
  const roomSet = new Set(roomSlots);
  const beamY = 2.56;

  if (roomSet.has('TL') && roomSet.has('TR')) {
    addBox(bridge, 1.0, 0.15, 7.2, 'Stone', [0, 0.125, -4]);
    addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, -7.4]);
    addBox(bridge, 1.0, 1.86, 0.30, 'WallPlaster', [0, 1.53, -7.4]);
    addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -7.4]);
    if (!roomSet.has('BL') || !roomSet.has('BR')) {
      addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, -0.6]);
      addBox(bridge, 1.0, 1.86, 0.30, 'WallPlaster', [0, 1.53, -0.6]);
      addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -0.6]);
    }
  }

  if (roomSet.has('BL') && roomSet.has('BR')) {
    addBox(bridge, 1.0, 0.15, 7.2, 'Stone', [0, 0.125, 4]);
    addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, 7.4]);
    addBox(bridge, 1.0, 1.86, 0.30, 'WallPlaster', [0, 1.53, 7.4]);
    addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 7.4]);
    if (!roomSet.has('TL') || !roomSet.has('TR')) {
      addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, 0.6]);
      addBox(bridge, 1.0, 1.86, 0.30, 'WallPlaster', [0, 1.53, 0.6]);
      addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 0.6]);
    }
  }

  if (roomSet.has('TL') && roomSet.has('BL')) {
    addBox(bridge, 7.2, 0.15, 1.0, 'Stone', [-4, 0.125, 0]);
    addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [-7.4, 0.40, 0]);
    addBox(bridge, 0.30, 1.86, 1.0, 'WallPlaster', [-7.4, 1.53, 0]);
    addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [-7.4, beamY, 0]);
    if (!roomSet.has('TR') || !roomSet.has('BR')) {
      addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [-0.6, 0.40, 0]);
      addBox(bridge, 0.30, 1.86, 1.0, 'WallPlaster', [-0.6, 1.53, 0]);
      addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [-0.6, beamY, 0]);
    }
  }

  if (roomSet.has('TR') && roomSet.has('BR')) {
    addBox(bridge, 7.2, 0.15, 1.0, 'Stone', [4, 0.125, 0]);
    addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [7.4, 0.40, 0]);
    addBox(bridge, 0.30, 1.86, 1.0, 'WallPlaster', [7.4, 1.53, 0]);
    addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [7.4, beamY, 0]);
    if (!roomSet.has('TL') || !roomSet.has('BL')) {
      addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [0.6, 0.40, 0]);
      addBox(bridge, 0.30, 1.86, 1.0, 'WallPlaster', [0.6, 1.53, 0]);
      addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [0.6, beamY, 0]);
    }
  }

  return bridge;
}

// 3. 房基础骨架 (单层屋)
function buildBaseWatersideRoomStructure(options = {}) {
  const group = new THREE.Group();

  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);
  addBox(group, 7.2, 0.15, 7.2, 'Stone', [0, 0.125, 0]);

  const postH = 2.22;
  const postY = 0.24 + postH / 2;
  const postCoords = [
    [-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4],
  ];

  const pillarGroup = new THREE.Group();
  pillarGroup.name = 'pillars';
  for (const [px, pz] of postCoords) {
    addBox(pillarGroup, 0.44, 0.04, 0.44, 'Stone', [px, 0.22, pz]);
    addCyl(pillarGroup, 0.19, 0.19, postH, 12, 'WoodTimber', [px, postY, pz]);
  }
  group.add(pillarGroup);

  const wallH = 2.26;
  const wallY = 0.20 + wallH / 2;
  const beamY = 2.56;

  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -3.4]);
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
  addBox(wallNorth, 6.44, 1.86, 0.30, 'WallPlaster', [0, 1.53, -3.4]);
  addWatersideLatticeWindow(wallNorth, 1.8, 0.7, 0.38, [0, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodTimber', [-3.4, beamY, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.40, 0]);
  addBox(wallWest, 0.30, 1.86, 6.44, 'WallPlaster', [-3.4, 1.53, 0]);
  addWatersideLatticeWindow(wallWest, 1.6, 1.1, 0.38, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0], { extraGrid: true });
  group.add(wallWest);

  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodTimber', [3.4, beamY, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.40, 0]);
  addBox(wallEast, 0.30, 1.86, 6.44, 'WallPlaster', [3.4, 1.53, 0]);
  addWatersideLatticeWindow(wallEast, 1.6, 1.1, 0.38, [3.4, 1.40, 0], [0, Math.PI / 2, 0], { extraGrid: true });
  group.add(wallEast);

  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.40, 3.4]);
  addBox(wallSouth, 2.12, 1.86, 0.30, 'WallPlaster', [-2.16, 1.53, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.40, 3.4]);
  addBox(wallSouth, 2.12, 1.86, 0.30, 'WallPlaster', [2.16, 1.53, 3.4]);

  if (options.proppedFront) {
    addWatersideLatticeWindow(wallSouth, 1.1, 1.0, 0.38, [-2.16, 1.40, 3.4], [0, 0, 0], { propped: true });
  } else {
    addWatersideLatticeWindow(wallSouth, 1.1, 1.0, 0.38, [-2.16, 1.40, 3.4]);
  }
  addWatersideLatticeWindow(wallSouth, 1.1, 1.0, 0.38, [2.16, 1.40, 3.4]);

  addWatersideDoorway(wallSouth, [0, wallY, 3.4]);

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
  addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  const lightSocket1 = new THREE.Group();
  lightSocket1.name = 'socket_light_house_1';
  lightSocket1.position.set(3.4, 2.50, 2.8);
  group.add(lightSocket1);

  return group;
}

// 4. 单层屋单位实例化 (5 种考究水乡单层瓦房)
function buildRoom1Main() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_2002_room_1_main';

  addBox(room, 6.8, 0.14, 0.08, 'WoodDark', [0, 2.38, 3.45]);
  addBox(room, 0.36, 0.04, 0.36, 'Stone', [-1.4, 0.22, 3.55]);
  addCyl(room, 0.12, 0.12, 2.22, 8, 'WoodTimber', [-1.4, 1.35, 3.55]);
  addBox(room, 0.36, 0.04, 0.36, 'Stone', [1.4, 0.22, 3.55]);
  addCyl(room, 0.12, 0.12, 2.22, 8, 'WoodTimber', [1.4, 1.35, 3.55]);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

function buildRoom1Study() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_2002_room_1_study';

  addBox(room, 1.8, 0.40, 0.70, 'Stone', [3.55, 0.30, 0]);
  addBox(room, 0.55, 0.15, 0.35, 'CeramicVat', [3.55, 0.58, 0]);
  addBox(room, 0.25, 0.35, 0.20, 'StoneDark', [3.55, 0.75, 0]);
  addCone(room, 0.22, 0.32, 5, 'VegGreen', [3.55, 0.75, 0.15]);

  const signGroup = new THREE.Group();
  addBox(signGroup, 0.65, 0.95, 0.04, 'DyeWhite', [-2.16, 1.85, 3.65]);
  addBox(signGroup, 0.45, 0.45, 0.06, 'DyeIndigo', [-2.16, 1.85, 3.65]);
  addCyl(signGroup, 0.03, 0.03, 0.9, 4, 'WoodDark', [-2.16, 2.38, 3.65], [0, 0, Math.PI / 2]);
  room.add(signGroup);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

function buildRoom1Kitchen() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_2002_room_1_kitchen';

  const chim = new THREE.Group();
  chim.position.set(-2.2, 0, -3.2);
  addBox(chim, 0.70, 3.6, 0.70, 'BrickBase', [0, 1.9, 0]);
  addBox(chim, 0.85, 0.12, 0.85, 'TileRoof', [0, 3.75, 0]);
  addBox(chim, 0.90, 0.10, 0.30, 'TileRidge', [0, 3.84, 0]);
  room.add(chim);

  const vat = new THREE.Group();
  vat.position.set(2.4, 0, 3.6);
  addCyl(vat, 0.48, 0.38, 0.85, 10, 'CeramicVat', [0, 0.525, 0]);
  addCyl(vat, 0.52, 0.52, 0.06, 10, 'WoodPlank', [0, 0.95, 0]);
  addBox(vat, 0.08, 0.08, 0.30, 'WoodDark', [0, 1.01, 0]);
  room.add(vat);

  const woodstack = new THREE.Group();
  woodstack.position.set(-2.4, 0, 3.6);
  for (let layer = 0; layer < 4; layer++) {
    const logs = 5 - layer;
    for (let l = 0; l < logs; l++) {
      const lx = (l - logs / 2 + 0.5) * 0.22;
      const ly = 0.10 + layer * 0.18 + 0.09;
      addCyl(woodstack, 0.09, 0.09, 0.95, 6, 'WoodTimber', [lx, ly, 0], [Math.PI / 2, 0, 0]);
    }
  }
  room.add(woodstack);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

function buildRoom1Chamber() {
  const room = buildBaseWatersideRoomStructure({ proppedFront: true });
  room.name = 'house_2002_room_1_chamber';

  const bracketL = new THREE.Group();
  bracketL.position.set(-3.25, 2.45, 3.25);
  addBox(bracketL, 0.10, 0.35, 0.35, 'WoodDark', [0, -0.15, 0.15], [-0.45, 0, 0]);
  room.add(bracketL);

  const bracketR = new THREE.Group();
  bracketR.position.set(3.25, 2.45, 3.25);
  addBox(bracketR, 0.10, 0.35, 0.35, 'WoodDark', [0, -0.15, 0.15], [-0.45, 0, 0]);
  room.add(bracketR);

  const basket = new THREE.Group();
  basket.position.set(-3.2, 2.1, 3.4);
  addCyl(basket, 0.01, 0.01, 0.45, 4, 'Bamboo', [0, 0.22, 0]);
  addCyl(basket, 0.22, 0.15, 0.28, 8, 'Bamboo', [0, 0, 0]);
  addSphere(basket, 0.18, 6, 'VegGreen', [0, 0.12, 0]);
  addSphere(basket, 0.08, 5, 'PlantFlower', [-0.06, 0.22, 0.04]);
  addSphere(basket, 0.07, 5, 'FlowerGold', [0.08, 0.20, -0.05]);
  room.add(basket);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

function buildRoom1Storage() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_2002_room_1_storage';

  const garlicGroup = new THREE.Group();
  garlicGroup.position.set(-2.0, 2.3, 3.55);
  addCyl(garlicGroup, 0.01, 0.01, 0.9, 4, 'Straw', [0, -0.45, 0]);
  for (let g = 0; g < 6; g++) {
    const gy = -0.12 - g * 0.12;
    const gx = (g % 2 === 0 ? 0.04 : -0.04);
    addSphere(garlicGroup, 0.065, 6, 'VegRadish', [gx, gy, 0]);
  }
  room.add(garlicGroup);

  const cape = new THREE.Group();
  cape.position.set(2.2, 1.7, 3.55);
  addCone(cape, 0.35, 0.12, 8, 'Bamboo', [0, 0.32, 0.02], [0.35, 0, 0]);
  addCone(cape, 0.38, 0.75, 7, 'Straw', [0, -0.12, 0.02]);
  room.add(cape);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

// 5. 3 种精致的双层水阁楼阁 (house_20
function buildBaseWatersideDoubleStoryStructure(options = {}) {
  const group = new THREE.Group();

  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);
  addBox(group, 7.4, 0.06, 7.4, 'StoneDark', [0, 0.08, 0]);
  addBox(group, 7.2, 0.10, 7.2, 'Stone', [0, 0.16, 0]);

  const pillars = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];
  for (const [px, pz] of pillars) {
    addCyl(group, 0.24, 0.26, 0.05, 8, 'Stone', [px, 0.235, pz]);
    addCyl(group, 0.18, 0.20, 2.21, 8, 'WoodTimber', [px, 0.26 + 2.21 / 2, pz]);
  }

  const beamY1 = 2.56;

  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY1, -3.4]);
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.41, -3.4]);
  addBox(wallNorth, 6.44, 1.85, 0.30, 'WallPlaster', [0, 1.535, -3.4]);
  addWatersideLatticeWindow(wallNorth, 1.8, 0.7, 0.36, [0, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodTimber', [-3.4, beamY1, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.41, 0]);
  addBox(wallWest, 0.30, 1.85, 6.44, 'WallPlaster', [-3.4, 1.535, 0]);
  addWatersideLatticeWindow(wallWest, 1.6, 1.1, 0.36, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0], { extraGrid: true });
  group.add(wallWest);

  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodTimber', [3.4, beamY1, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.41, 0]);
  addBox(wallEast, 0.30, 1.85, 6.44, 'WallPlaster', [3.4, 1.535, 0]);
  addWatersideLatticeWindow(wallEast, 1.6, 1.1, 0.36, [3.4, 1.40, 0], [0, Math.PI / 2, 0], { extraGrid: true });
  group.add(wallEast);

  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY1, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.41, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.41, 3.4]);
  addBox(wallSouth, 2.12, 1.85, 0.30, 'WallPlaster', [-2.16, 1.535, 3.4]);
  addBox(wallSouth, 2.12, 1.85, 0.30, 'WallPlaster', [2.16, 1.535, 3.4]);
  addWatersideLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [-2.16, 1.40, 3.4], [0, 0, 0]);
  addWatersideLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [2.16, 1.40, 3.4], [0, 0, 0]);

  addWatersideDoorway(wallSouth, [0, 1.28, 3.4]);

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.09, 0.35, 'Stone', [0, 0.155, 3.775]);
  addBox(steps, 2.6, 0.06, 0.35, 'Stone', [0, 0.080, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  // 4. 层间飞挑四方外檐（仅在外周挑出，中空不侵入二
  const midEaves = new THREE.Group();
  midEaves.name = 'mid_eaves';

  const northEaves = new THREE.Group();
  northEaves.name = 'mid_eaves_north';
  addBox(northEaves, 8.00, 0.07, 0.86, 'WoodDark', [0, 2.60, -3.57]);
  addBox(northEaves, 8.16, 0.06, 0.20, 'TileEaves', [0, 2.645, -3.98]);
  addBox(northEaves, 8.06, 0.08, 0.72, 'TileRoof', [0, 2.71, -3.60]);
  addBox(northEaves, 8.10, 0.06, 0.22, 'TileRidge', [0, 2.77, -3.21]);
  midEaves.add(northEaves);

  const southEaves = new THREE.Group();
  southEaves.name = 'mid_eaves_south';
  addBox(southEaves, 8.00, 0.07, 0.86, 'WoodDark', [0, 2.60, 3.57]);
  addBox(southEaves, 8.16, 0.06, 0.20, 'TileEaves', [0, 2.645, 3.98]);
  addBox(southEaves, 8.06, 0.08, 0.72, 'TileRoof', [0, 2.71, 3.60]);
  addBox(southEaves, 8.10, 0.06, 0.22, 'TileRidge', [0, 2.77, 3.21]);
  midEaves.add(southEaves);

  const westEaves = new THREE.Group();
  westEaves.name = 'mid_eaves_west';
  addBox(westEaves, 0.86, 0.07, 7.80, 'WoodDark', [-3.57, 2.60, 0]);
  addBox(westEaves, 0.20, 0.06, 8.16, 'TileEaves', [-3.98, 2.645, 0]);
  addBox(westEaves, 0.72, 0.08, 8.06, 'TileRoof', [-3.60, 2.71, 0]);
  addBox(westEaves, 0.22, 0.06, 8.10, 'TileRidge', [-3.21, 2.77, 0]);
  midEaves.add(westEaves);

  const eastEaves = new THREE.Group();
  eastEaves.name = 'mid_eaves_east';
  addBox(eastEaves, 0.86, 0.07, 7.80, 'WoodDark', [3.57, 2.60, 0]);
  addBox(eastEaves, 0.20, 0.06, 8.16, 'TileEaves', [3.98, 2.645, 0]);
  addBox(eastEaves, 0.72, 0.08, 8.06, 'TileRoof', [3.60, 2.71, 0]);
  addBox(eastEaves, 0.22, 0.06, 8.10, 'TileRidge', [3.21, 2.77, 0]);
  midEaves.add(eastEaves);

  const cornerAngles = [[-4.0, -4.0], [4.0, -4.0], [-4.0, 4.0], [4.0, 4.0]];
  for (const [cx, cz] of cornerAngles) {
    addBox(midEaves, 0.28, 0.07, 0.28, 'TileRidge', [cx, 2.74, cz]);
  }
  group.add(midEaves);

  addBox(group, 7.2, 0.12, 7.2, 'WoodPlank', [0, 2.80, 0]);

  const pillarsL2 = [[-3.1, -3.1], [3.1, -3.1], [-3.1, 3.1], [3.1, 3.1]];
  for (const [px, pz] of pillarsL2) {
    addCyl(group, 0.14, 0.16, 1.95, 8, 'WoodTimber', [px, 2.86 + 1.95 / 2, pz]);
  }
  const beamY2 = 4.80;

  const l2Group = new THREE.Group();
  l2Group.name = 'level_2_structure';

  // 1) 北墙 (l2_wall_north)：上梁、
  const l2WallNorth = new THREE.Group();
  l2WallNorth.name = 'l2_wall_north';
  addBox(l2WallNorth, 6.2, 0.16, 0.20, 'WoodTimber', [0, beamY2, -3.1]);
  addBox(l2WallNorth, 2.08, 1.86, 0.24, 'WallPlaster', [-1.94, 3.79, -3.1]);
  addBox(l2WallNorth, 2.08, 1.86, 0.24, 'WallPlaster', [1.94, 3.79, -3.1]);
  addBox(l2WallNorth, 1.80, 0.54, 0.24, 'WallPlaster', [0, 3.13, -3.1]);
  addBox(l2WallNorth, 1.84, 0.05, 0.30, 'WoodTimber', [0, 3.425, -3.1]);
  addBox(l2WallNorth, 1.84, 0.05, 0.30, 'WoodTimber', [0, 4.375, -3.1]);
  addBox(l2WallNorth, 1.80, 0.32, 0.24, 'WallPlaster', [0, 4.56, -3.1]);
  addWatersideLatticeWindow(l2WallNorth, 1.8, 0.9, 0.32, [0, 3.90, -3.1], [0, Math.PI, 0]);
  l2Group.add(l2WallNorth);

  // 2) 西墙 (l2_wall_west)：上梁、双
  const l2WallWest = new THREE.Group();
  l2WallWest.name = 'l2_wall_west';
  addBox(l2WallWest, 0.20, 0.16, 6.2, 'WoodTimber', [-3.1, beamY2, 0]);
  addBox(l2WallWest, 0.24, 1.86, 2.18, 'WallPlaster', [-3.1, 3.79, -1.89]);
  addBox(l2WallWest, 0.24, 1.86, 2.18, 'WallPlaster', [-3.1, 3.79, 1.89]);
  addBox(l2WallWest, 0.24, 0.54, 1.60, 'WallPlaster', [-3.1, 3.13, 0]);
  addBox(l2WallWest, 0.30, 0.05, 1.64, 'WoodTimber', [-3.1, 3.425, 0]);
  addBox(l2WallWest, 0.30, 0.05, 1.64, 'WoodTimber', [-3.1, 4.375, 0]);
  addBox(l2WallWest, 0.24, 0.32, 1.60, 'WallPlaster', [-3.1, 4.56, 0]);
  addWatersideLatticeWindow(l2WallWest, 1.6, 0.9, 0.32, [-3.1, 3.90, 0], [0, -Math.PI / 2, 0]);
  l2Group.add(l2WallWest);

  // 3) 东墙 (l2_wall_east)：上梁、双
  const l2WallEast = new THREE.Group();
  l2WallEast.name = 'l2_wall_east';
  addBox(l2WallEast, 0.20, 0.16, 6.2, 'WoodTimber', [3.1, beamY2, 0]);
  addBox(l2WallEast, 0.24, 1.86, 2.18, 'WallPlaster', [3.1, 3.79, -1.89]);
  addBox(l2WallEast, 0.24, 1.86, 2.18, 'WallPlaster', [3.1, 3.79, 1.89]);
  addBox(l2WallEast, 0.24, 0.54, 1.60, 'WallPlaster', [3.1, 3.13, 0]);
  addBox(l2WallEast, 0.30, 0.05, 1.64, 'WoodTimber', [3.1, 3.425, 0]);
  addBox(l2WallEast, 0.30, 0.05, 1.64, 'WoodTimber', [3.1, 4.375, 0]);
  addBox(l2WallEast, 0.24, 0.32, 1.60, 'WallPlaster', [3.1, 4.56, 0]);
  addWatersideLatticeWindow(l2WallEast, 1.6, 0.9, 0.32, [3.1, 3.90, 0], [0, Math.PI / 2, 0]);
  l2Group.add(l2WallEast);

  // 4) 南墙 (l2_wall_south)：上梁、
  const l2WallSouth = new THREE.Group();
  l2WallSouth.name = 'l2_wall_south';
  addBox(l2WallSouth, 6.2, 0.16, 0.20, 'WoodTimber', [0, beamY2, 3.1]);
  addBox(l2WallSouth, 1.8, 1.86, 0.24, 'WallPlaster', [-2.1, 3.79, 3.1]);
  addBox(l2WallSouth, 1.8, 1.86, 0.24, 'WallPlaster', [2.1, 3.79, 3.1]);
  // 窗下补全：裙板粉墙 (高 0.29, Y: 2.8
  addBox(l2WallSouth, 2.4, 0.29, 0.24, 'WallPlaster', [0, 3.005, 3.1]);
  addBox(l2WallSouth, 2.44, 0.05, 0.30, 'WoodTimber', [0, 3.175, 3.1]);
  // 窗上补全：实木窗上过梁 (高 0.05, Y: 4
  addBox(l2WallSouth, 2.44, 0.05, 0.30, 'WoodTimber', [0, 4.525, 3.1]);
  addBox(l2WallSouth, 2.4, 0.17, 0.24, 'WallPlaster', [0, 4.635, 3.1]);
  addWatersideLatticeWindow(l2WallSouth, 2.4, 1.3, 0.32, [0, 3.85, 3.1], [0, 0, 0], { extraGrid: true });

  const railingH = 0.65;
  const railY = 2.86 + railingH / 2;
  addBox(l2WallSouth, 6.8, 0.08, 0.08, 'WoodDark', [0, 2.86 + railingH, 3.55]);
  addBox(l2WallSouth, 6.8, 0.08, 0.08, 'WoodDark', [0, 2.86 + 0.10, 3.55]);
  for (let rx = -3.2; rx <= 3.2; rx += 0.8) {
    addBox(l2WallSouth, 0.06, railingH + 0.05, 0.06, 'WoodTimber', [rx, railY, 3.55]);
  }

  const lightSocket1 = new THREE.Group();
  lightSocket1.name = 'socket_light_house_1';
  lightSocket1.position.set(0, 4.35, 3.65);
  l2WallSouth.add(lightSocket1);

  l2Group.add(l2WallSouth);

  group.add(l2Group);

  const upperRoof = createWatersideTileRoof(0, 0, 8.2, 8.2, 5.0, 'X');
  upperRoof.name = 'loft_roof';
  upperRoof.position.y = 2.25;
  group.add(upperRoof);

  return group;
}

/* 1. 重檐揽月水阁 (room_2_loft) */
function buildRoom2Loft() {
  const room = buildBaseWatersideDoubleStoryStructure();
  room.name = 'house_2002_room_2_loft';
  return room;
}

/* 2. 天一文星书楼 (room_2_study) */
function buildRoom2Study() {
  const room = buildBaseWatersideDoubleStoryStructure();
  room.name = 'house_2002_room_2_study';

  const table = new THREE.Group();
  table.position.set(2.4, 2.86, 3.4);
  addBox(table, 0.9, 0.35, 0.5, 'Stone', [0, 0.175, 0]);
  addBox(table, 0.35, 0.12, 0.25, 'CeramicVat', [0, 0.41, 0]);
  addCone(table, 0.15, 0.25, 5, 'VegGreen', [0, 0.55, 0]);
  room.add(table);

  const corners = [[-3.4, 3.4], [3.4, 3.4], [-3.4, -3.4], [3.4, -3.4]];
  for (const [cx, cz] of corners) {
    addCyl(room, 0.04, 0.08, 0.14, 6, 'BrassMetal', [cx, 4.60, cz]);
  }

  return room;
}

/* 3. 玉兰雕花绣楼 (room_2_chamber */
function buildRoom2Chamber() {
  const room = buildBaseWatersideDoubleStoryStructure();
  room.name = 'house_2002_room_2_chamber';

  const basket = new THREE.Group();
  basket.position.set(-3.1, 4.4, 3.3);
  addCyl(basket, 0.01, 0.01, 0.4, 4, 'Bamboo', [0, 0.2, 0]);
  addCyl(basket, 0.2, 0.14, 0.25, 8, 'Bamboo', [0, 0, 0]);
  addSphere(basket, 0.16, 6, 'PlantLeaf', [0, 0.1, 0]);
  addSphere(basket, 0.08, 5, 'PlantFlower', [0.05, 0.18, 0.03]);
  room.add(basket);

  return room;
}

// 6. 院单位实例化 (12 种水乡生活与劳作设施)
/* 1. 木材架·水乡储木排架 (yard_1_woo */
function buildYardWoodrack() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_woodrack';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 水乡原木主排架 (4 根粗原木立柱 + 纵横
  const rack = new THREE.Group();
  rack.position.set(-1.0, 0, 0);

  // 四根主立柱 (X: ±1.6, Z: ±1.0,
  const posts = [[-1.6, -1.0], [1.6, -1.0], [-1.6, 1.0], [1.6, 1.0]];
  for (const [px, pz] of posts) {
    addCyl(rack, 0.08, 0.08, 2.2, 6, 'WoodDark', [px, 1.2, pz]);
    // 柱脚石础
    addCyl(rack, 0.12, 0.12, 0.12, 6, 'Stone', [px, 0.16, pz]);
  }

  // 底层承重结构 (Y: 0.22 ~ 0.36) -
  // 地面方木支承地枕 (横跨南北方向，垫起离地避免木材
  addBox(rack, 0.12, 0.14, 2.3, 'WoodDark', [-1.6, 0.22, 0]);
  addBox(rack, 0.12, 0.14, 2.3, 'WoodDark', [1.6, 0.22, 0]);
  addBox(rack, 0.12, 0.14, 2.1, 'WoodDark', [0, 0.22, 0]); // 中间加固托枕
  // 底层东西向拉结木
  addBox(rack, 3.4, 0.10, 0.10, 'WoodDark', [0, 0.22, -1.0]);
  addBox(rack, 3.4, 0.10, 0.10, 'WoodDark', [0, 0.22, 1.0]);

  // 中层承重托梁结构 (Y: 0.95 ~ 1.05)
  // 南北向重型托木横梁 (直接托举中层原木)
  addBox(rack, 0.12, 0.12, 2.3, 'WoodDark', [-1.6, 1.00, 0]);
  addBox(rack, 0.12, 0.12, 2.3, 'WoodDark', [1.6, 1.00, 0]);
  addBox(rack, 0.12, 0.12, 2.1, 'WoodDark', [0, 1.00, 0]); // 中间支承梁
  // 东西向围护横杆
  addBox(rack, 3.4, 0.08, 0.08, 'WoodDark', [0, 1.00, -1.0]);
  addBox(rack, 3.4, 0.08, 0.08, 'WoodDark', [0, 1.00, 1.0]);

  // 顶层拉结与微斜防雨板棚 (Y: 2.10 ~ 2.
  addBox(rack, 3.5, 0.08, 0.08, 'WoodDark', [0, 2.15, -1.0]);
  addBox(rack, 3.5, 0.08, 0.08, 'WoodDark', [0, 2.15, 1.0]);
  addBox(rack, 0.08, 0.08, 2.2, 'WoodDark', [-1.6, 2.15, 0]);
  addBox(rack, 0.08, 0.08, 2.2, 'WoodDark', [1.6, 2.15, 0]);
  // 顶层原木板遮雨棚
  addBox(rack, 3.6, 0.04, 2.4, 'WoodPlank', [0, 2.21, 0], [0.03, 0, 0]);

  // 2. 真实接触堆放的原木 (底层实打实落在底枕上，
  // 底层原木：4 根粗壮水乡原木 (直接紧密压在 Y=
  // 地枕顶标高 = 0.22 + 0.07 = 0.2
  const zLogsBottom = [-0.65, -0.22, 0.22, 0.65];
  for (const z of zLogsBottom) {
    addCyl(rack, 0.14, 0.14, 3.2, 8, 'WoodTimber', [0, 0.43, z], [0, 0, Math.PI / 2]);
  }

  // 中层原木：3 根厚实原木 (直接稳固压在 Y=1.
  // 中层梁顶标高 = 1.00 + 0.06 = 1.
  const zLogsMiddle = [-0.45, 0.0, 0.45];
  for (const z of zLogsMiddle) {
    addCyl(rack, 0.13, 0.13, 3.2, 8, 'WoodTimber', [0, 1.19, z], [0, 0, Math.PI / 2]);
  }

  // 顶层原木：2 根收口原木 (稳固嵌在中层原木之间的
  // 凹槽谷底中心接触高度: Y = 1.19 + 0.
  addCyl(rack, 0.12, 0.12, 3.2, 8, 'WoodTimber', [0, 1.415, -0.225], [0, 0, Math.PI / 2]);
  addCyl(rack, 0.12, 0.12, 3.2, 8, 'WoodTimber', [0, 1.415, 0.225], [0, 0, Math.PI / 2]);

  yard.add(rack);

  // 3. 树桩砧木与劈柴铁斧
  const stump = new THREE.Group();
  stump.position.set(2.0, 0, 1.2);
  addCyl(stump, 0.35, 0.38, 0.65, 8, 'WoodDark', [0, 0.425, 0]);
  addBox(stump, 0.04, 0.55, 0.06, 'WoodTimber', [0, 0.85, 0], [0.35, 0, 0]); // 斧柄
  addBox(stump, 0.05, 0.14, 0.22, 'IronMetal', [0, 0.72, 0.12]);             // 铁斧头
  // 砧木旁待劈的半块木段
  addCyl(stump, 0.12, 0.12, 0.38, 6, 'WoodTimber', [0.45, 0.29, -0.1], [0, 0, 0.2]);
  yard.add(stump);

  // 4. 水乡双人木工框锯 (Framed Pit S
  const saw = new THREE.Group();
  saw.position.set(0.7, 0, -1.05);
  addBox(saw, 0.04, 1.10, 0.04, 'WoodTimber', [0, 0.60, 0], [0, 0, -0.25]); // 立挺木
  addBox(saw, 0.04, 1.10, 0.04, 'WoodTimber', [0.30, 0.60, 0], [0, 0, -0.25]);
  addBox(saw, 0.35, 0.04, 0.04, 'WoodTimber', [0.15, 0.60, 0], [0, 0, -0.25]); // 中撑木
  addBox(saw, 0.35, 0.015, 0.04, 'IronMetal', [0.15, 0.25, 0], [0, 0, -0.25]); // 钢锯条
  yard.add(saw);

  // 5. 规整码放的干劈柴堆与零散柴块
  // 梯形码放柴垛
  addBox(yard, 1.4, 0.50, 1.0, 'WoodPlank', [1.8, 0.35, -1.2]);
  addBox(yard, 1.2, 0.25, 0.8, 'WoodPlank', [1.8, 0.725, -1.2]);
  // 零散劈柴
  addBox(yard, 0.10, 0.08, 0.35, 'WoodDark', [1.0, 0.14, -1.4], [0, 0.4, 0.1]);
  addBox(yard, 0.09, 0.08, 0.32, 'WoodDark', [1.2, 0.14, -1.0], [0, -0.3, -0.1]);

  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 2. 晾晒架 */
function buildYardDryingrack() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_dryingrack';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 高耸水乡竹竿晾晒排架 (双轨托架，稳定人字跨架，高
  const frame = new THREE.Group();
  frame.position.set(0, 0, -0.6);

  // 1. 三组人字形交叉竹立柱 (跨度 X = -2.
  const poles = [-2.2, 0, 2.2];
  for (const px of poles) {
    addCyl(frame, 0.05, 0.05, 2.7, 6, 'Bamboo', [px, 1.35, -0.2], [-0.15, 0, 0]);
    addCyl(frame, 0.05, 0.05, 2.7, 6, 'Bamboo', [px, 1.35, -1.0], [0.15, 0, 0]);
  }

  // 2. 承重双轨与托格层级架构 (层级自下而上严格分
  // (1) 下层前后双平行纵向承重竹梁 (长 5.2m
  addCyl(frame, 0.04, 0.04, 5.2, 6, 'Bamboo', [0, 1.30, -0.2], [0, 0, Math.PI / 2]);
  addCyl(frame, 0.04, 0.04, 5.2, 6, 'Bamboo', [0, 1.30, -1.0], [0, 0, Math.PI / 2]);

  // (2) 架在纵梁上方的横向托竹排档 (半径 0.0
  const crossBarsX = [-2.0, -1.5, -1.15, -0.8, -0.3, 0.3, 0.8, 1.15, 1.5, 2.0];
  for (const x of crossBarsX) {
    addCyl(frame, 0.03, 0.03, 0.90, 5, 'Bamboo', [x, 1.37, -0.6], [Math.PI / 2, 0, 0]);
  }

  // 3. 上层晾物横竹竿 (Y = 2.40m, 用于
  addCyl(frame, 0.045, 0.045, 5.2, 6, 'Bamboo', [0, 2.40, -0.6], [0, 0, Math.PI / 2]);

  // 两侧端部 X 剪刀支撑
  addCylinderBetween(frame, [2.2, 0.35, -1.0], [2.2, 2.30, -0.2], 0.035, 0.035, 4, 'Bamboo');
  addCylinderBetween(frame, [2.2, 0.35, -0.2], [2.2, 2.30, -1.0], 0.035, 0.035, 4, 'Bamboo');
  addCylinderBetween(frame, [-2.2, 0.35, -1.0], [-2.2, 2.30, -0.2], 0.035, 0.035, 4, 'Bamboo');
  addCylinderBetween(frame, [-2.2, 0.35, -0.2], [-2.2, 2.30, -1.0], 0.035, 0.035, 4, 'Bamboo');

  // 4. 稳稳平置在横托排竹顶面上的大型竹篾圆晒簟 (
  // 两晒盆左右对称分布于 X = -1.15 与 X
  // (1) 西侧晒簟：晒笋干与山茶嫩叶
  const sieve1 = new THREE.Group();
  sieve1.position.set(-1.15, 1.435, -0.6);
  // 竹编外框 (高 0.06m，底面在 Y = 1.4
  addCyl(sieve1, 0.58, 0.58, 0.06, 12, 'Bamboo', [0, 0, 0]);
  // 内垫竹篾平席
  addCyl(sieve1, 0.53, 0.53, 0.02, 12, 'Straw', [0, -0.01, 0]);
  // 摊晒的鲜笋干
  addCyl(sieve1, 0.48, 0.48, 0.02, 10, 'WoodLight', [0, 0.01, 0]);
  // 散落的山茶嫩叶
  addBox(sieve1, 0.16, 0.015, 0.08, 'VegGreen', [-0.18, 0.025, 0.12], [0, 0.4, 0]);
  addBox(sieve1, 0.14, 0.015, 0.07, 'VegGreen', [0.18, 0.025, -0.12], [0, -0.3, 0]);
  frame.add(sieve1);

  // (2) 东侧晒簟：晒白鱼干与银虾
  const sieve2 = new THREE.Group();
  sieve2.position.set(1.15, 1.435, -0.6);
  addCyl(sieve2, 0.58, 0.58, 0.06, 12, 'Bamboo', [0, 0, 0]);
  addCyl(sieve2, 0.53, 0.53, 0.02, 12, 'Straw', [0, -0.01, 0]);
  // 摊晒的太湖白鱼干
  addCyl(sieve2, 0.48, 0.48, 0.02, 10, 'DyeWhite', [0, 0.01, 0]);
  addBox(sieve2, 0.18, 0.02, 0.06, 'WoodTimber', [-0.15, 0.025, 0.10], [0, 0.3, 0]);
  addBox(sieve2, 0.18, 0.02, 0.06, 'WoodTimber', [0.15, 0.025, -0.10], [0, -0.5, 0]);
  addBox(sieve2, 0.15, 0.02, 0.05, 'WoodDark', [0.0, 0.025, 0.20], [0, 0.8, 0]);
  frame.add(sieve2);

  // 5. 顶层横竿垂挂风物：红辣椒串、黄玉米棒、腊肉条
  // 红辣椒串 (X = -0.35)
  addCyl(frame, 0.008, 0.008, 0.60, 4, 'Straw', [-0.35, 2.10, -0.6]);
  for (let i = 0; i < 5; i++) {
    addCone(frame, 0.025, 0.08, 4, 'FlowerRed', [-0.35, 1.85 + i * 0.11, -0.6], [0.35 * (i % 2 ? 1 : -1), 0, 0]);
  }
  // 金黄玉米棒 (X = 0.2)
  for (let i = 0; i < 3; i++) {
    addCyl(frame, 0.035, 0.030, 0.15, 5, 'FlowerGold', [0.2, 2.05 + i * 0.12, -0.6], [0.2, 0, 0.2 * (i % 2 ? 1 : -1)]);
  }
  // 吊腊肉条 (X = -1.8)
  addBox(frame, 0.08, 0.28, 0.05, 'FlowerRed', [-1.8, 2.15, -0.6]);

  // 6. 严密靠接的倾斜竹爬梯 (下端触地 Y = 0
  const ladder = new THREE.Group();
  addCylinderBetween(ladder, [1.9 - 0.22, 0.08, 0.55], [1.9 - 0.22, 2.40, -0.60], 0.03, 0.035, 5, 'Bamboo');
  addCylinderBetween(ladder, [1.9 + 0.22, 0.08, 0.55], [1.9 + 0.22, 2.40, -0.60], 0.03, 0.035, 5, 'Bamboo');
  for (let s = 1; s <= 6; s++) {
    const t = s / 7;
    const ry = 0.08 + (2.40 - 0.08) * t;
    const rz = 0.55 + (-0.60 - 0.55) * t;
    addBox(ladder, 0.44, 0.04, 0.04, 'Bamboo', [1.9, ry, rz]);
  }
  yard.add(ladder);

  // 7. 极大丰富地面水乡晒场场景内容
  // 大面积地面竹席与金黄稻谷摊晒 (移至 [-0.3,
  addBox(yard, 2.6, 0.03, 1.8, 'Straw', [-0.3, 0.115, 1.6]);
  addBox(yard, 2.3, 0.02, 1.5, 'FlowerGold', [-0.3, 0.13, 1.6]); // 摊晒的金黄稻谷
  // 木制推谷推耙 (谷耙) 靠放在竹席边
  addCyl(yard, 0.02, 0.02, 1.8, 4, 'Bamboo', [-0.1, 0.16, 1.5], [0, 0.6, Math.PI / 2]);
  addBox(yard, 0.04, 0.12, 0.55, 'WoodPlank', [0.7, 0.18, 1.1], [0, 0.6, 0]);

  // 盛装谷物的大竹筐 (右侧)
  addCyl(yard, 0.32, 0.26, 0.36, 8, 'Bamboo', [1.4, 0.26, 1.7]);
  addCyl(yard, 0.29, 0.29, 0.04, 8, 'FlowerGold', [1.4, 0.42, 1.7]); // 筐中稻谷

  // 农人休息的长条矮木凳 (左侧地面独立摆放，互不穿模
  const stool = new THREE.Group();
  stool.position.set(-2.2, 0, 1.4);
  addBox(stool, 1.0, 0.06, 0.28, 'WoodTimber', [0, 0.35, 0]);
  addCyl(stool, 0.035, 0.035, 0.32, 5, 'WoodDark', [-0.38, 0.18, -0.09], [0.15, 0, -0.15]);
  addCyl(stool, 0.035, 0.035, 0.32, 5, 'WoodDark', [-0.38, 0.18, 0.09], [-0.15, 0, -0.15]);
  addCyl(stool, 0.035, 0.035, 0.32, 5, 'WoodDark', [0.38, 0.18, -0.09], [0.15, 0, 0.15]);
  addCyl(stool, 0.035, 0.035, 0.32, 5, 'WoodDark', [0.38, 0.18, 0.09], [-0.15, 0, 0.15]);
  yard.add(stool);

  // 防滑青石踏步铺装
  addBox(yard, 0.6, 0.04, 0.6, 'Stone', [1.5, 0.12, -0.2]);
  addBox(yard, 0.6, 0.04, 0.6, 'Stone', [1.5, 0.12, 0.5]);

  yard.add(frame);
  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 3. 瓦顶牲畜棚 (牛羊棚 - 无牲畜) */
function buildYardLivestockShedA() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_livestock_shed_a';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 单坡小青瓦棚木构排架
  const shed = new THREE.Group();
  shed.position.set(0, 0, -1.0);

  // 四根木立柱
  addCyl(shed, 0.12, 0.12, 2.5, 8, 'WoodTimber', [-2.4, 1.35, -1.8]); // 后高柱
  addCyl(shed, 0.12, 0.12, 2.5, 8, 'WoodTimber', [2.4, 1.35, -1.8]);
  addCyl(shed, 0.12, 0.12, 2.0, 8, 'WoodTimber', [-2.4, 1.10, 1.2]);  // 前低柱
  addCyl(shed, 0.12, 0.12, 2.0, 8, 'WoodTimber', [2.4, 1.10, 1.2]);

  // 单坡青瓦斜屋面 (倾角 ~12度)
  const roof = new THREE.Group();
  roof.position.set(0, 2.3, -0.3);
  roof.rotation.x = 0.18;
  addBox(roof, 5.4, 0.14, 3.6, 'TileRoof', [0, 0, 0]);
  addBox(roof, 5.5, 0.12, 0.35, 'TileRidge', [0, 0.06, -1.75]); // 上檐脊
  addBox(roof, 5.5, 0.08, 0.18, 'TileEaves', [0, -0.06, 1.75]); // 滴水下檐
  shed.add(roof);

  // 双联长木食槽
  addBox(shed, 3.2, 0.45, 0.65, 'WoodPlank', [0, 0.325, -1.2]);
  addBox(shed, 3.0, 0.25, 0.45, 'Straw', [0, 0.38, -1.2]); // 槽内干草

  // 悬挂干草排架
  addBox(shed, 3.0, 0.85, 0.35, 'WoodDark', [0, 1.2, -1.6]);
  addBox(shed, 2.8, 0.75, 0.28, 'Straw', [0, 1.2, -1.6]);

  // 青石饮水槽与拴牲桩
  addBox(shed, 1.2, 0.40, 0.70, 'StoneDark', [1.5, 0.30, 0.6]);
  addBox(shed, 1.0, 0.04, 0.55, 'Water', [1.5, 0.42, 0.6]);
  addCyl(shed, 0.08, 0.08, 0.9, 6, 'WoodTimber', [-1.4, 0.55, 0.8]); // 拴桩带铁环
  addBox(shed, 0.06, 0.06, 0.06, 'IronMetal', [-1.4, 0.85, 0.88]);

  // 围栏木栅栏
  addBox(shed, 0.08, 0.9, 2.6, 'WoodTimber', [-2.4, 0.55, -0.3]);
  addBox(shed, 0.08, 0.9, 2.6, 'WoodTimber', [2.4, 0.55, -0.3]);

  yard.add(shed);
  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 4. 青砖猪圈/草料圈 (无牲畜) */
function buildYardLivestockShedB() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_livestock_shed_b';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  const sty = new THREE.Group();
  sty.position.set(-0.5, 0, 0);

  // 青砖青石围砌矮圈墙 (高 0.85m)
  addBox(sty, 4.4, 0.85, 0.35, 'BrickBase', [0, 0.525, -2.0]);
  addBox(sty, 0.35, 0.85, 3.8, 'BrickBase', [-2.1, 0.525, 0]);
  addBox(sty, 0.35, 0.85, 3.8, 'BrickBase', [2.1, 0.525, 0]);
  addBox(sty, 2.8, 0.85, 0.35, 'BrickBase', [-0.6, 0.525, 1.8]); // 南向留门洞

  // 圈门 (简易原木横栓插门)
  addCyl(sty, 0.06, 0.06, 0.95, 6, 'WoodDark', [1.0, 0.55, 1.8]);
  addBox(sty, 1.2, 0.08, 0.08, 'WoodPlank', [1.5, 0.65, 1.8]);
  addBox(sty, 1.2, 0.08, 0.08, 'WoodPlank', [1.5, 0.35, 1.8]);

  // 内部泥洼地面
  addBox(sty, 3.8, 0.04, 3.4, 'MudGround', [0, 0.11, -0.1]);

  // 角隅单坡小青瓦遮雨草料棚 (四立柱落地支撑，梁架椽
  // 1. 四根落地的原木支撑立柱 (北高南低，支撑单坡
  addCyl(sty, 0.08, 0.09, 2.10, 6, 'WoodTimber', [-1.90, 1.15, -1.80]); // 西北高立柱 (后墙角)
  addCyl(sty, 0.08, 0.09, 2.10, 6, 'WoodTimber', [-0.10, 1.15, -1.80]); // 东北高立柱 (北墙侧)
  addCyl(sty, 0.075, 0.085, 1.50, 6, 'WoodTimber', [-1.90, 0.85, 0.00]);  // 西南矮立柱 (西墙侧)
  addCyl(sty, 0.075, 0.085, 1.50, 6, 'WoodTimber', [-0.10, 0.85, 0.00]);  // 东南矮立柱 (圈内角)

  // 2. 上部纵横联系木梁与斜向排椽
  // 北侧高处顶檩 (Y = 2.20m)
  addCyl(sty, 0.065, 0.065, 2.05, 5, 'WoodTimber', [-1.00, 2.20, -1.80], [0, 0, Math.PI / 2]);
  // 南侧低处檐檩 (Y = 1.60m)
  addCyl(sty, 0.065, 0.065, 2.05, 5, 'WoodTimber', [-1.00, 1.60, 0.00], [0, 0, Math.PI / 2]);
  // 三根斜向承瓦椽条 (南北向贯通支撑，连接高低双檩)
  addCylinderBetween(sty, [-1.90, 2.24, -1.80], [-1.90, 1.64, 0.00], 0.05, 0.05, 5, 'WoodTimber');
  addCylinderBetween(sty, [-0.10, 2.24, -1.80], [-0.10, 1.64, 0.00], 0.05, 0.05, 5, 'WoodTimber');
  addCylinderBetween(sty, [-1.00, 2.24, -1.80], [-1.00, 1.64, 0.00], 0.05, 0.05, 5, 'WoodTimber');

  // 3. 稳稳覆在椽架上的单坡小青瓦屋面 (严实贴合，
  const roofSlope = 0.322; // ~18.4度向南平滑排水坡度
  // 青瓦坡面 (平整覆于排椽上方)
  addBox(sty, 2.14, 0.08, 2.20, 'TileRoof', [-1.00, 2.03, -0.90], [roofSlope, 0, 0]);
  // 北侧贴墙高位脊瓦
  addBox(sty, 2.18, 0.08, 0.20, 'TileRidge', [-1.00, 2.37, -1.90], [roofSlope, 0, 0]);
  // 南侧出挑滴水瓦檐
  addBox(sty, 2.18, 0.06, 0.16, 'TileEaves', [-1.00, 1.68, 0.10], [roofSlope, 0, 0]);

  // 4. 遮雨棚下厚实干草铺与草料草架
  addBox(sty, 1.8, 0.10, 1.8, 'Straw', [-1.00, 0.16, -0.90]);
  // 墙面挂置的木质干草补给草架
  addBox(sty, 1.6, 0.35, 0.25, 'WoodDark', [-1.00, 0.95, -1.80]);
  addBox(sty, 1.5, 0.28, 0.20, 'Straw', [-1.00, 0.98, -1.80]); // 架中干草料

  // 5. 整石开凿深食槽
  addBox(sty, 1.4, 0.42, 0.65, 'StoneDark', [0.8, 0.31, -1.4]);
  addBox(sty, 1.1, 0.04, 0.45, 'Straw', [0.8, 0.38, -1.4]);

  // 6. 倚墙放置的农具 (铁铲一体成型紧固连接、竹扫
  // (1) 农家铁铲 (一体化组装，柄头紧固，斜靠西侧
  const shovel = new THREE.Group();
  shovel.position.set(-1.85, 0.11, 1.35);
  shovel.rotation.set(-0.16, 0, -0.14);
  // 实木长铲柄
  addCyl(shovel, 0.018, 0.018, 1.50, 5, 'WoodTimber', [0, 0.75, 0]);
  // 顶端木制 T 形手柄
  addBox(shovel, 0.14, 0.03, 0.03, 'WoodDark', [0, 1.50, 0]);
  // 底部铁铲头 (铲头贴合地面并紧固包裹铲柄)
  addBox(shovel, 0.24, 0.28, 0.02, 'IronMetal', [0, 0.14, 0]);
  addCyl(shovel, 0.026, 0.026, 0.10, 5, 'IronMetal', [0, 0.28, 0]);
  sty.add(shovel);

  // (2) 农家竹扎清扫扫帚 (斜靠西墙)
  const broom = new THREE.Group();
  broom.position.set(-1.85, 0.11, 0.95);
  broom.rotation.set(-0.18, 0, -0.12);
  addCyl(broom, 0.015, 0.015, 1.45, 4, 'Bamboo', [0, 0.725, 0]);
  addCone(broom, 0.16, 0.38, 6, 'Straw', [0, 0.18, 0], [Math.PI, 0, 0]);
  sty.add(broom);

  yard.add(sty);
  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 5. 家禽棚 */
function buildYardPoultry() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_poultry';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 高脚竹木离地禽舍 (防潮防水)
  const coop = new THREE.Group();
  coop.position.set(-0.8, 0, -0.6);

  // 4根原木高脚立柱
  const legs = [[-1.2, -1.0], [1.2, -1.0], [-1.2, 1.0], [1.2, 1.0]];
  for (const [lx, lz] of legs) {
    addCyl(coop, 0.07, 0.07, 1.0, 6, 'WoodDark', [lx, 0.55, lz]);
  }

  // 离地木架地台 (Y = 1.05, 顶面 Y =
  addBox(coop, 2.8, 0.12, 2.4, 'WoodPlank', [0, 1.05, 0]);

  // 竹编箱形鸡鸭舍箱体
  addBox(coop, 2.5, 1.1, 2.1, 'Bamboo', [0, 1.65, 0]);
  // 双坡小青瓦顶
  addBox(coop, 3.0, 0.12, 2.6, 'TileRoof', [0, 2.25, 0]);
  addBox(coop, 3.1, 0.10, 0.35, 'TileRidge', [0, 2.34, 0]);

  // 进出口门洞
  addBox(coop, 0.65, 0.70, 0.10, 'InteriorVoid', [0, 1.50, 1.06]);

  // 防滑斜木登禽跳梯 (高端顺畅搭接地台前沿 Z=1.
  const ramp = new THREE.Group();
  ramp.position.set(0, 0.60, 1.925);
  ramp.rotation.x = 0.585; // 正旋转角，向南顺坡倾斜接地，高端抬起对准鸡舍门台
  // 主木踏板
  addBox(ramp, 0.48, 0.05, 1.75, 'WoodPlank', [0, 0, 0]);
  // 双侧护沿档条
  addBox(ramp, 0.035, 0.06, 1.75, 'WoodDark', [-0.22, 0.03, 0]);
  addBox(ramp, 0.035, 0.06, 1.75, 'WoodDark', [0.22, 0.03, 0]);
  // 表面防滑横档
  for (let s = -3; s <= 3; s++) {
    addBox(ramp, 0.40, 0.025, 0.04, 'Bamboo', [0, 0.035, s * 0.22]);
  }
  coop.add(ramp);

  // 跳梯底端着地稳固垫木
  addBox(coop, 0.58, 0.06, 0.12, 'WoodDark', [0, 0.13, 2.65]);

  // 西侧：长条原木鸡食槽 (盛放谷麦碎料)
  addBox(coop, 0.26, 0.14, 1.30, 'WoodPlank', [-0.85, 0.17, 1.95]);
  addBox(coop, 0.18, 0.04, 1.20, 'FlowerGold', [-0.85, 0.22, 1.95]);
  addBox(coop, 0.30, 0.06, 0.08, 'WoodDark', [-0.85, 0.13, 1.35]);
  addBox(coop, 0.30, 0.06, 0.08, 'WoodDark', [-0.85, 0.13, 2.55]);

  // 东侧：粗陶饮水浅钵
  addCyl(coop, 0.22, 0.17, 0.18, 8, 'CeramicVat', [0.75, 0.19, 1.75]);
  addCyl(coop, 0.18, 0.18, 0.02, 8, 'Water', [0.75, 0.26, 1.75]);

  // 东侧靠前：竹编收蛋提篮与干草窝 (内盛鲜蛋)
  addCone(coop, 0.30, 0.24, 8, 'Bamboo', [0.85, 0.22, 2.40], [Math.PI, 0, 0]);
  addCone(coop, 0.25, 0.18, 6, 'Straw', [0.85, 0.24, 2.40]);
  addSphere(coop, 0.045, 5, 'VegRadish', [0.81, 0.32, 2.38]);
  addSphere(coop, 0.045, 5, 'VegRadish', [0.89, 0.32, 2.39]);
  addSphere(coop, 0.045, 5, 'VegRadish', [0.85, 0.33, 2.44]);

  yard.add(coop);
  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 6. 水乡菜圃·青菜畦 */
function buildYardVeggieGreens() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_veggie_greens';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 3 道整齐青石包边高起菜畦 (垄长 5.2m，宽
  const bedOffsets = [-1.8, 0, 1.8];
  for (const bx of bedOffsets) {
    // 菜垄青石条包边
    addBox(yard, 0.12, 0.18, 5.2, 'Stone', [bx - 0.55, 0.18, 0]);
    addBox(yard, 0.12, 0.18, 5.2, 'Stone', [bx + 0.55, 0.18, 0]);
    addBox(yard, 1.1, 0.18, 0.12, 'Stone', [bx, 0.18, -2.55]);
    addBox(yard, 1.1, 0.18, 0.12, 'Stone', [bx, 0.18, 2.55]);

    // 垄内沃土
    addBox(yard, 0.98, 0.14, 5.0, 'MudGround', [bx, 0.16, 0]);

    // 垄上栽种水乡青江菜/油菜 (阵列绿叶)
    for (let z = -2.0; z <= 2.0; z += 0.8) {
      addCone(yard, 0.32, 0.28, 6, 'VegGreen', [bx, 0.34, z]);
      addCone(yard, 0.22, 0.22, 5, 'VegGreen', [bx, 0.44, z]);
    }
  }

  // 畦间步道置打水木桶与长柄水勺
  const bucket = new THREE.Group();
  bucket.position.set(-0.9, 0, 2.2);
  addCyl(bucket, 0.25, 0.22, 0.45, 8, 'WoodPlank', [0, 0.325, 0]);
  addCyl(bucket, 0.21, 0.21, 0.04, 8, 'Water', [0, 0.46, 0]);
  addBox(bucket, 0.03, 0.75, 0.03, 'Bamboo', [0.15, 0.45, 0], [0.35, 0, 0]); // 水勺柄
  yard.add(bucket);

  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 7. 水乡菜圃·搭架爬藤畦 (yard_1_veg */
function buildYardVeggieTrellis() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_veggie_trellis';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  const trellis = new THREE.Group();
  trellis.position.set(0, 0, 0);

  // 1. 架下规整菜垄土壤 (泥垄底床与湿润深色耕土)
  addBox(trellis, 2.2, 0.06, 5.4, 'Stone', [0, 0.13, 0]);
  addBox(trellis, 1.8, 0.05, 5.0, 'MudGround', [0, 0.175, 0]);

  // 2. 5 组水乡水乡人字剪刀叉毛竹排架 (A-Fr
  // 底脚在 x = ±0.75, y = 0.15 处
  const zPositions = [-2.0, -1.0, 0.0, 1.0, 2.0];
  const poleL = 2.24;
  const poleTilt = 0.376; // 倾角约 21.5°

  for (const z of zPositions) {
    // 西侧斜竹立柱 (底脚位于 x = -0.75, 往
    addCyl(trellis, 0.035, 0.035, poleL, 5, 'Bamboo', [-0.34, 1.19, z], [0, 0, -poleTilt]);
    // 东侧斜竹立柱 (底脚位于 x = +0.75, 往
    addCyl(trellis, 0.035, 0.035, poleL, 5, 'Bamboo', [0.34, 1.19, z], [0, 0, poleTilt]);
    // 竹竿入地插桩加固套筒
    addCyl(trellis, 0.045, 0.045, 0.14, 5, 'WoodDark', [-0.75, 0.19, z]);
    addCyl(trellis, 0.045, 0.045, 0.14, 5, 'WoodDark', [0.75, 0.19, z]);
    // 剪刀交叉绑扎绳结/竹销
    addCyl(trellis, 0.015, 0.015, 0.16, 4, 'WoodDark', [0, 2.05, z]);
  }

  // 3. 顶层脊竹与两侧攀藤横绑竹竿
  // 顶层主脊竹竿 (安放在全部 5 组竹剪刀木叉凹槽内
  addCyl(trellis, 0.035, 0.035, 5.2, 5, 'Bamboo', [0, 2.07, 0], [Math.PI / 2, 0, 0]);

  // 东西两侧中层横绑竹竿 (y = 1.45, x =
  addCyl(trellis, 0.025, 0.025, 5.0, 4, 'Bamboo', [-0.24, 1.45, 0], [Math.PI / 2, 0, 0]);
  addCyl(trellis, 0.025, 0.025, 5.0, 4, 'Bamboo', [0.24, 1.45, 0], [Math.PI / 2, 0, 0]);

  // 东西两侧下层横绑竹竿 (y = 0.85, x =
  addCyl(trellis, 0.025, 0.025, 5.0, 4, 'Bamboo', [-0.47, 0.85, 0], [Math.PI / 2, 0, 0]);
  addCyl(trellis, 0.025, 0.025, 5.0, 4, 'Bamboo', [0.47, 0.85, 0], [Math.PI / 2, 0, 0]);

  // 4. 攀爬瓜藤与翠绿叶片 (沿顶部与横竿自然覆盖)
  for (let i = 0; i <= 6; i++) {
    const z = -1.8 + i * 0.60;
    // 顶部垂拂藤叶
    addCone(trellis, 0.28, 0.32, 5, 'VegGreen', [-0.15, 2.06, z], [0, 0, -0.38]);
    addCone(trellis, 0.28, 0.32, 5, 'VegGreen', [0.15, 2.06, z], [0, 0, 0.38]);
    // 脊梁中心嫩叶
    addCone(trellis, 0.20, 0.22, 5, 'PlantLeaf', [0, 2.14, z + 0.1]);
  }

  // 5. 垂挂水乡丝瓜与青翠长豆角 (带吊藤系于中层竹
  const vegetableConfigs = [
    { type: 'loofah', x: -0.24, z: -1.4, r: 0.045, len: 0.44 },
    { type: 'beans',  x: 0.24,  z: -0.8, r: 0.020, len: 0.50 },
    { type: 'loofah', x: -0.24, z: -0.1, r: 0.050, len: 0.46 },
    { type: 'beans',  x: 0.24,  z: 0.5,  r: 0.020, len: 0.48 },
    { type: 'loofah', x: -0.24, z: 1.2,  r: 0.042, len: 0.40 },
    { type: 'beans',  x: 0.24,  z: 1.7,  r: 0.020, len: 0.52 },
  ];

  for (const v of vegetableConfigs) {
    // 吊蔓细茎 (从中层横竹 y = 1.45 垂直挂下
    addCyl(trellis, 0.012, 0.012, 0.16, 4, 'Bamboo', [v.x, 1.37, v.z]);
    // 蒂部顶叶
    addCone(trellis, 0.14, 0.12, 4, 'PlantLeaf', [v.x, 1.44, v.z]);
    if (v.type === 'loofah') {
      // 饱满翠绿丝瓜
      addCyl(trellis, v.r * 0.9, v.r, v.len, 6, 'VegGreen', [v.x, 1.15, v.z], [0.06, 0, 0.04]);
    } else {
      // 双条青翠长豆角
      addCyl(trellis, v.r, v.r, v.len, 4, 'VegGreen', [v.x - 0.02, 1.12, v.z], [0.05, 0, -0.05]);
      addCyl(trellis, v.r, v.r, v.len * 0.95, 4, 'VegGreen', [v.x + 0.02, 1.13, v.z], [-0.04, 0, 0.05]);
    }
  }

  // 6. 菜园劳作小品：水乡长条凳、圆篾筛与水桶
  // 水乡木长条凳 (WoodPlank, 凳板与四斜腿
  const bench = new THREE.Group();
  bench.position.set(2.2, 0, 0.8);
  addBox(bench, 0.32, 0.06, 1.10, 'WoodPlank', [0, 0.36, 0]);
  addBox(bench, 0.06, 0.32, 0.06, 'WoodDark', [-0.10, 0.17, -0.42], [0, 0, 0.1]);
  addBox(bench, 0.06, 0.32, 0.06, 'WoodDark', [0.10, 0.17, -0.42], [0, 0, -0.1]);
  addBox(bench, 0.06, 0.32, 0.06, 'WoodDark', [-0.10, 0.17, 0.42], [0, 0, 0.1]);
  addBox(bench, 0.06, 0.32, 0.06, 'WoodDark', [0.10, 0.17, 0.42], [0, 0, -0.1]);
  trellis.add(bench);

  // 竹编采收圆篾筛 (盛着新鲜采摘的丝瓜与豆角)
  addCyl(trellis, 0.28, 0.26, 0.06, 8, 'Bamboo', [2.2, 0.41, 0.8]);
  addCyl(trellis, 0.035, 0.035, 0.32, 5, 'VegGreen', [2.2, 0.44, 0.8], [0, 0.4, Math.PI / 2]);

  // 浇水木提桶
  addCyl(trellis, 0.18, 0.15, 0.34, 8, 'WoodPlank', [2.2, 0.27, -0.6]);
  addCyl(trellis, 0.14, 0.14, 0.02, 8, 'Water', [2.2, 0.38, -0.6]);

  yard.add(trellis);
  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 8. 水乡菜圃·香葱萝卜畦 */
function buildYardVeggieRadish() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_veggie_radish';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 4 道高起垄沟
  const ridges = [-2.1, -0.7, 0.7, 2.1];
  for (let i = 0; i < ridges.length; i++) {
    const rx = ridges[i];
    addBox(yard, 1.0, 0.18, 5.2, 'MudGround', [rx, 0.18, 0]);

    if (i < 2) {
      // 白萝卜畦：露出的白萝卜与绿缨
      for (let z = -2.0; z <= 2.0; z += 0.65) {
        addCyl(yard, 0.08, 0.06, 0.22, 6, 'VegRadish', [rx, 0.35, z]);
        addCone(yard, 0.18, 0.25, 5, 'VegGreen', [rx, 0.52, z]);
      }
    } else {
      // 细香葱畦：紧密排布的细翠香葱丛
      for (let z = -2.1; z <= 2.1; z += 0.5) {
        addCone(yard, 0.14, 0.35, 4, 'VegGreen', [rx - 0.2, 0.38, z]);
        addCone(yard, 0.14, 0.35, 4, 'VegGreen', [rx + 0.2, 0.38, z]);
      }
    }
  }

  // 靠边平放的小铁锄
  const hoe = new THREE.Group();
  hoe.position.set(-0.5, 0.12, 2.8);
  addCyl(hoe, 0.02, 0.02, 1.2, 4, 'WoodTimber', [0, 0.05, 0], [0, 0, Math.PI / 2]);
  addBox(hoe, 0.05, 0.12, 0.18, 'IronMetal', [-0.6, 0.06, 0]);
  yard.add(hoe);

  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 9. 水乡青石作坊·石制工具台 (yard_1_s */
function buildYardStonework() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_stonework';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 作坊地面青石板铺装 (主工位铺装防尘平整青石
  addBox(yard, 3.2, 0.02, 2.2, 'Stone', [0, 0.105, 0.1]);

  // 2. 厚重青石大雕凿工作台 (2.5 × 0.88
  const bench = new THREE.Group();
  bench.position.set(0, 0, 0.1);
  // 四角厚重青石雕花台墩 (StoneDark + S
  const pierPositions = [
    [-0.95, -0.45],
    [0.95, -0.45],
    [-0.95, 0.45],
    [0.95, 0.45],
  ];
  for (const [px, pz] of pierPositions) {
    addBox(bench, 0.36, 0.68, 0.36, 'StoneDark', [px, 0.44, pz]);
    addBox(bench, 0.42, 0.10, 0.42, 'Stone', [px, 0.15, pz]);
  }
  // 中间横向加固石穿带
  addBox(bench, 1.6, 0.14, 0.20, 'StoneDark', [0, 0.40, 0]);
  // 顶层巨型平整抛光青石板台面
  addBox(bench, 2.5, 0.16, 1.3, 'Stone', [0, 0.86, 0]);

  // 3. 台上石匠雕刻陈设与工具
  // 半成品莲花覆盆柱础 (水乡建筑经典石雕构件：方座
  addBox(bench, 0.52, 0.08, 0.52, 'Stone', [-0.55, 0.98, 0.1]);
  addCyl(bench, 0.22, 0.22, 0.10, 8, 'StoneDark', [-0.55, 1.07, 0.1]);
  addCone(bench, 0.20, 0.08, 8, 'Stone', [-0.55, 1.16, 0.1]);

  // 双层细磨砥石与水盂
  addBox(bench, 0.14, 0.04, 0.30, 'StoneDark', [0.10, 0.96, 0.28]);
  addBox(bench, 0.12, 0.03, 0.26, 'Stone', [0.10, 0.995, 0.28]);
  addCyl(bench, 0.08, 0.06, 0.08, 6, 'CeramicVat', [0.28, 0.98, 0.28]);

  // 锻铁雕刻尖凿、平凿与凿槽
  addCyl(bench, 0.016, 0.012, 0.34, 4, 'IronMetal', [0.08, 0.96, -0.22], [0, 0.2, 0.35]);
  addCyl(bench, 0.020, 0.014, 0.32, 4, 'IronMetal', [0.18, 0.96, -0.25], [0, -0.1, 0.4]);
  addCyl(bench, 0.014, 0.010, 0.28, 4, 'IronMetal', [0.28, 0.96, -0.20], [0, 0.3, 0.3]);

  // 石工木柄带铁箍圆槌
  addBox(bench, 0.035, 0.36, 0.035, 'WoodDark', [0.55, 0.96, -0.05], [0.15, 0, -0.35]);
  addBox(bench, 0.11, 0.15, 0.11, 'IronMetal', [0.63, 1.06, -0.05]);

  // 木制角尺与墨斗
  addBox(bench, 0.30, 0.018, 0.035, 'WoodPlank', [-0.10, 0.95, -0.32]);
  addBox(bench, 0.035, 0.018, 0.24, 'WoodPlank', [-0.23, 0.95, -0.22]);
  addBox(bench, 0.08, 0.06, 0.12, 'WoodDark', [-0.25, 0.97, -0.35]);

  yard.add(bench);

  // 4. 工匠青石绣墩/雕花石鼓凳 (Craftsma
  addCyl(yard, 0.22, 0.25, 0.40, 8, 'Stone', [-0.6, 0.30, -1.05]);
  addCyl(yard, 0.25, 0.25, 0.06, 8, 'StoneDark', [-0.6, 0.49, -1.05]);

  // 5. 待雕石料堆码区 (垫防潮方木，层层码放粗凿荒
  const rawStone = new THREE.Group();
  rawStone.position.set(-2.1, 0, 1.4);
  // 底部两道木垫枕
  addBox(rawStone, 1.7, 0.08, 0.12, 'WoodPlank', [0, 0.14, -0.36]);
  addBox(rawStone, 1.7, 0.08, 0.12, 'WoodPlank', [0, 0.14, 0.36]);
  // 底层巨型粗凿青石条
  addBox(rawStone, 1.65, 0.20, 1.10, 'Stone', [0, 0.28, 0]);
  // 隔离木隔条
  addBox(rawStone, 1.5, 0.04, 0.08, 'WoodPlank', [0, 0.40, -0.30]);
  addBox(rawStone, 1.5, 0.04, 0.08, 'WoodPlank', [0, 0.40, 0.30]);
  // 中层深青石料
  addBox(rawStone, 1.45, 0.18, 0.88, 'StoneDark', [0, 0.51, 0]);
  // 顶层小青石方块料
  addBox(rawStone, 0.95, 0.16, 0.65, 'Stone', [-0.15, 0.68, 0]);
  // 斜靠在料堆上的锻铁大撬棍
  addCyl(rawStone, 0.024, 0.024, 1.40, 4, 'IronMetal', [0.85, 0.52, 0.2], [0.25, 0, -0.35]);
  yard.add(rawStone);

  // 6. 水乡传统石雕构件成品区 (一对水乡经典抱鼓石
  // 抱鼓石 A
  addBox(yard, 0.44, 0.22, 0.62, 'Stone', [-2.1, 0.21, -1.5]);
  addCyl(yard, 0.24, 0.24, 0.22, 10, 'StoneDark', [-2.1, 0.52, -1.5], [0, 0, Math.PI / 2]);
  addCone(yard, 0.09, 0.06, 6, 'Stone', [-1.98, 0.52, -1.5], [0, 0, -Math.PI / 2]);
  // 抱鼓石 B
  addBox(yard, 0.44, 0.22, 0.62, 'Stone', [-2.1, 0.21, -0.7]);
  addCyl(yard, 0.24, 0.24, 0.22, 10, 'StoneDark', [-2.1, 0.52, -0.7], [0, 0, Math.PI / 2]);
  addCone(yard, 0.09, 0.06, 6, 'Stone', [-1.98, 0.52, -0.7], [0, 0, -Math.PI / 2]);

  // 八角青石臼与石杵
  addCyl(yard, 0.26, 0.20, 0.36, 8, 'StoneDark', [-1.2, 0.28, -1.5]);
  addCyl(yard, 0.19, 0.19, 0.04, 8, 'InteriorVoid', [-1.2, 0.445, -1.5]);
  addCyl(yard, 0.04, 0.04, 0.55, 6, 'Stone', [-1.2, 0.52, -1.5], [0.35, 0, 0.2]);

  // 7. 洗石磨石大水槽与大圆石碾磨盘 (深开凿水槽用
  // 青石大洗水槽 (外槽 + 清透蓄水)
  addBox(yard, 1.40, 0.42, 0.85, 'StoneDark', [2.1, 0.31, 1.4]);
  addBox(yard, 1.18, 0.04, 0.65, 'Water', [2.1, 0.47, 1.4]);
  // 槽边横搁木板与汲水瓢
  addBox(yard, 0.14, 0.03, 0.88, 'WoodPlank', [2.45, 0.53, 1.4]);
  addCyl(yard, 0.08, 0.06, 0.09, 6, 'CeramicVat', [2.45, 0.59, 1.4]);
  // 斜靠水槽的重型大石碾盘
  addCyl(yard, 0.38, 0.38, 0.15, 10, 'Stone', [1.22, 0.42, 1.4], [0, 0, Math.PI / 2 + 0.16]);

  // 8. 散落的凿打石角与碎石屑 (增添工坊真实劳作质
  addBox(yard, 0.15, 0.09, 0.13, 'StoneDark', [0.85, 0.145, -0.75], [0.2, 0.4, 0]);
  addBox(yard, 0.12, 0.07, 0.16, 'Stone', [1.05, 0.135, -0.55], [0, 0.2, 0.3]);
  addBox(yard, 0.16, 0.10, 0.14, 'StoneDark', [-1.15, 0.15, 0.85], [0.1, 0.3, 0]);

  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 10. 水井·水乡古井水院 (yard_1_wel */
function buildYardWell() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_well';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 井台青石板铺装地坪与排水暗槽 (4.4 ×
  addBox(yard, 4.4, 0.06, 4.4, 'Stone', [0, 0.13, 0]);
  // 井台边缘青石排水浅沟槽 (防滑与引流)
  addBox(yard, 0.16, 0.04, 4.4, 'StoneDark', [2.25, 0.11, 0]);
  addBox(yard, 4.4, 0.04, 0.16, 'StoneDark', [0, 0.11, 2.25]);

  // 2. 八角形青石井圈 (外径 1.8m，内径 1.
  const well = new THREE.Group();
  well.position.set(0, 0.16, 0);
  addCyl(well, 0.95, 0.95, 0.85, 8, 'Stone', [0, 0.425, 0]);
  addCyl(well, 0.70, 0.70, 0.86, 8, 'InteriorVoid', [0, 0.43, 0]); // 井口中空
  addCyl(well, 0.68, 0.68, 0.04, 8, 'Water', [0, 0.25, 0]); // 清澈深井水

  // 原木双立柱高挑井架
  const frame = new THREE.Group();
  addCyl(frame, 0.09, 0.09, 2.5, 6, 'WoodTimber', [-0.95, 1.25, 0]);
  addCyl(frame, 0.09, 0.09, 2.5, 6, 'WoodTimber', [0.95, 1.25, 0]);
  addBox(frame, 2.2, 0.14, 0.14, 'WoodTimber', [0, 2.45, 0]); // 顶梁

  // 老式木制辘轳 (转轴、摇柄、缠绕麻绳)
  addCyl(frame, 0.12, 0.12, 1.2, 8, 'WoodDark', [0, 2.15, 0], [0, 0, Math.PI / 2]);
  addCyl(frame, 0.04, 0.04, 0.45, 4, 'IronMetal', [0.85, 2.15, 0], [0, 0, Math.PI / 2]); // 摇臂铁轴
  addBox(frame, 0.05, 0.35, 0.05, 'IronMetal', [1.1, 2.0, 0]); // 摇柄

  // 垂挂粗麻绳与取水木桶 (带金属铁箍与提梁)
  addCyl(frame, 0.015, 0.015, 1.3, 4, 'Bamboo', [0, 1.5, 0]);
  addCyl(frame, 0.20, 0.17, 0.34, 8, 'WoodPlank', [0, 0.82, 0]);
  addCyl(frame, 0.205, 0.205, 0.025, 8, 'IronMetal', [0, 0.82, 0]); // 桶身铁箍
  addBox(frame, 0.025, 0.22, 0.025, 'WoodDark', [0, 1.02, 0]);       // 提梁
  well.add(frame);
  yard.add(well);

  // 3. 井台旁打水实木水桶与扁担 (立于青石井台上，
  // 井台木水桶 A (带双铁箍与高拱提手)
  addCyl(yard, 0.22, 0.18, 0.38, 8, 'WoodPlank', [-1.35, 0.35, 0.65]);
  addCyl(yard, 0.225, 0.225, 0.025, 8, 'IronMetal', [-1.35, 0.26, 0.65]);
  addCyl(yard, 0.205, 0.205, 0.025, 8, 'IronMetal', [-1.35, 0.44, 0.65]);
  addCyl(yard, 0.19, 0.19, 0.02, 8, 'Water', [-1.35, 0.52, 0.65]); // 桶内盈盈清水
  addBox(yard, 0.03, 0.24, 0.36, 'WoodDark', [-1.35, 0.58, 0.65]); // 提梁

  // 井台木水桶 B
  addCyl(yard, 0.20, 0.17, 0.36, 8, 'WoodPlank', [-1.35, 0.34, -0.65]);
  addCyl(yard, 0.205, 0.205, 0.025, 8, 'IronMetal', [-1.35, 0.25, -0.65]);
  addCyl(yard, 0.185, 0.185, 0.025, 8, 'IronMetal', [-1.35, 0.43, -0.65]);
  addCyl(yard, 0.17, 0.17, 0.02, 8, 'Water', [-1.35, 0.50, -0.65]);
  addBox(yard, 0.03, 0.22, 0.32, 'WoodDark', [-1.35, 0.56, -0.65]);

  // 挑水用的竹扁担 (横卧于两桶之间)
  addCyl(yard, 0.022, 0.022, 1.55, 5, 'Bamboo', [-1.35, 0.55, 0], [Math.PI / 2, 0, 0]);

  // 4. 井台边捶布洗衣青石长案、洗涤木盆与洗衣道具
  addBox(yard, 1.6, 0.22, 0.65, 'Stone', [1.8, 0.27, 1.4]);
  // 案上木制洗衣浅盆 (带清水)
  addCyl(yard, 0.24, 0.21, 0.12, 8, 'WoodPlank', [1.5, 0.44, 1.4]);
  addCyl(yard, 0.20, 0.20, 0.02, 8, 'Water', [1.5, 0.48, 1.4]);
  // 案上石工/捣衣棒 (捶布槌)
  addBox(yard, 0.045, 0.045, 0.32, 'WoodDark', [2.15, 0.40, 1.25], [0, 0.25, 0]);
  // 案上叠放的水乡水乡蓝印花布
  addBox(yard, 0.28, 0.06, 0.24, 'DyeIndigo', [2.15, 0.41, 1.55]);

  // 洗衣用实木小板凳
  addBox(yard, 0.65, 0.26, 0.32, 'WoodPlank', [1.8, 0.29, 2.15]);

  // 5. 后院储水粗陶大水缸与长柄竹水勺 (方便沉淀储
  addCyl(yard, 0.44, 0.34, 0.70, 8, 'CeramicVat', [-2.2, 0.45, -1.8]);
  addCyl(yard, 0.42, 0.42, 0.04, 8, 'Water', [-2.2, 0.74, -1.8]); // 缸内清亮井水
  addBox(yard, 0.48, 0.04, 0.48, 'WoodPlank', [-2.25, 0.81, -1.9], [0, 0.2, 0]); // 半掩木盖板
  addCyl(yard, 0.015, 0.015, 0.58, 4, 'Bamboo', [-2.0, 0.83, -1.6], [0.35, 0.4, 0]); // 搁在缸沿的竹水勺
  addCyl(yard, 0.06, 0.05, 0.08, 6, 'CeramicVat', [-1.82, 0.86, -1.45]); // 勺头

  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 11. 染缸与晾晒的布匹 */
function buildYardDyevat() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_dyevat';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 地基铺装：中央整体铺设平整防滑青石作业石板台
  // 将晒布高架、3 口大染缸、调色长几、备料区全部统一
  addBox(yard, 6.4, 0.06, 4.0, 'Stone', [0, 0.13, 0.2]);
  // 青石台边缘四周深色条石整齐收边
  addBox(yard, 6.56, 0.08, 0.16, 'StoneDark', [0, 0.14, -1.88]); // 北收边
  addBox(yard, 6.56, 0.08, 0.16, 'StoneDark', [0, 0.14, 2.28]);  // 南收边
  addBox(yard, 0.16, 0.08, 4.0, 'StoneDark', [-3.28, 0.14, 0.2]); // 西收边
  addBox(yard, 0.16, 0.08, 4.0, 'StoneDark', [3.28, 0.14, 0.2]);  // 东收边

  // 2. 高挑三跨水乡晒布原木高架 (立于 Z = -
  const dyeRack = new THREE.Group();
  dyeRack.position.set(0, 0, -0.8);

  // 4 根挺拔原木高立柱 (下置青石柱础)，形成规范整
  const postX = [-2.4, -0.8, 0.8, 2.4];
  for (const px of postX) {
    addCyl(dyeRack, 0.14, 0.16, 0.10, 8, 'StoneDark', [px, 0.21, 0]); // 青石柱础
    addCyl(dyeRack, 0.09, 0.09, 3.45, 6, 'WoodDark', [px, 1.88, 0]);   // 原木主柱
  }
  // 顶层大通梁 (长 5.6m，截面 0.14x0.1
  addBox(dyeRack, 5.6, 0.14, 0.14, 'WoodDark', [0, 3.55, 0]);

  // 两侧稳固原木斜撑 (力学支撑，展现古代工坊真实木构
  addCylinderBetween(dyeRack, [-2.4, 0.35, -0.6], [-2.4, 2.2, 0.0], 0.045, 0.045, 4, 'WoodTimber');
  addCylinderBetween(dyeRack, [2.4, 0.35, -0.6], [2.4, 2.2, 0.0], 0.045, 0.045, 4, 'WoodTimber');

  // 三跨横向晾布横杆 (高 Y: 3.25) 与垂挂长
  const bays = [
    { cx: -1.6, clothMat: 'DyeIndigo', isPattern: true },
    { cx: 0.0, clothMat: 'ClothRed', isPattern: false },
    { cx: 1.6, clothMat: 'DyeWhite', isPattern: false },
  ];

  for (const bay of bays) {
    // 穿横杆
    addCyl(dyeRack, 0.035, 0.035, 1.56, 4, 'WoodTimber', [bay.cx, 3.25, 0], [0, 0, Math.PI / 2]);

    // 垂挂大幅平整长布匹 (宽 1.35m, 垂长 2.
    addBox(dyeRack, 1.35, 2.40, 0.03, bay.clothMat, [bay.cx, 2.05, 0]);

    // 西跨蓝印花布点缀经典水乡白印花带
    if (bay.isPattern) {
      addBox(dyeRack, 1.15, 0.25, 0.035, 'DyeWhite', [bay.cx, 2.70, 0]);
      addBox(dyeRack, 1.15, 0.25, 0.035, 'DyeWhite', [bay.cx, 2.05, 0]);
      addBox(dyeRack, 1.15, 0.25, 0.035, 'DyeWhite', [bay.cx, 1.40, 0]);
    }

    // 底部横穿实竹防风坠杆 (长 1.45m)
    addCyl(dyeRack, 0.022, 0.022, 1.45, 4, 'Bamboo', [bay.cx, 0.86, 0], [0, 0, Math.PI / 2]);
  }
  yard.add(dyeRack);

  // 3. 三口传统深陶敞口大染缸 (一字排布于 Z =
  const vatDefs = [
    { x: -1.6, liquidMat: 'DyeLiquid', clothMat: 'DyeIndigo' },
    { x: 0.0, liquidMat: 'DyeRed', clothMat: 'ClothRed' },
    { x: 1.6, liquidMat: 'DyeYellow', clothMat: 'ClothYellow' },
  ];

  for (let i = 0; i < vatDefs.length; i++) {
    const vd = vatDefs[i];
    const vat = new THREE.Group();
    vat.position.set(vd.x, 0, 1.1);

    // (1) 稳固石制缸座垫石 (Y: 0.13 ~ 0
    addCyl(vat, 0.46, 0.48, 0.06, 12, 'StoneDark', [0, 0.16, 0]);

    // (2) 粗陶圆瓮缸身 (上宽下敛，高 0.72m，
    addCyl(vat, 0.54, 0.42, 0.42, 12, 'CeramicVat', [0, 0.40, 0]); // 下段
    addCyl(vat, 0.58, 0.54, 0.30, 12, 'CeramicVat', [0, 0.76, 0]); // 上段鼓腹

    // (3) 缸内清澈饱满的波光染液面 (置于 Y =
    addCyl(vat, 0.51, 0.51, 0.03, 12, vd.liquidMat, [0, 0.90, 0]);

    // (4) 外翻加厚陶缸唇口环沿 (以 12 段首尾连
    for (let s = 0; s < 12; s++) {
      const angle = (s * Math.PI * 2) / 12;
      const rx = Math.cos(angle) * 0.55;
      const rz = Math.sin(angle) * 0.55;
      addBox(vat, 0.30, 0.06, 0.10, 'CeramicVat', [rx, 0.91, rz], [0, -angle, 0]);
    }

    // (5) 缸内斜搭的实木搅染木耙 (把手向斜前方伸出
    addCyl(vat, 0.022, 0.022, 1.35, 5, 'WoodTimber', [0.15, 1.08, 0.15], [0.35, 0.1, -0.3]);
    addBox(vat, 0.14, 0.24, 0.022, 'WoodDark', [0.28, 0.78, 0.28], [0.35, 0.1, -0.3]);

    // (6) 缸沿贴垂的浸染湿布 (整齐由内沿向缸壁外翻
    addBox(vat, 0.28, 0.025, 0.22, vd.clothMat, [-0.36, 0.925, 0.36], [0, Math.PI / 4, 0]); // 缸沿搭口段
    addBox(vat, 0.28, 0.40, 0.025, vd.clothMat, [-0.43, 0.72, 0.43], [0, Math.PI / 4, 0]);   // 外壁下垂段

    yard.add(vat);
  }

  // 4. 左侧生草备料区 (X = -2.7, Z =
  // (1) 编织竹背篓 (盛装新鲜采收的蓝草翠叶)
  addCyl(yard, 0.34, 0.26, 0.46, 8, 'Bamboo', [-2.6, 0.39, 1.0]);
  addCyl(yard, 0.32, 0.32, 0.08, 8, 'VegGreen', [-2.6, 0.60, 1.0]);
  // (2) 靠墙整齐倚立的挑布竹竿
  addCyl(yard, 0.025, 0.025, 2.4, 4, 'Bamboo', [-2.9, 1.25, -0.2], [-0.15, 0, 0.1]);
  addCyl(yard, 0.025, 0.025, 2.4, 4, 'Bamboo', [-2.75, 1.25, -0.2], [-0.15, 0, 0.1]);
  // (3) 取水木水桶
  addCyl(yard, 0.18, 0.15, 0.32, 8, 'WoodPlank', [-2.6, 0.32, 1.8]);
  addCyl(yard, 0.16, 0.16, 0.02, 8, 'Water', [-2.6, 0.45, 1.8]);

  // 5. 右侧调色案几区 (X = 2.6, Z =
  // (1) 规整条木工匠大案几 (长 1.1m, 宽
  const bench = new THREE.Group();
  bench.position.set(2.6, 0, 1.0);
  addBox(bench, 1.10, 0.06, 0.48, 'WoodPlank', [0, 0.52, 0]);
  addCyl(bench, 0.04, 0.04, 0.48, 4, 'WoodTimber', [-0.45, 0.25, -0.18]);
  addCyl(bench, 0.04, 0.04, 0.48, 4, 'WoodTimber', [-0.45, 0.25, 0.18]);
  addCyl(bench, 0.04, 0.04, 0.48, 4, 'WoodTimber', [0.45, 0.25, -0.18]);
  addCyl(bench, 0.04, 0.04, 0.48, 4, 'WoodTimber', [0.45, 0.25, 0.18]);
  addBox(bench, 0.90, 0.04, 0.04, 'WoodDark', [0, 0.20, -0.18]);
  addBox(bench, 0.90, 0.04, 0.04, 'WoodDark', [0, 0.20, 0.18]);

  // (2) 案几上整齐摆放的调色道具
  addCyl(bench, 0.12, 0.09, 0.20, 6, 'CeramicVat', [-0.30, 0.65, -0.06]);
  addCyl(bench, 0.10, 0.10, 0.02, 6, 'DyeRed', [-0.30, 0.74, -0.06]);
  addCyl(bench, 0.10, 0.06, 0.08, 6, 'DyeWhite', [0.0, 0.59, 0.06]);
  addCyl(bench, 0.08, 0.08, 0.02, 6, 'DyeIndigo', [0.0, 0.62, 0.06]);
  addBox(bench, 0.32, 0.08, 0.24, 'DyeIndigo', [0.32, 0.59, 0]);
  addBox(bench, 0.28, 0.03, 0.20, 'DyeWhite', [0.32, 0.645, 0]);
  yard.add(bench);

  // 6. 前方染工休息与验色长板凳 (X = 0, Z
  const dyeStool = new THREE.Group();
  dyeStool.position.set(0, 0, 2.4);
  addBox(dyeStool, 1.40, 0.05, 0.28, 'WoodTimber', [0, 0.33, 0]);
  addCyl(dyeStool, 0.035, 0.035, 0.32, 4, 'WoodDark', [-0.55, 0.165, 0], [0, 0, 0.12]);
  addCyl(dyeStool, 0.035, 0.035, 0.32, 4, 'WoodDark', [0.55, 0.165, 0], [0, 0, -0.12]);
  addCyl(dyeStool, 0.06, 0.06, 0.38, 8, 'ClothRed', [0.40, 0.41, 0], [0, 0, Math.PI / 2]);
  yard.add(dyeStool);

  addStandaloneWatersideYardFence(yard);
  return yard;
}

/* 12. 花圃 */
function buildYardFlowerbed() {
  const yard = new THREE.Group();
  yard.name = 'house_2002_yard_1_flowerbed';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 园林式曲形青砖青石花台 (占地约 4.5 × 2.
  const bed = new THREE.Group();
  bed.position.set(0, 0, -1.0);
  addBox(bed, 4.6, 0.35, 2.4, 'Stone', [0, 0.275, 0]);
  addBox(bed, 4.3, 0.25, 2.1, 'MudGround', [0, 0.35, 0]); // 花泥

  // 太湖石立峰假山 (中央叠石)
  const rock = new THREE.Group();
  rock.position.set(0, 0.45, 0);
  addBox(rock, 0.75, 1.2, 0.55, 'StoneDark', [0, 0.6, 0]);
  addBox(rock, 0.55, 0.7, 0.45, 'StoneDark', [-0.3, 0.35, 0.1]);
  addBox(rock, 0.45, 0.6, 0.45, 'StoneDark', [0.3, 0.3, -0.1]);
  bed.add(rock);

  // 锦簇花团：金秋黄菊与红山茶
  const flowers = [
    [-1.4, 0.5, 'FlowerGold'],
    [-1.0, -0.4, 'FlowerRed'],
    [1.0, 0.4, 'FlowerGold'],
    [1.4, -0.3, 'FlowerRed'],
  ];
  for (const [fx, fz, mat] of flowers) {
    addCone(bed, 0.35, 0.40, 6, 'VegGreen', [fx, 0.65, fz]);
    addCone(bed, 0.25, 0.25, 5, mat, [fx, 0.85, fz]);
  }
  yard.add(bed);

  // 前院置青石绣花圆桌与两张圆凳
  const table = new THREE.Group();
  table.position.set(0, 0, 1.8);
  addCyl(table, 0.65, 0.65, 0.10, 12, 'Stone', [0, 0.65, 0]); // 桌面
  addCyl(table, 0.22, 0.26, 0.55, 8, 'Stone', [0, 0.375, 0]); // 柱脚
  // 两侧青石圆凳
  addCyl(table, 0.25, 0.25, 0.38, 8, 'Stone', [-1.1, 0.29, 0]);
  addCyl(table, 0.25, 0.25, 0.38, 8, 'Stone', [1.1, 0.29, 0]);
  yard.add(table);

  addStandaloneWatersideYardFence(yard);
  return yard;
}

// 7. 门单位实例化 (4 种，2.2 × 2.2

// 7. 门单位实例化 (6 种门扇，2.20 × 2
function buildDoorBase() {
  const door = new THREE.Group();
  door.position.set(0, 0, 0);
  return door;
}

/* 1. 木板门 (door_1_wooden) */
function buildDoorWooden() {
  const door = buildDoorBase();
  door.name = 'house_2002_door_1_wooden';

  const w = 1.90, h = 2.00, d = 0.12;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    addBox(door, leafW, h, d, 'WoodTimber', [lx, baseY, 0]);
    addBox(door, leafW, 0.10, d * 1.3, 'WoodDark', [lx, baseY + h * 0.35, 0]);
    addBox(door, leafW, 0.10, d * 1.3, 'WoodDark', [lx, baseY - h * 0.35, 0]);
    addCyl(door, 0.08, 0.08, 0.03, 8, 'IronMetal', [lx - side * (leafW * 0.3), baseY, 0.08], [Math.PI / 2, 0, 0]);
  }

  return door;
}

/* 2. 雕花木门 (door_1_carved) */
function buildDoorCarved() {
  const door = buildDoorBase();
  door.name = 'house_2002_door_1_carved';

  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    addBox(door, leafW, h, d, 'WoodPlank', [lx, baseY, 0]);
    addBox(door, leafW - 0.12, h * 0.48, d * 0.4, 'WindowPaper', [lx, baseY + h * 0.22, 0.01]);
    for (let i = -1; i <= 1; i++) {
      addBox(door, 0.04, h * 0.46, d * 0.6, 'WoodDark', [lx + i * 0.2, baseY + h * 0.22, 0.02]);
      addBox(door, leafW - 0.14, 0.04, d * 0.6, 'WoodDark', [lx, baseY + h * 0.22 + i * 0.22, 0.02]);
    }
    addBox(door, leafW - 0.12, h * 0.34, 0.04, 'WoodDark', [lx, baseY - h * 0.26, 0.02]);
    addBox(door, 0.04, 0.22, 0.04, 'BrassMetal', [lx - side * (leafW * 0.32), baseY, 0.08]);
  }

  return door;
}

/* 3. 花窗木门 (door_1_lattice) */
function buildDoorLattice() {
  const door = buildDoorBase();
  door.name = 'house_2002_door_1_lattice';

  const w = 1.90, h = 2.00, d = 0.12;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    addBox(door, leafW, h, d, 'WoodPlank', [lx, baseY, 0]);
    addBox(door, leafW - 0.14, h * 0.52, d * 0.4, 'WindowPaper', [lx, baseY + h * 0.20, 0.01]);
    for (let i = -1; i <= 1; i++) {
      addBox(door, 0.03, h * 0.50, d * 0.6, 'WoodDark', [lx + i * 0.22, baseY + h * 0.20, 0.02]);
      addBox(door, leafW - 0.16, 0.03, d * 0.6, 'WoodDark', [lx, baseY + h * 0.20 + i * 0.25, 0.02]);
    }
    addBox(door, leafW, 0.08, d * 1.2, 'WoodDark', [lx, baseY - 0.15, 0]);
    addBox(door, 0.04, 0.25, 0.05, 'BrassMetal', [lx - side * (leafW * 0.3), baseY - 0.05, 0.08]);
  }

  return door;
}

/* 4. 植物装饰门 (door_1_plants) */
function buildDoorPlants() {
  const door = buildDoorWooden();
  door.name = 'house_2002_door_1_plants';

  const vineGroup = new THREE.Group();
  vineGroup.name = 'ivy_and_peach_blossoms';

  const leafGeom = createPetalGeometry(0.24, 0.15, 0.28, 0.3);
  const petalGeom = createPetalGeometry(0.18, 0.13, 0.32, 0.35);

  const leafMat = MATERIALS['PlantLeaf'];
  const petalMat = MATERIALS['PlantFlower'];

  const leafPlacements = [
    { p: [-0.85, 0.6, 0.09], r: [0, 0, 0.4] },
    { p: [-0.92, 1.1, 0.09], r: [0, 0, -0.3] },
    { p: [-0.88, 1.6, 0.09], r: [0, 0, 0.5] },
    { p: [-0.55, 1.95, 0.09], r: [0, 0, 1.3] },
    { p: [-0.15, 2.02, 0.09], r: [0, 0, 1.6] },
    { p: [0.25, 2.02, 0.09], r: [0, 0, 1.5] },
    { p: [0.65, 1.95, 0.09], r: [0, 0, 1.8] },
    { p: [0.88, 1.55, 0.09], r: [0, 0, 2.5] },
    { p: [0.92, 1.05, 0.09], r: [0, 0, -2.8] },
    { p: [0.85, 0.55, 0.09], r: [0, 0, -2.4] },
  ];

  for (const lp of leafPlacements) {
    const mesh = new THREE.Mesh(leafGeom, leafMat);
    mesh.position.set(...lp.p);
    mesh.rotation.set(...lp.r);
    mesh.castShadow = true;
    vineGroup.add(mesh);
  }

  const flowerCenters = [
    [-0.88, 1.35, 0.11],
    [-0.35, 2.0, 0.11],
    [0.45, 2.0, 0.11],
    [0.90, 1.30, 0.11],
  ];

  for (const fc of flowerCenters) {
    const flower = new THREE.Group();
    flower.position.set(...fc);
    addSphere(flower, 0.04, 5, 'FlowerGold', [0, 0, 0.02]);
    for (let p = 0; p < 5; p++) {
      const angle = (p * Math.PI * 2) / 5;
      const pMesh = new THREE.Mesh(petalGeom, petalMat);
      pMesh.rotation.z = angle;
      pMesh.position.set(Math.cos(angle) * 0.04, Math.sin(angle) * 0.04, 0);
      flower.add(pMesh);
    }
    vineGroup.add(flower);
  }

  door.add(vineGroup);
  return door;
}

/* 5. 有门帘的门 (door_1_curtaine */
function buildDoorCurtained() {
  const door = buildDoorWooden();
  door.name = 'house_2002_door_1_curtained';

  const curtain = new THREE.Group();
  curtain.name = 'indigo_cloth_curtain';
  curtain.position.set(0, 1.45, 0.14);

  addCyl(curtain, 0.025, 0.025, 2.10, 8, 'Bamboo', [0, 0.65, 0], [0, 0, Math.PI / 2]);

  addBox(curtain, 0.86, 1.25, 0.03, 'DyeIndigo', [-0.46, 0, 0], [0, 0.08, 0]);
  addBox(curtain, 0.70, 0.18, 0.035, 'DyeWhite', [-0.46, -0.35, 0]);

  addBox(curtain, 0.86, 1.25, 0.03, 'DyeIndigo', [0.46, 0, 0], [0, -0.08, 0]);
  addBox(curtain, 0.70, 0.18, 0.035, 'DyeWhite', [0.46, -0.35, 0]);

  door.add(curtain);
  return door;
}

/* 6. 带红灯笼大门 (door_1_lantern */
function buildDoorLantern() {
  const door = buildDoorCarved();
  door.name = 'house_2002_door_1_lantern';

  const h = 2.00;
  addBox(door, 0.12, 0.12, 0.70, 'WoodDark', [0, h + 0.15, 0.35]);

  const lantern = new THREE.Group();
  lantern.position.set(0, h + 0.05, 0.65);

  addCyl(lantern, 0.015, 0.015, 0.30, 4, 'BrassMetal', [0, 0.30, 0]);
  addCyl(lantern, 0.16, 0.22, 0.06, 8, 'LanternGold', [0, 0.16, 0]);
  addCyl(lantern, 0.28, 0.26, 0.40, 8, 'LanternRed', [0, -0.04, 0]);
  addCyl(lantern, 0.18, 0.14, 0.06, 8, 'LanternGold', [0, -0.26, 0]);
  addCyl(lantern, 0.04, 0.02, 0.35, 6, 'LanternGold', [0, -0.45, 0]);

  const lightSocket2 = new THREE.Group();
  lightSocket2.name = 'socket_light_house_2';
  lightSocket2.position.set(0, -0.04, 0);
  lantern.add(lightSocket2);

  door.add(lantern);
  return door;
}

// 8. 16x16 典型装配组合范例生成
export function assembleCompound(config, registry) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const roomSlots = [];
  const yardSlots = [];
  const roomClones = new Map();

  const offsets = {
    TL: [-4, 0, -4], TR: [4, 0, -4],
    BL: [-4, 0, 4], BR: [4, 0, 4],
  };

  for (const [slot, unitId] of Object.entries(config.slots)) {
    const def = registry[unitId];
    if (!def) throw new Error(`未注册的单元模型: ${unitId}`);

    const clone = def.mesh.clone(true);
    clone.position.set(...offsets[slot]);
    clone.name = `${slot}_${unitId}`;

    if (def.type === 'room') {
      roomSlots.push(slot);
      roomClones.set(slot, clone);
      const standaloneRoof = clone.getObjectByName('unit_roof');
      if (standaloneRoof) clone.remove(standaloneRoof);
      const loftRoof = clone.getObjectByName('loft_roof');
      if (loftRoof) clone.remove(loftRoof);
      const midEaves = clone.getObjectByName('mid_eaves');
      if (midEaves) clone.remove(midEaves);
    } else {
      yardSlots.push(slot);
      const standaloneFence = clone.getObjectByName('standalone_fence');
      if (standaloneFence) clone.remove(standaloneFence);
    }

    compound.add(clone);
  }

  const layout = resolveHouse2002Layout(config.slots);
  const plannedDoors = layout.doors;
  const plannedBySlot = new Map();
  for (const d of plannedDoors) {
    if (!plannedBySlot.has(d.slot)) plannedBySlot.set(d.slot, []);
    plannedBySlot.get(d.slot).push(d);
  }

  const twoStorySlots = roomSlots.filter((s) => isRoom2UnitId(config.slots[s]));
  const twoStorySet = new Set(twoStorySlots);

  const NEIGHBORS = {
    TL: { wall_east: 'TR', wall_south: 'BL' },
    TR: { wall_west: 'TL', wall_south: 'BR' },
    BL: { wall_north: 'TL', wall_east: 'BR' },
    BR: { wall_north: 'TR', wall_west: 'BL' },
  };

  const chosenDoorDef = registry[config.door];

  for (const [slot, clone] of roomClones.entries()) {
    const slotDoors = plannedBySlot.get(slot) || [];
    const activeWalls = new Set(slotDoors.map((d) => d.wall));
    const roomPlan = layout.rooms.find((r) => r.slot === slot);
    const mergedWalls = new Set(roomPlan?.mergedWalls || []);

    for (const wallName of mergedWalls) {
      const wall = clone.getObjectByName(wallName);
      if (wall) clone.remove(wall);

      // 若当前房与相邻房皆为双层房，则二层对应的内侧隔墙也
      const neighbor = NEIGHBORS[slot]?.[wallName];
      if (twoStorySet.has(slot) && neighbor && twoStorySet.has(neighbor)) {
        const l2Wall = clone.getObjectByName(`l2_${wallName}`);
        if (l2Wall) {
          l2Wall.parent?.remove(l2Wall) || clone.remove(l2Wall);
        }
      }
    }

    for (const wallName of ['wall_south', 'wall_north', 'wall_east', 'wall_west']) {
      if (activeWalls.has(wallName) || mergedWalls.has(wallName)) continue;
      makeWatersideWallSolidWindow(clone, wallName);
    }

    for (const d of slotDoors) {
      setWatersideCourtyardDoor(clone, d.wall);
      if (chosenDoorDef) {
        const wall = clone.getObjectByName(d.wall);
        const doorway = wall?.getObjectByName('airtight_unbolted_door');
        const socket = doorway?.getObjectByName('socket_door');
        if (socket) {
          socket.add(chosenDoorDef.mesh.clone(true));
        }
      }
    }
  }

  if (roomSlots.length > 1) {
    compound.add(createCompoundWatersideBridges(roomSlots));
  }

  if (twoStorySlots.length > 1) {
    compound.add(createCompoundWatersideL2Bridges(twoStorySlots, roomSlots));
  }

  compound.add(createConnectedWatersideCompoundRoof(roomSlots, config.slots));
  compound.add(createCompoundWatersideWaistEaves(roomSlots, config.slots));

  if (yardSlots.length > 0) {
    compound.add(createMergedWatersidePerimeterWall(yardSlots));
  }

  return compound;
}

// 9. 模型注册表与导出管线
async function exportGlb(scene, outPath) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      async (result) => {
        try {
          if (result instanceof ArrayBuffer) {
            await writeFile(outPath, Buffer.from(result));
            resolve();
          } else {
            const jsonText = JSON.stringify(result, null, 2);
            await writeFile(outPath, jsonText, 'utf8');
            resolve();
          }
        } catch (err) {
          reject(err);
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

function computeMeshStats(object) {
  let vertices = 0;
  let triangles = 0;
  const box = new THREE.Box3();

  object.traverse((child) => {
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
      child.updateWorldMatrix(true, false);
      box.expandByObject(child);
    }
  });

  const size = new THREE.Vector3();
  box.getSize(size);

  return {
    vertices: Math.round(vertices),
    triangles: Math.round(triangles),
    bounds: {
      min: [parseFloat(box.min.x.toFixed(2)), parseFloat(box.min.y.toFixed(2)), parseFloat(box.min.z.toFixed(2))],
      max: [parseFloat(box.max.x.toFixed(2)), parseFloat(box.max.y.toFixed(2)), parseFloat(box.max.z.toFixed(2))],
      size: [parseFloat(size.x.toFixed(2)), parseFloat(size.y.toFixed(2)), parseFloat(size.z.toFixed(2))],
    },
  };
}

export function createRegistry() {
  const registry = {
    // 5 种考究单层屋
    house_2002_room_1_main: { mesh: buildRoom1Main(), nameZh: '客堂正房', type: 'room', size: [8, 8], desc: '宽阔正堂，白墙黛瓦，前檐卷棚轩廊步柱，雕花挂落，木棂长窗，正门配青石台阶' },
    house_2002_room_1_study: { mesh: buildRoom1Study(), nameZh: '书斋茶室瓦房', type: 'room', size: [8, 8], desc: '清雅书斋茶房，侧窗砌青石兰花台与太湖石盆景，檐下悬清雅茶旗木幌与竹帘，木格采光支摘窗' },
    house_2002_room_1_kitchen: { mesh: buildRoom1Kitchen(), nameZh: '水乡御厨', type: 'room', size: [8, 8], desc: '烟火厨房，后墙升起青砖人字小瓦盖烟囱，外墙置粗陶储水缸（木盖）、劈柴垛与青石淘米盆' },
    house_2002_room_1_chamber: { mesh: buildRoom1Chamber(), nameZh: '暖玉闺房', type: 'room', size: [8, 8], desc: '闺秀起居绣阁，外立面设细竹撑起之支摘花窗（撑窗），檐角悬竹编花篮与雕花雀替' },
    house_2002_room_1_storage: { mesh: buildRoom1Storage(), nameZh: '物料粮廪', type: 'room', size: [8, 8], desc: '仓储库房，青砖防潮勒脚加高，高位通风木棂条窗，檐下悬挂蒜头串、风干笋干、蓑衣斗笠' },

    // 3 种精致双层水阁楼阁
    house_2002_room_2_loft: { mesh: buildRoom2Loft(), nameZh: '重檐揽月水阁', type: 'room', size: [8, 8], desc: '气派双层水阁楼，层间飞挑小青瓦腰檐，二层美人靠木雕栏杆与苏式雕花窗，高耸重檐小青瓦顶与长明灯点' },
    house_2002_room_2_study: { mesh: buildRoom2Study(), nameZh: '天一文星书楼', type: 'room', size: [8, 8], desc: '双层穿斗书楼雅阁，二层观景花窗与外挑凭栏书案台，飞檐悬挂古铜小风铃' },
    house_2002_room_2_chamber: { mesh: buildRoom2Chamber(), nameZh: '玉兰雕花绣楼', type: 'room', size: [8, 8], desc: '双层闺秀望景楼，二层支摘撑窗与雕花雀替，层间小青瓦腰檐' },

    // 12 种水乡庭院设施
    house_2002_yard_1_woodrack: { mesh: buildYardWoodrack(), nameZh: '木材架', type: 'yard', size: [8, 8], desc: '原木原木架与柴料棚，分层堆码原木圆木，树桩砧木插铁斧配长手锯，散落劈柴垛' },
    house_2002_yard_1_dryingrack: { mesh: buildYardDryingrack(), nameZh: '晾晒架', type: 'yard', size: [8, 8], desc: '高竹竿双跨晾晒架，晾晒竹篾大晒簟盛放笋干鱼虾，靠立竹梯，地面晒席' },
    house_2002_yard_1_livestock_shed_a: { mesh: buildYardLivestockShedA(), nameZh: '瓦顶牲畜棚', type: 'yard', size: [8, 8], desc: '小青瓦单坡木棚，双联长木食槽、悬挂干草排架、青石饮水槽与系牲桩（无生灵模型）' },
    house_2002_yard_1_livestock_shed_b: { mesh: buildYardLivestockShedB(), nameZh: '青砖猪圈', type: 'yard', size: [8, 8], desc: '青砖青石矮圈墙，单坡瓦顶避雨棚、整石开凿深食槽、泥土地面、清扫铁草叉（无生灵模型）' },
    house_2002_yard_1_poultry: { mesh: buildYardPoultry(), nameZh: '家禽棚', type: 'yard', size: [8, 8], desc: '架空高脚竹木禽舍，防滑斜木跳梯、竹编蛋篓、长条竹食槽与粗陶饮水钵' },
    house_2002_yard_1_veggie_greens: { mesh: buildYardVeggieGreens(), nameZh: '水乡菜圃·青菜畦', type: 'yard', size: [8, 8], desc: '青石包边规整菜垄，种植翠绿油菜与青江菜，置打水木桶与长柄木水勺' },
    house_2002_yard_1_veggie_trellis: { mesh: buildYardVeggieTrellis(), nameZh: '水乡菜圃·瓜豆搭架畦', type: 'yard', size: [8, 8], desc: '人字形竹竿搭架，青翠藤蔓缠绕垂挂丝瓜与长豆角，畦埂平整，置小木凳与木水桶' },
    house_2002_yard_1_veggie_radish: { mesh: buildYardVeggieRadish(), nameZh: '水乡菜圃·香葱萝卜畦', type: 'yard', size: [8, 8], desc: '高垄深沟白萝卜露白根与绿缨，细翠香葱畦，垄边平放除草小铁锄' },
    house_2002_yard_1_stonework: { mesh: buildYardStonework(), nameZh: '石制工具台', type: 'yard', size: [8, 8], desc: '厚重青石大工作台，置石砧台、凿子铁锤、双色磨刀石与盛水石钵，旁堆青石板备料' },
    house_2002_yard_1_well: { mesh: buildYardWell(), nameZh: '水井', type: 'yard', size: [8, 8], desc: '青石八角古井（内蓄清亮井水），原木辘轳井架，打水双木桶与扁担，洗衣台配木盆布匹' },
    house_2002_yard_1_dyevat: { mesh: buildYardDyevat(), nameZh: '染缸与晾晒布匹', type: 'yard', size: [8, 8], desc: '传统染坊双跨高木架垂挂蓝印花布、茜草红布与白坯布，3口敞口大陶缸盛装靛蓝、茜红、栀黄三色染液' },
    house_2002_yard_1_flowerbed: { mesh: buildYardFlowerbed(), nameZh: '锦池花圃', type: 'yard', size: [8, 8], desc: '园林式曲形青砖青石花台，太湖石立峰假山，金秋黄菊山茶红花，青石圆桌圆凳' },

    // 6 种特色门扇
    house_2002_door_1_wooden: { mesh: buildDoorWooden(), nameZh: '木板门', type: 'door', size: [2.2, 2.2, 0.24], desc: '传统栗壳色实木拼板双开门，方木大门框，门楣门槛齐全，带加固横带与铸铁门环' },
    house_2002_door_1_carved: { mesh: buildDoorCarved(), nameZh: '雕花隔扇门', type: 'door', size: [2.2, 2.2, 0.24], desc: '苏作雕花长窗门，上半透光如意几何木雕格心，下半实木浮雕裙板，古铜叶形拉手' },
    house_2002_door_1_lattice: { mesh: buildDoorLattice(), nameZh: '花窗隔扇门', type: 'door', size: [2.2, 2.2, 0.24], desc: '典雅万字木格长窗隔扇门，上半高丽纸透光，下半实木腰线与古铜把手' },
    house_2002_door_1_plants: { mesh: buildDoorPlants(), nameZh: '藤花装饰门', type: 'door', size: [2.2, 2.2, 0.24], desc: '遵循 000base 植物规范 geometry.petal 统一单瓣单位构建立体常春藤绿叶与五瓣粉桃花' },
    house_2002_door_1_curtained: { mesh: buildDoorCurtained(), nameZh: '有门帘的门', type: 'door', size: [2.2, 2.2, 0.24], desc: '实木门框外额枋横架细竹竿，垂挂水乡传统水乡蓝白印花布门帘，垂褶遮蔽雅致灵动' },
    house_2002_door_1_lantern: { mesh: buildDoorLantern(), nameZh: '带红灯笼大门', type: 'door', size: [2.2, 2.2, 0.24], desc: '苏作雕花门，门楣上方伸出挑梁悬挂古风红灯笼配金黄丝穗，内嵌 socket_light_house_2 强光源' },
  };

  return registry;
}

export async function main() {
  console.log('=== 开始构建 16x16 升级版水乡青瓦民居 (house_2002) 模型套件 (纯代码真源规范) ===\n');
  verifyHouse2002Contracts();

  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_2002',
      name: '升级版水乡青瓦民居 Low Poly 组合模型套件 (house_2002)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在统计 26 种单体模型资产元数据 ---');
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

    console.log(`[OK] ${id.padEnd(36)} | ${def.nameZh.padEnd(14)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已成功生成并写入: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== house_2002 全部 26 种单体模型构建与元数据更新完毕！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
