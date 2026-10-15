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
  resolveHouse2001Layout,
  validateHouse2001Layout,
  buildYardWallSegments,
  verifyHouse2001Contracts,
  isRoom2UnitId,
  FACE_ZH,
  fmtDeg,
} from '../house2001_orientation.mjs';

console.log(`[house_2001] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (升级版古风农舍色系与 PBR 质
const MAT_DEFS = {
  WallEarth: { color: 0xC69B67, roughness: 0.94, metalness: 0.05, desc: '加固夯土版筑墙' },
  WallPlaster: { color: 0xF3ECE2, roughness: 0.92, metalness: 0.02, desc: '粉墙白灰带' },
  BrickBase: { color: 0x5E666E, roughness: 0.9, metalness: 0.05, desc: '青砖勒脚下碱' },
  Stone: { color: 0x7E868D, roughness: 0.88, metalness: 0.06, desc: '青石台基与石阶' },
  StoneDark: { color: 0x555C62, roughness: 0.9, metalness: 0.05, desc: '深青石磨槽' },
  Ground: { color: 0x967B59, roughness: 0.96, metalness: 0.02, desc: '黄土砂石地面' },
  MudGround: { color: 0x59432F, roughness: 0.45, metalness: 0.06, desc: '圈舍湿泥地' },
  ThatchMain: { color: 0xD7A753, roughness: 0.9, metalness: 0.0, desc: '金黄丰茂茅草屋面' },
  ThatchRidge: { color: 0xB8883B, roughness: 0.92, metalness: 0.0, desc: '深色茅草脊' },
  TileRidge: { color: 0x363A3E, roughness: 0.75, metalness: 0.08, desc: '压顶青瓦脊与宝顶' },
  TileEaves: { color: 0x484E54, roughness: 0.75, metalness: 0.08, desc: '檐口滴水护瓦' },
  WoodPillar: { color: 0x64442A, roughness: 0.82, metalness: 0.08, desc: '栗壳色木梁柱' },
  WoodTimber: { color: 0x795537, roughness: 0.82, metalness: 0.08, desc: '穿斗梁架与挂落' },
  WoodPlank: { color: 0x8E6847, roughness: 0.8, metalness: 0.06, desc: '实木板材与楼板' },
  WoodDark: { color: 0x442C19, roughness: 0.85, metalness: 0.1, desc: '老深木与窗棂' },
  WoodLight: { color: 0xA3805D, roughness: 0.78, metalness: 0.05, desc: '原木家具案台' },
  Bamboo: { color: 0x9F884F, roughness: 0.7, metalness: 0.05, desc: '青黄竹竿与竹架' },
  DoorRed: { color: 0xA82D24, roughness: 0.65, metalness: 0.08, desc: '朱红大漆门' },
  DoorRedDark: { color: 0x7A1E17, roughness: 0.7, metalness: 0.08, desc: '深红门框' },
  BrassMetal: { color: 0xCA9B3F, roughness: 0.4, metalness: 0.6, desc: '黄铜门环与铜钉' },
  IronMetal: { color: 0x2C2E31, roughness: 0.45, metalness: 0.55, desc: '黑铁包边铆钉与农具' },
  WindowPaper: { color: 0xFDF6EA, roughness: 0.58, metalness: 0.0, desc: '透光高丽纸' },
  LanternRed: { color: 0xD32F2F, roughness: 0.6, metalness: 0.05, desc: '红灯笼锦缎' },
  LanternGold: { color: 0xF1C40F, roughness: 0.4, metalness: 0.4, desc: '灯笼金穗金顶' },
  LanternLight: { color: 0xFFE082, roughness: 0.3, metalness: 0.0, desc: '灯笼内光暖黄' },
  VegGreen: { color: 0x3E8B32, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide, desc: '翠绿蔬菜白菜' },
  VegTurnip: { color: 0xF2EFE6, roughness: 0.75, metalness: 0.0, desc: '白萝卜' },
  HerbGreen: { color: 0x2A7345, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide, desc: '药草青叶' },
  HerbBerry: { color: 0xC0392B, roughness: 0.6, metalness: 0.0, desc: '人参红果' },
  HerbFlower: { color: 0x9B59B6, roughness: 0.75, metalness: 0.0, desc: '紫草药花' },
  FlowerGold: { color: 0xF39C12, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide, desc: '金秋黄菊' },
  FlowerRed: { color: 0xC0392B, roughness: 0.72, metalness: 0.0, desc: '山茶红花' },
  Water: { color: 0x284755, roughness: 0.15, metalness: 0.25, desc: '水池清波' },
  LotusPad: { color: 0x2E7D32, roughness: 0.7, metalness: 0.0, side: THREE.DoubleSide, desc: '池塘荷叶' },
  KoiOrange: { color: 0xE65100, roughness: 0.35, metalness: 0.1, desc: '游弋锦鲤' },
  Celadon: { color: 0x8FAEA4, roughness: 0.35, metalness: 0.1, desc: '青瓷茶具' },
  HerbSlice: { color: 0xE8D8B8, roughness: 0.85, metalness: 0.0, desc: '干切药片人参片' },
  MossGreen: { color: 0x386634, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide, desc: '假山青苔' },
  Straw: { color: 0xD1B065, roughness: 0.92, metalness: 0.0, desc: '金干草草垫' },
  InteriorVoid: { color: 0x18181A, roughness: 1.0, metalness: 0.0, desc: '室内遮光板' },
};

const MATERIALS = {};
for (const [name, def] of Object.entries(MAT_DEFS)) {
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.roughness,
    metalness: def.metalness,
    flatShading: true,
    side: def.side || (name.startsWith('Thatch') ? THREE.DoubleSide : THREE.FrontSide),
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

function addSphere(group, r, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geom = new THREE.SphereGeometry(r, segs, Math.max(3, Math.floor(segs / 2)));
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createPetalGeometry(length = 0.28, width = 0.16, pitch = 0.28, cup = 0.32) {
  const lift = Math.sin(pitch) * length;
  const midY = lift * 0.52 + width * cup * 0.5;
  const midZ = length * 0.52;
  const halfW = width * 0.5;

  // 4 个控制顶点：基部 (0,0,0)，左右两翼展开
  const base = [0, 0, 0];
  const right = [halfW, midY, midZ];
  const tip = [0, lift, length];
  const left = [-halfW, midY, midZ];

  // 双面三角形索引（正反面可见，防止背向剔除）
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
  return geom;
}

function addPetalLeaf(group, length, width, matName, pos = [0, 0, 0], rot = [0, 0, 0], opts = {}) {
  const geom = createPetalGeometry(length, width, opts.pitch ?? 0.28, opts.cup ?? 0.32);
  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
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

  // 1. 左侧实墙 (U: uMin ~ winUMi
  const leftW = winUMin - uMin;
  if (leftW > 0.01) {
    const leftUCenter = (uMin + winUMin) / 2;
    if (axis === 'X') {
      addBox(group, leftW, totalH, thick, matName, [cx + leftUCenter, cy, cz]);
    } else {
      addBox(group, thick, totalH, leftW, matName, [cx, cy, cz + leftUCenter]);
    }
  }

  // 2. 右侧实墙 (U: winUMax ~ uMa
  const rightW = uMax - winUMax;
  if (rightW > 0.01) {
    const rightUCenter = (winUMax + uMax) / 2;
    if (axis === 'X') {
      addBox(group, rightW, totalH, thick, matName, [cx + rightUCenter, cy, cz]);
    } else {
      addBox(group, thick, totalH, rightW, matName, [cx, cy, cz + rightUCenter]);
    }
  }

  // 3. 窗下实墙 (U: winUMin ~ win
  const botH = winYMin - yMin;
  if (botH > 0.01) {
    const botYCenter = (yMin + winYMin) / 2;
    if (axis === 'X') {
      addBox(group, winW, botH, thick, matName, [cx + uOffset, botYCenter, cz]);
    } else {
      addBox(group, thick, botH, winW, matName, [cx, botYCenter, cz + uOffset]);
    }
  }

  // 4. 窗上实墙 (U: winUMin ~ win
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

  // 1. 暖白透光窗纸背板
  addBox(win, w, h, d * 0.4, 'WindowPaper', [0, 0, 0]);

  // 2. 外木框
  const frameThick = 0.08;
  addBox(win, w, frameThick, d * 0.8, 'WoodDark', [0, h / 2 - frameThick / 2, 0]);
  addBox(win, w, frameThick, d * 0.8, 'WoodDark', [0, -h / 2 + frameThick / 2, 0]);
  addBox(win, frameThick, h, d * 0.8, 'WoodDark', [-w / 2 + frameThick / 2, 0, 0]);
  addBox(win, frameThick, h, d * 0.8, 'WoodDark', [w / 2 - frameThick / 2, 0, 0]);

  // 3. 窗棂格心 (直棂或万字方格)
  const cols = opts.cols || 3;
  const rows = opts.rows || 3;
  for (let c = 1; c < cols; c++) {
    const x = -w / 2 + (w / cols) * c;
    addBox(win, 0.04, h - frameThick * 2, d * 0.6, 'WoodDark', [x, 0, 0.02]);
  }
  for (let r = 1; r < rows; r++) {
    const y = -h / 2 + (h / rows) * r;
    addBox(win, w - frameThick * 2, 0.04, d * 0.6, 'WoodDark', [0, y, 0.02]);
  }

  // 撑窗（可选）：细竹支杆撑开下半部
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

  // 1. 深木大门框
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW, 0.16, jambDepth + 0.02, 'WoodDark', [0, frameH / 2 - 0.08, 0]); // 门楣额枋
  addBox(doorway, frameW, 0.12, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.06, 0]); // 门槛

  // 门楣上方雕花雀替饰条
  addBox(doorway, frameW + 0.12, 0.08, jambDepth * 0.6, 'WoodTimber', [0, frameH / 2 + 0.04, 0]);

  // 2. 内部遮光背板
  const clearW = frameW - jambThick * 2;
  const clearH = frameH - 0.16 - 0.12;
  addBox(doorway, clearW + 0.08, clearH + 0.08, 0.04, 'InteriorVoid', [0, -0.02, -0.08]);

  // 3. 门扇挂接挂点 socket_door
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  // 4. 强光源挂点 socket_light_hou
  const lightSocket2 = new THREE.Group();
  lightSocket2.name = 'socket_light_house_2';
  lightSocket2.position.set(0, frameH / 2 + 0.18, 0.28);
  doorway.add(lightSocket2);

  group.add(doorway);
  return doorway;
}

// 4. 屋顶构建辅助 (考究草顶 + 压顶瓦脊)

function createRefinedThatchedRoof(cx, cz, spanW, spanD, ridgeLen, ridgeDir = 'X') {
  const roof = new THREE.Group();
  roof.name = 'unit_roof';
  roof.position.set(cx, 0, cz);

  const baseH = 2.66;
  const peakH = 4.30;
  const eavesH = 2.76;

  // 1. 底层木椽垫圈
  addBox(roof, spanW, 0.14, spanD, 'WoodDark', [0, baseH + 0.07, 0]);

  // 2. 金黄丰厚草坡瓦层 (4层阶梯平滑收紧)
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

  // 3. 檐口厚草滴水包边
  addBox(roof, spanW + 0.14, 0.09, spanD + 0.14, 'ThatchRidge', [0, eavesH + 0.04, 0]);

  // 4. 正脊厚瓦压脊 (草顶瓦脊结构)
  if (ridgeDir === 'X') {
    // 主瓦脊
    addBox(roof, ridgeLen + 0.8, 0.28, 0.65, 'TileRidge', [0, peakH, 0]);
    // 两端起翘鸱吻/脊头
    addBox(roof, 0.35, 0.25, 0.55, 'TileRidge', [-(ridgeLen + 0.8) / 2 + 0.15, peakH + 0.10, 0], [0, 0, 0.32]);
    addBox(roof, 0.35, 0.25, 0.55, 'TileRidge', [(ridgeLen + 0.8) / 2 - 0.15, peakH + 0.10, 0], [0, 0, -0.32]);
    // 脊中葫芦宝顶
    addCone(roof, 0.16, 0.30, 6, 'TileRidge', [0, peakH + 0.22, 0]);

    // 木压草防风木架 (农舍特色)
    const battenCount = 4;
    for (let b = 0; b <= battenCount; b++) {
      const bx = -ridgeLen / 2 + (ridgeLen / battenCount) * b;
      addBox(roof, 0.06, 0.06, spanD * 0.85, 'WoodDark', [bx, (peakH + eavesH) / 2 + 0.06, 0]);
    }
  } else {
    addBox(roof, 0.65, 0.28, ridgeLen + 0.8, 'TileRidge', [0, peakH, 0]);
    addBox(roof, 0.55, 0.25, 0.35, 'TileRidge', [0, peakH + 0.10, -(ridgeLen + 0.8) / 2 + 0.15], [-0.32, 0, 0]);
    addBox(roof, 0.55, 0.25, 0.35, 'TileRidge', [0, peakH + 0.10, (ridgeLen + 0.8) / 2 - 0.15], [0.32, 0, 0]);
    addCone(roof, 0.16, 0.30, 6, 'TileRidge', [0, peakH + 0.22, 0]);

    const battenCount = 4;
    for (let b = 0; b <= battenCount; b++) {
      const bz = -ridgeLen / 2 + (ridgeLen / battenCount) * b;
      addBox(roof, spanW * 0.85, 0.06, 0.06, 'WoodDark', [0, (peakH + eavesH) / 2 + 0.06, bz]);
    }
  }

  return roof;
}

// 5. 房基础骨架 (8x8 单元)

function buildRoomBase(options = {}) {
  const group = new THREE.Group();

  // 1. 无缝大地台 (Y: 0 ~ 0.10, 厚
  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 2. 双层规整青石台基 (彻底杜绝穿模与闪烁)
  addBox(group, 7.4, 0.06, 7.4, 'StoneDark', [0, 0.08, 0]);
  addBox(group, 7.2, 0.10, 7.2, 'Stone', [0, 0.16, 0]);

  // 3. 原木主立柱与青石柱础
  const pillarGroup = new THREE.Group();
  pillarGroup.name = 'structural_pillars';
  const pillarCoords = [
    [-3.4, -3.4], [3.4, -3.4],
    [-3.4, 3.4], [3.4, 3.4],
  ];
  for (const [px, pz] of pillarCoords) {
    // 青石覆盆柱础 (Y: 0.21 ~ 0.26)
    addCyl(pillarGroup, 0.22, 0.25, 0.05, 8, 'Stone', [px, 0.235, pz]);
    // 粗圆原木立柱 (Y: 0.26 ~ 2.47, 高
    addCyl(pillarGroup, 0.16, 0.18, 2.21, 8, 'WoodPillar', [px, 0.26 + 2.21 / 2, pz]);
  }
  group.add(pillarGroup);

  const beamY = 2.56; // 额枋横梁高度 (Y: 2.46 ~ 2.66)

  // 4. 四面墙体 (青砖勒脚 + 夯土实墙，开窗处精
  // 北侧后墙
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, -3.4]);
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.41, -3.4]);
  addWallWithWindow(wallNorth, 6.44, 1.85, 0.30, 'WallEarth', [0, 1.535, -3.4], { uOffset: 0, yOffset: 0.315, w: 1.8, h: 0.7 }, 'X');
  addLatticeWindow(wallNorth, 1.8, 0.7, 0.36, [0, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  // 西侧墙体
  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodPillar', [-3.4, beamY, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.41, 0]);
  addWallWithWindow(wallWest, 6.44, 1.85, 0.30, 'WallEarth', [-3.4, 1.535, 0], { uOffset: 0, yOffset: -0.135, w: 1.6, h: 1.1 }, 'Z');
  addLatticeWindow(wallWest, 1.6, 1.1, 0.36, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  group.add(wallWest);

  // 东侧墙体
  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodPillar', [3.4, beamY, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.41, 0]);
  addWallWithWindow(wallEast, 6.44, 1.85, 0.30, 'WallEarth', [3.4, 1.535, 0], { uOffset: 0, yOffset: -0.135, w: 1.6, h: 1.1 }, 'Z');
  addLatticeWindow(wallEast, 1.6, 1.1, 0.36, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  group.add(wallEast);

  // 南侧正门墙体
  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.41, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.41, 3.4]);
  addWallWithWindow(wallSouth, 2.12, 1.85, 0.30, 'WallEarth', [-2.16, 1.535, 3.4], { uOffset: 0, yOffset: -0.135, w: 1.1, h: 1.0 }, 'X');
  addWallWithWindow(wallSouth, 2.12, 1.85, 0.30, 'WallEarth', [2.16, 1.535, 3.4], { uOffset: 0, yOffset: -0.135, w: 1.1, h: 1.0 }, 'X');
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [-2.16, 1.40, 3.4], [0, 0, 0], { propped: !!options.proppedFront });
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [2.16, 1.40, 3.4], [0, 0, 0]);

  // 门套与 socket_door + socket_
  addFarmDoorway(wallSouth, [0, 1.28, 3.4]);

  // 门前青石两级踏步
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.09, 0.35, 'Stone', [0, 0.155, 3.775]);
  addBox(steps, 2.6, 0.06, 0.35, 'Stone', [0, 0.080, 4.125]);
  wallSouth.add(steps);

  group.add(wallSouth);

  // 5. 弱光源挂点 socket_light_hou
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
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.41, 3.4]);
    addWallWithWindow(wall, 2.24, 1.85, 0.30, 'WallEarth', [0, 1.535, 3.4], { uOffset: 0, yOffset: -0.135, w: 1.4, h: 1.1 }, 'X');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [0, 1.40, 3.4], [0, 0, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.24, 0.40, 0.32, 'BrickBase', [0, 0.41, -3.4]);
    addWallWithWindow(wall, 2.24, 1.85, 0.30, 'WallEarth', [0, 1.535, -3.4], { uOffset: 0, yOffset: -0.135, w: 1.4, h: 1.1 }, 'X');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [0, 1.40, -3.4], [0, Math.PI, 0]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [3.4, 0.41, 0]);
    addWallWithWindow(wall, 2.24, 1.85, 0.30, 'WallEarth', [3.4, 1.535, 0], { uOffset: 0, yOffset: -0.135, w: 1.4, h: 1.1 }, 'Z');
    addLatticeWindow(wall, 1.4, 1.1, 0.36, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.32, 0.40, 2.24, 'BrickBase', [-3.4, 0.41, 0]);
    addWallWithWindow(wall, 2.24, 1.85, 0.30, 'WallEarth', [-3.4, 1.535, 0], { uOffset: 0, yOffset: -0.135, w: 1.4, h: 1.1 }, 'Z');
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

  // 门前青石踏步
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  steps.position.set(pos[0], 0, pos[2]);
  steps.rotation.y = rotY;
  addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 0.375]);
  addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 0.725]);
  wall.add(steps);
}

// 6. 5 种更精致考究的单层屋（house_200

/* 1. 堂屋正房 (room_1_main) */
function buildRoomMain() {
  const room = buildRoomBase();
  room.name = 'house_2001_room_1_main';

  // 前挑廊轩步柱 (两根外挑前檐立柱 + 雀替雕花)
  addCyl(room, 0.12, 0.14, 2.3, 8, 'WoodPillar', [-2.4, 1.35, 3.9]);
  addCyl(room, 0.12, 0.14, 2.3, 8, 'WoodPillar', [2.4, 1.35, 3.9]);
  addCyl(room, 0.18, 0.20, 0.05, 8, 'Stone', [-2.4, 0.225, 3.9]);
  addCyl(room, 0.18, 0.20, 0.05, 8, 'Stone', [2.4, 0.225, 3.9]);
  // 挑梁
  addBox(room, 0.14, 0.14, 0.7, 'WoodTimber', [-2.4, 2.50, 3.65]);
  addBox(room, 0.14, 0.14, 0.7, 'WoodTimber', [2.4, 2.50, 3.65]);
  addBox(room, 5.0, 0.14, 0.14, 'WoodTimber', [0, 2.50, 3.9]);

  // 考究厚草瓦脊顶
  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

/* 2. 雅致厢房 (room_1_wing) */
function buildRoomWing() {
  const room = buildRoomBase({ proppedFront: true });
  room.name = 'house_2001_room_1_wing';

  // 外挑木窗台与精致青石花台
  addBox(room, 2.6, 0.10, 0.40, 'WoodPlank', [2.16, 0.85, 3.65]);
  // 青石花盆与小兰花
  addBox(room, 0.6, 0.22, 0.30, 'Stone', [2.16, 1.01, 3.65]);
  addBox(room, 0.4, 0.18, 0.20, 'HerbGreen', [2.16, 1.20, 3.65]);
  addCone(room, 0.06, 0.12, 5, 'FlowerGold', [2.16, 1.32, 3.65]);

  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

/* 3. 双灶膳房 (room_1_kitchen) */
function buildRoomKitchen() {
  const room = buildRoomBase();
  room.name = 'house_2001_room_1_kitchen';

  // 后墙高耸青砖双口大烟囱 (穿顶而起)
  addBox(room, 0.70, 4.40, 0.70, 'BrickBase', [-2.2, 2.30, -3.7]);
  addBox(room, 0.85, 0.12, 0.85, 'TileRidge', [-2.2, 4.52, -3.7]);
  addCone(room, 0.18, 0.25, 4, 'TileRidge', [-2.2, 4.70, -3.7]);

  // 外墙整齐原木劈柴垛
  const woodStack = new THREE.Group();
  woodStack.position.set(2.4, 0.20, 3.75);
  for (let y = 0; y < 3; y++) {
    for (let x = -2; x <= 2; x++) {
      addCyl(woodStack, 0.07, 0.07, 0.65, 6, 'WoodDark', [x * 0.16, 0.10 + y * 0.16, 0], [Math.PI / 2, 0, 0]);
    }
  }
  room.add(woodStack);

  // 粗陶大储水瓮 (配杉木圆盖)
  addCyl(room, 0.40, 0.32, 0.85, 10, 'MudGround', [-3.75, 0.625, 1.2]);
  addCyl(room, 0.42, 0.42, 0.06, 10, 'WoodPlank', [-3.75, 1.08, 1.2]);

  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

/* 4. 架空仓廪 (room_1_storage) */
function buildRoomStorage() {
  const room = buildRoomBase();
  room.name = 'house_2001_room_1_storage';

  // 架空防潮通风青石条下枕
  for (let x = -2.8; x <= 2.8; x += 1.4) {
    addBox(room, 0.22, 0.25, 6.8, 'StoneDark', [x, 0.20, 0]);
  }

  // 檐下悬挂金黄玉米串与火红辣椒串
  const cornStrands = [-1.4, -1.0, 1.0, 1.4];
  for (const cx of cornStrands) {
    addCyl(room, 0.05, 0.04, 0.65, 6, 'FlowerGold', [cx, 2.15, 3.65]);
    addCyl(room, 0.04, 0.02, 0.55, 6, 'HerbBerry', [cx + 0.12, 2.10, 3.65]);
  }

  // 门旁整齐扎口麻袋与量斗
  addCyl(room, 0.26, 0.24, 0.55, 8, 'Straw', [-2.8, 0.475, 3.75]);
  addCyl(room, 0.24, 0.22, 0.50, 8, 'Straw', [-2.35, 0.45, 3.75]);
  addBox(room, 0.35, 0.28, 0.35, 'WoodPlank', [-2.8, 0.89, 3.75]);

  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

/* 5. 巧作茶堂 (room_1_workshop) */
function buildRoomWorkshop() {
  const room = buildRoomBase();
  room.name = 'house_2001_room_1_workshop';

  // 外檐木工案台配推刨与大木槌
  const bench = new THREE.Group();
  bench.position.set(2.2, 0.20, 3.75);
  addBox(bench, 1.8, 0.10, 0.60, 'WoodPlank', [0, 0.65, 0]);
  addBox(bench, 0.10, 0.60, 0.10, 'WoodPillar', [-0.75, 0.30, -0.22]);
  addBox(bench, 0.10, 0.60, 0.10, 'WoodPillar', [0.75, 0.30, -0.22]);
  addBox(bench, 0.10, 0.60, 0.10, 'WoodPillar', [-0.75, 0.30, 0.22]);
  addBox(bench, 0.10, 0.60, 0.10, 'WoodPillar', [0.75, 0.30, 0.22]);
  // 木推刨
  addBox(bench, 0.28, 0.10, 0.12, 'WoodDark', [-0.3, 0.75, 0]);
  // 墨斗
  addBox(bench, 0.15, 0.08, 0.10, 'WoodDark', [0.3, 0.74, 0]);
  room.add(bench);

  // 西墙斜倚刨光厚木板
  addBox(room, 0.10, 1.8, 0.60, 'WoodPlank', [-3.75, 1.05, 1.5], [0, 0, 0.18]);

  // 前檐挑出青布茶幌
  const flag = new THREE.Group();
  flag.position.set(-2.5, 2.45, 3.75);
  addCyl(flag, 0.03, 0.03, 0.9, 4, 'Bamboo', [0, 0, 0.35], [Math.PI / 2, 0, 0]);
  addBox(flag, 0.45, 0.65, 0.02, 'ThatchMain', [0, -0.32, 0.65]);
  room.add(flag);

  room.add(createRefinedThatchedRoof(0, 0, 8.4, 8.4, 5.6, 'X'));
  return room;
}

// 7. 3 种精致的双层屋（house_2001_r

function buildDoubleStoryBase(options = {}) {
  const group = new THREE.Group();

  // 1. 无缝地面与双层规整青石台基 (彻底根除基座穿
  // 1.1 黄土砂石地面 (Y: 0 ~ 0.10)
  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1.2 下层深青石散水基石 (Y: 0.05 ~
  addBox(group, 7.4, 0.06, 7.4, 'StoneDark', [0, 0.08, 0]);

  // 1.3 上层主青石规整大台基 (Y: 0.11 ~
  addBox(group, 7.2, 0.10, 7.2, 'Stone', [0, 0.16, 0]);

  // 2. 底层四根粗大立柱与青石柱础 (柱础紧密安放于
  const pillars = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];
  for (const [px, pz] of pillars) {
    addCyl(group, 0.24, 0.26, 0.05, 8, 'Stone', [px, 0.235, pz]);
    addCyl(group, 0.18, 0.20, 2.21, 8, 'WoodPillar', [px, 0.26 + 2.21 / 2, pz]);
  }

  const beamY1 = 2.56;

  // 3. 底层四面墙体 (青砖勒脚 + 夯土实墙，开窗
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY1, -3.4]);
  addBox(wallNorth, 6.44, 0.40, 0.32, 'BrickBase', [0, 0.41, -3.4]);
  addWallWithWindow(wallNorth, 6.44, 1.85, 0.30, 'WallEarth', [0, 1.535, -3.4], { uOffset: 0, yOffset: 0.315, w: 1.8, h: 0.7 }, 'X');
  addLatticeWindow(wallNorth, 1.8, 0.7, 0.36, [0, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodPillar', [-3.4, beamY1, 0]);
  addBox(wallWest, 0.32, 0.40, 6.44, 'BrickBase', [-3.4, 0.41, 0]);
  addWallWithWindow(wallWest, 6.44, 1.85, 0.30, 'WallEarth', [-3.4, 1.535, 0], { uOffset: 0, yOffset: -0.135, w: 1.6, h: 1.1 }, 'Z');
  addLatticeWindow(wallWest, 1.6, 1.1, 0.36, [-3.4, 1.40, 0], [0, -Math.PI / 2, 0]);
  group.add(wallWest);

  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodPillar', [3.4, beamY1, 0]);
  addBox(wallEast, 0.32, 0.40, 6.44, 'BrickBase', [3.4, 0.41, 0]);
  addWallWithWindow(wallEast, 6.44, 1.85, 0.30, 'WallEarth', [3.4, 1.535, 0], { uOffset: 0, yOffset: -0.135, w: 1.6, h: 1.1 }, 'Z');
  addLatticeWindow(wallEast, 1.6, 1.1, 0.36, [3.4, 1.40, 0], [0, Math.PI / 2, 0]);
  group.add(wallEast);

  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY1, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [-2.16, 0.41, 3.4]);
  addBox(wallSouth, 2.12, 0.40, 0.32, 'BrickBase', [2.16, 0.41, 3.4]);
  addWallWithWindow(wallSouth, 2.12, 1.85, 0.30, 'WallEarth', [-2.16, 1.535, 3.4], { uOffset: 0, yOffset: -0.135, w: 1.1, h: 1.0 }, 'X');
  addWallWithWindow(wallSouth, 2.12, 1.85, 0.30, 'WallEarth', [2.16, 1.535, 3.4], { uOffset: 0, yOffset: -0.135, w: 1.1, h: 1.0 }, 'X');
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [-2.16, 1.40, 3.4], [0, 0, 0]);
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.36, [2.16, 1.40, 3.4], [0, 0, 0]);

  // 门套
  addFarmDoorway(wallSouth, [0, 1.28, 3.4]);

  // 门前两级青石踏步 (上级 Y: 0.11 ~ 0.
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.09, 0.35, 'Stone', [0, 0.155, 3.775]);
  addBox(steps, 2.6, 0.06, 0.35, 'Stone', [0, 0.080, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  // 4. 层间飞挑腰檐 (Y: 2.60 ~ 2.85
  const midEaves = new THREE.Group();
  midEaves.name = 'mid_eaves';
  addBox(midEaves, 8.2, 0.10, 8.2, 'ThatchRidge', [0, 2.68, 0]);
  addBox(midEaves, 7.8, 0.12, 7.8, 'ThatchMain', [0, 2.76, 0]);
  group.add(midEaves);

  // 5. 二层厚木楼面 (Y = 2.80)
  addBox(group, 7.2, 0.12, 7.2, 'WoodPlank', [0, 2.80, 0]);

  // 6. 二层立柱 (高 1.95, Y: 2.86
  const pillarsL2 = [[-3.1, -3.1], [3.1, -3.1], [-3.1, 3.1], [3.1, 3.1]];
  for (const [px, pz] of pillarsL2) {
    addCyl(group, 0.14, 0.16, 1.95, 8, 'WoodPillar', [px, 2.86 + 1.95 / 2, pz]);
  }
  const beamY2 = 4.80; // 二层额枋横梁

  // 7. 二层上部建筑体与花窗 (彻底消除二楼窗户穿模
  const l2Group = new THREE.Group();
  l2Group.name = 'level_2_structure';

  // 7.1 北侧二层墙 (开辟宽 1.6m, 高 0.
  addBox(l2Group, 6.2, 0.16, 0.20, 'WoodPillar', [0, beamY2, -3.1]);
  addWallWithWindow(l2Group, 5.96, 1.80, 0.24, 'WallEarth', [0, 3.80, -3.1], { uOffset: 0, yOffset: 0.10, w: 1.6, h: 0.9 }, 'X');
  addLatticeWindow(l2Group, 1.6, 0.9, 0.32, [0, 3.90, -3.1], [0, Math.PI, 0]);

  // 7.2 西侧二层墙 (开辟宽 1.4m, 高 0.
  addBox(l2Group, 0.20, 0.16, 6.2, 'WoodPillar', [-3.1, beamY2, 0]);
  addWallWithWindow(l2Group, 5.96, 1.80, 0.24, 'WallEarth', [-3.1, 3.80, 0], { uOffset: 0, yOffset: 0.10, w: 1.4, h: 0.9 }, 'Z');
  addLatticeWindow(l2Group, 1.4, 0.9, 0.32, [-3.1, 3.90, 0], [0, -Math.PI / 2, 0]);

  // 7.3 东侧二层墙 (开辟宽 1.4m, 高 0.
  addBox(l2Group, 0.20, 0.16, 6.2, 'WoodPillar', [3.1, beamY2, 0]);
  addWallWithWindow(l2Group, 5.96, 1.80, 0.24, 'WallEarth', [3.1, 3.80, 0], { uOffset: 0, yOffset: 0.10, w: 1.4, h: 0.9 }, 'Z');
  addLatticeWindow(l2Group, 1.4, 0.9, 0.32, [3.1, 3.90, 0], [0, Math.PI / 2, 0]);

  // 7.4 南侧二层墙 (开通透雕花格扇大窗，窗洞尺寸
  addBox(l2Group, 6.2, 0.16, 0.20, 'WoodPillar', [0, beamY2, 3.1]);
  addWallWithWindow(l2Group, 5.96, 1.80, 0.24, 'WallEarth', [0, 3.80, 3.1], { uOffset: 0, yOffset: 0.05, w: 2.4, h: 1.3 }, 'X');
  addLatticeWindow(l2Group, 2.4, 1.3, 0.32, [0, 3.85, 3.1], [0, 0, 0], { cols: 4, rows: 3 });

  // 8. 二层美人靠 / 木雕栏杆 (前出观景走道)
  const railingH = 0.65;
  const railY = 2.86 + railingH / 2;
  // 前扶手
  addBox(l2Group, 6.8, 0.08, 0.08, 'WoodDark', [0, 2.86 + railingH, 3.55]);
  addBox(l2Group, 6.8, 0.08, 0.08, 'WoodDark', [0, 2.86 + 0.10, 3.55]);
  // 望柱与栏板条
  for (let rx = -3.2; rx <= 3.2; rx += 0.8) {
    addBox(l2Group, 0.06, railingH + 0.05, 0.06, 'WoodTimber', [rx, railY, 3.55]);
  }

  // 9. 弱光源挂点 socket_light_hou
  const lightSocket1 = new THREE.Group();
  lightSocket1.name = 'socket_light_house_1';
  lightSocket1.position.set(0, 4.35, 3.65);
  l2Group.add(lightSocket1);

  group.add(l2Group);

  // 10. 二层高耸大坡顶 (顶标高峰值 Y = 6.
  const upperRoof = createRefinedThatchedRoof(0, 0, 7.8, 7.8, 5.0, 'X');
  upperRoof.name = 'loft_roof';
  upperRoof.position.y = 2.25; // 将基础 4.30 抬高至 6.55
  group.add(upperRoof);

  return group;
}

/* 1. 重檐望远阁 (room_2_loft) */
function buildRoom2Loft() {
  const room = buildDoubleStoryBase();
  room.name = 'house_2001_room_2_loft';
  return room;
}

/* 2. 双层高仓 (room_2_granary) */
function buildRoom2Granary() {
  const room = buildDoubleStoryBase();
  room.name = 'house_2001_room_2_granary';

  // 二层外挑悬臂吊运木架与滑轮挂绳
  const crane = new THREE.Group();
  crane.position.set(2.0, 4.80, 3.4);
  addBox(crane, 0.12, 0.12, 1.4, 'WoodTimber', [0, 0, 0.6]);
  // 吊绳与木吊筐
  addCyl(crane, 0.015, 0.015, 1.8, 4, 'Bamboo', [0, -0.9, 1.1]);
  addBox(crane, 0.65, 0.45, 0.65, 'Straw', [0, -1.9, 1.1]);
  room.add(crane);

  return room;
}

/* 3. 耕读望远楼 (room_2_study) */
function buildRoom2Study() {
  const room = buildDoubleStoryBase();
  room.name = 'house_2001_room_2_study';

  // 二层飞檐角隅悬挂古铜小风铃
  const corners = [[-3.4, 3.4], [3.4, 3.4]];
  for (const [cx, cz] of corners) {
    addCyl(room, 0.04, 0.08, 0.14, 6, 'BrassMetal', [cx, 4.60, cz]);
  }

  return room;
}

// 8. 8 种升级版农事生活院落 (全部升级)

function addStandaloneFence(group) {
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

  group.add(fence);
  return fence;
}

/* 1. 古藤怪石·野趣荒院 (yard_1_wild */
function buildYardWild() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_wild';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 苍劲盘虬古树桩与卧地老倒木 (彻底修复悬空部
  const stumpGroup = new THREE.Group();
  stumpGroup.position.set(-1.2, 0.10, -0.8);

  // 1.1 主树桩身 (高度 0.95m, 下大上小,
  addCyl(stumpGroup, 0.44, 0.60, 0.95, 7, 'WoodDark', [0, 0.475, 0]);
  // 树桩断顶中空与撕裂木茬
  addCyl(stumpGroup, 0.26, 0.26, 0.12, 6, 'WoodDark', [0, 0.92, 0]);
  addBox(stumpGroup, 0.12, 0.22, 0.12, 'WoodDark', [-0.22, 0.98, 0.15], [0.2, 0.4, -0.1]);

  // 1.2 虬曲板根四向扎地 (牢固贴合泥地 Y=0.
  addCyl(stumpGroup, 0.10, 0.18, 0.55, 5, 'WoodDark', [-0.45, 0.16, 0], [0, 0, Math.PI / 2 - 0.15]);
  addCyl(stumpGroup, 0.09, 0.16, 0.52, 5, 'WoodDark', [0, 0.16, -0.42], [Math.PI / 2 - 0.15, 0, 0]);
  addCyl(stumpGroup, 0.10, 0.18, 0.55, 5, 'WoodDark', [0.42, 0.16, 0], [0, 0, -Math.PI / 2 + 0.15]);
  addCyl(stumpGroup, 0.08, 0.15, 0.48, 5, 'WoodDark', [0, 0.16, 0.40], [-Math.PI / 2 + 0.15, 0, 0]);

  // 1.3 树桩根际寄生野生灵芝 / 树舌
  addCyl(stumpGroup, 0.18, 0.05, 0.04, 6, 'HerbSlice', [-0.42, 0.45, 0.2], [0.2, 0.5, 0.3]);
  addCyl(stumpGroup, 0.14, 0.04, 0.03, 5, 'HerbSlice', [-0.38, 0.62, 0.15], [0.3, 0.4, 0.2]);
  addSphere(stumpGroup, 0.04, 4, 'HerbBerry', [-0.40, 0.47, 0.2]);

  // 1.4 树桩阴面青苔
  addCyl(stumpGroup, 0.46, 0.58, 0.25, 7, 'MossGreen', [-0.02, 0.18, -0.05]);
  yard.add(stumpGroup);

  // 1.5 彻底修复原悬空部件：卧地青苔老倒木 (紧密
  const fallenLog = new THREE.Group();
  fallenLog.position.set(-0.4, 0.10, 0.2);
  // 卧倒主木身 (长 1.45m, 粗径 0.18~0
  addCyl(fallenLog, 0.17, 0.21, 1.45, 6, 'WoodDark', [0, 0.15, 0], [Math.PI / 2 - 0.05, 0, 0.42]);
  // 倒木断杈 (贴地倾斜支承，绝不浮空)
  addCyl(fallenLog, 0.08, 0.11, 0.45, 5, 'WoodDark', [0.25, 0.12, 0.3], [0.2, 0.8, Math.PI / 3]);
  // 倒木青苔与菌菇
  addCyl(fallenLog, 0.18, 0.18, 0.35, 6, 'MossGreen', [-0.08, 0.16, -0.2], [Math.PI / 2, 0, 0.42]);
  addCyl(fallenLog, 0.12, 0.03, 0.03, 5, 'HerbSlice', [0.12, 0.22, 0.1], [0.1, 0.4, 0.2]);
  yard.add(fallenLog);

  // 2. 彻底重制石景：替换墓碑式残碑 -> 天然荒野
  // (完全摒弃原有石基座+立碑造型，改为低伏嶙峋、自然
  const rockGroup = new THREE.Group();
  rockGroup.position.set(1.8, 0.10, -1.2);

  // 2.1 主体风化卧牛怪石 (低矮敦实、多面体嶙峋形
  addCyl(rockGroup, 0.58, 0.72, 0.52, 7, 'Stone', [0, 0.28, 0], [0.10, 0.35, -0.06]);
  // 2.2 顶层风化叠石 (自然交叠压在主石上方，绝非
  addCyl(rockGroup, 0.38, 0.48, 0.30, 6, 'StoneDark', [-0.08, 0.60, 0.05], [-0.12, -0.4, 0.15]);
  // 2.3 伴生青石伏石 (紧靠主石东北侧伏卧)
  addCyl(rockGroup, 0.32, 0.42, 0.34, 6, 'Stone', [0.65, 0.22, -0.25], [0.15, 0.5, 0.08]);
  // 2.4 西南侧低矮风化散石与滚石
  addCyl(rockGroup, 0.22, 0.28, 0.20, 5, 'StoneDark', [-0.52, 0.14, 0.28], [0.2, 0.1, -0.15]);
  addCyl(rockGroup, 0.16, 0.22, 0.16, 5, 'Stone', [0.35, 0.12, 0.45], [-0.15, 0.6, 0.2]);
  // 2.5 石缝与背阴面青苔层
  addCyl(rockGroup, 0.35, 0.42, 0.08, 6, 'MossGreen', [-0.05, 0.50, -0.15]);
  yard.add(rockGroup);

  // 3. 巨型青石大石碾盘与石磙 (增加木轴拉架与青苔
  addCyl(yard, 1.15, 1.15, 0.22, 12, 'Stone', [0.8, 0.21, 1.4]);
  // 中心铁木转轴
  addCyl(yard, 0.08, 0.08, 0.38, 6, 'IronMetal', [0.8, 0.35, 1.4]);
  // 横卧重型圆柱石磙
  addCyl(yard, 0.35, 0.35, 0.90, 8, 'StoneDark', [0.8, 0.46, 1.4], [0, 0, Math.PI / 2]);
  // 原木推碾拉架横杠
  addBox(yard, 0.10, 0.08, 1.35, 'WoodPlank', [0.8, 0.52, 1.4], [0, 0.25, 0]);

  // 4. 残破古木车轮 (斜倚在荒草间，下部自然坐落在
  addCyl(yard, 0.55, 0.55, 0.10, 8, 'WoodPlank', [-2.2, 0.66, 1.8], [0.25, 0.45, 1.15]);
  addCyl(yard, 0.12, 0.12, 0.14, 6, 'WoodDark', [-2.2, 0.66, 1.8], [0.25, 0.45, 1.15]); // 车毂

  // 5. 大幅增添荒野植物 (野生蕨类、荒草丛、攀援葛
  // 5.1 野生蕨类群落 (cao.jue，使用长弧形
  const fernSpots = [
    [-1.75, 0.10, -0.4], // 树桩西侧荫蔽处
    [-0.8, 0.10, 0.75],  // 倒木向阳背风处
    [1.3, 0.10, -1.5],   // 怪石石缝阴面
    [0.15, 0.10, 1.8],   // 石碾盘边
  ];
  for (const [fx, fy, fz] of fernSpots) {
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + 0.3;
      addPetalLeaf(yard, 0.38, 0.14, 'HerbGreen', [fx, fy, fz], [0, a, 0], { pitch: 0.22, cup: 0.35 });
    }
  }

  // 5.2 荒原杂草/狼尾草丛 (cao.dixue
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

  // 5.3 树桩与倒木上的攀援野藤 (爬藤葛叶)
  const vineLeafSpots = [
    [-1.2 + 0.42, 0.55, -0.8 + 0.2],
    [-1.2 + 0.38, 0.75, -0.8 - 0.1],
    [-1.2 - 0.35, 0.65, -0.8 + 0.25],
    [-1.2 - 0.1, 0.92, -0.8 - 0.38],
    [-0.5, 0.25, 0.05],
    [-0.3, 0.22, 0.38],
  ];
  for (const [vx, vy, vz] of vineLeafSpots) {
    addPetalLeaf(yard, 0.20, 0.15, 'HerbGreen', [vx, vy, vz], [0.2, (vx * 2.3), -0.1], { pitch: 0.15, cup: 0.4 });
    addPetalLeaf(yard, 0.16, 0.12, 'VegGreen', [vx + 0.05, vy + 0.04, vz], [-0.1, (vz * 1.7), 0.2], { pitch: 0.2, cup: 0.35 });
  }

  // 5.4 荒野悬钩子红果灌木 (guan.xuang
  const shrub = new THREE.Group();
  shrub.position.set(2.4, 0.10, 0.4);
  // 丛生矮木枝干
  addCyl(shrub, 0.03, 0.05, 0.45, 4, 'WoodDark', [0, 0.22, 0], [0.1, 0.2, 0]);
  addCyl(shrub, 0.025, 0.04, 0.40, 4, 'WoodDark', [0.12, 0.20, -0.08], [0.3, -0.2, 0.2]);
  addCyl(shrub, 0.02, 0.035, 0.38, 4, 'WoodDark', [-0.10, 0.19, 0.10], [-0.2, 0.4, -0.3]);
  // 灌木绿叶簇
  for (let s = 0; s < 8; s++) {
    const sa = (s / 8) * Math.PI * 2;
    addPetalLeaf(shrub, 0.24, 0.16, 'HerbGreen', [Math.sin(sa) * 0.18, 0.35, Math.cos(sa) * 0.18], [0.2, sa, 0], { pitch: 0.3, cup: 0.35 });
  }
  // 缀生鲜红野浆果
  const berryOffsets = [
    [0.15, 0.42, 0.10], [-0.12, 0.38, 0.14], [0.08, 0.45, -0.12],
    [-0.15, 0.36, -0.08], [0.0, 0.48, 0.0]
  ];
  for (const [bx, by, bz] of berryOffsets) {
    addSphere(shrub, 0.045, 5, 'HerbBerry', [bx, by, bz]);
  }
  yard.add(shrub);

  // 5.5 野雏菊与紫花草药丛 (hua.ju / 散
  // 金黄野菊丛 (残车轮旁)
  const daisyGroup = new THREE.Group();
  daisyGroup.position.set(-1.8, 0.10, 1.3);
  for (let d = 0; d < 5; d++) {
    const da = (d / 5) * Math.PI * 2;
    addPetalLeaf(daisyGroup, 0.20, 0.10, 'VegGreen', [0, 0.08, 0], [0, da, 0], { pitch: 0.3, cup: 0.25 });
    addSphere(daisyGroup, 0.06, 5, 'FlowerGold', [Math.sin(da) * 0.12, 0.18 + d * 0.03, Math.cos(da) * 0.12]);
  }
  yard.add(daisyGroup);

  // 紫花草丛 (怪石南侧)
  const violetGroup = new THREE.Group();
  violetGroup.position.set(2.2, 0.10, -0.5);
  for (let v = 0; v < 4; v++) {
    const va = (v / 4) * Math.PI * 2;
    addPetalLeaf(violetGroup, 0.18, 0.09, 'HerbGreen', [0, 0.06, 0], [0, va, 0], { pitch: 0.35, cup: 0.2 });
    addSphere(violetGroup, 0.05, 5, 'HerbFlower', [Math.sin(va) * 0.10, 0.16 + v * 0.02, Math.cos(va) * 0.10]);
  }
  yard.add(violetGroup);

  // 5.6 地表青苔散块 (自然蔓延地被)
  const mossGrounds = [
    [-1.2, 0.105, -0.4, 0.65],
    [-0.3, 0.105, 0.4, 0.55],
    [1.6, 0.105, -0.9, 0.60],
    [0.9, 0.105, 1.1, 0.50],
  ];
  for (const [mx, my, mz, mr] of mossGrounds) {
    addCyl(yard, mr, mr * 1.1, 0.012, 7, 'MossGreen', [mx, my, mz]);
  }

  addStandaloneFence(yard);
  return yard;
}

/* 2. 双跨悬空·高脚禽舍 (yard_1_poul */
function buildYardPoultry() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_poultry';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 规整高脚双跨木构禽舍
  const shed = new THREE.Group();
  shed.position.set(0, 0.10, -0.8);

  // 1. 7根立柱高架 (支撑地台 1.15m，前排开
  const posts = [
    [-1.8, -1.2], [0, -1.2], [1.8, -1.2], // 后排3柱
    [-1.8, 1.2], [-0.48, 1.2], [0.48, 1.2], [1.8, 1.2], // 前排4柱（2角柱 + 2门柱）
  ];
  for (const [px, pz] of posts) {
    addCyl(shed, 0.08, 0.09, 1.2, 6, 'WoodPillar', [px, 0.6, pz]);
    addCyl(shed, 0.12, 0.14, 0.12, 6, 'Stone', [px, 0.06, pz]);
  }
  // 高架地板 (厚度 0.10m, 顶标高 Y = 1
  addBox(shed, 4.0, 0.10, 2.6, 'WoodPlank', [0, 1.15, 0]);

  // 2. 禽舍木板围墙与开洞门框
  addBox(shed, 3.8, 1.10, 0.10, 'WoodTimber', [0, 1.70, -1.2]); // 后墙
  addBox(shed, 0.10, 1.10, 2.5, 'WoodTimber', [-1.8, 1.70, 0]); // 西山墙
  addBox(shed, 0.10, 1.10, 2.5, 'WoodTimber', [1.8, 1.70, 0]); // 东山墙
  addBox(shed, 1.32, 1.10, 0.10, 'WoodTimber', [-1.14, 1.70, 1.2]); // 前墙左段
  addBox(shed, 1.32, 1.10, 0.10, 'WoodTimber', [1.14, 1.70, 1.2]); // 前墙右段
  // 门楣额枋与下门槛
  addBox(shed, 1.16, 0.12, 0.12, 'WoodDark', [0, 2.20, 1.2]);
  addBox(shed, 0.96, 0.06, 0.12, 'WoodDark', [0, 1.23, 1.2]);

  // 禽舍内栖木与产蛋草窝 (透过中门可见)
  addCyl(shed, 0.03, 0.03, 3.4, 6, 'WoodDark', [0, 1.60, -0.4], [0, 0, Math.PI / 2]); // 横架栖木
  addBox(shed, 0.70, 0.12, 0.60, 'Straw', [-1.15, 1.26, -0.6]); // 产蛋草窝
  addSphere(shed, 0.04, 5, 'WindowPaper', [-1.15, 1.35, -0.6]); // 窝内鸡蛋
  addSphere(shed, 0.04, 5, 'WindowPaper', [-1.08, 1.35, -0.55]);

  // 3. 正向人字双坡厚草顶与正脊封檐 (正脊高耸 Y
  const slopeAngle = Math.atan2(0.50, 1.50); // ~0.3218 rad (18.43°)
  // 北坡（后坡）：中心 Z = -0.75，向后自然倾
  addBox(shed, 4.4, 0.15, 1.6, 'ThatchMain', [0, 2.50, -0.75], [-slopeAngle, 0, 0]);
  // 南坡（前坡）：中心 Z = +0.75，向前自然倾
  addBox(shed, 4.4, 0.15, 1.6, 'ThatchMain', [0, 2.50, 0.75], [slopeAngle, 0, 0]);
  // 正脊压梁 (居中封脊压实)
  addBox(shed, 4.5, 0.12, 0.28, 'TileRidge', [0, 2.82, 0]);
  // 前后檐口防风木压条
  addBox(shed, 4.4, 0.06, 0.08, 'WoodDark', [0, 2.24, -1.52]);
  addBox(shed, 4.4, 0.06, 0.08, 'WoodDark', [0, 2.24, 1.52]);
  // 左右山墙山花防风木梁
  addBox(shed, 0.08, 0.08, 2.5, 'WoodDark', [-1.8, 2.25, 0]);
  addBox(shed, 0.08, 0.08, 2.5, 'WoodDark', [1.8, 2.25, 0]);

  // 4. 彻底修复鸡道斜木跳梯 (从门槛平稳顺接至庭院
  // 门槛位于 Z = 1.20, Y = 1.20;
  const ladder = new THREE.Group();
  const dY = 1.10, dZ = 1.30;
  const ladderLen = Math.sqrt(dY * dY + dZ * dZ); // ~1.703m
  const ladderAngle = Math.atan2(dY, dZ); // ~0.7025 rad (40.24°)

  ladder.position.set(0, 0.65, 1.85);
  ladder.rotation.x = ladderAngle; // 正角度：从高处门槛向前方庭院地面平缓倾斜下降

  // 主跳板 (宽 0.54m, 厚 0.05m)
  addBox(ladder, 0.54, 0.05, ladderLen, 'WoodPlank', [0, 0, 0]);
  // 两侧防滑护边条
  addBox(ladder, 0.04, 0.08, ladderLen, 'WoodDark', [-0.27, 0.02, 0]);
  addBox(ladder, 0.04, 0.08, ladderLen, 'WoodDark', [0.27, 0.02, 0]);
  // 踏板防滑横木条 (沿坡均匀排布，完全固定在跳板表面
  const stepCount = 6;
  for (let i = 0; i < stepCount; i++) {
    const rz = -ladderLen / 2 + 0.18 + i * (ladderLen - 0.36) / (stepCount - 1);
    addBox(ladder, 0.48, 0.03, 0.04, 'WoodDark', [0, 0.035, rz]);
  }
  shed.add(ladder);

  // 梯脚地面落位石枕垫 (平稳承接坡梯)
  addBox(shed, 0.80, 0.10, 0.40, 'Stone', [0, 0.05, 2.50]);

  yard.add(shed);

  // 5. 架下草料铺设与丰茂草料堆 (增加草料)
  // 高架下方避雨干燥草窝
  addBox(yard, 3.4, 0.08, 1.8, 'Straw', [0, 0.09, -0.8]);
  addBox(yard, 2.0, 0.06, 1.0, 'ThatchMain', [0, 0.15, -0.9]);

  // 西侧大捆草料垛 (高垛饲草)
  const hayStack = new THREE.Group();
  hayStack.position.set(-2.5, 0.10, -0.6);
  addBox(hayStack, 0.95, 0.55, 0.75, 'Straw', [0, 0.275, 0]);
  addBox(hayStack, 0.96, 0.03, 0.76, 'WoodDark', [0, 0.275, 0]);
  addBox(hayStack, 0.80, 0.45, 0.60, 'ThatchMain', [0.05, 0.70, 0]);
  yard.add(hayStack);

  // 6. 装着泔水的木桶与喂鸡食槽 (增加装着泔水的桶
  // 6.1 装着泔水的传统双耳木桶
  const swillBucket = new THREE.Group();
  swillBucket.position.set(1.4, 0.10, 1.8);
  // 杉木桶身
  addCyl(swillBucket, 0.25, 0.20, 0.44, 8, 'WoodPlank', [0, 0.22, 0]);
  // 上下两道黑铁桶箍
  addCyl(swillBucket, 0.26, 0.25, 0.03, 8, 'IronMetal', [0, 0.12, 0]);
  addCyl(swillBucket, 0.26, 0.26, 0.03, 8, 'IronMetal', [0, 0.38, 0]);
  // 拱形结实木提梁
  addBox(swillBucket, 0.03, 0.28, 0.03, 'WoodDark', [-0.23, 0.50, 0]);
  addBox(swillBucket, 0.03, 0.28, 0.03, 'WoodDark', [0.23, 0.50, 0]);
  addBox(swillBucket, 0.48, 0.04, 0.04, 'WoodDark', [0, 0.63, 0]);
  // 桶内丰盈的泔水 (青绿菜叶与浓稠米浆)
  addCyl(swillBucket, 0.23, 0.23, 0.04, 8, 'MudGround', [0, 0.38, 0]);
  addBox(swillBucket, 0.14, 0.015, 0.10, 'VegGreen', [-0.04, 0.405, 0.02]);
  addBox(swillBucket, 0.08, 0.015, 0.06, 'HerbSlice', [0.08, 0.405, -0.04]);
  // 桶边搁置的长柄打料木勺
  addCyl(swillBucket, 0.02, 0.02, 0.50, 4, 'Bamboo', [-0.06, 0.45, 0.14], [0.3, 0, 0.2]);
  yard.add(swillBucket);

  const feeder = new THREE.Group();
  feeder.position.set(-1.3, 0.10, 1.4);
  addBox(feeder, 1.5, 0.04, 0.30, 'WoodDark', [0, 0.02, 0]);
  addBox(feeder, 1.5, 0.12, 0.04, 'WoodDark', [0, 0.10, 0.13]);
  addBox(feeder, 1.5, 0.12, 0.04, 'WoodDark', [0, 0.10, -0.13]);
  addBox(feeder, 0.04, 0.12, 0.22, 'WoodDark', [-0.73, 0.10, 0]);
  addBox(feeder, 0.04, 0.12, 0.22, 'WoodDark', [0.73, 0.10, 0]);
  addBox(feeder, 1.44, 0.08, 0.24, 'FlowerGold', [0, 0.07, 0]);
  yard.add(feeder);

  // 6.3 拾蛋竹编提篮 (配白圆鸡蛋)
  const eggBasket = new THREE.Group();
  eggBasket.position.set(-2.4, 0.10, 1.8);
  addCyl(eggBasket, 0.24, 0.18, 0.30, 8, 'Bamboo', [0, 0.15, 0]);
  for (let e = 0; e < 4; e++) {
    const ea = (e / 4) * Math.PI * 2;
    addSphere(eggBasket, 0.04, 5, 'WindowPaper', [Math.sin(ea) * 0.08, 0.27, Math.cos(ea) * 0.08]);
  }
  yard.add(eggBasket);

  addStandaloneFence(yard);
  return yard;
}

/* 3. 青石拱砌·净洁石圈 (yard_1_pigs */
function buildYardPigsty() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_pigsty';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 坚固青砖青石矮围圈 (4.8m × 4.8m)
  const pen = new THREE.Group();
  pen.position.set(0, 0.10, 0);

  // 内部泥水地坪
  addBox(pen, 4.4, 0.08, 4.4, 'MudGround', [0, 0.04, 0]);

  // 围栏矮墙 (高 0.85m)
  addBox(pen, 4.8, 0.85, 0.32, 'BrickBase', [0, 0.425, -2.24]);
  addBox(pen, 0.32, 0.85, 4.8, 'BrickBase', [-2.24, 0.425, 0]);
  addBox(pen, 0.32, 0.85, 4.8, 'BrickBase', [2.24, 0.425, 0]);
  addBox(pen, 1.8, 0.85, 0.32, 'BrickBase', [-1.3, 0.425, 2.24]);
  addBox(pen, 1.8, 0.85, 0.32, 'BrickBase', [1.3, 0.425, 2.24]);

  // 圈门原木插板门
  addBox(pen, 0.06, 0.65, 0.80, 'WoodTimber', [0, 0.40, 2.24], [0, Math.PI / 2, 0]);

  // 1. 规整单坡防雨避风草棚 (彻底修复棚架分离！后
  const shed = new THREE.Group();

  // 4根承重粗木柱
  // 后排2根高立柱 (顶标高 Y = 1.95m)
  for (const px of [-2.05, 2.05]) {
    addCyl(shed, 0.075, 0.085, 1.95, 6, 'WoodPillar', [px, 0.975, -2.15]);
  }
  // 前排2根矮立柱 (顶标高 Y = 1.45m)
  for (const px of [-2.05, 2.05]) {
    addCyl(shed, 0.075, 0.085, 1.45, 6, 'WoodPillar', [px, 0.725, -0.65]);
  }

  // 纵向大梁与贯通横木 (牢牢搭接在4根柱顶)
  addBox(shed, 4.40, 0.10, 0.10, 'WoodTimber', [0, 1.95, -2.15]); // 后大梁
  addBox(shed, 4.40, 0.10, 0.10, 'WoodTimber', [0, 1.45, -0.65]); // 前檐梁
  // 3根顺坡横梁椽木
  const slopeLen = Math.sqrt(1.50 * 1.50 + 0.50 * 0.50); // ~1.58m
  const slopeAngle = Math.atan2(0.50, 1.50); // ~0.3217 rad (18.4°)
  for (const rx of [-2.05, 0, 2.05]) {
    addBox(shed, 0.08, 0.08, slopeLen, 'WoodTimber', [rx, 1.70, -1.40], [slopeAngle, 0, 0]);
  }

  // 单坡厚茅草棚顶 (严密贴合梁架，后高前低)
  addBox(shed, 4.60, 0.12, 1.85, 'ThatchMain', [0, 1.78, -1.40], [slopeAngle, 0, 0]);
  // 顶部防风压脊木
  addBox(shed, 4.65, 0.08, 0.10, 'TileRidge', [0, 2.04, -2.18]);

  pen.add(shed);

  // 2. 棚下干草卧榻与丰实草料堆 (增加草料)
  // 棚下防潮厚实干草垫层
  addBox(pen, 3.8, 0.12, 1.4, 'Straw', [0, 0.10, -1.4]);
  addBox(pen, 1.8, 0.08, 0.8, 'ThatchMain', [-0.6, 0.18, -1.5]);

  // 后角规整扎捆饲草垛
  const hayBale = new THREE.Group();
  hayBale.position.set(-1.45, 0.10, -1.65);
  addBox(hayBale, 0.85, 0.50, 0.65, 'Straw', [0, 0.25, 0]);
  addBox(hayBale, 0.86, 0.03, 0.66, 'WoodDark', [0, 0.25, 0]); // 绳带
  addBox(hayBale, 0.70, 0.40, 0.50, 'ThatchMain', [0.05, 0.65, 0]);
  pen.add(hayBale);

  // 3. 丰富的饲料槽与饮水设施 (增加饲料槽)
  // 3.1 正面青石精凿深食槽 (长 2.2m，内盛番
  const trough = new THREE.Group();
  trough.position.set(0, 0.10, 1.3);
  // 石槽外体
  addBox(trough, 2.2, 0.36, 0.52, 'StoneDark', [0, 0.18, 0]);
  addBox(trough, 2.26, 0.06, 0.56, 'Stone', [0, 0.35, 0]); // 槽口石沿
  // 槽内凹陷饲料 (麦麸与青菜碎料)
  addBox(trough, 2.0, 0.08, 0.38, 'MudGround', [0, 0.30, 0]);
  addBox(trough, 1.4, 0.02, 0.26, 'VegGreen', [0.2, 0.34, 0]);
  addBox(trough, 0.5, 0.02, 0.22, 'HerbSlice', [-0.6, 0.34, 0]);
  pen.add(trough);

  // 3.2 侧壁木制立式草料架 (挂放鲜绿饲草)
  const hayRack = new THREE.Group();
  hayRack.position.set(2.05, 0.10, 0.2);
  addBox(hayRack, 0.06, 0.70, 1.4, 'WoodTimber', [0, 0.55, 0]);
  for (let rz = -0.55; rz <= 0.55; rz += 0.25) {
    addBox(hayRack, 0.15, 0.04, 0.04, 'WoodDark', [-0.08, 0.55, rz]);
  }
  // 栅内透出的青绿草料
  addBox(hayRack, 0.12, 0.50, 1.2, 'VegGreen', [-0.06, 0.55, 0]);
  pen.add(hayRack);

  // 3.3 饮水石盆
  const waterBowl = new THREE.Group();
  waterBowl.position.set(1.5, 0.10, -0.2);
  addCyl(waterBowl, 0.32, 0.28, 0.24, 8, 'StoneDark', [0, 0.12, 0]);
  addCyl(waterBowl, 0.28, 0.28, 0.05, 8, 'Water', [0, 0.20, 0]);
  pen.add(waterBowl);

  // 4. 木制泔水提桶 (盛放调配饲料)
  const pBucket = new THREE.Group();
  pBucket.position.set(-1.5, 0.10, 1.8);
  addCyl(pBucket, 0.22, 0.18, 0.38, 8, 'WoodPlank', [0, 0.19, 0]);
  addCyl(pBucket, 0.20, 0.20, 0.03, 8, 'MudGround', [0, 0.32, 0]);
  addBox(pBucket, 0.02, 0.25, 0.02, 'WoodDark', [0, 0.48, 0]);
  pen.add(pBucket);

  yard.add(pen);
  addStandaloneFence(yard);
  return yard;
}

/* 4. 穿斗排架·宽敞牲圈 (yard_1_catt */
function buildYardCattleshed() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_cattleshed';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  const barn = new THREE.Group();
  barn.position.set(0, 0.10, -0.4);

  // 1. 6 根粗壮方木穿斗排柱 (后排3柱，前排3柱
  const posts = [[-2.4, -1.6], [0, -1.6], [2.4, -1.6], [-2.4, 1.6], [0, 1.6], [2.4, 1.6]];
  for (const [px, pz] of posts) {
    addCyl(barn, 0.10, 0.12, 2.20, 8, 'WoodPillar', [px, 1.17, pz]);
    addCyl(barn, 0.16, 0.18, 0.14, 8, 'Stone', [px, 0.07, pz]);
  }

  // 2. 檐梁、进深穿枋与腰枋 (大木构架咬合严实)
  // 纵向檐梁 (前后排各一根大通梁，跨度 5.4m)
  addBox(barn, 5.4, 0.16, 0.16, 'WoodTimber', [0, 2.27, -1.6]);
  addBox(barn, 5.4, 0.16, 0.16, 'WoodTimber', [0, 2.27, 1.6]);
  // 进深穿枋 (横向联系梁，连接前后柱顶)
  for (const px of [-2.4, 0, 2.4]) {
    addBox(barn, 0.16, 0.16, 3.2, 'WoodTimber', [px, 2.27, 0]);
    // 中层腰枋 (加固排架防晃)
    addBox(barn, 0.12, 0.12, 3.2, 'WoodTimber', [px, 1.25, 0]);
  }

  // 3. 穿斗人字屋架与大檩条 (彻底消除屋顶悬空，严
  // 3组山花人字梁架 (左 px=-2.4, 中 px
  const slopeAngle = Math.atan2(0.50, 1.60); // ~0.3029 rad (17.35°)
  const rafterLen = Math.sqrt(1.60 * 1.60 + 0.50 * 0.50); // ~1.676m
  for (const px of [-2.4, 0, 2.4]) {
    // 脊柱 / 蜀柱 (立在进深梁中央，托举脊檩)
    addBox(barn, 0.12, 0.50, 0.12, 'WoodTimber', [px, 2.60, 0]);
    // 后坡斜撑椽架
    addBox(barn, 0.08, 0.08, rafterLen, 'WoodTimber', [px, 2.60, -0.80], [-slopeAngle, 0, 0]);
    // 前坡斜撑椽架
    addBox(barn, 0.08, 0.08, rafterLen, 'WoodTimber', [px, 2.60, 0.80], [slopeAngle, 0, 0]);
  }

  // 5根纵向贯通大檩条 (脊檩、前后金檩、前后檐檩，紧
  addBox(barn, 5.5, 0.12, 0.12, 'WoodTimber', [0, 2.85, 0]); // 脊檩
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.60, -0.80]); // 后金檩
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.60, 0.80]); // 前金檩
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.35, -1.60]); // 后檐檩
  addBox(barn, 5.4, 0.10, 0.10, 'WoodTimber', [0, 2.35, 1.60]); // 前檐檩

  // 4. 正向人字双坡悬山厚草顶 (双坡自然起坡，前后
  const roofLen = Math.sqrt(1.90 * 1.90 + 0.594 * 0.594); // ~1.99m
  // 北坡（后坡）：中心 Z = -0.95，向后倾斜，
  addBox(barn, 5.8, 0.16, roofLen, 'ThatchMain', [0, 2.62, -0.95], [-slopeAngle, 0, 0]);
  // 南坡（前坡）：中心 Z = +0.95，向前倾斜，
  addBox(barn, 5.8, 0.16, roofLen, 'ThatchMain', [0, 2.62, 0.95], [slopeAngle, 0, 0]);
  // 正脊压梁 (居中高拱压实草顶)
  addBox(barn, 5.85, 0.14, 0.36, 'TileRidge', [0, 2.95, 0]);
  // 前后檐口防风压木条
  addBox(barn, 5.8, 0.06, 0.08, 'WoodDark', [0, 2.32, -1.92]);
  addBox(barn, 5.8, 0.06, 0.08, 'WoodDark', [0, 2.32, 1.92]);

  // 5. 后壁防风半墙护板 (遮蔽北向风雨)
  addBox(barn, 2.15, 1.15, 0.06, 'WoodPlank', [-1.2, 0.675, -1.6]);
  addBox(barn, 2.15, 1.15, 0.06, 'WoodPlank', [1.2, 0.675, -1.6]);

  // 6. 落地稳固干草架 (彻底解决草料悬空！4根粗壮
  const hayRack = new THREE.Group();
  hayRack.position.set(-1.2, 0, -1.05);

  // 4根落地支承粗立柱 (立于地面 Y=0，高 1.0
  for (const lx of [-0.95, 0.95]) {
    for (const lz of [-0.24, 0.24]) {
      addCyl(hayRack, 0.035, 0.045, 1.05, 6, 'WoodDark', [lx, 0.525, lz]);
    }
  }
  // 底部托料实木横梁与底板
  addBox(hayRack, 2.05, 0.08, 0.54, 'WoodTimber', [0, 0.38, 0]);
  addBox(hayRack, 2.05, 0.06, 0.06, 'WoodDark', [0, 1.02, 0.24]); // 顶口前横档
  addBox(hayRack, 2.05, 0.06, 0.06, 'WoodDark', [0, 1.02, -0.24]); // 顶口后横档

  // 前倾斜立式防漏草栅条 (8根斜木条，将草料妥帖护在
  for (let i = -0.80; i <= 0.80; i += 0.23) {
    addCyl(hayRack, 0.018, 0.018, 0.72, 4, 'WoodDark', [i, 0.70, 0.24], [-0.15, 0, 0]);
  }

  // 饱满充实的金黄干燥饲料草 (稳稳坐在底板上，从 Y
  addBox(hayRack, 1.85, 0.54, 0.44, 'Straw', [0, 0.69, 0]);
  // 顶部新添鲜绿嫩草饲料
  addBox(hayRack, 1.70, 0.06, 0.36, 'VegGreen', [0, 0.98, 0]);
  barn.add(hayRack);

  // 7. 槽下与地面散落的草料与松软干草铺地
  addBox(barn, 2.3, 0.06, 1.4, 'Straw', [-1.2, 0.03, -0.7]); // 左间草卧榻
  addBox(barn, 1.2, 0.04, 0.8, 'ThatchMain', [-1.0, 0.08, -0.6]);

  // 8. 右间大实木喂食长槽 (坐落在两座青石支墩上，
  const feedTrough = new THREE.Group();
  feedTrough.position.set(1.2, 0, -1.05);
  // 左右青石支墩
  addBox(feedTrough, 0.24, 0.22, 0.48, 'Stone', [-0.85, 0.11, 0]);
  addBox(feedTrough, 0.24, 0.22, 0.48, 'Stone', [0.85, 0.11, 0]);
  // 厚实长条木食槽
  addBox(feedTrough, 2.10, 0.28, 0.50, 'WoodTimber', [0, 0.34, 0]);
  // 槽内饲料 (麦麸、青草碎与番薯藤料)
  addBox(feedTrough, 1.95, 0.06, 0.38, 'MudGround', [0, 0.46, 0]);
  addBox(feedTrough, 1.40, 0.02, 0.26, 'VegGreen', [0.2, 0.495, 0]);
  addBox(feedTrough, 0.60, 0.02, 0.20, 'FlowerGold', [-0.5, 0.495, 0]);
  barn.add(feedTrough);

  // 9. 青石精凿大饮水槽 (前排右侧，盛满清泉)
  const waterTrough = new THREE.Group();
  waterTrough.position.set(1.2, 0, 0.85);
  // 厚青石外壁
  addBox(waterTrough, 2.0, 0.42, 0.62, 'StoneDark', [0, 0.21, 0]);
  addBox(waterTrough, 2.06, 0.06, 0.68, 'Stone', [0, 0.41, 0]); // 槽口出沿石边
  // 槽内清冽水面
  addBox(waterTrough, 1.86, 0.06, 0.48, 'Water', [0, 0.38, 0]);
  barn.add(waterTrough);

  // 10. 拴牲设施与丰富农事装饰
  // 10.1 左右两根粗木拴牛桩 (带黄铜拉环与麻绳圈
  // 左柱旁拴牲桩
  const post1 = new THREE.Group();
  post1.position.set(-1.2, 0, 0.85);
  addCyl(post1, 0.09, 0.10, 1.05, 6, 'WoodDark', [0, 0.525, 0]);
  addCyl(post1, 0.14, 0.16, 0.10, 6, 'Stone', [0, 0.05, 0]);
  addCyl(post1, 0.04, 0.04, 0.04, 8, 'BrassMetal', [0, 0.88, 0], [0, 0, Math.PI / 2]);
  addCyl(post1, 0.11, 0.11, 0.06, 6, 'ThatchMain', [0, 0.75, 0]); // 缠绕的粗麻绳
  barn.add(post1);

  // 10.2 挂在立柱上的青铜大牛铃 (中前立柱)
  const bell = new THREE.Group();
  bell.position.set(0, 1.75, 1.6);
  addCyl(bell, 0.015, 0.015, 0.12, 4, 'WoodDark', [0, 0.04, 0.13]); // 挂绳
  addCone(bell, 0.06, 0.10, 6, 'BrassMetal', [0, -0.05, 0.13], [Math.PI, 0, 0]); // 倒扣铜铃
  barn.add(bell);

  // 10.3 挂在横梁上的竹编草料提篓
  const basket = new THREE.Group();
  basket.position.set(-2.4, 1.45, 0);
  addCyl(basket, 0.20, 0.14, 0.30, 8, 'Bamboo', [0.25, -0.15, 0]);
  addCyl(basket, 0.18, 0.18, 0.04, 6, 'VegGreen', [0.25, -0.02, 0]); // 满装青饲料
  barn.add(basket);

  // 10.4 靠墙三齿木柄大铁草叉
  const pitchfork = new THREE.Group();
  pitchfork.position.set(-2.35, 0, -1.45);
  pitchfork.rotation.set(0.18, 0, -0.12);
  addCyl(pitchfork, 0.02, 0.02, 1.65, 4, 'Bamboo', [0, 0.80, 0]); // 竹叉柄
  addBox(pitchfork, 0.24, 0.04, 0.04, 'IronMetal', [0, 1.58, 0]); // 叉头横铁
  for (const fx of [-0.09, 0, 0.09]) {
    addCyl(pitchfork, 0.008, 0.01, 0.26, 3, 'IronMetal', [fx, 1.72, 0]); // 三齿钢尖
  }
  barn.add(pitchfork);

  // 10.5 角落高堆扎捆草料垛
  const hayBale = new THREE.Group();
  hayBale.position.set(-3.1, 0.10, -0.7);
  // 底层草垛
  addBox(hayBale, 0.90, 0.50, 0.70, 'Straw', [0, 0.25, 0]);
  addBox(hayBale, 0.91, 0.03, 0.71, 'WoodDark', [0, 0.25, 0]); // 捆绳
  // 上层稍小斜叠草垛
  addBox(hayBale, 0.80, 0.42, 0.60, 'Straw', [0.05, 0.70, 0.05], [0, 0.2, 0]);
  addBox(hayBale, 0.81, 0.03, 0.61, 'WoodDark', [0.05, 0.70, 0.05], [0, 0.2, 0]);
  yard.add(hayBale);

  // 10.6 木制提料泔水桶 (水槽旁)
  const bucket = new THREE.Group();
  bucket.position.set(2.7, 0.10, 1.4);
  addCyl(bucket, 0.22, 0.18, 0.36, 8, 'WoodPlank', [0, 0.18, 0]);
  addCyl(bucket, 0.23, 0.22, 0.025, 8, 'IronMetal', [0, 0.10, 0]);
  addCyl(bucket, 0.23, 0.23, 0.025, 8, 'IronMetal', [0, 0.30, 0]);
  addBox(bucket, 0.02, 0.24, 0.02, 'WoodDark', [0, 0.44, 0]);
  addCyl(bucket, 0.20, 0.20, 0.03, 8, 'Water', [0, 0.31, 0]);
  yard.add(bucket);

  yard.add(barn);
  addStandaloneFence(yard);
  return yard;
}

/* 5. 青砖石垄·丰饶菜圃 (yard_1_vegg */
function buildYardVeggie() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_veggie';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 三道青石与青砖规整高菜垄
  const ridges = [-2.2, 0, 2.2];
  for (const rz of ridges) {
    // 砖石包边长垄与肥沃垄土
    addBox(yard, 6.4, 0.18, 1.2, 'Ground', [0, 0.19, rz]);
    addBox(yard, 6.2, 0.06, 1.1, 'MudGround', [0, 0.26, rz]); // 湿润沃土表层
    addBox(yard, 6.6, 0.20, 0.10, 'BrickBase', [0, 0.20, rz - 0.6]);
    addBox(yard, 6.6, 0.20, 0.10, 'BrickBase', [0, 0.20, rz + 0.6]);

    if (rz === -2.2) {
      // 1. 北垄：青翠白菜垄 (白菜心 + 统一叶片单位
      for (let rx = -2.55; rx <= 2.55; rx += 0.85) {
        const cab = new THREE.Group();
        cab.position.set(rx, 0.28, rz);

        // 根部培土小圆丘
        addCyl(cab, 0.24, 0.32, 0.05, 6, 'MudGround', [0, 0.025, 0]);
        // 露出嫩白菜帮基座
        addCyl(cab, 0.07, 0.09, 0.06, 6, 'VegTurnip', [0, 0.06, 0]);

        // 外层展开大叶盘 (6片大叶片，舒展略弯，使用统一花
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + (rx * 0.5);
          const px = Math.sin(a) * 0.06;
          const pz = Math.cos(a) * 0.06;
          addPetalLeaf(cab, 0.26, 0.18, 'VegGreen', [px, 0.06, pz], [0, a, 0], { pitch: 0.18, cup: 0.38 });
        }

        // 内层包裹中叶盘 (5片微立叶片，抱心护紧)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.4 + (rx * 0.5);
          const px = Math.sin(a) * 0.035;
          const pz = Math.cos(a) * 0.035;
          addPetalLeaf(cab, 0.20, 0.15, 'VegGreen', [px, 0.08, pz], [0, a, 0], { pitch: 0.45, cup: 0.42 });
        }

        // 菜心球 (紧实菜心包球)
        addSphere(cab, 0.11, 6, 'VegGreen', [0, 0.12, 0]);

        yard.add(cab);
      }
    } else if (rz === 0) {
      // 2. 中垄：人字青竹搭架瓜豆架与爬藤叶片、悬垂黄瓜
      // 彻底解决架构与蔬菜分离问题：
      // 7组人字斜撑人字交搭，扎地无缝 (底部 Z=±0.
      // 顶脊主竹竿 + 上下两层腰杆竹条贯通拉结
      // 蔓藤沿竹竿螺旋攀附，统一叶片密集簇生在竹架节点与拉
      // 悬挂黄瓜与豇豆通过细瓜柄/蔓带紧紧连在横向竹竿上，
      const trellis = new THREE.Group();
      trellis.position.set(0, 0, rz);

      // 2.1 7组人字竹支撑架 (间距 0.85m，两竹
      const aPolePositions = [-2.55, -1.70, -0.85, 0.0, 0.85, 1.70, 2.55];
      for (const px of aPolePositions) {
        // 南侧竹竿 (底面向南 Z=-0.42, 顶端向北交
        addCyl(trellis, 0.022, 0.024, 1.48, 5, 'Bamboo', [px, 0.98, -0.19], [-0.317, 0, 0]);
        // 北侧竹竿 (底面向北 Z=+0.42, 顶端向南交
        addCyl(trellis, 0.022, 0.024, 1.48, 5, 'Bamboo', [px, 0.98, 0.19], [0.317, 0, 0]);

        // 顶端交叉捆扎麻绳扣
        addCyl(trellis, 0.034, 0.034, 0.06, 5, 'WoodDark', [px, 1.58, 0]);
        // 地表插竿加固小土墩
        addBox(trellis, 0.08, 0.06, 0.08, 'MudGround', [px, 0.28, -0.42]);
        addBox(trellis, 0.08, 0.06, 0.08, 'MudGround', [px, 0.28, 0.42]);
      }

      // 2.2 横向竹条贯通拉结 (顶脊杆 + 上腰杆 +
      // 顶脊竹竿 (安放在交杈叉心处 Y=1.58, Z=
      addCyl(trellis, 0.025, 0.025, 5.8, 6, 'Bamboo', [0, 1.58, 0], [0, 0, Math.PI / 2]);
      // 南侧上腰杆 (Y=1.22, Z=-0.11) 与
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 1.22, -0.11], [0, 0, Math.PI / 2]);
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 0.82, -0.24], [0, 0, Math.PI / 2]);
      // 北侧上腰杆 (Y=1.22, Z=+0.11) 与
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 1.22, 0.11], [0, 0, Math.PI / 2]);
      addCyl(trellis, 0.018, 0.018, 5.8, 5, 'Bamboo', [0, 0.82, 0.24], [0, 0, Math.PI / 2]);

      // 2.3 爬架青翠蔓藤 (沿人字竹向上攀缘的细藤茎条
      for (let i = 0; i < aPolePositions.length; i++) {
        const px = aPolePositions[i];
        addCyl(trellis, 0.010, 0.012, 1.40, 4, 'HerbGreen', [px + 0.02, 0.95, -0.18], [-0.31, 0.1, 0.05]);
        addCyl(trellis, 0.010, 0.012, 1.40, 4, 'HerbGreen', [px - 0.02, 0.95, 0.18], [0.31, -0.1, -0.05]);
      }

      // 2.4 密集爬藤叶片 (统一花瓣/叶片低面几何体，
      for (const px of aPolePositions) {
        // 下部叶片 (靠近下腰杆 Y=0.82)
        addPetalLeaf(trellis, 0.24, 0.18, 'VegGreen', [px, 0.84, -0.24], [-0.2, 0.4, 0], { pitch: 0.28, cup: 0.35 });
        addPetalLeaf(trellis, 0.22, 0.16, 'HerbGreen', [px + 0.08, 0.80, -0.25], [-0.4, -0.6, 0.2], { pitch: 0.2, cup: 0.4 });
        addPetalLeaf(trellis, 0.24, 0.18, 'VegGreen', [px, 0.84, 0.24], [0.2, -0.4, 0], { pitch: 0.28, cup: 0.35 });
        addPetalLeaf(trellis, 0.22, 0.16, 'HerbGreen', [px - 0.08, 0.80, 0.25], [0.4, 0.6, -0.2], { pitch: 0.2, cup: 0.4 });

        // 中上部叶片 (靠近上腰杆 Y=1.22)
        addPetalLeaf(trellis, 0.25, 0.19, 'VegGreen', [px - 0.05, 1.24, -0.12], [-0.15, 0.3, -0.1], { pitch: 0.32, cup: 0.35 });
        addPetalLeaf(trellis, 0.23, 0.17, 'HerbGreen', [px + 0.06, 1.22, 0.12], [0.15, -0.3, 0.1], { pitch: 0.32, cup: 0.35 });

        // 顶脊密集叶盖 (遮蔽顶脊，生机盎然)
        addPetalLeaf(trellis, 0.26, 0.18, 'VegGreen', [px, 1.60, 0], [0, px * 0.8, 0], { pitch: 0.15, cup: 0.4 });
        addPetalLeaf(trellis, 0.22, 0.16, 'HerbGreen', [px + 0.08, 1.58, 0.05], [0.2, px * 0.8 + 1.2, 0], { pitch: 0.2, cup: 0.35 });
      }

      // 横腰杆区段间的蔓延叶片
      for (let mx = -2.1; mx <= 2.1; mx += 0.85) {
        addPetalLeaf(trellis, 0.22, 0.17, 'VegGreen', [mx, 1.23, -0.11], [-0.2, 0.8, 0], { pitch: 0.25, cup: 0.38 });
        addPetalLeaf(trellis, 0.22, 0.17, 'VegGreen', [mx + 0.3, 1.23, 0.11], [0.2, -0.8, 0], { pitch: 0.25, cup: 0.38 });
        addPetalLeaf(trellis, 0.20, 0.15, 'HerbGreen', [mx - 0.2, 1.59, 0], [0.1, 1.5, 0], { pitch: 0.18, cup: 0.35 });
      }

      // 2.5 垂挂鲜蔬：瓜架与蔬菜严密连结！
      // 2.5.1 翠绿黄瓜 (4根成熟垂挂黄瓜，上接上腰
      const cucumberConfigs = [
        { x: -1.9, z: -0.11, yTop: 1.22 },
        { x: -0.4, z: 0.11, yTop: 1.22 },
        { x: 0.6, z: -0.11, yTop: 1.22 },
        { x: 2.0, z: 0.11, yTop: 1.22 },
      ];
      for (const cfg of cucumberConfigs) {
        const cGrp = new THREE.Group();
        cGrp.position.set(cfg.x, cfg.yTop, cfg.z);

        // A. 顶部连接藤蔓与引柄 (彻底消灭空隙！从竹竿
        addCyl(cGrp, 0.007, 0.007, 0.12, 4, 'HerbGreen', [0, -0.06, 0]);
        // 挂点上方遮护叶片
        addPetalLeaf(cGrp, 0.24, 0.18, 'VegGreen', [0, 0.02, 0], [0.1, cfg.z > 0 ? 0.4 : -0.4, 0], { pitch: 0.3, cup: 0.4 });

        // B. 瓜蒂 (小倒锥，严丝合缝包裹瓜顶)
        addCone(cGrp, 0.024, 0.035, 5, 'HerbGreen', [0, -0.12, 0], [Math.PI, 0, 0]);

        // C. 黄瓜身 (长 0.40m, 粗 0.03m,
        addCyl(cGrp, 0.026, 0.032, 0.40, 6, 'VegGreen', [0, -0.33, 0]);

        // D. 瓜尖顶花 (金黄秋花蕾，地道新鲜“顶花带刺”
        addCone(cGrp, 0.016, 0.035, 5, 'FlowerGold', [0, -0.54, 0]);

        trellis.add(cGrp);
      }

      // 2.5.2 细长碧绿豇豆/豆角 (3对双生垂挂豆角
      const beanConfigs = [
        { x: -1.25, z: 0.11, yTop: 1.22 },
        { x: 0.10, z: -0.11, yTop: 1.22 },
        { x: 1.45, z: 0.11, yTop: 1.22 },
      ];
      for (const bcfg of beanConfigs) {
        const bGrp = new THREE.Group();
        bGrp.position.set(bcfg.x, bcfg.yTop, bcfg.z);

        // 挂点短柄
        addCyl(bGrp, 0.006, 0.006, 0.08, 3, 'HerbGreen', [0, -0.04, 0]);
        addPetalLeaf(bGrp, 0.18, 0.12, 'HerbGreen', [0, 0.01, 0], [0, 1.2, 0], { pitch: 0.2, cup: 0.3 });

        // 双生细长豆角 (长 0.44m, 细径 0.011
        addCyl(bGrp, 0.010, 0.012, 0.44, 4, 'HerbGreen', [-0.025, -0.28, 0], [0, 0, 0.05]);
        addCyl(bGrp, 0.010, 0.012, 0.46, 4, 'VegGreen', [0.025, -0.29, 0.01], [0, 0, -0.04]);

        trellis.add(bGrp);
      }

      yard.add(trellis);
    } else {
      // 3. 南垄：水灵白萝卜垄 (泥土微露白根 + 顶生
      for (let rx = -2.55; rx <= 2.55; rx += 0.85) {
        const rad = new THREE.Group();
        rad.position.set(rx, 0.28, rz);

        // 垄面培土小圆台
        addCyl(rad, 0.20, 0.26, 0.05, 6, 'MudGround', [0, 0.025, 0]);

        // 白萝卜身 (上粗下细，拔出地面一半，基底埋在土中)
        addCyl(rad, 0.075, 0.050, 0.24, 7, 'VegTurnip', [0, 0.10, 0], [0.05, (rx * 0.4), 0]);
        // 萝卜肩膀青皮
        addCyl(rad, 0.076, 0.074, 0.04, 7, 'VegGreen', [0, 0.20, 0]);

        // 顶生丰茂萝卜缨 (使用统一叶片单位，6向辐射优雅弯
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + (rx * 0.3);
          const px = Math.sin(a) * 0.03;
          const pz = Math.cos(a) * 0.03;
          addPetalLeaf(rad, 0.22, 0.09, 'VegGreen', [px, 0.22, pz], [0, a, 0], { pitch: 0.45, cup: 0.35 });
        }

        yard.add(rad);
      }
    }
  }

  // 4. 菜圃农具与丰收农趣细节
  // 4.1 垄边杉木水桶与长柄竹水勺
  const bucketGroup = new THREE.Group();
  bucketGroup.position.set(3.2, 0.10, 3.1);
  addCyl(bucketGroup, 0.22, 0.18, 0.42, 8, 'WoodPlank', [0, 0.21, 0]);
  addCyl(bucketGroup, 0.225, 0.225, 0.03, 8, 'IronMetal', [0, 0.10, 0]); // 铁箍下
  addCyl(bucketGroup, 0.225, 0.225, 0.03, 8, 'IronMetal', [0, 0.33, 0]); // 铁箍上
  addCyl(bucketGroup, 0.19, 0.19, 0.02, 8, 'Water', [0, 0.38, 0]);      // 桶内清冽水面
  // 长柄竹水勺斜插在水桶里
  addCyl(bucketGroup, 0.015, 0.015, 0.70, 4, 'Bamboo', [-0.05, 0.48, 0.08], [0.35, 0, 0.2]);
  addCyl(bucketGroup, 0.06, 0.05, 0.08, 6, 'WoodDark', [-0.08, 0.28, 0.14], [0.35, 0, 0.2]);
  yard.add(bucketGroup);

  // 4.2 采摘丰收篾篮 (装有刚采摘的黄瓜与带缨萝卜
  const basket = new THREE.Group();
  basket.position.set(-3.2, 0.10, -0.8);
  addCyl(basket, 0.28, 0.22, 0.22, 8, 'Bamboo', [0, 0.11, 0]);
  // 篮内黄瓜
  addCyl(basket, 0.026, 0.030, 0.32, 5, 'VegGreen', [-0.05, 0.16, 0.04], [0.2, 0.4, 0.5]);
  addCone(basket, 0.014, 0.03, 4, 'FlowerGold', [0.08, 0.22, 0.12]);
  // 篮内带缨白萝卜
  addCyl(basket, 0.06, 0.04, 0.20, 6, 'VegTurnip', [0.06, 0.15, -0.05], [-0.3, 0.2, -0.4]);
  addPetalLeaf(basket, 0.18, 0.08, 'VegGreen', [0.02, 0.18, -0.12], [0.2, -0.5, 0], { pitch: 0.3, cup: 0.3 });
  yard.add(basket);

  // 4.3 垄角靠放的传统农具：长柄铁木锄头
  const hoe = new THREE.Group();
  hoe.position.set(-2.8, 0.10, 1.4);
  addCyl(hoe, 0.02, 0.02, 1.45, 4, 'WoodPillar', [0, 0.65, -0.15], [-0.32, 0, 0.15]); // 木柄斜倚
  addBox(hoe, 0.18, 0.14, 0.02, 'IronMetal', [0.12, 0.12, 0.08], [-0.15, 0.1, 0]);    // 锄刃
  yard.add(hoe);

  addStandaloneFence(yard);
  return yard;
}

/* 6. 阶梯石畦·百草药圃 (yard_1_herb */
function buildYardHerb() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_herb';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 双层阶梯式青石砌边苗圃 (位于西侧 [-1.
  const bed = new THREE.Group();
  bed.position.set(-1.4, 0.10, 0);

  // 1.1 第一层下畦 (3.8m × 3.8m):
  addBox(bed, 3.8, 0.20, 3.8, 'Stone', [0, 0.10, 0]);
  addBox(bed, 3.4, 0.12, 3.4, 'MudGround', [0, 0.18, 0]);

  // 1.2 第二层上畦 (2.1m × 2.1m):
  addBox(bed, 2.1, 0.20, 2.1, 'StoneDark', [0, 0.28, 0]);
  addBox(bed, 1.8, 0.12, 1.8, 'Ground', [0, 0.38, 0]);

  // 1.3 药圃土壤耕垄微地形 (南北向3条微凸土垄)
  for (const lx of [-0.5, 0, 0.5]) {
    addBox(bed, 0.32, 0.04, 1.6, 'MudGround', [lx, 0.44, 0]);
  }

  // 1.4 中心上畦珍稀药材：【千年九叶紫芝】与【老山
  // 老木桩寄生紫芝
  addCyl(bed, 0.14, 0.18, 0.25, 6, 'WoodDark', [-0.3, 0.52, -0.2], [0.2, 0.1, -0.15]);
  // 3朵层叠扇形灵芝菌盖
  const lingzhiData = [
    { x: -0.32, y: 0.62, z: -0.15, r: 0.18, mat: 'HerbFlower' },
    { x: -0.22, y: 0.68, z: -0.28, r: 0.14, mat: 'HerbFlower' },
    { x: -0.38, y: 0.56, z: -0.22, r: 0.12, mat: 'HerbBerry' },
  ];
  for (const lz of lingzhiData) {
    addCyl(bed, lz.r, lz.r * 0.7, 0.03, 6, lz.mat, [lz.x, lz.y, lz.z], [0.15, 0, 0.1]);
    addCyl(bed, lz.r * 1.05, lz.r * 1.05, 0.015, 6, 'FlowerGold', [lz.x, lz.y - 0.01, lz.z], [0.15, 0, 0.1]); // 金黄菌边
  }

  // 丛生九叶人参 (多株高低伞形绿叶冠 + 鲜红人参朱
  const ginsengs = [
    { x: 0.35, z: 0.30, h: 0.36 },
    { x: 0.20, z: -0.25, h: 0.40 },
    { x: -0.25, z: 0.35, h: 0.32 },
  ];
  for (const gs of ginsengs) {
    addCyl(bed, 0.02, 0.02, gs.h, 4, 'HerbGreen', [gs.x, 0.44 + gs.h / 2, gs.z]);
    // 伞状叶盘
    addCone(bed, 0.22, 0.12, 6, 'HerbGreen', [gs.x, 0.44 + gs.h, gs.z], [Math.PI, 0, 0]);
    // 顶端簇生人参红浆果
    addSphere(bed, 0.05, 5, 'HerbBerry', [gs.x, 0.44 + gs.h + 0.07, gs.z]);
  }

  // 1.5 外圈下畦药材分布：
  // 北侧：金秋药菊 (FlowerGold + Veg
  for (const gx of [-1.1, -0.3, 0.5, 1.1]) {
    addCone(bed, 0.20, 0.28, 5, 'VegGreen', [gx, 0.32, -1.2]);
    addSphere(bed, 0.07, 4, 'FlowerGold', [gx, 0.46, -1.2]);
  }
  // 南侧：青蒿与艾草簇 (HerbGreen 羽状药草
  for (const ax of [-1.1, -0.4, 0.4, 1.1]) {
    addCone(bed, 0.22, 0.30, 5, 'HerbGreen', [ax, 0.33, 1.2]);
    addCone(bed, 0.15, 0.22, 5, 'VegGreen', [ax + 0.06, 0.38, 1.2 + 0.06]);
  }
  // 东侧与西侧：地黄与当归苗
  for (const dz of [-0.5, 0.5]) {
    addCone(bed, 0.18, 0.24, 5, 'HerbGreen', [-1.2, 0.30, dz]);
    addSphere(bed, 0.05, 4, 'HerbBerry', [-1.2, 0.42, dz]);
    addCone(bed, 0.18, 0.24, 5, 'HerbGreen', [1.2, 0.30, dz]);
    addSphere(bed, 0.05, 4, 'HerbFlower', [1.2, 0.42, dz]);
  }

  // 1.6 药圃木质名牌地插签 (4枚古朴药牌)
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

  // 1.7 靠在石畦边的木柄小药锄
  const hoe = new THREE.Group();
  hoe.position.set(1.65, 0.10, -0.6);
  hoe.rotation.set(0.2, 0.3, -0.4);
  addCyl(hoe, 0.02, 0.02, 0.95, 4, 'WoodPillar', [0, 0.45, 0]);
  addBox(hoe, 0.14, 0.08, 0.04, 'IronMetal', [0, 0.92, 0.04]);
  bed.add(hoe);

  yard.add(bed);

  // 2. 双层榫卯实木晾药排架 (彻底修复搭接骨架！6
  const rack = new THREE.Group();
  rack.position.set(1.8, 0.10, -0.6);

  // 2.1 6根稳固原木立柱 (前排3根，后排3根，深
  const rackPosts = [
    [-1.15, -0.55], [0, -0.55], [1.15, -0.55],
    [-1.15, 0.55], [0, 0.55], [1.15, 0.55],
  ];
  for (const [px, pz] of rackPosts) {
    addCyl(rack, 0.045, 0.055, 1.55, 6, 'WoodDark', [px, 0.775, pz]);
    // 柱脚防潮石墩
    addCyl(rack, 0.08, 0.09, 0.10, 6, 'Stone', [px, 0.05, pz]);
  }

  // 2.2 下层承托梁架 (Y = 0.82m)
  // 前后纵向贯通大梁
  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 0.82, -0.55]);
  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 0.82, 0.55]);
  // 5根横向搭木托条 (切实架在纵梁之上)
  for (let bx = -1.0; bx <= 1.0; bx += 0.5) {
    addBox(rack, 0.05, 0.05, 1.20, 'WoodTimber', [bx, 0.86, 0]);
  }

  // 2.3 上层承托梁架 (Y = 1.30m)
  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 1.30, -0.55]);
  addBox(rack, 2.50, 0.07, 0.07, 'WoodTimber', [0, 1.30, 0.55]);
  for (let bx = -1.0; bx <= 1.0; bx += 0.5) {
    addBox(rack, 0.05, 0.05, 1.20, 'WoodTimber', [bx, 1.34, 0]);
  }

  // 2.4 侧面防晃斜撑剪刀撑
  addBox(rack, 0.04, 0.90, 0.04, 'WoodDark', [-1.15, 1.05, 0], [0.7, 0, 0]);
  addBox(rack, 0.04, 0.90, 0.04, 'WoodDark', [1.15, 1.05, 0], [-0.7, 0, 0]);

  // 2.5 下层两个竹编大圆晒匾 (真切平稳落在搁木上
  // 左下晒匾：薄切白参片 (散落药片颗粒)
  const tray1 = new THREE.Group();
  tray1.position.set(-0.60, 0.885, 0);
  addCyl(tray1, 0.46, 0.44, 0.03, 12, 'Bamboo', [0, 0.015, 0]); // 底面
  addCyl(tray1, 0.48, 0.46, 0.06, 12, 'WoodLight', [0, 0.03, 0]); // 编织外圈
  // 里面散布薄参片 (HerbSlice)
  addCyl(tray1, 0.42, 0.42, 0.015, 10, 'HerbSlice', [0, 0.035, 0]);
  for (let s = 0; s < 8; s++) {
    const sa = (s / 8) * Math.PI * 2;
    addBox(tray1, 0.08, 0.015, 0.05, 'HerbSlice', [Math.sin(sa) * 0.26, 0.045, Math.cos(sa) * 0.26], [0, sa, 0]);
  }
  rack.add(tray1);

  // 右下晒匾：鲜红熟地枸杞子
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

  // 2.6 上层中央大晒匾：金菊与紫花干草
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

  // 2.7 架侧倒吊风干草药束 (4束青草艾草束悬挂在
  const hangSpots = [
    [-1.0, 1.25, 0.55],
    [-0.4, 1.25, 0.55],
    [0.4, 1.25, 0.55],
    [1.0, 1.25, 0.55],
  ];
  for (const [hx, hy, hz] of hangSpots) {
    addCyl(rack, 0.01, 0.01, 0.10, 3, 'WoodLight', [hx, hy - 0.05, hz]); // 悬挂草绳
    addCone(rack, 0.08, 0.25, 5, 'HerbGreen', [hx, hy - 0.20, hz]); // 倒吊药束
  }

  yard.add(rack);

  // 3. 东南角：传统铡药台与沉重青石捣药臼
  // 3.1 实木铡药长案凳
  const bench = new THREE.Group();
  bench.position.set(1.8, 0.10, 1.6);
  // 凳面
  addBox(bench, 1.30, 0.08, 0.40, 'WoodTimber', [0, 0.38, 0]);
  // 4条凳腿
  for (const bx of [-0.52, 0.52]) {
    for (const bz of [-0.14, 0.14]) {
      addCyl(bench, 0.035, 0.04, 0.38, 5, 'WoodDark', [bx, 0.19, bz], [0, 0, bx > 0 ? -0.1 : 0.1]);
    }
  }
  // 凳上铁药铡 (铡刀手柄与刀刃)
  addBox(bench, 0.45, 0.04, 0.06, 'IronMetal', [-0.20, 0.44, 0]);
  addCyl(bench, 0.02, 0.02, 0.45, 4, 'WoodDark', [0.10, 0.47, 0], [0, 0, -0.4]); // 翘起的木柄
  // 药案上的切药竹盘
  addBox(bench, 0.32, 0.03, 0.26, 'Bamboo', [0.38, 0.43, 0]);
  addBox(bench, 0.24, 0.02, 0.18, 'HerbSlice', [0.38, 0.45, 0]);
  yard.add(bench);

  // 3.2 硕大青石捣药臼 (内有捣碎药粉与倾斜木杵)
  // 采用一体化八角旋体几何体，臼身厚重收腰、口沿外挑、
  const mortar = new THREE.Group();
  mortar.position.set(0.65, 0.10, 2.2);

  const mortarPoints = [
    new THREE.Vector2(0, 0),         // 底部中心
    new THREE.Vector2(0.25, 0),      // 底部外沿
    new THREE.Vector2(0.25, 0.08),   // 底座微收腰
    new THREE.Vector2(0.29, 0.32),   // 腹部渐扩
    new THREE.Vector2(0.33, 0.38),   // 口沿外挑
    new THREE.Vector2(0.33, 0.44),   // 沿口垂直顶边
    new THREE.Vector2(0.22, 0.44),   // 臼口内沿 (宽 11cm 厚青石口沿)
    new THREE.Vector2(0.16, 0.22),   // 臼心凹槽下探
    new THREE.Vector2(0, 0.22),      // 臼底中心
  ];
  const mortarGeom = new THREE.LatheGeometry(mortarPoints, 8);
  mortarGeom.computeVertexNormals();
  mortarGeom.normalizeNormals();
  const mortarMesh = new THREE.Mesh(mortarGeom, MATERIALS.StoneDark);
  mortarMesh.castShadow = true;
  mortarMesh.receiveShadow = true;
  mortar.add(mortarMesh);

  // 臼内研磨药粉 (紧贴臼底，深入腔体，绝不与臼口共面
  addCyl(mortar, 0.17, 0.15, 0.04, 8, 'HerbGreen', [0, 0.24, 0]);
  addSphere(mortar, 0.02, 4, 'FlowerGold', [0.04, 0.265, -0.03]);
  addSphere(mortar, 0.02, 4, 'FlowerGold', [-0.03, 0.265, 0.04]);

  // 倾斜放置的枣木捣药杵 (从臼底药粉自然斜倚搭在石臼
  addCyl(mortar, 0.04, 0.032, 0.58, 6, 'WoodDark', [0.07, 0.42, 0.07], [0.38, 0, -0.38]);
  yard.add(mortar);

  // 3.3 采药竹编背篓 (斜倚在石臼边，间距合理无穿
  const basket = new THREE.Group();
  basket.position.set(0.05, 0.10, 2.45);
  basket.rotation.set(0.15, 0.4, -0.2);
  addCyl(basket, 0.24, 0.18, 0.45, 8, 'Bamboo', [0, 0.225, 0]);
  // 篓内溢出的新鲜绿色药草
  addCone(basket, 0.22, 0.18, 6, 'VegGreen', [0, 0.48, 0]);
  yard.add(basket);

  addStandaloneFence(yard);
  return yard;
}

/* 7. 太湖立峰·锦池庭园 (yard_1_gard */
function buildYardGarden() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_garden';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 1. 青石砌筑八角/圆角清波锦池 (中心位于 [-
  const poolX = -1.35, poolZ = -1.15;

  // 1.1 池底凹槽深色基石 (Y: 0.10 ~ 0
  addCyl(yard, 1.50, 1.50, 0.06, 16, 'StoneDark', [poolX, 0.13, poolZ]);

  // 1.2 池壁外围环绕青石压顶池沿 (16段拼接石砌
  const curbR = 1.62;
  const curbCount = 16;
  for (let i = 0; i < curbCount; i++) {
    const a = (i / curbCount) * Math.PI * 2;
    const cx = poolX + Math.sin(a) * curbR;
    const cz = poolZ + Math.cos(a) * curbR;
    addBox(yard, 0.68, 0.24, 0.36, 'Stone', [cx, 0.22, cz], [0, a, 0]);
  }

  // 1.3 水面 (直径 3.0m，中心 Y = 0.
  addCyl(yard, 1.48, 1.48, 0.08, 16, 'Water', [poolX, 0.22, poolZ]);

  // 1.4 水上浮萍、睡莲叶盘与红莲花骨朵
  const lilyPads = [
    { x: poolX - 0.72, z: poolZ - 0.50, r: 0.24, flower: true },
    { x: poolX - 0.50, z: poolZ - 0.75, r: 0.18, flower: false },
    { x: poolX + 0.65, z: poolZ - 0.55, r: 0.22, flower: true },
    { x: poolX + 0.80, z: poolZ - 0.30, r: 0.16, flower: false },
    { x: poolX - 0.40, z: poolZ + 0.80, r: 0.20, flower: false },
    { x: poolX + 0.55, z: poolZ + 0.60, r: 0.22, flower: true },
  ];
  for (const lp of lilyPads) {
    // 荷叶盘
    addCyl(yard, lp.r, lp.r, 0.015, 7, 'LotusPad', [lp.x, 0.268, lp.z]);
    if (lp.flower) {
      addCone(yard, 0.06, 0.09, 5, 'FlowerRed', [lp.x + 0.04, 0.315, lp.z + 0.03]);
      addSphere(yard, 0.025, 4, 'FlowerGold', [lp.x + 0.04, 0.36, lp.z + 0.03]);
    }
  }

  // 1.5 游弋红锦鲤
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
    addCone(fishGroup, 0.04, 0.08, 3, 'FlowerRed', [0, 0, -0.11], [Math.PI / 2, 0, 0]); // 尾鳍
    yard.add(fishGroup);
  }

  // 1.6 竹筒引泉滴水 (池后缘架空引泉竹管)
  const flume = new THREE.Group();
  flume.position.set(poolX - 1.25, 0.10, poolZ - 1.25);
  // 两根交叉支撑竹桩
  addCyl(flume, 0.03, 0.03, 0.60, 5, 'Bamboo', [-0.08, 0.30, 0], [0, 0, 0.25]);
  addCyl(flume, 0.03, 0.03, 0.60, 5, 'Bamboo', [0.08, 0.30, 0], [0, 0, -0.25]);
  // 倾斜引水长竹槽
  addCyl(flume, 0.04, 0.035, 0.90, 5, 'Bamboo', [0.25, 0.42, 0.25], [0.4, 0.8, -0.3]);
  yard.add(flume);

  // 2. 太湖石奇石假山立峰 (耸立于池中偏后，透漏瘦
  const rock = new THREE.Group();
  rock.position.set(poolX + 0.05, 0.18, poolZ + 0.05);

  // 底盘浸水基石
  addBox(rock, 0.85, 0.32, 0.75, 'StoneDark', [0, 0.16, 0], [0.05, 0.2, -0.05]);
  // 主峰挺拔高耸
  addBox(rock, 0.48, 1.60, 0.42, 'StoneDark', [-0.08, 0.90, -0.05], [-0.08, 0.18, 0.10]);
  // 秀丽副峰
  addBox(rock, 0.40, 1.15, 0.36, 'StoneDark', [0.32, 0.68, 0.12], [0.12, -0.22, -0.08]);
  // 探水飞岫
  addBox(rock, 0.52, 0.48, 0.32, 'StoneDark', [-0.26, 0.72, 0.18], [0.22, 0.1, -0.25]);
  // 透漏穿洞 (横插对比石体形成阴影内虚)
  addBox(rock, 0.22, 0.28, 0.45, 'InteriorVoid', [-0.02, 0.65, 0], [0.1, 0.5, 0]);
  // 峰顶尖峦
  addCone(rock, 0.26, 0.42, 5, 'StoneDark', [-0.06, 1.80, -0.04], [0.08, 0.15, -0.05]);
  // 假山青苔绿斑
  addBox(rock, 0.16, 0.10, 0.20, 'MossGreen', [-0.22, 0.42, 0.15], [0.1, 0.2, 0]);
  addBox(rock, 0.18, 0.08, 0.16, 'MossGreen', [0.25, 0.52, -0.10], [-0.1, -0.2, 0]);

  // 假山绝壁微型迎客松 (悬崖倒挂松树)
  const pine = new THREE.Group();
  pine.position.set(0.25, 1.15, -0.12);
  addCyl(pine, 0.035, 0.05, 0.55, 4, 'WoodDark', [0.15, 0.10, -0.10], [0.6, 0.4, 0.8]);
  addCyl(pine, 0.26, 0.20, 0.09, 6, 'VegGreen', [0.35, 0.25, -0.18]);
  addCyl(pine, 0.20, 0.15, 0.07, 6, 'VegGreen', [0.45, 0.16, -0.08]);
  rock.add(pine);

  yard.add(rock);

  // 3. 青石漫步花径 / 汀步石板 (连接茶案与水池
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

  // 4. 青石雕花八仙茶台与锦缎绣墩
  const table = new THREE.Group();
  table.position.set(1.5, 0.10, 1.1);

  // 稳固方形下承台基石
  addBox(table, 0.70, 0.08, 0.70, 'StoneDark', [0, 0.04, 0]);
  // 八角雕花承重石柱
  addCyl(table, 0.20, 0.25, 0.60, 8, 'Stone', [0, 0.38, 0]);
  // 双层青石台面
  addCyl(table, 0.78, 0.72, 0.06, 8, 'StoneDark', [0, 0.69, 0]);
  addCyl(table, 0.74, 0.78, 0.06, 8, 'Stone', [0, 0.74, 0]);

  // 台上精致茶具
  // 紫檀深木茶盘
  addBox(table, 0.46, 0.025, 0.34, 'WoodDark', [0, 0.782, 0]);
  // 青瓷提梁茶壶
  addCyl(table, 0.065, 0.055, 0.11, 7, 'Celadon', [-0.08, 0.85, 0]);
  addSphere(table, 0.04, 5, 'Celadon', [-0.08, 0.91, 0]);
  addBox(table, 0.02, 0.09, 0.08, 'WoodDark', [-0.08, 0.94, 0]); // 提梁
  // 两个青瓷品茗杯
  addCyl(table, 0.038, 0.025, 0.045, 6, 'Celadon', [0.10, 0.815, -0.06]);
  addCyl(table, 0.038, 0.025, 0.045, 6, 'Celadon', [0.10, 0.815, 0.06]);

  // 4 个雕花石鼓绣墩配暗红软垫
  const stoolCoords = [[-0.95, 0], [0.95, 0], [0, -0.95], [0, 0.95]];
  for (const [sx, sz] of stoolCoords) {
    addCyl(table, 0.19, 0.17, 0.38, 8, 'Stone', [sx, 0.19, sz]);
    addCyl(table, 0.21, 0.21, 0.08, 8, 'StoneDark', [sx, 0.19, sz]); // 腰带
    addCyl(table, 0.18, 0.18, 0.04, 8, 'DoorRedDark', [sx, 0.40, sz]); // 锦缎坐垫
  }
  yard.add(table);

  // 5. 西北角幽深翠竹丛与六角石灯笼
  const grove = new THREE.Group();
  grove.position.set(-2.8, 0.10, -2.8);

  // 7 根高低掩映的竹子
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
    // 竹竿
    addCyl(grove, 0.038, 0.045, b.h, 5, 'Bamboo', [b.x, b.h / 2, b.z]);
    // 两个节间深色竹节
    addCyl(grove, 0.048, 0.048, 0.03, 5, 'WoodDark', [b.x, b.h * 0.45, b.z]);
    addCyl(grove, 0.046, 0.046, 0.03, 5, 'WoodDark', [b.x, b.h * 0.72, b.z]);
    // 顶部与中部分层竹叶伞
    addCone(grove, 0.45, 0.80, 5, 'VegGreen', [b.x, b.h - 0.2, b.z]);
    addCone(grove, 0.35, 0.60, 5, 'HerbGreen', [b.x + 0.05, b.h - 0.7, b.z + 0.05]);
  }

  // 禅意六角古风石灯笼
  const lantern = new THREE.Group();
  lantern.position.set(0.45, 0, 0.45);
  // 台基
  addCyl(lantern, 0.26, 0.30, 0.10, 6, 'Stone', [0, 0.05, 0]);
  // 灯柱
  addCyl(lantern, 0.11, 0.13, 0.45, 6, 'StoneDark', [0, 0.32, 0]);
  // 中台莲花座
  addCyl(lantern, 0.24, 0.16, 0.10, 6, 'Stone', [0, 0.58, 0]);
  // 灯室 (四面镂空透光)
  addBox(lantern, 0.26, 0.24, 0.26, 'StoneDark', [0, 0.74, 0]);
  addBox(lantern, 0.20, 0.18, 0.20, 'LanternLight', [0, 0.74, 0]); // 温暖内芯
  // 六角起翘笠石宝顶
  addCone(lantern, 0.38, 0.16, 6, 'Stone', [0, 0.93, 0]);
  addSphere(lantern, 0.05, 5, 'BrassMetal', [0, 1.04, 0]);
  grove.add(lantern);

  yard.add(grove);

  // 6. 东北角庭院花坛：修剪整齐的青石矮坛配盛开山茶
  const flowerbed = new THREE.Group();
  flowerbed.position.set(2.4, 0.10, -2.4);
  addBox(flowerbed, 1.8, 0.22, 1.4, 'Stone', [0, 0.11, 0]);
  addBox(flowerbed, 1.5, 0.12, 1.1, 'Ground', [0, 0.22, 0]);
  // 红色山茶与金菊簇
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

  addStandaloneFence(yard);
  return yard;
}

/* 8. 雕梁画栋·精筑犬舍 (yard_1_dogh */
function buildYardDoghouse() {
  const yard = new THREE.Group();
  yard.name = 'house_2001_yard_1_doghouse';
  addBox(yard, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);

  // 挑檐双坡精筑犬舍 (2.2 × 2.0 × 1.8
  const doghouse = new THREE.Group();
  doghouse.position.set(0, 0.10, -0.6);

  // 抬高木地台
  addBox(doghouse, 2.4, 0.14, 2.2, 'WoodPlank', [0, 0.12, 0]);
  addBox(doghouse, 2.2, 0.10, 0.4, 'WoodPlank', [0, 0.05, 1.25]);

  // 四角立柱
  const pillars = [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]];
  for (const [px, pz] of pillars) {
    addCyl(doghouse, 0.06, 0.06, 1.3, 6, 'WoodPillar', [px, 0.75, pz]);
  }

  // 木板围墙与正面拱形犬洞
  addBox(doghouse, 1.8, 1.10, 0.08, 'WoodTimber', [0, 0.70, -0.8]);
  addBox(doghouse, 0.08, 1.10, 1.6, 'WoodTimber', [-0.9, 0.70, 0]);
  addBox(doghouse, 0.08, 1.10, 1.6, 'WoodTimber', [0.9, 0.70, 0]);
  // 正面犬洞
  addBox(doghouse, 0.5, 1.10, 0.08, 'WoodTimber', [-0.65, 0.70, 0.8]);
  addBox(doghouse, 0.5, 1.10, 0.08, 'WoodTimber', [0.65, 0.70, 0.8]);
  addBox(doghouse, 0.8, 0.35, 0.08, 'WoodTimber', [0, 1.075, 0.8]);

  // 人字双坡金黄厚草顶
  addBox(doghouse, 2.6, 0.12, 2.4, 'ThatchMain', [0, 1.55, 0]);
  addBox(doghouse, 2.8, 0.10, 0.35, 'ThatchRidge', [0, 1.70, 0]);

  yard.add(doghouse);

  // 门口柔软草编卧垫
  addCyl(yard, 0.45, 0.45, 0.08, 10, 'Straw', [0, 0.14, 1.0]);

  // 原木食盆与带肉白骨头
  addCyl(yard, 0.18, 0.15, 0.15, 8, 'WoodDark', [1.1, 0.175, 1.2]);
  addBox(yard, 0.28, 0.06, 0.08, 'WindowPaper', [1.1, 0.25, 1.2], [0, 0.4, 0]);

  // 系犬矮木桩
  addCyl(yard, 0.06, 0.06, 0.55, 6, 'WoodPillar', [-1.4, 0.375, 1.2]);

  addStandaloneFence(yard);
  return yard;
}

// 9. 6 种门单位 (2.20 × 2.16 ×

function buildDoorBase() {
  const group = new THREE.Group();
  // 门框架构底板 (对准 socket_door 原点
  return group;
}

/* 1. 雕花木门 (door_1_carved) */
function buildDoorCarved() {
  const door = buildDoorBase();
  door.name = 'house_2001_door_1_carved';

  const w = 1.90, h = 2.00, d = 0.12;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2; // 1.00m，门底平齐地平 Y = 0，与 hous

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    // 门板身 (Y: 0 ~ 2.00m)
    addBox(door, leafW, h, d, 'WoodPlank', [lx, baseY, 0]);
    // 上半如意透光雕花窗格
    addBox(door, leafW - 0.16, h * 0.45, d * 0.5, 'WoodDark', [lx, baseY + h * 0.22, 0.02]);
    // 下半实木浮雕裙板
    addBox(door, leafW - 0.14, h * 0.38, d * 0.8, 'WoodTimber', [lx, baseY - h * 0.25, 0.02]);
    // 古铜门钹与吊环
    addCyl(door, 0.09, 0.09, 0.03, 8, 'BrassMetal', [lx - side * (leafW * 0.28), baseY - 0.05, 0.08], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.06, 0.06, 0.02, 8, 'BrassMetal', [lx - side * (leafW * 0.28), baseY - 0.15, 0.09], [Math.PI / 2, 0, 0]);
  }

  return door;
}

/* 2. 花窗木门 (door_1_lattice) */
function buildDoorLattice() {
  const door = buildDoorBase();
  door.name = 'house_2001_door_1_lattice';

  const w = 1.90, h = 2.00, d = 0.12;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    addBox(door, leafW, h, d, 'WoodPlank', [lx, baseY, 0]);
    // 上半透光高丽纸与花窗棂
    addBox(door, leafW - 0.14, h * 0.52, d * 0.4, 'WindowPaper', [lx, baseY + h * 0.20, 0.01]);
    for (let i = -1; i <= 1; i++) {
      addBox(door, 0.03, h * 0.50, d * 0.6, 'WoodDark', [lx + i * 0.22, baseY + h * 0.20, 0.02]);
      addBox(door, leafW - 0.16, 0.03, d * 0.6, 'WoodDark', [lx, baseY + h * 0.20 + i * 0.25, 0.02]);
    }
    // 下半实木腰线
    addBox(door, leafW, 0.08, d * 1.2, 'WoodDark', [lx, baseY - 0.15, 0]);
    // 古铜拉手
    addBox(door, 0.04, 0.25, 0.05, 'BrassMetal', [lx - side * (leafW * 0.3), baseY - 0.05, 0.08]);
  }

  return door;
}

/* 3. 红漆门 (door_1_red) */
function buildDoorRed() {
  const door = buildDoorBase();
  door.name = 'house_2001_door_1_red';

  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    // 朱红大漆门板
    addBox(door, leafW, h, d, 'DoorRed', [lx, baseY, 0]);
    // 暗红门框加固条
    addBox(door, leafW, 0.10, d * 1.15, 'DoorRedDark', [lx, baseY + h * 0.35, 0]);
    addBox(door, leafW, 0.10, d * 1.15, 'DoorRedDark', [lx, baseY - h * 0.35, 0]);

    // 金黄铜门钉 (上下两排各3枚)
    for (let r = 0; r < 2; r++) {
      const ry = r === 0 ? (baseY + h * 0.35) : (baseY - h * 0.35);
      for (let c = -1; c <= 1; c++) {
        addCyl(door, 0.035, 0.045, 0.04, 6, 'BrassMetal', [lx + c * 0.25, ry, 0.08], [Math.PI / 2, 0, 0]);
      }
    }

    // 金黄铜辅首门环
    addCyl(door, 0.11, 0.11, 0.03, 8, 'BrassMetal', [lx - side * (leafW * 0.28), baseY, 0.09], [Math.PI / 2, 0, 0]);
    addCyl(door, 0.07, 0.07, 0.02, 8, 'BrassMetal', [lx - side * (leafW * 0.28), baseY - 0.12, 0.10], [Math.PI / 2, 0, 0]);
  }

  return door;
}

/* 4. 铆钉加固的木门 (door_1_rivete */
function buildDoorRiveted() {
  const door = buildDoorBase();
  door.name = 'house_2001_door_1_riveted';

  const w = 1.90, h = 2.00, d = 0.16;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    // 沉稳老木
    addBox(door, leafW, h, d, 'WoodDark', [lx, baseY, 0]);

    // 三道黑铁铁皮包边带
    const bandYs = [baseY + h * 0.35, baseY, baseY - h * 0.35];
    for (const by of bandYs) {
      addBox(door, leafW + 0.02, 0.12, d + 0.03, 'IronMetal', [lx, by, 0]);
      // 黑铁圆铆钉
      for (let rx = -1; rx <= 1; rx++) {
        addCyl(door, 0.03, 0.04, 0.03, 6, 'IronMetal', [lx + rx * 0.26, by, 0.10], [Math.PI / 2, 0, 0]);
      }
    }

    // 重型铁门钹与铁环
    addBox(door, 0.18, 0.18, 0.03, 'IronMetal', [lx - side * (leafW * 0.28), baseY - 0.15, 0.10]);
    addCyl(door, 0.08, 0.08, 0.025, 8, 'IronMetal', [lx - side * (leafW * 0.28), baseY - 0.28, 0.11], [Math.PI / 2, 0, 0]);
  }

  return door;
}

/* 5. 带门把的木门 (door_1_handle) */
function buildDoorHandle() {
  const door = buildDoorBase();
  door.name = 'house_2001_door_1_handle';

  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    // 质朴暖木拼板
    addBox(door, leafW, h, d, 'WoodPlank', [lx, baseY, 0]);
    // 门板竖向木缝装饰
    for (let p = -1; p <= 1; p++) {
      addBox(door, 0.02, h, 0.02, 'WoodDark', [lx + p * 0.25, baseY, 0.075]);
    }
    // 上下原木横穿带
    addBox(door, leafW, 0.12, d * 1.2, 'WoodDark', [lx, baseY + h * 0.35, 0]);
    addBox(door, leafW, 0.12, d * 1.2, 'WoodDark', [lx, baseY - h * 0.35, 0]);

    // 粗木弧形雕花长门把手
    const hx = lx - side * (leafW * 0.3);
    addBox(door, 0.05, 0.40, 0.06, 'WoodDark', [hx, baseY, 0.12]);
    addBox(door, 0.05, 0.06, 0.08, 'WoodDark', [hx, baseY + 0.17, 0.09]);
    addBox(door, 0.05, 0.06, 0.08, 'WoodDark', [hx, baseY - 0.17, 0.09]);
  }

  return door;
}

/* 6. 带灯笼的红漆门 (door_1_lanter */
function buildDoorLantern() {
  const door = buildDoorBase();
  door.name = 'house_2001_door_1_lantern';

  // 基础为喜庆朱红大门
  const w = 1.90, h = 2.00, d = 0.14;
  const leafW = w / 2 - 0.02;
  const baseY = h / 2;

  for (let side = -1; side <= 1; side += 2) {
    const lx = side * (leafW / 2 + 0.01);
    addBox(door, leafW, h, d, 'DoorRed', [lx, baseY, 0]);
    addBox(door, leafW, 0.10, d * 1.15, 'DoorRedDark', [lx, baseY + h * 0.35, 0]);
    addBox(door, leafW, 0.10, d * 1.15, 'DoorRedDark', [lx, baseY - h * 0.35, 0]);
    addCyl(door, 0.09, 0.09, 0.03, 8, 'BrassMetal', [lx - side * (leafW * 0.28), baseY, 0.09], [Math.PI / 2, 0, 0]);
  }

  // 门楣上方外挑挑梁 (位于门顶上方 0.15m)
  addBox(door, 0.12, 0.12, 0.70, 'WoodDark', [0, h + 0.15, 0.35]);

  // 精美八角古风红灯笼 (中心位置为 socket_l
  const lantern = new THREE.Group();
  lantern.position.set(0, h + 0.05, 0.65);

  // 吊绳
  addCyl(lantern, 0.015, 0.015, 0.30, 4, 'BrassMetal', [0, 0.30, 0]);
  // 金顶盖
  addCyl(lantern, 0.16, 0.22, 0.06, 8, 'LanternGold', [0, 0.16, 0]);
  // 朱红灯笼身
  addCyl(lantern, 0.28, 0.26, 0.40, 8, 'LanternRed', [0, -0.04, 0]);
  // 金黄底托与丝穗
  addCyl(lantern, 0.18, 0.14, 0.06, 8, 'LanternGold', [0, -0.26, 0]);
  addCyl(lantern, 0.04, 0.02, 0.35, 6, 'LanternGold', [0, -0.45, 0]);

  // 挂点 socket_light_house_2 嵌
  const lightSocket2 = new THREE.Group();
  lightSocket2.name = 'socket_light_house_2';
  lightSocket2.position.set(0, -0.04, 0);
  lantern.add(lightSocket2);

  door.add(lantern);
  return door;
}

// 10. 16x16 典型装配组合范例生成

/* 16x16 外围院墙 (相邻院子之间没有围墙，仅外 */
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

/* 连续连通大屋顶构建 (单层屋平滑接续，双层屋自带望 */
function createConnectedCompoundRoof(roomSlots, slots = {}) {
  const roofGroup = new THREE.Group();
  roofGroup.name = 'connected_compound_roof';

  const singleStorySlots = roomSlots.filter((s) => !isRoom2UnitId(slots[s]));
  const singleSet = new Set(singleStorySlots);

  if (singleStorySlots.length === 0) {
    return roofGroup;
  }

  if (singleStorySlots.length === 1) {
    const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };
    const [cx, cz] = coords[singleStorySlots[0]];
    roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, 8.4, 5.6, 'X'));
  } else if (singleStorySlots.length === 2) {
    if (singleSet.has('TL') && singleSet.has('TR')) {
      roofGroup.add(createRefinedThatchedRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
    } else if (singleSet.has('BL') && singleSet.has('BR')) {
      roofGroup.add(createRefinedThatchedRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
    } else if (singleSet.has('TL') && singleSet.has('BL')) {
      roofGroup.add(createRefinedThatchedRoof(-4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else if (singleSet.has('TR') && singleSet.has('BR')) {
      roofGroup.add(createRefinedThatchedRoof(4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else {
      for (const s of singleStorySlots) {
        const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };
        const [cx, cz] = coords[s];
        roofGroup.add(createRefinedThatchedRoof(cx, cz, 8.4, 8.4, 5.6, 'X'));
      }
    }
  } else if (singleStorySlots.length === 3) {
    const missing = ['TL', 'TR', 'BL', 'BR'].find((s) => !singleSet.has(s));
    if (missing === 'BR') {
      roofGroup.add(createRefinedThatchedRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
      roofGroup.add(createRefinedThatchedRoof(-4, 4, 8.4, 8.4, 5.6, 'Z'));
    } else if (missing === 'BL') {
      roofGroup.add(createRefinedThatchedRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
      roofGroup.add(createRefinedThatchedRoof(4, 4, 8.4, 8.4, 5.6, 'Z'));
    } else if (missing === 'TR') {
      roofGroup.add(createRefinedThatchedRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
      roofGroup.add(createRefinedThatchedRoof(-4, -4, 8.4, 8.4, 5.6, 'Z'));
    } else {
      roofGroup.add(createRefinedThatchedRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
      roofGroup.add(createRefinedThatchedRoof(4, -4, 8.4, 8.4, 5.6, 'Z'));
    }
  } else if (singleStorySlots.length === 4) {
    roofGroup.add(createRefinedThatchedRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
    roofGroup.add(createRefinedThatchedRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
  }

  return roofGroup;
}

/* 相连房内墙与地基缝合桥 */
function createCompoundBridges(roomSlots) {
  const bridges = new THREE.Group();
  bridges.name = 'connected_bridges';
  const roomSet = new Set(roomSlots);

  if (roomSet.has('TL') && roomSet.has('TR')) {
    addBox(bridges, 1.0, 0.15, 7.2, 'Stone', [0, 0.125, -4]);
    addBox(bridges, 1.0, 2.26, 0.30, 'WallEarth', [0, 1.33, -7.4]);
  }
  if (roomSet.has('BL') && roomSet.has('BR')) {
    addBox(bridges, 1.0, 0.15, 7.2, 'Stone', [0, 0.125, 4]);
    addBox(bridges, 1.0, 2.26, 0.30, 'WallEarth', [0, 1.33, 7.4]);
  }
  if (roomSet.has('TL') && roomSet.has('BL')) {
    addBox(bridges, 7.2, 0.15, 1.0, 'Stone', [-4, 0.125, 0]);
    addBox(bridges, 0.30, 2.26, 1.0, 'WallEarth', [-7.4, 1.33, 0]);
  }
  if (roomSet.has('TR') && roomSet.has('BR')) {
    addBox(bridges, 7.2, 0.15, 1.0, 'Stone', [4, 0.125, 0]);
    addBox(bridges, 0.30, 2.26, 1.0, 'WallEarth', [7.4, 1.33, 0]);
  }

  return bridges;
}

/* 组装单个 16x16 复合体 */
function assembleCompound(config, registry) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const roomSlots = [];
  const yardSlots = [];
  const roomClones = new Map();

  // 1. 实例化 4 个 8x8 格位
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
      // 移除单体自带独立屋顶
      const standaloneRoof = clone.getObjectByName('unit_roof');
      if (standaloneRoof) clone.remove(standaloneRoof);
    } else {
      yardSlots.push(slot);
      // 摘除自带独立篱笆
      const standaloneFence = clone.getObjectByName('standalone_fence');
      if (standaloneFence) clone.remove(standaloneFence);
    }

    compound.add(clone);
  }

  // 2. 规则解算与门规划
  const layout = resolveHouse2001Layout(config.slots);
  const plannedDoors = layout.doors;
  const plannedBySlot = new Map();
  for (const d of plannedDoors) {
    if (!plannedBySlot.has(d.slot)) plannedBySlot.set(d.slot, []);
    plannedBySlot.get(d.slot).push(d);
  }

  const chosenDoorDef = registry[config.door];

  // 3. 处理各屋的门与内墙合并打通
  for (const [slot, clone] of roomClones.entries()) {
    const slotDoors = plannedBySlot.get(slot) || [];
    const activeWalls = new Set(slotDoors.map((d) => d.wall));
    const roomPlan = layout.rooms.find((r) => r.slot === slot);
    const mergedWalls = new Set(roomPlan?.mergedWalls || []);

    // 移除内侧合并隔墙
    for (const wallName of mergedWalls) {
      const wall = clone.getObjectByName(wallName);
      if (wall) clone.remove(wall);
    }

    // 封闭无门的其余墙体
    for (const wallName of ['wall_south', 'wall_north', 'wall_east', 'wall_west']) {
      if (activeWalls.has(wallName) || mergedWalls.has(wallName)) continue;
      makeFarmWallSolidWindow(clone, wallName);
    }

    // 安装规划的门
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

  // 4. 缝合相连房基座与墙体
  if (roomSlots.length > 1) {
    compound.add(createCompoundBridges(roomSlots));
  }

  // 5. 生成连续大屋顶
  compound.add(createConnectedCompoundRoof(roomSlots, config.slots));

  // 6. 生成外围合并院墙 (相邻院落之间没有围墙)
  if (yardSlots.length > 0) {
    compound.add(createMergedPerimeterFence(yardSlots));
  }

  return compound;
}

// 11. 导出管线 (.glb + manifest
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
    house_2001_room_1_main: { mesh: buildRoomMain(), nameZh: '堂屋正房', type: 'room', size: [8, 8], desc: '宽敞正堂，青石踏阶，挑檐雕花额枋，挑廊步柱，金黄丰茂厚草顶配压顶瓦脊' },
    house_2001_room_1_wing: { mesh: buildRoomWing(), nameZh: '雅致厢房', type: 'room', size: [8, 8], desc: '清雅侧厢，青砖勒脚下碱，外挑木窗台与精致兰花台，可通风支摘撑窗' },
    house_2001_room_1_kitchen: { mesh: buildRoomKitchen(), nameZh: '御烟庖厨', type: 'room', size: [8, 8], desc: '双灶膳房，高耸青砖双口大烟囱，整齐劈柴垛，粗陶储水瓮盖杉木盖' },
    house_2001_room_1_storage: { mesh: buildRoomStorage(), nameZh: '丰年常稔', type: 'room', size: [8, 8], desc: '架空仓廪，青石条防潮架空层，檐下悬挂金黄玉米串与红辣椒，量斗与粮袋' },
    house_2001_room_1_workshop: { mesh: buildRoomWorkshop(), nameZh: '巧工茶堂', type: 'room', size: [8, 8], desc: '巧匠工坊兼茶堂，外檐立柱挂拉锯与木工案台，挑出青布茶幌，陈设原木' },

    // 3 种精致双层屋
    house_2001_room_2_loft: { mesh: buildRoom2Loft(), nameZh: '重檐望远阁', type: 'room', size: [8, 8], desc: '气派双层木阁楼，层间飞挑腰檐，二层美人靠木雕栏杆，高耸重檐草顶与长明灯点' },
    house_2001_room_2_granary: { mesh: buildRoom2Granary(), nameZh: '双层高仓', type: 'room', size: [8, 8], desc: '双层高架望楼粮仓，底层通透立柱，二层高阶储粮仓房，外挂滑轮吊架与吊筐' },
    house_2001_room_2_study: { mesh: buildRoom2Study(), nameZh: '耕读望月楼', type: 'room', size: [8, 8], desc: '诗书耕读传家之书楼雅阁，二层观景花窗与横木凭栏，飞檐悬挂古铜小风铃' },

    // 8 种升级版庭院
    house_2001_yard_1_wild: { mesh: buildYardWild(), nameZh: '古藤野趣荒院', type: 'yard', size: [8, 8], desc: '苍劲老树桩盘虬扎地根系、卧地青苔倒木、天然风化怪石叠石、大石碾盘石磙、残木车轮与野生蕨草灌木' },
    house_2001_yard_1_poultry: { mesh: buildYardPoultry(), nameZh: '高脚禽舍', type: 'yard', size: [8, 8], desc: '规整双跨木构禽舍，阶梯防滑斜木跳梯、双层草窝鸡架、竹编蛋篓、长条木食槽' },
    house_2001_yard_1_pigsty: { mesh: buildYardPigsty(), nameZh: '青石石圈', type: 'yard', size: [8, 8], desc: '青砖青石矮围栏，后部双坡草瓦避雨棚，整石精凿深食槽，靠墙铁草叉竹扫帚' },
    house_2001_yard_1_cattleshed: { mesh: buildYardCattleshed(), nameZh: '穿斗排架牲圈', type: 'yard', size: [8, 8], desc: '粗壮穿斗方木高架草棚，大型双格干草排架，青石大水槽，木雕系牲桩带铜环' },
    house_2001_yard_1_veggie: { mesh: buildYardVeggie(), nameZh: '丰饶菜圃', type: 'yard', size: [8, 8], desc: '青砖青石收边三道高垄，舒展白菜、人字青竹搭架瓜豆爬藤叶片垂挂黄瓜豇豆、水灵白萝卜，杉木水桶篾篮锄头' },
    house_2001_yard_1_herb: { mesh: buildYardHerb(), nameZh: '百草药圃', type: 'yard', size: [8, 8], desc: '双层阶梯式青石围护苗圃，朱果人参紫花药草，双层竹架晾药篾筛，青石捣药臼' },
    house_2001_yard_1_garden: { mesh: buildYardGarden(), nameZh: '锦池庭园', type: 'yard', size: [8, 8], desc: '青石砌边清波锦池，太湖石奇石立峰，苍翠老松竹，青石八仙桌配四个石鼓凳' },
    house_2001_yard_1_doghouse: { mesh: buildYardDoghouse(), nameZh: '精筑犬舍', type: 'yard', size: [8, 8], desc: '挑檐双坡草木顶小木屋，离地木台阶，柔软竹编草垫，原木食盆与骨头，系犬桩' },

    // 6 种门
    house_2001_door_1_carved: { mesh: buildDoorCarved(), nameZh: '雕花木门', type: 'door', size: [2.2, 2.2, 0.24], desc: '栗壳色实木双开门，上半如意透光雕花木窗格，下半浮雕如意裙板，古铜门钹门环' },
    house_2001_door_1_lattice: { mesh: buildDoorLattice(), nameZh: '花窗木门', type: 'door', size: [2.2, 2.2, 0.24], desc: '典雅长窗隔扇门，上半部透光高丽纸万字木窗棂，下半部实木腰线，古铜拉手' },
    house_2001_door_1_red: { mesh: buildDoorRed(), nameZh: '红漆门', type: 'door', size: [2.2, 2.2, 0.24], desc: '庄重喜庆朱红大漆双开大门，配两排整齐金黄门钉，黄铜铺首门环' },
    house_2001_door_1_riveted: { mesh: buildDoorRiveted(), nameZh: '铆钉加固木门', type: 'door', size: [2.2, 2.2, 0.24], desc: '沉稳黑褐厚重硬木大门，三道熟铁铁皮包边加固，密布立体黑铁圆铆钉与重型铁铺首' },
    house_2001_door_1_handle: { mesh: buildDoorHandle(), nameZh: '带门把木门', type: 'door', size: [2.2, 2.2, 0.24], desc: '质朴厚实原木拼板门，带有弧形雕花原木大拉手，配原木横穿加固带' },
    house_2001_door_1_lantern: { mesh: buildDoorLantern(), nameZh: '带灯笼红漆门', type: 'door', size: [2.2, 2.2, 0.24], desc: '朱红大漆门，门楣上方伸出挑梁悬挂古风红灯笼配金黄丝穗，内嵌 socket_light_house_2 强光源' },
  };

  return registry;
}

async function main() {
  console.log('=== 开始构建 16x16 升级版古代农舍 (house_2001) 模型套件 (纯代码真源规范) ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_2001',
      name: '升级版古代农舍 Low Poly 组合模型套件 (house_2001)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在统计 22 种单体模型资产元数据 ---');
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
  console.log(`\n[OK] 清单已成功生成并写入: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== house_2001 全部 22 种单体模型构建与元数据更新完毕！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
