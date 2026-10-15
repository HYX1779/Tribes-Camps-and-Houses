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
  resolveHouseLayout,
  buildYardWallSegments,
  verifyHouseOrientationContracts,
  FACE_ZH,
  fmtDeg,
} from '../house1002_orientation.mjs';

console.log(`[house_1002] Three.js 版本: r${THREE.REVISION}`);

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
  PlantLeaf: { color: 0x2F6826, roughness: 0.82, metalness: 0.0, desc: '常春藤叶片(统一petal)' },
  PlantFlower: { color: 0xEA94B5, roughness: 0.72, metalness: 0.0, desc: '五瓣粉桃花(统一petal)' },
  FlowerGold: { color: 0xEFAB32, roughness: 0.72, metalness: 0.0, desc: '秋菊黄花' },
  FlowerRed: { color: 0xC83C3C, roughness: 0.72, metalness: 0.0, desc: '山茶红花' },
  IronMetal: { color: 0x2E3033, roughness: 0.45, metalness: 0.6, desc: '黑铁锁环/农具' },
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

function addWatersideDoorway(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
  const doorway = new THREE.Group();
  doorway.name = 'airtight_unbolted_door';
  doorway.position.set(...pos);
  doorway.rotation.set(...rot);

  const frameW = 2.20;
  const frameH = 2.16;
  const jambThick = 0.14;
  const jambDepth = 0.36;

  // 1. 栗壳色深木门框 (立柱、门楣额枋、门槛)
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW, 0.16, jambDepth + 0.02, 'WoodDark', [0, frameH / 2 - 0.08, 0]); // 门楣
  addBox(doorway, frameW, 0.12, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.06, 0]); // 门槛

  // 门楣上方水乡雕花挂落饰条
  addBox(doorway, frameW + 0.1, 0.08, jambDepth * 0.6, 'WoodDark', [0, frameH / 2 + 0.04, 0]);

  // 2. 净空内部深色止口背板 (挂上门扇后正好遮住)
  const clearW = frameW - jambThick * 2;
  const clearH = frameH - 0.16 - 0.12;
  addBox(doorway, clearW + 0.08, clearH + 0.08, 0.04, 'InteriorVoid', [0, -0.02, -0.08]);

  // 3. 门扇挂接挂点 socket_door
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  group.add(doorway);
  return doorway;
}

function createWatersideTileRoof(cx, cz, spanW, spanD, ridgeLen, ridgeDir = 'X') {
  const roof = new THREE.Group();
  roof.position.set(cx, 0, cz);

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;

  // 1. 底层木椽与出檐桁条垫圈
  addBox(roof, spanW, 0.16, spanD, 'WoodDark', [0, baseH + 0.08, 0]);

  // 2. 双坡小青瓦瓦面 (由 4 层微阶梯斜收瓦垄构
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.20, t);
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

  // 3. 檐口瓦当滴水饰边 (四面微挑)
  addBox(roof, spanW + 0.12, 0.08, spanD + 0.12, 'TileEaves', [0, eavesH + 0.04, 0]);

  // 4. 正脊厚瓦压脊与脊瓦条
  if (ridgeDir === 'X') {
    // 主正脊
    addBox(roof, ridgeLen + 0.8, 0.28, 0.65, 'TileRidge', [0, peakH, 0]);
    // 正脊两端飞檐起翘 / 鸱吻 (水乡水乡特征)
    const upturnW = 0.35;
    addBox(roof, upturnW, 0.26, 0.55, 'TileRidge', [-(ridgeLen + 0.8) / 2 + 0.15, peakH + 0.12, 0], [0, 0, 0.35]);
    addBox(roof, upturnW, 0.26, 0.55, 'TileRidge', [(ridgeLen + 0.8) / 2 - 0.15, peakH + 0.12, 0], [0, 0, -0.35]);
    // 脊中宝顶
    addCone(roof, 0.18, 0.32, 6, 'TileRidge', [0, peakH + 0.25, 0]);

    // 瓦垄条：沿坡向阵列凸起瓦垄
    const ribCount = Math.max(4, Math.floor(ridgeLen / 1.1));
    for (let r = 0; r <= ribCount; r++) {
      const rx = -ridgeLen / 2 + (ridgeLen / ribCount) * r;
      // 北坡瓦垄
      addBox(roof, 0.08, 0.06, (spanD - 0.8) / 2, 'TileRidge', [rx, (peakH + eavesH) / 2, -(spanD / 4 + 0.2)], [-0.36, 0, 0]);
      // 南坡瓦垄
      addBox(roof, 0.08, 0.06, (spanD - 0.8) / 2, 'TileRidge', [rx, (peakH + eavesH) / 2, (spanD / 4 + 0.2)], [0.36, 0, 0]);
    }
  } else {
    // 南北向正脊
    addBox(roof, 0.65, 0.28, ridgeLen + 0.8, 'TileRidge', [0, peakH, 0]);
    // 两端起翘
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

function createWatersideLShapedTileRoof(missingSlot = 'BR') {
  const root = new THREE.Group();
  root.name = 'waterside_l_shaped_tile_roof';

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;
  const stepH = 0.36;

  const sub = new THREE.Group();

  // 1. 底层木椽实心基底（完全封堵下视空隙，与 1/
  addBox(sub, 16.4, 0.16, 8.4, 'WoodDark', [0, baseH + 0.08, -4.0]);
  addBox(sub, 8.4, 0.16, 8.0, 'WoodDark', [-4.0, baseH + 0.08, 4.2]);

  // 2. 4 阶连续阶梯实心棱柱瓦层（北翼与西翼在转角
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.20, t);
    const curD = THREE.MathUtils.lerp(8.4, 0.85, t);
    const halfD = curD / 2;
    const endCoord = THREE.MathUtils.lerp(8.2, 8.0, t);
    const len = endCoord - (-4.0 - halfD);
    const posCenter = (-4.0 - halfD + endCoord) / 2;

    // 北翼实心瓦层
    addBox(sub, len, stepH, curD, 'TileRoof', [posCenter, curY, -4.0]);
    // 西翼实心瓦层
    addBox(sub, curD, stepH, len, 'TileRoof', [-4.0, curY, posCenter]);
  }

  // 3. 檐口瓦当滴水饰边
  addBox(sub, 16.4, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, -8.2]);
  addBox(sub, 0.22, 0.08, 16.4, 'TileEaves', [-8.2, eavesH + 0.04, 0]);
  addBox(sub, 8.0, 0.08, 0.20, 'TileEaves', [4.0, eavesH + 0.04, 0.2]);
  addBox(sub, 0.20, 0.08, 8.0, 'TileEaves', [0.2, eavesH + 0.04, 4.0]);

  // 4. 正脊 (L 型无缝相交于 [-4, -4]，
  addBox(sub, 12.0, 0.28, 0.65, 'TileRidge', [2.0, peakH, -4.0]);
  addBox(sub, 0.65, 0.28, 11.35, 'TileRidge', [-4.0, peakH, 2.325]);

  addBox(sub, 0.85, 0.32, 0.85, 'TileRidge', [-4.0, peakH + 0.02, -4.0]);
  addCone(sub, 0.20, 0.38, 4, 'TileRidge', [-4.0, peakH + 0.32, -4.0]);

  // 两端悬山起翘鸱吻 (东端与南端)
  addBox(sub, 0.35, 0.26, 0.55, 'TileRidge', [8.0, peakH + 0.12, -4.0], [0, 0, -0.35]);
  addCone(sub, 0.14, 0.24, 6, 'TileRidge', [4.0, peakH + 0.22, -4.0]);
  addBox(sub, 0.55, 0.26, 0.35, 'TileRidge', [-4.0, peakH + 0.12, 8.0], [0.35, 0, 0]);
  addCone(sub, 0.14, 0.24, 6, 'TileRidge', [-4.0, peakH + 0.22, 4.0]);

  // 5. 转角 45° 外戗脊与内天沟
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

  // 6. 规整瓦垄排布 (顺坡平滑铺展)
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

function createWatersideQuadMiteredTileRoof() {
  const roof = new THREE.Group();
  roof.name = 'waterside_quad_mitered_tile_roof';

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;
  const innerEavesH = 2.92;
  const stepH = 0.36;

  // 1. 底层木椽实心垫板：外围四翼与内天井（封死缝隙
  addBox(roof, 16.4, 0.16, 7.2, 'WoodDark', [0, baseH + 0.08, -4.6]);
  addBox(roof, 16.4, 0.16, 7.2, 'WoodDark', [0, baseH + 0.08, 4.6]);
  addBox(roof, 7.2, 0.16, 2.0, 'WoodDark', [-4.6, baseH + 0.08, 0]);
  addBox(roof, 7.2, 0.16, 2.0, 'WoodDark', [4.6, baseH + 0.08, 0]);

  // 2. 4 阶回字形实心阶梯棱柱瓦层（四翼在四角精准
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.20, t);
    const dOut = THREE.MathUtils.lerp(4.2, 0.425, t);
    const dIn = THREE.MathUtils.lerp(3.0, 0.425, t);
    const span = 2 * (4.0 + dOut);
    const thick = dOut + dIn;
    const off = (dIn - dOut) / 2;

    // 北翼与南翼实心瓦层
    addBox(roof, span, stepH, thick, 'TileRoof', [0, curY, -4.0 + off]);
    addBox(roof, span, stepH, thick, 'TileRoof', [0, curY, 4.0 - off]);
    // 西翼与东翼实心瓦层
    addBox(roof, thick, stepH, span, 'TileRoof', [-4.0 + off, curY, 0]);
    addBox(roof, thick, stepH, span, 'TileRoof', [4.0 - off, curY, 0]);
  }

  // 3. 檐口瓦当滴水饰边 (外围与内天井)
  addBox(roof, 16.4 + 0.12, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, -8.2]);
  addBox(roof, 16.4 + 0.12, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, 8.2]);
  addBox(roof, 0.22, 0.08, 16.4 + 0.12, 'TileEaves', [-8.2, eavesH + 0.04, 0]);
  addBox(roof, 0.22, 0.08, 16.4 + 0.12, 'TileEaves', [8.2, eavesH + 0.04, 0]);

  addBox(roof, 2.4, 0.08, 0.18, 'TileEaves', [0, innerEavesH + 0.04, -1.0]);
  addBox(roof, 2.4, 0.08, 0.18, 'TileEaves', [0, innerEavesH + 0.04, 1.0]);
  addBox(roof, 0.18, 0.08, 2.0, 'TileEaves', [-1.0, innerEavesH + 0.04, 0]);
  addBox(roof, 0.18, 0.08, 2.0, 'TileEaves', [1.0, innerEavesH + 0.04, 0]);

  // 4. 闭合回字形正脊(四角无缝闭合)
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

  // 5. 四角 45° 外斜脊 (戗脊 / 角梁) 与
  const outerCorners = [
    { start: [-4, peakH, -4], end: [-8.2, eavesH, -8.2], tipAngle: Math.PI * 0.75 },
    { start: [4, peakH, -4], end: [8.2, eavesH, -8.2], tipAngle: Math.PI * 0.25 },
    { start: [4, peakH, 4], end: [8.2, eavesH, 8.2], tipAngle: -Math.PI * 0.25 },
    { start: [-4, peakH, 4], end: [-8.2, eavesH, 8.2], tipAngle: -Math.PI * 0.75 },
  ];

  for (const c of outerCorners) {
    const [sx, sy, sz] = c.start;
    const [ex, ey, ez] = c.end;
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2 + 0.08;
    const mz = (sz + ez) / 2;
    const distHoriz = Math.hypot(ex - sx, ez - sz);
    const dist3D = Math.hypot(distHoriz, sy - ey);

    const hipMesh = addBox(roof, 0.44, 0.22, dist3D, 'TileRidge', [mx, my, mz]);
    hipMesh.lookAt(ex, ey, ez);

    const tipMesh = addBox(roof, 0.35, 0.20, 0.70, 'TileRidge', [ex, ey + 0.12, ez]);
    tipMesh.rotation.y = c.tipAngle;
    tipMesh.rotation.x = -0.42;
  }

  // 6. 四角 45° 内顺水天沟 (汇入天井)
  const innerCorners = [
    { start: [-4, peakH, -4], end: [-1.0, innerEavesH, -1.0] },
    { start: [4, peakH, -4], end: [1.0, innerEavesH, -1.0] },
    { start: [4, peakH, 4], end: [1.0, innerEavesH, 1.0] },
    { start: [-4, peakH, 4], end: [-1.0, innerEavesH, 1.0] },
  ];

  for (const c of innerCorners) {
    const [sx, sy, sz] = c.start;
    const [ex, ey, ez] = c.end;
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2 - 0.02;
    const mz = (sz + ez) / 2;
    const distHoriz = Math.hypot(ex - sx, ez - sz);
    const dist3D = Math.hypot(distHoriz, sy - ey);

    const valleyMesh = addBox(roof, 0.36, 0.15, dist3D, 'TileRidge', [mx, my, mz]);
    valleyMesh.lookAt(ex, ey, ez);
  }

  // 7. 规整瓦垄排布 (内外坡全面铺设)
  const ribStep = 1.1;
  for (let rx = -3.2; rx <= 3.2; rx += ribStep) {
    addBox(roof, 0.08, 0.06, 3.8, 'TileRidge', [rx, (peakH + eavesH) / 2, -5.9], [-0.36, 0, 0]);
    addBox(roof, 0.08, 0.06, 2.6, 'TileRidge', [rx, (peakH + innerEavesH) / 2, -2.7], [0.44, 0, 0]);
    addBox(roof, 0.08, 0.06, 3.8, 'TileRidge', [rx, (peakH + eavesH) / 2, 5.9], [0.36, 0, 0]);
    addBox(roof, 0.08, 0.06, 2.6, 'TileRidge', [rx, (peakH + innerEavesH) / 2, 2.7], [-0.44, 0, 0]);
  }
  for (let rz = -3.2; rz <= 3.2; rz += ribStep) {
    addBox(roof, 3.8, 0.06, 0.08, 'TileRidge', [-5.9, (peakH + eavesH) / 2, rz], [0, 0, 0.36]);
    addBox(roof, 2.6, 0.06, 0.08, 'TileRidge', [-2.7, (peakH + innerEavesH) / 2, rz], [0, 0, -0.44]);
    addBox(roof, 3.8, 0.06, 0.08, 'TileRidge', [5.9, (peakH + eavesH) / 2, rz], [0, 0, -0.36]);
    addBox(roof, 2.6, 0.06, 0.08, 'TileRidge', [2.7, (peakH + innerEavesH) / 2, rz], [0, 0, 0.44]);
  }

  return roof;
}

// 3. 房基础骨架 (粉墙黛瓦、青石台基、栗壳穿斗、
function buildBaseWatersideRoomStructure(options = {}) {
  const group = new THREE.Group();

  // 1. 无缝大地坪 (8.0 × 0.10 × 8.
  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 2. 房屋青石台基 (下沉入土 5cm，标高 Y:
  addBox(group, 7.2, 0.15, 7.2, 'Stone', [0, 0.125, 0]);

  // 3. 四角青石柱础石与栗壳色原木立柱
  const postH = 2.22;
  const postY = 0.24 + postH / 2; // 1.35
  const postCoords = [
    [-3.4, -3.4],
    [3.4, -3.4],
    [-3.4, 3.4],
    [3.4, 3.4],
  ];

  const pillarGroup = new THREE.Group();
  pillarGroup.name = 'pillars';
  for (const [px, pz] of postCoords) {
    // 柱础石 (Y: 0.20 ~ 0.24, 0.44
    addBox(pillarGroup, 0.44, 0.04, 0.44, 'Stone', [px, 0.22, pz]);
    // 12段平滑原木立柱 (直径 0.38)
    addCyl(pillarGroup, 0.19, 0.19, postH, 12, 'WoodTimber', [px, postY, pz]);
  }
  group.add(pillarGroup);

  const wallH = 2.26;
  const wallY = 0.20 + wallH / 2; // 1.33
  const beamY = 2.56; // 额枋大横梁 (Y: 2.46 ~ 2.66, 厚度

  // 4. 四面墙体 (青砖勒脚下碱 + 上部白灰粉墙
  // 北侧后墙
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -3.4]);
  // 青砖下碱 (Y: 0.20 ~ 0.60, 高 0
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
  // 白灰粉墙 (Y: 0.60 ~ 2.46, 高 1
  addBox(wallNorth, 6.44, 1.86, 0.30, 'WallPlaster', [0, 1.53, -3.4]);
  addWatersideLatticeWindow(wallNorth, 1.8, 0.7, 0.38, [0, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  // 西侧墙体
  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodTimber', [-3.4, beamY, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.40, 0]);
  addBox(wallWest, 0.30, 1.86, 6.44, 'WallPlaster', [-3.4, 1.53, 0]);
  addWatersideLatticeWindow(wallWest, 1.6, 1.1, 0.38, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0], { extraGrid: true });
  group.add(wallWest);

  // 东侧墙体
  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodTimber', [3.4, beamY, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.40, 0]);
  addBox(wallEast, 0.30, 1.86, 6.44, 'WallPlaster', [3.4, 1.53, 0]);
  addWatersideLatticeWindow(wallEast, 1.6, 1.1, 0.38, [3.4, 1.40, 0], [0, Math.PI / 2, 0], { extraGrid: true });
  group.add(wallEast);

  // 南侧正门墙体
  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 3.4]);
  // 左右粉墙与青砖下碱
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

  // 中开严密无门闩主门框与 socket_door 挂
  addWatersideDoorway(wallSouth, [0, wallY, 3.4]);

  // 门前青石双层踏步台阶 (严密阶梯标高防闪烁)
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  // 上阶：顶 Y: 0.17, 底 Y: 0.05
  addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
  // 下阶：顶 Y: 0.14, 底 Y: 0.05
  addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  return group;
}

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

// 4. 屋单位实例化 (5 种不同外饰水乡风格瓦房)

/* 1. 客堂瓦房 (正房) */
function buildRoomMain() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_1002_room_1_main';

  // 正面檐下雕花挂落 (卷棚轩廊木构美感)
  addBox(room, 6.8, 0.14, 0.08, 'WoodDark', [0, 2.38, 3.45]);
  // 廊柱与柱础石 (前挑两根廊柱)
  addBox(room, 0.36, 0.04, 0.36, 'Stone', [-1.4, 0.22, 3.55]);
  addCyl(room, 0.12, 0.12, 2.22, 8, 'WoodTimber', [-1.4, 1.35, 3.55]);
  addBox(room, 0.36, 0.04, 0.36, 'Stone', [1.4, 0.22, 3.55]);
  addCyl(room, 0.12, 0.12, 2.22, 8, 'WoodTimber', [1.4, 1.35, 3.55]);

  // 独立单体瓦顶
  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

/* 2. 书斋茶室瓦房 */
function buildRoomStudy() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_1002_room_1_study';

  // 侧壁窗下青石花台
  addBox(room, 1.8, 0.40, 0.70, 'Stone', [3.55, 0.30, 0]);
  // 花台上的水乡兰草与太湖石小盆景
  addBox(room, 0.55, 0.15, 0.35, 'CeramicVat', [3.55, 0.58, 0]);
  addBox(room, 0.25, 0.35, 0.20, 'StoneDark', [3.55, 0.75, 0]); // 太湖石立峰
  addCone(room, 0.22, 0.32, 5, 'VegGreen', [3.55, 0.75, 0.15]); // 幽兰翠草

  // 正檐下悬挂清雅木质茶幌（茶旗）与编织竹帘
  const signGroup = new THREE.Group();
  addBox(signGroup, 0.65, 0.95, 0.04, 'DyeWhite', [-2.16, 1.85, 3.65]); // 白底布茶幌
  addBox(signGroup, 0.45, 0.45, 0.06, 'DyeIndigo', [-2.16, 1.85, 3.65]); // 靛青茶字方心
  addCyl(signGroup, 0.03, 0.03, 0.9, 4, 'WoodDark', [-2.16, 2.38, 3.65], [0, 0, Math.PI / 2]); // 横木担杆
  room.add(signGroup);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

/* 3. 水乡灶屋瓦房 */
function buildRoomKitchen() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_1002_room_1_kitchen';

  // 1. 后檐升起青砖青瓦小烟囱 (高耸出瓦顶)
  const chim = new THREE.Group();
  chim.position.set(-2.2, 0, -3.2);
  addBox(chim, 0.70, 3.6, 0.70, 'BrickBase', [0, 1.9, 0]);
  // 烟囱顶小青瓦人字小披檐
  addBox(chim, 0.85, 0.12, 0.85, 'TileRoof', [0, 3.75, 0]);
  addBox(chim, 0.90, 0.10, 0.30, 'TileRidge', [0, 3.84, 0]);
  room.add(chim);

  // 2. 外墙储水大陶水缸 (带原木提手木盖)
  const vat = new THREE.Group();
  vat.position.set(2.4, 0, 3.6);
  addCyl(vat, 0.48, 0.38, 0.85, 10, 'CeramicVat', [0, 0.525, 0]);
  addCyl(vat, 0.46, 0.46, 0.06, 'WoodPlank', [0, 0.96, 0]); // 木盖
  addBox(vat, 0.12, 0.06, 0.06, 'WoodDark', [0, 1.01, 0]); // 提钮
  room.add(vat);

  // 3. 整齐劈柴垛
  const wood = new THREE.Group();
  wood.position.set(-2.5, 0, 3.6);
  addBox(wood, 1.6, 0.95, 0.65, 'WoodPlank', [0, 0.575, 0]);
  room.add(wood);

  // 4. 青石淘菜水盆
  addBox(room, 0.65, 0.28, 0.45, 'StoneDark', [1.3, 0.24, 3.6]);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

/* 4. 绣阁起居瓦房 */
function buildRoomChamber() {
  const room = buildBaseWatersideRoomStructure({ proppedFront: true });
  room.name = 'house_1002_room_1_chamber';

  // 檐角精美木雕雀替 (左右对称)
  addBox(room, 0.40, 0.35, 0.16, 'WoodDark', [-3.1, 2.38, 3.4]);
  addBox(room, 0.40, 0.35, 0.16, 'WoodDark', [3.1, 2.38, 3.4]);

  // 檐下悬挂竹编垂吊花篮
  const basket = new THREE.Group();
  basket.position.set(2.16, 2.1, 3.6);
  addCyl(basket, 0.015, 0.015, 0.45, 4, 'Bamboo', [0, 0.15, 0]); // 吊绳
  addCone(basket, 0.22, 0.30, 6, 'Bamboo', [0, -0.12, 0], [Math.PI, 0, 0]); // 竹篮
  addCone(basket, 0.20, 0.22, 5, 'VegGreen', [0, -0.05, 0]); // 绿叶
  addCone(basket, 0.14, 0.18, 5, 'FlowerRed', [0, 0.05, 0]); // 红山茶花
  room.add(basket);

  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

/* 5. 物料粮廪瓦房 */
function buildRoomStorage() {
  const room = buildBaseWatersideRoomStructure();
  room.name = 'house_1002_room_1_storage';

  // 外墙木桁下吊挂水乡干货：蒜头串、笋干、蓑衣斗笠
  const hangs = new THREE.Group();
  hangs.position.set(0, 2.05, 3.58);

  // 蒜头串
  addCyl(hangs, 0.015, 0.015, 0.7, 4, 'Bamboo', [-2.4, -0.2, 0]);
  for (let i = 0; i < 4; i++) {
    addCone(hangs, 0.09, 0.12, 5, 'VegRadish', [-2.4, -0.05 - i * 0.14, 0]);
  }

  // 蓑衣斗笠
  addCone(hangs, 0.38, 0.18, 8, 'Bamboo', [2.3, 0.15, 0]); // 斗笠
  addBox(hangs, 0.65, 0.85, 0.12, 'Straw', [2.3, -0.4, 0]); // 棕榈蓑衣

  room.add(hangs);
  const roof = createWatersideTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);
  return room;
}

// 5. 院落外围粉墙黛瓦围墙辅助 (单体预览与组合合

/* 单体院落基础四方粉墙黛瓦矮围墙 (高 1.52m， */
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
    const len = isX ? b.s[0] : b.s[1]; // 7.80
    const thick = isX ? b.s[1] : b.s[0]; // 0.28

    // 1. 青砖/青石基础 (Y: 0.10 ~ 0.3
    addBox(fence, isX ? len : thick, 0.25, isX ? thick : len, 'Stone', [b.p[0], 0.225, b.p[1]]);

    // 2. 白灰抹面墙身 (Y: 0.35 ~ 1.38
    addBox(fence, isX ? len : thick * 0.90, 1.03, isX ? thick * 0.90 : len, 'WallPlaster', [b.p[0], 0.865, b.p[1]]);

    // 3. 小青瓦人字压顶 (Y: 1.36 ~ 1.4
    addBox(fence, isX ? len : thick + 0.08, 0.10, isX ? thick + 0.08 : len, 'TileRoof', [b.p[0], 1.41, b.p[1]]);

    // 4. 黛瓦屋脊 (Y: 1.46 ~ 1.52,
    addBox(fence, isX ? len : thick * 0.55, 0.06, isX ? thick * 0.55 : len, 'TileRidge', [b.p[0], 1.49, b.p[1]]);
  }

  // 四角青石望柱 (长宽 0.38 × 0.38, 中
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

function createMergedWatersidePerimeterWall(yardSlots, gaps = []) {
  const wallGroup = new THREE.Group();
  wallGroup.name = 'merged_perimeter_wall';

  const yardSet = new Set(yardSlots);
  const gapSet = new Set(gaps);
  const capY = 1.43;

  function addWallPart(sizeX, sizeZ, pos) {
    const isX = sizeX >= sizeZ;
    // 青石基础 (Y: 0.10 ~ 0.35)
    addBox(wallGroup, sizeX, 0.25, sizeZ, 'Stone', [pos[0], 0.225, pos[2]]);
    // 白灰粉墙墙身 (Y: 0.35 ~ 1.35)
    addBox(wallGroup, isX ? sizeX : sizeX * 0.88, 1.00, isX ? sizeZ * 0.88 : sizeZ, 'WallPlaster', [pos[0], 0.85, pos[2]]);
    // 小青瓦人字压顶 (Y: 1.35 ~ 1.50)
    addBox(wallGroup, isX ? sizeX + 0.12 : sizeX + 0.20, 0.12, isX ? sizeZ + 0.20 : sizeZ + 0.12, 'TileRoof', [pos[0], capY, pos[2]]);
    // 黛瓦正脊 (Y: 1.49 ~ 1.57)
    addBox(wallGroup, isX ? sizeX + 0.12 : sizeX * 0.6, 0.08, isX ? sizeZ * 0.6 : sizeZ + 0.12, 'TileRidge', [pos[0], capY + 0.06, pos[2]]);
  }

  function addCornerPillar(cx, cz) {
    addBox(wallGroup, 0.38, 1.45, 0.38, 'Stone', [cx, 0.825, cz]);
    addCone(wallGroup, 0.18, 0.26, 4, 'TileRidge', [cx, 1.55 + 0.13, cz], [0, Math.PI / 4, 0]);
  }

  // 1. 院落外围四角青石望柱
  const CORNERS = {
    TL: [-7.85, -7.85],
    TR: [7.85, -7.85],
    BL: [-7.85, 7.85],
    BR: [7.85, 7.85],
  };
  for (const s of yardSlots) {
    if (CORNERS[s]) addCornerPillar(...CORNERS[s]);
  }

  // 2. 北外沿 (Z = -7.85)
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

  // 3. 南外沿 (Z = 7.85)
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

  // 4. 西外沿 (X = -7.85)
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

  // 5. 东外沿 (X = 7.85)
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

// 6. 院单位实例化 (12 种水乡生活设施)

/* 1. 木材架·水乡储木排架 (yard_1_woo */
function buildYardWoodrack() {
  const yard = new THREE.Group();
  yard.name = 'house_1002_yard_1_woodrack';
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
  yard.name = 'house_1002_yard_1_dryingrack';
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

  // 2. 下层双平行纵向承重竹轨 (Y = 1.38m
  addCyl(frame, 0.045, 0.045, 5.2, 6, 'Bamboo', [0, 1.38, -0.2], [0, 0, Math.PI / 2]);
  addCyl(frame, 0.045, 0.045, 5.2, 6, 'Bamboo', [0, 1.38, -1.0], [0, 0, Math.PI / 2]);

  // 承托晒簟的短横格竹档
  for (const x of [-1.6, -1.1, -0.6, 0.6, 1.1, 1.6]) {
    addCyl(frame, 0.035, 0.035, 0.85, 5, 'Bamboo', [x, 1.40, -0.6], [Math.PI / 2, 0, 0]);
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
  yard.name = 'house_1002_yard_1_livestock_shed_a';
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
  yard.name = 'house_1002_yard_1_livestock_shed_b';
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
  // 1. 四根落地的原木支撑立柱 (后高前低，支撑单坡
  addCyl(sty, 0.08, 0.09, 2.15, 6, 'WoodTimber', [-1.90, 1.175, -1.80]); // 西北高立柱
  addCyl(sty, 0.08, 0.09, 2.15, 6, 'WoodTimber', [-0.10, 1.175, -1.80]); // 东北高立柱
  addCyl(sty, 0.075, 0.085, 1.55, 6, 'WoodTimber', [-1.90, 0.875, 0.00]); // 西南矮立柱
  addCyl(sty, 0.075, 0.085, 1.55, 6, 'WoodTimber', [-0.10, 0.875, 0.00]); // 东南矮立柱

  // 2. 上部纵横联系木梁与斜向排椽
  // 北侧高处顶檩 (Y = 2.20m)
  addCyl(sty, 0.07, 0.07, 2.05, 5, 'WoodTimber', [-1.00, 2.20, -1.80], [0, 0, Math.PI / 2]);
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
  yard.name = 'house_1002_yard_1_poultry';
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
  yard.name = 'house_1002_yard_1_veggie_greens';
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
  yard.name = 'house_1002_yard_1_veggie_trellis';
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
  yard.name = 'house_1002_yard_1_veggie_radish';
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
  yard.name = 'house_1002_yard_1_stonework';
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
  yard.name = 'house_1002_yard_1_well';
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

/* 11. 染缸与晾晒布匹 */
function buildYardDyevat() {
  const yard = new THREE.Group();
  yard.name = 'house_1002_yard_1_dyevat';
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
  yard.name = 'house_1002_yard_1_flowerbed';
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

/* 1. 木板门 */
function buildDoorWooden() {
  const door = new THREE.Group();
  door.name = 'house_1002_door_1_wooden';

  const w = 2.20;
  const h = 2.20;
  const jambT = 0.14;
  const jambD = 0.24;

  // 1. 栗壳色方木大门框
  addBox(door, jambT, h, jambD, 'WoodDark', [-w / 2 + jambT / 2, h / 2, 0]);
  addBox(door, jambT, h, jambD, 'WoodDark', [w / 2 - jambT / 2, h / 2, 0]);
  addBox(door, w, 0.16, jambD, 'WoodDark', [0, h - 0.08, 0]); // 门楣
  addBox(door, w, 0.12, jambD, 'WoodDark', [0, 0.06, 0]);     // 门槛

  // 2. 双扇实木拼板门扇 (净宽 1.92, 净高
  const leafW = 0.95;
  const leafH = 1.90;
  const leafY = 0.12 + leafH / 2; // 1.07
  addBox(door, leafW, leafH, 0.06, 'WoodPlank', [-leafW / 2 - 0.005, leafY, 0]);
  addBox(door, leafW, leafH, 0.06, 'WoodPlank', [leafW / 2 + 0.005, leafY, 0]);

  // 3. 上下加固横穿带
  addBox(door, w - 0.32, 0.08, 0.08, 'WoodDark', [0, 0.45, 0.02]);
  addBox(door, w - 0.32, 0.08, 0.08, 'WoodDark', [0, 1.65, 0.02]);

  // 4. 双侧精铸青铜/黑铁门环
  addBox(door, 0.08, 0.08, 0.04, 'IronMetal', [-0.22, 1.05, 0.05]);
  addCyl(door, 0.06, 0.06, 0.03, 8, 'IronMetal', [-0.22, 0.98, 0.06]);
  addBox(door, 0.08, 0.08, 0.04, 'IronMetal', [0.22, 1.05, 0.05]);
  addCyl(door, 0.06, 0.06, 0.03, 8, 'IronMetal', [0.22, 0.98, 0.06]);

  return door;
}

/* 2. 雕花木门 (苏作雕花长窗门) */
function buildDoorCarved() {
  const door = new THREE.Group();
  door.name = 'house_1002_door_1_carved';

  const w = 2.20;
  const h = 2.20;
  const jambT = 0.14;
  const jambD = 0.24;

  addBox(door, jambT, h, jambD, 'WoodDark', [-w / 2 + jambT / 2, h / 2, 0]);
  addBox(door, jambT, h, jambD, 'WoodDark', [w / 2 - jambT / 2, h / 2, 0]);
  addBox(door, w, 0.16, jambD, 'WoodDark', [0, h - 0.08, 0]);
  addBox(door, w, 0.12, jambD, 'WoodDark', [0, 0.06, 0]);

  const leafW = 0.95;
  const leafH = 1.90;
  const leafY = 0.12 + leafH / 2;

  // 双扇门叶边框
  for (const dir of [-1, 1]) {
    const lx = dir * (leafW / 2 + 0.005);
    // 门扇主框架
    addBox(door, leafW, leafH, 0.05, 'WoodDark', [lx, leafY, 0]);

    // 下半部：实木浮雕裙板与腰板 (Y: 0.12 ~
    addBox(door, leafW - 0.12, 0.78, 0.07, 'WoodPlank', [lx, 0.55, 0]);
    addBox(door, leafW - 0.20, 0.65, 0.08, 'WoodTimber', [lx, 0.55, 0]); // 浮雕心子

    // 上半部：透光雕花木棂格心 (Y: 0.95 ~ 2
    addBox(door, leafW - 0.12, 1.00, 0.02, 'WindowPaper', [lx, 1.48, 0]);
    // 十字锦纹雕花棂条
    addBox(door, 0.03, 0.96, 0.06, 'WoodDark', [lx, 1.48, 0]);
    addBox(door, leafW - 0.16, 0.03, 0.06, 'WoodDark', [lx, 1.48, 0]);
    addBox(door, 0.025, 0.96, 0.05, 'WoodDark', [lx - 0.22, 1.48, 0]);
    addBox(door, 0.025, 0.96, 0.05, 'WoodDark', [lx + 0.22, 1.48, 0]);
    addBox(door, leafW - 0.16, 0.025, 0.05, 'WoodDark', [lx, 1.48 - 0.25, 0]);
    addBox(door, leafW - 0.16, 0.025, 0.05, 'WoodDark', [lx, 1.48 + 0.25, 0]);

    // 苏式叶形铜拉手
    addBox(door, 0.05, 0.22, 0.03, 'IronMetal', [dir * 0.12, 0.98, 0.05]);
  }

  return door;
}

/* 3. 植物装饰的门 (严格调用统一花瓣/叶片单位) */
function buildDoorPlants() {
  const door = new THREE.Group();
  door.name = 'house_1002_door_1_plants';

  // 基础木门扇与门框
  const baseDoor = buildDoorWooden();
  door.add(baseDoor);

  // 门楣与两侧立柱攀爬常春藤蔓与绿叶 (规范统一单片
  const vineGroup = new THREE.Group();
  vineGroup.name = 'vine_leaves';

  // 左立柱攀藤主藤条
  addCyl(vineGroup, 0.025, 0.025, 2.0, 5, 'WoodDark', [-0.98, 1.1, 0.14], [0.1, 0, 0.08]);
  // 右立柱攀藤主藤条
  addCyl(vineGroup, 0.025, 0.025, 2.0, 5, 'WoodDark', [0.98, 1.1, 0.14], [-0.1, 0, -0.08]);
  // 门楣横向主藤条
  addCyl(vineGroup, 0.025, 0.025, 2.2, 5, 'WoodDark', [0, 2.12, 0.14], [0, 0, Math.PI / 2]);

  // 密布常春藤叶片 (统一使用 addUnifiedP
  // 左侧立柱叶片群
  for (let y = 0.3; y <= 2.0; y += 0.22) {
    const bearing = (y * 5) % (Math.PI * 2);
    addUnifiedPetal(vineGroup, [-0.98, y, 0.15], bearing, 0.18, 0.11, 'PlantLeaf', { pitch: 0.32, cup: 0.4 });
  }

  // 右侧立柱叶片群
  for (let y = 0.3; y <= 2.0; y += 0.22) {
    const bearing = (y * 4.3 + 1.2) % (Math.PI * 2);
    addUnifiedPetal(vineGroup, [0.98, y, 0.15], bearing, 0.18, 0.11, 'PlantLeaf', { pitch: 0.32, cup: 0.4 });
  }

  // 门楣上方叶片与小花朵
  for (let x = -0.9; x <= 0.9; x += 0.22) {
    addUnifiedPetal(vineGroup, [x, 2.14, 0.15], (x * 3) % (Math.PI * 2), 0.19, 0.12, 'PlantLeaf', { pitch: 0.35, cup: 0.42 });
  }

  // 门楣中央盛开五瓣桃花 (5片统一花瓣围绕花心绽放)
  const flowerCenter = [0, 2.22, 0.16];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addUnifiedPetal(vineGroup, flowerCenter, a, 0.15, 0.10, 'PlantFlower', { pitch: 0.28, cup: 0.35 });
  }
  // 花心金黄花蕊
  addBox(vineGroup, 0.05, 0.05, 0.05, 'FlowerGold', [flowerCenter[0], flowerCenter[1], flowerCenter[2] + 0.02]);

  door.add(vineGroup);
  return door;
}

/* 4. 有门帘的门 */
function buildDoorCurtained() {
  const door = new THREE.Group();
  door.name = 'house_1002_door_1_curtained';

  // 基础木门
  const baseDoor = buildDoorWooden();
  door.add(baseDoor);

  // 门额外侧横架细竹竿
  const rod = new THREE.Group();
  rod.position.set(0, 2.08, 0.16);
  addCyl(rod, 0.025, 0.025, 2.15, 6, 'Bamboo', [0, 0, 0], [0, 0, Math.PI / 2]);
  door.add(rod);

  // 悬挂水乡蓝印粗布门帘 (分左右两片，垂褶微开，随风
  const curtain = new THREE.Group();
  curtain.position.set(0, 1.45, 0.17);

  // 左帘片 (长 1.25m，宽 0.88m)
  addBox(curtain, 0.86, 1.25, 0.03, 'DyeIndigo', [-0.46, 0, 0], [0, 0.08, 0]);
  addBox(curtain, 0.70, 0.18, 0.035, 'DyeWhite', [-0.46, -0.35, 0]); // 白色印花边
  // 右帘片
  addBox(curtain, 0.86, 1.25, 0.03, 'DyeIndigo', [0.46, 0, 0], [0, -0.08, 0]);
  addBox(curtain, 0.70, 0.18, 0.035, 'DyeWhite', [0.46, -0.35, 0]);

  door.add(curtain);
  return door;
}

// 8. 智能组合算法 (16x16: 连续屋顶、外围

/* 房单元墙体与基座连接桥 (缝合基座、粉墙与额枋大梁 */
function createCompoundWatersideBridges(roomSlots) {
  const bridge = new THREE.Group();
  bridge.name = 'connecting_room_walls';
  const roomSet = new Set(roomSlots);

  const beamY = 2.56;

  // TL 与 TR 均为房
  if (roomSet.has('TL') && roomSet.has('TR')) {
    addBox(bridge, 1.0, 0.15, 7.2, 'Stone', [0, 0.125, -4]); // 青石基座连接
    addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, -7.4]); // 北外墙青砖下碱
    addBox(bridge, 1.0, 1.86, 0.30, 'WallPlaster', [0, 1.53, -7.4]); // 北外墙白粉墙
    addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -7.4]);
    if (!roomSet.has('BL') || !roomSet.has('BR')) {
      addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, -0.6]);
      addBox(bridge, 1.0, 1.86, 0.30, 'WallPlaster', [0, 1.53, -0.6]);
      addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -0.6]);
    }
  }

  // BL 与 BR 均为房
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

  // TL 与 BL 均为房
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

  // TR 与 BR 均为房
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

/* 连续平滑大屋顶 (1房、2房连通、3房L型合抱、4 */
function createConnectedWatersideCompoundRoof(roomSlots) {
  const roof = new THREE.Group();
  roof.name = 'connected_compound_roof';
  const roomSet = new Set(roomSlots);

  if (roomSlots.length === 1) {
    const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };
    const [cx, cz] = coords[roomSlots[0]];
    roof.add(createWatersideTileRoof(cx, cz, 8.4, 8.4, 5.2, 'X'));
    return roof;
  }

  if (roomSlots.length === 2) {
    if (roomSet.has('TL') && roomSet.has('TR')) {
      roof.add(createWatersideTileRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
    } else if (roomSet.has('BL') && roomSet.has('BR')) {
      roof.add(createWatersideTileRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
    } else if (roomSet.has('TL') && roomSet.has('BL')) {
      roof.add(createWatersideTileRoof(-4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else if (roomSet.has('TR') && roomSet.has('BR')) {
      roof.add(createWatersideTileRoof(4, 0, 8.4, 16.4, 13.2, 'Z'));
    }
    return roof;
  }

  if (roomSlots.length === 3) {
    const missingSlot = ['TL', 'TR', 'BL', 'BR'].find((s) => !roomSet.has(s));
    roof.add(createWatersideLShapedTileRoof(missingSlot));
    return roof;
  }

  if (roomSlots.length === 4) {
    roof.add(createWatersideQuadMiteredTileRoof());
    return roof;
  }

  return roof;
}

/* 组装智能水乡院落 (16x16) */
function assembleSmartWatersideHouse(config, registry) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const positions = {
    TL: [-4, 0, -4],
    TR: [4, 0, -4],
    BL: [-4, 0, 4],
    BR: [4, 0, 4],
  };

  const roomSlots = [];
  const yardSlots = [];
  for (const [slot, unitId] of Object.entries(config.slots)) {
    const isRoom = unitId.includes('_room_') || unitId.startsWith('room_') || registry[unitId]?.type === 'room';
    if (isRoom) roomSlots.push(slot);
    else yardSlots.push(slot);
  }

  const roomClones = new Map();

  // 1. 克隆并放置单元，剥离单体屋顶与内部围栏
  for (const [slot, unitId] of Object.entries(config.slots)) {
    const unitDef = registry[unitId];
    if (!unitDef) continue;

    const clone = unitDef.mesh.clone(true);
    const isRoom = unitId.includes('_room_') || unitId.startsWith('room_') || unitDef.type === 'room';

    if (isRoom) {
      roomClones.set(slot, clone);

      // 移除单体独立小瓦顶
      const roofsToRemove = [];
      clone.traverse((child) => {
        if (child.name && (child.name === 'unit_roof' || child.name.startsWith('unit_roof'))) {
          roofsToRemove.push(child);
        }
      });
      roofsToRemove.forEach(r => r.removeFromParent?.() || r.parent?.remove(r) || clone.remove(r));

      // 移除相邻房间间的隔墙 (打通室内)
      if (slot === 'TL') {
        if (roomSlots.includes('TR')) {
          const w = clone.getObjectByName('wall_east');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
        if (roomSlots.includes('BL')) {
          const w = clone.getObjectByName('wall_south');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
      } else if (slot === 'TR') {
        if (roomSlots.includes('TL')) {
          const w = clone.getObjectByName('wall_west');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
        if (roomSlots.includes('BR')) {
          const w = clone.getObjectByName('wall_south');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
      } else if (slot === 'BL') {
        if (roomSlots.includes('BR')) {
          const w = clone.getObjectByName('wall_east');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
        if (roomSlots.includes('TL')) {
          const w = clone.getObjectByName('wall_north');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
      } else if (slot === 'BR') {
        if (roomSlots.includes('BL')) {
          const w = clone.getObjectByName('wall_west');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
        if (roomSlots.includes('TR')) {
          const w = clone.getObjectByName('wall_north');
          if (w) (w.removeFromParent?.() || clone.remove(w));
        }
      }
    } else {
      // 院落单元：移除自带单体小围栏
      const fence = clone.getObjectByName('standalone_fence');
      if (fence) (fence.removeFromParent?.() || clone.remove(fence));
    }

    clone.position.set(...positions[slot]);
    compound.add(clone);
  }

function planWatersideDoors(slotUnits) {
  const layout = resolveHouseLayout(slotUnits);
  return layout.rooms.flatMap((r) => r.doorFaces.map((d) => ({
    slot: r.slot,
    wall: d.wall,
    type: d.type,
    face: d.face,
    target: d.target,
  })));
}

  const layout = resolveHouseLayout(config.slots);
  const plannedDoors = planWatersideDoors(config.slots);
  const plannedBySlot = new Map();
  for (const d of plannedDoors) {
    if (!plannedBySlot.has(d.slot)) plannedBySlot.set(d.slot, []);
    plannedBySlot.get(d.slot).push(d);
  }

  const chosenDoorDef = registry[config.door];

  for (const [slot, clone] of roomClones.entries()) {
    const slotDoors = plannedBySlot.get(slot) || [];
    const activeWalls = new Set(slotDoors.map((d) => d.wall));
    const roomPlan = layout.rooms.find((r) => r.slot === slot);
    // 合并墙已在步骤 1 中整体移除，此处不得再补任何墙
    const mergedWalls = new Set(roomPlan?.mergedWalls || []);

    // 除了开门墙与合并墙以外的其余墙面，一律封闭为粉墙花
    for (const wallName of ['wall_south', 'wall_north', 'wall_east', 'wall_west']) {
      if (activeWalls.has(wallName) || mergedWalls.has(wallName)) continue;
      makeWatersideWallSolidWindow(clone, wallName);
    }

    // 安装规划的门
    for (const d of slotDoors) {
      setWatersideCourtyardDoor(clone, d.wall);
      if (chosenDoorDef) {
        const wall = clone.getObjectByName(d.wall);
        const doorway = wall?.getObjectByName('airtight_unbolted_door');
        const socket = doorway?.getObjectByName('socket_door');
        if (socket) {
          const doorMesh = chosenDoorDef.mesh.clone(true);
          socket.add(doorMesh);
        }
      }
    }
  }

  // 3. 缝合相邻房单元墙体与基座连接桥
  if (roomSlots.length > 1) {
    compound.add(createCompoundWatersideBridges(roomSlots));
  }

  // 4. 生成连续平滑瓦顶
  compound.add(createConnectedWatersideCompoundRoof(roomSlots));

  // 5. 生成智能合并外围连续粉墙黛瓦围墙（单屋时在朝
  if (yardSlots.length > 0) {
    compound.add(createMergedWatersidePerimeterWall(yardSlots, layout.yardWallGaps));
  }

  // 暴露规划结果，供导出阶段写入 manifest
  compound.userData.layout = {
    topology: layout.topology,
    roofType: layout.roofType,
    mainDoor: layout.mainDoor,
    courtyardDoor: layout.courtyardDoor,
    yardWallGaps: layout.yardWallGaps,
    doors: layout.doors,
    mergedPairs: layout.mergedPairs,
    orientationRules: layout.orientationRules,
    topologyRules: layout.topologyRules,
    rooms: layout.rooms.map((r) => ({
      slot: r.slot, face: r.face, rotY: r.rotY, wall: r.wall,
      hasDoor: r.hasDoor, isOutward: r.isOutward,
      activeWalls: r.activeWalls, mergedWalls: r.mergedWalls, sealedWalls: r.sealedWalls,
    })),
  };

  return compound;
}

// 9. 导出管线 (.glb + manifest.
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
  return {
    // 5 种水乡青瓦民居屋单位
    house_1002_room_1_main: { mesh: buildRoomMain(), nameZh: '客堂瓦房(正房)', type: 'room', size: [8, 8], desc: '宽阔正堂，白墙黛瓦，前檐卷棚轩廊步柱，雕花挂落，木棂长窗，正门配青石台阶' },
    house_1002_room_1_study: { mesh: buildRoomStudy(), nameZh: '书斋茶室瓦房', type: 'room', size: [8, 8], desc: '清雅书斋茶房，侧窗砌青石兰花台，檐下悬清雅茶旗木幌与竹帘，木格采光支摘窗' },
    house_1002_room_1_kitchen: { mesh: buildRoomKitchen(), nameZh: '水乡灶屋瓦房', type: 'room', size: [8, 8], desc: '烟火厨房，后墙升起青砖人字小瓦盖烟囱，外墙置粗陶储水缸（木盖）、劈柴垛与青石淘米盆' },
    house_1002_room_1_chamber: { mesh: buildRoomChamber(), nameZh: '绣阁起居瓦房', type: 'room', size: [8, 8], desc: '闺秀起居绣阁，外立面设细竹撑起之支摘花窗（撑窗），檐角悬竹编花篮与雕花雀替' },
    house_1002_room_1_storage: { mesh: buildRoomStorage(), nameZh: '物料粮廪瓦房', type: 'room', size: [8, 8], desc: '仓储库房，青砖防潮勒脚加高，高位通风木棂条窗，檐下悬挂蒜头串、风干笋干、蓑衣斗笠' },

    // 12 种水乡院落设施
    house_1002_yard_1_woodrack: { mesh: buildYardWoodrack(), nameZh: '木材架', type: 'yard', size: [8, 8], desc: '原木原木架与柴料棚，分层堆码原木圆木，树桩砧木插铁斧配长手锯，散落劈柴垛' },
    house_1002_yard_1_dryingrack: { mesh: buildYardDryingrack(), nameZh: '晾晒架', type: 'yard', size: [8, 8], desc: '高竹竿双跨晾晒架，晾晒竹篾大晒簟盛放笋干鱼虾，靠立竹梯，地面晒席' },
    house_1002_yard_1_livestock_shed_a: { mesh: buildYardLivestockShedA(), nameZh: '瓦顶牲畜棚(牛羊棚)', type: 'yard', size: [8, 8], desc: '小青瓦单坡木棚，双联长木食槽、悬挂干草排架、青石饮水槽与系牲桩（无生灵模型）' },
    house_1002_yard_1_livestock_shed_b: { mesh: buildYardLivestockShedB(), nameZh: '青砖猪圈(草料圈)', type: 'yard', size: [8, 8], desc: '青砖青石矮圈墙，单坡瓦顶避雨棚、整石开凿深食槽、泥土地面、清扫铁草叉（无生灵模型）' },
    house_1002_yard_1_poultry: { mesh: buildYardPoultry(), nameZh: '家禽棚', type: 'yard', size: [8, 8], desc: '架空高脚竹木禽舍，防滑斜木跳梯、竹编蛋篓、长条竹食槽与粗陶饮水水钵' },
    house_1002_yard_1_veggie_greens: { mesh: buildYardVeggieGreens(), nameZh: '水乡菜圃·青菜畦', type: 'yard', size: [8, 8], desc: '青石包边规整菜垄，种植翠绿青江菜与油菜，置打水木桶与长柄木水勺' },
    house_1002_yard_1_veggie_trellis: { mesh: buildYardVeggieTrellis(), nameZh: '水乡菜圃·瓜豆搭架畦', type: 'yard', size: [8, 8], desc: '人字形竹竿搭架，青翠藤蔓缠绕垂挂丝瓜与长豆角，畦埂平整，置小木凳与木水桶' },
    house_1002_yard_1_veggie_radish: { mesh: buildYardVeggieRadish(), nameZh: '水乡菜圃·香葱萝卜畦', type: 'yard', size: [8, 8], desc: '高垄深沟白萝卜露白根与绿缨，细翠香葱畦，垄边平放除草小铁锄' },
    house_1002_yard_1_stonework: { mesh: buildYardStonework(), nameZh: '石制工具台', type: 'yard', size: [8, 8], desc: '厚重青石大工作台，置石砧台、凿子铁锤、双色磨刀石与盛水石钵，旁堆青石板备料' },
    house_1002_yard_1_well: { mesh: buildYardWell(), nameZh: '水井', type: 'yard', size: [8, 8], desc: '青石八角古井（内蓄清亮井水），高挑原木井架配辘轳转轮、吊桶麻绳、青石井台与洗衣石' },
    house_1002_yard_1_dyevat: { mesh: buildYardDyevat(), nameZh: '染缸与晾晒布匹', type: 'yard', size: [8, 8], desc: '传统染坊双跨高木架垂挂飘逸靛蓝印花布与白布匹，地面3口圆口大陶染缸盛蓝草染液' },
    house_1002_yard_1_flowerbed: { mesh: buildYardFlowerbed(), nameZh: '花圃', type: 'yard', size: [8, 8], desc: '园林式曲形青砖青石花台，太湖石立峰假山，金秋黄菊山茶红花，青石圆桌圆凳' },

    // 4 种门单位
    house_1002_door_1_wooden: { mesh: buildDoorWooden(), nameZh: '木板门', type: 'door', size: [2.2, 2.2, 0.24], desc: '传统栗壳色实木拼板双开门，方木大门框，门楣门槛齐全，带加固横带与铸铁门环' },
    house_1002_door_1_carved: { mesh: buildDoorCarved(), nameZh: '雕花木门', type: 'door', size: [2.2, 2.2, 0.24], desc: '苏作雕花长窗门，上半透光如意几何木雕格心，下半实木浮雕裙板，古铜叶形拉手' },
    house_1002_door_1_plants: { mesh: buildDoorPlants(), nameZh: '植物装饰的门', type: 'door', size: [2.2, 2.2, 0.24], desc: '遵循 000base 植物规范 geometry.petal 统一单瓣单位构建立体常春藤绿叶与五瓣粉桃花' },
    house_1002_door_1_curtained: { mesh: buildDoorCurtained(), nameZh: '有门帘的门', type: 'door', size: [2.2, 2.2, 0.24], desc: '实木门框外额枋横架细竹竿，垂挂水乡传统水乡蓝白印花布门帘，垂褶遮蔽雅致灵动' },
  };
}

async function main() {
  console.log('=== 开始构建 16x16 水乡青瓦民居 (house_1002) 低模模型套件 ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }
  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_1002',
      name: '水乡青瓦民居 Low Poly 组合模型套件 (house_1002)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在导出 21 种单体模型资产 ---');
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

    console.log(`[OK] ${id.padEnd(35)} | ${def.nameZh.padEnd(12)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入 manifest.json
  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已写入: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== house_1002 全部模型已成功生成并导出！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
