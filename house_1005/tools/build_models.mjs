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
const ROOT_PROJECT_DIR = [path.resolve(ROOT_DIR, '../../..'), path.resolve(ROOT_DIR, '../..'), 'E:/501develop'].find(p => fs.existsSync(path.resolve(p, '000base/qianlinchaguan-base'))) || path.resolve(ROOT_DIR, '../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');

const THREE_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/build/three.module.js')).href;
const GLTF_EXP_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;

const THREE = await import(THREE_PATH);
const { GLTFExporter } = await import(GLTF_EXP_PATH);

// 通用朝向与开门内核
import {
  resolveHouseLayout,
  buildYardWallSegments,
  verifyHouseOrientationContracts,
  FACE_ZH,
  fmtDeg,
} from '../house1005_orientation.mjs';

console.log(`[house_1005] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质库定义 (黄土夯土泥瓦乡村色系)

const MAT_DEFS = {
  // 墙体与地基
  MudPlaster: { color: 0xB89360, roughness: 0.96, metalness: 0.02, desc: '黄土夯土泥坯抹面墙' },
  MudPlasterDark: { color: 0x9E7948, roughness: 0.98, metalness: 0.02, desc: '背阴泥坯墙' },
  BrickBase: { color: 0x60656A, roughness: 0.90, metalness: 0.04, desc: '平原青灰砖石下碱' },
  BrickRed: { color: 0x9B4B36, roughness: 0.88, metalness: 0.04, desc: '杂色红黏土砖' },
  Stone: { color: 0x7E8388, roughness: 0.88, metalness: 0.05, desc: '平原青石板/磨盘/踏步' },
  StoneDark: { color: 0x585B60, roughness: 0.90, metalness: 0.05, desc: '深青石基/柱础/深石槽' },
  LoessGround: { color: 0x997E5B, roughness: 0.96, metalness: 0.02, desc: '院落黄土夯实地表' },
  MudGround: { color: 0x5A442E, roughness: 0.55, metalness: 0.05, desc: '牲畜棚湿润泥坑' },
  Water: { color: 0x2E4957, roughness: 0.15, metalness: 0.3, desc: '清透水面' },

  // 屋面红瓦与围栏顶 (#9E2F2F 传统平原红瓦色
  TileRoof: { color: 0x9E2F2F, roughness: 0.76, metalness: 0.06, desc: '平原红瓦屋面/围栏顶红瓦' },
  TileRidge: { color: 0x7E2222, roughness: 0.80, metalness: 0.08, desc: '正脊/垂脊/瓦当深红脊' },
  TileEaves: { color: 0x8C2626, roughness: 0.78, metalness: 0.06, desc: '滴水瓦檐深红瓦' },
  WoodTimber: { color: 0x5C4028, roughness: 0.84, metalness: 0.05, desc: '平原老槐榆木柱梁' },
  WoodDark: { color: 0x3D281A, roughness: 0.88, metalness: 0.08, desc: '老深木/门窗框' },
  WoodPlank: { color: 0x785638, roughness: 0.82, metalness: 0.05, desc: '原木板材/门板' },
  WoodLight: { color: 0x9C7952, roughness: 0.80, metalness: 0.04, desc: '浅色木条/农具柄/木架' },
  WindowPaper: { color: 0xFAF3E3, roughness: 0.65, metalness: 0.0, desc: '高丽窗纸/透光麻纸' },
  InteriorVoid: { color: 0x1A1512, roughness: 0.95, metalness: 0.0, desc: '室内背板暗处' },

  // 丰收农产与民俗
  StrawYellow: { color: 0xD4AE59, roughness: 0.95, metalness: 0.02, desc: '麦秸/干草/谷堆/草垛' },
  CornGold: { color: 0xEAB928, roughness: 0.80, metalness: 0.05, desc: '金黄玉米棒子' },
  ChiliRed: { color: 0xC02416, roughness: 0.75, metalness: 0.05, desc: '干红辣椒串' },
  GarlicWhite: { color: 0xEEE8DC, roughness: 0.85, metalness: 0.02, desc: '大蒜辫子/白蒜头' },
  LanternRed: { color: 0xC9241B, roughness: 0.70, metalness: 0.05, desc: '大红灯笼' },
  LanternGold: { color: 0xD8A32B, roughness: 0.50, metalness: 0.30, desc: '灯笼金穗/铜顶' },

  // 染织与器具
  DyeIndigo: { color: 0x1E3B60, roughness: 0.90, metalness: 0.02, desc: '老粗布靛蓝印花布' },
  DyeRed: { color: 0x8C2C24, roughness: 0.88, metalness: 0.02, desc: '传统赭红土布' },
  DyeWhite: { color: 0xF0EDE4, roughness: 0.92, metalness: 0.02, desc: '原色白粗棉布' },
  DyeLiquid: { color: 0x1B416B, roughness: 0.25, metalness: 0.15, desc: '靛蓝染液' },
  ClayPot: { color: 0x6E4C33, roughness: 0.88, metalness: 0.05, desc: '粗陶水缸/染缸' },
  IronDark: { color: 0x33363B, roughness: 0.60, metalness: 0.65, desc: '熟铁门钉/农具铁件' },
  ShieldBronze: { color: 0x8B5A2B, roughness: 0.50, metalness: 0.40, desc: '盾牌青铜铜边' },
  ShieldWood: { color: 0x5D381E, roughness: 0.85, metalness: 0.05, desc: '盾牌木/藤面' },

  // 植被与园圃
  PlantLeaf: { color: 0x386B2F, roughness: 0.80, metalness: 0.02, desc: '绿植藤蔓叶片' },
  PlantFlowerPink: { color: 0xE86888, roughness: 0.75, metalness: 0.02, desc: '牡丹月季粉花' },
  PlantFlowerRed: { color: 0xC8283E, roughness: 0.75, metalness: 0.02, desc: '牡丹月季红花' },
  PlantFlowerWhite: { color: 0xFAF6EF, roughness: 0.75, metalness: 0.02, desc: '白牡丹/栀子花' },
  PlantFlowerYellow: { color: 0xEDB41A, roughness: 0.75, metalness: 0.02, desc: '野菊花/油菜花' },
  FlowerCenter: { color: 0xD48A10, roughness: 0.60, metalness: 0.10, desc: '花蕊金黄' },
  VeggieGreen: { color: 0x44822B, roughness: 0.78, metalness: 0.02, desc: '白菜叶/萝卜缨' },
  VeggieWhite: { color: 0xECEFE6, roughness: 0.70, metalness: 0.02, desc: '白萝卜/葱白' },
};

const MATERIALS = {};
function getMat(name) {
  if (!MATERIALS[name]) {
    const def = MAT_DEFS[name] || { color: 0x888888, roughness: 0.8, metalness: 0.0 };
    MATERIALS[name] = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: def.roughness ?? 0.8,
      metalness: def.metalness ?? 0.05,
    });
  }
  return MATERIALS[name];
}

// 2. 基础几何体构建助手

function addBox(group, w, h, d, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geom, getMat(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  group.add(mesh);
  return mesh;
}

function addCyl(group, rt, rb, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.CylinderGeometry(rt, rb, h, segs);
  const mesh = new THREE.Mesh(geom, getMat(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  group.add(mesh);
  return mesh;
}

function addCone(group, r, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.ConeGeometry(r, h, segs);
  const mesh = new THREE.Mesh(geom, getMat(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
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
    // 背面
    ...base, ...tip, ...right,
    ...base, ...left, ...tip,
  ]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, getMat(matName));
  group.add(mesh);
  return mesh;
}

/* 平原传统木棂条方格采光窗 */
function addRammedEarthMullionWindow(group, w, h, d, pos, rot = [0, 0, 0], opts = {}) {
  const win = new THREE.Group();
  win.position.set(...pos);
  win.rotation.set(...rot);

  // 1. 厚深木窗框
  const frameT = 0.08;
  addBox(win, w, frameT, d + 0.04, 'WoodDark', [0, h / 2 - frameT / 2, 0]);
  addBox(win, w, frameT, d + 0.04, 'WoodDark', [0, -h / 2 + frameT / 2, 0]);
  addBox(win, frameT, h, d + 0.04, 'WoodDark', [-w / 2 + frameT / 2, 0, 0]);
  addBox(win, frameT, h, d + 0.04, 'WoodDark', [w / 2 - frameT / 2, 0, 0]);

  // 2. 高丽麻纸窗纸 (半透明透光米白)
  addBox(win, w - frameT * 2, h - frameT * 2, 0.02, 'WindowPaper', [0, 0, 0]);

  // 3. 直棂条与十字木格
  const innerW = w - frameT * 2;
  const innerH = h - frameT * 2;
  addBox(win, innerW, 0.04, d * 0.5, 'WoodDark', [0, 0, 0.01]);
  addBox(win, 0.04, innerH, d * 0.5, 'WoodDark', [0, 0, 0.01]);
  if (innerW > 1.2) {
    addBox(win, 0.03, innerH, d * 0.4, 'WoodDark', [-innerW / 4, 0, 0.01]);
    addBox(win, 0.03, innerH, d * 0.4, 'WoodDark', [innerW / 4, 0, 0.01]);
  }

  // 支摘撑窗木竿
  if (opts.propped) {
    const sLen = 0.52;
    addBox(win, 0.03, sLen, 0.03, 'WoodLight', [-innerW / 3, -sLen * 0.35, 0.22], [0.55, 0, 0]);
    addBox(win, 0.03, sLen, 0.03, 'WoodLight', [innerW / 3, -sLen * 0.35, 0.22], [0.55, 0, 0]);
    // 稍向外撑开的木窗扇
    addBox(win, innerW * 0.9, 0.04, 0.04, 'WoodDark', [0, innerH / 2 - 0.04, 0.16]);
  }

  group.add(win);
  return win;
}

/* 平原泥瓦房门洞与 socket_door 挂点 */
function addRammedEarthDoorway(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
  const doorway = new THREE.Group();
  doorway.name = 'airtight_unbolted_door';
  doorway.position.set(...pos);
  doorway.rotation.set(...rot);

  const frameW = 2.20;
  const frameH = 2.16;
  const jambThick = 0.15;
  const jambDepth = 0.36;

  // 1. 厚方木门框 (立柱、门楣、门槛)
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW, 0.18, jambDepth + 0.02, 'WoodDark', [0, frameH / 2 - 0.09, 0]); // 门楣
  addBox(doorway, frameW, 0.14, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.07, 0]); // 门槛

  // 门楣上方平原传统实木横批/吉字匾额
  addBox(doorway, frameW * 0.8, 0.12, jambDepth * 0.5, 'WoodPlank', [0, frameH / 2 + 0.08, 0]);

  // 2. 净空内部深色背板
  const clearW = frameW - jambThick * 2;
  const clearH = frameH - 0.18 - 0.14;
  addBox(doorway, clearW + 0.06, clearH + 0.06, 0.04, 'InteriorVoid', [0, -0.02, -0.08]);

  // 3. 门扇挂接挂点 socket_door
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  group.add(doorway);
  return doorway;
}

function createRammedTileRoof(cx, cz, spanW, spanD, ridgeLen, ridgeDir = 'X') {
  const roof = new THREE.Group();
  roof.position.set(cx, 0, cz);

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;

  // 1. 底层木椽实心基底
  addBox(roof, spanW, 0.16, spanD, 'WoodDark', [0, baseH + 0.08, 0]);

  // 2. 4 阶阶梯实心棱柱瓦层（低模起伏瓦垄）
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.20, t);
    let curW, curD;
    if (ridgeDir === 'X') {
      curW = THREE.MathUtils.lerp(spanW, ridgeLen + 0.5, t);
      curD = THREE.MathUtils.lerp(spanD, 0.85, t);
    } else {
      curW = THREE.MathUtils.lerp(spanW, 0.85, t);
      curD = THREE.MathUtils.lerp(spanD, ridgeLen + 0.5, t);
    }
    addBox(roof, curW, 0.36, curD, 'TileRoof', [0, curY, 0]);
  }

  // 3. 檐口瓦当滴水饰边
  addBox(roof, spanW + 0.10, 0.08, spanD + 0.10, 'TileEaves', [0, eavesH + 0.04, 0]);

  // 4. 正脊厚瓦压脊与脊瓦条 (北方硬山质朴正中平直
  if (ridgeDir === 'X') {
    addBox(roof, ridgeLen + 0.7, 0.28, 0.65, 'TileRidge', [0, peakH, 0]);
    // 两端素面蝎子尾/正脊小吻兽
    addBox(roof, 0.32, 0.24, 0.52, 'TileRidge', [-(ridgeLen + 0.7) / 2 + 0.14, peakH + 0.10, 0], [0, 0, 0.28]);
    addBox(roof, 0.32, 0.24, 0.52, 'TileRidge', [(ridgeLen + 0.7) / 2 - 0.14, peakH + 0.10, 0], [0, 0, -0.28]);
    addCone(roof, 0.16, 0.28, 4, 'TileRidge', [0, peakH + 0.22, 0]);

    // 瓦垄条
    const ribCount = Math.max(4, Math.floor(ridgeLen / 1.1));
    for (let r = 0; r <= ribCount; r++) {
      const rx = -ridgeLen / 2 + (ridgeLen / ribCount) * r;
      addBox(roof, 0.08, 0.06, (spanD - 0.8) / 2, 'TileRidge', [rx, (peakH + eavesH) / 2, -(spanD / 4 + 0.2)], [-0.36, 0, 0]);
      addBox(roof, 0.08, 0.06, (spanD - 0.8) / 2, 'TileRidge', [rx, (peakH + eavesH) / 2, (spanD / 4 + 0.2)], [0.36, 0, 0]);
    }
  } else {
    addBox(roof, 0.65, 0.28, ridgeLen + 0.7, 'TileRidge', [0, peakH, 0]);
    addBox(roof, 0.52, 0.24, 0.32, 'TileRidge', [0, peakH + 0.10, -(ridgeLen + 0.7) / 2 + 0.14], [-0.28, 0, 0]);
    addBox(roof, 0.52, 0.24, 0.32, 'TileRidge', [0, peakH + 0.10, (ridgeLen + 0.7) / 2 - 0.14], [0.28, 0, 0]);
    addCone(roof, 0.16, 0.28, 4, 'TileRidge', [0, peakH + 0.22, 0]);

    const ribCount = Math.max(4, Math.floor(ridgeLen / 1.1));
    for (let r = 0; r <= ribCount; r++) {
      const rz = -ridgeLen / 2 + (ridgeLen / ribCount) * r;
      addBox(roof, (spanW - 0.8) / 2, 0.06, 0.08, 'TileRidge', [-(spanW / 4 + 0.2), (peakH + eavesH) / 2, rz], [0, 0, 0.36]);
      addBox(roof, (spanW - 0.8) / 2, 0.06, 0.08, 'TileRidge', [(spanW / 4 + 0.2), (peakH + eavesH) / 2, rz], [0, 0, -0.36]);
    }
  }

  return roof;
}

function createRammedEarthLShapedTileRoof(missingSlot = 'BR') {
  const root = new THREE.Group();
  root.name = 'rammed_earth_l_shaped_tile_roof';

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;
  const stepH = 0.36;

  const sub = new THREE.Group();

  // 1. 底层木椽实心基底
  addBox(sub, 16.4, 0.16, 8.4, 'WoodDark', [0, baseH + 0.08, -4.0]);
  addBox(sub, 8.4, 0.16, 8.0, 'WoodDark', [-4.0, baseH + 0.08, 4.2]);

  // 2. 4 阶连续阶梯实心棱柱瓦层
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

  // 3. 檐口瓦当饰边
  addBox(sub, 16.4, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, -8.2]);
  addBox(sub, 0.22, 0.08, 16.4, 'TileEaves', [-8.2, eavesH + 0.04, 0]);
  addBox(sub, 8.0, 0.08, 0.20, 'TileEaves', [4.0, eavesH + 0.04, 0.2]);
  addBox(sub, 0.20, 0.08, 8.0, 'TileEaves', [0.2, eavesH + 0.04, 4.0]);

  // 4. 正脊 (L 型交汇)
  addBox(sub, 12.0, 0.28, 0.65, 'TileRidge', [2.0, peakH, -4.0]);
  addBox(sub, 0.65, 0.28, 11.35, 'TileRidge', [-4.0, peakH, 2.325]);

  addBox(sub, 0.85, 0.32, 0.85, 'TileRidge', [-4.0, peakH + 0.02, -4.0]);
  addCone(sub, 0.20, 0.38, 4, 'TileRidge', [-4.0, peakH + 0.32, -4.0]);

  addBox(sub, 0.32, 0.24, 0.52, 'TileRidge', [8.0, peakH + 0.10, -4.0], [0, 0, -0.28]);
  addBox(sub, 0.52, 0.24, 0.32, 'TileRidge', [-4.0, peakH + 0.10, 8.0], [0.28, 0, 0]);

  // 5. 转角 45° 戗脊与天沟
  const distHorizOut = Math.hypot(-8.2 - (-4.0), -8.2 - (-4.0));
  const dist3DOut = Math.hypot(distHorizOut, peakH - eavesH);
  const hipMesh = addBox(sub, 0.44, 0.22, dist3DOut, 'TileRidge', [(-4.0 - 8.2) / 2, (peakH + eavesH) / 2 + 0.08, (-4.0 - 8.2) / 2]);
  hipMesh.lookAt(-8.2, eavesH, -8.2);

  const distHorizIn = Math.hypot(0.2 - (-4.0), 0.2 - (-4.0));
  const dist3DIn = Math.hypot(distHorizIn, peakH - eavesH);
  const valleyMesh = addBox(sub, 0.36, 0.15, dist3DIn, 'TileRidge', [(-4.0 + 0.2) / 2, (peakH + eavesH) / 2 - 0.02, (-4.0 + 0.2) / 2]);
  valleyMesh.lookAt(0.2, eavesH, 0.2);

  // 6. 瓦垄
  const ribStep = 1.1;
  for (let rx = -3.2; rx <= 7.6; rx += ribStep) {
    addBox(sub, 0.08, 0.06, 3.8, 'TileRidge', [rx, (peakH + eavesH) / 2, -4.0 - 1.9], [-0.36, 0, 0]);
    addBox(sub, 0.08, 0.06, 3.8, 'TileRidge', [rx, (peakH + eavesH) / 2, -4.0 + 1.9], [0.36, 0, 0]);
  }
  for (let rz = -3.2; rz <= 7.6; rz += ribStep) {
    addBox(sub, 3.8, 0.06, 0.08, 'TileRidge', [-4.0 - 1.9, (peakH + eavesH) / 2, rz], [0, 0, 0.36]);
    addBox(sub, 3.8, 0.06, 0.08, 'TileRidge', [-4.0 + 1.9, (peakH + eavesH) / 2, rz], [0, 0, -0.36]);
  }

  const rotMap = { BR: 0, BL: -Math.PI / 2, TL: Math.PI, TR: Math.PI / 2 };
  sub.rotation.y = rotMap[missingSlot] || 0;

  root.add(sub);
  return root;
}

function createRammedEarthQuadMiteredTileRoof() {
  const roof = new THREE.Group();
  roof.name = 'rammed_earth_quad_mitered_tile_roof';

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;
  const innerEavesH = 2.92;
  const stepH = 0.36;

  // 1. 底层木椽垫板
  addBox(roof, 16.4, 0.16, 7.2, 'WoodDark', [0, baseH + 0.08, -4.6]);
  addBox(roof, 16.4, 0.16, 7.2, 'WoodDark', [0, baseH + 0.08, 4.6]);
  addBox(roof, 7.2, 0.16, 2.0, 'WoodDark', [-4.6, baseH + 0.08, 0]);
  addBox(roof, 7.2, 0.16, 2.0, 'WoodDark', [4.6, baseH + 0.08, 0]);

  // 2. 4 阶回字形阶梯瓦层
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

  // 3. 檐口瓦当饰边
  addBox(roof, 16.4 + 0.10, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, -8.2]);
  addBox(roof, 16.4 + 0.10, 0.08, 0.22, 'TileEaves', [0, eavesH + 0.04, 8.2]);
  addBox(roof, 0.22, 0.08, 16.4 + 0.10, 'TileEaves', [-8.2, eavesH + 0.04, 0]);
  addBox(roof, 0.22, 0.08, 16.4 + 0.10, 'TileEaves', [8.2, eavesH + 0.04, 0]);

  addBox(roof, 2.4, 0.08, 0.18, 'TileEaves', [0, innerEavesH + 0.04, -1.0]);
  addBox(roof, 2.4, 0.08, 0.18, 'TileEaves', [0, innerEavesH + 0.04, 1.0]);
  addBox(roof, 0.18, 0.08, 2.0, 'TileEaves', [-1.0, innerEavesH + 0.04, 0]);
  addBox(roof, 0.18, 0.08, 2.0, 'TileEaves', [1.0, innerEavesH + 0.04, 0]);

  // 4. 正脊闭合
  addBox(roof, 8.0, 0.28, 0.65, 'TileRidge', [0, peakH, -4.0]);
  addBox(roof, 8.0, 0.28, 0.65, 'TileRidge', [0, peakH, 4.0]);
  addBox(roof, 0.65, 0.28, 7.35, 'TileRidge', [-4.0, peakH, 0]);
  addBox(roof, 0.65, 0.28, 7.35, 'TileRidge', [4.0, peakH, 0]);

  const cornerCoords = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
  for (const [cx, cz] of cornerCoords) {
    addBox(roof, 0.85, 0.32, 0.85, 'TileRidge', [cx, peakH + 0.02, cz]);
    addCone(roof, 0.18, 0.32, 4, 'TileRidge', [cx, peakH + 0.28, cz]);
  }

  // 5. 四角 45° 戗脊与天沟
  const outerCorners = [
    { start: [-4, peakH, -4], end: [-8.2, eavesH, -8.2] },
    { start: [4, peakH, -4], end: [8.2, eavesH, -8.2] },
    { start: [4, peakH, 4], end: [8.2, eavesH, 8.2] },
    { start: [-4, peakH, 4], end: [-8.2, eavesH, 8.2] },
  ];
  for (const c of outerCorners) {
    const [sx, sy, sz] = c.start, [ex, ey, ez] = c.end;
    const mx = (sx + ex) / 2, my = (sy + ey) / 2 + 0.08, mz = (sz + ez) / 2;
    const dist3D = Math.hypot(Math.hypot(ex - sx, ez - sz), sy - ey);
    const hip = addBox(roof, 0.44, 0.22, dist3D, 'TileRidge', [mx, my, mz]);
    hip.lookAt(ex, ey, ez);
  }

  return roof;
}

// 3. 房基础骨架 (黄土夯土泥墙、青灰砖石下碱、青

function buildBaseRammedEarthRoomStructure(options = {}) {
  const group = new THREE.Group();

  // 1. 无缝黄土大地坪 (8.0 × 0.10 ×
  addBox(group, 8.0, 0.10, 8.0, 'LoessGround', [0, 0.05, 0]);

  // 2. 房屋青石/青砖台基 (下沉入土 5cm，标高
  addBox(group, 7.2, 0.15, 7.2, 'BrickBase', [0, 0.125, 0]);

  // 3. 四角青石柱础石与老榆木原木立柱
  const postH = 2.22;
  const postY = 0.24 + postH / 2;
  const postCoords = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];

  const pillarGroup = new THREE.Group();
  pillarGroup.name = 'pillars';
  for (const [px, pz] of postCoords) {
    addBox(pillarGroup, 0.44, 0.04, 0.44, 'StoneDark', [px, 0.22, pz]);
    addCyl(pillarGroup, 0.19, 0.19, postH, 12, 'WoodTimber', [px, postY, pz]);
  }
  group.add(pillarGroup);

  const beamY = 2.56;

  // 4. 四面墙体 (青砖勒脚下碱 + 黄土泥草坯墙身
  // 北侧后墙
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -3.4]);
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
  addBox(wallNorth, 6.44, 1.86, 0.30, 'MudPlaster', [0, 1.53, -3.4]);
  addRammedEarthMullionWindow(wallNorth, 1.6, 0.8, 0.38, [0, 1.80, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  // 西侧山墙
  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodTimber', [-3.4, beamY, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.40, 0]);
  addBox(wallWest, 0.30, 1.86, 6.44, 'MudPlaster', [-3.4, 1.53, 0]);
  addRammedEarthMullionWindow(wallWest, 1.5, 1.0, 0.38, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  group.add(wallWest);

  // 东侧山墙
  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodTimber', [3.4, beamY, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.40, 0]);
  addBox(wallEast, 0.30, 1.86, 6.44, 'MudPlaster', [3.4, 1.53, 0]);
  addRammedEarthMullionWindow(wallEast, 1.5, 1.0, 0.38, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  group.add(wallEast);

  // 南侧正门墙体
  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.40, 3.4]);
  addBox(wallSouth, 2.12, 1.86, 0.30, 'MudPlaster', [-2.16, 1.53, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.40, 3.4]);
  addBox(wallSouth, 2.12, 1.86, 0.30, 'MudPlaster', [2.16, 1.53, 3.4]);

  if (options.proppedFront) {
    addRammedEarthMullionWindow(wallSouth, 1.1, 1.0, 0.38, [-2.16, 1.40, 3.4], [0, 0, 0], { propped: true });
  } else {
    addRammedEarthMullionWindow(wallSouth, 1.1, 1.0, 0.38, [-2.16, 1.40, 3.4]);
  }
  addRammedEarthMullionWindow(wallSouth, 1.1, 1.0, 0.38, [2.16, 1.40, 3.4]);

  // 中开门洞与 socket_door
  addRammedEarthDoorway(wallSouth, [0, 1.33, 3.4]);

  // 门前青石双层踏步台阶 (严密分层防闪烁)
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
  addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  return group;
}

/* 密封墙面为实心泥墙与木格窗 */
function makeRammedEarthWallSolidWindow(roomGroup, wallName = 'wall_south') {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;
  const door = wall.getObjectByName('airtight_unbolted_door');
  const steps = wall.getObjectByName('entrance_steps');
  if (door) wall.remove(door);
  if (steps) wall.remove(steps);

  if (wallName === 'wall_south') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.40, 3.4]);
    addBox(wall, 2.24, 1.86, 0.30, 'MudPlaster', [0, 1.53, 3.4]);
    addRammedEarthMullionWindow(wall, 1.4, 1.1, 0.38, [0, 1.40, 3.4], [0, 0, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
    addBox(wall, 2.24, 1.86, 0.30, 'MudPlaster', [0, 1.53, -3.4]);
    addRammedEarthMullionWindow(wall, 1.4, 1.1, 0.38, [0, 1.40, -3.4], [0, Math.PI, 0]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [3.4, 0.40, 0]);
    addBox(wall, 0.30, 1.86, 2.24, 'MudPlaster', [3.4, 1.53, 0]);
    addRammedEarthMullionWindow(wall, 1.4, 1.1, 0.38, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [-3.4, 0.40, 0]);
    addBox(wall, 0.30, 1.86, 2.24, 'MudPlaster', [-3.4, 1.53, 0]);
    addRammedEarthMullionWindow(wall, 1.4, 1.1, 0.38, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  }
}

/* 为指定方位墙面安装通院主门洞与青石踏步 */
function setRammedEarthCourtyardDoor(roomGroup, wallName) {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;
  const existingDoor = wall.getObjectByName('airtight_unbolted_door');
  if (existingDoor) return;

  const toRemove = [];
  wall.traverse((c) => {
    if (c.isMesh && (c.position.y > 0.6 && c.position.y < 2.3) && Math.abs(c.position.x) < 1.2 && Math.abs(c.position.z) < 1.2) {
      toRemove.push(c);
    }
  });
  toRemove.forEach((r) => r.parent?.remove(r));

  if (wallName === 'wall_south') {
    addRammedEarthDoorway(wall, [0, 1.33, 3.4]);
    const steps = new THREE.Group();
    steps.name = 'entrance_steps';
    addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
    wall.add(steps);
  } else if (wallName === 'wall_north') {
    addRammedEarthDoorway(wall, [0, 1.33, -3.4], [0, Math.PI, 0]);
    const steps = new THREE.Group();
    steps.name = 'entrance_steps';
    addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, -3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, -4.125]);
    wall.add(steps);
  } else if (wallName === 'wall_east') {
    addRammedEarthDoorway(wall, [3.4, 1.33, 0], [0, Math.PI / 2, 0]);
    const steps = new THREE.Group();
    steps.name = 'entrance_steps';
    addBox(steps, 0.35, 0.12, 2.4, 'Stone', [3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'Stone', [4.125, 0.095, 0]);
    wall.add(steps);
  } else if (wallName === 'wall_west') {
    addRammedEarthDoorway(wall, [-3.4, 1.33, 0], [0, -Math.PI / 2, 0]);
    const steps = new THREE.Group();
    steps.name = 'entrance_steps';
    addBox(steps, 0.35, 0.12, 2.4, 'Stone', [-3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'Stone', [-4.125, 0.095, 0]);
    wall.add(steps);
  }
}

// 4. 5 种外饰不同的平原泥瓦房屋单位

/* 1. 正房堂屋泥瓦房 (room_1_main) */
function buildRoomMain() {
  const room = buildBaseRammedEarthRoomStructure();
  room.name = 'house_1005_room_1_main';

  // 1. 单体独立硬山灰瓦顶
  const roof = createRammedTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);

  // 2. 檐下大红灯笼一对 (喜庆吉祥五谷丰登)
  for (const lx of [-1.8, 1.8]) {
    const lantern = new THREE.Group();
    lantern.name = 'hanging_lantern';
    addCyl(lantern, 0.015, 0.015, 0.45, 6, 'IronDark', [lx, 2.50, 3.65]);
    addCyl(lantern, 0.08, 0.08, 0.05, 8, 'LanternGold', [lx, 2.28, 3.65]);
    addCyl(lantern, 0.22, 0.22, 0.38, 10, 'LanternRed', [lx, 2.08, 3.65]);
    addCyl(lantern, 0.08, 0.08, 0.04, 8, 'LanternGold', [lx, 1.88, 3.65]);
    // 金红流苏
    addCone(lantern, 0.06, 0.18, 6, 'LanternGold', [lx, 1.76, 3.65], [Math.PI, 0, 0]);
    room.add(lantern);
  }

  // 3. 门前两侧青石抱鼓石门墩
  for (const dx of [-1.35, 1.35]) {
    const drum = new THREE.Group();
    drum.name = 'door_drum_stone';
    addBox(drum, 0.32, 0.18, 0.42, 'Stone', [dx, 0.29, 3.70]); // 基座
    addCyl(drum, 0.16, 0.16, 0.20, 10, 'StoneDark', [dx, 0.46, 3.70], [0, 0, Math.PI / 2]); // 圆鼓
    room.add(drum);
  }

  return room;
}

/* 2. 粮囤仓房泥瓦房 (room_1_granar */
function buildRoomGranary() {
  const room = buildBaseRammedEarthRoomStructure();
  room.name = 'house_1005_room_1_granary';

  const roof = createRammedTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);

  const decors = new THREE.Group();
  decors.name = 'granary_decors';

  // 1. 檐下悬挂金黄玉米棒子串 (CornGold)
  for (let x = -2.7; x <= -1.6; x += 0.32) {
    const corn = new THREE.Group();
    addCyl(corn, 0.01, 0.01, 0.85, 4, 'WoodLight', [x, 2.15, 3.60]);
    for (let cy = 1.85; cy <= 2.35; cy += 0.18) {
      addCyl(corn, 0.06, 0.05, 0.22, 6, 'CornGold', [x + 0.04, cy, 3.62], [0.15, 0, 0.2]);
      addCyl(corn, 0.055, 0.06, 0.22, 6, 'CornGold', [x - 0.04, cy - 0.08, 3.62], [-0.15, 0, -0.2]);
    }
    decors.add(corn);
  }

  // 2. 檐下干红辣椒串 (ChiliRed) 与大蒜
  for (let x = 1.6; x <= 2.6; x += 0.35) {
    const isChili = x < 2.2;
    const strand = new THREE.Group();
    addCyl(strand, 0.01, 0.01, 0.80, 4, 'WoodLight', [x, 2.15, 3.60]);
    for (let sy = 1.85; sy <= 2.35; sy += 0.16) {
      if (isChili) {
        addCone(strand, 0.04, 0.20, 5, 'ChiliRed', [x + 0.03, sy, 3.62], [0.3, 0, 0.3]);
        addCone(strand, 0.04, 0.20, 5, 'ChiliRed', [x - 0.03, sy - 0.06, 3.62], [-0.3, 0, -0.3]);
      } else {
        addCyl(strand, 0.05, 0.05, 0.10, 6, 'GarlicWhite', [x, sy, 3.62]);
      }
    }
    decors.add(strand);
  }

  // 3. 靠墙角竹篾麦秸大圆粮囤 (麦囤)
  const granaryBin = new THREE.Group();
  granaryBin.position.set(-2.4, 0.20, 3.68);
  addCyl(granaryBin, 0.58, 0.62, 0.85, 12, 'StrawYellow', [0, 0.425, 0]);
  addCone(granaryBin, 0.68, 0.30, 12, 'StrawYellow', [0, 0.95, 0]); // 锥形顶盖
  decors.add(granaryBin);

  // 4. 木量斗 (升斗) 与斗笠蓑衣
  addBox(decors, 0.32, 0.24, 0.32, 'WoodPlank', [-1.6, 0.32, 3.68]);
  addCone(decors, 0.30, 0.12, 10, 'StrawYellow', [2.5, 1.45, 3.60], [Math.PI / 4, 0, 0]); // 斗笠挂墙

  room.add(decors);
  return room;
}

/* 3. 灶屋火房泥瓦房 (room_1_kitche */
function buildRoomKitchen() {
  const room = buildBaseRammedEarthRoomStructure();
  room.name = 'house_1005_room_1_kitchen';

  const roof = createRammedTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);

  const decors = new THREE.Group();
  decors.name = 'kitchen_decors';

  // 1. 青砖黄泥烟囱 (自侧后墙拔起，穿过屋顶)
  const chimney = new THREE.Group();
  chimney.position.set(2.8, 0.20, -3.4);
  addBox(chimney, 0.55, 3.60, 0.55, 'BrickBase', [0, 1.80, 0]);
  addBox(chimney, 0.65, 0.12, 0.65, 'TileRidge', [0, 3.66, 0]); // 压檐
  // 人字小瓦盖
  addBox(chimney, 0.52, 0.08, 0.28, 'TileRoof', [0, 3.82, -0.12], [-0.4, 0, 0]);
  addBox(chimney, 0.52, 0.08, 0.28, 'TileRoof', [0, 3.82, 0.12], [0.4, 0, 0]);
  decors.add(chimney);

  // 2. 靠外墙整齐堆码的劈柴垛与干燥麦秸捆
  const woodStack = new THREE.Group();
  woodStack.position.set(2.2, 0.20, 3.65);
  for (let layer = 0; layer < 4; layer++) {
    const y = 0.08 + layer * 0.16;
    for (let x = -0.5; x <= 0.5; x += 0.25) {
      addCyl(woodStack, 0.07, 0.07, 0.65, 6, 'WoodPlank', [x, y, 0], [Math.PI / 2, 0, 0]);
    }
  }
  decors.add(woodStack);

  // 3. 粗陶大储水缸 (带圆木盖与水瓢)
  const waterVat = new THREE.Group();
  waterVat.position.set(-2.3, 0.20, 3.72);
  addCyl(waterVat, 0.44, 0.36, 0.85, 12, 'ClayPot', [0, 0.425, 0]);
  addCyl(waterVat, 0.46, 0.46, 0.05, 12, 'WoodPlank', [0, 0.875, 0]); // 木盖
  addCyl(waterVat, 0.02, 0.02, 0.42, 4, 'WoodLight', [0.15, 0.94, 0], [0, 0, 0.45]); // 瓢柄
  decors.add(waterVat);

  // 4. 青石淘菜盆与面盆
  addBox(decors, 0.55, 0.22, 0.42, 'Stone', [-1.45, 0.31, 3.65]);

  room.add(decors);
  return room;
}

/* 4. 农具作坊泥瓦房 (room_1_worksh */
function buildRoomWorkshop() {
  const room = buildBaseRammedEarthRoomStructure();
  room.name = 'house_1005_room_1_workshop';

  const roof = createRammedTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);

  const decors = new THREE.Group();
  decors.name = 'workshop_decors';

  // 1. 外墙悬挂平原传统农具：铁锨、木推扒、打谷连枷
  // 铁锨
  const shovel = new THREE.Group();
  shovel.position.set(-2.5, 1.45, 3.58);
  addCyl(shovel, 0.02, 0.02, 1.35, 4, 'WoodLight', [0, 0, 0]);
  addBox(shovel, 0.22, 0.26, 0.03, 'IronDark', [0, -0.65, 0.02]);
  decors.add(shovel);

  // 打谷木连枷 (敲打麦穗脱粒用)
  const flail = new THREE.Group();
  flail.position.set(-2.0, 1.55, 3.58);
  addCyl(flail, 0.02, 0.02, 1.45, 4, 'WoodLight', [0, 0, 0]);
  addCyl(flail, 0.025, 0.025, 0.55, 4, 'WoodDark', [0.15, 0.45, 0.05], [0, 0, 0.6]); // 连枷甩板
  decors.add(flail);

  // 木推扒 (推粮晒谷用)
  const scraper = new THREE.Group();
  scraper.position.set(2.4, 1.50, 3.58);
  addCyl(scraper, 0.02, 0.02, 1.40, 4, 'WoodLight', [0, 0, 0]);
  addBox(scraper, 0.55, 0.12, 0.04, 'WoodPlank', [0, 0.65, 0.02]);
  decors.add(scraper);

  // 2. 木工长条凳与打磨砥石
  const bench = new THREE.Group();
  bench.position.set(1.6, 0.20, 3.75);
  addBox(bench, 1.25, 0.06, 0.32, 'WoodPlank', [0, 0.45, 0]);
  addBox(bench, 0.08, 0.45, 0.28, 'WoodDark', [-0.45, 0.225, 0]);
  addBox(bench, 0.08, 0.45, 0.28, 'WoodDark', [0.45, 0.225, 0]);
  // 凳上磨刀砥石
  addBox(bench, 0.32, 0.08, 0.14, 'StoneDark', [0, 0.52, 0]);
  decors.add(bench);

  // 3. 农家大扁担与柳条撮箕筐
  addBox(decors, 0.42, 0.22, 0.38, 'StrawYellow', [-1.45, 0.31, 3.70]);

  room.add(decors);
  return room;
}

/* 5. 厢房起居泥瓦房 (room_1_chambe */
function buildRoomChamber() {
  const room = buildBaseRammedEarthRoomStructure({ proppedFront: true });
  room.name = 'house_1005_room_1_chamber';

  const roof = createRammedTileRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  room.add(roof);

  const decors = new THREE.Group();
  decors.name = 'chamber_decors';

  // 1. 檐下悬挂金黄宝葫芦串 (CornGold)
  for (const hx of [1.6, 2.0, 2.4]) {
    const gourd = new THREE.Group();
    addCyl(gourd, 0.01, 0.01, 0.45, 4, 'WoodLight', [hx, 2.40, 3.60]);
    addCyl(gourd, 0.07, 0.07, 0.12, 8, 'CornGold', [hx, 2.15, 3.60]);
    addCyl(gourd, 0.10, 0.10, 0.16, 8, 'CornGold', [hx, 2.02, 3.60]);
    decors.add(gourd);
  }

  // 2. 窗下青砖小花台与粗陶瓦罐盆栽
  const planter = new THREE.Group();
  planter.position.set(-2.16, 0.20, 3.75);
  addBox(planter, 1.45, 0.35, 0.42, 'BrickBase', [0, 0.175, 0]);
  // 两个陶罐花盆
  for (const px of [-0.4, 0.4]) {
    addCyl(planter, 0.14, 0.10, 0.22, 8, 'ClayPot', [px, 0.46, 0]);
    // 盆栽绿叶与迎春花
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI * 2;
      addUnifiedPetal(planter, [px, 0.58, 0], a, 0.16, 0.10, 'PlantLeaf', { pitch: 0.3 });
    }
    addCone(planter, 0.08, 0.12, 5, 'PlantFlowerYellow', [px, 0.62, 0]);
  }
  decors.add(planter);

  room.add(decors);
  return room;
}

// 5. 院落外围矮墙逻辑 (单体预览有独立矮围墙，1

/* 单体预览时的平原泥坯灰瓦矮院墙 (8x8 四周围合 */
function addStandaloneRammedEarthYardFence(group) {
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

    // 1. 青砖下碱 (Y: 0.10 ~ 0.35)
    addBox(fence, isX ? len : thick, 0.25, isX ? thick : len, 'BrickBase', [b.p[0], 0.225, b.p[1]]);
    // 2. 黄土泥坯夯土墙身 (Y: 0.35 ~ 1.
    addBox(fence, isX ? len : thick * 0.90, 1.00, isX ? thick * 0.90 : len, 'MudPlaster', [b.p[0], 0.85, b.p[1]]);
    // 3. 小青灰瓦人字压顶 (Y: 1.35 ~ 1.
    addBox(fence, isX ? len : thick + 0.08, 0.10, isX ? thick + 0.08 : len, 'TileRoof', [b.p[0], 1.40, b.p[1]]);
    // 4. 正脊 (Y: 1.45 ~ 1.50)
    addBox(fence, isX ? len : thick * 0.55, 0.06, isX ? thick * 0.55 : len, 'TileRidge', [b.p[0], 1.48, b.p[1]]);
  }

  // 四角青砖方形望柱
  const corners = [[-3.85, -3.85], [3.85, -3.85], [-3.85, 3.85], [3.85, 3.85]];
  for (const [cx, cz] of corners) {
    addBox(fence, 0.38, 1.45, 0.38, 'BrickBase', [cx, 0.825, cz]);
    addCone(fence, 0.16, 0.25, 4, 'TileRidge', [cx, 1.55 + 0.12, cz]);
  }

  group.add(fence);
  return fence;
}

/* 16x16 智能合并外围连续黄土泥坯灰瓦矮院墙 ( */
function createMergedRammedEarthPerimeterWall(yardSlots, gaps = []) {
  const wallGroup = new THREE.Group();
  wallGroup.name = 'merged_perimeter_wall';

  const yardSet = new Set(yardSlots);
  const gapSet = new Set(gaps);
  const capY = 1.40;

  function addWallPart(sizeX, sizeZ, pos) {
    const isX = sizeX >= sizeZ;
    addBox(wallGroup, sizeX, 0.25, sizeZ, 'BrickBase', [pos[0], 0.225, pos[2]]);
    addBox(wallGroup, isX ? sizeX : sizeX * 0.88, 1.00, isX ? sizeZ * 0.88 : sizeZ, 'MudPlaster', [pos[0], 0.85, pos[2]]);
    addBox(wallGroup, isX ? sizeX + 0.12 : sizeX + 0.18, 0.10, isX ? sizeZ + 0.18 : sizeZ + 0.12, 'TileRoof', [pos[0], capY, pos[2]]);
    addBox(wallGroup, isX ? sizeX + 0.12 : sizeX * 0.6, 0.06, isX ? sizeZ * 0.6 : sizeZ + 0.12, 'TileRidge', [pos[0], capY + 0.06, pos[2]]);
  }

  function addCornerPillar(cx, cz) {
    addBox(wallGroup, 0.38, 1.45, 0.38, 'BrickBase', [cx, 0.825, cz]);
    addCone(wallGroup, 0.18, 0.26, 4, 'TileRidge', [cx, 1.55 + 0.13, cz], [0, Math.PI / 4, 0]);
  }

  const CORNERS = { TL: [-7.85, -7.85], TR: [7.85, -7.85], BL: [-7.85, 7.85], BR: [7.85, 7.85] };
  for (const s of yardSlots) {
    if (CORNERS[s]) addCornerPillar(...CORNERS[s]);
  }

  // 北外沿
  const nTL = yardSet.has('TL'), nTR = yardSet.has('TR');
  if (nTL && nTR) {
    if (gapSet.has('wall_north')) {
      addWallPart(6.65, 0.28, [-4.525, 0, -7.85]);
      addWallPart(6.65, 0.28, [4.525, 0, -7.85]);
      addCornerPillar(-1.2, -7.85); addCornerPillar(1.2, -7.85);
      addBox(wallGroup, 2.4, 0.12, 0.38, 'Stone', [0, 0.06, -7.85]);
    } else {
      addWallPart(15.7, 0.28, [0, 0, -7.85]);
    }
  } else if (nTL) {
    addWallPart(7.85, 0.28, [-3.925, 0, -7.85]);
    addCornerPillar(0, -7.85);
  } else if (nTR) {
    addWallPart(7.85, 0.28, [3.925, 0, -7.85]);
    addCornerPillar(0, -7.85);
  }

  // 南外沿
  const sBL = yardSet.has('BL'), sBR = yardSet.has('BR');
  if (sBL && sBR) {
    if (gapSet.has('wall_south')) {
      addWallPart(6.65, 0.28, [-4.525, 0, 7.85]);
      addWallPart(6.65, 0.28, [4.525, 0, 7.85]);
      addCornerPillar(-1.2, 7.85); addCornerPillar(1.2, 7.85);
      addBox(wallGroup, 2.4, 0.12, 0.38, 'Stone', [0, 0.06, 7.85]);
    } else {
      addWallPart(15.7, 0.28, [0, 0, 7.85]);
    }
  } else if (sBL) {
    addWallPart(7.85, 0.28, [-3.925, 0, 7.85]);
    addCornerPillar(0, 7.85);
  } else if (sBR) {
    addWallPart(7.85, 0.28, [3.925, 0, 7.85]);
    addCornerPillar(0, 7.85);
  }

  // 西外沿
  const wTL = yardSet.has('TL'), wBL = yardSet.has('BL');
  if (wTL && wBL) {
    if (gapSet.has('wall_west')) {
      addWallPart(0.28, 6.65, [-7.85, 0, -4.525]);
      addWallPart(0.28, 6.65, [-7.85, 0, 4.525]);
      addCornerPillar(-7.85, -1.2); addCornerPillar(-7.85, 1.2);
      addBox(wallGroup, 0.38, 0.12, 2.4, 'Stone', [-7.85, 0.06, 0]);
    } else {
      addWallPart(0.28, 15.7, [-7.85, 0, 0]);
    }
  } else if (wTL) {
    addWallPart(0.28, 7.85, [-7.85, 0, -3.925]);
    addCornerPillar(-7.85, 0);
  } else if (wBL) {
    addWallPart(0.28, 7.85, [-7.85, 0, 3.925]);
    addCornerPillar(-7.85, 0);
  }

  // 东外沿
  const eTR = yardSet.has('TR'), eBR = yardSet.has('BR');
  if (eTR && eBR) {
    if (gapSet.has('wall_east')) {
      addWallPart(0.28, 6.65, [7.85, 0, -4.525]);
      addWallPart(0.28, 6.65, [7.85, 0, 4.525]);
      addCornerPillar(7.85, -1.2); addCornerPillar(7.85, 1.2);
      addBox(wallGroup, 0.38, 0.12, 2.4, 'Stone', [7.85, 0.06, 0]);
    } else {
      addWallPart(0.28, 15.7, [7.85, 0, 0]);
    }
  } else if (eTR) {
    addWallPart(0.28, 7.85, [7.85, 0, -3.925]);
    addCornerPillar(7.85, 0);
  } else if (eBR) {
    addWallPart(0.28, 7.85, [7.85, 0, 3.925]);
    addCornerPillar(7.85, 0);
  }

  return wallGroup;
}

// 6. 13 种平原农耕与生活院单位

function createBaseYardGroup(id) {
  const yard = new THREE.Group();
  yard.name = id;
  // 黄土夯实地坪 (8.0 × 0.10 × 8.0,
  addBox(yard, 8.0, 0.10, 8.0, 'LoessGround', [0, 0.05, 0]);
  // 单体自带独立泥坯灰瓦矮围墙
  addStandaloneRammedEarthYardFence(yard);
  return yard;
}

/* 1. 木材架 (yard_1_woodrack) */
function buildYardWoodrack() {
  const yard = createBaseYardGroup('house_1005_yard_1_woodrack');
  const rack = new THREE.Group();
  rack.position.set(-0.8, 0.10, -0.6);

  // 双排人字支撑大原木柴架
  const postH = 1.95;
  for (const x of [-1.8, 0, 1.8]) {
    addBox(rack, 0.14, postH, 0.14, 'WoodTimber', [x, postH / 2, -1.0]);
    addBox(rack, 0.14, postH, 0.14, 'WoodTimber', [x, postH / 2, 1.0]);
    // 顶部斜拉防雨披顶板
    addBox(rack, 0.14, 0.06, 2.3, 'WoodPlank', [x, postH + 0.03, 0]);
  }
  // 顶部斜防雨披檐
  addBox(rack, 4.0, 0.06, 2.4, 'WoodPlank', [0, postH + 0.10, 0], [0.12, 0, 0]);

  // 分层堆放原木与劈柴
  for (let l = 0; l < 4; l++) {
    const y = 0.15 + l * 0.32;
    for (let x = -1.5; x <= 1.5; x += 0.38) {
      addCyl(rack, 0.14, 0.14, 1.85, 7, 'WoodPlank', [x, y, 0], [Math.PI / 2, 0, 0]);
    }
  }

  // 砧木砧台插铁斧与双人手锯
  const chopping = new THREE.Group();
  chopping.position.set(1.8, 0.10, 1.6);
  addCyl(chopping, 0.36, 0.40, 0.55, 10, 'WoodDark', [0, 0.275, 0]); // 树桩砧木
  // 铁斧
  addBox(chopping, 0.04, 0.65, 0.06, 'WoodLight', [0, 0.65, 0], [0, 0, 0.35]); // 斧柄
  addBox(chopping, 0.05, 0.18, 0.22, 'IronDark', [0.15, 0.62, 0]); // 斧刃
  // 散落劈柴
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addCyl(chopping, 0.06, 0.06, 0.45, 5, 'WoodPlank', [Math.cos(a) * 0.7, 0.05, Math.sin(a) * 0.7], [Math.PI / 2, a, 0]);
  }
  yard.add(chopping);
  yard.add(rack);
  return yard;
}

/* 2. 晾晒架 (yard_1_dryingrack */
function buildYardDryingrack() {
  const yard = createBaseYardGroup('house_1005_yard_1_dryingrack');
  const drying = new THREE.Group();

  // 双跨高木晾晒排架 (宽 4.4m, 高 2.3m)
  for (const x of [-2.0, 0, 2.0]) {
    addCyl(drying, 0.08, 0.09, 2.25, 8, 'WoodTimber', [x, 0.10 + 1.125, -1.2]);
  }
  // 横向晾架木杆 (多层)
  for (const y of [1.2, 1.7, 2.2]) {
    addCyl(drying, 0.05, 0.05, 4.4, 6, 'WoodLight', [0, 0.10 + y, -1.2], [0, 0, Math.PI / 2]);
  }

  // 3 只竹篾大晒簟 (圆盘晒箕，盛放红椒、玉米片、地
  const trays = [
    { p: [-1.4, 0.10 + 1.25, -1.2], mat: 'ChiliRed' },
    { p: [0.0, 0.10 + 1.75, -1.2], mat: 'CornGold' },
    { p: [1.4, 0.10 + 1.25, -1.2], mat: 'StrawYellow' },
  ];
  for (const tr of trays) {
    const tGroup = new THREE.Group();
    tGroup.position.set(...tr.p);
    addCyl(tGroup, 0.52, 0.52, 0.05, 12, 'WoodLight', [0, 0, 0]);
    addCyl(tGroup, 0.48, 0.48, 0.04, 12, tr.mat, [0, 0.03, 0]);
    drying.add(tGroup);
  }

  // 地面大竹篾晒席 (摊晒金黄麦粒)
  const mat = new THREE.Group();
  mat.position.set(0, 0.105, 1.4);
  addBox(mat, 3.8, 0.02, 2.6, 'StrawYellow', [0, 0, 0]);
  addBox(mat, 3.6, 0.03, 2.4, 'CornGold', [0, 0.01, 0]); // 金麦粒

  // 谷耙、扬谷木锨、盛麦柳条筐
  addBox(mat, 0.65, 0.08, 0.12, 'WoodPlank', [0.8, 0.08, 0.2]); // 谷耙头
  addCyl(mat, 0.02, 0.02, 1.6, 4, 'WoodLight', [0.8, 0.25, -0.6], [0.3, 0, 0]); // 谷耙柄
  addCyl(mat, 0.36, 0.32, 0.38, 8, 'WoodLight', [-1.2, 0.20, 0.5]); // 谷筐

  // 靠立木梯
  const ladder = new THREE.Group();
  ladder.position.set(-2.0, 0.10, -0.6);
  ladder.rotation.x = 0.35;
  addCyl(ladder, 0.035, 0.035, 2.4, 4, 'WoodDark', [-0.25, 1.15, 0]);
  addCyl(ladder, 0.035, 0.035, 2.4, 4, 'WoodDark', [0.25, 1.15, 0]);
  for (let r = 0.3; r <= 2.1; r += 0.3) {
    addCyl(ladder, 0.02, 0.02, 0.5, 4, 'WoodLight', [0, r, 0], [0, 0, Math.PI / 2]);
  }
  drying.add(ladder);

  yard.add(drying);
  yard.add(mat);
  return yard;
}

/* 3. 牲畜棚A·瓦顶耕牛棚/驴棚 (yard_1_ */
function buildYardLivestockCattle() {
  const yard = createBaseYardGroup('house_1005_yard_1_livestock_cattle');
  const shed = new THREE.Group();

  // 四立柱木构单坡泥灰瓦棚
  const coords = [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.2], [1.8, 1.2]];
  for (const [cx, cz] of coords) {
    const isBack = cz < 0;
    const h = isBack ? 2.6 : 2.0;
    addBox(shed, 0.32, 0.06, 0.32, 'StoneDark', [cx, 0.13, cz]); // 柱础
    addCyl(shed, 0.14, 0.14, h, 8, 'WoodTimber', [cx, 0.16 + h / 2, cz]);
  }

  // 单坡泥灰瓦顶 (后高前低)
  const roof = new THREE.Group();
  roof.position.set(0, 0.16 + 2.3, -0.3);
  roof.rotation.x = -0.16;
  addBox(roof, 4.4, 0.12, 3.6, 'WoodDark', [0, 0, 0]);
  addBox(roof, 4.5, 0.22, 3.7, 'TileRoof', [0, 0.15, 0]);
  addBox(roof, 4.6, 0.08, 3.8, 'TileRidge', [0, 0.28, 0]);
  shed.add(roof);

  // 地面垫干麦草 (消除浮空，贴合地面)
  addBox(shed, 3.8, 0.04, 3.2, 'StrawYellow', [0, 0.12, -0.3]);

  // 整木双联长木食槽
  addBox(shed, 3.2, 0.45, 0.55, 'WoodDark', [0, 0.325, -1.4]);
  addBox(shed, 2.9, 0.20, 0.35, 'StrawYellow', [0, 0.40, -1.4]); // 食槽内麦秸草料

  // 悬挂干草排架
  addBox(shed, 3.0, 0.50, 0.18, 'WoodLight', [0, 1.35, -1.7]);
  addBox(shed, 2.8, 0.40, 0.12, 'StrawYellow', [0, 1.35, -1.7]);

  // 青石深水槽与系缰柱
  addBox(shed, 1.1, 0.38, 0.55, 'StoneDark', [1.8, 0.29, 0]);
  addBox(shed, 0.9, 0.10, 0.38, 'Water', [1.8, 0.38, 0]);
  addCyl(shed, 0.10, 0.10, 0.95, 6, 'WoodTimber', [-1.8, 0.575, 0]); // 系缰木桩

  yard.add(shed);
  return yard;
}

/* 4. 牲畜棚B·土围木栅羊圈 (yard_1_li */
function buildYardLivestockSheep() {
  const yard = createBaseYardGroup('house_1005_yard_1_livestock_sheep');
  const pen = new THREE.Group();

  // 泥土矮墙围圈 (高 0.85m)
  addBox(pen, 5.2, 0.85, 0.32, 'MudPlaster', [0, 0.10 + 0.425, -2.4]);
  addBox(pen, 0.32, 0.85, 4.6, 'MudPlaster', [-2.6, 0.10 + 0.425, 0]);
  addBox(pen, 0.32, 0.85, 4.6, 'MudPlaster', [2.6, 0.10 + 0.425, 0]);

  // 前部木栅栏门
  addBox(pen, 2.0, 0.75, 0.12, 'WoodPlank', [-1.5, 0.10 + 0.375, 2.3]);
  addBox(pen, 2.0, 0.75, 0.12, 'WoodPlank', [1.5, 0.10 + 0.375, 2.3]);
  addCyl(pen, 0.08, 0.08, 1.15, 6, 'WoodDark', [-0.4, 0.10 + 0.575, 2.3]);
  addCyl(pen, 0.08, 0.08, 1.15, 6, 'WoodDark', [0.4, 0.10 + 0.575, 2.3]);

  // 后隅避雨干草人字草棚
  const shelter = new THREE.Group();
  shelter.position.set(-1.0, 0.10, -1.2);
  addBox(shelter, 3.2, 0.08, 2.2, 'StrawYellow', [0, 1.70, 0], [0.25, 0, 0]);
  addCyl(shelter, 0.08, 0.08, 1.6, 6, 'WoodTimber', [-1.4, 0.8, -0.9]);
  addCyl(shelter, 0.08, 0.08, 1.6, 6, 'WoodTimber', [1.4, 0.8, -0.9]);
  pen.add(shelter);

  // 圈内地面干麦草与长木食槽
  addBox(pen, 4.8, 0.04, 4.2, 'StrawYellow', [0, 0.12, 0]);
  addBox(pen, 2.4, 0.32, 0.42, 'WoodPlank', [0, 0.26, -1.8]);
  addBox(pen, 2.2, 0.12, 0.30, 'StrawYellow', [0, 0.32, -1.8]);

  // 麦秸草垛一小捆
  addCyl(pen, 0.45, 0.52, 0.85, 8, 'StrawYellow', [1.6, 0.10 + 0.425, -1.2]);

  yard.add(pen);
  return yard;
}

/* 5. 牲畜棚C·青砖猪圈/草料圈 (yard_1_ */
function buildYardLivestockPig() {
  const yard = createBaseYardGroup('house_1005_yard_1_livestock_pig');
  const pen = new THREE.Group();

  // 青砖青石围栏 (高 0.95m)
  addBox(pen, 5.4, 0.95, 0.35, 'BrickBase', [0, 0.10 + 0.475, -2.4]);
  addBox(pen, 0.35, 0.95, 4.8, 'BrickBase', [-2.6, 0.10 + 0.475, 0]);
  addBox(pen, 0.35, 0.95, 4.8, 'BrickBase', [2.6, 0.10 + 0.475, 0]);
  addBox(pen, 2.1, 0.95, 0.35, 'BrickBase', [-1.55, 0.10 + 0.475, 2.4]);
  addBox(pen, 2.1, 0.95, 0.35, 'BrickBase', [1.55, 0.10 + 0.475, 2.4]);

  // 后侧单坡青瓦避雨小棚 (四立柱落地，消除浮空)
  const roof = new THREE.Group();
  roof.position.set(0, 0.10 + 1.85, -1.3);
  roof.rotation.x = -0.22;
  addBox(roof, 4.8, 0.14, 2.4, 'TileRoof', [0, 0, 0]);
  pen.add(roof);

  for (const px of [-2.2, 2.2]) {
    addCyl(pen, 0.09, 0.09, 1.85, 6, 'WoodTimber', [px, 0.10 + 0.925, -0.2]);
  }

  // 凹洼泥水凹坑与棚下麦秸床
  addBox(pen, 3.2, 0.03, 2.2, 'MudGround', [0.6, 0.115, 0.8]);
  addBox(pen, 4.6, 0.05, 1.8, 'StrawYellow', [0, 0.125, -1.3]);

  // 双孔青石深食槽 (整石开凿)
  const trough = new THREE.Group();
  trough.position.set(-1.2, 0.10, -0.2);
  addBox(trough, 1.6, 0.42, 0.65, 'StoneDark', [0, 0.21, 0]);
  addBox(trough, 0.65, 0.15, 0.45, 'InteriorVoid', [-0.4, 0.30, 0]);
  addBox(trough, 0.65, 0.15, 0.45, 'InteriorVoid', [0.4, 0.30, 0]);
  pen.add(trough);

  // 铁草叉靠墙
  const fork = new THREE.Group();
  fork.position.set(2.4, 0.10 + 0.8, 1.5);
  fork.rotation.z = -0.25;
  addCyl(fork, 0.02, 0.02, 1.5, 4, 'WoodLight', [0, 0, 0]);
  addBox(fork, 0.24, 0.26, 0.03, 'IronDark', [0, 0.65, 0]);
  pen.add(fork);

  yard.add(pen);
  return yard;
}

/* 6. 菜圃·白菜大葱畦 (yard_1_veggi */
function buildYardVeggieCabbage() {
  const yard = createBaseYardGroup('house_1005_yard_1_veggie_cabbage');
  const garden = new THREE.Group();

  // 3 条深翻黄土高垄 (垄沟深0.15m)
  const ridges = [-1.8, 0, 1.8];
  for (const rx of ridges) {
    addBox(garden, 1.1, 0.16, 5.6, 'LoessGround', [rx, 0.18, 0]);
  }

  // 垄1与垄2：舒展包心大白菜 (两层低模花瓣片叶包裹
  for (const rx of [-1.8, 0]) {
    for (let z = -2.2; z <= 2.2; z += 0.85) {
      const cabbage = new THREE.Group();
      cabbage.position.set(rx, 0.26, z);
      // 外层舒展大绿叶 (使用 unified petal
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        addUnifiedPetal(cabbage, [0, 0, 0], a, 0.28, 0.22, 'VeggieGreen', { pitch: 0.15, cup: 0.5 });
      }
      // 内层嫩绿菜心
      addCyl(cabbage, 0.16, 0.14, 0.24, 7, 'VeggieWhite', [0, 0.12, 0]);
      garden.add(cabbage);
    }
  }

  // 垄3：高杆大葱 (挺拔直立，翠绿葱叶与白葱段)
  for (let z = -2.4; z <= 2.4; z += 0.42) {
    const scallion = new THREE.Group();
    scallion.position.set(1.8, 0.26, z);
    addCyl(scallion, 0.03, 0.03, 0.22, 5, 'VeggieWhite', [0, 0.11, 0]); // 葱白
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2 + 0.3;
      addUnifiedPetal(scallion, [0, 0.22, 0], a, 0.35, 0.08, 'VeggieGreen', { pitch: 0.75, cup: 0.2 });
    }
    garden.add(scallion);
  }

  // 挑水双木桶与竹扁担
  const buckets = new THREE.Group();
  buckets.position.set(-1.0, 0.10, 2.2);
  addCyl(buckets, 0.22, 0.18, 0.38, 8, 'WoodPlank', [-0.55, 0.19, 0]);
  addCyl(buckets, 0.22, 0.18, 0.38, 8, 'WoodPlank', [0.55, 0.19, 0]);
  addCyl(buckets, 0.025, 0.025, 1.5, 4, 'WoodLight', [0, 0.48, 0], [0, 0, Math.PI / 2]); // 扁担
  garden.add(buckets);

  yard.add(garden);
  return yard;
}

/* 7. 菜圃·瓜豆搭架畦 (yard_1_veggi */
function buildYardVeggieTrellis() {
  const yard = createBaseYardGroup('house_1005_yard_1_veggie_trellis');
  const trellis = new THREE.Group();

  // 4 组交叉人字原木瓜架 (总长 4.8m, 高 2
  const xPosts = [-1.8, -0.6, 0.6, 1.8];
  for (const x of xPosts) {
    addCyl(trellis, 0.04, 0.04, 2.3, 4, 'WoodLight', [x, 0.10 + 1.0, -0.55], [-0.35, 0, 0]);
    addCyl(trellis, 0.04, 0.04, 2.3, 4, 'WoodLight', [x, 0.10 + 1.0, 0.55], [0.35, 0, 0]);
  }
  // 顶端纵向竹竿与侧腰横拉竿
  addCyl(trellis, 0.035, 0.035, 4.4, 4, 'WoodLight', [0, 0.10 + 1.95, 0], [0, 0, Math.PI / 2]);
  addCyl(trellis, 0.03, 0.03, 4.4, 4, 'WoodLight', [0, 0.10 + 1.15, -0.42], [0, 0, Math.PI / 2]);
  addCyl(trellis, 0.03, 0.03, 4.4, 4, 'WoodLight', [0, 0.10 + 1.15, 0.42], [0, 0, Math.PI / 2]);

  // 攀爬绿叶与垂挂长豆角、嫩黄瓜
  for (let x = -1.8; x <= 1.8; x += 0.35) {
    // 藤蔓叶片 (unified petal)
    for (let y = 0.6; y <= 1.8; y += 0.4) {
      addUnifiedPetal(trellis, [x, 0.10 + y, -0.3], (x + y) * 2, 0.22, 0.14, 'PlantLeaf', { pitch: 0.3 });
      addUnifiedPetal(trellis, [x + 0.1, 0.10 + y, 0.3], (x - y) * 2, 0.22, 0.14, 'PlantLeaf', { pitch: 0.3 });
    }
    // 垂挂细长豆角与小黄瓜
    addCyl(trellis, 0.02, 0.015, 0.42, 4, 'VeggieGreen', [x, 0.10 + 1.1, -0.2]);
    addCyl(trellis, 0.035, 0.03, 0.35, 5, 'PlantLeaf', [x + 0.18, 0.10 + 0.95, 0.18]);
  }

  // 菜畦垄台
  addBox(trellis, 4.6, 0.14, 1.8, 'LoessGround', [0, 0.17, 0]);

  // 园间除草小木凳与小铁锄
  addBox(trellis, 0.55, 0.22, 0.25, 'WoodPlank', [1.8, 0.21, 1.8]);
  addCyl(trellis, 0.02, 0.02, 0.75, 4, 'WoodLight', [1.2, 0.35, 1.8], [0.3, 0, 0.3]);
  addBox(trellis, 0.12, 0.14, 0.02, 'IronDark', [1.4, 0.18, 1.6]);

  yard.add(trellis);
  return yard;
}

/* 8. 菜圃·香蒜红白萝卜畦 (yard_1_veg */
function buildYardVeggieGarlic() {
  const yard = createBaseYardGroup('house_1005_yard_1_veggie_garlic');
  const garden = new THREE.Group();

  // 4 条规整小菜垄
  const ridges = [-1.9, -0.65, 0.65, 1.9];
  for (const rx of ridges) {
    addBox(garden, 0.95, 0.14, 5.6, 'LoessGround', [rx, 0.17, 0]);
  }

  // 垄1、垄2：密集小蒜苗
  for (const rx of [-1.9, -0.65]) {
    for (let z = -2.4; z <= 2.4; z += 0.38) {
      for (const ox of [-0.2, 0.2]) {
        addUnifiedPetal(garden, [rx + ox, 0.24, z], z * 3, 0.24, 0.07, 'PlantLeaf', { pitch: 0.65 });
      }
    }
  }

  // 垄3：白萝卜 (露出肥大白萝卜头与羽状翠绿萝卜缨)
  for (let z = -2.2; z <= 2.2; z += 0.65) {
    const rad = new THREE.Group();
    rad.position.set(0.65, 0.24, z);
    addCyl(rad, 0.10, 0.08, 0.16, 7, 'VeggieWhite', [0, 0.08, 0]); // 露头白萝卜
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addUnifiedPetal(rad, [0, 0.16, 0], a, 0.26, 0.12, 'VeggieGreen', { pitch: 0.45 });
    }
    garden.add(rad);
  }

  // 垄4：水红萝卜 (露出红头)
  for (let z = -2.2; z <= 2.2; z += 0.65) {
    const rad = new THREE.Group();
    rad.position.set(1.9, 0.24, z);
    addCyl(rad, 0.09, 0.07, 0.14, 7, 'ChiliRed', [0, 0.07, 0]); // 红萝卜
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addUnifiedPetal(rad, [0, 0.14, 0], a, 0.24, 0.10, 'VeggieGreen', { pitch: 0.45 });
    }
    garden.add(rad);
  }

  // 小铁铲与柳编菜篮
  addBox(garden, 0.45, 0.25, 0.35, 'StrawYellow', [0, 0.225, 2.2]);

  yard.add(garden);
  return yard;
}

/* 9. 花园·牡丹月季花坛 (yard_1_flow */
function buildYardFlowerPeony() {
  const yard = createBaseYardGroup('house_1005_yard_1_flower_peony');
  const garden = new THREE.Group();

  // 牡丹花坛月季青砖高台花坛 (直径 4.6m, 高
  addBox(garden, 4.6, 0.45, 3.6, 'BrickBase', [0, 0.10 + 0.225, -0.6]);
  addBox(garden, 4.3, 0.10, 3.3, 'LoessGround', [0, 0.10 + 0.45, -0.6]); // 坛内土壤

  // 牡丹花株群 (粉、红、白重瓣花冠，严格采用 uni
  const flowerSpots = [
    { p: [-1.4, -1.2], c: 'PlantFlowerRed' },
    { p: [-0.5, -1.5], c: 'PlantFlowerPink' },
    { p: [0.6, -1.2], c: 'PlantFlowerWhite' },
    { p: [1.4, -1.4], c: 'PlantFlowerPink' },
    { p: [-1.1, -0.2], c: 'PlantFlowerPink' },
    { p: [0.0, -0.4], c: 'PlantFlowerRed' },
    { p: [1.2, -0.2], c: 'PlantFlowerWhite' },
  ];

  for (const fs of flowerSpots) {
    const bush = new THREE.Group();
    bush.position.set(fs.p[0], 0.10 + 0.50, fs.p[1]);

    // 深绿叶簇
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addUnifiedPetal(bush, [0, 0.05, 0], a, 0.32, 0.18, 'PlantLeaf', { pitch: 0.25, cup: 0.4 });
    }
    // 盛开重瓣牡丹花冠 (双层花瓣 + 金黄花蕊)
    // 外层 6 瓣
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addUnifiedPetal(bush, [0, 0.20, 0], a, 0.26, 0.18, fs.c, { pitch: 0.35, cup: 0.45 });
    }
    // 内层 5 瓣
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      addUnifiedPetal(bush, [0, 0.24, 0], a, 0.18, 0.12, fs.c, { pitch: 0.55, cup: 0.5 });
    }
    // 金黄花蕊
    addBox(bush, 0.08, 0.08, 0.08, 'FlowerCenter', [0, 0.28, 0]);
    garden.add(bush);
  }

  // 青石条凳与青石圆凳
  const bench = new THREE.Group();
  bench.position.set(0, 0.10, 2.0);
  addBox(bench, 2.4, 0.10, 0.55, 'Stone', [0, 0.35, 0]);
  addBox(bench, 0.35, 0.30, 0.45, 'StoneDark', [-0.85, 0.15, 0]);
  addBox(bench, 0.35, 0.30, 0.45, 'StoneDark', [0.85, 0.15, 0]);
  garden.add(bench);

  yard.add(garden);
  return yard;
}

/* 10. 花园·乡野杂花菊圃 (yard_1_flo */
function buildYardFlowerWild() {
  const yard = createBaseYardGroup('house_1005_yard_1_flower_wild');
  const garden = new THREE.Group();

  // 乱石质朴石圈花圃
  const stones = [
    [-2.2, -1.8], [-1.0, -2.4], [0.8, -2.3], [2.1, -1.7],
    [-2.4, 0.2], [2.4, 0.1],
    [-1.8, 1.8], [-0.4, 2.2], [1.2, 2.0], [2.1, 1.6],
  ];
  for (const [sx, sz] of stones) {
    addBox(garden, 0.65, 0.32, 0.55, 'StoneDark', [sx, 0.10 + 0.16, sz], [0, (sx + sz), 0]);
  }

  // 金秋野菊花丛 (金黄)
  for (let i = 0; i < 9; i++) {
    const rx = ((i % 3) - 1) * 1.2 + (Math.sin(i) * 0.3);
    const rz = (Math.floor(i / 3) - 1) * 1.2 + (Math.cos(i) * 0.3);
    const flower = new THREE.Group();
    flower.position.set(rx, 0.10, rz);
    addCyl(flower, 0.02, 0.02, 0.45, 4, 'PlantLeaf', [0, 0.225, 0]);
    // 5 瓣小野菊 (unified petal)
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2;
      addUnifiedPetal(flower, [0, 0.45, 0], a, 0.18, 0.10, 'PlantFlowerYellow', { pitch: 0.3, cup: 0.35 });
    }
    addBox(flower, 0.06, 0.06, 0.06, 'FlowerCenter', [0, 0.48, 0]);
    garden.add(flower);
  }

  // 粗陶大花缸与两座平整树桩圆凳
  addCyl(garden, 0.38, 0.32, 0.65, 10, 'ClayPot', [-1.8, 0.10 + 0.325, 1.2]);
  addCyl(garden, 0.28, 0.30, 0.45, 8, 'WoodDark', [1.6, 0.10 + 0.225, 1.2]);
  addCyl(garden, 0.28, 0.30, 0.45, 8, 'WoodDark', [1.8, 0.10 + 0.225, -1.0]);

  yard.add(garden);
  return yard;
}

/* 11. 染缸和晾晒的布匹 (yard_1_dyev */
function buildYardDyevat() {
  const yard = createBaseYardGroup('house_1005_yard_1_dyevat');
  const dye = new THREE.Group();

  // 高耸原木晾布大高架 (高达 3.2m, 跨度 4.
  for (const x of [-2.0, 0, 2.0]) {
    addCyl(dye, 0.10, 0.11, 3.2, 8, 'WoodTimber', [x, 0.10 + 1.6, -1.0]);
  }
  // 顶端横梁
  addCyl(dye, 0.08, 0.08, 4.4, 6, 'WoodDark', [0, 0.10 + 3.15, -1.0], [0, 0, Math.PI / 2]);

  // 飘然垂挂的长幅老粗布：蓝印花布 (DyeIndig
  const fabrics = [
    { x: -1.3, mat: 'DyeIndigo', len: 2.2 },
    { x: 0.0, mat: 'DyeWhite', len: 2.5 },
    { x: 1.3, mat: 'DyeRed', len: 2.1 },
  ];
  for (const f of fabrics) {
    const cloth = new THREE.Group();
    cloth.position.set(f.x, 0.10 + 3.10 - f.len / 2, -1.0);
    // 垂挂双面布匹微带褶皱波折
    addBox(cloth, 0.85, f.len, 0.04, f.mat, [0, 0, 0]);
    addBox(cloth, 0.82, f.len * 0.4, 0.05, f.mat, [0, -f.len * 0.25, 0.02]);
    dye.add(cloth);
  }

  // 地面 3 只敞口大深陶染缸 (靛蓝、赭红、土黄)
  const vats = [
    { p: [-1.4, 1.2], liq: 'DyeLiquid' },
    { p: [0.0, 1.3], liq: 'DyeRed' },
    { p: [1.4, 1.2], liq: 'PlantFlowerYellow' },
  ];
  for (const v of vats) {
    const pot = new THREE.Group();
    pot.position.set(v.p[0], 0.10, v.p[1]);
    addCyl(pot, 0.52, 0.42, 0.85, 12, 'ClayPot', [0, 0.425, 0]); // 陶缸
    addCyl(pot, 0.48, 0.48, 0.08, 12, v.liq, [0, 0.78, 0]); // 染液
    // 缸沿搭垂浸泡布条
    addBox(pot, 0.24, 0.42, 0.06, 'DyeWhite', [0.38, 0.65, 0], [0, 0, 0.35]);
    // 搅拌木耙
    addCyl(pot, 0.025, 0.025, 1.3, 4, 'WoodLight', [-0.2, 0.85, 0], [0.3, 0, 0.3]);
    dye.add(pot);
  }

  // 调色小木桌与染料竹篓
  addBox(dye, 0.95, 0.45, 0.55, 'WoodPlank', [-2.2, 0.10 + 0.225, 1.2]);
  addCyl(dye, 0.28, 0.24, 0.38, 8, 'StrawYellow', [2.2, 0.10 + 0.19, 1.2]);

  yard.add(dye);
  return yard;
}

/* 12. 石磨 (yard_1_mill) */
function buildYardMill() {
  const yard = createBaseYardGroup('house_1005_yard_1_mill');
  const mill = new THREE.Group();
  mill.position.set(0, 0.10, 0);

  // 1. 厚重圆形青砖青石磨台基座 (直径 2.4m,
  addCyl(mill, 1.20, 1.25, 0.65, 16, 'BrickBase', [0, 0.325, 0]);
  // 磨台顶面青石护边
  addCyl(mill, 1.28, 1.28, 0.08, 16, 'StoneDark', [0, 0.69, 0]);

  // 2. 传统青石下磨扇 (固定) 与上磨扇 (转盘，
  addCyl(mill, 0.90, 0.90, 0.22, 16, 'Stone', [0, 0.84, 0]); // 下磨盘
  addCyl(mill, 0.82, 0.82, 0.24, 16, 'Stone', [0, 1.07, 0]); // 上磨盘
  // 铁磨脐中心轴
  addCyl(mill, 0.06, 0.06, 0.40, 8, 'IronDark', [0, 1.15, 0]);
  // 上磨扇进麦孔
  addBox(mill, 0.18, 0.20, 0.18, 'InteriorVoid', [0.25, 1.12, 0]);

  // 3. 原木长推杆磨杠 (长 3.4m，套接上磨盘供
  const bar = new THREE.Group();
  bar.position.set(0, 1.15, 0);
  addBox(bar, 3.4, 0.10, 0.12, 'WoodTimber', [0, 0, 0]);
  // 丁字形推手与吊索横木
  addBox(bar, 0.10, 0.45, 0.10, 'WoodTimber', [-1.5, -0.20, 0]);
  addBox(bar, 0.10, 0.45, 0.10, 'WoodTimber', [1.5, -0.20, 0]);
  mill.add(bar);

  // 4. 接面粗陶大盆、扫面炊帚与盛麦麻袋
  addCyl(mill, 0.42, 0.32, 0.35, 10, 'ClayPot', [-1.4, 0.175, 1.2]); // 接面陶盆
  addCyl(mill, 0.38, 0.38, 0.05, 10, 'WindowPaper', [-1.4, 0.30, 1.2]); // 盆内白面粉

  // 粮麻袋两袋
  for (const bx of [1.3, 1.7]) {
    addBox(mill, 0.45, 0.65, 0.38, 'StrawYellow', [bx, 0.325, 1.3], [0, (bx * 2), 0]);
  }

  // 盛麦木斗 (升斗)
  addBox(mill, 0.35, 0.25, 0.35, 'WoodPlank', [1.4, 0.125, -1.3]);

  yard.add(mill);
  return yard;
}

/* 13. 谷堆 (yard_1_grainstack */
function buildYardGrainstack() {
  const yard = createBaseYardGroup('house_1005_yard_1_grainstack');
  const grain = new THREE.Group();

  // 1. 平原传统金黄大麦秸垛谷堆 (底径 3.2m,
  const stack = new THREE.Group();
  stack.position.set(-0.8, 0.10, -0.6);
  // 底座圆台草垛身
  addCyl(stack, 1.55, 1.65, 1.20, 16, 'StrawYellow', [0, 0.60, 0]);
  // 尖尖的圆锥形防雨麦草顶盖
  addCone(stack, 1.75, 1.45, 16, 'StrawYellow', [0, 1.925, 0]);
  // 顶部防雨压顶石/土块
  addBox(stack, 0.32, 0.15, 0.32, 'StoneDark', [0, 2.70, 0]);
  grain.add(stack);

  // 2. 靠立在谷堆上的木爬梯
  const ladder = new THREE.Group();
  ladder.position.set(0.6, 0.10, -0.4);
  ladder.rotation.set(0.35, -0.2, 0);
  addCyl(ladder, 0.035, 0.035, 2.4, 4, 'WoodDark', [-0.22, 1.15, 0]);
  addCyl(ladder, 0.035, 0.035, 2.4, 4, 'WoodDark', [0.22, 1.15, 0]);
  for (let r = 0.3; r <= 2.1; r += 0.35) {
    addCyl(ladder, 0.02, 0.02, 0.44, 4, 'WoodLight', [0, r, 0], [0, 0, Math.PI / 2]);
  }
  grain.add(ladder);

  // 3. 散落捆扎整齐的麦草捆
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.2;
    addCyl(grain, 0.22, 0.22, 0.65, 8, 'StrawYellow', [-1.8 + Math.cos(a) * 0.9, 0.10 + 0.18, 1.2 + Math.sin(a) * 0.6], [Math.PI / 2, a, 0]);
  }

  // 4. 传统平原老木独轮手推车 (鸡公车)
  const barrow = new THREE.Group();
  barrow.position.set(1.4, 0.10, 1.4);
  barrow.rotation.y = -0.45;
  // 中间大木独轮
  addCyl(barrow, 0.35, 0.35, 0.06, 12, 'WoodDark', [0, 0.35, 0], [Math.PI / 2, 0, 0]);
  // 车架两根长辕杆
  addBox(barrow, 1.9, 0.06, 0.06, 'WoodTimber', [0, 0.32, -0.32]);
  addBox(barrow, 1.9, 0.06, 0.06, 'WoodTimber', [0, 0.32, 0.32]);
  // 载粮横木板与护架
  addBox(barrow, 0.95, 0.05, 0.85, 'WoodPlank', [-0.2, 0.38, 0]);
  // 车上装载的饱满粮袋
  addBox(barrow, 0.55, 0.32, 0.42, 'StrawYellow', [-0.25, 0.55, 0]);
  grain.add(barrow);

  yard.add(grain);
  return yard;
}

function buildBaseWoodenDoor() {
  const door = new THREE.Group();
  const frameW = 2.20;
  const frameH = 2.16;
  const frameD = 0.24;

  // 1. 厚深木外门框
  const jambT = 0.14;
  addBox(door, jambT, frameH, frameD, 'WoodDark', [-frameW / 2 + jambT / 2, frameH / 2, 0]);
  addBox(door, jambT, frameH, frameD, 'WoodDark', [frameW / 2 - jambT / 2, frameH / 2, 0]);
  addBox(door, frameW, 0.16, frameD, 'WoodDark', [0, frameH - 0.08, 0]);
  addBox(door, frameW, 0.12, frameD, 'WoodDark', [0, 0.06, 0]);

  // 2. 双开厚实榆木拼板门扇 (左扇与右扇)
  const leafW = (frameW - jambT * 2 - 0.02) / 2;
  const leafH = frameH - 0.16 - 0.12 - 0.02;
  const leafY = 0.12 + leafH / 2 + 0.01;

  // 左门扇
  const leftLeaf = new THREE.Group();
  leftLeaf.position.set(-leafW / 2 - 0.005, leafY, 0.01);
  addBox(leftLeaf, leafW, leafH, 0.08, 'WoodPlank', [0, 0, 0]);
  // 3道横向加固木楞条
  for (const hy of [-leafH * 0.32, 0, leafH * 0.32]) {
    addBox(leftLeaf, leafW * 0.94, 0.07, 0.03, 'WoodDark', [0, hy, 0.055]);
  }
  door.add(leftLeaf);

  // 右门扇
  const rightLeaf = new THREE.Group();
  rightLeaf.position.set(leafW / 2 + 0.005, leafY, 0.01);
  addBox(rightLeaf, leafW, leafH, 0.08, 'WoodPlank', [0, 0, 0]);
  for (const hy of [-leafH * 0.32, 0, leafH * 0.32]) {
    addBox(rightLeaf, leafW * 0.94, 0.07, 0.03, 'WoodDark', [0, hy, 0.055]);
  }
  door.add(rightLeaf);

  return { door, leftLeaf, rightLeaf, leafY };
}

/* 1. 传统厚木板门 (door_1_wooden) */
function buildDoorWooden() {
  const { door, leafY } = buildBaseWoodenDoor();
  door.name = 'house_1005_door_1_wooden';

  // 熟铁圆形门钉与锻打兽首门环
  for (const hx of [-0.22, 0.22]) {
    // 铁铺首底座
    addCyl(door, 0.11, 0.11, 0.02, 8, 'IronDark', [hx, leafY, 0.07], [Math.PI / 2, 0, 0]);
    // 门环
    addCyl(door, 0.07, 0.07, 0.03, 8, 'IronDark', [hx, leafY - 0.08, 0.08]);
  }

  return door;
}

/* 2. 悬挂盾牌的木板门 (door_1_shiel */
function buildDoorShield() {
  const { door, leafY } = buildBaseWoodenDoor();
  door.name = 'house_1005_door_1_shield';

  // 门楣正中横枋悬挂平原辟邪兽面木盾 (prop_he
  const shield = new THREE.Group();
  shield.name = 'prop_rammed_earth_shield';
  shield.position.set(0, leafY + 0.22, 0.10);

  // 青铜凸缘外包边 (ShieldBronze)
  addCyl(shield, 0.41, 0.41, 0.04, 16, 'ShieldBronze', [0, 0, 0], [Math.PI / 2, 0, 0]);
  // 浅凸木/藤盾面 (ShieldWood 与 赤色圆
  addCyl(shield, 0.37, 0.37, 0.05, 16, 'DyeRed', [0, 0, 0.01], [Math.PI / 2, 0, 0]);
  addCyl(shield, 0.33, 0.33, 0.06, 16, 'ShieldWood', [0, 0, 0.015], [Math.PI / 2, 0, 0]);
  // 青铜中心兽面泡钉 (Umbo)
  addCone(shield, 0.12, 0.12, 8, 'ShieldBronze', [0, 0, 0.05], [-Math.PI / 2, 0, 0]);

  // 4 颗青铜固定泡钉
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addCyl(shield, 0.03, 0.03, 0.03, 6, 'ShieldBronze', [Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.04], [Math.PI / 2, 0, 0]);
  }

  // 悬挂皮带
  addBox(shield, 0.04, 0.35, 0.02, 'WoodDark', [0, 0.35, -0.02]);

  door.add(shield);
  return door;
}

/* 3. 悬挂植物装饰的门 (door_1_plant */
function buildDoorPlants() {
  const { door } = buildBaseWoodenDoor();
  door.name = 'house_1005_door_1_plants';

  const vineGroup = new THREE.Group();
  vineGroup.name = 'prop_vine_plants';

  // 1. 沿门框攀爬的主藤蔓茎干
  addCyl(vineGroup, 0.025, 0.025, 2.1, 5, 'WoodDark', [-0.98, 1.1, 0.12]);
  addCyl(vineGroup, 0.025, 0.025, 2.1, 5, 'WoodDark', [0.98, 1.1, 0.12]);
  addCyl(vineGroup, 0.025, 0.025, 2.2, 5, 'WoodDark', [0, 2.12, 0.14], [0, 0, Math.PI / 2]);

  // 2. 攀爬常春藤叶片群 (严格使用 addUnif
  // 左侧门框
  for (let y = 0.3; y <= 2.0; y += 0.22) {
    const bearing = (y * 5) % (Math.PI * 2);
    addUnifiedPetal(vineGroup, [-0.98, y, 0.15], bearing, 0.18, 0.11, 'PlantLeaf', { pitch: 0.32, cup: 0.4 });
  }
  // 右侧门框
  for (let y = 0.3; y <= 2.0; y += 0.22) {
    const bearing = (y * 4.3 + 1.2) % (Math.PI * 2);
    addUnifiedPetal(vineGroup, [0.98, y, 0.15], bearing, 0.18, 0.11, 'PlantLeaf', { pitch: 0.32, cup: 0.4 });
  }
  // 门楣上方横跨叶片
  for (let x = -0.9; x <= 0.9; x += 0.22) {
    addUnifiedPetal(vineGroup, [x, 2.14, 0.15], (x * 3) % (Math.PI * 2), 0.19, 0.12, 'PlantLeaf', { pitch: 0.35, cup: 0.42 });
  }

  // 3. 门楣正中盛开的五瓣花 (粉色牡丹/桃花 +
  const flowerCenter = [0, 2.22, 0.16];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addUnifiedPetal(vineGroup, flowerCenter, a, 0.16, 0.11, 'PlantFlowerPink', { pitch: 0.28, cup: 0.35 });
  }
  addBox(vineGroup, 0.05, 0.05, 0.05, 'FlowerCenter', [flowerCenter[0], flowerCenter[1], flowerCenter[2] + 0.02]);

  // 门楣两侧对称点缀两朵小花 (白与黄)
  for (const [fx, fCol] of [[-0.6, 'PlantFlowerWhite'], [0.6, 'PlantFlowerYellow']]) {
    const fc = [fx, 2.15, 0.15];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addUnifiedPetal(vineGroup, fc, a, 0.12, 0.08, fCol, { pitch: 0.25, cup: 0.3 });
    }
  }

  door.add(vineGroup);
  return door;
}

// 8. 复合装配逻辑 (多房大屋顶贯通、墙面合并打通

/* 房单元墙体与基座连接桥 */
function createCompoundRammedEarthBridges(roomSlots) {
  const bridge = new THREE.Group();
  bridge.name = 'connecting_room_walls';
  const roomSet = new Set(roomSlots);
  const beamY = 2.56;

  // TL 与 TR 正交并联
  if (roomSet.has('TL') && roomSet.has('TR')) {
    addBox(bridge, 1.0, 0.15, 7.2, 'BrickBase', [0, 0.125, -4]); // 台基
    addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, -7.4]); // 北墙下碱
    addBox(bridge, 1.0, 1.86, 0.30, 'MudPlaster', [0, 1.53, -7.4]); // 北墙泥坯
    addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -7.4]);
    if (!roomSet.has('BL') || !roomSet.has('BR')) {
      addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, -0.6]);
      addBox(bridge, 1.0, 1.86, 0.30, 'MudPlaster', [0, 1.53, -0.6]);
      addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, -0.6]);
    }
  }

  // BL 与 BR 正交并联
  if (roomSet.has('BL') && roomSet.has('BR')) {
    addBox(bridge, 1.0, 0.15, 7.2, 'BrickBase', [0, 0.125, 4]);
    addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, 7.4]);
    addBox(bridge, 1.0, 1.86, 0.30, 'MudPlaster', [0, 1.53, 7.4]);
    addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 7.4]);
    if (!roomSet.has('TL') || !roomSet.has('TR')) {
      addBox(bridge, 1.0, 0.40, 0.32, 'BrickBase', [0, 0.40, 0.6]);
      addBox(bridge, 1.0, 1.86, 0.30, 'MudPlaster', [0, 1.53, 0.6]);
      addBox(bridge, 1.0, 0.20, 0.24, 'WoodTimber', [0, beamY, 0.6]);
    }
  }

  // TL 与 BL 正交并联
  if (roomSet.has('TL') && roomSet.has('BL')) {
    addBox(bridge, 7.2, 0.15, 1.0, 'BrickBase', [-4, 0.125, 0]);
    addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [-7.4, 0.40, 0]);
    addBox(bridge, 0.30, 1.86, 1.0, 'MudPlaster', [-7.4, 1.53, 0]);
    addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [-7.4, beamY, 0]);
    if (!roomSet.has('TR') || !roomSet.has('BR')) {
      addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [-0.6, 0.40, 0]);
      addBox(bridge, 0.30, 1.86, 1.0, 'MudPlaster', [-0.6, 1.53, 0]);
      addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [-0.6, beamY, 0]);
    }
  }

  // TR 与 BR 正交并联
  if (roomSet.has('TR') && roomSet.has('BR')) {
    addBox(bridge, 7.2, 0.15, 1.0, 'BrickBase', [4, 0.125, 0]);
    addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [7.4, 0.40, 0]);
    addBox(bridge, 0.30, 1.86, 1.0, 'MudPlaster', [7.4, 1.53, 0]);
    addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [7.4, beamY, 0]);
    if (!roomSet.has('TL') || !roomSet.has('BL')) {
      addBox(bridge, 0.32, 0.40, 1.0, 'BrickBase', [0.6, 0.40, 0]);
      addBox(bridge, 0.30, 1.86, 1.0, 'MudPlaster', [0.6, 1.53, 0]);
      addBox(bridge, 0.24, 0.20, 1.0, 'WoodTimber', [0.6, beamY, 0]);
    }
  }

  return bridge;
}

/* 复合屋面大屋顶接续 */
function createConnectedRammedEarthCompoundRoof(roomSlots) {
  const roof = new THREE.Group();
  roof.name = 'connected_compound_roof';
  const roomSet = new Set(roomSlots);

  if (roomSlots.length === 1) {
    const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };
    const [cx, cz] = coords[roomSlots[0]];
    roof.add(createRammedTileRoof(cx, cz, 8.4, 8.4, 5.2, 'X'));
    return roof;
  }

  if (roomSlots.length === 2) {
    if (roomSet.has('TL') && roomSet.has('TR')) {
      roof.add(createRammedTileRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
    } else if (roomSet.has('BL') && roomSet.has('BR')) {
      roof.add(createRammedTileRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
    } else if (roomSet.has('TL') && roomSet.has('BL')) {
      roof.add(createRammedTileRoof(-4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else if (roomSet.has('TR') && roomSet.has('BR')) {
      roof.add(createRammedTileRoof(4, 0, 8.4, 16.4, 13.2, 'Z'));
    }
    return roof;
  }

  if (roomSlots.length === 3) {
    const missing = ['TL', 'TR', 'BL', 'BR'].find((s) => !roomSet.has(s));
    roof.add(createRammedEarthLShapedTileRoof(missing));
    return roof;
  }

  if (roomSlots.length === 4) {
    roof.add(createRammedEarthQuadMiteredTileRoof());
    return roof;
  }

  return roof;
}

/* 组装智能平原夯土院落 (16x16) */
function assembleSmartRammedEarthHouse(config, registry) {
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
    const isRoom = unitId.includes('_room_') || registry[unitId]?.type === 'room';
    if (isRoom) roomSlots.push(slot);
    else yardSlots.push(slot);
  }

  const roomClones = new Map();

  for (const [slot, unitId] of Object.entries(config.slots)) {
    const unitDef = registry[unitId];
    if (!unitDef) continue;

    const clone = unitDef.mesh.clone(true);
    const isRoom = unitId.includes('_room_') || unitDef.type === 'room';

    if (isRoom) {
      roomClones.set(slot, clone);

      // 移除单体独立小瓦顶
      const roofsToRemove = [];
      clone.traverse((child) => {
        if (child.name && (child.name === 'unit_roof' || child.name.startsWith('unit_roof'))) {
          roofsToRemove.push(child);
        }
      });
      roofsToRemove.forEach((r) => r.removeFromParent?.() || r.parent?.remove(r) || clone.remove(r));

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
      // 院落单元：移除自带单体小围栏（相邻院子之间没有围墙
      const fence = clone.getObjectByName('standalone_fence');
      if (fence) (fence.removeFromParent?.() || clone.remove(fence));
    }

    clone.position.set(...positions[slot]);
    compound.add(clone);
  }

  const layout = resolveHouseLayout(config.slots);
  const plannedDoors = layout.rooms.flatMap((r) => r.doorFaces.map((d) => ({
    slot: r.slot,
    wall: d.wall,
    type: d.type,
    face: d.face,
    target: d.target,
  })));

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
    const mergedWalls = new Set(roomPlan?.mergedWalls || []);

    for (const wallName of ['wall_south', 'wall_north', 'wall_east', 'wall_west']) {
      if (activeWalls.has(wallName) || mergedWalls.has(wallName)) continue;
      makeRammedEarthWallSolidWindow(clone, wallName);
    }

    for (const d of slotDoors) {
      setRammedEarthCourtyardDoor(clone, d.wall);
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

  // 缝合连接桥
  if (roomSlots.length > 1) {
    compound.add(createCompoundRammedEarthBridges(roomSlots));
  }

  // 连续泥瓦大坡顶
  compound.add(createConnectedRammedEarthCompoundRoof(roomSlots));

  // 外围连续泥坯灰瓦矮院墙（内部完全打通，相邻院子之间
  if (yardSlots.length > 0) {
    compound.add(createMergedRammedEarthPerimeterWall(yardSlots, layout.yardWallGaps));
  }

  compound.userData.layout = layout;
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
    // 5 种外饰不同的泥瓦房
    house_1005_room_1_main: {
      mesh: buildRoomMain(),
      nameZh: '正房堂屋泥瓦房',
      type: 'room',
      size: [8, 8],
    },
    house_1005_room_1_granary: {
      mesh: buildRoomGranary(),
      nameZh: '粮囤仓房泥瓦房',
      type: 'room',
      size: [8, 8],
    },
    house_1005_room_1_kitchen: {
      mesh: buildRoomKitchen(),
      nameZh: '灶屋火房泥瓦房',
      type: 'room',
      size: [8, 8],
    },
    house_1005_room_1_workshop: {
      mesh: buildRoomWorkshop(),
      nameZh: '农具作坊泥瓦房',
      type: 'room',
      size: [8, 8],
    },
    house_1005_room_1_chamber: {
      mesh: buildRoomChamber(),
      nameZh: '厢房寝居泥瓦房',
      type: 'room',
      size: [8, 8],
    },

    // 13 种平原农耕与乡野生活院单位
    house_1005_yard_1_woodrack: {
      mesh: buildYardWoodrack(),
      nameZh: '木材架',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_dryingrack: {
      mesh: buildYardDryingrack(),
      nameZh: '晾晒架',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_livestock_cattle: {
      mesh: buildYardLivestockCattle(),
      nameZh: '瓦顶耕牛棚(驴棚)',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_livestock_sheep: {
      mesh: buildYardLivestockSheep(),
      nameZh: '土围木栅羊圈',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_livestock_pig: {
      mesh: buildYardLivestockPig(),
      nameZh: '青砖猪圈(草料圈)',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_veggie_cabbage: {
      mesh: buildYardVeggieCabbage(),
      nameZh: '菜圃·白菜大葱畦',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_veggie_trellis: {
      mesh: buildYardVeggieTrellis(),
      nameZh: '菜圃·瓜豆搭架畦',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_veggie_garlic: {
      mesh: buildYardVeggieGarlic(),
      nameZh: '菜圃·香蒜红白萝卜畦',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_flower_peony: {
      mesh: buildYardFlowerPeony(),
      nameZh: '花园·牡丹月季花坛',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_flower_wild: {
      mesh: buildYardFlowerWild(),
      nameZh: '花园·乡野杂花菊圃',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_dyevat: {
      mesh: buildYardDyevat(),
      nameZh: '染缸和晾晒布匹',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_mill: {
      mesh: buildYardMill(),
      nameZh: '石磨',
      type: 'yard',
      size: [8, 8],
    },
    house_1005_yard_1_grainstack: {
      mesh: buildYardGrainstack(),
      nameZh: '谷堆',
      type: 'yard',
      size: [8, 8],
    },

    // 3 种门单位
    house_1005_door_1_wooden: {
      mesh: buildDoorWooden(),
      nameZh: '木板门',
      type: 'door',
      size: [2.2, 2.2, 0.24],
    },
    house_1005_door_1_shield: {
      mesh: buildDoorShield(),
      nameZh: '悬挂盾牌的木板门',
      type: 'door',
      size: [2.2, 2.2, 0.24],
    },
    house_1005_door_1_plants: {
      mesh: buildDoorPlants(),
      nameZh: '悬挂植物装饰的门',
      type: 'door',
      size: [2.2, 2.2, 0.24],
    },
  };
}

async function main() {
  console.log('=== 开始构建 16x16 黄土夯土风格院落 (house_1005) 低模模型套件 ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }
  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_1005',
      name: '黄土夯土风格院落 Low Poly 组合模型套件 (house_1005)',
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

    console.log(`[OK] ${id.padEnd(35)} | ${def.nameZh.padEnd(14)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入 manifest.json
  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已写入: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== house_1005 全部 21 个模型资产已成功生成并导出！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
