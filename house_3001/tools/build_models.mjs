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
  resolveHouse3001Layout,
  validateHouse3001Layout,
  buildYardWallSegments,
  verifyHouse3001Contracts,
  neighborSlot,
  SLOT_GRID,
  SLOT_POSITIONS,
  ALL_SLOTS,
  QUADRANTS,
  isRoom2UnitId,
  isRoom3UnitId,
  isYardUnitId,
} from '../house3001_orientation.mjs';

// 1. 材质调色板 (殷实宏大农庄专用色彩体系)
const PALETTE = {
  Ground: 0x8C7456,
  Stone: 0x7E827A,
  StoneDark: 0x555854,
  BrickBase: 0x5D646B,
  WallEarth: 0xC29A66,
  WallPlaster: 0xF3EFE8,
  WoodDark: 0x4E3520,
  WoodPillar: 0x6E4D30,
  WoodTimber: 0x563C28,
  WoodPlank: 0x8D6846,
  WoodLight: 0xA3805D,
  ThatchMain: 0xCCA053,
  ThatchRidge: 0xB3853E,
  TileRidge: 0x24282D,
  TileEaves: 0x484E54,
  WindowPaper: 0xFBF2DA,
  DoorRed: 0x962820,
  DoorRedDark: 0x6E1D16,
  BrassMetal: 0xC8A048,
  IronMetal: 0x2E2E2E,
  Bamboo: 0x9E8652,
  InteriorVoid: 0x1E1A17,
  LanternRed: 0xB8251E,
  LanternGold: 0xD4A738,
  LanternLight: 0xFFE082,
  WaterBlue: 0x3D7EAA,
  Water: 0x284755,
  PlantGreen: 0x486B38,
  PlantBright: 0x6E9C42,
  VegGreen: 0x3E8B32,
  VegTurnip: 0xF2EFE6,
  HerbGreen: 0x2A7345,
  HerbBerry: 0xC0392B,
  HerbFlower: 0x9B59B6,
  FlowerGold: 0xF39C12,
  FlowerRed: 0xC0392B,
  LotusPad: 0x2E7D32,
  KoiOrange: 0xE65100,
  Celadon: 0x8FAEA4,
  HerbSlice: 0xE8D8B8,
  MossGreen: 0x386634,
  Straw: 0xD1B065,
  MudGround: 0x5C4730,
  SandGround: 0xC2B088,
  CornYellow: 0xD4A024,
  ChiliRed: 0xA82820,
  ClothBlue: 0x244872,
  ClothRed: 0x8E2525,
  ClothWhite: 0xEDEDE8,
  ClothYellow: 0xDA9C26,
  ClothGreen: 0x367A38,
  ClothPurple: 0x6E3272,
  ClothTeal: 0x1E7880,
  DyeLiquidBlue: 0x18345C,
  DyeLiquidRed: 0x7C1B1B,
  DyeLiquidYellow: 0xB88C22,
  DyeLiquidGreen: 0x225B28,
  DyeLiquidPurple: 0x58245C,
  DyeLiquidTeal: 0x155A60,
  TargetStraw: 0xA68846,
  TargetRed: 0xB22222,
  TargetWhite: 0xF0F0F0,
  CurtainRed: 0x9E2020,
};

const materialCache = new Map();

function getMaterial(name) {
  if (!materialCache.has(name)) {
    const color = PALETTE[name] ?? 0x888888;
    const isMetal = name === 'IronMetal' || name === 'BrassMetal';
    const isWater = name === 'WaterBlue' || name === 'Water' || name.startsWith('DyeLiquid');
    const isCloth = name.startsWith('Cloth') || name.startsWith('Curtain');
    const isThatch = name.startsWith('Thatch') || name === 'Straw' || name === 'MossGreen' || name === 'LotusPad' || name === 'VegGreen' || name === 'HerbGreen' || name === 'FlowerGold' || name.startsWith('Plant') || name.startsWith('Flower') || name.startsWith('Herb') || name === 'KoiOrange';
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: isMetal ? 0.35 : isWater ? 0.2 : isThatch ? 0.92 : 0.82,
      metalness: isMetal ? 0.75 : 0.05,
      flatShading: true,
      side: (isThatch || isWater || isCloth) ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.name = name;
    materialCache.set(name, mat);
  }
  return materialCache.get(name);
}

function addBox(group, w, h, d, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCyl(group, rt, rb, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.CylinderGeometry(rt, rb, h, segs);
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCone(group, r, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.ConeGeometry(r, h, segs);
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addSphere(group, r, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.SphereGeometry(r, segs, Math.max(3, Math.floor(segs / 2)));
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addWaterVat(group, {
  rOuterTop = 0.34,
  rOuterBot = 0.26,
  rInnerTop = 0.26,
  h = 0.44,
  segs = 8,
  vatMat = 'StoneDark',
  rimMat = 'Stone',
  waterMat = 'Water',
  waterLevel = 0.37,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
} = {}) {
  const sub = new THREE.Group();
  sub.position.set(...pos);
  sub.rotation.set(...rot);

  const angles = [];
  for (let i = 0; i <= segs; i++) {
    angles.push((i / segs) * Math.PI * 2);
  }

  // 1. 水缸外壁与底座
  const outerPositions = [];
  const botCenter = [0, 0, 0];
  for (let i = 0; i < segs; i++) {
    const a0 = angles[i], a1 = angles[i + 1];
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0);
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1);

    const b0 = [cos0 * rOuterBot, 0, sin0 * rOuterBot];
    const b1 = [cos1 * rOuterBot, 0, sin1 * rOuterBot];
    const t0 = [cos0 * rOuterTop, h, sin0 * rOuterTop];
    const t1 = [cos1 * rOuterTop, h, sin1 * rOuterTop];

    // 缸底 (朝下 -Y)
    outerPositions.push(...botCenter, ...b0, ...b1);
    // 外侧壁 (朝外)
    outerPositions.push(...b0, ...t0, ...t1);
    outerPositions.push(...b0, ...t1, ...b1);
  }
  const outerGeom = new THREE.BufferGeometry();
  outerGeom.setAttribute('position', new THREE.Float32BufferAttribute(outerPositions, 3));
  outerGeom.computeVertexNormals();
  const outerMesh = new THREE.Mesh(outerGeom, getMaterial(vatMat));
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;
  sub.add(outerMesh);

  // 2. 缸沿顶面与深入水面的内壁
  const rimPositions = [];
  for (let i = 0; i < segs; i++) {
    const a0 = angles[i], a1 = angles[i + 1];
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0);
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1);

    const t0 = [cos0 * rOuterTop, h, sin0 * rOuterTop];
    const t1 = [cos1 * rOuterTop, h, sin1 * rOuterTop];
    const it0 = [cos0 * rInnerTop, h, sin0 * rInnerTop];
    const it1 = [cos1 * rInnerTop, h, sin1 * rInnerTop];
    const iw0 = [cos0 * rInnerTop, waterLevel, sin0 * rInnerTop];
    const iw1 = [cos1 * rInnerTop, waterLevel, sin1 * rInnerTop];

    // 缸沿顶面 (朝上 +Y)
    rimPositions.push(...t0, ...it0, ...it1);
    rimPositions.push(...t0, ...it1, ...t1);
    // 缸口内侧壁 (朝内)
    rimPositions.push(...it0, ...iw0, ...it1);
    rimPositions.push(...it1, ...iw0, ...iw1);
  }
  const rimGeom = new THREE.BufferGeometry();
  rimGeom.setAttribute('position', new THREE.Float32BufferAttribute(rimPositions, 3));
  rimGeom.computeVertexNormals();
  const rimMesh = new THREE.Mesh(rimGeom, getMaterial(rimMat));
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  sub.add(rimMesh);

  // 3. 缸内水面
  const waterPositions = [];
  const waterCenter = [0, waterLevel, 0];
  for (let i = 0; i < segs; i++) {
    const a0 = angles[i], a1 = angles[i + 1];
    const w0 = [Math.cos(a0) * rInnerTop, waterLevel, Math.sin(a0) * rInnerTop];
    const w1 = [Math.cos(a1) * rInnerTop, waterLevel, Math.sin(a1) * rInnerTop];
    waterPositions.push(...waterCenter, ...w1, ...w0);
  }
  const waterGeom = new THREE.BufferGeometry();
  waterGeom.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
  waterGeom.computeVertexNormals();
  const waterMesh = new THREE.Mesh(waterGeom, getMaterial(waterMat));
  waterMesh.castShadow = false;
  waterMesh.receiveShadow = true;
  sub.add(waterMesh);

  group.add(sub);
  return { group: sub, outerMesh, rimMesh, waterMesh };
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

function addPetalLeaf(group, length, width, matName, pos = [0, 0, 0], rot = [0, 0, 0], opts = {}) {
  const pitch = opts.pitch ?? 0.28;
  const cup = opts.cup ?? 0.32;
  const geom = createPetalGeometry(length, width, pitch, cup);
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addPetalRosette(group, count, length, width, matName, center = [0, 0, 0], opts = {}) {
  const pitch = opts.pitch ?? 0.25;
  const cup = opts.cup ?? 0.32;
  const rotYOffset = opts.rotYOffset ?? 0;
  const radius = opts.radius ?? 0.05;
  for (let i = 0; i < count; i++) {
    const angle = rotYOffset + (i / count) * Math.PI * 2;
    const px = center[0] + Math.sin(angle) * radius;
    const pz = center[2] + Math.cos(angle) * radius;
    const py = center[1];
    addPetalLeaf(group, length, width, matName, [px, py, pz], [0, angle, 0], { pitch, cup });
  }
}

function addBentPetalLeaf(group, length, width, matName, start = [0, 0, 0], bearing = 0, rise = 0.12, drop = 0.08, opts = {}) {
  const dx = Math.sin(bearing), dz = Math.cos(bearing);
  const mid = [start[0] + dx * length * 0.48, start[1] + rise, start[2] + dz * length * 0.48];
  const pitch1 = Math.atan2(rise, length * 0.48) + 0.12;
  const pitch2 = Math.atan2(rise - drop, length * 0.48) - 0.18;
  addPetalLeaf(group, length * 0.52, width, matName, start, [0, bearing, 0], { pitch: pitch1, cup: opts.cup ?? 0.32 });
  addPetalLeaf(group, length * 0.52, width * 0.75, matName, mid, [0, bearing, 0], { pitch: pitch2, cup: opts.cup ?? 0.28 });
}

function addFlowerBloom(group, radius, petalCount, petalMat, coreMat, center = [0, 0, 0], rot = [0, 0, 0]) {
  const flower = new THREE.Group();
  flower.position.set(...center);
  flower.rotation.set(...rot);
  addPetalRosette(flower, petalCount, radius, radius * 0.52, petalMat, [0, 0, 0], { pitch: 0.28, cup: 0.35, radius: radius * 0.18 });
  addSphere(flower, radius * 0.26, 6, coreMat, [0, radius * 0.12, 0]);
  group.add(flower);
  return flower;
}

function addOrchidPot(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  addCyl(group, 0.16, 0.12, 0.30, 6, 'Celadon', [cx, cy + 0.15, cz]);
  addCyl(group, 0.17, 0.17, 0.03, 6, 'Celadon', [cx, cy + 0.29, cz]);
  addCyl(group, 0.14, 0.14, 0.02, 6, 'MudGround', [cx, cy + 0.295, cz]);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + 0.2;
    const len = 0.26 + (i % 3) * 0.05;
    const rise = 0.14 + (i % 2) * 0.04;
    const drop = 0.10 + (i % 3) * 0.03;
    addBentPetalLeaf(group, len, 0.07, i % 2 === 0 ? 'PlantGreen' : 'PlantBright', [cx, cy + 0.30, cz], angle, rise, drop);
  }
  addCyl(group, 0.012, 0.008, 0.36, 4, 'HerbGreen', [cx + 0.02, cy + 0.44, cz + 0.02], [0.15, 0.2, 0]);
  addFlowerBloom(group, 0.09, 5, 'FlowerGold', 'HerbFlower', [cx + 0.06, cy + 0.58, cz + 0.05], [0.3, 0.4, 0]);
  addFlowerBloom(group, 0.07, 5, 'HerbFlower', 'FlowerGold', [cx + 0.08, cy + 0.65, cz + 0.07], [0.4, 0.8, 0]);
}

function addChrysanthemumPot(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  addCyl(group, 0.18, 0.14, 0.24, 8, 'BrickBase', [cx, cy + 0.12, cz]);
  addCyl(group, 0.19, 0.19, 0.03, 8, 'StoneDark', [cx, cy + 0.23, cz]);
  addCyl(group, 0.16, 0.16, 0.02, 8, 'MudGround', [cx, cy + 0.235, cz]);
  addPetalRosette(group, 8, 0.18, 0.10, 'PlantGreen', [cx, cy + 0.24, cz], { pitch: 0.15, radius: 0.08 });
  addPetalRosette(group, 6, 0.15, 0.09, 'VegGreen', [cx, cy + 0.28, cz], { pitch: 0.25, radius: 0.06 });
  addFlowerBloom(group, 0.11, 7, 'FlowerGold', 'LanternGold', [cx - 0.04, cy + 0.36, cz - 0.03], [0.2, 0.1, 0]);
  addFlowerBloom(group, 0.09, 6, 'FlowerRed', 'FlowerGold', [cx + 0.06, cy + 0.38, cz + 0.02], [-0.15, 0.3, 0]);
  addFlowerBloom(group, 0.08, 6, 'FlowerGold', 'FlowerRed', [cx + 0.01, cy + 0.41, cz + 0.06], [0.1, -0.2, 0]);
}

function addBonsaiTray(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  addBox(group, 0.44, 0.06, 0.32, 'Stone', [cx, cy + 0.03, cz]);
  addBox(group, 0.40, 0.02, 0.28, 'MudGround', [cx, cy + 0.06, cz]);
  addCyl(group, 0.05, 0.07, 0.16, 5, 'StoneDark', [cx - 0.10, cy + 0.14, cz - 0.04], [0.1, 0.3, -0.15]);
  addCyl(group, 0.03, 0.04, 0.22, 5, 'WoodDark', [cx + 0.06, cy + 0.14, cz + 0.02], [-0.2, 0.1, 0.35]);
  addCyl(group, 0.02, 0.03, 0.16, 4, 'WoodDark', [cx + 0.11, cy + 0.26, cz + 0.01], [0.1, -0.2, -0.3]);
  addPetalRosette(group, 6, 0.12, 0.06, 'PlantGreen', [cx + 0.03, cy + 0.23, cz + 0.03], { pitch: 0.18, cup: 0.25 });
  addPetalRosette(group, 7, 0.14, 0.07, 'PlantGreen', [cx + 0.10, cy + 0.34, cz], { pitch: 0.22, cup: 0.28 });
  addPetalRosette(group, 5, 0.11, 0.05, 'PlantBright', [cx + 0.08, cy + 0.36, cz - 0.02], { pitch: 0.28, cup: 0.30 });
}

function addBalconyPlanterBox(group, width = 1.3, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  addBox(group, width, 0.14, 0.20, 'WoodTimber', [cx, cy, cz]);
  addBox(group, width - 0.04, 0.02, 0.16, 'MudGround', [cx, cy + 0.06, cz]);
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const x = cx - width / 2 + 0.12 + (i / (steps - 1)) * (width - 0.24);
    const len = 0.22 + (i % 3) * 0.04;
    addBentPetalLeaf(group, len, 0.07, (i % 2 === 0) ? 'PlantBright' : 'VegGreen', [x, cy + 0.07, cz + 0.06], 0, 0.08, 0.18);
    if (i % 2 === 1) {
      addFlowerBloom(group, 0.05, 5, (i === 1) ? 'FlowerRed' : 'FlowerGold', 'LanternGold', [x, cy + 0.10, cz + 0.04], [0.2, 0, 0]);
    }
  }
}

function addLargeGroundPlanter(group, center = [0, 0, 0], flowerType = 'red') {
  const [cx, cy, cz] = center;
  addCyl(group, 0.30, 0.24, 0.36, 8, 'Stone', [cx, cy + 0.18, cz]);
  addCyl(group, 0.32, 0.32, 0.05, 8, 'StoneDark', [cx, cy + 0.36, cz]);
  addCyl(group, 0.27, 0.27, 0.02, 8, 'MudGround', [cx, cy + 0.38, cz]);
  addPetalRosette(group, 9, 0.26, 0.14, 'PlantGreen', [cx, cy + 0.40, cz], { pitch: 0.18, radius: 0.12 });
  addPetalRosette(group, 7, 0.22, 0.12, 'PlantBright', [cx, cy + 0.48, cz], { pitch: 0.26, radius: 0.09 });
  if (flowerType === 'red') {
    addFlowerBloom(group, 0.14, 6, 'FlowerRed', 'FlowerGold', [cx, cy + 0.58, cz], [0.1, 0.2, 0]);
    addFlowerBloom(group, 0.11, 5, 'FlowerRed', 'FlowerGold', [cx + 0.08, cy + 0.54, cz - 0.06], [-0.2, 0.4, 0]);
    addFlowerBloom(group, 0.10, 5, 'FlowerGold', 'FlowerRed', [cx - 0.07, cy + 0.52, cz + 0.05], [0.25, -0.3, 0]);
  } else {
    addFlowerBloom(group, 0.14, 7, 'FlowerGold', 'LanternGold', [cx, cy + 0.58, cz], [0.1, 0.2, 0]);
    addFlowerBloom(group, 0.12, 6, 'FlowerGold', 'FlowerRed', [cx + 0.07, cy + 0.54, cz + 0.05], [0.2, 0.1, 0]);
    addFlowerBloom(group, 0.10, 5, 'HerbFlower', 'FlowerGold', [cx - 0.08, cy + 0.52, cz - 0.05], [-0.15, -0.2, 0]);
  }
}

function addClimbingWallVine(group, cornerX = 3.52, cornerZ = 3.52) {
  addBox(group, 0.48, 0.18, 0.48, 'BrickBase', [cornerX, 0.09, cornerZ]);
  addBox(group, 0.42, 0.02, 0.42, 'MudGround', [cornerX, 0.18, cornerZ]);
  const nodes = [
    [cornerX, 0.20, cornerZ],
    [cornerX - 0.04, 0.65, cornerZ + 0.02],
    [cornerX + 0.02, 1.15, cornerZ - 0.05],
    [cornerX - 0.03, 1.70, cornerZ - 0.02],
    [cornerX + 0.01, 2.25, cornerZ + 0.03],
    [cornerX - 0.05, 2.75, cornerZ - 0.04],
  ];
  for (let i = 0; i < nodes.length - 1; i++) {
    const p1 = nodes[i];
    const p2 = nodes[i + 1];
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
    const len = Math.hypot(dx, dy, dz);
    const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2, mz = (p1[2] + p2[2]) / 2;
    addCyl(group, 0.025, 0.020, len, 4, 'WoodDark', [mx, my, mz], [-dz / len, 0, dx / len]);
    addPetalRosette(group, 4, 0.18, 0.09, (i % 2 === 0) ? 'PlantGreen' : 'PlantBright', p2, { pitch: 0.15, cup: 0.28 });
    if (i >= 2) {
      addFlowerBloom(group, 0.06, 5, 'HerbFlower', 'FlowerGold', [p2[0] + 0.05, p2[1] + 0.02, p2[2] + 0.05], [0.3, 0.2, 0]);
    }
  }
}

function addBranchSegment(group, p1, p2, r1, r2, matName = 'WoodDark') {
  const v1 = new THREE.Vector3(...p1);
  const v2 = new THREE.Vector3(...p2);
  const dir = new THREE.Vector3().subVectors(v2, v1);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
  const geom = new THREE.CylinderGeometry(r2, r1, len, 6);
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addPineFoliageCluster(group, center = [0, 0, 0], radius = 0.65) {
  addSphere(group, 0.08, 5, 'WoodDark', center);
  addPetalRosette(group, 10, radius, radius * 0.28, 'PlantGreen', center, { pitch: 0.12, cup: 0.25, radius: radius * 0.14 });
  addPetalRosette(group, 8, radius * 0.80, radius * 0.24, 'PlantBright', [center[0], center[1] + 0.08, center[2]], { pitch: 0.18, cup: 0.28, radius: radius * 0.10, rotYOffset: 0.32 });
  addPetalRosette(group, 6, radius * 0.55, radius * 0.20, 'PlantGreen', [center[0], center[1] + 0.15, center[2]], { pitch: 0.24, cup: 0.30, radius: radius * 0.08, rotYOffset: 0.65 });
}

// 3. 门套、窗棂与挂点
function addWallWithWindow(group, totalW, totalH, thick, matName, wallCenter, winSpec, axis = 'X') {
  const [cx, cy, cz] = wallCenter;
  const { uOffset = 0, yOffset = 0, w: winW, h: winH } = winSpec;

  const yMin = cy - totalH / 2;
  const yMax = cy + totalH / 2;
  const winYMin = cy + yOffset - winH / 2;
  const winYMax = cy + yOffset + winH / 2;

  const uMin = -totalW / 2;
  const uMax = totalW / 2;
  const winUMin = uOffset - winW / 2;
  const winUMax = uOffset + winW / 2;

  const leftW = winUMin - uMin;
  if (leftW > 0.01) {
    const leftUCenter = (uMin + winUMin) / 2;
    if (axis === 'X') {
      addBox(group, leftW, totalH, thick, matName, [cx + leftUCenter, cy, cz]);
    } else {
      addBox(group, thick, totalH, leftW, matName, [cx, cy, cz + leftUCenter]);
    }
  }

  const rightW = uMax - winUMax;
  if (rightW > 0.01) {
    const rightUCenter = (winUMax + uMax) / 2;
    if (axis === 'X') {
      addBox(group, rightW, totalH, thick, matName, [cx + rightUCenter, cy, cz]);
    } else {
      addBox(group, thick, totalH, rightW, matName, [cx, cy, cz + rightUCenter]);
    }
  }

  const botH = winYMin - yMin;
  if (botH > 0.01) {
    const botYCenter = (yMin + winYMin) / 2;
    if (axis === 'X') {
      addBox(group, winW, botH, thick, matName, [cx + uOffset, botYCenter, cz]);
    } else {
      addBox(group, thick, botH, winW, matName, [cx, botYCenter, cz + uOffset]);
    }
  }

  const topH = yMax - winYMax;
  if (topH > 0.01) {
    const topYCenter = (winYMax + yMax) / 2;
    if (axis === 'X') {
      addBox(group, winW, topH, thick, matName, [cx + uOffset, topYCenter, cz]);
    } else {
      addBox(group, thick, topH, winW, matName, [cx, topYCenter, cz + uOffset]);
    }
  }
}

function addLatticeWindow(group, w, h, d, pos = [0, 0, 0], rot = [0, 0, 0], opts = {}) {
  const win = new THREE.Group();
  win.position.set(...pos);
  win.rotation.set(...rot);

  const fThick = 0.08;
  addBox(win, w - fThick * 0.8, h - fThick * 0.8, 0.04, 'WindowPaper', [0, 0, -0.01]);

  addBox(win, w, fThick, d * 0.8, 'WoodDark', [0, h / 2 - fThick / 2, 0]);
  addBox(win, w, fThick, d * 0.8, 'WoodDark', [0, -h / 2 + fThick / 2, 0]);
  addBox(win, fThick, h, d * 0.8, 'WoodDark', [-w / 2 + fThick / 2, 0, 0]);
  addBox(win, fThick, h, d * 0.8, 'WoodDark', [w / 2 - fThick / 2, 0, 0]);

  const cols = opts.cols || 3;
  const rows = opts.rows || 3;
  for (let c = 1; c < cols; c++) {
    const x = -w / 2 + (w / cols) * c;
    addBox(win, 0.04, h - fThick * 2, d * 0.6, 'WoodDark', [x, 0, 0.02]);
  }
  for (let r = 1; r < rows; r++) {
    const y = -h / 2 + (h / rows) * r;
    addBox(win, w - fThick * 2, 0.04, d * 0.6, 'WoodDark', [0, y, 0.02]);
  }

  if (opts.propped) {
    addCyl(win, 0.02, 0.02, 0.6, 4, 'Bamboo', [0, -h / 2 + 0.2, 0.25], [-0.5, 0, 0]);
  }

  group.add(win);
  return win;
}

function addFarmDoorway(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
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
  addBox(doorway, frameW + 0.12, 0.08, jambDepth * 0.6, 'WoodTimber', [0, frameH / 2 + 0.04, 0]);

  const clearW = frameW - jambThick * 2;
  const clearH = frameH - 0.16 - 0.12;
  addBox(doorway, clearW + 0.08, clearH + 0.08, 0.04, 'InteriorVoid', [0, -0.02, -0.08]);

  // 门挂点
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  // 强光源挂点（门口迎宾大灯笼）
  const lightSocket2 = new THREE.Group();
  lightSocket2.name = 'socket_light_house_2';
  lightSocket2.position.set(0, frameH / 2 + 0.18, 0.28);
  doorway.add(lightSocket2);

  group.add(doorway);
  return doorway;
}

// 4. 屋顶构建辅助 (考究草顶 + 压顶瓦脊)
function createRefinedThatchedRoof(cx, cz, spanW, spanD, ridgeLen, ridgeDir = 'X', opts = {}) {
  const roof = new THREE.Group();
  roof.name = 'unit_roof';
  roof.position.set(cx, 0, cz);

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;

  addBox(roof, spanW, 0.14, spanD, 'WoodDark', [0, baseH + 0.07, 0]);

  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(eavesH, peakH - 0.22, t);
    let curW, curD;
    if (ridgeDir === 'X') {
      curW = THREE.MathUtils.lerp(spanW, ridgeLen + 0.6, t);
      curD = THREE.MathUtils.lerp(spanD, 0.90, t);
    } else {
      curW = THREE.MathUtils.lerp(spanW, 0.90, t);
      curD = THREE.MathUtils.lerp(spanD, ridgeLen + 0.6, t);
    }
    addBox(roof, curW, 0.38, curD, 'ThatchMain', [0, curY, 0]);
  }

  addBox(roof, spanW + 0.14, 0.09, spanD + 0.14, 'ThatchRidge', [0, eavesH + 0.04, 0]);

  if (ridgeDir === 'X') {
    addBox(roof, ridgeLen + 0.8, 0.28, 0.65, 'TileRidge', [0, peakH, 0]);
    if (!opts.abutMin && !opts.connectMin) {
      addBox(roof, 0.35, 0.25, 0.55, 'TileRidge', [-(ridgeLen + 0.8) / 2 + 0.15, peakH + 0.10, 0], [0, 0, 0.32]);
    }
    if (!opts.abutMax && !opts.connectMax) {
      addBox(roof, 0.35, 0.25, 0.55, 'TileRidge', [(ridgeLen + 0.8) / 2 - 0.15, peakH + 0.10, 0], [0, 0, -0.32]);
    }
    if (!opts.abutMin && !opts.abutMax && !opts.connectMin && !opts.connectMax) {
      addCone(roof, 0.16, 0.30, 6, 'TileRidge', [0, peakH + 0.22, 0]);
    }

    const numPins = Math.max(3, Math.floor(ridgeLen / 1.6));
    for (let i = 0; i <= numPins; i++) {
      const bx = -ridgeLen / 2 + (ridgeLen / numPins) * i;
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [bx, peakH + 0.1, -0.22], [0.5, 0, 0]);
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [bx, peakH + 0.1, 0.22], [-0.5, 0, 0]);
    }
  } else {
    addBox(roof, 0.65, 0.28, ridgeLen + 0.8, 'TileRidge', [0, peakH, 0]);
    if (!opts.abutMin && !opts.connectMin) {
      addBox(roof, 0.55, 0.25, 0.35, 'TileRidge', [0, peakH + 0.10, -(ridgeLen + 0.8) / 2 + 0.15], [-0.32, 0, 0]);
    }
    if (!opts.abutMax && !opts.connectMax) {
      addBox(roof, 0.55, 0.25, 0.35, 'TileRidge', [0, peakH + 0.10, (ridgeLen + 0.8) / 2 - 0.15], [0.32, 0, 0]);
    }
    if (!opts.abutMin && !opts.abutMax && !opts.connectMin && !opts.connectMax) {
      addCone(roof, 0.16, 0.30, 6, 'TileRidge', [0, peakH + 0.22, 0]);
    }

    const numPins = Math.max(3, Math.floor(ridgeLen / 1.6));
    for (let i = 0; i <= numPins; i++) {
      const bz = -ridgeLen / 2 + (ridgeLen / numPins) * i;
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [-0.22, peakH + 0.1, bz], [0, 0, -0.5]);
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [0.22, peakH + 0.1, bz], [0, 0, 0.5]);
    }
  }

  return roof;
}

// 5. 房基础骨架 (8x8 单元)
function buildRoomBase(options = {}) {
  const group = new THREE.Group();

  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);
  addBox(group, 7.4, 0.06, 7.4, 'StoneDark', [0, 0.08, 0]);
  addBox(group, 7.2, 0.09, 7.2, 'Stone', [0, 0.155, 0]);

  // 3. 立柱与石础
  const pillarGroup = new THREE.Group();
  pillarGroup.name = 'structural_pillars';
  const pillarCoords = [
    [-3.4, -3.4], [3.4, -3.4],
    [-3.4, 3.4], [3.4, 3.4],
  ];
  for (const [px, pz] of pillarCoords) {
    addCyl(pillarGroup, 0.22, 0.25, 0.05, 8, 'Stone', [px, 0.225, pz]);
    addCyl(pillarGroup, 0.16, 0.18, 2.21, 8, 'WoodPillar', [px, 0.25 + 2.21 / 2, pz]);
  }
  group.add(pillarGroup);

  const beamY = 2.56;

  // 4. 四面墙体 (青砖勒脚 + 夯土实墙 + 额枋
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, -3.4]);
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
  addWallWithWindow(wallNorth, 6.44, 1.86, 0.30, 'WallEarth', [0, 1.53, -3.4], { uOffset: 0, yOffset: 1.85 - 1.53, w: 1.82, h: 0.72 }, 'X');
  addLatticeWindow(wallNorth, 1.8, 0.7, 0.36, [0, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodPillar', [-3.4, beamY, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.40, 0]);
  addWallWithWindow(wallWest, 6.44, 1.86, 0.30, 'WallEarth', [-3.4, 1.53, 0], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.62, h: 1.12 }, 'Z');
  addLatticeWindow(wallWest, 1.6, 1.1, 0.36, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  group.add(wallWest);

  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodPillar', [3.4, beamY, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.40, 0]);
  addWallWithWindow(wallEast, 6.44, 1.86, 0.30, 'WallEarth', [3.4, 1.53, 0], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.62, h: 1.12 }, 'Z');
  addLatticeWindow(wallEast, 1.6, 1.1, 0.36, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  group.add(wallEast);

  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.40, 3.4]);
  addWallWithWindow(wallSouth, 2.12, 1.86, 0.30, 'WallEarth', [-2.16, 1.53, 3.4], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.12, h: 1.02 }, 'X');
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.40, 3.4]);
  addWallWithWindow(wallSouth, 2.12, 1.86, 0.30, 'WallEarth', [2.16, 1.53, 3.4], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.12, h: 1.02 }, 'X');
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [-2.16, 1.40, 3.4], [0, 0, 0], { propped: !!options.proppedFront });
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [2.16, 1.40, 3.4], [0, 0, 0]);
  addFarmDoorway(wallSouth, [0, 1.28, 3.4]);

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.08, 0.35, 'Stone', [0, 0.12, 3.775]);
  addBox(steps, 2.6, 0.06, 0.35, 'Stone', [0, 0.08, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  const lightSocket1 = new THREE.Group();
  lightSocket1.name = 'socket_light_house_1';
  lightSocket1.position.set(-2.8, 2.45, 3.55);
  group.add(lightSocket1);

  return group;
}

function makeFarmWallSolidWindow(roomGroup, wallName = 'wall_south') {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;
  const door = wall.getObjectByName('airtight_unbolted_door');
  const steps = wall.getObjectByName('entrance_steps');
  if (door) wall.remove(door);
  if (steps) wall.remove(steps);

  for (const child of [...wall.children]) {
    if (child.isMesh && child.material?.name === 'Stone') wall.remove(child);
  }

  if (wallName === 'wall_south') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.40, 3.4]);
    addWallWithWindow(wall, 2.24, 1.86, 0.30, 'WallEarth', [0, 1.53, 3.4], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.42, h: 1.12 }, 'X');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [0, 1.40, 3.4], [0, 0, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.40, -3.4]);
    addWallWithWindow(wall, 2.24, 1.86, 0.30, 'WallEarth', [0, 1.53, -3.4], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.42, h: 1.12 }, 'X');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [0, 1.40, -3.4], [0, Math.PI, 0]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [3.4, 0.40, 0]);
    addWallWithWindow(wall, 2.24, 1.86, 0.30, 'WallEarth', [3.4, 1.53, 0], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.42, h: 1.12 }, 'Z');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [-3.4, 0.40, 0]);
    addWallWithWindow(wall, 2.24, 1.86, 0.30, 'WallEarth', [-3.4, 1.53, 0], { uOffset: 0, yOffset: 1.40 - 1.53, w: 1.42, h: 1.12 }, 'Z');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  }
}

function setFarmCourtyardDoor(roomGroup, wallName) {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;
  const existing = wall.getObjectByName('airtight_unbolted_door');
  if (existing) return;

  for (const child of [...wall.children]) {
    if (child.name?.startsWith('lattice_window') || (child.isMesh && child.position.x === 0 && child.position.z === 0)) {
      wall.remove(child);
    }
  }

  const rotY = (wallName === 'wall_north') ? Math.PI : (wallName === 'wall_east') ? Math.PI / 2 : (wallName === 'wall_west') ? -Math.PI / 2 : 0;
  const pos = (wallName === 'wall_north') ? [0, 1.28, -3.4] : (wallName === 'wall_east') ? [3.4, 1.28, 0] : (wallName === 'wall_west') ? [-3.4, 1.28, 0] : [0, 1.28, 3.4];
  addFarmDoorway(wall, pos, [0, rotY, 0]);

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  steps.position.set(pos[0], 0, pos[2]);
  steps.rotation.y = rotY;
  addBox(steps, 2.4, 0.08, 0.35, 'Stone', [0, 0.12, 0.375]);
  addBox(steps, 2.6, 0.06, 0.35, 'Stone', [0, 0.08, 0.725]);
  wall.add(steps);
}

// 6. 5 种更精致考究的单层屋（house_300
function buildRoomMain() {
  const room = buildRoomBase();
  room.name = 'house_3001_room_1_main';
  // 前挑廊立柱与挑梁
  addCyl(room, 0.14, 0.16, 2.3, 8, 'WoodPillar', [-2.4, 1.35, 3.9]);
  addCyl(room, 0.14, 0.16, 2.3, 8, 'WoodPillar', [2.4, 1.35, 3.9]);
  addCyl(room, 0.20, 0.22, 0.05, 8, 'Stone', [-2.4, 0.225, 3.9]);
  addCyl(room, 0.20, 0.22, 0.05, 8, 'Stone', [2.4, 0.225, 3.9]);
  addBox(room, 0.14, 0.14, 0.7, 'WoodTimber', [-2.4, 2.50, 3.65]);
  addBox(room, 0.14, 0.14, 0.7, 'WoodTimber', [2.4, 2.50, 3.65]);
  addBox(room, 5.2, 0.16, 0.16, 'WoodTimber', [0, 2.50, 3.9]);
  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

function buildRoomWing() {
  const room = buildRoomBase({ proppedFront: true });
  room.name = 'house_3001_room_1_wing';
  // 兰花台与外挑窗台
  addBox(room, 1.4, 0.08, 0.25, 'WoodDark', [-2.16, 0.82, 3.55]);
  addCyl(room, 0.10, 0.08, 0.14, 6, 'Stone', [-2.16, 0.94, 3.55]);
  addCyl(room, 0.08, 0.02, 0.22, 5, 'PlantGreen', [-2.16, 1.08, 3.55]);
  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

function buildRoomKitchen() {
  const room = buildRoomBase();
  room.name = 'house_3001_room_1_kitchen';
  // 高耸双口砖砌大烟囱
  const chimney = new THREE.Group();
  chimney.position.set(-2.6, 0, -2.6);
  addBox(chimney, 0.9, 4.6, 0.9, 'BrickBase', [0, 2.3, 0]);
  addBox(chimney, 1.1, 0.18, 1.1, 'Stone', [0, 4.65, 0]);
  addBox(chimney, 0.35, 0.25, 0.35, 'BrickBase', [-0.25, 4.80, 0]);
  addBox(chimney, 0.35, 0.25, 0.35, 'BrickBase', [0.25, 4.80, 0]);
  room.add(chimney);
  // 劈柴垛与粗陶大缸
  addBox(room, 1.2, 0.8, 0.6, 'WoodPlank', [2.5, 0.6, 3.4]);
  addCyl(room, 0.35, 0.28, 0.75, 8, 'BrickBase', [2.6, 0.575, -2.6]);
  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

function buildRoomStorage() {
  const room = buildRoomBase();
  room.name = 'house_3001_room_1_storage';
  // 防潮架空高台与粮食串
  for (let i = -2; i <= 2; i++) {
    addBox(room, 0.15, 0.6, 0.08, 'CornYellow', [i * 0.8, 2.1, 3.55]);
    addBox(room, 0.08, 0.45, 0.06, 'ChiliRed', [i * 0.8 + 0.3, 2.0, 3.55]);
  }
  addCyl(room, 0.45, 0.40, 0.65, 8, 'Bamboo', [-2.4, 0.525, 3.2]);
  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

function buildRoomWorkshop() {
  const room = buildRoomBase();
  room.name = 'house_3001_room_1_workshop';
  // 木工大长案与拉锯
  addBox(room, 1.6, 0.12, 0.7, 'WoodTimber', [-2.0, 0.86, 3.6]);
  addCyl(room, 0.06, 0.06, 0.7, 4, 'WoodPillar', [-2.6, 0.45, 3.4]);
  addCyl(room, 0.06, 0.06, 0.7, 4, 'WoodPillar', [-1.4, 0.45, 3.4]);
  addBox(room, 0.06, 0.5, 0.9, 'IronMetal', [-2.0, 1.15, 3.6]);
  // 青布幌子
  addBox(room, 0.08, 0.08, 0.8, 'WoodDark', [2.5, 2.4, 3.6]);
  addBox(room, 0.4, 0.6, 0.04, 'ClothBlue', [2.5, 2.0, 3.9]);
  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

// 7. 3 种精致双层屋（house_3001_ro
function buildRoom2Loft() {
  const loft = buildRoomBase();
  loft.name = 'house_3001_room_2_loft';

  addBox(loft, 8.6, 0.12, 8.6, 'ThatchMain', [0, 2.82, 0]);
  addBox(loft, 8.7, 0.06, 8.7, 'ThatchRidge', [0, 2.75, 0]);
  addBox(loft, 8.3, 0.08, 8.3, 'ThatchMain', [0, 2.90, 0]);

  for (let i = -3.2; i <= 3.2; i += 0.8) {
    addBox(loft, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.73, 3.65]);
    addBox(loft, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.73, -3.65]);
    addBox(loft, 0.45, 0.10, 0.10, 'WoodTimber', [3.65, 2.73, i]);
    addBox(loft, 0.45, 0.10, 0.10, 'WoodTimber', [-3.65, 2.73, i]);
  }

  for (const bx of [-2.4, -0.8, 0.8, 2.4]) {
    addBox(loft, 0.14, 0.16, 0.90, 'WoodDark', [bx, 2.76, 3.35]);
    addBox(loft, 0.10, 0.42, 0.10, 'WoodDark', [bx, 2.45, 3.42], [-0.55, 0, 0]);
  }

  addBox(loft, 0.28, 0.38, 0.36, 'StoneDark', [-1.08, 0.25, 3.55]);
  addBox(loft, 0.28, 0.38, 0.36, 'StoneDark', [1.08, 0.25, 3.55]);
  addCyl(loft, 0.13, 0.13, 0.26, 8, 'Stone', [-1.08, 0.34, 3.58]);
  addCyl(loft, 0.13, 0.13, 0.26, 8, 'Stone', [1.08, 0.34, 3.58]);

  addBox(loft, 1.40, 0.40, 0.06, 'WoodDark', [0, 2.48, 3.58]);
  addBox(loft, 1.28, 0.30, 0.02, 'BrassMetal', [0, 2.48, 3.61]);
  addBox(loft, 1.22, 0.24, 0.02, 'DoorRedDark', [0, 2.48, 3.62]);

  addLargeGroundPlanter(loft, [-2.4, 0.22, 3.82], 'red');
  addLargeGroundPlanter(loft, [2.4, 0.22, 3.82], 'gold');

  addClimbingWallVine(loft, 3.50, 3.50);

  addBox(loft, 0.24, 0.06, 1.30, 'WoodTimber', [-3.54, 1.30, 0]);
  addCyl(loft, 0.10, 0.07, 0.16, 6, 'Stone', [-3.54, 1.41, -0.35]);
  addPetalRosette(loft, 5, 0.12, 0.06, 'PlantGreen', [-3.54, 1.50, -0.35], { pitch: 0.2 });
  addCyl(loft, 0.09, 0.07, 0.14, 6, 'Celadon', [-3.54, 1.40, 0.35]);
  addPetalRosette(loft, 5, 0.10, 0.05, 'PlantBright', [-3.54, 1.48, 0.35], { pitch: 0.25 });
  addFlowerBloom(loft, 0.04, 5, 'FlowerRed', 'FlowerGold', [-3.54, 1.54, 0.35]);

  addPetalRosette(loft, 6, 0.14, 0.07, 'MossGreen', [-1.8, 2.94, 3.8], { pitch: 0.18 });
  addPetalRosette(loft, 5, 0.11, 0.06, 'PlantBright', [2.2, 2.94, -3.8], { pitch: 0.20 });

  const f2 = new THREE.Group();
  f2.name = 'floor_2_body';
  f2.position.set(0, 2.95, 0);

  addBox(f2, 6.4, 0.14, 6.4, 'WoodTimber', [0, 0.07, 0]);
  addBox(f2, 6.1, 0.16, 6.1, 'WoodDark', [0, 2.26, 0]);

  for (const [px, pz] of [[-2.9, -2.9], [2.9, -2.9], [-2.9, 2.9], [2.9, 2.9]]) {
    addBox(f2, 0.22, 2.24, 0.22, 'WoodDark', [px, 1.24, pz]);
  }

  const f2WallSouth = new THREE.Group();
  f2WallSouth.name = 'f2_wall_south';
  addBox(f2WallSouth, 5.56, 0.24, 0.26, 'BrickBase', [0, 0.26, 2.90]);
  addWallWithWindow(f2WallSouth, 1.76, 1.80, 0.24, 'WallEarth', [-1.90, 1.28, 2.90], { uOffset: 0, yOffset: 0.05, w: 1.02, h: 1.12 }, 'X');
  addLatticeWindow(f2WallSouth, 1.0, 1.1, 0.28, [-1.90, 1.33, 2.90], [0, 0, 0], { cols: 2, rows: 3 });
  addWallWithWindow(f2WallSouth, 1.76, 1.80, 0.24, 'WallEarth', [1.90, 1.28, 2.90], { uOffset: 0, yOffset: 0.05, w: 1.02, h: 1.12 }, 'X');
  addLatticeWindow(f2WallSouth, 1.0, 1.1, 0.28, [1.90, 1.33, 2.90], [0, 0, 0], { cols: 2, rows: 3 });
  addBox(f2WallSouth, 2.08, 0.12, 0.22, 'WoodDark', [0, 2.12, 2.90]);
  addBox(f2WallSouth, 0.10, 1.74, 0.22, 'WoodDark', [-0.98, 1.25, 2.90]);
  addBox(f2WallSouth, 0.10, 1.74, 0.22, 'WoodDark', [0.98, 1.25, 2.90]);
  addBox(f2WallSouth, 0.08, 1.74, 0.18, 'WoodDark', [0, 1.25, 2.90]);
  addBox(f2WallSouth, 1.96, 0.08, 0.20, 'WoodDark', [0, 0.42, 2.90]);
  for (const lx of [-0.485, 0.485]) {
    addBox(f2WallSouth, 0.08, 1.58, 0.08, 'WoodDark', [lx - 0.40, 1.26, 2.91]);
    addBox(f2WallSouth, 0.08, 1.58, 0.08, 'WoodDark', [lx + 0.40, 1.26, 2.91]);
    addBox(f2WallSouth, 0.88, 0.08, 0.08, 'WoodDark', [lx, 2.02, 2.91]);
    addBox(f2WallSouth, 0.88, 0.08, 0.08, 'WoodDark', [lx, 0.50, 2.91]);
    addBox(f2WallSouth, 0.88, 0.08, 0.08, 'WoodDark', [lx, 1.15, 2.91]);
    addBox(f2WallSouth, 0.72, 0.79, 0.02, 'WindowPaper', [lx, 1.585, 2.89]);
    addBox(f2WallSouth, 0.03, 0.79, 0.04, 'WoodDark', [lx, 1.585, 2.92]);
    for (const sy of [1.45, 1.72]) {
      addBox(f2WallSouth, 0.72, 0.03, 0.04, 'WoodDark', [lx, sy, 2.92]);
    }
    addBox(f2WallSouth, 0.72, 0.57, 0.03, 'WoodPlank', [lx, 0.825, 2.91]);
    addBox(f2WallSouth, 0.62, 0.47, 0.015, 'WoodTimber', [lx, 0.825, 2.93]);
  }
  addBox(f2WallSouth, 0.03, 0.14, 0.02, 'BrassMetal', [-0.085, 1.15, 2.96]);
  addBox(f2WallSouth, 0.03, 0.14, 0.02, 'BrassMetal', [0.085, 1.15, 2.96]);
  addBox(f2WallSouth, 0.02, 0.07, 0.025, 'BrassMetal', [-0.085, 1.12, 2.98]);
  addBox(f2WallSouth, 0.02, 0.07, 0.025, 'BrassMetal', [0.085, 1.12, 2.98]);
  f2.add(f2WallSouth);

  const f2WallNorth = new THREE.Group();
  f2WallNorth.name = 'f2_wall_north';
  addBox(f2WallNorth, 5.56, 0.24, 0.26, 'BrickBase', [0, 0.26, -2.90]);
  addWallWithWindow(f2WallNorth, 5.56, 1.80, 0.24, 'WallEarth', [0, 1.28, -2.90], { uOffset: 0, yOffset: 0.05, w: 1.6, h: 1.2 }, 'X');
  addLatticeWindow(f2WallNorth, 1.6, 1.2, 0.28, [0, 1.33, -2.90], [0, Math.PI, 0], { cols: 3, rows: 3 });
  f2.add(f2WallNorth);

  const f2WallEast = new THREE.Group();
  f2WallEast.name = 'f2_wall_east';
  addBox(f2WallEast, 0.26, 0.24, 5.56, 'BrickBase', [2.90, 0.26, 0]);
  addWallWithWindow(f2WallEast, 5.56, 1.80, 0.24, 'WallEarth', [2.90, 1.28, 0], { uOffset: 0, yOffset: 0.05, w: 1.6, h: 1.2 }, 'Z');
  addLatticeWindow(f2WallEast, 1.6, 1.2, 0.28, [2.90, 1.33, 0], [0, Math.PI / 2, 0], { cols: 3, rows: 3 });
  f2.add(f2WallEast);

  const f2WallWest = new THREE.Group();
  f2WallWest.name = 'f2_wall_west';
  addBox(f2WallWest, 0.26, 0.24, 5.56, 'BrickBase', [-2.90, 0.26, 0]);
  addWallWithWindow(f2WallWest, 5.56, 1.80, 0.24, 'WallEarth', [-2.90, 1.28, 0], { uOffset: 0, yOffset: 0.05, w: 1.6, h: 1.2 }, 'Z');
  addLatticeWindow(f2WallWest, 1.6, 1.2, 0.28, [-2.90, 1.33, 0], [0, -Math.PI / 2, 0], { cols: 3, rows: 3 });
  f2.add(f2WallWest);

  addBox(f2, 6.70, 0.10, 0.86, 'WoodTimber', [0, 0.07, 3.33]);
  addBox(f2, 6.70, 0.08, 0.08, 'WoodDark', [0, 0.74, 3.68]);
  addBox(f2, 6.70, 0.06, 0.06, 'WoodDark', [0, 0.18, 3.68]);
  addBox(f2, 6.70, 0.05, 0.05, 'WoodDark', [0, 0.44, 3.68]);

  const postsX = [-3.25, -2.17, -1.08, 0, 1.08, 2.17, 3.25];
  for (const rx of postsX) {
    addBox(f2, 0.09, 0.74, 0.09, 'WoodDark', [rx, 0.45, 3.68]);
    addBox(f2, 0.12, 0.04, 0.12, 'WoodDark', [rx, 0.84, 3.68]);
  }
  for (let i = 0; i < postsX.length - 1; i++) {
    const mx = (postsX[i] + postsX[i + 1]) / 2;
    addBox(f2, 0.90, 0.18, 0.03, 'WoodPlank', [mx, 0.31, 3.68]);
  }

  addBox(f2, 0.08, 0.08, 0.78, 'WoodDark', [-3.25, 0.74, 3.29]);
  addBox(f2, 0.08, 0.08, 0.78, 'WoodDark', [3.25, 0.74, 3.29]);
  addBox(f2, 0.06, 0.06, 0.78, 'WoodDark', [-3.25, 0.18, 3.29]);
  addBox(f2, 0.06, 0.06, 0.78, 'WoodDark', [3.25, 0.18, 3.29]);
  addBox(f2, 0.08, 0.74, 0.08, 'WoodDark', [-3.25, 0.45, 2.92]);
  addBox(f2, 0.08, 0.74, 0.08, 'WoodDark', [3.25, 0.45, 2.92]);
  addBox(f2, 0.03, 0.18, 0.65, 'WoodPlank', [-3.25, 0.31, 3.29]);
  addBox(f2, 0.03, 0.18, 0.65, 'WoodPlank', [3.25, 0.31, 3.29]);

  addBox(f2, 0.68, 0.36, 0.44, 'WoodDark', [-1.20, 0.25, 3.28]);
  addBox(f2, 0.72, 0.04, 0.48, 'WoodTimber', [-1.20, 0.44, 3.28]);
  addCyl(f2, 0.15, 0.15, 0.22, 8, 'Bamboo', [-1.68, 0.18, 3.28]);
  addCyl(f2, 0.15, 0.15, 0.22, 8, 'Bamboo', [-0.72, 0.18, 3.28]);
  addCyl(f2, 0.05, 0.06, 0.08, 8, 'Celadon', [-1.22, 0.50, 3.24]);
  addCyl(f2, 0.025, 0.02, 0.03, 6, 'Celadon', [-1.12, 0.475, 3.32]);
  addCyl(f2, 0.025, 0.02, 0.03, 6, 'Celadon', [-1.30, 0.475, 3.32]);

  addBonsaiTray(f2, [0, 0.10, 3.30]);

  addOrchidPot(f2, [-2.75, 0.10, 3.30]);

  addChrysanthemumPot(f2, [2.75, 0.10, 3.30]);

  addBalconyPlanterBox(f2, 1.25, [-1.75, 0.45, 3.75]);
  addBalconyPlanterBox(f2, 1.25, [1.75, 0.45, 3.75]);

  const f2Light = new THREE.Group();
  f2Light.name = 'socket_light_house_1';
  f2Light.position.set(0, 2.2, 3.2);
  f2.add(f2Light);

  loft.add(f2);

  const roof2 = createRefinedThatchedRoof(0, 0, 7.8, 7.8, 4.8, 'X');
  roof2.name = 'loft_roof';
  roof2.position.set(0, 2.50, 0);
  loft.add(roof2);

  for (const [cx, cz] of [[-3.65, -3.65], [3.65, -3.65], [-3.65, 3.65], [3.65, 3.65]]) {
    addCyl(loft, 0.008, 0.008, 0.16, 4, 'BrassMetal', [cx, 4.82, cz]);
    addCone(loft, 0.06, 0.08, 6, 'BrassMetal', [cx, 4.70, cz], [0, 0, Math.PI]);
    addBox(loft, 0.03, 0.08, 0.01, 'BrassMetal', [cx, 4.60, cz]);
  }

  addPetalRosette(loft, 6, 0.13, 0.06, 'MossGreen', [0.8, 5.24, 0], { pitch: 0.22 });
  addPetalRosette(loft, 5, 0.11, 0.05, 'PlantBright', [-0.9, 5.24, 0], { pitch: 0.25 });

  return loft;
}

function buildRoom2Granary() {
  const granary = buildRoomBase();
  granary.name = 'house_3001_room_2_granary';

  addBox(granary, 8.5, 0.15, 8.5, 'ThatchMain', [0, 2.85, 0]);
  addBox(granary, 8.6, 0.08, 8.6, 'ThatchRidge', [0, 2.80, 0]);

  for (let i = -3.2; i <= 3.2; i += 0.8) {
    addBox(granary, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.75, 3.65]);
    addBox(granary, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.75, -3.65]);
    addBox(granary, 0.45, 0.10, 0.10, 'WoodTimber', [3.65, 2.75, i]);
    addBox(granary, 0.45, 0.10, 0.10, 'WoodTimber', [-3.65, 2.75, i]);
  }

  addBox(granary, 0.65, 0.28, 0.45, 'ClothWhite', [-2.4, 0.34, 3.5], [0, 0.15, 0]);
  addBox(granary, 0.62, 0.26, 0.42, 'ClothWhite', [-2.45, 0.58, 3.48], [0, -0.1, 0]);
  addBox(granary, 0.58, 0.24, 0.40, 'ClothBlue', [-2.4, 0.80, 3.46], [0, 0.05, 0]);

  addCyl(granary, 0.55, 0.58, 0.90, 8, 'Bamboo', [2.5, 0.65, 3.4]);
  addCone(granary, 0.65, 0.35, 8, 'ThatchMain', [2.5, 1.25, 3.4]);

  addBox(granary, 0.22, 0.32, 0.03, 'WoodTimber', [-1.4, 0.4, 3.52], [0.2, 0.1, 0]);
  addCyl(granary, 0.02, 0.02, 1.1, 4, 'WoodDark', [-1.4, 0.8, 3.48], [0.2, 0, 0]);

  addCyl(granary, 0.36, 0.28, 0.70, 8, 'BrickBase', [1.5, 0.55, 3.45]);
  addCyl(granary, 0.38, 0.38, 0.05, 8, 'WoodDark', [1.5, 0.92, 3.45]);

  const f2 = new THREE.Group();
  f2.name = 'floor_2_body';
  f2.position.set(0, 2.95, 0);

  addBox(f2, 6.4, 0.14, 6.4, 'WoodTimber', [0, 0.07, 0]);
  addBox(f2, 6.2, 0.18, 6.2, 'WoodDark', [0, 0.23, 0]);

  const f2WallSouth = new THREE.Group();
  f2WallSouth.name = 'f2_wall_south';
  addBox(f2WallSouth, 5.8, 1.94, 0.22, 'WoodPlank', [0, 1.29, 2.79]);
  addBox(f2WallSouth, 5.88, 0.05, 0.04, 'WoodDark', [0, 2.08, 2.91]);
  for (const y of [0.65, 0.95, 1.78]) {
    addBox(f2WallSouth, 2.1, 0.05, 0.04, 'WoodDark', [-1.85, y, 2.91]);
    addBox(f2WallSouth, 2.1, 0.05, 0.04, 'WoodDark', [1.85, y, 2.91]);
  }
  addBox(f2WallSouth, 1.30, 1.50, 0.12, 'WoodDark', [0, 1.25, 2.94]);
  addBox(f2WallSouth, 1.16, 1.36, 0.06, 'WoodDark', [0, 1.25, 2.96]);
  addBox(f2WallSouth, 0.54, 1.30, 0.03, 'WoodTimber', [-0.28, 1.25, 2.98]);
  addBox(f2WallSouth, 0.54, 1.30, 0.03, 'WoodTimber', [0.28, 1.25, 2.98]);
  addBox(f2WallSouth, 0.05, 0.18, 0.03, 'BrassMetal', [-0.06, 1.25, 3.01]);
  addBox(f2WallSouth, 0.05, 0.18, 0.03, 'BrassMetal', [0.06, 1.25, 3.01]);
  addBox(f2WallSouth, 1.44, 0.08, 0.14, 'WoodDark', [0, 2.04, 2.95]);
  for (const lx of [-1.90, 1.90]) {
    addBox(f2WallSouth, 0.85, 0.68, 0.12, 'WoodDark', [lx, 1.38, 2.95]);
    addBox(f2WallSouth, 0.73, 0.56, 0.03, 'InteriorVoid', [lx, 1.38, 2.91]);
    for (let sy = 1.15; sy <= 1.62; sy += 0.09) {
      addBox(f2WallSouth, 0.71, 0.04, 0.04, 'WoodPlank', [lx, sy, 2.95], [0.35, 0, 0]);
    }
  }
  f2.add(f2WallSouth);

  const f2WallNorth = new THREE.Group();
  f2WallNorth.name = 'f2_wall_north';
  addBox(f2WallNorth, 5.8, 1.94, 0.22, 'WoodPlank', [0, 1.29, -2.79]);
  for (const y of [0.65, 0.95, 1.78, 2.08]) {
    addBox(f2WallNorth, 5.88, 0.05, 0.04, 'WoodDark', [0, y, -2.91]);
  }
  for (const bx of [-1.90, 1.90]) {
    addBox(f2WallNorth, 0.85, 0.68, 0.12, 'WoodDark', [bx, 1.38, -2.95]);
    addBox(f2WallNorth, 0.73, 0.56, 0.03, 'InteriorVoid', [bx, 1.38, -2.91]);
    for (let sy = 1.15; sy <= 1.62; sy += 0.09) {
      addBox(f2WallNorth, 0.71, 0.04, 0.04, 'WoodPlank', [bx, sy, -2.95], [-0.35, 0, 0]);
    }
  }
  f2.add(f2WallNorth);

  const f2WallEast = new THREE.Group();
  f2WallEast.name = 'f2_wall_east';
  addBox(f2WallEast, 0.22, 1.94, 5.36, 'WoodPlank', [2.79, 1.29, 0]);
  for (const y of [0.65, 0.95, 1.78, 2.08]) {
    addBox(f2WallEast, 0.04, 0.05, 5.88, 'WoodDark', [2.91, y, 0]);
  }
  for (const lz of [-1.90, 1.90]) {
    addBox(f2WallEast, 0.12, 0.68, 0.85, 'WoodDark', [2.95, 1.38, lz]);
    addBox(f2WallEast, 0.03, 0.56, 0.73, 'InteriorVoid', [2.91, 1.38, lz]);
    for (let sy = 1.15; sy <= 1.62; sy += 0.09) {
      addBox(f2WallEast, 0.04, 0.04, 0.71, 'WoodPlank', [2.95, sy, lz], [0, 0, -0.35]);
    }
    addBox(f2WallEast, 0.28, 0.04, 0.88, 'WoodDark', [3.12, 1.76, lz], [0, 0, -0.45]);
    addCyl(f2WallEast, 0.015, 0.015, 0.38, 4, 'Bamboo', [3.08, 1.48, lz - 0.30], [0, 0, -0.40]);
    addCyl(f2WallEast, 0.015, 0.015, 0.38, 4, 'Bamboo', [3.08, 1.48, lz + 0.30], [0, 0, -0.40]);
  }
  f2.add(f2WallEast);

  const f2WallWest = new THREE.Group();
  f2WallWest.name = 'f2_wall_west';
  addBox(f2WallWest, 0.22, 1.94, 5.36, 'WoodPlank', [-2.79, 1.29, 0]);
  for (const y of [0.65, 0.95, 1.78, 2.08]) {
    addBox(f2WallWest, 0.04, 0.05, 5.88, 'WoodDark', [-2.91, y, 0]);
  }
  for (const lz of [-1.90, 1.90]) {
    addBox(f2WallWest, 0.12, 0.68, 0.85, 'WoodDark', [-2.95, 1.38, lz]);
    addBox(f2WallWest, 0.03, 0.56, 0.73, 'InteriorVoid', [-2.91, 1.38, lz]);
    for (let sy = 1.15; sy <= 1.62; sy += 0.09) {
      addBox(f2WallWest, 0.04, 0.04, 0.71, 'WoodPlank', [-2.95, sy, lz], [0, 0, 0.35]);
    }
    addBox(f2WallWest, 0.28, 0.04, 0.88, 'WoodDark', [-3.12, 1.76, lz], [0, 0, 0.45]);
    addCyl(f2WallWest, 0.015, 0.015, 0.38, 4, 'Bamboo', [-3.08, 1.48, lz - 0.30], [0, 0, 0.40]);
    addCyl(f2WallWest, 0.015, 0.015, 0.38, 4, 'Bamboo', [-3.08, 1.48, lz + 0.30], [0, 0, 0.40]);
  }
  f2.add(f2WallWest);

  addBox(f2, 3.2, 0.10, 1.1, 'WoodTimber', [0, 0.07, 3.50]);
  addBox(f2, 0.12, 0.16, 1.3, 'WoodDark', [-1.2, -0.05, 3.50]);
  addBox(f2, 0.12, 0.16, 1.3, 'WoodDark', [0, -0.05, 3.50]);
  addBox(f2, 0.12, 0.16, 1.3, 'WoodDark', [1.2, -0.05, 3.50]);
  addBox(f2, 0.10, 0.75, 0.10, 'WoodDark', [-1.2, -0.35, 3.30], [-0.5, 0, 0]);
  addBox(f2, 0.10, 0.75, 0.10, 'WoodDark', [1.2, -0.35, 3.30], [-0.5, 0, 0]);

  addBox(f2, 3.2, 0.08, 0.08, 'WoodDark', [0, 0.65, 4.02]);
  addBox(f2, 0.08, 0.08, 1.1, 'WoodDark', [-1.58, 0.65, 3.50]);
  addBox(f2, 0.08, 0.08, 1.1, 'WoodDark', [1.58, 0.65, 3.50]);
  for (const rx of [-1.58, -0.8, 0, 0.8, 1.58]) {
    addBox(f2, 0.06, 0.65, 0.06, 'WoodDark', [rx, 0.35, 4.02]);
  }

  addBox(f2, 0.12, 0.12, 1.7, 'WoodTimber', [1.20, 2.05, 3.65]);
  addBox(f2, 0.10, 0.75, 0.10, 'WoodDark', [1.20, 1.65, 3.25], [-0.65, 0, 0]);
  addCyl(f2, 0.12, 0.12, 0.06, 8, 'IronMetal', [1.20, 1.97, 4.35], [0, 0, Math.PI / 2]);
  addCyl(f2, 0.02, 0.02, 1.4, 4, 'Bamboo', [1.20, 1.25, 4.35]);
  addCyl(f2, 0.42, 0.32, 0.55, 8, 'Bamboo', [1.20, 0.48, 4.35]);
  addCyl(f2, 0.43, 0.43, 0.03, 8, 'IronMetal', [1.20, 0.68, 4.35]);
  addCyl(f2, 0.35, 0.35, 0.03, 8, 'IronMetal', [1.20, 0.28, 4.35]);
  addCyl(f2, 0.38, 0.40, 0.08, 8, 'CornYellow', [1.20, 0.75, 4.35]);

  for (let x = -0.5; x >= -1.0; x -= 0.25) {
    addCyl(f2, 0.01, 0.01, 0.65, 4, 'WoodDark', [x, 2.15, 2.96]);
    for (let cy = 1.9; cy <= 2.25; cy += 0.16) {
      addCyl(f2, 0.06, 0.05, 0.18, 6, 'CornYellow', [x + 0.02, cy, 2.98], [0.15, 0, 0.1]);
    }
  }

  for (let x = 0.5; x <= 1.0; x += 0.25) {
    addCyl(f2, 0.01, 0.01, 0.60, 4, 'WoodDark', [x, 2.15, 2.96]);
    for (let sy = 1.9; sy <= 2.25; sy += 0.14) {
      addCone(f2, 0.04, 0.18, 5, 'ChiliRed', [x + 0.02, sy, 2.98], [0.25, 0, 0.2]);
    }
  }

  const light1 = new THREE.Group();
  light1.name = 'socket_light_house_1';
  light1.position.set(-1.6, 2.2, 3.1);
  f2.add(light1);

  granary.add(f2);

  const roof2 = createRefinedThatchedRoof(0, 0, 7.8, 7.8, 4.8, 'X');
  roof2.name = 'loft_roof';
  roof2.position.set(0, 2.50, 0);
  granary.add(roof2);

  return granary;
}

function buildRoom2Study() {
  const study = buildRoomBase();
  study.name = 'house_3001_room_2_study';

  addBox(study, 8.5, 0.15, 8.5, 'ThatchMain', [0, 2.85, 0]);
  addBox(study, 8.6, 0.08, 8.6, 'ThatchRidge', [0, 2.80, 0]);

  for (let i = -3.2; i <= 3.2; i += 0.8) {
    addBox(study, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.75, 3.65]);
    addBox(study, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.75, -3.65]);
    addBox(study, 0.45, 0.10, 0.10, 'WoodTimber', [3.65, 2.75, i]);
    addBox(study, 0.45, 0.10, 0.10, 'WoodTimber', [-3.65, 2.75, i]);
  }

  addBox(study, 0.55, 0.65, 0.45, 'WoodDark', [-2.3, 0.525, 3.5]);
  addBox(study, 0.57, 0.04, 0.47, 'BrassMetal', [-2.3, 0.525, 3.5]);
  addBox(study, 0.06, 0.10, 0.04, 'BrassMetal', [-2.3, 0.62, 3.74]);
  addBox(study, 0.45, 0.04, 0.35, 'WoodTimber', [-2.3, 0.87, 3.5]);
  addCyl(study, 0.04, 0.04, 0.40, 6, 'Bamboo', [-2.3, 0.92, 3.5], [0, 0, Math.PI / 2]);
  addCyl(study, 0.02, 0.02, 1.4, 4, 'Bamboo', [-1.6, 0.9, 3.48], [0.25, 0.1, 0]);

  addBox(study, 0.45, 0.30, 0.45, 'Stone', [2.3, 0.35, 3.5]);
  addBox(study, 0.35, 0.35, 0.35, 'PlantBright', [2.3, 0.60, 3.5], [0, 0.4, 0]);
  addBox(study, 0.25, 0.25, 0.25, 'PlantGreen', [2.3, 0.70, 3.5], [0.2, 0, 0.2]);

  const f2 = new THREE.Group();
  f2.name = 'floor_2_body';
  f2.position.set(0, 2.95, 0);

  addBox(f2, 6.4, 0.14, 6.4, 'WoodTimber', [0, 0.07, 0]);
  addBox(f2, 6.1, 0.16, 6.1, 'WoodDark', [0, 2.26, 0]);

  for (const [px, pz] of [[-2.9, -2.9], [2.9, -2.9], [-2.9, 2.9], [2.9, 2.9]]) {
    addBox(f2, 0.22, 2.24, 0.22, 'WoodDark', [px, 1.24, pz]);
  }

  const f2WallSouth = new THREE.Group();
  f2WallSouth.name = 'f2_wall_south';
  addBox(f2WallSouth, 5.56, 0.24, 0.26, 'BrickBase', [0, 0.26, 2.90]);
  addWallWithWindow(f2WallSouth, 5.56, 1.80, 0.24, 'WallEarth', [0, 1.28, 2.90], { uOffset: 0, yOffset: 0.05, w: 2.2, h: 1.3 }, 'X');
  addLatticeWindow(f2WallSouth, 2.2, 1.3, 0.28, [0, 1.33, 2.90], [0, 0, 0], { cols: 4, rows: 3 });
  addBox(f2WallSouth, 1.4, 0.35, 0.06, 'WoodDark', [0, 2.12, 2.94]);
  addBox(f2WallSouth, 1.24, 0.23, 0.03, 'WindowPaper', [0, 2.12, 2.97]);
  addBox(f2WallSouth, 0.22, 0.08, 0.02, 'WoodDark', [-0.35, 2.12, 2.99]);
  addBox(f2WallSouth, 0.22, 0.08, 0.02, 'WoodDark', [0, 2.12, 2.99]);
  addBox(f2WallSouth, 0.22, 0.08, 0.02, 'WoodDark', [0.35, 2.12, 2.99]);
  f2.add(f2WallSouth);

  const f2WallNorth = new THREE.Group();
  f2WallNorth.name = 'f2_wall_north';
  addBox(f2WallNorth, 5.56, 0.24, 0.26, 'BrickBase', [0, 0.26, -2.90]);
  addBox(f2WallNorth, 5.56, 1.80, 0.24, 'WallEarth', [0, 1.28, -2.90]);
  f2.add(f2WallNorth);

  const f2WallWest = new THREE.Group();
  f2WallWest.name = 'f2_wall_west';
  addBox(f2WallWest, 0.26, 0.24, 5.56, 'BrickBase', [-2.90, 0.26, 0]);
  addWallWithWindow(f2WallWest, 5.56, 1.80, 0.24, 'WallEarth', [-2.90, 1.28, 0], { uOffset: 0, yOffset: 0.05, w: 1.8, h: 1.3 }, 'Z');
  addLatticeWindow(f2WallWest, 1.8, 1.3, 0.28, [-2.90, 1.33, 0], [0, -Math.PI / 2, 0], { cols: 3, rows: 3 });
  f2.add(f2WallWest);

  const f2WallEast = new THREE.Group();
  f2WallEast.name = 'f2_wall_east';
  addBox(f2WallEast, 0.26, 0.24, 5.56, 'BrickBase', [2.90, 0.26, 0]);
  addWallWithWindow(f2WallEast, 5.56, 1.80, 0.24, 'WallEarth', [2.90, 1.28, 0], { uOffset: 0, yOffset: 0.05, w: 1.8, h: 1.3 }, 'Z');
  addLatticeWindow(f2WallEast, 1.8, 1.3, 0.28, [2.90, 1.33, 0], [0, Math.PI / 2, 0], { cols: 3, rows: 3 });
  f2.add(f2WallEast);

  addBox(f2, 6.6, 0.10, 1.1, 'WoodTimber', [0, 0.07, 3.45]);
  addBox(f2, 0.12, 0.16, 1.4, 'WoodDark', [-2.2, -0.05, 3.45]);
  addBox(f2, 0.12, 0.16, 1.4, 'WoodDark', [0, -0.05, 3.45]);
  addBox(f2, 0.12, 0.16, 1.4, 'WoodDark', [2.2, -0.05, 3.45]);
  addBox(f2, 0.10, 0.75, 0.10, 'WoodDark', [-2.2, -0.35, 3.25], [-0.5, 0, 0]);
  addBox(f2, 0.10, 0.75, 0.10, 'WoodDark', [2.2, -0.35, 3.25], [-0.5, 0, 0]);

  addBox(f2, 6.6, 0.08, 0.08, 'WoodDark', [0, 0.70, 3.95]);
  addBox(f2, 6.6, 0.06, 0.06, 'WoodDark', [0, 0.20, 3.95]);
  for (let rx = -3.2; rx <= 3.2; rx += 0.8) {
    addBox(f2, 0.06, 0.65, 0.06, 'WoodDark', [rx, 0.40, 3.95]);
  }
  addBox(f2, 0.08, 0.08, 1.05, 'WoodDark', [-3.25, 0.70, 3.45]);
  addBox(f2, 0.08, 0.08, 1.05, 'WoodDark', [3.25, 0.70, 3.45]);
  addBox(f2, 0.06, 0.06, 1.05, 'WoodDark', [-3.25, 0.20, 3.45]);
  addBox(f2, 0.06, 0.06, 1.05, 'WoodDark', [3.25, 0.20, 3.45]);
  addBox(f2, 0.06, 0.65, 0.06, 'WoodDark', [-3.25, 0.40, 2.95]);
  addBox(f2, 0.06, 0.65, 0.06, 'WoodDark', [3.25, 0.40, 2.95]);
  addBox(f2, 0.06, 0.65, 0.06, 'WoodDark', [-3.25, 0.40, 3.45]);
  addBox(f2, 0.06, 0.65, 0.06, 'WoodDark', [3.25, 0.40, 3.45]);

  addBox(f2, 1.1, 0.06, 0.6, 'WoodDark', [1.6, 0.38, 3.45]);
  addBox(f2, 0.06, 0.35, 0.06, 'WoodDark', [1.15, 0.20, 3.2]);
  addBox(f2, 0.06, 0.35, 0.06, 'WoodDark', [2.05, 0.20, 3.2]);
  addBox(f2, 0.06, 0.35, 0.06, 'WoodDark', [1.15, 0.20, 3.7]);
  addBox(f2, 0.06, 0.35, 0.06, 'WoodDark', [2.05, 0.20, 3.7]);

  addCyl(f2, 0.04, 0.04, 0.35, 6, 'WindowPaper', [1.4, 0.44, 3.45], [0, 0, Math.PI / 2]);
  addBox(f2, 0.25, 0.03, 0.18, 'Bamboo', [1.75, 0.42, 3.45]);
  addCyl(f2, 0.06, 0.08, 0.10, 6, 'WallPlaster', [1.7, 0.46, 3.26]);
  addCyl(f2, 0.03, 0.02, 0.04, 5, 'BrickBase', [1.45, 0.43, 3.26]);

  addCyl(f2, 0.16, 0.14, 0.26, 8, 'Stone', [0.8, 0.20, 3.45]);
  addCyl(f2, 0.16, 0.14, 0.26, 8, 'Stone', [2.4, 0.20, 3.45]);

  addBox(f2, 0.45, 0.20, 0.45, 'Stone', [-2.2, 0.17, 3.45]);
  addCyl(f2, 0.04, 0.06, 0.35, 5, 'WoodDark', [-2.2, 0.40, 3.45], [0.15, 0, -0.2]);
  addBox(f2, 0.35, 0.14, 0.35, 'PlantGreen', [-2.3, 0.60, 3.45]);
  addBox(f2, 0.25, 0.12, 0.25, 'PlantBright', [-2.15, 0.70, 3.45]);

  for (const [cx, cz] of [[-3.7, -3.7], [3.7, -3.7], [-3.7, 3.7], [3.7, 3.7]]) {
    addCyl(f2, 0.01, 0.01, 0.25, 4, 'WoodDark', [cx, 2.30, cz]);
    addCyl(f2, 0.04, 0.07, 0.12, 6, 'BrassMetal', [cx, 2.14, cz]);
    addBox(f2, 0.02, 0.10, 0.05, 'BrassMetal', [cx, 2.02, cz]);
  }

  const light1 = new THREE.Group();
  light1.name = 'socket_light_house_1';
  light1.position.set(0, 2.2, 3.3);
  f2.add(light1);

  study.add(f2);

  const roof2 = createRefinedThatchedRoof(0, 0, 7.8, 7.8, 4.8, 'X');
  roof2.name = 'loft_roof';
  roof2.position.set(0, 2.50, 0);
  study.add(roof2);

  return study;
}

// 8. 1 种 3 层高阁（house_3001_r
function buildRoom3Tower() {
  const tower = buildRoomBase();
  tower.name = 'house_3001_room_3_tower';

  addBox(tower, 0.28, 0.38, 0.45, 'Stone', [-1.4, 0.28, 3.65]);
  addCyl(tower, 0.16, 0.16, 0.18, 8, 'StoneDark', [-1.4, 0.36, 3.82], [Math.PI / 2, 0, 0]);
  addBox(tower, 0.28, 0.38, 0.45, 'Stone', [1.4, 0.28, 3.65]);
  addCyl(tower, 0.16, 0.16, 0.18, 8, 'StoneDark', [1.4, 0.36, 3.82], [Math.PI / 2, 0, 0]);

  addBox(tower, 0.70, 0.50, 0.45, 'WoodDark', [-2.6, 0.45, 3.4]);
  addBox(tower, 0.72, 0.04, 0.47, 'BrassMetal', [-2.6, 0.45, 3.4]);
  addCyl(tower, 0.35, 0.28, 0.65, 8, 'StoneDark', [2.6, 0.525, 3.4]);
  addCyl(tower, 0.30, 0.30, 0.04, 8, 'Water', [2.6, 0.78, 3.4]);

  for (let i = -3.2; i <= 3.2; i += 0.8) {
    addBox(tower, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.75, 3.65]);
    addBox(tower, 0.10, 0.10, 0.45, 'WoodTimber', [i, 2.75, -3.65]);
    addBox(tower, 0.45, 0.10, 0.10, 'WoodTimber', [3.65, 2.75, i]);
    addBox(tower, 0.45, 0.10, 0.10, 'WoodTimber', [-3.65, 2.75, i]);
  }

  addBox(tower, 8.6, 0.18, 8.6, 'ThatchMain', [0, 2.85, 0]);
  addBox(tower, 8.7, 0.10, 8.7, 'TileRidge', [0, 2.80, 0]);

  const f2 = new THREE.Group();
  f2.name = 'floor_2_sentinel';
  f2.position.set(0, 2.95, 0);

  addBox(f2, 6.2, 0.14, 6.2, 'WoodTimber', [0, 0.07, 0]);
  addBox(f2, 6.2, 0.16, 6.2, 'WoodDark', [0, 2.26, 0]);

  for (const [px, pz] of [[-3.1, -3.1], [3.1, -3.1], [-3.1, 3.1], [3.1, 3.1]]) {
    addBox(f2, 0.22, 2.24, 0.22, 'WoodDark', [px, 1.24, pz]);
  }

  const f2WallSouth = new THREE.Group();
  f2WallSouth.name = 'f2_wall_south';
  addBox(f2WallSouth, 5.96, 0.24, 0.26, 'BrickBase', [0, 0.26, 3.10]);
  addWallWithWindow(f2WallSouth, 5.96, 1.80, 0.24, 'WallEarth', [0, 1.28, 3.10], { uOffset: 0, yOffset: 0.05, w: 1.82, h: 1.22 }, 'X');
  addLatticeWindow(f2WallSouth, 1.8, 1.2, 0.36, [0, 1.33, 3.10], [0, 0, 0], { cols: 4, rows: 3 });
  addBox(f2WallSouth, 2.1, 0.06, 0.36, 'WoodDark', [0, 1.98, 3.26], [0.22, 0, 0]);
  f2.add(f2WallSouth);

  const f2WallEast = new THREE.Group();
  f2WallEast.name = 'f2_wall_east';
  addBox(f2WallEast, 0.26, 0.24, 5.96, 'BrickBase', [3.10, 0.26, 0]);
  addWallWithWindow(f2WallEast, 5.96, 1.80, 0.24, 'WallEarth', [3.10, 1.28, 0], { uOffset: 0, yOffset: 0.05, w: 1.62, h: 1.22 }, 'Z');
  addLatticeWindow(f2WallEast, 1.6, 1.2, 0.36, [3.10, 1.33, 0], [0, Math.PI / 2, 0], { cols: 3, rows: 3 });
  addBox(f2WallEast, 0.36, 0.06, 1.9, 'WoodDark', [3.26, 1.98, 0], [0, 0, -0.22]);
  f2.add(f2WallEast);

  const f2WallWest = new THREE.Group();
  f2WallWest.name = 'f2_wall_west';
  addBox(f2WallWest, 0.26, 0.24, 5.96, 'BrickBase', [-3.10, 0.26, 0]);
  addWallWithWindow(f2WallWest, 5.96, 1.80, 0.24, 'WallEarth', [-3.10, 1.28, 0], { uOffset: 0, yOffset: 0.05, w: 1.62, h: 1.22 }, 'Z');
  addLatticeWindow(f2WallWest, 1.6, 1.2, 0.36, [-3.10, 1.33, 0], [0, -Math.PI / 2, 0], { cols: 3, rows: 3 });
  addBox(f2WallWest, 0.36, 0.06, 1.9, 'WoodDark', [-3.26, 1.98, 0], [0, 0, 0.22]);
  f2.add(f2WallWest);

  const f2WallNorth = new THREE.Group();
  f2WallNorth.name = 'f2_wall_north';
  addBox(f2WallNorth, 5.96, 0.24, 0.26, 'BrickBase', [0, 0.26, -3.10]);
  addWallWithWindow(f2WallNorth, 5.96, 1.80, 0.24, 'WallEarth', [0, 1.28, -3.10], { uOffset: 0, yOffset: 0.05, w: 1.62, h: 1.22 }, 'X');
  addLatticeWindow(f2WallNorth, 1.6, 1.2, 0.36, [0, 1.33, -3.10], [0, Math.PI, 0], { cols: 3, rows: 3 });
  addBox(f2WallNorth, 1.9, 0.06, 0.36, 'WoodDark', [0, 1.98, -3.26], [-0.22, 0, 0]);
  f2.add(f2WallNorth);

  addBox(f2, 1.4, 0.06, 0.35, 'WoodDark', [-1.6, 0.35, 2.7]);
  addBox(f2, 0.50, 0.70, 0.08, 'WoodTimber', [1.8, 0.55, 2.7]);
  addCyl(f2, 0.18, 0.18, 0.03, 10, 'BrassMetal', [1.8, 0.58, 2.75], [Math.PI / 2, 0, 0]);

  const f2Light = new THREE.Group();
  f2Light.name = 'socket_light_house_1';
  f2Light.position.set(0, 2.2, 3.3);
  f2.add(f2Light);
  tower.add(f2);

  for (let i = -2.8; i <= 2.8; i += 0.8) {
    addBox(tower, 0.10, 0.10, 0.40, 'WoodTimber', [i, 5.15, 3.35]);
    addBox(tower, 0.10, 0.10, 0.40, 'WoodTimber', [i, 5.15, -3.35]);
    addBox(tower, 0.40, 0.10, 0.10, 'WoodTimber', [3.35, 5.15, i]);
    addBox(tower, 0.40, 0.10, 0.10, 'WoodTimber', [-3.35, 5.15, i]);
  }

  addBox(tower, 7.8, 0.18, 7.8, 'ThatchMain', [0, 5.25, 0]);
  addBox(tower, 7.9, 0.10, 7.9, 'TileRidge', [0, 5.20, 0]);

  const f3 = new THREE.Group();
  f3.name = 'floor_3_open_pavilion';
  f3.position.set(0, 5.35, 0);

  addBox(f3, 6.6, 0.14, 6.6, 'WoodDark', [0, 0.07, 0]);

  addBox(f3, 6.4, 0.08, 0.08, 'WoodDark', [0, 0.82, 3.15]);
  addBox(f3, 6.4, 0.08, 0.08, 'WoodDark', [0, 0.82, -3.15]);
  addBox(f3, 0.08, 0.08, 6.4, 'WoodDark', [3.15, 0.82, 0]);
  addBox(f3, 0.08, 0.08, 6.4, 'WoodDark', [-3.15, 0.82, 0]);

  addBox(f3, 6.4, 0.08, 0.08, 'WoodDark', [0, 0.18, 3.15]);
  addBox(f3, 6.4, 0.08, 0.08, 'WoodDark', [0, 0.18, -3.15]);
  addBox(f3, 0.08, 0.08, 6.4, 'WoodDark', [3.15, 0.18, 0]);
  addBox(f3, 0.08, 0.08, 6.4, 'WoodDark', [-3.15, 0.18, 0]);

  addBox(f3, 6.4, 0.06, 0.06, 'WoodDark', [0, 0.48, 3.15]);
  addBox(f3, 6.4, 0.06, 0.06, 'WoodDark', [0, 0.48, -3.15]);
  addBox(f3, 0.06, 0.06, 6.4, 'WoodDark', [3.15, 0.48, 0]);
  addBox(f3, 0.06, 0.06, 6.4, 'WoodDark', [-3.15, 0.48, 0]);

  const postPositions = [
    [-3.15, -3.15], [3.15, -3.15], [-3.15, 3.15], [3.15, 3.15],
    [-1.05, -3.15], [1.05, -3.15], [-1.05, 3.15], [1.05, 3.15],
    [-3.15, -1.05], [-3.15, 1.05], [3.15, -1.05], [3.15, 1.05],
  ];
  for (const [bx, bz] of postPositions) {
    addBox(f3, 0.10, 0.86, 0.10, 'WoodDark', [bx, 0.50, bz]);
    addBox(f3, 0.14, 0.08, 0.14, 'WoodTimber', [bx, 0.95, bz]);
    addCyl(f3, 0.03, 0.05, 0.06, 6, 'WoodDark', [bx, 1.01, bz]);
  }

  for (let t = -2.9; t <= 2.9; t += 0.35) {
    if (Math.abs(t) < 0.2 || Math.abs(t - 1.05) < 0.15 || Math.abs(t + 1.05) < 0.15) continue;
    addBox(f3, 0.04, 0.28, 0.04, 'WoodTimber', [t, 0.33, 3.15]);
    addBox(f3, 0.04, 0.28, 0.04, 'WoodTimber', [t, 0.33, -3.15]);
    addBox(f3, 0.04, 0.28, 0.04, 'WoodTimber', [3.15, 0.33, t]);
    addBox(f3, 0.04, 0.28, 0.04, 'WoodTimber', [-3.15, 0.33, t]);
  }

  const pCoords = [
    [-2.7, -2.7], [0, -2.7], [2.7, -2.7],
    [-2.7, 0],               [2.7, 0],
    [-2.7, 2.7],  [0, 2.7],  [2.7, 2.7],
  ];
  for (const [px, pz] of pCoords) {
    addCyl(f3, 0.16, 0.20, 0.08, 8, 'Stone', [px, 0.18, pz]);
    addCyl(f3, 0.13, 0.14, 2.36, 8, 'WoodPillar', [px, 1.40, pz]);
    addBox(f3, 0.22, 0.14, 0.22, 'WoodTimber', [px, 2.53, pz]);
  }

  addBox(f3, 5.8, 0.18, 0.18, 'WoodTimber', [0, 2.50, -2.7]);
  addBox(f3, 5.8, 0.18, 0.18, 'WoodTimber', [0, 2.50, 2.7]);
  addBox(f3, 0.18, 0.18, 5.8, 'WoodTimber', [-2.7, 2.50, 0]);
  addBox(f3, 0.18, 0.18, 5.8, 'WoodTimber', [2.7, 2.50, 0]);

  addBox(f3, 6.4, 0.14, 0.14, 'WoodDark', [0, 2.58, -2.9]);
  addBox(f3, 6.4, 0.14, 0.14, 'WoodDark', [0, 2.58, 2.9]);
  addBox(f3, 0.14, 0.14, 6.4, 'WoodDark', [-2.9, 2.58, 0]);
  addBox(f3, 0.14, 0.14, 6.4, 'WoodDark', [2.9, 2.58, 0]);

  addBox(f3, 0.12, 0.12, 1.2, 'WoodTimber', [-2.7, 2.58, -2.7], [0, Math.PI / 4, 0]);
  addBox(f3, 0.12, 0.12, 1.2, 'WoodTimber', [2.7, 2.58, -2.7], [0, -Math.PI / 4, 0]);
  addBox(f3, 0.12, 0.12, 1.2, 'WoodTimber', [-2.7, 2.58, 2.7], [0, -Math.PI / 4, 0]);
  addBox(f3, 0.12, 0.12, 1.2, 'WoodTimber', [2.7, 2.58, 2.7], [0, Math.PI / 4, 0]);

  addBox(f3, 0.04, 0.18, 0.04, 'ClothRed', [0, 2.50, -0.8]);
  addBox(f3, 0.14, 0.12, 0.14, 'BrassMetal', [0, 2.42, -0.8]);
  addCyl(f3, 0.30, 0.42, 0.46, 10, 'BrassMetal', [0, 2.22, -0.8]);
  addCyl(f3, 0.42, 0.52, 0.22, 10, 'BrassMetal', [0, 1.96, -0.8]);
  addCyl(f3, 0.54, 0.54, 0.06, 10, 'BrassMetal', [0, 1.83, -0.8]);
  addCyl(f3, 0.07, 0.07, 0.85, 8, 'WoodDark', [0.46, 1.90, -0.8], [0, 0, Math.PI / 2]);
  addBox(f3, 0.02, 0.45, 0.02, 'ClothRed', [0.25, 2.15, -0.8]);
  addBox(f3, 0.02, 0.45, 0.02, 'ClothRed', [0.65, 2.15, -0.8]);

  addCyl(f3, 0.58, 0.65, 0.22, 8, 'StoneDark', [1.6, 0.25, 1.2]);
  addCyl(f3, 0.50, 0.54, 0.08, 8, 'Stone', [1.6, 0.38, 1.2]);
  addBox(f3, 0.68, 0.04, 0.08, 'BrassMetal', [1.6, 0.44, 1.2]);
  addBox(f3, 0.08, 0.04, 0.68, 'BrassMetal', [1.6, 0.44, 1.2]);
  for (const [sx, sz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
    addCyl(f3, 0.03, 0.03, 0.36, 6, 'BrassMetal', [1.6 + sx, 0.62, 1.2 + sz], [sx * 0.4, 0, sz * 0.4]);
  }
  addCyl(f3, 0.36, 0.36, 0.03, 12, 'BrassMetal', [1.6, 0.82, 1.2], [Math.PI / 2, 0, 0]);
  addCyl(f3, 0.33, 0.33, 0.03, 12, 'BrassMetal', [1.6, 0.82, 1.2], [0.45, 0.3, 0.5]);
  addCyl(f3, 0.30, 0.30, 0.03, 12, 'BrassMetal', [1.6, 0.82, 1.2], [0, 0, 0]);
  addCyl(f3, 0.025, 0.025, 0.76, 6, 'BrassMetal', [1.6, 0.82, 1.2], [0.55, 0.4, 0]);
  addCyl(f3, 0.08, 0.08, 0.08, 8, 'BrassMetal', [1.6, 0.82, 1.2]);

  addBox(f3, 1.3, 0.06, 0.65, 'WoodDark', [-1.6, 0.54, 1.2]);
  for (const [lx, lz] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) {
    addBox(f3, 0.06, 0.42, 0.06, 'WoodDark', [-1.6 + lx, 0.33, 1.2 + lz]);
  }
  addBox(f3, 1.1, 0.05, 0.22, 'WoodTimber', [-1.6, 0.30, 0.65]);
  addBox(f3, 0.85, 0.02, 0.45, 'WindowPaper', [-1.6, 0.58, 1.2]);
  addCyl(f3, 0.04, 0.04, 0.35, 6, 'Bamboo', [-1.3, 0.61, 1.35], [0, 0, Math.PI / 2]);
  addCyl(f3, 0.05, 0.03, 0.06, 6, 'Celadon', [-1.9, 0.60, 1.1]);

  addBox(f3, 0.08, 0.85, 0.60, 'WoodTimber', [-2.6, 0.54, -1.2]);
  for (const sz of [-1.35, -1.05]) {
    addCyl(f3, 0.025, 0.025, 2.2, 5, 'WoodPillar', [-2.6, 1.20, sz], [0.1, 0, 0]);
    addCyl(f3, 0.05, 0.04, 0.12, 6, 'ClothRed', [-2.55, 2.15, sz]);
    addCone(f3, 0.04, 0.24, 5, 'IronMetal', [-2.54, 2.30, sz]);
  }

  addCyl(f3, 0.04, 0.03, 3.2, 6, 'Bamboo', [2.9, 2.0, -2.9], [0.35, 0, -0.35]);
  addBox(f3, 0.03, 0.65, 1.1, 'ClothBlue', [3.5, 2.7, -3.5], [0.1, -0.2, 0.1]);
  addBox(f3, 0.032, 0.12, 1.05, 'ClothWhite', [3.5, 2.7, -3.5], [0.1, -0.2, 0.1]);

  for (const [cx, cz] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]]) {
    addCyl(f3, 0.01, 0.01, 0.25, 4, 'WoodDark', [cx, 2.42, cz]);
    addCyl(f3, 0.04, 0.07, 0.12, 6, 'BrassMetal', [cx, 2.26, cz]);
    addBox(f3, 0.02, 0.10, 0.05, 'BrassMetal', [cx, 2.14, cz]);
  }

  const f3Light = new THREE.Group();
  f3Light.name = 'socket_light_house_1';
  f3Light.position.set(0, 2.45, 0);
  f3.add(f3Light);

  tower.add(f3);

  const roof3 = createRefinedThatchedRoof(0, 0, 7.6, 7.6, 4.6, 'X');
  roof3.name = 'tower_roof';
  roof3.position.set(0, 5.26, 0);
  tower.add(roof3);

  return tower;
}

function buildYardBase() {
  const yard = new THREE.Group();
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  const fence = new THREE.Group();
  fence.name = 'standalone_fence';
  const fMat = 'WoodTimber';
  addBox(fence, 7.6, 0.08, 0.08, fMat, [0, 0.65, -3.9]);
  addBox(fence, 7.6, 0.08, 0.08, fMat, [0, 0.32, -3.9]);
  addBox(fence, 0.08, 0.08, 7.6, fMat, [-3.9, 0.65, 0]);
  addBox(fence, 0.08, 0.08, 7.6, fMat, [-3.9, 0.32, 0]);
  addBox(fence, 0.08, 0.08, 7.6, fMat, [3.9, 0.65, 0]);
  addBox(fence, 0.08, 0.08, 7.6, fMat, [3.9, 0.32, 0]);
  addBox(fence, 7.6, 0.08, 0.08, fMat, [0, 0.65, 3.9]);
  addBox(fence, 7.6, 0.08, 0.08, fMat, [0, 0.32, 3.9]);

  const postCoords = [
    [-3.9, -3.9], [0, -3.9], [3.9, -3.9],
    [-3.9, 0], [3.9, 0],
    [-3.9, 3.9], [0, 3.9], [3.9, 3.9],
  ];
  for (const [px, pz] of postCoords) {
    addCyl(fence, 0.06, 0.07, 0.95, 6, 'WoodDark', [px, 0.475, pz]);
  }
  yard.add(fence);
  return yard;
}

function buildYardWild() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_wild';

  const stumpGroup = new THREE.Group();
  stumpGroup.position.set(-1.2, 0.10, -0.8);
  addCyl(stumpGroup, 0.44, 0.60, 0.95, 7, 'WoodDark', [0, 0.475, 0]);
  addCyl(stumpGroup, 0.26, 0.26, 0.12, 6, 'WoodDark', [0, 0.92, 0]);
  addBox(stumpGroup, 0.12, 0.22, 0.12, 'WoodDark', [-0.22, 0.98, 0.15], [0.2, 0.4, -0.1]);
  addCyl(stumpGroup, 0.10, 0.18, 0.55, 5, 'WoodDark', [-0.45, 0.16, 0], [0, 0, Math.PI / 2 - 0.15]);
  addCyl(stumpGroup, 0.09, 0.16, 0.52, 5, 'WoodDark', [0, 0.16, -0.42], [Math.PI / 2 - 0.15, 0, 0]);
  addCyl(stumpGroup, 0.10, 0.18, 0.55, 5, 'WoodDark', [0.42, 0.16, 0], [0, 0, -Math.PI / 2 + 0.15]);
  addCyl(stumpGroup, 0.08, 0.15, 0.48, 5, 'WoodDark', [0, 0.16, 0.40], [-Math.PI / 2 + 0.15, 0, 0]);
  addCyl(stumpGroup, 0.18, 0.05, 0.04, 6, 'HerbSlice', [-0.42, 0.45, 0.2], [0.2, 0.5, 0.3]);
  addCyl(stumpGroup, 0.14, 0.04, 0.03, 5, 'HerbSlice', [-0.38, 0.62, 0.15], [0.3, 0.4, 0.2]);
  addSphere(stumpGroup, 0.04, 4, 'HerbBerry', [-0.40, 0.47, 0.2]);
  addCyl(stumpGroup, 0.46, 0.58, 0.25, 7, 'MossGreen', [-0.02, 0.18, -0.05]);
  yard.add(stumpGroup);

  const pine = new THREE.Group();
  pine.position.set(-2.5, 0.10, -1.8);
  addCyl(pine, 0.26, 0.36, 0.35, 6, 'WoodDark', [0, 0.175, 0]);
  addBranchSegment(pine, [0, 0.10, 0], [0.35, 0, 0.25], 0.14, 0.08, 'WoodDark');
  addBranchSegment(pine, [0, 0.10, 0], [-0.30, 0, -0.20], 0.14, 0.08, 'WoodDark');

  const p1 = [0.06, 1.25, -0.06];
  addBranchSegment(pine, [0, 0.25, 0], p1, 0.22, 0.18, 'WoodDark');

  const p2 = [0.16, 2.20, 0.08];
  addBranchSegment(pine, p1, p2, 0.18, 0.15, 'WoodDark');

  const pR1 = [0.75, 2.60, 0.28];
  addBranchSegment(pine, p2, pR1, 0.12, 0.09, 'WoodDark');
  const pR1a = [1.25, 2.80, 0.38];
  addBranchSegment(pine, pR1, pR1a, 0.08, 0.05, 'WoodDark');
  addPineFoliageCluster(pine, pR1a, 0.72);
  const pR1b = [0.85, 2.95, -0.05];
  addBranchSegment(pine, pR1, pR1b, 0.07, 0.05, 'WoodDark');
  addPineFoliageCluster(pine, pR1b, 0.60);
  addPineFoliageCluster(pine, pR1, 0.55);

  const pL1 = [-0.65, 2.45, -0.22];
  addBranchSegment(pine, p2, pL1, 0.11, 0.08, 'WoodDark');
  const pL1a = [-1.15, 2.65, -0.28];
  addBranchSegment(pine, pL1, pL1a, 0.07, 0.045, 'WoodDark');
  addPineFoliageCluster(pine, pL1a, 0.68);
  const pL1b = [-0.60, 2.80, 0.12];
  addBranchSegment(pine, pL1, pL1b, 0.065, 0.045, 'WoodDark');
  addPineFoliageCluster(pine, pL1b, 0.58);

  const pTop = [0.10, 3.10, 0.12];
  addBranchSegment(pine, p2, pTop, 0.12, 0.08, 'WoodDark');
  addPineFoliageCluster(pine, [0.10, 3.15, 0.12], 0.80);
  addPineFoliageCluster(pine, [0.08, 3.38, 0.10], 0.65);
  addPineFoliageCluster(pine, [0.05, 3.55, 0.08], 0.45);
  yard.add(pine);

  const fallenLog = new THREE.Group();
  fallenLog.position.set(-0.4, 0.10, 0.2);
  addCyl(fallenLog, 0.17, 0.21, 1.45, 6, 'WoodDark', [0, 0.15, 0], [Math.PI / 2 - 0.05, 0, 0.42]);
  addCyl(fallenLog, 0.08, 0.11, 0.45, 5, 'WoodDark', [0.25, 0.12, 0.3], [0.2, 0.8, Math.PI / 3]);
  addCyl(fallenLog, 0.18, 0.18, 0.35, 6, 'MossGreen', [-0.08, 0.16, -0.2], [Math.PI / 2, 0, 0.42]);
  addCyl(fallenLog, 0.12, 0.03, 0.03, 5, 'HerbSlice', [0.12, 0.22, 0.1], [0.1, 0.4, 0.2]);
  yard.add(fallenLog);

  const rockGroup = new THREE.Group();
  rockGroup.position.set(1.8, 0.10, -1.2);
  addCyl(rockGroup, 0.58, 0.72, 0.52, 7, 'Stone', [0, 0.28, 0], [0.10, 0.35, -0.06]);
  addCyl(rockGroup, 0.38, 0.48, 0.30, 6, 'StoneDark', [-0.08, 0.60, 0.05], [-0.12, -0.4, 0.15]);
  addCyl(rockGroup, 0.32, 0.42, 0.34, 6, 'Stone', [0.65, 0.22, -0.25], [0.15, 0.5, 0.08]);
  addCyl(rockGroup, 0.22, 0.28, 0.20, 5, 'StoneDark', [-0.52, 0.14, 0.28], [0.2, 0.1, -0.15]);
  addCyl(rockGroup, 0.16, 0.22, 0.16, 5, 'Stone', [0.35, 0.12, 0.45], [-0.15, 0.6, 0.2]);
  addCyl(rockGroup, 0.35, 0.42, 0.08, 6, 'MossGreen', [-0.05, 0.50, -0.15]);
  yard.add(rockGroup);

  addCyl(yard, 1.15, 1.15, 0.22, 12, 'Stone', [0.8, 0.21, 1.4]);
  addCyl(yard, 0.08, 0.08, 0.38, 6, 'IronMetal', [0.8, 0.35, 1.4]);
  addCyl(yard, 0.35, 0.35, 0.90, 8, 'StoneDark', [0.8, 0.46, 1.4], [0, 0, Math.PI / 2]);
  addBox(yard, 0.10, 0.08, 1.35, 'WoodPlank', [0.8, 0.52, 1.4], [0, 0.25, 0]);

  addCyl(yard, 0.55, 0.55, 0.10, 8, 'WoodPlank', [-2.2, 0.66, 1.8], [0.25, 0.45, 1.15]);
  addCyl(yard, 0.12, 0.12, 0.14, 6, 'WoodDark', [-2.2, 0.66, 1.8], [0.25, 0.45, 1.15]);

  const fernSpots = [
    [-1.75, 0.10, -0.4],
    [-0.8, 0.10, 0.75],
    [1.3, 0.10, -1.5],
    [0.15, 0.10, 1.8],
  ];
  for (const [fx, fy, fz] of fernSpots) {
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + 0.3;
      addPetalLeaf(yard, 0.38, 0.14, 'HerbGreen', [fx, fy, fz], [0, a, 0], { pitch: 0.22, cup: 0.35 });
    }
  }

  const grassSpots = [
    [-3.0, 0.10, -2.8],
    [-2.6, 0.10, 2.6],
    [2.8, 0.10, -2.6],
    [2.9, 0.10, 2.5],
    [-0.1, 0.10, -2.9],
    [-2.4, 0.10, 1.1],
    [2.1, 0.10, 1.8],
  ];
  for (const [gx, gy, gz] of grassSpots) {
    for (let g = 0; g < 6; g++) {
      const ga = (g / 6) * Math.PI * 2 + (gx * 1.3);
      addPetalLeaf(yard, 0.32, 0.08, 'VegGreen', [gx, gy, gz], [0, ga, 0], { pitch: 0.45, cup: 0.25 });
    }
  }

  const shrub = new THREE.Group();
  shrub.position.set(2.4, 0.10, 0.4);
  addCyl(shrub, 0.03, 0.05, 0.45, 4, 'WoodDark', [0, 0.22, 0], [0.1, 0.2, 0]);
  addCyl(shrub, 0.025, 0.04, 0.40, 4, 'WoodDark', [0.12, 0.20, -0.08], [0.3, -0.2, 0.2]);
  addCyl(shrub, 0.02, 0.035, 0.38, 4, 'WoodDark', [-0.10, 0.19, 0.10], [-0.2, 0.4, -0.3]);
  for (let s = 0; s < 8; s++) {
    const sa = (s / 8) * Math.PI * 2;
    addPetalLeaf(shrub, 0.24, 0.16, 'HerbGreen', [Math.sin(sa) * 0.18, 0.35, Math.cos(sa) * 0.18], [0.2, sa, 0], { pitch: 0.3, cup: 0.35 });
  }
  const berryOffsets = [
    [0.15, 0.42, 0.10], [-0.12, 0.38, 0.14], [0.08, 0.45, -0.12],
    [-0.15, 0.36, -0.08], [0.0, 0.48, 0.0]
  ];
  for (const [bx, by, bz] of berryOffsets) {
    addSphere(shrub, 0.045, 5, 'HerbBerry', [bx, by, bz]);
  }
  yard.add(shrub);

  const daisyGroup = new THREE.Group();
  daisyGroup.position.set(-1.8, 0.10, 1.3);
  for (let d = 0; d < 5; d++) {
    const da = (d / 5) * Math.PI * 2;
    addPetalLeaf(daisyGroup, 0.20, 0.10, 'VegGreen', [0, 0.08, 0], [0, da, 0], { pitch: 0.3, cup: 0.25 });
    addSphere(daisyGroup, 0.06, 5, 'FlowerGold', [Math.sin(da) * 0.12, 0.18 + d * 0.03, Math.cos(da) * 0.12]);
  }
  yard.add(daisyGroup);

  const violetGroup = new THREE.Group();
  violetGroup.position.set(2.2, 0.10, -0.5);
  for (let v = 0; v < 4; v++) {
    const va = (v / 4) * Math.PI * 2;
    addPetalLeaf(violetGroup, 0.18, 0.09, 'HerbGreen', [0, 0.06, 0], [0, va, 0], { pitch: 0.35, cup: 0.2 });
    addSphere(violetGroup, 0.05, 5, 'HerbFlower', [Math.sin(va) * 0.10, 0.16 + v * 0.02, Math.cos(va) * 0.10]);
  }
  yard.add(violetGroup);

  const mossGrounds = [
    [-1.2, 0.105, -0.4, 0.65],
    [-0.3, 0.105, 0.4, 0.55],
    [1.6, 0.105, -0.9, 0.60],
    [0.9, 0.105, 1.1, 0.50],
  ];
  for (const [mx, my, mz, mr] of mossGrounds) {
    addCyl(yard, mr, mr * 1.1, 0.012, 7, 'MossGreen', [mx, my, mz]);
  }

  return yard;
}

function buildYardPoultry() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_poultry';

  const shed = new THREE.Group();
  shed.position.set(0, 0.10, -0.8);

  const posts = [
    [-1.8, -1.2], [0, -1.2], [1.8, -1.2],
    [-1.8, 1.2], [-0.48, 1.2], [0.48, 1.2], [1.8, 1.2],
  ];
  for (const [px, pz] of posts) {
    addCyl(shed, 0.08, 0.09, 1.2, 6, 'WoodPillar', [px, 0.6, pz]);
    addCyl(shed, 0.12, 0.14, 0.12, 6, 'Stone', [px, 0.06, pz]);
  }
  addBox(shed, 4.0, 0.10, 2.6, 'WoodPlank', [0, 1.15, 0]);

  addBox(shed, 3.8, 1.10, 0.10, 'WoodTimber', [0, 1.70, -1.2]);
  addBox(shed, 0.10, 1.10, 2.5, 'WoodTimber', [-1.8, 1.70, 0]);
  addBox(shed, 0.10, 1.10, 2.5, 'WoodTimber', [1.8, 1.70, 0]);
  addBox(shed, 1.32, 1.10, 0.10, 'WoodTimber', [-1.14, 1.70, 1.2]);
  addBox(shed, 1.32, 1.10, 0.10, 'WoodTimber', [1.14, 1.70, 1.2]);
  addBox(shed, 1.16, 0.12, 0.12, 'WoodDark', [0, 2.20, 1.2]);
  addBox(shed, 0.96, 0.06, 0.12, 'WoodDark', [0, 1.23, 1.2]);

  addCyl(shed, 0.03, 0.03, 3.4, 6, 'WoodDark', [0, 1.60, -0.4], [0, 0, Math.PI / 2]);
  addBox(shed, 0.70, 0.12, 0.60, 'Straw', [-1.15, 1.26, -0.6]);
  addSphere(shed, 0.04, 5, 'WindowPaper', [-1.15, 1.35, -0.6]);
  addSphere(shed, 0.04, 5, 'WindowPaper', [-1.08, 1.35, -0.55]);

  const slopeAngle = Math.atan2(0.50, 1.50);
  addBox(shed, 4.4, 0.15, 1.6, 'ThatchMain', [0, 2.50, -0.75], [-slopeAngle, 0, 0]);
  addBox(shed, 4.4, 0.15, 1.6, 'ThatchMain', [0, 2.50, 0.75], [slopeAngle, 0, 0]);
  addBox(shed, 4.5, 0.12, 0.28, 'TileRidge', [0, 2.82, 0]);
  addBox(shed, 4.4, 0.06, 0.08, 'WoodDark', [0, 2.24, -1.52]);
  addBox(shed, 4.4, 0.06, 0.08, 'WoodDark', [0, 2.24, 1.52]);
  addBox(shed, 0.08, 0.08, 2.5, 'WoodDark', [-1.8, 2.25, 0]);
  addBox(shed, 0.08, 0.08, 2.5, 'WoodDark', [1.8, 2.25, 0]);

  const ladder = new THREE.Group();
  const dY = 1.10, dZ = 1.30;
  const ladderLen = Math.sqrt(dY * dY + dZ * dZ);
  const ladderAngle = Math.atan2(dY, dZ);

  ladder.position.set(0, 0.65, 1.85);
  ladder.rotation.x = ladderAngle;

  addBox(ladder, 0.54, 0.05, ladderLen, 'WoodPlank', [0, 0, 0]);
  addBox(ladder, 0.04, 0.08, ladderLen, 'WoodDark', [-0.27, 0.02, 0]);
  addBox(ladder, 0.04, 0.08, ladderLen, 'WoodDark', [0.27, 0.02, 0]);
  const stepCount = 6;
  for (let i = 0; i < stepCount; i++) {
    const rz = -ladderLen / 2 + 0.18 + i * (ladderLen - 0.36) / (stepCount - 1);
    addBox(ladder, 0.48, 0.03, 0.04, 'WoodDark', [0, 0.035, rz]);
  }
  shed.add(ladder);

  addBox(shed, 0.80, 0.10, 0.40, 'Stone', [0, 0.05, 2.50]);
  yard.add(shed);

  addBox(yard, 3.4, 0.08, 1.8, 'Straw', [0, 0.09, -0.8]);
  addBox(yard, 2.0, 0.06, 1.0, 'ThatchMain', [0, 0.15, -0.9]);

  const hayStack = new THREE.Group();
  hayStack.position.set(-2.5, 0.10, -0.6);
  addBox(hayStack, 0.95, 0.55, 0.75, 'Straw', [0, 0.275, 0]);
  addBox(hayStack, 0.96, 0.03, 0.76, 'WoodDark', [0, 0.275, 0]);
  addBox(hayStack, 0.80, 0.45, 0.60, 'ThatchMain', [0.05, 0.70, 0]);
  yard.add(hayStack);

  const swillBucket = new THREE.Group();
  swillBucket.position.set(1.4, 0.10, 1.8);
  addCyl(swillBucket, 0.25, 0.20, 0.44, 8, 'WoodPlank', [0, 0.22, 0]);
  addCyl(swillBucket, 0.26, 0.25, 0.03, 8, 'IronMetal', [0, 0.12, 0]);
  addCyl(swillBucket, 0.26, 0.26, 0.03, 8, 'IronMetal', [0, 0.38, 0]);
  addBox(swillBucket, 0.03, 0.28, 0.03, 'WoodDark', [-0.23, 0.50, 0]);
  addBox(swillBucket, 0.03, 0.28, 0.03, 'WoodDark', [0.23, 0.50, 0]);
  addBox(swillBucket, 0.48, 0.04, 0.04, 'WoodDark', [0, 0.63, 0]);
  addCyl(swillBucket, 0.23, 0.23, 0.04, 8, 'MudGround', [0, 0.38, 0]);
  addBox(swillBucket, 0.14, 0.015, 0.10, 'VegGreen', [-0.04, 0.405, 0.02]);
  addBox(swillBucket, 0.08, 0.015, 0.06, 'HerbSlice', [0.08, 0.405, -0.04]);
  addCyl(swillBucket, 0.02, 0.02, 0.50, 4, 'Bamboo', [-0.06, 0.45, 0.14], [0.3, 0, 0.2]);
  yard.add(swillBucket);

  const feeder = new THREE.Group();
  feeder.position.set(-1.3, 0.10, 1.4);
  addBox(feeder, 1.50, 0.04, 0.34, 'WoodDark', [0, 0.02, 0]);
  addBox(feeder, 1.50, 0.14, 0.04, 'WoodDark', [0, 0.09, 0.15]);
  addBox(feeder, 1.50, 0.14, 0.04, 'WoodDark', [0, 0.09, -0.15]);
  addBox(feeder, 0.04, 0.14, 0.26, 'WoodDark', [-0.73, 0.09, 0]);
  addBox(feeder, 0.04, 0.14, 0.26, 'WoodDark', [0.73, 0.09, 0]);
  addBox(feeder, 0.06, 0.04, 0.38, 'WoodTimber', [-0.60, -0.01, 0]);
  addBox(feeder, 0.06, 0.04, 0.38, 'WoodTimber', [0.60, -0.01, 0]);
  addBox(feeder, 1.40, 0.05, 0.24, 'FlowerGold', [0, 0.065, 0]);
  addBox(feeder, 0.60, 0.02, 0.18, 'CornYellow', [-0.25, 0.095, 0]);
  addBox(feeder, 0.40, 0.02, 0.14, 'VegGreen', [0.35, 0.095, 0]);
  yard.add(feeder);

  const eggBasket = new THREE.Group();
  eggBasket.position.set(-2.4, 0.10, 1.8);
  addCyl(eggBasket, 0.24, 0.18, 0.30, 8, 'Bamboo', [0, 0.15, 0]);
  for (let e = 0; e < 4; e++) {
    const ea = (e / 4) * Math.PI * 2;
    addSphere(eggBasket, 0.04, 5, 'WindowPaper', [Math.sin(ea) * 0.08, 0.27, Math.cos(ea) * 0.08]);
  }
  yard.add(eggBasket);

  return yard;
}

function buildYardPigsty() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_pigsty';

  const pen = new THREE.Group();
  pen.position.set(0, 0.10, 0);

  addBox(pen, 4.4, 0.08, 4.4, 'MudGround', [0, 0.04, 0]);
  addBox(pen, 4.8, 0.85, 0.32, 'BrickBase', [0, 0.425, -2.24]);
  addBox(pen, 0.32, 0.85, 4.8, 'BrickBase', [-2.24, 0.425, 0]);
  addBox(pen, 0.32, 0.85, 4.8, 'BrickBase', [2.24, 0.425, 0]);
  addBox(pen, 1.8, 0.85, 0.32, 'BrickBase', [-1.3, 0.425, 2.24]);
  addBox(pen, 1.8, 0.85, 0.32, 'BrickBase', [1.3, 0.425, 2.24]);
  addBox(pen, 0.06, 0.65, 0.80, 'WoodTimber', [0, 0.40, 2.24], [0, Math.PI / 2, 0]);

  const shed = new THREE.Group();
  for (const px of [-2.05, 2.05]) {
    addCyl(shed, 0.075, 0.085, 1.95, 6, 'WoodPillar', [px, 0.975, -2.15]);
  }
  for (const px of [-2.05, 2.05]) {
    addCyl(shed, 0.075, 0.085, 1.45, 6, 'WoodPillar', [px, 0.725, -0.65]);
  }
  addBox(shed, 4.40, 0.10, 0.10, 'WoodTimber', [0, 1.95, -2.15]);
  addBox(shed, 4.40, 0.10, 0.10, 'WoodTimber', [0, 1.45, -0.65]);

  const slopeLen = Math.sqrt(1.50 * 1.50 + 0.50 * 0.50);
  const slopeAngle = Math.atan2(0.50, 1.50);
  for (const rx of [-2.05, 0, 2.05]) {
    addBox(shed, 0.08, 0.08, slopeLen, 'WoodTimber', [rx, 1.70, -1.40], [slopeAngle, 0, 0]);
  }
  addBox(shed, 4.60, 0.12, 1.85, 'ThatchMain', [0, 1.78, -1.40], [slopeAngle, 0, 0]);
  addBox(shed, 4.65, 0.08, 0.10, 'TileRidge', [0, 2.04, -2.18]);
  pen.add(shed);

  addBox(pen, 3.8, 0.12, 1.4, 'Straw', [0, 0.10, -1.4]);
  addBox(pen, 1.8, 0.08, 0.8, 'ThatchMain', [-0.6, 0.18, -1.5]);

  const hayBale = new THREE.Group();
  hayBale.position.set(-1.45, 0.10, -1.65);
  addBox(hayBale, 0.85, 0.50, 0.65, 'Straw', [0, 0.25, 0]);
  addBox(hayBale, 0.86, 0.03, 0.66, 'WoodDark', [0, 0.25, 0]);
  addBox(hayBale, 0.70, 0.40, 0.50, 'ThatchMain', [0.05, 0.65, 0]);
  pen.add(hayBale);

  const trough = new THREE.Group();
  trough.position.set(0, 0.10, 1.3);
  addBox(trough, 2.2, 0.36, 0.52, 'StoneDark', [0, 0.18, 0]);
  addBox(trough, 2.26, 0.06, 0.56, 'Stone', [0, 0.35, 0]);
  addBox(trough, 2.0, 0.08, 0.38, 'MudGround', [0, 0.30, 0]);
  addBox(trough, 1.4, 0.02, 0.26, 'VegGreen', [0.2, 0.34, 0]);
  addBox(trough, 0.5, 0.02, 0.22, 'HerbSlice', [-0.6, 0.34, 0]);
  pen.add(trough);

  const hayRack = new THREE.Group();
  hayRack.position.set(2.05, 0.10, 0.2);
  addBox(hayRack, 0.06, 0.70, 1.4, 'WoodTimber', [0, 0.55, 0]);
  for (let rz = -0.55; rz <= 0.55; rz += 0.25) {
    addBox(hayRack, 0.15, 0.04, 0.04, 'WoodDark', [-0.08, 0.55, rz]);
  }
  addBox(hayRack, 0.12, 0.50, 1.2, 'VegGreen', [-0.06, 0.55, 0]);
  pen.add(hayRack);

  const waterBowl = new THREE.Group();
  waterBowl.position.set(1.5, 0.10, -0.2);
  addCyl(waterBowl, 0.32, 0.28, 0.24, 8, 'StoneDark', [0, 0.12, 0]);
  addCyl(waterBowl, 0.28, 0.28, 0.05, 8, 'Water', [0, 0.20, 0]);
  pen.add(waterBowl);

  const pBucket = new THREE.Group();
  pBucket.position.set(-1.5, 0.10, 1.8);
  addCyl(pBucket, 0.22, 0.18, 0.38, 8, 'WoodPlank', [0, 0.19, 0]);
  addCyl(pBucket, 0.20, 0.20, 0.03, 8, 'MudGround', [0, 0.32, 0]);
  addBox(pBucket, 0.02, 0.25, 0.02, 'WoodDark', [0, 0.48, 0]);
  pen.add(pBucket);

  yard.add(pen);
  return yard;
}

function buildYardCattleshed() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_cattleshed';

  const barn = new THREE.Group();
  barn.position.set(0, 0.10, -0.4);

  const posts = [[-2.4, -1.6], [0, -1.6], [2.4, -1.6], [-2.4, 1.6], [0, 1.6], [2.4, 1.6]];
  for (const [px, pz] of posts) {
    addCyl(barn, 0.10, 0.12, 2.20, 8, 'WoodPillar', [px, 1.17, pz]);
    addCyl(barn, 0.16, 0.18, 0.14, 8, 'Stone', [px, 0.07, pz]);
  }

  addBox(barn, 5.4, 0.16, 0.16, 'WoodTimber', [0, 2.27, -1.6]);
  addBox(barn, 5.4, 0.16, 0.16, 'WoodTimber', [0, 2.27, 1.6]);
  for (const px of [-2.4, 0, 2.4]) {
    addBox(barn, 0.16, 0.16, 3.2, 'WoodTimber', [px, 2.27, 0]);
    addBox(barn, 0.12, 0.12, 3.2, 'WoodTimber', [px, 1.25, 0]);
  }

  const slopeAngle = Math.atan2(0.50, 1.60);
  const rafterLen = Math.sqrt(1.60 * 1.60 + 0.50 * 0.50);
  for (const px of [-2.4, 0, 2.4]) {
    addBox(barn, 0.12, 0.50, 0.12, 'WoodTimber', [px, 2.60, 0]);
    addBox(barn, 0.08, 0.08, rafterLen, 'WoodTimber', [px, 2.60, -0.80], [-slopeAngle, 0, 0]);
    addBox(barn, 0.08, 0.08, rafterLen, 'WoodTimber', [px, 2.60, 0.80], [slopeAngle, 0, 0]);
  }

  addBox(barn, 5.5, 0.12, 0.12, 'WoodTimber', [0, 2.85, 0]);
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.60, -0.80]);
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.60, 0.80]);
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.35, -1.60]);
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.35, 1.60]);

  const roofLen = Math.sqrt(1.90 * 1.90 + 0.594 * 0.594);
  addBox(barn, 5.8, 0.16, roofLen, 'ThatchMain', [0, 2.62, -0.95], [-slopeAngle, 0, 0]);
  addBox(barn, 5.8, 0.16, roofLen, 'ThatchMain', [0, 2.62, 0.95], [slopeAngle, 0, 0]);
  addBox(barn, 5.85, 0.14, 0.36, 'TileRidge', [0, 2.95, 0]);
  addBox(barn, 5.8, 0.06, 0.08, 'WoodDark', [0, 2.32, -1.92]);
  addBox(barn, 5.8, 0.06, 0.08, 'WoodDark', [0, 2.32, 1.92]);

  addBox(barn, 2.15, 1.15, 0.06, 'WoodPlank', [-1.2, 0.675, -1.6]);
  addBox(barn, 2.15, 1.15, 0.06, 'WoodPlank', [1.2, 0.675, -1.6]);

  const hayRack = new THREE.Group();
  hayRack.position.set(-1.2, 0, -1.05);
  for (const lx of [-0.95, 0.95]) {
    for (const lz of [-0.24, 0.24]) {
      addCyl(hayRack, 0.035, 0.045, 1.05, 6, 'WoodDark', [lx, 0.525, lz]);
    }
  }
  addBox(hayRack, 2.05, 0.08, 0.54, 'WoodTimber', [0, 0.38, 0]);
  addBox(hayRack, 2.05, 0.06, 0.06, 'WoodDark', [0, 1.02, 0.24]);
  addBox(hayRack, 2.05, 0.06, 0.06, 'WoodDark', [0, 1.02, -0.24]);
  for (let i = -0.80; i <= 0.80; i += 0.23) {
    addCyl(hayRack, 0.018, 0.018, 0.72, 4, 'WoodDark', [i, 0.70, 0.24], [-0.15, 0, 0]);
  }
  addBox(hayRack, 1.85, 0.54, 0.44, 'Straw', [0, 0.69, 0]);
  addBox(hayRack, 1.70, 0.06, 0.36, 'VegGreen', [0, 0.98, 0]);
  barn.add(hayRack);

  addBox(barn, 2.3, 0.06, 1.4, 'Straw', [-1.2, 0.03, -0.7]);
  addBox(barn, 1.2, 0.04, 0.8, 'ThatchMain', [-1.0, 0.08, -0.6]);

  const feedTrough = new THREE.Group();
  feedTrough.position.set(1.2, 0, -1.05);
  addBox(feedTrough, 0.24, 0.22, 0.48, 'Stone', [-0.85, 0.11, 0]);
  addBox(feedTrough, 0.24, 0.22, 0.48, 'Stone', [0.85, 0.11, 0]);
  addBox(feedTrough, 2.10, 0.28, 0.50, 'WoodTimber', [0, 0.34, 0]);
  addBox(feedTrough, 1.95, 0.06, 0.38, 'MudGround', [0, 0.46, 0]);
  addBox(feedTrough, 1.40, 0.02, 0.26, 'VegGreen', [0.2, 0.495, 0]);
  addBox(feedTrough, 0.60, 0.02, 0.20, 'FlowerGold', [-0.5, 0.495, 0]);
  barn.add(feedTrough);

  const waterTrough = new THREE.Group();
  waterTrough.position.set(1.2, 0, 0.85);
  addBox(waterTrough, 2.0, 0.42, 0.62, 'StoneDark', [0, 0.21, 0]);
  addBox(waterTrough, 2.06, 0.06, 0.68, 'Stone', [0, 0.41, 0]);
  addBox(waterTrough, 1.86, 0.06, 0.48, 'Water', [0, 0.38, 0]);
  barn.add(waterTrough);

  const post1 = new THREE.Group();
  post1.position.set(-1.2, 0, 0.85);
  addCyl(post1, 0.09, 0.10, 1.05, 6, 'WoodDark', [0, 0.525, 0]);
  addCyl(post1, 0.14, 0.16, 0.10, 6, 'Stone', [0, 0.05, 0]);
  addCyl(post1, 0.04, 0.04, 0.04, 8, 'BrassMetal', [0, 0.88, 0], [0, 0, Math.PI / 2]);
  addCyl(post1, 0.11, 0.11, 0.06, 6, 'ThatchMain', [0, 0.75, 0]);
  barn.add(post1);

  const bell = new THREE.Group();
  bell.position.set(0, 1.75, 1.6);
  addCyl(bell, 0.015, 0.015, 0.12, 4, 'WoodDark', [0, 0.04, 0.13]);
  addCone(bell, 0.06, 0.10, 6, 'BrassMetal', [0, -0.05, 0.13], [Math.PI, 0, 0]);
  barn.add(bell);

  const basket = new THREE.Group();
  basket.position.set(-2.4, 1.45, 0);
  addCyl(basket, 0.20, 0.14, 0.30, 8, 'Bamboo', [0.25, -0.15, 0]);
  addCyl(basket, 0.18, 0.18, 0.04, 6, 'VegGreen', [0.25, -0.02, 0]);
  barn.add(basket);

  const pitchfork = new THREE.Group();
  pitchfork.position.set(-2.35, 0, -1.45);
  pitchfork.rotation.set(0.18, 0, -0.12);
  addCyl(pitchfork, 0.02, 0.02, 1.65, 4, 'Bamboo', [0, 0.80, 0]);
  addBox(pitchfork, 0.24, 0.04, 0.04, 'IronMetal', [0, 1.58, 0]);
  for (const fx of [-0.09, 0, 0.09]) {
    addCyl(pitchfork, 0.008, 0.01, 0.26, 3, 'IronMetal', [fx, 1.72, 0]);
  }
  barn.add(pitchfork);

  const hayBale = new THREE.Group();
  hayBale.position.set(-3.1, 0.10, -0.7);
  addBox(hayBale, 0.90, 0.50, 0.70, 'Straw', [0, 0.25, 0]);
  addBox(hayBale, 0.91, 0.03, 0.71, 'WoodDark', [0, 0.25, 0]);
  addBox(hayBale, 0.80, 0.42, 0.60, 'Straw', [0.05, 0.70, 0.05], [0, 0.2, 0]);
  addBox(hayBale, 0.81, 0.03, 0.61, 'WoodDark', [0.05, 0.70, 0.05], [0, 0.2, 0]);
  yard.add(hayBale);

  const bucket = new THREE.Group();
  bucket.position.set(2.7, 0.10, 1.4);
  addCyl(bucket, 0.22, 0.18, 0.36, 8, 'WoodPlank', [0, 0.18, 0]);
  addCyl(bucket, 0.23, 0.22, 0.025, 8, 'IronMetal', [0, 0.10, 0]);
  addCyl(bucket, 0.23, 0.23, 0.025, 8, 'IronMetal', [0, 0.30, 0]);
  addBox(bucket, 0.02, 0.24, 0.02, 'WoodDark', [0, 0.44, 0]);
  addCyl(bucket, 0.20, 0.20, 0.03, 8, 'Water', [0, 0.31, 0]);
  yard.add(bucket);

  yard.add(barn);
  return yard;
}

function buildYardVeggie() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_veggie';

  const ridges = [-2.4, -0.8, 0.8, 2.4];
  for (const rz of ridges) {
    addBox(yard, 6.4, 0.18, 1.0, 'Ground', [0, 0.19, rz]);
    addBox(yard, 6.2, 0.06, 0.9, 'MudGround', [0, 0.26, rz]);
    addBox(yard, 6.6, 0.20, 0.08, 'BrickBase', [0, 0.20, rz - 0.5]);
    addBox(yard, 6.6, 0.20, 0.08, 'BrickBase', [0, 0.20, rz + 0.5]);

    if (rz === -2.4) {
      for (let rx = -2.55; rx <= 2.55; rx += 0.85) {
        const cab = new THREE.Group();
        cab.position.set(rx, 0.28, rz);
        addCyl(cab, 0.24, 0.32, 0.05, 6, 'MudGround', [0, 0.025, 0]);
        addCyl(cab, 0.07, 0.09, 0.06, 6, 'VegTurnip', [0, 0.06, 0]);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + (rx * 0.5);
          const px = Math.sin(a) * 0.06;
          const pz = Math.cos(a) * 0.06;
          addPetalLeaf(cab, 0.26, 0.18, 'VegGreen', [px, 0.06, pz], [0, a, 0], { pitch: 0.18, cup: 0.38 });
        }
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.4 + (rx * 0.5);
          const px = Math.sin(a) * 0.035;
          const pz = Math.cos(a) * 0.035;
          addPetalLeaf(cab, 0.20, 0.15, 'VegGreen', [px, 0.08, pz], [0, a, 0], { pitch: 0.45, cup: 0.42 });
        }
        addSphere(cab, 0.11, 6, 'VegGreen', [0, 0.12, 0]);
        yard.add(cab);
      }
    } else if (rz === -0.8) {
      const trellis = new THREE.Group();
      trellis.position.set(0, 0, rz);
      const aPolePositions = [-2.55, -1.70, -0.85, 0.0, 0.85, 1.70, 2.55];
      for (const px of aPolePositions) {
        addCyl(trellis, 0.022, 0.024, 1.48, 5, 'Bamboo', [px, 0.98, -0.19], [-0.317, 0, 0]);
        addCyl(trellis, 0.022, 0.024, 1.48, 5, 'Bamboo', [px, 0.98, 0.19], [0.317, 0, 0]);
        addCyl(trellis, 0.034, 0.034, 0.06, 5, 'WoodDark', [px, 1.58, 0]);
        addBox(trellis, 0.08, 0.06, 0.08, 'MudGround', [px, 0.28, -0.42]);
        addBox(trellis, 0.08, 0.06, 0.08, 'MudGround', [px, 0.28, 0.42]);
      }
      addCyl(trellis, 0.025, 0.025, 5.8, 6, 'Bamboo', [0, 1.58, 0], [0, 0, Math.PI / 2]);
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 1.22, -0.11], [0, 0, Math.PI / 2]);
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 0.82, -0.24], [0, 0, Math.PI / 2]);
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 1.22, 0.11], [0, 0, Math.PI / 2]);
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 0.82, 0.24], [0, 0, Math.PI / 2]);
      for (let i = 0; i < aPolePositions.length; i++) {
        const px = aPolePositions[i];
        addCyl(trellis, 0.010, 0.012, 1.40, 4, 'HerbGreen', [px + 0.02, 0.95, -0.18], [-0.31, 0.1, 0.05]);
        addCyl(trellis, 0.010, 0.012, 1.40, 4, 'HerbGreen', [px - 0.02, 0.95, 0.18], [0.31, -0.1, -0.05]);
      }
      for (const px of aPolePositions) {
        addPetalLeaf(trellis, 0.24, 0.18, 'VegGreen', [px, 0.84, -0.24], [-0.2, 0.4, 0], { pitch: 0.28, cup: 0.35 });
        addPetalLeaf(trellis, 0.22, 0.16, 'HerbGreen', [px + 0.08, 0.80, -0.25], [-0.4, -0.6, 0.2], { pitch: 0.2, cup: 0.4 });
        addPetalLeaf(trellis, 0.24, 0.18, 'VegGreen', [px, 0.84, 0.24], [0.2, -0.4, 0], { pitch: 0.28, cup: 0.35 });
        addPetalLeaf(trellis, 0.22, 0.16, 'HerbGreen', [px - 0.08, 0.80, 0.25], [0.4, 0.6, -0.2], { pitch: 0.2, cup: 0.4 });
        addPetalLeaf(trellis, 0.25, 0.19, 'VegGreen', [px - 0.05, 1.24, -0.12], [-0.15, 0.3, -0.1], { pitch: 0.32, cup: 0.35 });
        addPetalLeaf(trellis, 0.23, 0.17, 'HerbGreen', [px + 0.06, 1.22, 0.12], [0.15, -0.3, 0.1], { pitch: 0.32, cup: 0.35 });
        addPetalLeaf(trellis, 0.26, 0.18, 'VegGreen', [px, 1.60, 0], [0, px * 0.8, 0], { pitch: 0.15, cup: 0.4 });
      }
      const cucumberConfigs = [
        { x: -1.9, z: -0.11, yTop: 1.22 },
        { x: -0.4, z: 0.11, yTop: 1.22 },
        { x: 0.6, z: -0.11, yTop: 1.22 },
        { x: 2.0, z: 0.11, yTop: 1.22 },
      ];
      for (const cfg of cucumberConfigs) {
        const cGrp = new THREE.Group();
        cGrp.position.set(cfg.x, cfg.yTop, cfg.z);
        addCyl(cGrp, 0.007, 0.007, 0.12, 4, 'HerbGreen', [0, -0.06, 0]);
        addCyl(cGrp, 0.038, 0.034, 0.32, 6, 'PlantGreen', [0, -0.26, 0]);
        addCone(cGrp, 0.038, 0.07, 5, 'FlowerGold', [0, -0.44, 0]);
        trellis.add(cGrp);
      }
      yard.add(trellis);
    } else if (rz === 0.8) {
      for (let rx = -2.4; rx <= 2.4; rx += 0.8) {
        const rGrp = new THREE.Group();
        rGrp.position.set(rx, 0.28, rz);
        addCyl(rGrp, 0.09, 0.05, 0.22, 6, 'VegTurnip', [0, 0.06, 0]);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          addPetalLeaf(rGrp, 0.24, 0.12, 'PlantBright', [Math.sin(a) * 0.03, 0.14, Math.cos(a) * 0.03], [0.35, a, 0]);
        }
        yard.add(rGrp);
      }
    } else {
      for (let rx = -2.2; rx <= 2.2; rx += 1.1) {
        const pGrp = new THREE.Group();
        pGrp.position.set(rx, 0.28, rz);
        addCyl(pGrp, 0.28, 0.28, 0.18, 8, 'FlowerGold', [0, 0.09, 0]);
        addCyl(pGrp, 0.03, 0.03, 0.10, 4, 'PlantGreen', [0, 0.22, 0]);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          addPetalLeaf(pGrp, 0.25, 0.20, 'PlantGreen', [Math.sin(a) * 0.22, 0.04, Math.cos(a) * 0.22], [0, a, 0]);
        }
        yard.add(pGrp);
      }
    }
  }

  const well = new THREE.Group();
  well.position.set(3.1, 0.10, 3.1);
  addCyl(well, 0.55, 0.58, 0.55, 10, 'Stone', [0, 0.275, 0]);
  addCyl(well, 0.45, 0.45, 0.45, 10, 'Water', [0, 0.35, 0]);
  addCyl(well, 0.04, 0.04, 1.4, 4, 'WoodDark', [-0.45, 0.70, 0]);
  addCyl(well, 0.04, 0.04, 1.4, 4, 'WoodDark', [0.45, 0.70, 0]);
  addBox(well, 1.0, 0.06, 0.06, 'WoodDark', [0, 1.38, 0]);
  addCyl(well, 0.08, 0.08, 0.45, 6, 'WoodPlank', [0, 1.25, 0], [0, 0, Math.PI / 2]);
  addCyl(well, 0.16, 0.13, 0.28, 6, 'WoodPlank', [0.1, 0.70, 0]);
  yard.add(well);

  const bucket = new THREE.Group();
  bucket.position.set(2.2, 0.10, 3.1);
  addCyl(bucket, 0.22, 0.18, 0.36, 8, 'WoodPlank', [0, 0.18, 0]);
  addCyl(bucket, 0.20, 0.20, 0.03, 8, 'Water', [0, 0.31, 0]);
  addBox(bucket, 0.02, 0.24, 0.02, 'WoodDark', [0, 0.44, 0]);
  yard.add(bucket);

  return yard;
}

function buildYardHerb() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_herb';

  const bed = new THREE.Group();
  bed.position.set(-1.4, 0.10, 0);

  addBox(bed, 3.8, 0.20, 3.8, 'Stone', [0, 0.10, 0]);
  addBox(bed, 3.4, 0.12, 3.4, 'MudGround', [0, 0.18, 0]);

  addBox(bed, 2.1, 0.20, 2.1, 'StoneDark', [0, 0.28, 0]);
  addBox(bed, 1.8, 0.12, 1.8, 'Ground', [0, 0.38, 0]);

  for (const lx of [-0.5, 0, 0.5]) {
    addBox(bed, 0.32, 0.04, 1.6, 'MudGround', [lx, 0.44, 0]);
  }

  addCyl(bed, 0.14, 0.18, 0.25, 6, 'WoodDark', [-0.3, 0.52, -0.2], [0.2, 0.1, -0.15]);
  const lingzhiData = [
    { x: -0.32, y: 0.62, z: -0.15, r: 0.18, mat: 'HerbFlower' },
    { x: -0.22, y: 0.68, z: -0.28, r: 0.14, mat: 'HerbFlower' },
    { x: -0.38, y: 0.56, z: -0.22, r: 0.12, mat: 'HerbBerry' },
  ];
  for (const lz of lingzhiData) {
    addCyl(bed, lz.r, lz.r * 0.7, 0.03, 6, lz.mat, [lz.x, lz.y, lz.z], [0.15, 0, 0.1]);
    addCyl(bed, lz.r * 1.05, lz.r * 1.05, 0.015, 6, 'FlowerGold', [lz.x, lz.y - 0.01, lz.z], [0.15, 0, 0.1]);
  }

  const ginsengs = [
    { x: 0.35, z: 0.30, h: 0.36 },
    { x: 0.20, z: -0.25, h: 0.40 },
    { x: -0.25, z: 0.35, h: 0.32 },
  ];
  for (const gs of ginsengs) {
    addCyl(bed, 0.02, 0.02, gs.h, 4, 'HerbGreen', [gs.x, 0.44 + gs.h / 2, gs.z]);
    addCone(bed, 0.22, 0.12, 6, 'HerbGreen', [gs.x, 0.44 + gs.h, gs.z], [Math.PI, 0, 0]);
    addSphere(bed, 0.05, 5, 'HerbBerry', [gs.x, 0.44 + gs.h + 0.07, gs.z]);
  }

  for (const gx of [-1.1, -0.3, 0.5, 1.1]) {
    addCone(bed, 0.20, 0.28, 5, 'VegGreen', [gx, 0.32, -1.2]);
    addSphere(bed, 0.07, 4, 'FlowerGold', [gx, 0.46, -1.2]);
  }
  for (const ax of [-1.1, -0.4, 0.4, 1.1]) {
    addCone(bed, 0.22, 0.30, 5, 'HerbGreen', [ax, 0.33, 1.2]);
    addCone(bed, 0.15, 0.22, 5, 'VegGreen', [ax + 0.06, 0.38, 1.2 + 0.06]);
  }
  for (const dz of [-0.5, 0.5]) {
    addCone(bed, 0.18, 0.24, 5, 'HerbGreen', [-1.2, 0.30, dz]);
    addSphere(bed, 0.05, 4, 'HerbBerry', [-1.2, 0.42, dz]);
    addCone(bed, 0.18, 0.24, 5, 'HerbGreen', [1.2, 0.30, dz]);
    addSphere(bed, 0.05, 4, 'HerbFlower', [1.2, 0.42, dz]);
  }

  const signs = [
    { x: -0.8, z: 0.95 },
    { x: 0.8, z: -0.95 },
    { x: 0.8, z: 0.95 },
    { x: -0.8, z: -0.95 },
  ];
  for (const sg of signs) {
    addCyl(bed, 0.02, 0.02, 0.32, 4, 'WoodDark', [sg.x, 0.32, sg.z]);
    addBox(bed, 0.14, 0.10, 0.02, 'WoodLight', [sg.x, 0.44, sg.z], [0, 0.3, 0]);
  }

  const hoe = new THREE.Group();
  hoe.position.set(1.65, 0.10, -0.6);
  hoe.rotation.set(0.2, 0.3, -0.4);
  addCyl(hoe, 0.02, 0.02, 0.95, 4, 'WoodPillar', [0, 0.45, 0]);
  addBox(hoe, 0.14, 0.08, 0.04, 'IronMetal', [0, 0.92, 0.04]);
  bed.add(hoe);

  yard.add(bed);

  const rack = new THREE.Group();
  rack.position.set(1.8, 0.10, -0.6);

  const rackPosts = [
    [-1.15, -0.55], [0, -0.55], [1.15, -0.55],
    [-1.15, 0.55], [0, 0.55], [1.15, 0.55],
  ];
  for (const [px, pz] of rackPosts) {
    addCyl(rack, 0.045, 0.055, 1.55, 6, 'WoodDark', [px, 0.775, pz]);
    addCyl(rack, 0.08, 0.09, 0.10, 6, 'Stone', [px, 0.05, pz]);
  }

  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 0.82, -0.55]);
  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 0.82, 0.55]);
  for (let bx = -1.0; bx <= 1.0; bx += 0.5) {
    addBox(rack, 0.05, 0.05, 1.20, 'WoodTimber', [bx, 0.86, 0]);
  }

  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 1.30, -0.55]);
  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 1.30, 0.55]);
  for (let bx = -1.0; bx <= 1.0; bx += 0.5) {
    addBox(rack, 0.05, 0.05, 1.20, 'WoodTimber', [bx, 1.34, 0]);
  }

  addBox(rack, 0.04, 0.90, 0.04, 'WoodDark', [-1.15, 1.05, 0], [0.7, 0, 0]);
  addBox(rack, 0.04, 0.90, 0.04, 'WoodDark', [1.15, 1.05, 0], [-0.7, 0, 0]);

  const tray1 = new THREE.Group();
  tray1.position.set(-0.60, 0.885, 0);
  addCyl(tray1, 0.46, 0.44, 0.03, 12, 'Bamboo', [0, 0.015, 0]);
  addCyl(tray1, 0.48, 0.46, 0.06, 12, 'WoodLight', [0, 0.03, 0]);
  addCyl(tray1, 0.42, 0.42, 0.015, 10, 'HerbSlice', [0, 0.035, 0]);
  for (let s = 0; s < 8; s++) {
    const sa = (s / 8) * Math.PI * 2;
    addBox(tray1, 0.08, 0.015, 0.05, 'HerbSlice', [Math.sin(sa) * 0.26, 0.045, Math.cos(sa) * 0.26], [0, sa, 0]);
  }
  rack.add(tray1);

  const tray2 = new THREE.Group();
  tray2.position.set(0.60, 0.885, 0);
  addCyl(tray2, 0.46, 0.44, 0.03, 12, 'Bamboo', [0, 0.015, 0]);
  addCyl(tray2, 0.48, 0.46, 0.06, 12, 'WoodLight', [0, 0.03, 0]);
  addCyl(tray2, 0.42, 0.42, 0.015, 10, 'HerbBerry', [0, 0.035, 0]);
  for (let s = 0; s < 10; s++) {
    const sa = (s / 10) * Math.PI * 2 + 0.3;
    addSphere(tray2, 0.035, 4, 'HerbBerry', [Math.sin(sa) * 0.28, 0.045, Math.cos(sa) * 0.28]);
  }
  rack.add(tray2);

  const tray3 = new THREE.Group();
  tray3.position.set(0.0, 1.365, 0);
  addCyl(tray3, 0.52, 0.50, 0.03, 12, 'Bamboo', [0, 0.015, 0]);
  addCyl(tray3, 0.54, 0.52, 0.06, 12, 'WoodLight', [0, 0.03, 0]);
  addCyl(tray3, 0.48, 0.48, 0.015, 10, 'HerbFlower', [0, 0.035, 0]);
  for (let s = 0; s < 8; s++) {
    const sa = (s / 8) * Math.PI * 2;
    addSphere(tray3, 0.045, 4, 'FlowerGold', [Math.sin(sa) * 0.30, 0.045, Math.cos(sa) * 0.30]);
  }
  rack.add(tray3);

  const hangSpots = [
    [-1.0, 1.25, 0.55],
    [-0.4, 1.25, 0.55],
    [0.4, 1.25, 0.55],
    [1.0, 1.25, 0.55],
  ];
  for (const [hx, hy, hz] of hangSpots) {
    addCyl(rack, 0.01, 0.01, 0.10, 3, 'WoodLight', [hx, hy - 0.05, hz]);
    addCone(rack, 0.08, 0.25, 5, 'HerbGreen', [hx, hy - 0.20, hz]);
  }
  yard.add(rack);

  const bench = new THREE.Group();
  bench.position.set(1.8, 0.10, 1.6);
  addBox(bench, 1.30, 0.08, 0.40, 'WoodTimber', [0, 0.38, 0]);
  for (const bx of [-0.52, 0.52]) {
    for (const bz of [-0.14, 0.14]) {
      addCyl(bench, 0.035, 0.04, 0.38, 5, 'WoodDark', [bx, 0.19, bz], [0, 0, bx > 0 ? -0.1 : 0.1]);
    }
  }
  addBox(bench, 0.45, 0.04, 0.06, 'IronMetal', [-0.20, 0.44, 0]);
  addCyl(bench, 0.02, 0.02, 0.45, 4, 'WoodDark', [0.10, 0.47, 0], [0, 0, -0.4]);
  addBox(bench, 0.32, 0.03, 0.26, 'Bamboo', [0.38, 0.43, 0]);
  addBox(bench, 0.24, 0.02, 0.18, 'HerbSlice', [0.38, 0.45, 0]);
  yard.add(bench);

  // 悬壶百草药苑：青石储水大水缸与长柄药勺 (消除重叠
  const mortar = new THREE.Group();
  mortar.position.set(0.65, 0.10, 2.2);
  addWaterVat(mortar, {
    rOuterTop: 0.34,
    rOuterBot: 0.26,
    rInnerTop: 0.26,
    h: 0.44,
    segs: 8,
    vatMat: 'StoneDark',
    rimMat: 'Stone',
    waterMat: 'Water',
    waterLevel: 0.37,
  });
  // 水面漂浮微许药草花瓣与草叶 (位于水面 y = 0
  addSphere(mortar, 0.02, 4, 'FlowerGold', [0.04, 0.375, -0.03]);
  addSphere(mortar, 0.02, 4, 'HerbFlower', [-0.03, 0.375, 0.04]);
  // 搁在缸沿的深色实木药水勺 (斜插缸内，手柄外挑)
  addCyl(mortar, 0.032, 0.026, 0.58, 6, 'WoodDark', [0.07, 0.42, 0.07], [0.38, 0, -0.38]);
  yard.add(mortar);

  const hBasket = new THREE.Group();
  hBasket.position.set(0.05, 0.10, 2.45);
  hBasket.rotation.set(0.15, 0.4, -0.2);
  addCyl(hBasket, 0.24, 0.18, 0.45, 8, 'Bamboo', [0, 0.225, 0]);
  addCone(hBasket, 0.22, 0.18, 6, 'VegGreen', [0, 0.48, 0]);
  yard.add(hBasket);

  return yard;
}

function buildYardGarden() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_garden';

  const poolX = -1.35, poolZ = -1.15;
  addCyl(yard, 1.50, 1.50, 0.06, 16, 'StoneDark', [poolX, 0.13, poolZ]);

  const curbR = 1.62;
  const curbCount = 16;
  for (let i = 0; i < curbCount; i++) {
    const a = (i / curbCount) * Math.PI * 2;
    const cx = poolX + Math.sin(a) * curbR;
    const cz = poolZ + Math.cos(a) * curbR;
    addBox(yard, 0.68, 0.24, 0.36, 'Stone', [cx, 0.22, cz], [0, a, 0]);
  }

  addCyl(yard, 1.48, 1.48, 0.08, 16, 'Water', [poolX, 0.22, poolZ]);

  const lilyPads = [
    { x: poolX - 0.72, z: poolZ - 0.50, r: 0.24, flower: true },
    { x: poolX - 0.50, z: poolZ - 0.75, r: 0.18, flower: false },
    { x: poolX + 0.65, z: poolZ - 0.55, r: 0.22, flower: true },
    { x: poolX + 0.80, z: poolZ - 0.30, r: 0.16, flower: false },
    { x: poolX - 0.40, z: poolZ + 0.80, r: 0.20, flower: false },
    { x: poolX + 0.55, z: poolZ + 0.60, r: 0.22, flower: true },
  ];
  for (const lp of lilyPads) {
    addCyl(yard, lp.r, lp.r, 0.015, 7, 'LotusPad', [lp.x, 0.268, lp.z]);
    if (lp.flower) {
      addCone(yard, 0.06, 0.09, 5, 'FlowerRed', [lp.x + 0.04, 0.315, lp.z + 0.03]);
      addSphere(yard, 0.025, 4, 'FlowerGold', [lp.x + 0.04, 0.36, lp.z + 0.03]);
    }
  }

  const fishData = [
    { x: poolX + 0.35, z: poolZ + 0.20, rot: 0.8 },
    { x: poolX - 0.30, z: poolZ - 0.10, rot: -1.2 },
    { x: poolX + 0.10, z: poolZ + 0.65, rot: 2.4 },
  ];
  for (const f of fishData) {
    const fishGroup = new THREE.Group();
    fishGroup.position.set(f.x, 0.252, f.z);
    fishGroup.rotation.y = f.rot;
    addBox(fishGroup, 0.05, 0.025, 0.16, 'KoiOrange', [0, 0, 0]);
    addCone(fishGroup, 0.04, 0.08, 3, 'FlowerRed', [0, 0, -0.11], [Math.PI / 2, 0, 0]);
    yard.add(fishGroup);
  }

  const flume = new THREE.Group();
  flume.position.set(poolX - 1.25, 0.10, poolZ - 1.25);
  addCyl(flume, 0.03, 0.03, 0.60, 5, 'Bamboo', [-0.08, 0.30, 0], [0, 0, 0.25]);
  addCyl(flume, 0.03, 0.03, 0.60, 5, 'Bamboo', [0.08, 0.30, 0], [0, 0, -0.25]);
  addCyl(flume, 0.04, 0.035, 0.90, 5, 'Bamboo', [0.25, 0.42, 0.25], [0.4, 0.8, -0.3]);
  yard.add(flume);

  const rock = new THREE.Group();
  rock.position.set(poolX + 0.05, 0.18, poolZ + 0.05);
  addBox(rock, 0.85, 0.32, 0.75, 'StoneDark', [0, 0.16, 0], [0.05, 0.2, -0.05]);
  addBox(rock, 0.48, 1.60, 0.42, 'StoneDark', [-0.08, 0.90, -0.05], [-0.08, 0.18, 0.10]);
  addBox(rock, 0.40, 1.15, 0.36, 'StoneDark', [0.32, 0.68, 0.12], [0.12, -0.22, -0.08]);
  addBox(rock, 0.52, 0.48, 0.32, 'StoneDark', [-0.26, 0.72, 0.18], [0.22, 0.1, -0.25]);
  addBox(rock, 0.22, 0.28, 0.45, 'InteriorVoid', [-0.02, 0.65, 0], [0.1, 0.5, 0]);
  addCone(rock, 0.26, 0.42, 5, 'StoneDark', [-0.06, 1.80, -0.04], [0.08, 0.15, -0.05]);
  addBox(rock, 0.16, 0.10, 0.20, 'MossGreen', [-0.22, 0.42, 0.15], [0.1, 0.2, 0]);
  addBox(rock, 0.18, 0.08, 0.16, 'MossGreen', [0.25, 0.52, -0.10], [-0.1, -0.2, 0]);

  const pine = new THREE.Group();
  pine.position.set(0.25, 1.15, -0.12);
  addCyl(pine, 0.035, 0.05, 0.55, 4, 'WoodDark', [0.15, 0.10, -0.10], [0.6, 0.4, 0.8]);
  addCyl(pine, 0.26, 0.20, 0.09, 6, 'VegGreen', [0.35, 0.25, -0.18]);
  addCyl(pine, 0.20, 0.15, 0.07, 6, 'VegGreen', [0.45, 0.16, -0.08]);
  rock.add(pine);
  yard.add(rock);

  const pathCoords = [
    [-0.2, 0.115, 2.8],
    [0.2, 0.115, 2.2],
    [0.6, 0.115, 1.7],
    [1.1, 0.115, 1.3],
    [0.3, 0.115, 0.8],
    [-0.2, 0.115, 0.5],
    [-0.6, 0.115, 0.2],
    [-1.0, 0.115, 0.4],
  ];
  for (let idx = 0; idx < pathCoords.length; idx++) {
    const [px, py, pz] = pathCoords[idx];
    const pw = 0.55 + (idx % 2) * 0.12;
    const pd = 0.42 + ((idx + 1) % 2) * 0.08;
    addBox(yard, pw, 0.03, pd, 'Stone', [px, py, pz], [0, 0.2 * idx, 0]);
  }

  const table = new THREE.Group();
  table.position.set(1.5, 0.10, 1.1);
  addBox(table, 0.70, 0.08, 0.70, 'StoneDark', [0, 0.04, 0]);
  addCyl(table, 0.20, 0.25, 0.60, 8, 'Stone', [0, 0.38, 0]);
  addCyl(table, 0.78, 0.72, 0.06, 8, 'StoneDark', [0, 0.69, 0]);
  addCyl(table, 0.74, 0.78, 0.06, 8, 'Stone', [0, 0.74, 0]);

  addBox(table, 0.46, 0.025, 0.34, 'WoodDark', [0, 0.782, 0]);
  addCyl(table, 0.065, 0.055, 0.11, 7, 'Celadon', [-0.08, 0.85, 0]);
  addSphere(table, 0.04, 5, 'Celadon', [-0.08, 0.91, 0]);
  addBox(table, 0.02, 0.09, 0.08, 'WoodDark', [-0.08, 0.94, 0]);
  addCyl(table, 0.038, 0.025, 0.045, 6, 'Celadon', [0.10, 0.815, -0.06]);
  addCyl(table, 0.038, 0.025, 0.045, 6, 'Celadon', [0.10, 0.815, 0.06]);

  const stoolCoords = [[-0.95, 0], [0.95, 0], [0, -0.95], [0, 0.95]];
  for (const [sx, sz] of stoolCoords) {
    addCyl(table, 0.19, 0.17, 0.38, 8, 'Stone', [sx, 0.19, sz]);
    addCyl(table, 0.21, 0.21, 0.08, 8, 'StoneDark', [sx, 0.19, sz]);
    addCyl(table, 0.18, 0.18, 0.04, 8, 'DoorRedDark', [sx, 0.40, sz]);
  }
  yard.add(table);

  const grove = new THREE.Group();
  grove.position.set(-2.8, 0.10, -2.8);
  const bambooData = [
    { x: -0.4, z: -0.3, h: 3.2 },
    { x: 0.1, z: -0.4, h: 2.8 },
    { x: -0.3, z: 0.2, h: 3.0 },
    { x: 0.3, z: 0.1, h: 2.6 },
    { x: -0.6, z: 0.0, h: 2.5 },
    { x: 0.0, z: 0.5, h: 2.7 },
    { x: 0.5, z: -0.2, h: 3.1 },
  ];
  for (const b of bambooData) {
    addCyl(grove, 0.038, 0.045, b.h, 5, 'Bamboo', [b.x, b.h / 2, b.z]);
    addCyl(grove, 0.048, 0.048, 0.03, 5, 'WoodDark', [b.x, b.h * 0.45, b.z]);
    addCyl(grove, 0.046, 0.046, 0.03, 5, 'WoodDark', [b.x, b.h * 0.72, b.z]);
    addCone(grove, 0.45, 0.80, 5, 'VegGreen', [b.x, b.h - 0.2, b.z]);
    addCone(grove, 0.35, 0.60, 5, 'HerbGreen', [b.x + 0.05, b.h - 0.7, b.z + 0.05]);
  }

  const lantern = new THREE.Group();
  lantern.position.set(0.45, 0, 0.45);
  addCyl(lantern, 0.26, 0.30, 0.10, 6, 'Stone', [0, 0.05, 0]);
  addCyl(lantern, 0.11, 0.13, 0.45, 6, 'StoneDark', [0, 0.32, 0]);
  addCyl(lantern, 0.24, 0.16, 0.10, 6, 'Stone', [0, 0.58, 0]);
  addBox(lantern, 0.26, 0.24, 0.26, 'StoneDark', [0, 0.74, 0]);
  addBox(lantern, 0.20, 0.18, 0.20, 'LanternLight', [0, 0.74, 0]);
  addCone(lantern, 0.38, 0.16, 6, 'Stone', [0, 0.93, 0]);
  addSphere(lantern, 0.05, 5, 'BrassMetal', [0, 1.04, 0]);
  grove.add(lantern);
  yard.add(grove);

  const flowerbed = new THREE.Group();
  flowerbed.position.set(2.4, 0.10, -2.4);
  addBox(flowerbed, 1.8, 0.22, 1.4, 'Stone', [0, 0.11, 0]);
  addBox(flowerbed, 1.5, 0.12, 1.1, 'Ground', [0, 0.22, 0]);
  const flowers = [
    { x: -0.4, z: -0.2, mat: 'FlowerRed', h: 0.38 },
    { x: 0.3, z: -0.25, mat: 'FlowerGold', h: 0.35 },
    { x: -0.1, z: 0.2, mat: 'FlowerRed', h: 0.42 },
    { x: 0.4, z: 0.2, mat: 'FlowerGold', h: 0.32 },
  ];
  for (const fl of flowers) {
    addCone(flowerbed, 0.22, fl.h, 5, 'VegGreen', [fl.x, 0.22 + fl.h / 2, fl.z]);
    addSphere(flowerbed, 0.08, 5, fl.mat, [fl.x, 0.22 + fl.h, fl.z]);
  }
  yard.add(flowerbed);

  return yard;
}

function buildYardDoghouse() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_doghouse';

  const doghouse = new THREE.Group();
  doghouse.position.set(0, 0.10, -0.6);

  addBox(doghouse, 2.4, 0.14, 2.2, 'WoodPlank', [0, 0.12, 0]);
  addBox(doghouse, 2.2, 0.10, 0.4, 'WoodPlank', [0, 0.05, 1.25]);

  const pillars = [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]];
  for (const [px, pz] of pillars) {
    addCyl(doghouse, 0.06, 0.06, 1.3, 6, 'WoodPillar', [px, 0.75, pz]);
    addCyl(doghouse, 0.09, 0.10, 0.08, 6, 'Stone', [px, 0.08, pz]);
  }

  addBox(doghouse, 1.8, 1.10, 0.08, 'WoodTimber', [0, 0.70, -0.8]);
  addBox(doghouse, 0.08, 1.10, 1.6, 'WoodTimber', [-0.9, 0.70, 0]);
  addBox(doghouse, 0.08, 1.10, 1.6, 'WoodTimber', [0.9, 0.70, 0]);
  addBox(doghouse, 0.5, 1.10, 0.08, 'WoodTimber', [-0.65, 0.70, 0.8]);
  addBox(doghouse, 0.5, 1.10, 0.08, 'WoodTimber', [0.65, 0.70, 0.8]);
  addBox(doghouse, 0.8, 0.35, 0.08, 'WoodTimber', [0, 1.075, 0.8]);

  const dSlope = Math.atan2(0.35, 1.10);
  addBox(doghouse, 2.6, 0.12, 1.25, 'ThatchMain', [0, 1.45, -0.55], [-dSlope, 0, 0]);
  addBox(doghouse, 2.6, 0.12, 1.25, 'ThatchMain', [0, 1.45, 0.55], [dSlope, 0, 0]);
  addBox(doghouse, 2.8, 0.10, 0.35, 'TileRidge', [0, 1.70, 0]);
  addBox(doghouse, 2.6, 0.04, 0.06, 'WoodDark', [0, 1.28, -1.15]);
  addBox(doghouse, 2.6, 0.04, 0.06, 'WoodDark', [0, 1.28, 1.15]);

  yard.add(doghouse);

  addCyl(yard, 0.45, 0.45, 0.08, 10, 'Straw', [0, 0.14, 1.0]);

  addCyl(yard, 0.18, 0.15, 0.15, 8, 'WoodDark', [1.1, 0.175, 1.2]);
  addBox(yard, 0.28, 0.06, 0.08, 'WindowPaper', [1.1, 0.25, 1.2], [0, 0.4, 0]);

  addCyl(yard, 0.18, 0.15, 0.15, 8, 'StoneDark', [0.65, 0.175, 1.2]);
  addCyl(yard, 0.15, 0.15, 0.03, 8, 'Water', [0.65, 0.22, 1.2]);

  addCyl(yard, 0.06, 0.06, 0.55, 6, 'WoodPillar', [-1.4, 0.375, 1.2]);
  addCyl(yard, 0.03, 0.03, 0.03, 6, 'BrassMetal', [-1.4, 0.55, 1.2], [Math.PI / 2, 0, 0]);

  for (let i = 0; i < 3; i++) {
    addBox(yard, 0.50, 0.04, 0.38, 'Stone', [-0.6 + i * 0.6, 0.105, 2.4], [0, 0.1 * i, 0]);
  }

  return yard;
}

function buildYardTheatre() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_theatre';

  const stage = new THREE.Group();
  stage.position.set(0, 0.10, 0);

  addBox(stage, 6.0, 0.8, 5.4, 'Stone', [0, 0.4, 0]);
  addBox(stage, 6.2, 0.1, 5.6, 'WoodPlank', [0, 0.85, 0]);

  addBox(stage, 1.8, 0.4, 0.6, 'Stone', [0, 0.2, 3.0]);
  addBox(stage, 1.8, 0.2, 0.4, 'Stone', [0, 0.1, 3.5]);

  for (const x of [-2.6, 2.6]) {
    for (const z of [-2.2, 2.2]) {
      addCyl(stage, 0.14, 0.16, 2.4, 8, 'WoodPillar', [x, 2.05, z]);
      addCyl(stage, 0.20, 0.22, 0.10, 8, 'StoneDark', [x, 0.90, z]);
    }
  }

  addBox(stage, 5.6, 0.16, 0.16, 'WoodTimber', [0, 3.25, -2.2]);
  addBox(stage, 5.6, 0.16, 0.16, 'WoodTimber', [0, 3.25, 2.2]);
  addBox(stage, 0.16, 0.16, 4.6, 'WoodTimber', [-2.6, 3.25, 0]);
  addBox(stage, 0.16, 0.16, 4.6, 'WoodTimber', [2.6, 3.25, 0]);

  const slopeAngle = Math.atan2(0.60, 1.60);
  addBox(stage, 6.4, 0.16, 2.2, 'ThatchMain', [0, 3.75, -1.0], [-slopeAngle, 0, 0]);
  addBox(stage, 6.4, 0.16, 2.2, 'ThatchMain', [0, 3.75, 1.0], [slopeAngle, 0, 0]);
  addBox(stage, 6.6, 0.18, 0.35, 'TileRidge', [0, 4.15, 0]);
  addBox(stage, 6.4, 0.06, 0.08, 'WoodDark', [0, 3.28, -2.25]);
  addBox(stage, 6.4, 0.06, 0.08, 'WoodDark', [0, 3.28, 2.25]);
  addBox(stage, 0.08, 0.08, 4.6, 'WoodDark', [-2.65, 3.28, 0]);
  addBox(stage, 0.08, 0.08, 4.6, 'WoodDark', [2.65, 3.28, 0]);

  addBox(stage, 4.8, 1.6, 0.06, 'CurtainRed', [0, 2.4, -2.1]);
  addBox(stage, 4.8, 0.08, 0.07, 'LanternGold', [0, 3.15, -2.1]);

  addBox(stage, 0.06, 1.4, 1.2, 'WoodTimber', [-2.35, 2.3, -1.5]);
  addBox(stage, 0.06, 1.4, 1.2, 'WoodTimber', [2.35, 2.3, -1.5]);

  addBox(stage, 2.6, 0.45, 0.7, 'WoodDark', [0, 1.125, -1.0]);
  addBox(stage, 1.2, 0.05, 0.25, 'WoodDark', [-0.5, 1.38, -1.0]);
  addBox(stage, 1.1, 0.01, 0.12, 'WindowPaper', [-0.5, 1.41, -1.0]);

  addCyl(stage, 0.14, 0.20, 0.06, 8, 'WoodPlank', [0.7, 1.38, -1.0], [Math.PI / 2, 0, 0.2]);
  addBox(stage, 0.05, 0.45, 0.04, 'WoodDark', [0.7, 1.38, -1.25], [-0.3, 0, 0]);

  addCyl(stage, 0.35, 0.35, 0.30, 10, 'DoorRedDark', [2.0, 1.35, 0.5]);
  addCyl(stage, 0.36, 0.36, 0.03, 10, 'WindowPaper', [2.0, 1.51, 0.5]);
  addCyl(stage, 0.04, 0.04, 0.65, 4, 'WoodDark', [1.8, 1.15, 0.3]);
  addCyl(stage, 0.04, 0.04, 0.65, 4, 'WoodDark', [2.2, 1.15, 0.3]);
  addCyl(stage, 0.04, 0.04, 0.65, 4, 'WoodDark', [2.0, 1.15, 0.7]);

  addBox(stage, 0.06, 0.60, 3.6, 'WoodDark', [-2.6, 1.20, 0.3]);
  addBox(stage, 0.06, 0.60, 3.6, 'WoodDark', [2.6, 1.20, 0.3]);

  yard.add(stage);
  return yard;
}

function buildYardMartial() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_martial';

  addBox(yard, 6.6, 0.08, 6.6, 'SandGround', [0, 0.10, 0]);
  addBox(yard, 6.8, 0.12, 0.12, 'WoodDark', [0, 0.16, -3.35]);
  addBox(yard, 6.8, 0.12, 0.12, 'WoodDark', [0, 0.16, 3.35]);
  addBox(yard, 0.12, 0.12, 6.8, 'WoodDark', [-3.35, 0.16, 0]);
  addBox(yard, 0.12, 0.12, 6.8, 'WoodDark', [3.35, 0.16, 0]);

  const touhu = new THREE.Group();
  touhu.position.set(-1.4, 0.10, 1.4);
  addBox(touhu, 0.55, 0.16, 0.55, 'WoodDark', [0, 0.08, 0]);
  addCyl(touhu, 0.18, 0.22, 0.45, 8, 'BrassMetal', [0, 0.38, 0]);
  addCyl(touhu, 0.04, 0.04, 0.22, 6, 'BrassMetal', [-0.20, 0.45, 0]);
  addCyl(touhu, 0.04, 0.04, 0.22, 6, 'BrassMetal', [0.20, 0.45, 0]);
  for (let i = 0; i < 4; i++) {
    const arrow = new THREE.Group();
    addCyl(arrow, 0.014, 0.014, 0.85, 4, 'Bamboo', [0, 0.425, 0]);
    addCone(arrow, 0.024, 0.08, 4, 'TargetRed', [0, 0.85 + 0.04, 0]);
    const ang = (i / 4) * Math.PI * 2 + 0.35;
    arrow.position.set(Math.sin(ang) * 0.05, 0.30, Math.cos(ang) * 0.05);
    arrow.rotation.set(0.16 * Math.cos(ang), 0, 0.16 * Math.sin(ang));
    touhu.add(arrow);
  }
  yard.add(touhu);

  const quiver = new THREE.Group();
  quiver.position.set(-0.8, 0.10, 1.8);
  addCyl(quiver, 0.14, 0.12, 0.60, 8, 'WoodDark', [0, 0.30, 0]);
  for (let i = 0; i < 5; i++) {
    const arrow = new THREE.Group();
    addCyl(arrow, 0.014, 0.014, 0.90, 4, 'Bamboo', [0, 0.45, 0]);
    addCone(arrow, 0.024, 0.08, 4, 'TargetRed', [0, 0.90 + 0.04, 0]);
    const a = (i / 5) * Math.PI * 2;
    arrow.position.set(Math.sin(a) * 0.05, 0.15, Math.cos(a) * 0.05);
    arrow.rotation.set(0.10 * Math.cos(a), 0, 0.10 * Math.sin(a));
    quiver.add(arrow);
  }
  yard.add(quiver);

  const rack = new THREE.Group();
  rack.position.set(0, 0.10, -2.2);
  addBox(rack, 4.4, 0.12, 0.12, 'WoodDark', [0, 1.65, 0]);
  addBox(rack, 4.4, 0.12, 0.12, 'WoodDark', [0, 0.90, 0]);
  for (const x of [-1.8, 1.8]) {
    addCyl(rack, 0.09, 0.11, 2.0, 6, 'WoodPillar', [x, 1.0, 0]);
    addBox(rack, 0.65, 0.10, 0.65, 'WoodDark', [x, 0.05, 0]);
    addBox(rack, 0.06, 0.65, 0.06, 'WoodTimber', [x, 0.45, 0.25], [0.55, 0, 0]);
    addBox(rack, 0.06, 0.65, 0.06, 'WoodTimber', [x, 0.45, -0.25], [-0.55, 0, 0]);
  }
  addCyl(rack, 0.02, 0.02, 3.4, 6, 'Bamboo', [0, 1.35, 0.08], [0, 0, Math.PI / 2]);
  addCone(rack, 0.05, 0.30, 4, 'IronMetal', [1.8, 1.35, 0.08], [0, 0, -Math.PI / 2]);
  addCone(rack, 0.06, 0.12, 6, 'DoorRed', [1.6, 1.35, 0.08], [0, 0, -Math.PI / 2]);

  addCyl(rack, 0.022, 0.022, 3.2, 6, 'WoodDark', [0, 1.10, 0.08], [0, 0, Math.PI / 2]);
  addBox(rack, 0.45, 0.10, 0.02, 'IronMetal', [1.7, 1.10, 0.08], [0, 0, Math.PI / 2]);

  addCyl(rack, 0.02, 0.02, 3.0, 6, 'Bamboo', [0, 0.85, 0.08], [0, 0, Math.PI / 2]);
  addCone(rack, 0.04, 0.25, 4, 'IronMetal', [1.6, 0.85, 0.08], [0, 0, -Math.PI / 2]);
  yard.add(rack);

  addBox(yard, 0.35, 0.25, 0.22, 'StoneDark', [-2.4, 0.225, 0.4]);
  addCyl(yard, 0.035, 0.035, 0.24, 6, 'Stone', [-2.4, 0.38, 0.4], [Math.PI / 2, 0, 0]);

  addBox(yard, 0.40, 0.28, 0.26, 'StoneDark', [-2.4, 0.24, -0.5]);
  addCyl(yard, 0.04, 0.04, 0.28, 6, 'Stone', [-2.4, 0.42, -0.5], [Math.PI / 2, 0, 0]);

  addCyl(yard, 0.24, 0.24, 0.70, 8, 'StoneDark', [-2.4, 0.24, 1.6], [0, 0, Math.PI / 2]);

  const dummy = new THREE.Group();
  dummy.position.set(1.8, 0.10, -0.6);
  addCyl(dummy, 0.14, 0.16, 1.6, 8, 'WoodTimber', [0, 0.8, 0]);
  addBox(dummy, 1.0, 0.10, 1.0, 'WoodDark', [0, 0.05, 0]);
  addBox(dummy, 0.55, 0.07, 0.07, 'WoodPlank', [0.22, 1.15, 0.12], [0, 0.3, 0]);
  addBox(dummy, 0.55, 0.07, 0.07, 'WoodPlank', [0.22, 1.15, -0.12], [0, -0.3, 0]);
  addBox(dummy, 0.48, 0.07, 0.07, 'WoodPlank', [0.20, 0.85, 0]);
  addCyl(dummy, 0.07, 0.07, 0.55, 6, 'WoodDark', [0.18, 0.35, 0], [0, 0, 0.45]);
  yard.add(dummy);

  const target = new THREE.Group();
  target.position.set(2.0, 0.10, 1.8);
  addCyl(target, 0.05, 0.05, 1.8, 4, 'WoodDark', [0, 0.85, -0.35], [0.35, 0, 0]);
  addCyl(target, 0.05, 0.05, 1.8, 4, 'WoodDark', [0, 0.85, 0.35], [-0.35, 0, 0]);
  addCyl(target, 0.05, 0.05, 1.6, 4, 'WoodDark', [-0.45, 0.75, 0], [0, 0, -0.4]);
  addCyl(target, 0.65, 0.65, 0.15, 12, 'TargetStraw', [0, 1.15, 0], [0, 0, Math.PI / 2]);
  addCyl(target, 0.42, 0.42, 0.17, 12, 'TargetWhite', [0, 1.15, 0], [0, 0, Math.PI / 2]);
  addCyl(target, 0.20, 0.20, 0.19, 10, 'TargetRed', [0, 1.15, 0], [0, 0, Math.PI / 2]);
  yard.add(target);

  return yard;
}

function buildYardTeaGarden() {
  const yard = buildYardBase();
  yard.name = 'house_3001_yard_1_tea_garden';

  const gazebo = new THREE.Group();
  gazebo.position.set(0, 0.10, 0);

  addCyl(gazebo, 2.6, 2.7, 0.20, 6, 'Stone', [0, 0.10, 0]);
  addBox(gazebo, 1.2, 0.10, 0.4, 'Stone', [0, 0.05, 2.7]);

  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const px = Math.cos(ang) * 2.2;
    const pz = Math.sin(ang) * 2.2;
    addCyl(gazebo, 0.12, 0.14, 2.5, 6, 'WoodPillar', [px, 1.35, pz]);
    addCyl(gazebo, 0.18, 0.20, 0.10, 6, 'StoneDark', [px, 0.15, pz]);
  }

  for (let i = 0; i < 6; i++) {
    const a1 = (i * Math.PI) / 3;
    const a2 = ((i + 1) * Math.PI) / 3;
    const x1 = Math.cos(a1) * 2.2, z1 = Math.sin(a1) * 2.2;
    const x2 = Math.cos(a2) * 2.2, z2 = Math.sin(a2) * 2.2;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const rotY = Math.atan2(x2 - x1, z2 - z1);
    addBox(gazebo, 0.14, 0.14, len, 'WoodTimber', [mx, 2.60, mz], [0, rotY, 0]);
  }

  addCone(gazebo, 3.1, 1.5, 6, 'ThatchMain', [0, 3.35, 0]);
  addCone(gazebo, 0.65, 0.5, 6, 'TileRidge', [0, 4.25, 0]);
  addSphere(gazebo, 0.10, 6, 'BrassMetal', [0, 4.55, 0]);

  for (let i = 1; i < 5; i++) {
    const a1 = (i * Math.PI) / 3;
    const a2 = ((i + 1) * Math.PI) / 3;
    const x1 = Math.cos(a1) * 2.2, z1 = Math.sin(a1) * 2.2;
    const x2 = Math.cos(a2) * 2.2, z2 = Math.sin(a2) * 2.2;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const rotY = Math.atan2(x2 - x1, z2 - z1);
    addBox(gazebo, 0.08, 0.55, len, 'WoodDark', [mx, 0.48, mz], [0, rotY, 0]);
    addBox(gazebo, 0.20, 0.06, len, 'WoodPlank', [mx, 0.76, mz], [0, rotY, 0]);
  }

  addBox(gazebo, 0.9, 0.5, 0.9, 'WoodDark', [0, 0.45, 0]);
  addBox(gazebo, 0.8, 0.04, 0.8, 'WoodPlank', [0, 0.72, 0]);
  addCyl(gazebo, 0.08, 0.06, 0.06, 6, 'StoneDark', [-0.25, 0.77, 0]);
  addCyl(gazebo, 0.08, 0.06, 0.06, 6, 'Stone', [0.25, 0.77, 0]);

  addCyl(gazebo, 0.20, 0.18, 0.38, 8, 'Stone', [-0.9, 0.39, 0]);
  addCyl(gazebo, 0.20, 0.18, 0.38, 8, 'Stone', [0.9, 0.39, 0]);

  const teaSet = new THREE.Group();
  teaSet.position.set(-1.3, 0.20, -0.6);
  addCyl(teaSet, 0.15, 0.18, 0.35, 6, 'DoorRedDark', [0, 0.175, 0]);
  addCyl(teaSet, 0.12, 0.10, 0.20, 6, 'BrassMetal', [0, 0.45, 0]);
  addBox(teaSet, 0.40, 0.03, 0.30, 'WoodDark', [0.4, 0.20, 0]);
  addCyl(teaSet, 0.06, 0.05, 0.09, 6, 'Celadon', [0.35, 0.26, 0]);
  addCyl(teaSet, 0.03, 0.02, 0.04, 6, 'Celadon', [0.50, 0.23, -0.05]);
  addCyl(teaSet, 0.03, 0.02, 0.04, 6, 'Celadon', [0.50, 0.23, 0.05]);
  gazebo.add(teaSet);

  yard.add(gazebo);

  const bambooGrove = new THREE.Group();
  bambooGrove.position.set(-2.8, 0.10, -2.6);
  const bData = [
    { x: -0.3, z: -0.2, h: 3.2 },
    { x: 0.2, z: -0.3, h: 2.8 },
    { x: -0.2, z: 0.3, h: 3.0 },
    { x: 0.3, z: 0.2, h: 2.5 },
  ];
  for (const b of bData) {
    addCyl(bambooGrove, 0.035, 0.042, b.h, 5, 'Bamboo', [b.x, b.h / 2, b.z]);
    addCone(bambooGrove, 0.45, 0.75, 5, 'VegGreen', [b.x, b.h - 0.2, b.z]);
    addCone(bambooGrove, 0.35, 0.55, 5, 'HerbGreen', [b.x + 0.04, b.h - 0.65, b.z + 0.04]);
  }
  yard.add(bambooGrove);

  const tPath = [
    [0.0, 0.11, 3.2],
    [0.1, 0.11, 2.7],
    [-0.1, 0.11, 2.2],
  ];
  for (const [px, py, pz] of tPath) {
    addBox(yard, 0.65, 0.03, 0.42, 'Stone', [px, py, pz], [0, px * 0.5, 0]);
  }

  const lantern = new THREE.Group();
  lantern.position.set(2.4, 0.10, 2.2);
  addCyl(lantern, 0.24, 0.28, 0.10, 6, 'Stone', [0, 0.05, 0]);
  addCyl(lantern, 0.10, 0.12, 0.40, 6, 'StoneDark', [0, 0.30, 0]);
  addCyl(lantern, 0.22, 0.15, 0.10, 6, 'Stone', [0, 0.55, 0]);
  addBox(lantern, 0.24, 0.22, 0.24, 'StoneDark', [0, 0.71, 0]);
  addBox(lantern, 0.18, 0.16, 0.18, 'LanternLight', [0, 0.71, 0]);
  addCone(lantern, 0.35, 0.15, 6, 'Stone', [0, 0.89, 0]);
  yard.add(lantern);

  const basin = new THREE.Group();
  basin.position.set(2.2, 0.10, -1.8);
  addCyl(basin, 0.38, 0.42, 0.40, 8, 'StoneDark', [0, 0.20, 0]);
  addCyl(basin, 0.30, 0.30, 0.05, 8, 'Water', [0, 0.38, 0]);
  yard.add(basin);

  return yard;
}

function buildEmbeddedArrow(fletchColor = 'TargetRed') {
  const g = new THREE.Group();
  addCyl(g, 0.010, 0.010, 0.55, 4, 'Bamboo', [-0.25, 0, 0], [0, 0, Math.PI / 2]);
  addBox(g, 0.09, 0.05, 0.015, fletchColor, [-0.48, 0, 0]);
  addCone(g, 0.018, 0.05, 4, 'IronMetal', [0.03, 0, 0], [0, 0, -Math.PI / 2]);
  return g;
}

function buildQuiverArrow(fletchColor = 'TargetRed') {
  const g = new THREE.Group();
  addCyl(g, 0.010, 0.010, 0.85, 4, 'Bamboo', [0, 0.425, 0]);
  addBox(g, 0.015, 0.08, 0.04, fletchColor, [0, 0.80, 0]);
  return g;
}

function buildPolearm(type, shaftMat = 'WoodTimber') {
  const g = new THREE.Group();
  addCone(g, 0.026, 0.08, 5, 'BrassMetal', [0, 0.04, 0], [Math.PI, 0, 0]);
  addCyl(g, 0.022, 0.022, 2.40, 6, shaftMat, [0, 1.24, 0]);
  addCyl(g, 0.032, 0.032, 0.06, 6, 'BrassMetal', [0, 2.43, 0]);
  addCone(g, 0.065, 0.16, 6, 'ClothRed', [0, 2.46, 0], [Math.PI, 0, 0]);
  if (type === 'spear') {
    addCyl(g, 0.022, 0.022, 0.06, 4, 'IronMetal', [0, 2.49, 0]);
    addCone(g, 0.048, 0.36, 4, 'IronMetal', [0, 2.68, 0]);
  } else if (type === 'halberd') {
    addCyl(g, 0.022, 0.022, 0.06, 4, 'IronMetal', [0, 2.49, 0]);
    addCone(g, 0.046, 0.38, 4, 'IronMetal', [0, 2.70, 0]);
    addBox(g, 0.16, 0.02, 0.02, 'IronMetal', [0.08, 2.52, 0]);
    addBox(g, 0.025, 0.30, 0.015, 'IronMetal', [0.15, 2.55, 0]);
    addCone(g, 0.025, 0.08, 4, 'IronMetal', [0.15, 2.72, 0]);
    addCone(g, 0.025, 0.08, 4, 'IronMetal', [0.15, 2.38, 0], [Math.PI, 0, 0]);
  } else if (type === 'glaive') {
    addCyl(g, 0.036, 0.030, 0.10, 6, 'BrassMetal', [0, 2.46, 0]);
    addBox(g, 0.14, 0.60, 0.024, 'IronMetal', [0.06, 2.74, 0]);
    addCone(g, 0.07, 0.18, 3, 'IronMetal', [0.06, 3.06, 0]);
    addBox(g, 0.05, 0.09, 0.02, 'IronMetal', [-0.03, 2.78, 0]);
    addBox(g, 0.02, 0.22, 0.015, 'ClothRed', [-0.03, 2.62, 0]);
  } else if (type === 'snake') {
    addCyl(g, 0.022, 0.022, 0.06, 4, 'IronMetal', [0, 2.49, 0]);
    addBox(g, 0.04, 0.14, 0.02, 'IronMetal', [0.015, 2.55, 0], [0, 0, 0.18]);
    addBox(g, 0.04, 0.14, 0.02, 'IronMetal', [-0.015, 2.68, 0], [0, 0, -0.18]);
    addCone(g, 0.045, 0.22, 4, 'IronMetal', [0, 2.82, 0]);
  } else if (type === 'double_halberd') {
    addCyl(g, 0.022, 0.022, 0.06, 4, 'IronMetal', [0, 2.49, 0]);
    addCone(g, 0.046, 0.38, 4, 'IronMetal', [0, 2.70, 0]);
    addBox(g, 0.32, 0.02, 0.02, 'IronMetal', [0, 2.52, 0]);
    addBox(g, 0.025, 0.28, 0.015, 'IronMetal', [-0.15, 2.55, 0]);
    addCone(g, 0.025, 0.07, 4, 'IronMetal', [-0.15, 2.71, 0]);
    addCone(g, 0.025, 0.07, 4, 'IronMetal', [-0.15, 2.39, 0], [Math.PI, 0, 0]);
    addBox(g, 0.025, 0.28, 0.015, 'IronMetal', [0.15, 2.55, 0]);
    addCone(g, 0.025, 0.07, 4, 'IronMetal', [0.15, 2.71, 0]);
    addCone(g, 0.025, 0.07, 4, 'IronMetal', [0.15, 2.39, 0], [Math.PI, 0, 0]);
  }
  return g;
}

function buildRingSaber() {
  const g = new THREE.Group();
  addBox(g, 0.025, 0.055, 0.72, 'IronMetal', [0, 0, -0.22]);
  addCone(g, 0.028, 0.12, 3, 'IronMetal', [0, 0, -0.64], [-Math.PI / 2, 0, 0]);
  addBox(g, 0.035, 0.07, 0.02, 'BrassMetal', [0, 0, 0.15]);
  addCyl(g, 0.018, 0.018, 0.22, 5, 'WoodDark', [0, 0, 0.27], [Math.PI / 2, 0, 0]);
  addCyl(g, 0.038, 0.038, 0.018, 6, 'BrassMetal', [0, 0, 0.39], [0, 0, Math.PI / 2]);
  addBox(g, 0.015, 0.04, 0.16, 'ClothRed', [0, -0.05, 0.47]);
  return g;
}

function buildHanSword() {
  const g = new THREE.Group();
  addBox(g, 0.02, 0.045, 0.74, 'IronMetal', [0, 0, -0.22]);
  addCone(g, 0.024, 0.10, 4, 'IronMetal', [0, 0, -0.64], [-Math.PI / 2, 0, 0]);
  addBox(g, 0.035, 0.09, 0.025, 'BrassMetal', [0, 0, 0.16]);
  addCyl(g, 0.016, 0.016, 0.20, 5, 'WoodDark', [0, 0, 0.27], [Math.PI / 2, 0, 0]);
  addCyl(g, 0.028, 0.028, 0.02, 6, 'BrassMetal', [0, 0, 0.38], [Math.PI / 2, 0, 0]);
  addBox(g, 0.015, 0.03, 0.14, 'ClothRed', [0, -0.04, 0.46]);
  return g;
}

function buildYard2StableMartial() {
  const yard = new THREE.Group();
  yard.name = 'house_3001_yard_2_stable_martial';

  addBox(yard, 16.0, 0.10, 16.0, 'Ground', [0, 0.05, 0]);

  const stable = new THREE.Group();
  stable.position.set(-4.5, 0.10, 0);

  const pillarZ = [-5.6, -2.8, 0, 2.8, 5.6];
  for (const z of pillarZ) {
    for (const x of [-2.4, 2.4]) {
      addCyl(stable, 0.22, 0.24, 0.15, 8, 'Stone', [x, 0.075, z]);
      addCyl(stable, 0.15, 0.17, 2.7, 8, 'WoodPillar', [x, 1.45, z]);
    }
  }

  addBox(stable, 0.20, 0.20, 13.8, 'WoodTimber', [-2.4, 2.70, 0]);
  addBox(stable, 0.20, 0.20, 13.8, 'WoodTimber', [2.4, 2.70, 0]);
  addBox(stable, 0.22, 0.22, 13.8, 'WoodTimber', [0, 3.55, 0]);

  for (const z of pillarZ) {
    addBox(stable, 5.0, 0.18, 0.18, 'WoodTimber', [0, 2.70, z]);
    addBox(stable, 0.16, 0.85, 0.16, 'WoodTimber', [0, 3.125, z]);
    addBox(stable, 2.86, 0.12, 0.12, 'WoodTimber', [-1.35, 3.12, z], [0, 0, 0.338]);
    addBox(stable, 2.86, 0.12, 0.12, 'WoodTimber', [1.35, 3.12, z], [0, 0, -0.338]);
  }

  addBox(stable, 2.95, 0.20, 14.0, 'ThatchMain', [-1.35, 3.16, 0], [0, 0, 0.338]);
  addBox(stable, 2.95, 0.20, 14.0, 'ThatchMain', [1.35, 3.16, 0], [0, 0, -0.338]);
  addBox(stable, 0.50, 0.22, 14.2, 'ThatchRidge', [0, 3.66, 0]);
  addCyl(stable, 0.08, 0.08, 14.2, 6, 'WoodDark', [0, 3.78, 0], [Math.PI / 2, 0, 0]);

  addBox(stable, 0.10, 1.25, 12.8, 'WoodPlank', [-2.4, 0.725, 0]);

  const dividerZ = [-2.8, 0, 2.8];
  for (const z of dividerZ) {
    addCyl(stable, 0.10, 0.10, 1.4, 6, 'WoodPillar', [0, 0.70, z]);
    addBox(stable, 4.6, 0.10, 0.08, 'WoodPlank', [0, 0.55, z]);
    addBox(stable, 4.6, 0.10, 0.08, 'WoodPlank', [0, 1.05, z]);
  }

  const stallZ = [-4.2, -1.4, 1.4];
  for (const z of stallZ) {
    addBox(stable, 2.6, 0.04, 2.2, 'Straw', [0, 0.02, z]);
    addBox(stable, 0.85, 0.55, 1.8, 'StoneDark', [-1.8, 0.275, z]);
    addBox(stable, 0.70, 0.12, 1.6, 'Straw', [-1.8, 0.45, z]);
  }

  addBox(stable, 2.6, 0.04, 2.2, 'Straw', [0, 0.02, 4.2]);
  addBox(stable, 0.85, 0.55, 1.8, 'Stone', [-1.8, 0.275, 4.2]);
  addBox(stable, 0.70, 0.06, 1.6, 'Water', [-1.8, 0.45, 4.2]);

  for (const z of pillarZ) {
    addCyl(stable, 0.035, 0.035, 0.08, 6, 'BrassMetal', [2.48, 1.25, z], [0, 0, Math.PI / 2]);
    addCyl(stable, 0.06, 0.06, 0.02, 6, 'BrassMetal', [2.54, 1.20, z]);
  }

  addBox(stable, 0.80, 0.50, 0.60, 'Straw', [1.3, 0.25, 5.2], [0, 0.1, 0]);
  addBox(stable, 0.80, 0.50, 0.60, 'Straw', [1.4, 0.25, 4.4], [0, -0.15, 0]);
  addBox(stable, 0.75, 0.45, 0.60, 'Straw', [1.35, 0.70, 4.8], [0, 0.05, 0]);
  addBox(stable, 0.50, 0.40, 0.60, 'WallEarth', [2.1, 0.20, 4.6], [0, 0.3, 0]);
  addBox(stable, 0.50, 0.40, 0.60, 'WallEarth', [2.2, 0.20, 5.2], [0, -0.2, 0]);

  addCyl(stable, 0.18, 0.15, 0.35, 8, 'WoodDark', [2.2, 0.175, -2.2]);
  addCyl(stable, 0.16, 0.16, 0.02, 8, 'Water', [2.2, 0.28, -2.2]);
  addCyl(stable, 0.19, 0.19, 0.03, 8, 'IronMetal', [2.2, 0.10, -2.2]);
  yard.add(stable);

  const martial = new THREE.Group();
  martial.position.set(4.0, 0.10, 0);

  addBox(martial, 7.4, 0.04, 14.0, 'SandGround', [0, 0.02, 0]);
  addBox(martial, 0.14, 0.12, 14.2, 'WoodDark', [-3.7, 0.06, 0]);
  addBox(martial, 0.14, 0.12, 14.2, 'WoodDark', [3.7, 0.06, 0]);
  addBox(martial, 7.4, 0.12, 0.14, 'WoodDark', [0, 0.06, -7.0]);
  addBox(martial, 7.4, 0.12, 0.14, 'WoodDark', [0, 0.06, 7.0]);

  const targetZ = [-3.6, 0, 3.6];
  for (let i = 0; i < targetZ.length; i++) {
    const tz = targetZ[i];
    const target = new THREE.Group();
    target.position.set(2.8, 0, tz);
    addCyl(target, 0.06, 0.06, 1.8, 5, 'WoodDark', [0, 0.85, -0.42], [0.35, 0, 0]);
    addCyl(target, 0.06, 0.06, 1.8, 5, 'WoodDark', [0, 0.85, 0.42], [-0.35, 0, 0]);
    addCyl(target, 0.06, 0.06, 1.6, 5, 'WoodDark', [0.52, 0.75, 0], [0, 0, 0.42]);
    addCyl(target, 0.72, 0.72, 0.18, 12, 'TargetStraw', [0, 1.15, 0], [0, 0, Math.PI / 2]);
    addCyl(target, 0.48, 0.48, 0.20, 12, 'TargetWhite', [0, 1.15, 0], [0, 0, Math.PI / 2]);
    addCyl(target, 0.24, 0.24, 0.22, 10, 'TargetRed', [0, 1.15, 0], [0, 0, Math.PI / 2]);
    if (i === 0) {
      const arr = buildEmbeddedArrow('TargetRed');
      arr.position.set(-0.09, 1.18, 0.06);
      arr.rotation.set(0, 0, 0.08);
      target.add(arr);
    } else if (i === 1) {
      const arr1 = buildEmbeddedArrow('ClothWhite');
      arr1.position.set(-0.09, 1.14, -0.05);
      arr1.rotation.set(0, 0, -0.06);
      target.add(arr1);
      const arr2 = buildEmbeddedArrow('TargetRed');
      arr2.position.set(-0.09, 1.28, 0.12);
      arr2.rotation.set(0, 0, 0.12);
      target.add(arr2);
    } else {
      const arr = buildEmbeddedArrow('ClothWhite');
      arr.position.set(-0.09, 0.95, -0.22);
      arr.rotation.set(0, 0, -0.15);
      target.add(arr);
    }
    martial.add(target);
  }

  for (const tz of targetZ) {
    addBox(martial, 0.55, 0.06, 0.40, 'Stone', [0.6, 0.03, tz]);
  }

  for (const qz of [-4.2, 4.2]) {
    addCyl(martial, 0.14, 0.12, 0.62, 8, 'WoodDark', [0.4, 0.31, qz]);
    addCyl(martial, 0.15, 0.15, 0.03, 8, 'BrassMetal', [0.4, 0.55, qz]);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const qArr = buildQuiverArrow(k % 2 === 0 ? 'TargetRed' : 'ClothWhite');
      qArr.position.set(0.4 + Math.cos(a) * 0.05, 0.18, qz + Math.sin(a) * 0.05);
      qArr.rotation.set(0.12 * Math.sin(a), 0, -0.12 * Math.cos(a));
      martial.add(qArr);
    }
  }

  const bowRack = new THREE.Group();
  bowRack.position.set(0.6, 0, -5.5);
  addBox(bowRack, 0.50, 0.10, 0.50, 'WoodDark', [0, 0.05, 0]);
  addCyl(bowRack, 0.06, 0.07, 1.5, 6, 'WoodTimber', [0, 0.75, 0]);
  addCyl(bowRack, 0.02, 0.02, 0.45, 4, 'WoodPlank', [0, 1.30, 0], [Math.PI / 2, 0, 0]);
  addCyl(bowRack, 0.02, 0.02, 0.45, 4, 'WoodPlank', [0, 0.80, 0], [Math.PI / 2, 0, 0]);
  addCyl(bowRack, 0.025, 0.025, 0.30, 5, 'WoodDark', [0.06, 1.05, 0]);
  addCyl(bowRack, 0.02, 0.02, 0.45, 5, 'Bamboo', [0.04, 1.35, 0], [0, 0, 0.22]);
  addCyl(bowRack, 0.02, 0.02, 0.45, 5, 'Bamboo', [0.04, 0.75, 0], [0, 0, -0.22]);
  addCyl(bowRack, 0.006, 0.006, 0.95, 4, 'ClothWhite', [-0.05, 1.05, 0]);
  martial.add(bowRack);

  const poleRack = new THREE.Group();
  poleRack.position.set(-2.4, 0, -1.2);
  for (const rz of [-1.4, 1.4]) {
    addBox(poleRack, 0.65, 0.10, 0.65, 'WoodDark', [0, 0.05, rz]);
    addCyl(poleRack, 0.09, 0.11, 2.1, 6, 'WoodPillar', [0, 1.05, rz]);
    addBox(poleRack, 0.45, 0.06, 0.06, 'WoodTimber', [-0.18, 0.40, rz], [0, 0, -0.6]);
    addBox(poleRack, 0.45, 0.06, 0.06, 'WoodTimber', [0.18, 0.40, rz], [0, 0, 0.6]);
  }
  addBox(poleRack, 0.12, 0.12, 3.2, 'WoodTimber', [0, 1.85, 0]);
  addBox(poleRack, 0.10, 0.10, 3.2, 'WoodDark', [0, 1.10, 0]);
  addBox(poleRack, 0.22, 0.12, 3.2, 'WoodDark', [0, 0.30, 0]);

  const pWeapons = [
    { z: -1.15, type: 'spear', mat: 'WoodTimber' },
    { z: -0.70, type: 'halberd', mat: 'WoodDark' },
    { z: -0.25, type: 'glaive', mat: 'WoodTimber' },
    { z: 0.25, type: 'spear', mat: 'Bamboo' },
    { z: 0.70, type: 'snake', mat: 'WoodDark' },
    { z: 1.15, type: 'double_halberd', mat: 'WoodTimber' },
  ];
  for (const pw of pWeapons) {
    const w = buildPolearm(pw.type, pw.mat);
    w.position.set(0.16, 0.02, pw.z);
    w.rotation.set(0, 0, -0.075);
    poleRack.add(w);
  }
  martial.add(poleRack);

  const shortRack = new THREE.Group();
  shortRack.position.set(-2.4, 0, -4.5);
  for (const rz of [-1.0, 1.0]) {
    addBox(shortRack, 0.55, 0.10, 0.55, 'WoodDark', [0, 0.05, rz]);
    addCyl(shortRack, 0.08, 0.09, 1.5, 6, 'WoodTimber', [0, 0.75, rz]);
    const helmetMat = rz < 0 ? 'IronMetal' : 'BrassMetal';
    addSphere(shortRack, 0.16, 8, helmetMat, [0, 1.58, rz]);
    addCone(shortRack, 0.04, 0.15, 4, 'BrassMetal', [0, 1.76, rz]);
    addCone(shortRack, 0.05, 0.12, 6, 'ClothRed', [0, 1.74, rz]);
    addBox(shortRack, 0.04, 0.15, 0.12, helmetMat, [0, 1.45, rz + (rz < 0 ? 0.08 : -0.08)]);
  }
  addBox(shortRack, 0.10, 0.08, 2.4, 'WoodPlank', [0, 1.25, 0]);
  addBox(shortRack, 0.10, 0.08, 2.4, 'WoodPlank', [0, 0.65, 0]);

  const saber1 = buildRingSaber();
  saber1.position.set(0.08, 1.28, -0.3);
  shortRack.add(saber1);

  const sword1 = buildHanSword();
  sword1.position.set(0.08, 1.28, 0.35);
  sword1.rotation.set(0, Math.PI, 0);
  shortRack.add(sword1);

  const saber2 = buildRingSaber();
  saber2.position.set(0.08, 0.68, -0.2);
  shortRack.add(saber2);

  const sword2 = buildHanSword();
  sword2.position.set(0.08, 0.68, 0.45);
  sword2.rotation.set(0, Math.PI, 0);
  shortRack.add(sword2);

  martial.add(shortRack);

  const shieldRack = new THREE.Group();
  shieldRack.position.set(-2.4, 0, 1.8);
  for (const rz of [-0.8, 0.8]) {
    addBox(shieldRack, 0.50, 0.08, 0.50, 'WoodDark', [0, 0.04, rz]);
    addBox(shieldRack, 0.10, 1.15, 0.10, 'WoodTimber', [0, 0.58, rz]);
  }
  addBox(shieldRack, 0.08, 0.08, 2.0, 'WoodPlank', [0, 1.05, 0]);
  addBox(shieldRack, 0.14, 0.08, 2.0, 'WoodDark', [0, 0.45, 0]);

  const shieldSpecs = [
    { z: -0.45, mat: 'DoorRedDark' },
    { z: 0.45, mat: 'ClothBlue' },
  ];
  for (const sc of shieldSpecs) {
    addCyl(shieldRack, 0.41, 0.41, 0.06, 12, sc.mat, [0.08, 0.78, sc.z], [0, 0, Math.PI / 2 - 0.12]);
    addCyl(shieldRack, 0.43, 0.43, 0.04, 12, 'IronMetal', [0.07, 0.78, sc.z], [0, 0, Math.PI / 2 - 0.12]);
    addSphere(shieldRack, 0.12, 6, 'BrassMetal', [0.12, 0.78, sc.z]);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      addSphere(shieldRack, 0.03, 4, 'BrassMetal', [0.10, 0.78 + Math.sin(a) * 0.28, sc.z + Math.cos(a) * 0.28]);
    }
  }

  addBox(shieldRack, 0.06, 1.20, 0.65, 'WoodDark', [0.22, 0.60, -1.0], [0.15, 0, -0.15]);
  addCyl(shieldRack, 0.10, 0.10, 0.08, 6, 'IronMetal', [0.26, 0.65, -1.0], [0, 0, Math.PI / 2]);
  addBox(shieldRack, 0.07, 1.22, 0.06, 'IronMetal', [0.22, 0.60, -0.7], [0.15, 0, -0.15]);
  addBox(shieldRack, 0.07, 1.22, 0.06, 'IronMetal', [0.22, 0.60, -1.3], [0.15, 0, -0.15]);
  martial.add(shieldRack);

  const dummy = new THREE.Group();
  dummy.position.set(-0.5, 0, -1.2);
  addBox(dummy, 1.20, 0.10, 0.18, 'WoodDark', [0, 0.05, 0]);
  addBox(dummy, 0.18, 0.10, 1.20, 'WoodDark', [0, 0.05, 0]);
  addCyl(dummy, 0.11, 0.13, 1.65, 8, 'WoodTimber', [0, 0.875, 0]);
  addCyl(dummy, 0.08, 0.11, 0.06, 8, 'WoodDark', [0, 1.73, 0]);
  addCyl(dummy, 0.035, 0.04, 0.62, 5, 'WoodPlank', [0.24, 1.28, 0.14], [0.22, 0, -Math.PI / 2 + 0.1]);
  addCyl(dummy, 0.035, 0.04, 0.62, 5, 'WoodPlank', [0.24, 1.28, -0.14], [-0.22, 0, -Math.PI / 2 + 0.1]);
  addCyl(dummy, 0.035, 0.04, 0.55, 5, 'WoodPlank', [0.26, 0.98, 0], [0, 0, -Math.PI / 2]);
  addCyl(dummy, 0.045, 0.045, 0.40, 5, 'WoodDark', [0.16, 0.55, 0], [0, 0, -0.55]);
  addCyl(dummy, 0.04, 0.045, 0.38, 5, 'WoodDark', [0.32, 0.24, 0], [0, 0, 0.15]);
  martial.add(dummy);

  const strawDummy = new THREE.Group();
  strawDummy.position.set(-0.5, 0, 1.2);
  addBox(strawDummy, 1.0, 0.10, 0.16, 'WoodDark', [0, 0.05, 0]);
  addBox(strawDummy, 0.16, 0.10, 1.0, 'WoodDark', [0, 0.05, 0]);
  addCyl(strawDummy, 0.08, 0.09, 1.6, 6, 'WoodTimber', [0, 0.80, 0]);
  addCyl(strawDummy, 0.22, 0.24, 1.20, 10, 'TargetStraw', [0, 1.10, 0]);
  addCyl(strawDummy, 0.235, 0.235, 0.05, 10, 'Bamboo', [0, 0.70, 0]);
  addCyl(strawDummy, 0.235, 0.235, 0.05, 10, 'Bamboo', [0, 1.10, 0]);
  addCyl(strawDummy, 0.235, 0.235, 0.05, 10, 'Bamboo', [0, 1.50, 0]);
  addCyl(strawDummy, 0.21, 0.21, 0.08, 10, 'ClothRed', [0, 1.62, 0]);
  addBox(strawDummy, 0.02, 0.25, 0.08, 'ClothRed', [0.20, 1.50, 0.10], [0, 0, 0.2]);
  martial.add(strawDummy);

  addBox(martial, 0.34, 0.24, 0.20, 'StoneDark', [-2.4, 0.12, 3.4]);
  addBox(martial, 0.04, 0.04, 0.18, 'Stone', [-2.4, 0.30, 3.4]);
  addCyl(martial, 0.02, 0.02, 0.10, 4, 'Stone', [-2.4, 0.25, 3.32]);
  addCyl(martial, 0.02, 0.02, 0.10, 4, 'Stone', [-2.4, 0.25, 3.48]);

  addBox(martial, 0.42, 0.28, 0.24, 'StoneDark', [-2.4, 0.14, 4.2]);
  addBox(martial, 0.05, 0.05, 0.20, 'Stone', [-2.4, 0.35, 4.2]);
  addCyl(martial, 0.025, 0.025, 0.12, 4, 'Stone', [-2.4, 0.30, 4.11]);
  addCyl(martial, 0.025, 0.025, 0.12, 4, 'Stone', [-2.4, 0.30, 4.29]);

  addCyl(martial, 0.025, 0.025, 1.40, 5, 'Bamboo', [-2.4, 0.18, 5.0], [0, 0, Math.PI / 2]);
  addCyl(martial, 0.22, 0.22, 0.16, 8, 'StoneDark', [-1.85, 0.18, 5.0], [0, 0, Math.PI / 2]);
  addCyl(martial, 0.22, 0.22, 0.16, 8, 'StoneDark', [-2.95, 0.18, 5.0], [0, 0, Math.PI / 2]);
  addCyl(martial, 0.015, 0.015, 0.22, 4, 'BrassMetal', [-1.75, 0.18, 5.0], [0, 0, Math.PI / 2]);
  addCyl(martial, 0.015, 0.015, 0.22, 4, 'BrassMetal', [-3.05, 0.18, 5.0], [0, 0, Math.PI / 2]);

  addCyl(martial, 0.22, 0.22, 0.65, 8, 'Stone', [-1.6, 0.18, 3.6], [Math.PI / 2, 0, 0]);
  addBox(martial, 0.12, 0.08, 0.55, 'WoodDark', [-1.45, 0.10, 3.6]);

  const drum = new THREE.Group();
  drum.position.set(1.8, 0, -5.6);
  addBox(drum, 0.10, 1.6, 0.10, 'WoodDark', [0, 0.8, -0.45], [0.35, 0, 0]);
  addBox(drum, 0.10, 1.6, 0.10, 'WoodDark', [0, 0.8, 0.45], [-0.35, 0, 0]);
  addBox(drum, 0.10, 1.6, 0.10, 'WoodDark', [-0.5, 0.8, 0], [0, 0, -0.35]);
  addBox(drum, 0.10, 1.6, 0.10, 'WoodDark', [0.5, 0.8, 0], [0, 0, 0.35]);
  addBox(drum, 1.2, 0.08, 0.08, 'WoodTimber', [0, 0.5, 0]);
  addCyl(drum, 0.55, 0.55, 0.65, 12, 'DoorRedDark', [0, 1.35, 0], [Math.PI / 2, 0, 0]);
  addCyl(drum, 0.57, 0.57, 0.04, 12, 'BrassMetal', [0, 1.35, -0.28], [Math.PI / 2, 0, 0]);
  addCyl(drum, 0.57, 0.57, 0.04, 12, 'BrassMetal', [0, 1.35, 0.28], [Math.PI / 2, 0, 0]);
  addCyl(drum, 0.52, 0.52, 0.02, 12, 'ClothWhite', [0, 1.35, -0.33], [Math.PI / 2, 0, 0]);
  addCyl(drum, 0.52, 0.52, 0.02, 12, 'ClothWhite', [0, 1.35, 0.33], [Math.PI / 2, 0, 0]);
  addCyl(drum, 0.02, 0.025, 0.45, 4, 'WoodPlank', [0.45, 1.35, -0.15], [0.3, 0, 0.4]);
  addCyl(drum, 0.02, 0.025, 0.45, 4, 'WoodPlank', [0.45, 1.35, 0.15], [-0.3, 0, 0.4]);
  addBox(drum, 0.02, 0.18, 0.05, 'ClothRed', [0.48, 1.20, 0]);
  martial.add(drum);

  const flag = new THREE.Group();
  flag.position.set(2.4, 0, 5.8);
  addBox(flag, 0.85, 0.12, 0.85, 'StoneDark', [0, 0.06, 0]);
  addCyl(flag, 0.32, 0.38, 0.35, 8, 'Stone', [0, 0.25, 0]);
  addCyl(flag, 0.05, 0.07, 4.20, 6, 'WoodPillar', [0, 2.30, 0]);
  addCyl(flag, 0.09, 0.09, 0.08, 6, 'BrassMetal', [0, 4.30, 0]);
  addCone(flag, 0.08, 0.35, 5, 'BrassMetal', [0, 4.50, 0]);
  addBox(flag, 0.02, 1.60, 1.10, 'ClothRed', [0, 3.40, 0.60]);
  addBox(flag, 0.025, 1.64, 0.06, 'ClothYellow', [0, 3.40, 1.16]);
  addBox(flag, 0.025, 0.06, 1.12, 'ClothYellow', [0, 2.58, 0.60]);
  addBox(flag, 0.025, 0.06, 1.12, 'ClothYellow', [0, 4.22, 0.60]);
  martial.add(flag);

  const bench = new THREE.Group();
  bench.position.set(-0.5, 0, 5.5);
  addBox(bench, 1.60, 0.12, 0.85, 'WoodPlank', [0, 0.76, 0]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(bench, 0.12, 0.70, 0.12, 'WoodDark', [sx * 0.68, 0.35, sz * 0.32]);
    }
  }
  addBox(bench, 1.40, 0.06, 0.70, 'WoodDark', [0, 0.25, 0]);
  addBox(bench, 0.35, 0.12, 0.55, 'WoodDark', [-0.45, 0.88, 0]);
  addBox(bench, 0.18, 0.10, 0.40, 'StoneDark', [-0.45, 0.94, 0], [0, 0.05, 0]);
  addBox(bench, 0.07, 0.07, 0.14, 'IronMetal', [0.35, 0.86, -0.15]);
  addCyl(bench, 0.015, 0.015, 0.35, 4, 'WoodDark', [0.35, 0.86, 0.02], [Math.PI / 2, 0, 0]);
  addCyl(bench, 0.10, 0.08, 0.22, 6, 'Stone', [0.45, 0.93, 0.20]);
  addCyl(bench, 0.08, 0.08, 0.75, 6, 'Bamboo', [0, 0.32, 0], [0, 0, Math.PI / 2]);
  martial.add(bench);

  yard.add(martial);

  return yard;
}

function addLotusColony(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  const padOffsets = [
    [-0.55, -0.40, 0.48], [0.45, -0.35, 0.42], [-0.15, 0.45, 0.52],
    [0.60, 0.30, 0.38], [-0.70, 0.15, 0.36], [0.10, -0.60, 0.44],
  ];
  for (const [ox, oz, r] of padOffsets) {
    addPetalRosette(group, 7, r, r * 0.52, 'LotusPad', [cx + ox, cy + 0.006, cz + oz], { pitch: 0.02, cup: 0.06 });
  }

  addCyl(group, 0.015, 0.015, 0.28, 4, 'HerbGreen', [cx - 0.25, cy + 0.14, cz - 0.10]);
  addPetalRosette(group, 6, 0.24, 0.13, 'LotusPad', [cx - 0.25, cy + 0.28, cz - 0.10], { pitch: 0.18, cup: 0.20 });

  const flowerOffsets = [
    [0.15, 0.05], [-0.35, -0.20],
  ];
  for (let i = 0; i < flowerOffsets.length; i++) {
    const [fx, fz] = flowerOffsets[i];
    const isRed = i === 0;
    addCyl(group, 0.04, 0.03, 0.05, 6, 'FlowerGold', [cx + fx, cy + 0.04, cz + fz]);
    addPetalRosette(group, 5, 0.14, 0.08, isRed ? 'FlowerRed' : 'ClothWhite', [cx + fx, cy + 0.035, cz + fz], { pitch: 0.65, cup: 0.38, radius: 0.03 });
    addPetalRosette(group, 8, 0.20, 0.11, isRed ? 'FlowerRed' : 'ClothWhite', [cx + fx, cy + 0.025, cz + fz], { pitch: 0.22, cup: 0.28, radius: 0.05 });
  }

  addCyl(group, 0.012, 0.012, 0.32, 4, 'HerbGreen', [cx + 0.42, cy + 0.16, cz - 0.15]);
  addCone(group, 0.045, 0.14, 5, 'FlowerRed', [cx + 0.42, cy + 0.34, cz - 0.15]);

  addCyl(group, 0.014, 0.014, 0.25, 4, 'PlantGreen', [cx - 0.50, cy + 0.125, cz + 0.35]);
  addCyl(group, 0.055, 0.035, 0.08, 6, 'PlantGreen', [cx - 0.50, cy + 0.28, cz + 0.35]);
}

function addWaterReeds(group, center = [0, 0, 0], count = 8, spread = 0.45) {
  const [cx, cy, cz] = center;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i * 0.35);
    const rad = 0.10 + (i % 3) * (spread / 3);
    const px = cx + Math.cos(angle) * rad;
    const pz = cz + Math.sin(angle) * rad;
    const len = 0.65 + (i % 4) * 0.18;
    const rise = 0.35 + (i % 3) * 0.12;
    const drop = 0.18 + (i % 2) * 0.10;
    const mat = (i % 2 === 0) ? 'PlantGreen' : 'HerbGreen';
    addBentPetalLeaf(group, len, 0.05, mat, [px, cy, pz], angle, rise, drop, { cup: 0.35 });
  }

  const spikeOffsets = [[0.12, -0.08], [-0.08, 0.10]];
  for (const [sx, sz] of spikeOffsets) {
    addCyl(group, 0.015, 0.015, 0.95, 4, 'WoodDark', [cx + sx, cy + 0.475, cz + sz]);
    addCyl(group, 0.025, 0.025, 0.18, 5, 'WoodDark', [cx + sx, cy + 0.82, cz + sz]);
    addCone(group, 0.01, 0.08, 4, 'WoodDark', [cx + sx, cy + 0.94, cz + sz]);
  }
}

function addWeepingWillowTree(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;

  addCyl(group, 0.50, 0.65, 0.35, 8, 'WoodDark', [cx, cy + 0.175, cz]);
  addCyl(group, 0.40, 0.50, 1.20, 8, 'WoodDark', [cx + 0.15, cy + 0.85, cz - 0.20], [0.18, 0, -0.22]);
  addCyl(group, 0.30, 0.40, 1.30, 7, 'WoodDark', [cx + 0.45, cy + 1.95, cz - 0.55], [0.28, 0.1, -0.32]);

  const branches = [
    { start: [cx + 0.65, cy + 2.50, cz - 0.75], end: [cx + 1.6, cy + 2.80, cz - 1.6], r: 0.16 },
    { start: [cx + 0.55, cy + 2.50, cz - 0.65], end: [cx + 0.2, cy + 2.90, cz - 1.8], r: 0.14 },
    { start: [cx + 0.60, cy + 2.45, cz - 0.50], end: [cx + 1.8, cy + 2.65, cz - 0.2], r: 0.15 },
    { start: [cx + 0.40, cy + 2.30, cz - 0.80], end: [cx - 0.6, cy + 2.70, cz - 1.2], r: 0.14 },
  ];

  for (const b of branches) {
    const mx = (b.start[0] + b.end[0]) / 2;
    const my = (b.start[1] + b.end[1]) / 2;
    const mz = (b.start[2] + b.end[2]) / 2;
    const dx = b.end[0] - b.start[0];
    const dy = b.end[1] - b.start[1];
    const dz = b.end[2] - b.start[2];
    const len = Math.hypot(dx, dy, dz);
    addBox(group, b.r * 1.5, b.r * 1.5, len, 'WoodDark', [mx, my, mz], [Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0]);
  }

  const foliageCanopies = [
    [cx + 1.0, cy + 2.8, cz - 1.1, 1.4, 0.8],
    [cx + 1.6, cy + 2.7, cz - 1.6, 1.2, 0.7],
    [cx + 0.3, cy + 2.9, cz - 1.7, 1.1, 0.7],
    [cx + 1.7, cy + 2.6, cz - 0.3, 1.2, 0.7],
    [cx + 0.6, cy + 3.1, cz - 0.8, 1.5, 0.9],
  ];
  for (const [fx, fy, fz, rw, rh] of foliageCanopies) {
    addCyl(group, rw * 0.7, rw, rh, 7, 'PlantGreen', [fx, fy, fz]);
    addPetalRosette(group, 7, rw * 0.75, rw * 0.35, 'PlantBright', [fx, fy + rh * 0.45, fz], { pitch: 0.25, cup: 0.25 });
  }

  const dropTips = [
    [cx + 1.8, cy + 2.6, cz - 1.7], [cx + 1.4, cy + 2.5, cz - 1.2],
    [cx + 0.8, cy + 2.4, cz - 1.8], [cx + 0.2, cy + 2.5, cz - 1.6],
    [cx + 1.9, cy + 2.4, cz - 0.4], [cx + 1.5, cy + 2.3, cz + 0.1],
    [cx + 1.1, cy + 2.6, cz - 0.6], [cx - 0.4, cy + 2.4, cz - 1.3],
  ];

  for (const [tx, ty, tz] of dropTips) {
    addCyl(group, 0.015, 0.01, 1.1, 3, 'Bamboo', [tx, ty - 0.55, tz]);
    for (let step = 0; step < 4; step++) {
      const sy = ty - 0.25 - step * 0.26;
      const angle = step * 1.57 + tx * 2;
      addPetalLeaf(group, 0.36, 0.09, (step % 2 === 0) ? 'PlantBright' : 'PlantGreen', [tx, sy, tz], [-0.85, angle, 0], { pitch: -0.2, cup: 0.3 });
    }
  }
}

function addBambooGroveCluster(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  const culms = [
    [-0.35, -0.25, 3.4], [0.30, -0.20, 2.9], [-0.15, 0.35, 3.2],
    [0.40, 0.25, 2.7], [-0.45, 0.20, 2.5], [0.05, -0.40, 3.6],
  ];
  for (const [ox, oz, h] of culms) {
    const px = cx + ox, pz = cz + oz;
    addCyl(group, 0.04, 0.05, h, 6, 'Bamboo', [px, cy + h / 2, pz]);
    for (let y = 1.0; y < h; y += 0.65) {
      addCyl(group, 0.055, 0.055, 0.03, 6, 'WoodDark', [px, cy + y, pz]);
      for (let k = 0; k < 3; k++) {
        const bAngle = k * 2.1 + y;
        addPetalLeaf(group, 0.34, 0.08, (k % 2 === 0) ? 'PlantGreen' : 'PlantBright', [px, cy + y + 0.04, pz], [0.1, bAngle, -0.2], { pitch: -0.15, cup: 0.25 });
      }
    }
  }
}

function addSwimmingKoiFish(group, pos = [0, 0, 0], heading = 0, color = 'KoiOrange') {
  const [px, py, pz] = pos;
  const fish = new THREE.Group();
  fish.position.set(px, py, pz);
  fish.rotation.y = heading;

  addBox(fish, 0.08, 0.05, 0.30, color, [0, 0, 0]);
  addCone(fish, 0.05, 0.12, 4, color, [0, 0, 0.20], [-Math.PI / 2, 0, 0]);
  addPetalLeaf(fish, 0.14, 0.10, color, [0, 0, -0.15], [0, Math.PI, 0], { pitch: 0.05, cup: 0.1 });
  addPetalLeaf(fish, 0.09, 0.05, 'ClothWhite', [0.05, -0.01, 0.06], [0, Math.PI / 3, -0.2], { pitch: 0.1, cup: 0.1 });
  addPetalLeaf(fish, 0.09, 0.05, 'ClothWhite', [-0.05, -0.01, 0.06], [0, -Math.PI / 3, 0.2], { pitch: 0.1, cup: 0.1 });
  addBox(fish, 0.02, 0.06, 0.12, color, [0, 0.04, -0.02]);

  group.add(fish);
}

function addStoneGardenLantern(group, center = [0, 0, 0]) {
  const [cx, cy, cz] = center;
  addCyl(group, 0.32, 0.38, 0.14, 6, 'Stone', [cx, cy + 0.07, cz]);
  addCyl(group, 0.14, 0.16, 0.52, 6, 'StoneDark', [cx, cy + 0.40, cz]);
  addCyl(group, 0.34, 0.22, 0.14, 6, 'Stone', [cx, cy + 0.73, cz]);
  addBox(group, 0.32, 0.28, 0.32, 'StoneDark', [cx, cy + 0.94, cz]);
  addBox(group, 0.24, 0.22, 0.24, 'LanternLight', [cx, cy + 0.94, cz]);
  addCone(group, 0.46, 0.24, 6, 'Stone', [cx, cy + 1.20, cz]);
  addSphere(group, 0.08, 6, 'StoneDark', [cx, cy + 1.36, cz]);
}

function buildYard2PondGarden() {
  const yard = new THREE.Group();
  yard.name = 'house_3001_yard_2_pond_garden';

  addBox(yard, 16.0, 0.10, 16.0, 'Ground', [0, 0.05, 0]);

  const pond = new THREE.Group();
  pond.name = 'sunken_lotus_pond';

  addBox(pond, 11.2, 0.24, 0.70, 'Stone', [0, 0.22, 5.25]);
  addBox(pond, 11.2, 0.24, 0.70, 'Stone', [0, 0.22, -5.25]);
  addBox(pond, 0.70, 0.24, 9.80, 'Stone', [-5.25, 0.22, 0]);
  addBox(pond, 0.70, 0.24, 9.80, 'Stone', [5.25, 0.22, 0]);

  addBox(pond, 11.4, 0.06, 0.76, 'StoneDark', [0, 0.37, 5.25]);
  addBox(pond, 11.4, 0.06, 0.76, 'StoneDark', [0, 0.37, -5.25]);
  addBox(pond, 0.76, 0.06, 9.80, 'StoneDark', [-5.25, 0.37, 0]);
  addBox(pond, 0.76, 0.06, 9.80, 'StoneDark', [5.25, 0.37, 0]);

  addBox(pond, 9.80, 0.06, 9.80, 'StoneDark', [0, 0.03, 0]);
  addBox(pond, 8.80, 0.03, 8.80, 'MudGround', [0, 0.065, 0]);

  addBox(pond, 9.76, 0.04, 9.76, 'WaterBlue', [0, 0.18, 0]);

  const bridge = new THREE.Group();
  bridge.name = 'arched_stone_bridge';

  const bridgeW = 1.8;
  addBox(bridge, bridgeW, 0.14, 2.45, 'Stone', [0, 0.57, 3.6], [0.165, 0, 0]);
  addBox(bridge, bridgeW, 0.14, 2.45, 'Stone', [0, 0.87, 1.2], [0.083, 0, 0]);
  addBox(bridge, bridgeW, 0.14, 2.45, 'Stone', [0, 0.87, -1.2], [-0.083, 0, 0]);
  addBox(bridge, bridgeW, 0.14, 2.45, 'Stone', [0, 0.57, -3.6], [-0.165, 0, 0]);

  addBox(bridge, 0.60, 0.12, 2.40, 'StoneDark', [0, 0.76, 1.2], [0.083, 0, 0]);
  addBox(bridge, 0.60, 0.12, 2.40, 'StoneDark', [0, 0.76, -1.2], [-0.083, 0, 0]);
  addBox(bridge, bridgeW * 0.92, 0.03, 0.50, 'StoneDark', [0, 1.055, 0]);

  for (const sz of [2.9, 3.5, 4.1, 4.7]) {
    const sy = 0.57 - (sz - 3.6) * 0.165 + 0.075;
    addBox(bridge, bridgeW * 0.88, 0.025, 0.12, 'StoneDark', [0, sy, sz], [0.165, 0, 0]);
  }
  for (const sz of [-2.9, -3.5, -4.1, -4.7]) {
    const sy = 0.57 - (-sz - 3.6) * 0.165 + 0.075;
    addBox(bridge, bridgeW * 0.88, 0.025, 0.12, 'StoneDark', [0, sy, sz], [-0.165, 0, 0]);
  }

  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [-0.95, 0.84, 3.6], [0.165, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [0.95, 0.84, 3.6], [0.165, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [-0.95, 1.14, 1.2], [0.083, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [0.95, 1.14, 1.2], [0.083, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [-0.95, 1.14, -1.2], [-0.083, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [0.95, 1.14, -1.2], [-0.083, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [-0.95, 0.84, -3.6], [-0.165, 0, 0]);
  addBox(bridge, 0.16, 0.46, 2.45, 'StoneDark', [0.95, 0.84, -3.6], [-0.165, 0, 0]);

  for (const [bz, by] of [[-4.8, 0.76], [-2.4, 1.16], [0, 1.36], [2.4, 1.16], [4.8, 0.76]]) {
    addBox(bridge, 0.22, 0.64, 0.22, 'Stone', [-0.95, by, bz]);
    addBox(bridge, 0.22, 0.64, 0.22, 'Stone', [0.95, by, bz]);
    addSphere(bridge, 0.08, 6, 'StoneDark', [-0.95, by + 0.38, bz]);
    addSphere(bridge, 0.08, 6, 'StoneDark', [0.95, by + 0.38, bz]);
  }

  for (const pz of [-2.4, 2.4]) {
    addBox(bridge, 0.70, 0.72, 0.80, 'StoneDark', [0, 0.42, pz]);
    addCone(bridge, 0.48, 0.72, 4, 'StoneDark', [0, 0.42, pz + (pz > 0 ? 0.50 : -0.50)], [0, 0, 0]);
  }

  pond.add(bridge);
  yard.add(pond);

  const pavilion = new THREE.Group();
  pavilion.name = 'water_view_pavilion';
  pavilion.position.set(-5.0, 0.10, -5.0);

  addBox(pavilion, 3.8, 0.24, 3.8, 'Stone', [0, 0.12, 0]);
  addBox(pavilion, 3.4, 0.08, 3.4, 'WoodDark', [0, 0.28, 0]);

  addBox(pavilion, 1.8, 0.20, 1.2, 'Stone', [0.8, 0.10, 2.0]);
  addBox(pavilion, 1.6, 0.08, 1.0, 'WoodDark', [0.8, 0.24, 2.0]);

  const pCols = [
    [-1.4, -1.4], [1.4, -1.4],
    [-1.4, 1.4],  [1.4, 1.4],
  ];
  for (const [px, pz] of pCols) {
    addCyl(pavilion, 0.16, 0.18, 0.08, 8, 'Stone', [px, 0.36, pz]);
    addCyl(pavilion, 0.13, 0.14, 2.40, 8, 'WoodPillar', [px, 1.60, pz]);
    addBox(pavilion, 0.22, 0.12, 0.22, 'WoodDark', [px, 2.82, pz]);
  }

  addBox(pavilion, 3.0, 0.14, 0.14, 'WoodDark', [0, 2.75, -1.4]);
  addBox(pavilion, 3.0, 0.14, 0.14, 'WoodDark', [0, 2.75, 1.4]);
  addBox(pavilion, 0.14, 0.14, 3.0, 'WoodDark', [-1.4, 2.75, 0]);
  addBox(pavilion, 0.14, 0.14, 3.0, 'WoodDark', [1.4, 2.75, 0]);

  addBox(pavilion, 2.8, 0.50, 0.12, 'WoodDark', [0, 0.55, -1.4]);
  addBox(pavilion, 2.8, 0.12, 0.26, 'WoodPlank', [0, 0.78, -1.4]);
  addBox(pavilion, 0.12, 0.50, 2.8, 'WoodDark', [-1.4, 0.55, 0]);
  addBox(pavilion, 0.26, 0.12, 2.8, 'WoodPlank', [-1.4, 0.78, 0]);

  addBox(pavilion, 0.10, 0.45, 1.2, 'WoodDark', [1.4, 0.52, -0.8]);
  addBox(pavilion, 0.10, 0.45, 1.2, 'WoodDark', [-0.8, 0.52, 1.4]);

  addBox(pavilion, 4.4, 0.18, 4.4, 'WoodTimber', [0, 2.88, 0]);
  addBox(pavilion, 4.2, 0.25, 4.2, 'ThatchMain', [0, 3.08, 0]);
  addBox(pavilion, 3.2, 0.35, 3.2, 'ThatchMain', [0, 3.35, 0]);
  addBox(pavilion, 2.0, 0.40, 2.0, 'ThatchMain', [0, 3.65, 0]);
  addCone(pavilion, 1.2, 0.65, 4, 'ThatchMain', [0, 4.10, 0], [0, Math.PI / 4, 0]);
  addCone(pavilion, 0.22, 0.35, 6, 'TileRidge', [0, 4.55, 0]);

  for (const [cx, cz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) {
    addCyl(pavilion, 0.01, 0.01, 0.20, 4, 'WoodDark', [cx, 2.80, cz]);
    addCyl(pavilion, 0.035, 0.06, 0.10, 6, 'BrassMetal', [cx, 2.68, cz]);
  }

  addCyl(pavilion, 0.45, 0.45, 0.55, 8, 'StoneDark', [0, 0.58, 0]);
  addBox(pavilion, 0.55, 0.04, 0.55, 'WoodDark', [0, 0.88, 0]);
  addBox(pavilion, 0.42, 0.01, 0.42, 'Straw', [0, 0.905, 0]);
  addCyl(pavilion, 0.06, 0.06, 0.04, 6, 'WoodDark', [-0.15, 0.93, -0.15]);
  addCyl(pavilion, 0.06, 0.06, 0.04, 6, 'ClothWhite', [0.15, 0.93, 0.15]);
  addCyl(pavilion, 0.05, 0.04, 0.08, 6, 'Celadon', [0.12, 0.95, -0.12]);

  addCyl(pavilion, 0.18, 0.16, 0.35, 8, 'Stone', [0.65, 0.48, 0]);
  addCyl(pavilion, 0.18, 0.16, 0.35, 8, 'Stone', [-0.65, 0.48, 0]);

  yard.add(pavilion);

  const rockery = new THREE.Group();
  rockery.name = 'taihu_scholar_rockery';
  rockery.position.set(4.8, 0.10, -4.6);

  addBox(rockery, 2.2, 0.8, 2.4, 'StoneDark', [0, 0.4, 0], [0.05, 0.15, -0.05]);
  addCone(rockery, 1.3, 2.2, 7, 'StoneDark', [0.2, 1.8, -0.2], [-0.08, 0.2, 0.1]);
  addCone(rockery, 0.9, 3.1, 6, 'Stone', [-0.3, 2.1, 0.4], [0.12, -0.1, -0.08]);
  addCone(rockery, 0.7, 1.8, 5, 'StoneDark', [0.8, 1.5, 0.6], [0.15, 0.3, 0.2]);
  addBox(rockery, 1.4, 0.6, 1.2, 'Stone', [-0.6, 0.6, -0.6], [-0.1, 0.4, 0.05]);

  addCyl(rockery, 0.4, 0.5, 0.3, 6, 'StoneDark', [-1.2, 0.15, 0.8]);
  addBox(rockery, 0.6, 0.12, 0.8, 'Stone', [-1.4, 0.30, 0.2], [0, 0, -0.2]);
  addBox(rockery, 0.4, 0.03, 0.6, 'WaterBlue', [-1.4, 0.35, 0.2], [0, 0, -0.2]);

  addPetalRosette(rockery, 6, 0.18, 0.09, 'HerbGreen', [-0.2, 1.2, 1.0], { pitch: 0.15, cup: 0.25 });
  addPetalRosette(rockery, 5, 0.15, 0.08, 'PlantBright', [0.7, 1.0, -0.4], { pitch: 0.2, cup: 0.2 });
  addFlowerBloom(rockery, 0.08, 5, 'FlowerGold', 'HerbFlower', [-0.1, 1.3, 1.05], [0.2, 0.1, 0]);

  yard.add(rockery);

  addWeepingWillowTree(yard, [-5.2, 0.10, 4.4]);
  addBambooGroveCluster(yard, [-6.6, 0.10, -6.6]);

  addLotusColony(yard, [-2.6, 0.20, -1.8]);
  addLotusColony(yard, [2.5, 0.20, 2.2]);
  addLotusColony(yard, [3.0, 0.20, -2.4]);

  addWaterReeds(yard, [4.8, 0.20, -1.8], 9, 0.50);
  addWaterReeds(yard, [-4.6, 0.20, 3.4], 8, 0.45);
  addWaterReeds(yard, [2.2, 0.20, 4.8], 7, 0.40);
  addWaterReeds(yard, [-1.4, 0.20, 1.4], 6, 0.35);

  addSwimmingKoiFish(yard, [-1.6, 0.16, -0.8], 0.6, 'KoiOrange');
  addSwimmingKoiFish(yard, [-2.2, 0.15, -2.6], -0.8, 'ClothWhite');
  addSwimmingKoiFish(yard, [1.8, 0.16, 1.2], 2.2, 'KoiOrange');
  addSwimmingKoiFish(yard, [2.8, 0.15, 3.2], 1.4, 'FlowerRed');

  addStoneGardenLantern(yard, [1.6, 0.10, 5.8]);
  addStoneGardenLantern(yard, [-4.2, 0.10, -2.4]);

  const pathStones = [
    [0, 5.8], [0, 6.8], [-1.2, 6.2], [-2.4, 5.8], [-3.6, 5.2],
    [0, -5.8], [0, -6.8], [-1.4, -6.0], [-2.8, -5.6], [-3.6, -5.2],
    [1.4, 6.0], [2.6, 5.6], [3.8, 5.2], [4.8, 4.2], [5.4, 3.0],
  ];
  for (const [sx, sz] of pathStones) {
    addBox(yard, 0.75, 0.04, 0.55, 'Stone', [sx, 0.11, sz], [0, (sx + sz) * 0.3, 0]);
  }

  const stepPads = [
    [-3.8, 0.19, -3.6], [-3.0, 0.19, -3.8], [-2.2, 0.19, -4.2],
  ];
  for (const [px, py, pz] of stepPads) {
    addCyl(yard, 0.26, 0.30, 0.12, 7, 'Stone', [px, py, pz]);
    addCyl(yard, 0.24, 0.24, 0.02, 7, 'MossGreen', [px, py + 0.065, pz]);
  }

  addBox(yard, 0.85, 0.28, 0.70, 'StoneDark', [4.8, 0.24, 2.2], [0, 0.3, 0]);
  addCyl(yard, 0.015, 0.01, 1.4, 4, 'Bamboo', [4.5, 0.75, 1.9], [0.3, 0.7, -0.4]);
  addCyl(yard, 0.18, 0.14, 0.28, 6, 'Bamboo', [5.1, 0.48, 2.0]);

  return yard;
}

function buildYard2Dyeworks() {
  const yard = new THREE.Group();
  yard.name = 'house_3001_yard_2_dyeworks';

  addBox(yard, 16.0, 0.10, 16.0, 'Ground', [0, 0.05, 0]);

  const scaffold = new THREE.Group();
  scaffold.position.set(-3.5, 0.1, 0);

  const pillarX = [-2.2, 2.2];
  const pillarZ = [-5.5, -2.75, 0, 2.75, 5.5];
  for (const px of pillarX) {
    for (const pz of pillarZ) {
      addCyl(scaffold, 0.22, 0.25, 0.10, 8, 'Stone', [px, 0.05, pz]);
      addCyl(scaffold, 0.15, 0.17, 5.2, 8, 'WoodPillar', [px, 2.65, pz]);
    }
  }

  for (const px of pillarX) {
    for (const py of [2.4, 3.8, 5.0]) {
      addBox(scaffold, 0.14, 0.16, 12.0, 'WoodTimber', [px, py, 0]);
    }
  }

  for (const pz of pillarZ) {
    for (const py of [2.4, 3.8, 5.0]) {
      addBox(scaffold, 4.6, 0.14, 0.14, 'WoodTimber', [0, py, pz]);
    }
  }

  const fabrics = [
    { z: -4.8, mat: 'ClothBlue', h1: 3.8, h2: 3.2 },
    { z: -3.2, mat: 'ClothRed', h1: 3.9, h2: 2.8 },
    { z: -1.6, mat: 'ClothYellow', h1: 3.7, h2: 3.5 },
    { z: 0.1, mat: 'ClothGreen', h1: 3.8, h2: 2.9 },
    { z: 1.8, mat: 'ClothPurple', h1: 3.9, h2: 3.4 },
    { z: 3.5, mat: 'ClothTeal', h1: 3.6, h2: 3.1 },
    { z: 5.2, mat: 'ClothWhite', h1: 3.5, h2: 3.5 },
  ];

  for (const f of fabrics) {
    addCyl(scaffold, 0.05, 0.05, 4.5, 6, 'Bamboo', [0, 5.02, f.z], [0, 0, Math.PI / 2]);
    addCyl(scaffold, 0.075, 0.075, 3.5, 8, f.mat, [0, 5.04, f.z], [0, 0, Math.PI / 2]);
    addBox(scaffold, 3.5, f.h1, 0.03, f.mat, [0, 5.02 - f.h1 / 2, f.z + 0.05]);
    addBox(scaffold, 3.5, f.h2, 0.03, f.mat, [0, 5.02 - f.h2 / 2, f.z - 0.05]);
    addCyl(scaffold, 0.035, 0.035, 3.7, 4, 'WoodDark', [0, 5.02 - f.h1 + 0.03, f.z + 0.05], [0, 0, Math.PI / 2]);
    addCyl(scaffold, 0.035, 0.035, 3.7, 4, 'WoodDark', [0, 5.02 - f.h2 + 0.03, f.z - 0.05], [0, 0, Math.PI / 2]);
  }

  // 晾布架登高木梯 (稳稳扎根地面，斜搭于晾架端头顶梁
  const ladder = new THREE.Group();
  ladder.position.set(2.2, 0.0, -6.75);
  ladder.rotation.set(0.245, 0, 0);
  const ladderLen = 5.25, ladderWidth = 0.52;
  addBox(ladder, 0.06, ladderLen, 0.08, 'WoodDark', [-ladderWidth / 2, ladderLen / 2, 0]);
  addBox(ladder, 0.06, ladderLen, 0.08, 'WoodDark', [ ladderWidth / 2, ladderLen / 2, 0]);
  for (let ry = 0.45; ry <= 4.85; ry += 0.40) {
    addCyl(ladder, 0.022, 0.022, ladderWidth, 5, 'Bamboo', [0, ry, 0], [0, 0, Math.PI / 2]);
  }
  scaffold.add(ladder);

  yard.add(scaffold);

  addBox(yard, 6.6, 0.12, 13.8, 'BrickBase', [4.2, 0.06, 0]);
  addBox(yard, 6.2, 0.02, 13.4, 'StoneDark', [4.2, 0.13, 0]);
  addBox(yard, 0.35, 0.06, 13.4, 'Stone', [0.85, 0.09, 0]);

  const vats = new THREE.Group();
  vats.position.set(0, 0.1, 0);

  const vatList = [
    { x: 2.5, z: -4.8, col: 'DyeLiquidBlue',   open: false },
    { x: 5.8, z: -4.8, col: 'DyeLiquidRed',    open: false },
    { x: 2.5, z: -2.4, col: 'DyeLiquidYellow', open: false, weight: true }, // 加盖附压缸石
    { x: 5.8, z: -2.4, col: 'DyeLiquidBlue',   open: true  }, // ⭐ 敞开染缸 1：经典靛蓝大染缸
    { x: 2.5, z: 0.0,  col: 'DyeLiquidPurple', open: false },
    { x: 5.8, z: 0.0,  col: 'DyeLiquidTeal',   open: false },
    { x: 2.5, z: 2.4,  col: 'DyeLiquidBlue',   open: false },
    { x: 5.8, z: 2.4,  col: 'DyeLiquidRed',    open: true  }, // ⭐ 敞开染缸 2：经典茜红大染缸
    { x: 2.5, z: 4.8,  col: 'DyeLiquidYellow', open: false },
    { x: 5.8, z: 4.8,  col: 'WaterBlue',       open: false },
  ];

  for (const v of vatList) {
    if (v.open) {
      // 敞开染缸：中空大石缸，无重叠共面，染液自然深浸缸内
      addWaterVat(vats, {
        rOuterTop: 0.82,
        rOuterBot: 0.62,
        rInnerTop: 0.66,
        h: 0.94,
        segs: 12,
        vatMat: 'StoneDark',
        rimMat: 'Stone',
        waterMat: v.col,
        waterLevel: 0.82,
        pos: [v.x, 0.0, v.z],
      });
      // 缸身双道加固铁箍
      addCyl(vats, 0.77, 0.77, 0.04, 12, 'IronMetal', [v.x, 0.40, v.z]);
      addCyl(vats, 0.79, 0.79, 0.04, 12, 'IronMetal', [v.x, 0.78, v.z]);
      // 缸内深插的实木调染长搅拌木桨
      addCyl(vats, 0.035, 0.035, 1.6, 4, 'WoodDark', [v.x + 0.28, 1.25, v.z + 0.12], [0.35, 0.1, 0.25]);
      addBox(vats, 0.14, 0.45, 0.03, 'WoodTimber', [v.x + 0.16, 1.05, v.z + 0.06], [0.35, 0.1, 0.25]);
    } else {
      // 盖盖染缸：粗陶大石缸 + 粗厚拼木圆缸盖 + 加固
      addCyl(vats, 0.76, 0.60, 0.94, 12, 'StoneDark', [v.x, 0.47, v.z]);
      addCyl(vats, 0.77, 0.77, 0.04, 12, 'IronMetal', [v.x, 0.40, v.z]);
      addCyl(vats, 0.79, 0.79, 0.04, 12, 'IronMetal', [v.x, 0.78, v.z]);
      addCyl(vats, 0.82, 0.78, 0.08, 12, 'Stone', [v.x, 0.94, v.z]); // 石质缸沿
      // 严丝合缝实木圆缸盖
      addCyl(vats, 0.84, 0.84, 0.05, 12, 'WoodPlank', [v.x, 1.005, v.z]);
      // 盖上加固十字横木
      addBox(vats, 0.12, 0.03, 1.50, 'WoodDark', [v.x, 1.045, v.z]);
      addBox(vats, 1.50, 0.03, 0.12, 'WoodDark', [v.x, 1.045, v.z]);
      // 木制提把手
      addCyl(vats, 0.025, 0.025, 0.18, 6, 'WoodDark', [v.x, 1.09, v.z], [0, 0, Math.PI / 2]);
      addBox(vats, 0.03, 0.05, 0.03, 'WoodDark', [v.x, 1.07, v.z - 0.08]);
      addBox(vats, 0.03, 0.05, 0.03, 'WoodDark', [v.x, 1.07, v.z + 0.08]);
      // 工坊真实细节：压缸重石
      if (v.weight) {
        addCyl(vats, 0.18, 0.18, 0.10, 8, 'StoneDark', [v.x + 0.25, 1.11, v.z - 0.2]);
      }
    }
    // 缸前踏足实木踏步磴木
    addBox(vats, 0.42, 0.16, 0.32, 'WoodTimber', [v.x - 0.78, 0.14, v.z]);
  }

  yard.add(vats);

  // 1. 青石洗布大水槽 (中空石凿水槽，盛满清亮洗布
  const washTrough = new THREE.Group();
  washTrough.position.set(-0.2, 0.1, -1.8);
  addBox(washTrough, 1.48, 0.16, 4.60, 'Stone', [0, 0.08, 0]);
  addBox(washTrough, 0.14, 0.52, 4.60, 'Stone', [-0.67, 0.34, 0]);
  addBox(washTrough, 0.14, 0.52, 4.60, 'Stone', [ 0.67, 0.34, 0]);
  addBox(washTrough, 1.20, 0.52, 0.14, 'Stone', [0, 0.34, -2.23]);
  addBox(washTrough, 1.20, 0.52, 0.14, 'Stone', [0, 0.34,  2.23]);
  addBox(washTrough, 1.20, 0.02, 4.32, 'WaterBlue', [0, 0.48, 0]);
  addBox(washTrough, 0.90, 0.02, 2.20, 'ClothTeal', [0, 0.49, -0.6]);
  addBox(washTrough, 0.70, 0.40, 0.03, 'ClothTeal', [0.65, 0.40, 0.6], [0, 0, 0.25]);
  addCyl(washTrough, 0.04, 0.035, 0.45, 6, 'WoodDark', [-0.55, 0.64, 1.2], [0, 0.3, Math.PI / 2]);
  yard.add(washTrough);

  // 2. 染料炮制研磨处理台 (处理台上的生药素材、捣
  const prepTable = new THREE.Group();
  prepTable.position.set(-0.2, 0.1, 2.4);
  addBox(prepTable, 1.40, 0.10, 2.40, 'StoneDark', [0, 0.55, 0]);
  addBox(prepTable, 0.16, 0.50, 0.16, 'Stone', [-0.58, 0.25, -1.05]);
  addBox(prepTable, 0.16, 0.50, 0.16, 'Stone', [ 0.58, 0.25, -1.05]);
  addBox(prepTable, 0.16, 0.50, 0.16, 'Stone', [-0.58, 0.25,  1.05]);
  addBox(prepTable, 0.16, 0.50, 0.16, 'Stone', [ 0.58, 0.25,  1.05]);
  addBox(prepTable, 1.16, 0.04, 2.10, 'WoodPlank', [0, 0.20, 0]);
  addBox(prepTable, 0.45, 0.26, 0.55, 'WallEarth', [-0.25, 0.35, -0.5], [0, 0.2, 0]);
  addBox(prepTable, 0.40, 0.24, 0.50, 'Straw', [0.25, 0.34, 0.4], [0, -0.15, 0]);

  // 台面案上道具 1：染料研磨深石臼与石杵 (研磨靛蓝
  addCyl(prepTable, 0.22, 0.16, 0.24, 8, 'StoneDark', [-0.35, 0.72, -0.65]);
  addCyl(prepTable, 0.16, 0.16, 0.03, 8, 'DyeLiquidBlue', [-0.35, 0.78, -0.65]);
  addCyl(prepTable, 0.035, 0.028, 0.42, 6, 'WoodDark', [-0.30, 0.88, -0.65], [0.35, 0, 0.25]);

  // 台面案上道具 2：三只竹编圆形生药染料料盘 (盛放
  addCyl(prepTable, 0.22, 0.20, 0.03, 8, 'Bamboo', [-0.35, 0.615, 0.10]);
  addCyl(prepTable, 0.20, 0.20, 0.02, 8, 'PlantGreen', [-0.35, 0.635, 0.10]);

  addCyl(prepTable, 0.22, 0.20, 0.03, 8, 'Bamboo', [-0.35, 0.615, 0.75]);
  addCyl(prepTable, 0.20, 0.20, 0.02, 8, 'ChiliRed', [-0.35, 0.635, 0.75]);

  addCyl(prepTable, 0.20, 0.18, 0.03, 8, 'Bamboo', [0.30, 0.615, -0.65]);
  addCyl(prepTable, 0.18, 0.18, 0.02, 8, 'FlowerGold', [0.30, 0.635, -0.65]);

  // 台面案上道具 3：调配好的青瓷/陶土染料调色料碗
  addCyl(prepTable, 0.13, 0.09, 0.10, 8, 'Celadon', [0.30, 0.65, 0.05]);
  addCyl(prepTable, 0.10, 0.10, 0.02, 8, 'DyeLiquidTeal', [0.30, 0.68, 0.05]);
  addCyl(prepTable, 0.13, 0.09, 0.10, 8, 'Stone', [0.30, 0.65, 0.45]);
  addCyl(prepTable, 0.10, 0.10, 0.02, 8, 'DyeLiquidYellow', [0.30, 0.68, 0.45]);

  // 台面案上道具 4：试色布样三片
  addBox(prepTable, 0.18, 0.015, 0.18, 'ClothBlue',   [0.32, 0.61, 0.90]);
  addBox(prepTable, 0.18, 0.015, 0.18, 'ClothRed',    [0.10, 0.61, 0.90]);
  addBox(prepTable, 0.18, 0.015, 0.18, 'ClothPurple', [-0.12, 0.61, 0.90]);

  // 台面案上道具 5：木工平布刮板与调色竹片
  addBox(prepTable, 0.26, 0.03, 0.06, 'WoodDark', [-0.30, 0.62, -0.22], [0, 0.4, 0]);
  addBox(prepTable, 0.03, 0.015, 0.28, 'Bamboo',  [0.05, 0.61, 0.25], [0, -0.2, 0]);
  yard.add(prepTable);

  addCyl(yard, 0.48, 0.48, 1.4, 10, 'StoneDark', [-3.8, 0.48, 6.6], [0, 0, Math.PI / 2]);
  addBox(yard, 0.12, 0.65, 0.12, 'WoodDark', [-4.3, 0.95, 6.6]);
  addBox(yard, 0.12, 0.65, 0.12, 'WoodDark', [-3.3, 0.95, 6.6]);
  addBox(yard, 1.4, 0.08, 0.08, 'WoodDark', [-3.8, 1.30, 6.6]);

  addBox(yard, 2.2, 0.60, 0.9, 'WoodTimber', [-1.2, 0.35, 6.6]);
  const bolts = [
    { x: -1.8, y: 0.72, r: 0.10, col: 'ClothBlue' },
    { x: -1.4, y: 0.72, r: 0.10, col: 'ClothRed' },
    { x: -1.0, y: 0.72, r: 0.10, col: 'ClothYellow' },
    { x: -0.6, y: 0.72, r: 0.10, col: 'ClothGreen' },
    { x: -1.6, y: 0.88, r: 0.09, col: 'ClothPurple' },
    { x: -1.2, y: 0.88, r: 0.09, col: 'ClothTeal' },
    { x: -0.8, y: 0.88, r: 0.09, col: 'ClothWhite' },
  ];
  for (const b of bolts) {
    addCyl(yard, b.r, b.r, 0.8, 8, b.col, [b.x, b.y, 6.6], [Math.PI / 2, 0, 0]);
  }

  addCyl(yard, 0.42, 0.35, 0.50, 8, 'Bamboo', [2.5, 0.28, -6.6]);
  addCyl(yard, 0.40, 0.40, 0.05, 8, 'PlantGreen', [2.5, 0.50, -6.6]);

  addCyl(yard, 0.42, 0.35, 0.50, 8, 'Bamboo', [3.6, 0.28, -6.6]);
  addCyl(yard, 0.40, 0.40, 0.05, 8, 'ChiliRed', [3.6, 0.50, -6.6]);

  addCyl(yard, 0.42, 0.35, 0.50, 8, 'Bamboo', [4.7, 0.28, -6.6]);
  addCyl(yard, 0.40, 0.40, 0.05, 8, 'FlowerGold', [4.7, 0.50, -6.6]);

  addBox(yard, 1.2, 0.70, 1.2, 'BrickBase', [6.2, 0.38, -6.5]);
  addBox(yard, 0.40, 0.35, 0.10, 'InteriorVoid', [6.2, 0.20, -5.9]);
  addCyl(yard, 0.52, 0.42, 0.40, 8, 'BrassMetal', [6.2, 0.85, -6.5]);
  addCyl(yard, 0.48, 0.48, 0.03, 8, 'DyeLiquidRed', [6.2, 0.98, -6.5]);
  addBox(yard, 0.6, 0.4, 0.8, 'WoodPlank', [7.1, 0.23, -6.5]);

  return yard;
}

// 11. 5 种精制门扇（house_3001_do
function buildDoorBaseWithLantern() {
  const door = new THREE.Group();
  const w = 1.90, h = 2.00, d = 0.14;

  for (const side of [-1, 1]) {
    const sx = side * 1.02;
    addBox(door, 0.22, 0.14, 0.32, 'StoneDark', [sx, 0.07, 0.10]);
    addBox(door, 0.18, 0.06, 0.28, 'Stone', [sx, 0.17, 0.10]);
    addCyl(door, 0.12, 0.12, 0.14, 12, 'Stone', [sx, 0.30, 0.10], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.08, 0.08, 0.16, 12, 'StoneDark', [sx, 0.30, 0.10], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.035, 0.035, 0.18, 8, 'Stone', [sx, 0.30, 0.10], [Math.PI / 2, 0, 0]);
  }

  addBox(door, 1.90, 0.06, 0.16, 'WoodDark', [0, 0.03, 0.01]);
  addBox(door, 0.44, 0.015, 0.12, 'BrassMetal', [0, 0.065, 0.01]);

  addBox(door, 1.94, 0.10, 0.16, 'WoodDark', [0, h + 0.05, 0.02]);
  addBox(door, 1.90, 0.04, 0.12, 'WoodTimber', [0, h + 0.11, 0.03]);

  for (const zx of [-0.52, -0.18, 0.18, 0.52]) {
    addBox(door, 0.07, 0.07, 0.12, 'WoodDark', [zx, h + 0.05, 0.12]);
    addCyl(door, 0.05, 0.05, 0.035, 8, 'BrassMetal', [zx, h + 0.05, 0.18], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.02, 0.02, 0.02, 8, 'LanternGold', [zx, h + 0.05, 0.20], [Math.PI / 2, 0, 0]);
  }

  addBox(door, 0.14, 0.14, 0.74, 'WoodDark', [0, h + 0.15, 0.37]);
  addBox(door, 0.18, 0.03, 0.76, 'WoodTimber', [0, h + 0.23, 0.37]);
  addBox(door, 0.10, 0.22, 0.10, 'WoodTimber', [0, h + 0.05, 0.18], [-0.55, 0, 0]);
  addBox(door, 0.16, 0.16, 0.03, 'BrassMetal', [0, h + 0.15, 0.74]);
  addCyl(door, 0.03, 0.03, 0.03, 8, 'BrassMetal', [0, h + 0.15, 0.76], [Math.PI / 2, 0, 0]);

  const lantern = new THREE.Group();
  lantern.name = 'lantern_group';
  lantern.position.set(0, h + 0.05, 0.65);

  addCyl(lantern, 0.015, 0.015, 0.30, 4, 'BrassMetal', [0, 0.30, 0]);
  addCyl(lantern, 0.16, 0.22, 0.06, 8, 'LanternGold', [0, 0.16, 0]);
  addCyl(lantern, 0.28, 0.26, 0.40, 8, 'LanternRed', [0, -0.04, 0]);
  addCyl(lantern, 0.285, 0.265, 0.04, 8, 'LanternGold', [0, -0.04, 0]);
  addCyl(lantern, 0.18, 0.14, 0.06, 8, 'LanternGold', [0, -0.26, 0]);
  addCyl(lantern, 0.04, 0.02, 0.35, 6, 'LanternGold', [0, -0.45, 0]);

  const lightSocket2 = new THREE.Group();
  lightSocket2.name = 'socket_light_house_2';
  lightSocket2.position.set(0, -0.04, 0);
  lantern.add(lightSocket2);

  door.add(lantern);
  return door;
}

function buildDoorCarvedLantern() {
  const door = buildDoorBaseWithLantern();
  door.name = 'house_3001_door_1_carved_lantern';

  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);

    addBox(door, leafW, h, d, 'WoodDark', [lx, baseY, 0]);

    addBox(door, leafW - 0.08, 0.06, 0.025, 'WoodTimber', [lx, h - 0.05, 0.075]);
    addBox(door, leafW - 0.08, 0.08, 0.025, 'WoodTimber', [lx, 0.08, 0.075]);
    addBox(door, 0.06, h - 0.16, 0.025, 'WoodTimber', [lx + side * (leafW / 2 - 0.04), baseY, 0.075]);
    addBox(door, 0.06, h - 0.16, 0.025, 'WoodTimber', [lx - side * (leafW / 2 - 0.04), baseY, 0.075]);

    addBox(door, leafW - 0.16, 0.75, 0.03, 'WoodPlank', [lx, 1.48, 0.065]);
    for (const ox of [-0.22, 0, 0.22]) {
      addBox(door, 0.03, 0.75, 0.035, 'WoodDark', [lx + ox, 1.48, 0.08]);
    }
    for (const oy of [-0.24, 0, 0.24]) {
      addBox(door, leafW - 0.16, 0.03, 0.035, 'WoodDark', [lx, 1.48 + oy, 0.08]);
    }
    addBox(door, 0.38, 0.025, 0.038, 'WoodTimber', [lx, 1.48, 0.085], [0, 0, Math.PI / 4]);
    addBox(door, 0.38, 0.025, 0.038, 'WoodTimber', [lx, 1.48, 0.085], [0, 0, -Math.PI / 4]);
    addCyl(door, 0.07, 0.07, 0.04, 8, 'BrassMetal', [lx, 1.48, 0.09], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.03, 0.03, 0.045, 8, 'WoodDark', [lx, 1.48, 0.095], [Math.PI / 2, 0, 0]);

    addBox(door, leafW - 0.12, 0.04, 0.035, 'WoodDark', [lx, 1.08, 0.075]);
    addBox(door, leafW - 0.12, 0.04, 0.035, 'WoodDark', [lx, 0.88, 0.075]);
    addBox(door, leafW - 0.16, 0.14, 0.03, 'WoodTimber', [lx, 0.98, 0.075]);
    addBox(door, 0.36, 0.07, 0.04, 'WoodDark', [lx, 0.98, 0.08]);
    addCyl(door, 0.035, 0.035, 0.045, 6, 'BrassMetal', [lx, 0.98, 0.085], [Math.PI / 2, 0, 0]);

    addBox(door, leafW - 0.16, 0.66, 0.03, 'WoodTimber', [lx, 0.52, 0.075]);
    addBox(door, leafW - 0.24, 0.54, 0.035, 'WoodDark', [lx, 0.52, 0.085]);
    addBox(door, 0.22, 0.22, 0.04, 'WoodPlank', [lx, 0.52, 0.095], [0, 0, Math.PI / 4]);
    addCyl(door, 0.03, 0.03, 0.045, 6, 'BrassMetal', [lx, 0.52, 0.10], [Math.PI / 2, 0, 0]);

    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.07), h - 0.04, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.03), h - 0.09, 0.08]);
    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.07), h - 0.04, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.03), h - 0.09, 0.08]);
    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.07), 0.06, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.03), 0.11, 0.08]);
    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.07), 0.06, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.03), 0.11, 0.08]);

    const kx = lx - side * (leafW * 0.28);
    addCyl(door, 0.11, 0.11, 0.03, 8, 'BrassMetal', [kx, 0.98, 0.09], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.05, 0.05, 0.035, 8, 'BrassMetal', [kx, 0.98, 0.105], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.07, 0.07, 0.025, 10, 'BrassMetal', [kx, 0.86, 0.105], [Math.PI / 2, 0, 0]);
    addBox(door, 0.03, 0.06, 0.03, 'BrassMetal', [kx, 0.92, 0.105]);
  }

  addBox(door, 0.05, h - 0.08, 0.035, 'WoodDark', [0, baseY, 0.085]);
  addCyl(door, 0.03, 0.03, 0.04, 6, 'BrassMetal', [0, 1.48, 0.095], [Math.PI / 2, 0, 0]);
  addCyl(door, 0.03, 0.03, 0.04, 6, 'BrassMetal', [0, 0.52, 0.095], [Math.PI / 2, 0, 0]);

  return door;
}

function buildDoorLatticeLantern() {
  const door = buildDoorBaseWithLantern();
  door.name = 'house_3001_door_1_lattice_lantern';

  const w = 1.90, h = 2.00, d = 0.12;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);

    addBox(door, leafW, h, d, 'WoodPlank', [lx, baseY, 0]);

    addBox(door, leafW, 0.08, 0.03, 'WoodDark', [lx, h - 0.04, 0.065]);
    addBox(door, leafW, 0.10, 0.03, 'WoodDark', [lx, 0.08, 0.065]);
    addBox(door, 0.08, h, 0.03, 'WoodDark', [lx + side * (leafW / 2 - 0.04), baseY, 0.065]);
    addBox(door, 0.08, h, 0.03, 'WoodDark', [lx - side * (leafW / 2 - 0.04), baseY, 0.065]);

    addBox(door, leafW - 0.16, 1.00, 0.02, 'WindowPaper', [lx, 1.38, 0.06]);
    addBox(door, leafW - 0.16, 0.03, 0.03, 'WoodDark', [lx, 1.87, 0.07]);
    addBox(door, leafW - 0.16, 0.03, 0.03, 'WoodDark', [lx, 0.89, 0.07]);

    for (const vx of [-0.27, -0.09, 0.09, 0.27]) {
      addBox(door, 0.025, 0.98, 0.035, 'WoodDark', [lx + vx, 1.38, 0.075]);
    }
    for (const hy of [-0.38, -0.19, 0, 0.19, 0.38]) {
      addBox(door, leafW - 0.18, 0.025, 0.035, 'WoodDark', [lx, 1.38 + hy, 0.075]);
    }
    for (const hy of [-0.19, 0.19]) {
      for (const vx of [-0.18, 0.18]) {
        addBox(door, 0.06, 0.06, 0.04, 'WoodTimber', [lx + vx, 1.38 + hy, 0.078]);
      }
    }
    addBox(door, 0.16, 0.16, 0.042, 'WoodDark', [lx, 1.38, 0.08], [0, 0, Math.PI / 4]);
    addCyl(door, 0.03, 0.03, 0.046, 8, 'BrassMetal', [lx, 1.38, 0.085], [Math.PI / 2, 0, 0]);

    addBox(door, leafW - 0.12, 0.035, 0.035, 'WoodDark', [lx, 0.86, 0.07]);
    addBox(door, leafW - 0.12, 0.035, 0.035, 'WoodDark', [lx, 0.72, 0.07]);
    addBox(door, leafW - 0.16, 0.10, 0.03, 'WoodPlank', [lx, 0.79, 0.07]);
    addBox(door, 0.32, 0.05, 0.035, 'WoodTimber', [lx, 0.79, 0.075]);
    addCyl(door, 0.025, 0.025, 0.04, 6, 'BrassMetal', [lx, 0.79, 0.08], [Math.PI / 2, 0, 0]);

    addBox(door, leafW - 0.16, 0.58, 0.03, 'WoodPlank', [lx, 0.41, 0.065]);
    for (const vx of [-0.20, 0, 0.20]) {
      addBox(door, 0.04, 0.52, 0.035, 'WoodDark', [lx + vx, 0.41, 0.075]);
    }
    addBox(door, leafW - 0.12, 0.04, 0.04, 'WoodDark', [lx, 0.14, 0.075]);

    addBox(door, 0.12, 0.03, 0.025, 'BrassMetal', [lx + side * (leafW / 2 - 0.06), h - 0.04, 0.075]);
    addBox(door, 0.03, 0.12, 0.025, 'BrassMetal', [lx + side * (leafW / 2 - 0.025), h - 0.08, 0.075]);
    addBox(door, 0.12, 0.03, 0.025, 'BrassMetal', [lx + side * (leafW / 2 - 0.06), 0.06, 0.075]);
    addBox(door, 0.03, 0.12, 0.025, 'BrassMetal', [lx + side * (leafW / 2 - 0.025), 0.10, 0.075]);

    const hx = lx - side * (leafW * 0.32);
    addBox(door, 0.035, 0.36, 0.04, 'BrassMetal', [hx, 0.95, 0.09]);
    addCyl(door, 0.04, 0.04, 0.025, 8, 'BrassMetal', [hx, 1.12, 0.085], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.04, 0.04, 0.025, 8, 'BrassMetal', [hx, 0.78, 0.085], [Math.PI / 2, 0, 0]);
    addBox(door, 0.025, 0.04, 0.04, 'BrassMetal', [hx, 1.12, 0.09]);
    addBox(door, 0.025, 0.04, 0.04, 'BrassMetal', [hx, 0.78, 0.09]);
  }

  addBox(door, 0.045, h - 0.08, 0.03, 'WoodDark', [0, baseY, 0.08]);
  addBox(door, 0.06, 0.16, 0.035, 'BrassMetal', [0, 0.95, 0.085]);

  return door;
}

function buildDoorRivetedLantern() {
  const door = buildDoorBaseWithLantern();
  door.name = 'house_3001_door_1_riveted_lantern';

  const w = 1.90, h = 2.00, d = 0.15;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    const pW = leafW / 4;

    for (let pi = 0; pi < 4; pi++) {
      const px = lx - leafW / 2 + pW * (pi + 0.5);
      const isOdd = pi % 2 === 1;
      addBox(door, pW - 0.015, h, d + (isOdd ? 0.01 : 0), isOdd ? 'WoodDark' : 'WoodTimber', [px, baseY, isOdd ? 0.005 : 0]);
      addBox(door, 0.015, h, d * 0.9, 'IronMetal', [px + pW / 2, baseY, 0]);
    }

    addBox(door, leafW, 0.06, d * 1.25, 'IronMetal', [lx, h - 0.03, 0]);
    addBox(door, leafW, 0.14, d * 1.35, 'IronMetal', [lx, 0.09, 0]);
    addBox(door, 0.06, h, d * 1.25, 'IronMetal', [lx + side * (leafW / 2 - 0.03), baseY, 0]);

    const bandYs = [0.28, 0.72, 1.25, 1.72];
    for (const by of bandYs) {
      addBox(door, leafW, 0.09, d * 1.3, 'IronMetal', [lx, by, 0]);
      addBox(door, 0.10, 0.14, d * 1.32, 'IronMetal', [lx + side * (leafW / 2 - 0.08), by, 0]);
      for (const rx of [-0.32, -0.11, 0.11, 0.32]) {
        addCyl(door, 0.028, 0.032, 0.04, 6, 'IronMetal', [lx + rx, by, 0.11], [Math.PI / 2, 0, 0]);
      }
    }

    addBox(door, 0.06, 0.62, d * 1.22, 'IronMetal', [lx, 0.50, 0], [0, 0, side * 0.72]);
    addCyl(door, 0.025, 0.028, 0.04, 6, 'IronMetal', [lx, 0.50, 0.11], [Math.PI / 2, 0, 0]);

    const kx = lx - side * (leafW * 0.28);
    addCyl(door, 0.12, 0.12, 0.035, 6, 'IronMetal', [kx, 1.00, 0.11], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.06, 0.06, 0.04, 6, 'IronMetal', [kx, 1.00, 0.13], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.08, 0.08, 0.03, 8, 'IronMetal', [kx, 0.88, 0.13], [Math.PI / 2, 0, 0]);
    addBox(door, 0.035, 0.08, 0.035, 'IronMetal', [kx, 0.94, 0.13]);

    addBox(door, 0.06, 0.18, 0.04, 'IronMetal', [lx - side * (leafW / 2 - 0.05), 1.00, 0.11]);
  }

  addBox(door, 0.16, 0.05, 0.045, 'IronMetal', [0, 1.00, 0.12]);
  addCyl(door, 0.02, 0.02, 0.05, 6, 'IronMetal', [0, 0.96, 0.125], [Math.PI / 2, 0, 0]);

  return door;
}

function buildDoorHandleLantern() {
  const door = buildDoorBaseWithLantern();
  door.name = 'house_3001_door_1_handle_lantern';

  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    const plankWidths = [0.24, 0.22, 0.26, 0.21];
    let curX = lx - leafW / 2;

    for (let idx = 0; idx < plankWidths.length; idx++) {
      const pw = plankWidths[idx];
      const cx = curX + pw / 2;
      curX += pw;
      const zOffset = idx % 2 === 0 ? 0.006 : -0.006;
      const mat = (idx === 1 || idx === 3) ? 'WoodDark' : 'WoodPlank';
      addBox(door, pw - 0.01, h, d, mat, [cx, baseY, zOffset]);
      addBox(door, 0.01, h, d * 0.9, 'WoodDark', [curX, baseY, 0]);
    }

    const battenYs = [0.32, 1.00, 1.68];
    for (const by of battenYs) {
      addBox(door, leafW, 0.11, d * 1.25, 'WoodDark', [lx, by, 0]);
      for (const bx of [-0.22, 0.22]) {
        addBox(door, 0.04, 0.05, 0.02, 'WoodTimber', [lx + bx, by, 0.09], [0, 0, 0.4]);
        addBox(door, 0.04, 0.05, 0.02, 'WoodTimber', [lx + bx, by, 0.09], [0, 0, -0.4]);
        addCyl(door, 0.015, 0.015, 0.025, 4, 'BrassMetal', [lx + bx, by, 0.10], [Math.PI / 2, 0, 0]);
      }
    }

    const hx = lx - side * (leafW * 0.30);
    addCyl(door, 0.04, 0.04, 0.03, 8, 'BrassMetal', [hx, 1.18, 0.09], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.04, 0.04, 0.03, 8, 'BrassMetal', [hx, 0.82, 0.09], [Math.PI / 2, 0, 0]);
    addBox(door, 0.05, 0.06, 0.07, 'WoodDark', [hx, 1.18, 0.12]);
    addBox(door, 0.05, 0.06, 0.07, 'WoodDark', [hx, 0.82, 0.12]);
    addBox(door, 0.055, 0.44, 0.055, 'WoodDark', [hx, 1.00, 0.15]);
    addBox(door, 0.045, 0.28, 0.065, 'WoodTimber', [hx, 1.00, 0.155]);
    addCyl(door, 0.02, 0.02, 0.06, 6, 'BrassMetal', [hx, 1.00, 0.16], [Math.PI / 2, 0, 0]);

    addBox(door, 0.28, 0.06, 0.04, 'WoodDark', [lx - side * (leafW * 0.18), 1.00, 0.10]);
    addBox(door, 0.08, 0.08, 0.05, 'BrassMetal', [lx - side * (leafW / 2 - 0.05), 1.00, 0.10]);

    addBox(door, 0.10, 0.04, 0.03, 'WoodDark', [lx + side * (leafW / 2 - 0.05), h - 0.03, 0.08]);
    addBox(door, 0.10, 0.04, 0.03, 'WoodDark', [lx + side * (leafW / 2 - 0.05), 0.04, 0.08]);
  }

  return door;
}

function buildDoorRedLantern() {
  const door = buildDoorBaseWithLantern();
  door.name = 'house_3001_door_1_red_lantern';

  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);

    addBox(door, leafW, h, d, 'DoorRed', [lx, baseY, 0]);

    addBox(door, leafW, 0.08, 0.025, 'DoorRedDark', [lx, h - 0.04, 0.075]);
    addBox(door, leafW, 0.12, 0.025, 'DoorRedDark', [lx, 0.08, 0.075]);
    addBox(door, 0.08, h, 0.025, 'DoorRedDark', [lx + side * (leafW / 2 - 0.04), baseY, 0.075]);
    addBox(door, 0.08, h, 0.025, 'DoorRedDark', [lx - side * (leafW / 2 - 0.04), baseY, 0.075]);

    addBox(door, leafW - 0.14, 0.015, 0.03, 'BrassMetal', [lx, h - 0.08, 0.078]);
    addBox(door, leafW - 0.14, 0.015, 0.03, 'BrassMetal', [lx, 0.14, 0.078]);
    addBox(door, 0.015, h - 0.22, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.08), baseY, 0.078]);
    addBox(door, 0.015, h - 0.22, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.08), baseY, 0.078]);

    const colXs = [-0.22, 0, 0.22];
    const rowYs = [0.38, 0.76, 1.22, 1.62];
    for (const ry of rowYs) {
      for (const cx of colXs) {
        const sx = lx + cx;
        addCyl(door, 0.045, 0.045, 0.015, 8, 'BrassMetal', [sx, ry, 0.08], [Math.PI / 2, 0, 0]);
        addCyl(door, 0.035, 0.01, 0.035, 8, 'LanternGold', [sx, ry, 0.098], [Math.PI / 2, 0, 0]);
      }
    }

    const kx = lx - side * (leafW * 0.28);
    const ky = 0.98;
    addCyl(door, 0.12, 0.12, 0.03, 8, 'BrassMetal', [kx, ky, 0.09], [Math.PI / 2, 0, 0]);
    addBox(door, 0.10, 0.10, 0.045, 'LanternGold', [kx, ky + 0.02, 0.105]);
    addCyl(door, 0.05, 0.05, 0.045, 8, 'LanternGold', [kx, ky - 0.02, 0.11], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.08, 0.08, 0.03, 10, 'LanternGold', [kx, ky - 0.12, 0.115], [Math.PI / 2, 0, 0]);
    addBox(door, 0.035, 0.06, 0.035, 'BrassMetal', [kx, ky - 0.06, 0.115]);

    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.07), h - 0.04, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.03), h - 0.09, 0.08]);
    addCyl(door, 0.03, 0.03, 0.035, 6, 'LanternGold', [lx + side * (leafW / 2 - 0.06), h - 0.06, 0.085], [Math.PI / 2, 0, 0]);
    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.07), h - 0.04, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.03), h - 0.09, 0.08]);
    addCyl(door, 0.03, 0.03, 0.035, 6, 'LanternGold', [lx - side * (leafW / 2 - 0.06), h - 0.06, 0.085], [Math.PI / 2, 0, 0]);
    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.07), 0.06, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx + side * (leafW / 2 - 0.03), 0.11, 0.08]);
    addCyl(door, 0.03, 0.03, 0.035, 6, 'LanternGold', [lx + side * (leafW / 2 - 0.06), 0.08, 0.085], [Math.PI / 2, 0, 0]);
    addBox(door, 0.14, 0.04, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.07), 0.06, 0.08]);
    addBox(door, 0.04, 0.14, 0.03, 'BrassMetal', [lx - side * (leafW / 2 - 0.03), 0.11, 0.08]);
    addCyl(door, 0.03, 0.03, 0.035, 6, 'LanternGold', [lx - side * (leafW / 2 - 0.06), 0.08, 0.085], [Math.PI / 2, 0, 0]);

    addBox(door, leafW - 0.08, 0.04, 0.035, 'BrassMetal', [lx, 0.03, 0.08]);
  }

  addBox(door, 0.05, h - 0.08, 0.035, 'DoorRedDark', [0, baseY, 0.085]);
  for (const my of [0.45, 1.00, 1.55]) {
    addBox(door, 0.06, 0.06, 0.04, 'LanternGold', [0, my, 0.09], [0, 0, Math.PI / 4]);
    addCyl(door, 0.02, 0.02, 0.045, 6, 'BrassMetal', [0, my, 0.095], [Math.PI / 2, 0, 0]);
  }

  return door;
}

// 12. 3×3 复合组装辅助 (24×24 外围合
function createMergedPerimeterFence(yardSlots) {
  const wallGroup = new THREE.Group();
  wallGroup.name = 'merged_perimeter_fence';
  const segments = buildYardWallSegments(yardSlots);

  for (const seg of segments) {
    const isNorthSouth = seg.wall === 'wall_north' || seg.wall === 'wall_south';
    const len = isNorthSouth ? seg.s[0] : seg.s[1];

    // 青石/青砖矮基础 (高 0.35)
    const baseW = isNorthSouth ? len : 0.32;
    const baseD = isNorthSouth ? 0.32 : len;
    addBox(wallGroup, baseW, 0.35, baseD, 'BrickBase', [seg.p[0], 0.275, seg.p[2]]);

    // 上部木构排栅 (高 0.70)
    const fenceW = isNorthSouth ? len : 0.12;
    const fenceD = isNorthSouth ? 0.12 : len;
    addBox(wallGroup, fenceW, 0.08, fenceD, 'WoodDark', [seg.p[0], 0.85, seg.p[2]]);
    addBox(wallGroup, fenceW, 0.08, fenceD, 'WoodDark', [seg.p[0], 0.55, seg.p[2]]);

    // 立柱
    const count = 4;
    for (let i = 0; i <= count; i++) {
      const offset = -len / 2 + (len / count) * i;
      const px = isNorthSouth ? seg.p[0] + offset : seg.p[0];
      const pz = isNorthSouth ? seg.p[2] : seg.p[2] + offset;
      addCyl(wallGroup, 0.08, 0.08, 1.05, 6, 'WoodPillar', [px, 0.625, pz]);
    }
  }

  return wallGroup;
}

function addSlopedBeam(group, w, h, p1, p2, matName) {
  const dir = new THREE.Vector3(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
  const len = dir.length();
  const mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2];
  const geom = new THREE.BoxGeometry(w, h, len);
  const mesh = new THREE.Mesh(geom, getMaterial(matName));
  mesh.position.set(...mid);
  const uDir = dir.clone().normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), uDir);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCornerDetails(group, corner) {
  if (corner === 'BL') {
    addSlopedBeam(group, 0.28, 0.12, [-8, 4.30, 8], [-3.8, 2.76, 3.8], 'TileRidge');
    addSlopedBeam(group, 0.36, 0.18, [-8, 4.30, 8], [-12.2, 2.76, 12.2], 'TileRidge');
  } else if (corner === 'BR') {
    addSlopedBeam(group, 0.28, 0.12, [8, 4.30, 8], [3.8, 2.76, 3.8], 'TileRidge');
    addSlopedBeam(group, 0.36, 0.18, [8, 4.30, 8], [12.2, 2.76, 12.2], 'TileRidge');
  } else if (corner === 'TL') {
    addSlopedBeam(group, 0.28, 0.12, [-8, 4.30, -8], [-3.8, 2.76, -3.8], 'TileRidge');
    addSlopedBeam(group, 0.36, 0.18, [-8, 4.30, -8], [-12.2, 2.76, -12.2], 'TileRidge');
  } else if (corner === 'TR') {
    addSlopedBeam(group, 0.28, 0.12, [8, 4.30, -8], [3.8, 2.76, -3.8], 'TileRidge');
    addSlopedBeam(group, 0.36, 0.18, [8, 4.30, -8], [12.2, 2.76, -12.2], 'TileRidge');
  }
}

function getWorldWallToLocal(worldWall, rotY = 0) {
  const normMap = {
    wall_north: [0, -1],
    wall_south: [0, 1],
    wall_east: [1, 0],
    wall_west: [-1, 0],
  };
  const [wx, wz] = normMap[worldWall] || [0, 1];
  const cos = Math.cos(-rotY);
  const sin = Math.sin(-rotY);
  const lx = Math.round(wx * cos + wz * sin);
  const lz = Math.round(-wx * sin + wz * cos);
  if (lz > 0) return 'f2_wall_south';
  if (lz < 0) return 'f2_wall_north';
  if (lx > 0) return 'f2_wall_east';
  if (lx < 0) return 'f2_wall_west';
  return 'f2_wall_south';
}

function buildF2SkyBridge(posA, posB) {
  const bridge = new THREE.Group();
  bridge.name = 'f2_connecting_bridge';
  const midX = (posA[0] + posB[0]) / 2;
  const midZ = (posA[2] + posB[2]) / 2;
  const isNS = Math.abs(posA[2] - posB[2]) > 0.1;

  if (!isNS) {
    // 东西向空中天桥连廊 (Y=3.02 顺接二层甲板)
    addBox(bridge, 2.4, 0.14, 1.6, 'WoodTimber', [midX, 3.02, midZ]);
    addBox(bridge, 2.4, 0.14, 0.14, 'WoodDark', [midX, 2.88, midZ - 0.70]);
    addBox(bridge, 2.4, 0.14, 0.14, 'WoodDark', [midX, 2.88, midZ + 0.70]);
    addSlopedBeam(bridge, 0.10, 0.10, [midX - 1.1, 2.30, midZ - 0.70], [midX - 0.3, 2.88, midZ - 0.70], 'WoodDark');
    addSlopedBeam(bridge, 0.10, 0.10, [midX + 1.1, 2.30, midZ - 0.70], [midX + 0.3, 2.88, midZ - 0.70], 'WoodDark');
    addSlopedBeam(bridge, 0.10, 0.10, [midX - 1.1, 2.30, midZ + 0.70], [midX - 0.3, 2.88, midZ + 0.70], 'WoodDark');
    addSlopedBeam(bridge, 0.10, 0.10, [midX + 1.1, 2.30, midZ + 0.70], [midX + 0.3, 2.88, midZ + 0.70], 'WoodDark');
    addBox(bridge, 2.4, 0.08, 0.08, 'WoodDark', [midX, 3.65, midZ - 0.76]);
    addBox(bridge, 2.4, 0.08, 0.08, 'WoodDark', [midX, 3.65, midZ + 0.76]);
    addBox(bridge, 2.4, 0.06, 0.06, 'WoodDark', [midX, 3.16, midZ - 0.76]);
    addBox(bridge, 2.4, 0.06, 0.06, 'WoodDark', [midX, 3.16, midZ + 0.76]);
    for (let dx = -1.05; dx <= 1.05; dx += 0.35) {
      addBox(bridge, 0.05, 0.42, 0.05, 'WoodDark', [midX + dx, 3.40, midZ - 0.76]);
      addBox(bridge, 0.05, 0.42, 0.05, 'WoodDark', [midX + dx, 3.40, midZ + 0.76]);
    }
  } else {
    // 南北向空中天桥连廊 (Y=3.02 顺接二层甲板)
    addBox(bridge, 1.6, 0.14, 2.4, 'WoodTimber', [midX, 3.02, midZ]);
    addBox(bridge, 0.14, 0.14, 2.4, 'WoodDark', [midX - 0.70, 2.88, midZ]);
    addBox(bridge, 0.14, 0.14, 2.4, 'WoodDark', [midX + 0.70, 2.88, midZ]);
    addSlopedBeam(bridge, 0.10, 0.10, [midX - 0.70, 2.30, midZ - 1.1], [midX - 0.70, 2.88, midZ - 0.3], 'WoodDark');
    addSlopedBeam(bridge, 0.10, 0.10, [midX - 0.70, 2.30, midZ + 1.1], [midX - 0.70, 2.88, midZ + 0.3], 'WoodDark');
    addSlopedBeam(bridge, 0.10, 0.10, [midX + 0.70, 2.30, midZ - 1.1], [midX + 0.70, 2.88, midZ - 0.3], 'WoodDark');
    addSlopedBeam(bridge, 0.10, 0.10, [midX + 0.70, 2.30, midZ + 1.1], [midX + 0.70, 2.88, midZ + 0.3], 'WoodDark');
    addBox(bridge, 0.08, 0.08, 2.4, 'WoodDark', [midX - 0.76, 3.65, midZ]);
    addBox(bridge, 0.08, 0.08, 2.4, 'WoodDark', [midX + 0.76, 3.65, midZ]);
    addBox(bridge, 0.06, 0.06, 2.4, 'WoodDark', [midX - 0.76, 3.16, midZ]);
    addBox(bridge, 0.06, 0.06, 2.4, 'WoodDark', [midX + 0.76, 3.16, midZ]);
    for (let dz = -1.05; dz <= 1.05; dz += 0.35) {
      addBox(bridge, 0.05, 0.42, 0.05, 'WoodDark', [midX - 0.76, 3.40, midZ + dz]);
      addBox(bridge, 0.05, 0.42, 0.05, 'WoodDark', [midX + 0.76, 3.40, midZ + dz]);
    }
  }
  return bridge;
}

function createConnectedCompoundRoof3001(roomSlots, slots = {}) {
  const roofGroup = new THREE.Group();
  roofGroup.name = 'connected_compound_roof';

  const singleSlots = roomSlots.filter((s) => !isRoom2UnitId(slots[s]) && !isRoom3UnitId(slots[s]));
  if (singleSlots.length === 0) return roofGroup;

  const singleSet = new Set(singleSlots);
  const multiSet = new Set(roomSlots.filter((s) => isRoom2UnitId(slots[s]) || isRoom3UnitId(slots[s])));

  const isCornerBL = singleSet.has('BL') && singleSet.has('BC') && singleSet.has('ML');
  const isCornerBR = singleSet.has('BR') && singleSet.has('BC') && singleSet.has('MR');
  const isCornerTL = singleSet.has('TL') && singleSet.has('TC') && singleSet.has('ML');
  const isCornerTR = singleSet.has('TR') && singleSet.has('TC') && singleSet.has('MR');

  const activeSouthSlots = [];
  if (singleSet.has('BL') && (isCornerBL || singleSet.has('BC') || !singleSet.has('ML'))) activeSouthSlots.push('BL');
  if (singleSet.has('BC')) activeSouthSlots.push('BC');
  if (singleSet.has('BR') && (isCornerBR || singleSet.has('BC') || !singleSet.has('MR'))) activeSouthSlots.push('BR');

  const activeNorthSlots = [];
  if (singleSet.has('TL') && (isCornerTL || singleSet.has('TC') || !singleSet.has('ML'))) activeNorthSlots.push('TL');
  if (singleSet.has('TC')) activeNorthSlots.push('TC');
  if (singleSet.has('TR') && (isCornerTR || singleSet.has('TC') || !singleSet.has('MR'))) activeNorthSlots.push('TR');

  const activeWestSlots = [];
  if (singleSet.has('TL') && !activeNorthSlots.includes('TL')) activeWestSlots.push('TL');
  if (singleSet.has('ML')) activeWestSlots.push('ML');
  if (singleSet.has('BL') && !activeSouthSlots.includes('BL')) activeWestSlots.push('BL');

  const activeEastSlots = [];
  if (singleSet.has('TR') && !activeNorthSlots.includes('TR')) activeEastSlots.push('TR');
  if (singleSet.has('MR')) activeEastSlots.push('MR');
  if (singleSet.has('BR') && !activeSouthSlots.includes('BR')) activeEastSlots.push('BR');

  if (activeSouthSlots.length > 0) {
    const minX = activeSouthSlots.includes('BL') ? -8 : activeSouthSlots.includes('BC') ? 0 : 8;
    const maxX = activeSouthSlots.includes('BR') ? 8 : activeSouthSlots.includes('BC') ? 0 : -8;
    const count = (maxX - minX) / 8 + 1;
    const cx = (minX + maxX) / 2;
    const cz = 8;
    const spanW = (count - 1) * 8.0 + 8.4;
    const spanD = 8.4;
    const ridgeLen = spanW - 2.8;

    const westAbut = (activeSouthSlots.includes('BC') && !activeSouthSlots.includes('BL') && multiSet.has('BL')) ||
      (activeSouthSlots.includes('BR') && !activeSouthSlots.includes('BC') && multiSet.has('BC'));
    const eastAbut = (activeSouthSlots.includes('BC') && !activeSouthSlots.includes('BR') && multiSet.has('BR')) ||
      (activeSouthSlots.includes('BL') && !activeSouthSlots.includes('BC') && multiSet.has('BC'));

    roofGroup.add(createRefinedThatchedRoof(cx, cz, spanW, spanD, ridgeLen, 'X', {
      abutMin: westAbut,
      abutMax: eastAbut,
    }));
  }

  if (activeNorthSlots.length > 0) {
    const minX = activeNorthSlots.includes('TL') ? -8 : activeNorthSlots.includes('TC') ? 0 : 8;
    const maxX = activeNorthSlots.includes('TR') ? 8 : activeNorthSlots.includes('TC') ? 0 : -8;
    const count = (maxX - minX) / 8 + 1;
    const cx = (minX + maxX) / 2;
    const cz = -8;
    const spanW = (count - 1) * 8.0 + 8.4;
    const spanD = 8.4;
    const ridgeLen = spanW - 2.8;

    const westAbut = (activeNorthSlots.includes('TC') && !activeNorthSlots.includes('TL') && multiSet.has('TL')) ||
      (activeNorthSlots.includes('TR') && !activeNorthSlots.includes('TC') && multiSet.has('TC'));
    const eastAbut = (activeNorthSlots.includes('TC') && !activeNorthSlots.includes('TR') && multiSet.has('TR')) ||
      (activeNorthSlots.includes('TL') && !activeNorthSlots.includes('TC') && multiSet.has('TC'));

    roofGroup.add(createRefinedThatchedRoof(cx, cz, spanW, spanD, ridgeLen, 'X', {
      abutMin: westAbut,
      abutMax: eastAbut,
    }));
  }

  if (activeWestSlots.length > 0) {
    const cx = -8;
    if (isCornerBL) {
      const northAbut = !activeWestSlots.includes('TL') && multiSet.has('TL');
      const minZ = activeWestSlots.includes('TL') ? -8 : (northAbut ? -4.0 : -4.2);
      const maxZ = 8.0;
      const spanD = maxZ - minZ;
      const cz = (minZ + maxZ) / 2;
      const ridgeLen = spanD - (activeWestSlots.includes('TL') ? 2.8 : 1.4);

      roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, spanD, ridgeLen, 'Z', {
        abutMin: northAbut,
        connectMax: true,
      }));
      addCornerDetails(roofGroup, 'BL');
    } else if (isCornerTL) {
      const southAbut = !activeWestSlots.includes('BL') && multiSet.has('BL');
      const minZ = -8.0;
      const maxZ = activeWestSlots.includes('BL') ? 8 : (southAbut ? 4.0 : 4.2);
      const spanD = maxZ - minZ;
      const cz = (minZ + maxZ) / 2;
      const ridgeLen = spanD - (activeWestSlots.includes('BL') ? 2.8 : 1.4);

      roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, spanD, ridgeLen, 'Z', {
        connectMin: true,
        abutMax: southAbut,
      }));
      addCornerDetails(roofGroup, 'TL');
    } else {
      const minZ = activeWestSlots.includes('TL') ? -8 : 0;
      const maxZ = activeWestSlots.includes('BL') ? 8 : 0;
      const count = (maxZ - minZ) / 8 + 1;
      const cz = (minZ + maxZ) / 2;
      const spanD = (count - 1) * 8.0 + 8.4;
      const ridgeLen = spanD - 2.8;

      const northAbut = activeWestSlots.includes('ML') && !activeWestSlots.includes('TL') && multiSet.has('TL');
      const southAbut = activeWestSlots.includes('ML') && !activeWestSlots.includes('BL') && multiSet.has('BL');

      roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, spanD, ridgeLen, 'Z', {
        abutMin: northAbut,
        abutMax: southAbut,
      }));
    }
  }

  if (activeEastSlots.length > 0) {
    const cx = 8;
    if (isCornerBR) {
      const northAbut = !activeEastSlots.includes('TR') && multiSet.has('TR');
      const minZ = activeEastSlots.includes('TR') ? -8 : (northAbut ? -4.0 : -4.2);
      const maxZ = 8.0;
      const spanD = maxZ - minZ;
      const cz = (minZ + maxZ) / 2;
      const ridgeLen = spanD - (activeEastSlots.includes('TR') ? 2.8 : 1.4);

      roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, spanD, ridgeLen, 'Z', {
        abutMin: northAbut,
        connectMax: true,
      }));
      addCornerDetails(roofGroup, 'BR');
    } else if (isCornerTR) {
      const southAbut = !activeEastSlots.includes('BR') && multiSet.has('BR');
      const minZ = -8.0;
      const maxZ = activeEastSlots.includes('BR') ? 8 : (southAbut ? 4.0 : 4.2);
      const spanD = maxZ - minZ;
      const cz = (minZ + maxZ) / 2;
      const ridgeLen = spanD - (activeEastSlots.includes('BR') ? 2.8 : 1.4);

      roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, spanD, ridgeLen, 'Z', {
        connectMin: true,
        abutMax: southAbut,
      }));
      addCornerDetails(roofGroup, 'TR');
    } else {
      const minZ = activeEastSlots.includes('TR') ? -8 : 0;
      const maxZ = activeEastSlots.includes('BR') ? 8 : 0;
      const count = (maxZ - minZ) / 8 + 1;
      const cz = (minZ + maxZ) / 2;
      const spanD = (count - 1) * 8.0 + 8.4;
      const ridgeLen = spanD - 2.8;

      const northAbut = activeEastSlots.includes('MR') && !activeEastSlots.includes('TR') && multiSet.has('TR');
      const southAbut = activeEastSlots.includes('MR') && !activeEastSlots.includes('BR') && multiSet.has('BR');

      roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, spanD, ridgeLen, 'Z', {
        abutMin: northAbut,
        abutMax: southAbut,
      }));
    }
  }

  return roofGroup;
}

function assemble3x3Compound(config, registry) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const layout = resolveHouse3001Layout(config.slots);
  const roomSlots = layout.roomSlots;
  const yardSlots = layout.yardSlots;
  const mergedQuadrant = layout.mergedQuadrant;

  const roomClones = new Map();
  const coveredByQuad = new Set(mergedQuadrant ? mergedQuadrant.slots : []);

  for (const slot of ALL_SLOTS) {
    const unitId = config.slots[slot];
    if (!unitId) continue;

    if (mergedQuadrant && coveredByQuad.has(slot)) {
      continue;
    }

    const def = registry[unitId];
    if (!def) continue;

    const clone = def.mesh.clone(true);
    clone.position.set(...SLOT_POSITIONS[slot]);
    clone.name = `${slot}_${unitId}`;

    if (def.type === 'room') {
      roomClones.set(slot, clone);
      if (!isRoom2UnitId(unitId) && !isRoom3UnitId(unitId)) {
        const standaloneRoof = clone.getObjectByName('unit_roof');
        if (standaloneRoof) clone.remove(standaloneRoof);
      }
    } else {
      const fence = clone.getObjectByName('standalone_fence');
      if (fence) clone.remove(fence);
    }
    compound.add(clone);
  }

  if (mergedQuadrant && config.yard2Id) {
    const y2Def = registry[config.yard2Id];
    if (y2Def) {
      const y2Clone = y2Def.mesh.clone(true);
      y2Clone.name = `${mergedQuadrant.id}_${config.yard2Id}`;
      y2Clone.position.set(...mergedQuadrant.center);
      compound.add(y2Clone);
    }
  }

  const plannedDoors = layout.doors;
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

    const isMulti = isRoom2UnitId(config.slots[slot]) || isRoom3UnitId(config.slots[slot]);
    const f2 = clone.getObjectByName('floor_2_body') || clone.getObjectByName('floor_2_sentinel');

    if (roomPlan && roomPlan.rotY) {
      if (f2) f2.rotation.y = roomPlan.rotY;
      const f3 = clone.getObjectByName('floor_3_open_pavilion');
      if (f3) f3.rotation.y = roomPlan.rotY;
      const roofLoft = clone.getObjectByName('loft_roof');
      if (roofLoft) roofLoft.rotation.y = roomPlan.rotY;
      const roofTower = clone.getObjectByName('tower_roof');
      if (roofTower) roofTower.rotation.y = roomPlan.rotY;
    }

    for (const wallName of mergedWalls) {
      const wall = clone.getObjectByName(wallName);
      if (wall) clone.remove(wall);

      if (isMulti && f2) {
        const face = wallName.replace('wall_', '');
        const nSlot = neighborSlot(slot, face);
        const nUnit = nSlot ? config.slots[nSlot] : null;
        if (nUnit && (isRoom2UnitId(nUnit) || isRoom3UnitId(nUnit))) {
          const localWallName = getWorldWallToLocal(wallName, roomPlan ? roomPlan.rotY : 0);
          const w2 = f2.getObjectByName(localWallName);
          if (w2) f2.remove(w2);
        }
      }
    }

    for (const wallName of ['wall_south', 'wall_north', 'wall_east', 'wall_west']) {
      if (activeWalls.has(wallName) || mergedWalls.has(wallName)) continue;
      makeFarmWallSolidWindow(clone, wallName);
    }

    for (const d of slotDoors) {
      setFarmCourtyardDoor(clone, d.wall);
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

  if (layout.mergedPairs && layout.mergedPairs.length > 0) {
    const bridges = new THREE.Group();
    bridges.name = 'connecting_room_bridges';
    const seenPair = new Set();
    for (const pair of layout.mergedPairs) {
      const pairKey = [pair.a, pair.b].sort().join('-');
      if (seenPair.has(pairKey)) continue;
      seenPair.add(pairKey);
      const posA = SLOT_POSITIONS[pair.a];
      const posB = SLOT_POSITIONS[pair.b];
      const midX = (posA[0] + posB[0]) / 2;
      const midZ = (posA[2] + posB[2]) / 2;
      const isNS = Math.abs(posA[2] - posB[2]) > 0.1;
      addBox(bridges, isNS ? 6.8 : 1.2, 0.15, isNS ? 1.2 : 6.8, 'Stone', [midX, 0.125, midZ]);
    }
    compound.add(bridges);

    const f2Bridges = new THREE.Group();
    f2Bridges.name = 'f2_connecting_bridges';
    const seenF2Pair = new Set();
    for (const pair of layout.mergedPairs) {
      const uA = config.slots[pair.a];
      const uB = config.slots[pair.b];
      const isMultiA = isRoom2UnitId(uA) || isRoom3UnitId(uA);
      const isMultiB = isRoom2UnitId(uB) || isRoom3UnitId(uB);
      if (isMultiA && isMultiB) {
        const pairKey = [pair.a, pair.b].sort().join('-');
        if (seenF2Pair.has(pairKey)) continue;
        seenF2Pair.add(pairKey);
        f2Bridges.add(buildF2SkyBridge(SLOT_POSITIONS[pair.a], SLOT_POSITIONS[pair.b]));
      }
    }
    if (f2Bridges.children.length > 0) {
      compound.add(f2Bridges);
    }
  }

  compound.add(createConnectedCompoundRoof3001(roomSlots, config.slots));

  if (yardSlots.length > 0) {
    compound.add(createMergedPerimeterFence(yardSlots));
  }

  return compound;
}

// 13. 导出管线 (.glb + manifest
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

// 主执行函数
export function createRegistry() {
  const registry = {
    // 5 种考究单层屋
    house_3001_room_1_main: { mesh: buildRoomMain(), nameZh: '堂屋大正房', type: 'room', size: [8, 8], desc: '宽敞堂屋正房，挑檐雕花额枋，步柱挑廊，青石高台阶，金黄厚草大坡顶压青瓦脊' },
    house_3001_room_1_wing: { mesh: buildRoomWing(), nameZh: '精筑东厢客堂', type: 'room', size: [8, 8], desc: '精修客堂厢房，青砖磨砖对缝下碱，雕花护墙板，支摘花窗，青石小阶' },
    house_3001_room_1_kitchen: { mesh: buildRoomKitchen(), nameZh: '百味大庖厨', type: 'room', size: [8, 8], desc: '多孔青砖大灶台，双口高耸砖砌大烟囱，整齐劈柴垛，酱醋水瓮' },
    house_3001_room_1_storage: { mesh: buildRoomStorage(), nameZh: '太仓丰廪', type: 'room', size: [8, 8], desc: '防潮青石柱架空仓房，粮囤量斗，檐下挂成串金黄玉米红椒' },
    house_3001_room_1_workshop: { mesh: buildRoomWorkshop(), nameZh: '百工巧造坊', type: 'room', size: [8, 8], desc: '巧匠工坊，刨花木案台，长柄大拉锯，木料堆垛，挑青布百工幌子' },

    // 3 种精致双层屋
    house_3001_room_2_loft: { mesh: buildRoom2Loft(), nameZh: '层台凌虚阁', type: 'room', size: [8, 8], desc: '高耸双层重檐大阁，底层明朗堂奥，二层飞挑腰檐与回转美人靠栏杆，长明壁灯' },
    house_3001_room_2_granary: { mesh: buildRoom2Granary(), nameZh: '双层高架广仓', type: 'room', size: [8, 8], desc: '重檐双层广仓丰廪，底层实筑青砖夯土封闭库房，二层穿斗实木板仓配百叶气窗、挑台滑轮吊运木架与丰收挂饰' },
    house_3001_room_2_study: { mesh: buildRoom2Study(), nameZh: '耕读修远书楼', type: 'room', size: [8, 8], desc: '文雅两层书阁，二层宽敞花窗带文魁匾额，观景外挑木露台设文人茶案卷轴、青石绣墩与苍松盆景，飞檐古铜风铃，一层配铜扣书箱与兰草石盆' },

    house_3001_room_3_tower: { mesh: buildRoom3Tower(), nameZh: '摘星登高望月台', type: 'room', size: [8, 8], desc: '三层宏伟古代大望楼，底层石阶抱鼓石与军备防潮储物，二层哨卫巡防配出挑窗檐与更锣，顶层360度通透寻杖木雕望柱护栏，设悬挂大铜钟、黄铜浑天仪、舆图长案、兵器架、飘拂战旗与四角飞檐风铎' },

    // 11 种单格庭院 (8 升级 + 3 娱乐)
    house_3001_yard_1_wild: { mesh: buildYardWild(), nameZh: '苍松怪石野庭', type: 'yard', size: [8, 8], desc: '百年苍松卧藤古枫，青石老碾石磨，残石雕兽与锦簇野草' },
    house_3001_yard_1_poultry: { mesh: buildYardPoultry(), nameZh: '精修双跨禽鸣舍', type: 'yard', size: [8, 8], desc: '阶梯式双坡鸡舍鸭棚，草窝产蛋巢，长排木食槽，竹编防鼠罩' },
    house_3001_yard_1_pigsty: { mesh: buildYardPigsty(), nameZh: '青砖条石豕圈', type: 'yard', size: [8, 8], desc: '坚固青石围圈，瓦顶遮雨小棚，粗石深凿食槽，堆肥泥垛竹叉' },
    house_3001_yard_1_cattleshed: { mesh: buildYardCattleshed(), nameZh: '高架双排牛马棚', type: 'yard', size: [8, 8], desc: '厚实穿斗木架高草棚，双位干草斜排架，石凿大水槽，系马铜环柱' },
    house_3001_yard_1_veggie: { mesh: buildYardVeggie(), nameZh: '沃土四垄菜畦', type: 'yard', size: [8, 8], desc: '四道整齐垄土，白菜甘蓝瓜棚豆架，木提桶与汲水井口' },
    house_3001_yard_1_herb: { mesh: buildYardHerb(), nameZh: '悬壶百草药苑', type: 'yard', size: [8, 8], desc: '多宝格阶梯式青石药圃，灵芝人参，立式晾药高架篾盘，储水青石水缸与药勺' },
    house_3001_yard_1_garden: { mesh: buildYardGarden(), nameZh: '映翠叠石锦鲤池', type: 'yard', size: [8, 8], desc: '青石砌边小池塘，太湖石叠峰假山，石板步桥，小石桌石凳' },
    house_3001_yard_1_doghouse: { mesh: buildYardDoghouse(), nameZh: '护庄良犬精筑舍', type: 'yard', size: [8, 8], desc: '精雕双坡翘檐木犬舍，离地木铺板，食盆骨头，青铜系犬桩' },
    house_3001_yard_1_theatre: { mesh: buildYardTheatre(), nameZh: '梨园古韵雅戏台', type: 'yard', size: [8, 8], desc: '抬高青石台基，木构歇山小戏台，绣花红围幔，乐器长案' },
    house_3001_yard_1_martial: { mesh: buildYardMartial(), nameZh: '投壶演武较艺场', type: 'yard', size: [8, 8], desc: '细沙较艺场地，投壶礼器铜壶羽箭，兵器刀枪架，练武石锁砘子' },
    house_3001_yard_1_tea_garden: { mesh: buildYardTeaGarden(), nameZh: '琴棋听雨清茶苑', type: 'yard', size: [8, 8], desc: '青竹小径，八角攒尖茅草茶亭，棋案木枰与石鼓凳，抚琴长案茶炉' },

    // 3 种 2×2 大庭院 (16×16m)
    house_3001_yard_2_stable_martial: { mesh: buildYard2StableMartial(), nameZh: '大马厩与演武校场', type: 'yard', size: [16, 16], desc: '占地16×16m，西侧为人字双坡排架马厩、马槽料仓与系马桩，东侧为大型演武校场，配备长兵列戟架、双层短兵刀剑架、重步排盾架、起射箭圃箭道、精修木人桩、斩击草人桩、练武石锁石担与聚将战鼓' },
    house_3001_yard_2_pond_garden: { mesh: buildYard2PondGarden(), nameZh: '叠翠流泉水榭大花园', type: 'yard', size: [16, 16], desc: '占地16×16m（4格），中心下沉式锦鲤荷塘与微拱飞虹青石拱桥，临水挑台揽翠观鱼水榭，叠石飞泉太湖石假山，依水垂柳与修竹幽篁，盛开睡莲浮叶、水岸蒲草芦苇、游弋锦鲤与石灯笼' },
    house_3001_yard_2_dyeworks: { mesh: buildYard2Dyeworks(), nameZh: '青蓝万缕大型染坊', type: 'yard', size: [16, 16], desc: '占地16×16m，高耸木构晾布架垂落各色扎染布帛，晾架配登高实木长梯，地面设加盖大染缸与双口敞开调色缸、中空洗布大水槽与生药染料炮制处理台' },

    // 5 种带灯笼门扇
    house_3001_door_1_carved_lantern: { mesh: buildDoorCarvedLantern(), nameZh: '带灯笼雕花木门', type: 'door', size: [2.2, 2.2, 0.7], desc: '精雕如意菱花双开实木门，门枕石抱鼓石基座，四枚雕花门簪，云纹铜包角与八角门钹，门楣挑梁悬挂古风大红灯笼' },
    house_3001_door_1_lattice_lantern: { mesh: buildDoorLatticeLantern(), nameZh: '带灯笼花窗木门', type: 'door', size: [2.2, 2.2, 0.7], desc: '苏式长窗步步锦万字棂花隔扇门，抱鼓石基座，四枚门簪，长款古铜抽手与角铜饰，门楣挑梁悬挂古风大红灯笼' },
    house_3001_door_1_riveted_lantern: { mesh: buildDoorRivetedLantern(), nameZh: '带灯笼铆钉加固木门', type: 'door', size: [2.2, 2.2, 0.7], desc: '硬木通体包铁六棱铆钉庄门，燕尾铁箍与防撞铁靴，斜拉铁带，六角铁铺首与门闩，门楣挑梁悬挂古风大红灯笼' },
    house_3001_door_1_handle_lantern: { mesh: buildDoorHandleLantern(), nameZh: '带灯笼门把木门', type: 'door', size: [2.2, 2.2, 0.7], desc: '榫卯老榆木工匠级雕花大门，穿带燕尾木榫防翘结构，曲木雕花长门把手配铜箍，门楣挑梁悬挂古风大红灯笼' },
    house_3001_door_1_red_lantern: { mesh: buildDoorRedLantern(), nameZh: '带灯笼红漆门', type: 'door', size: [2.2, 2.2, 0.7], desc: '王侯庄园朱红大漆金门钉大门，抱鼓石基座与四枚金门簪，24颗金黄铜门钉，金铜饕餮铺首与如意祥云包角' },
  };

  return registry;
}

async function main() {
  console.log('=== 开始构建 24x24 升级版大型古代农庄 (house_3001) 模型套件 (纯代码真源规范) ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_3001',
      name: '升级版大型古代农庄 Low Poly 组合模型套件 (house_3001)',
      gridSize: '24x24 (由 9 个 8x8 单元构成的 3x3 九宫格局)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在统计 27 种单体与 2x2 大庭院模型资产元数据 ---');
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

    console.log(`[OK] ${id.padEnd(38)} | ${def.nameZh.padEnd(14)} | 面: ${String(stats.triangles).padStart(5)} | 顶: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入 manifest.json
  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n 清单已更新: ${manifestPath}`);
  console.log(` 全部 ${Object.keys(registry).length} 个单体单元构建元数据更新完成！`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('构建失败:', err);
    process.exit(1);
  });
}
