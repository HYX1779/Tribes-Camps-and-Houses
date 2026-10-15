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
  planHouseDoors,
  FACE_ZH,
  fmtDeg,
} from '../house1001_orientation.mjs';

console.log(`Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (Low Poly 古代农舍大地色
const MAT_DEFS = {
  WallEarth: { color: 0xC29A66, roughness: 0.95, metalness: 0.05, desc: '夯土/土坯墙' },
  WallBase: { color: 0xA37848, roughness: 0.95, metalness: 0.05, desc: '台基泥土' },
  ThatchMain: { color: 0xCCA053, roughness: 0.9, metalness: 0.0, desc: '金黄茅草屋面' },
  ThatchRidge: { color: 0xB3853E, roughness: 0.92, metalness: 0.0, desc: '深色茅草脊' },
  WoodPillar: { color: 0x6E4D30, roughness: 0.8, metalness: 0.1, desc: '原木立柱与大梁' },
  WoodPlank: { color: 0x8D6846, roughness: 0.82, metalness: 0.08, desc: '原木板材/门板' },
  WoodDark: { color: 0x4E3520, roughness: 0.85, metalness: 0.12, desc: '老深木/门闩/窗棂' },
  Bamboo: { color: 0xA89052, roughness: 0.7, metalness: 0.05, desc: '竹竿/柴条/篾筛' },
  Stone: { color: 0x7E827A, roughness: 0.9, metalness: 0.05, desc: '青石基座/石磨/石碾' },
  StoneDark: { color: 0x5C6058, roughness: 0.9, metalness: 0.05, desc: '深青石/石臼' },
  Ground: { color: 0x8E7250, roughness: 0.96, metalness: 0.02, desc: '院落地面黄土' },
  Mud: { color: 0x553C26, roughness: 0.35, metalness: 0.08, desc: '猪圈泥洼湿地' },
  Grass: { color: 0x5C8A3E, roughness: 0.9, metalness: 0.0, desc: '荒院杂草/绿植' },
  VegGreen: { color: 0x46963B, roughness: 0.8, metalness: 0.0, desc: '菜园青翠白菜' },
  VegTurnip: { color: 0xECEAE4, roughness: 0.75, metalness: 0.0, desc: '白萝卜' },
  HerbGreen: { color: 0x2F7A4D, roughness: 0.8, metalness: 0.0, desc: '药草青叶' },
  HerbFlower: { color: 0x9B59B6, roughness: 0.75, metalness: 0.0, desc: '紫草/药花' },
  HerbBerry: { color: 0xC0392B, roughness: 0.6, metalness: 0.0, desc: '人参红浆果' },
  FlowerYellow: { color: 0xF1A93B, roughness: 0.7, metalness: 0.0, desc: '金秋野菊' },
  FlowerRed: { color: 0xC0392B, roughness: 0.7, metalness: 0.0, desc: '山野山茶/红花' },
  WindowPaper: { color: 0xFBF2DA, roughness: 0.55, metalness: 0.0, desc: '透光不透视窗纸' },
  CurtainCloth: { color: 0x3E566E, roughness: 0.92, metalness: 0.02, desc: '蓝印土布门帘' },
  StrawBed: { color: 0xDFC06D, roughness: 0.92, metalness: 0.0, desc: '草垫/鸡窝草/柴草' },
  PigPink: { color: 0xE8A598, roughness: 0.88, metalness: 0.02, desc: '农家小粉猪' },
  IronMetal: { color: 0x2E2E2E, roughness: 0.45, metalness: 0.55, desc: '黑铁大铁锅/金属扣' },
  ClayPot: { color: 0xA25838, roughness: 0.85, metalness: 0.05, desc: '陶瓮/土灶/粗陶罐' },
  DogBone: { color: 0xEBE7DF, roughness: 0.7, metalness: 0.05, desc: '狗舍骨头' },
  InteriorVoid: { color: 0x1E1A17, roughness: 1.0, metalness: 0.0, desc: '屋内深暗遮光板' },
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

// 2. 几何构建基础函数
/* 线性同余伪随机数（同种子同序列，用于可复现导出） */
function makeSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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

function addTrapezoidPrism(group, p0, p1, p2, p3, yBot, yTop, matName) {
  // 检查顶面外轮廓绕向：若顺时针，交换 q1 与 q3
  const crossY = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
  let [q0, q1, q2, q3] = [p0, p1, p2, p3];
  if (crossY < 0) {
    [q1, q3] = [q3, q1];
  }

  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array([
    q0[0], yTop, q0[1],
    q1[0], yTop, q1[1],
    q2[0], yTop, q2[1],
    q3[0], yTop, q3[1],
    q0[0], yBot, q0[1],
    q1[0], yBot, q1[1],
    q2[0], yBot, q2[1],
    q3[0], yBot, q3[1],
  ]);

  const indices = [
    0, 1, 2,  0, 2, 3,
    4, 6, 5,  4, 7, 6,
    0, 4, 5,  0, 5, 1,
    1, 5, 6,  1, 6, 2,
    2, 6, 7,  2, 7, 3,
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

function addWineJar(group, {
  rBase = 0.18,
  rBelly = 0.26,
  rNeck = 0.15,
  rRim = 0.17,
  hLower = 0.28,
  hUpper = 0.26,
  hNeck = 0.09,
  matBody = 'ClayPot',
  matCloth = 'FlowerRed',
  matRope = 'Bamboo',
  pos = [0, 0, 0],
  rot = [0, 0, 0],
} = {}) {
  const sub = new THREE.Group();
  sub.position.set(...pos);
  sub.rotation.set(...rot);

  const yBelly = hLower;
  const yNeck = hLower + hUpper;
  const yRim = yNeck + hNeck;

  // 1. 陶坛本体 (使用 8 段 LatheGeom
  const points = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(rBase, 0),
    new THREE.Vector2(rBelly, yBelly),
    new THREE.Vector2(rNeck, yNeck),
    new THREE.Vector2(rRim, yRim),
    new THREE.Vector2(0, yRim),
  ];
  const bodyGeom = new THREE.LatheGeometry(points, 8);
  bodyGeom.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeom, MATERIALS[matBody]);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  sub.add(bodyMesh);

  // 2. 坛口封口红布顶帽 (饱满微隆封顶，标高严格位
  const clothTopH = 0.04;
  const clothTopGeom = new THREE.CylinderGeometry(rRim * 0.92, rRim * 1.05, clothTopH, 8);
  const clothTopMesh = new THREE.Mesh(clothTopGeom, MATERIALS[matCloth]);
  clothTopMesh.position.set(0, yRim + clothTopH / 2 + 0.002, 0);
  clothTopMesh.castShadow = true;
  clothTopMesh.receiveShadow = true;
  sub.add(clothTopMesh);

  // 3. 坛颈垂落红布裙边 (包住坛颈口沿下方，外覆于
  const drapeH = hNeck * 0.85;
  const drapeGeom = new THREE.CylinderGeometry(rRim * 1.03, rNeck + 0.010, drapeH, 8);
  const drapeMesh = new THREE.Mesh(drapeGeom, MATERIALS[matCloth]);
  drapeMesh.position.set(0, yRim - drapeH / 2 + 0.001, 0);
  drapeMesh.castShadow = true;
  drapeMesh.receiveShadow = true;
  sub.add(drapeMesh);

  // 4. 坛颈竹篾系绳 (紧扎在垂落红布腰部，微凸于红
  const ropeH = 0.026;
  const ropeGeom = new THREE.CylinderGeometry(rNeck + 0.022, rNeck + 0.022, ropeH, 8);
  const ropeMesh = new THREE.Mesh(ropeGeom, MATERIALS[matRope]);
  ropeMesh.position.set(0, yNeck + hNeck * 0.38, 0);
  ropeMesh.castShadow = true;
  ropeMesh.receiveShadow = true;
  sub.add(ropeMesh);

  group.add(sub);
  return sub;
}

function addLatticeWindow(group, w, h, d, pos, rot = [0, 0, 0], options = {}) {
  const sub = new THREE.Group();
  sub.position.set(...pos);
  sub.rotation.set(...rot);

  // 内部深色遮挡板 (完全阻断视线)
  addBox(sub, w - 0.04, h - 0.04, 0.02, 'InteriorVoid', [0, 0, -0.02]);
  // 窗纸
  addBox(sub, w - 0.06, h - 0.06, 0.02, 'WindowPaper', [0, 0, 0]);

  // 四周外木框
  const fThick = 0.08;
  addBox(sub, w, fThick, d, 'WoodDark', [0, h / 2 - fThick / 2, 0]);
  addBox(sub, w, fThick, d, 'WoodDark', [0, -h / 2 + fThick / 2, 0]);
  addBox(sub, fThick, h - fThick * 2, d, 'WoodDark', [-w / 2 + fThick / 2, 0, 0]);
  addBox(sub, fThick, h - fThick * 2, d, 'WoodDark', [w / 2 - fThick / 2, 0, 0]);

  // 十字窗棂
  const barThick = 0.04;
  addBox(sub, barThick, h - fThick * 2, d * 0.9, 'WoodDark', [0, 0, 0]);
  addBox(sub, w - fThick * 2, barThick, d * 0.9, 'WoodDark', [0, 0, 0]);

  if (options.extraGrid) {
    addBox(sub, barThick, h - fThick * 2, d * 0.9, 'WoodDark', [-w * 0.25, 0, 0]);
    addBox(sub, barThick, h - fThick * 2, d * 0.9, 'WoodDark', [w * 0.25, 0, 0]);
  }

  if (options.propped) {
    const shutter = new THREE.Group();
    shutter.position.set(0, h / 2 - fThick / 2, 0);
    addBox(shutter, w - 0.1, h - 0.1, 0.04, 'WoodPlank', [0, -(h - 0.1) / 2, 0]);
    shutter.rotation.x = -0.55;
    sub.add(shutter);
    addCyl(sub, 0.02, 0.02, h * 0.8, 4, 'Bamboo', [0, 0, 0.3], [0.6, 0, 0]);
  }

  group.add(sub);
  return sub;
}

function addAirtightUnboltedDoor(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
  const doorway = new THREE.Group();
  doorway.name = 'airtight_unbolted_door';
  doorway.position.set(...pos);
  doorway.rotation.set(...rot);

  const frameW = 2.20;
  const frameH = 2.16;
  const jambThick = 0.14;
  const jambDepth = 0.36;

  // 1. 门框门套 (Frame: 立柱、门楣、门槛)
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW, 0.16, jambDepth + 0.02, 'WoodDark', [0, frameH / 2 - 0.08, 0]); // 门楣额枋
  addBox(doorway, frameW, 0.12, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.06, 0]); // 门槛

  // 净空尺寸
  const clearW = frameW - jambThick * 2; // 1.92
  const clearH = frameH - 0.16 - 0.12;  // 1.88
  const clearCenterY = (frameH / 2 - 0.16 + (-frameH / 2 + 0.12)) / 2; // 0.02

  // 2. 内部深色止口背板：作为未挂门扇时的暗部（挂上
  addBox(doorway, clearW + 0.10, clearH + 0.10, 0.04, 'InteriorVoid', [0, clearCenterY, -0.08]);

  // 3. 门扇挂载参照组（空组，不产生几何）：保留原内
  // 便于外部工具识别"此处应有 2.2×2.2 门单元
  const leaves = new THREE.Group();
  leaves.name = 'door_leaves';
  leaves.visible = false;
  doorway.add(leaves);

  // 4. 门洞挂点：门模型原点在底心，故挂点取门单元落
  // （门高 2.2，门楣外沿 y=2.36 → 落位底
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  group.add(doorway);
  return doorway;
}

function createRectangularThatchRoof(cx, cz, spanW, spanD, ridgeLen, ridgeDir = 'X') {
  const roof = new THREE.Group();
  roof.position.set(cx, 0, cz);

  const baseH = 2.66;
  const peakH = 4.25;

  // 1. 底层厚茅草出檐垫圈 (Layered Eav
  addBox(roof, spanW, 0.33, spanD, 'ThatchMain', [0, baseH + 0.165, 0]);

  // 2. 阶梯收分茅草层（步步相扣无缝隙）
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(baseH + 0.18, peakH - 0.22, t);
    let curW, curD;
    if (ridgeDir === 'X') {
      curW = THREE.MathUtils.lerp(spanW, ridgeLen + 0.8, t);
      curD = THREE.MathUtils.lerp(spanD, 0.9, t);
    } else {
      curW = THREE.MathUtils.lerp(spanW, 0.9, t);
      curD = THREE.MathUtils.lerp(spanD, ridgeLen + 0.8, t);
    }
    addBox(roof, curW, 0.32, curD, 'ThatchMain', [0, curY, 0]);
  }

  // 3. 脊顶大梁与防风压草木架
  if (ridgeDir === 'X') {
    addBox(roof, ridgeLen + 0.8, 0.32, 0.75, 'ThatchRidge', [0, peakH, 0]);
    const numPins = Math.max(3, Math.floor(ridgeLen / 1.4));
    for (let i = 0; i <= numPins; i++) {
      const x = -ridgeLen / 2 + (ridgeLen / numPins) * i;
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, -0.22], [0.5, 0, 0]);
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, 0.22], [-0.5, 0, 0]);
    }
    // 封堵沿檐与两端山墙（彻底杜绝漏风）
    addBox(roof, spanW - 1.6, 0.20, 0.32, 'WallEarth', [0, 2.66, -(spanD / 2 - 0.8)]);
    addBox(roof, spanW - 1.6, 0.20, 0.32, 'WallEarth', [0, 2.66, (spanD / 2 - 0.8)]);
    for (const dir of [-1, 1]) {
      const gx = dir * (spanW / 2 - 0.8);
      addBox(roof, 0.32, 0.20, spanD - 1.6, 'WallEarth', [gx, 2.66, 0]);
      addBox(roof, 0.32, 0.39, (spanD - 1.6) * 0.82, 'WallEarth', [gx, 2.955, 0]);
      addBox(roof, 0.32, 0.40, (spanD - 1.6) * 0.54, 'WallEarth', [gx, 3.35, 0]);
      addBox(roof, 0.32, 0.40, (spanD - 1.6) * 0.28, 'WallEarth', [gx, 3.75, 0]);
      addBox(roof, 0.32, 0.25, 0.8, 'WallEarth', [gx, 4.075, 0]);
    }
  } else {
    addBox(roof, 0.75, 0.32, ridgeLen + 0.8, 'ThatchRidge', [0, peakH, 0]);
    const numPins = Math.max(3, Math.floor(ridgeLen / 1.4));
    for (let i = 0; i <= numPins; i++) {
      const z = -ridgeLen / 2 + (ridgeLen / numPins) * i;
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [-0.22, peakH + 0.1, z], [0, 0, -0.5]);
      addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [0.22, peakH + 0.1, z], [0, 0, 0.5]);
    }
    // 封堵沿檐与两端山墙（彻底杜绝漏风）
    addBox(roof, 0.32, 0.20, spanD - 1.6, 'WallEarth', [-(spanW / 2 - 0.8), 2.66, 0]);
    addBox(roof, 0.32, 0.20, spanD - 1.6, 'WallEarth', [(spanW / 2 - 0.8), 2.66, 0]);
    for (const dir of [-1, 1]) {
      const gz = dir * (spanD / 2 - 0.8);
      addBox(roof, spanW - 1.6, 0.20, 0.32, 'WallEarth', [0, 2.66, gz]);
      addBox(roof, (spanW - 1.6) * 0.82, 0.39, 0.32, 'WallEarth', [0, 2.955, gz]);
      addBox(roof, (spanW - 1.6) * 0.54, 0.40, 0.32, 'WallEarth', [0, 3.35, gz]);
      addBox(roof, (spanW - 1.6) * 0.28, 0.40, 0.32, 'WallEarth', [0, 3.75, gz]);
      addBox(roof, 0.8, 0.25, 0.32, 'WallEarth', [0, 4.075, gz]);
    }
  }

  return roof;
}

// 3. 房单元主体墙架构建 (无杂乱内构，标高清晰严

function buildRoomBaseStructure(name, options = {}) {
  const group = new THREE.Group();
  group.name = name;

  // 1. 地面与夯土石台基 (彻底解决房院地面衔接问题
  const fGroup = new THREE.Group();
  fGroup.name = 'foundation';
  // (1) 基础地面：整格 8.0 x 8.0，标高
  addBox(fGroup, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);
  // (2) 房屋抬高石台基：下沉入地至 Y: 0.05
  // 底面沉入土中 5cm，顶面高出土层 10cm，垂直
  addBox(fGroup, 7.2, 0.15, 7.2, 'WallBase', [0, 0.125, 0]);
  group.add(fGroup);

  // 2. 四角原木立柱与柱础石 (彻底消除柱身闪烁问题
  // 严格标高：柱顶 Y: 2.36 与额枋梁底零重叠平
  const pillarGroup = new THREE.Group();
  pillarGroup.name = 'pillars';
  const postH = 2.12;
  const postY = 0.24 + postH / 2; // 1.30 (底标高 0.24，顶标高 2.36)
  const corners = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];
  for (const [px, pz] of corners) {
    // 柱础石 (石质柱顶石，厚度 0.04，标高 0.2
    addBox(pillarGroup, 0.44, 0.04, 0.44, 'Stone', [px, 0.22, pz]);
    // 12段平滑原木立柱 (直径 0.40)
    addCyl(pillarGroup, 0.20, 0.20, postH, 12, 'WoodPillar', [px, postY, pz]);
  }
  group.add(pillarGroup);

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2; // 1.28
  const beamY = 2.46; // 额枋大横梁 (Y: 2.36 ~ 2.56, 高度

  // 3. 四面墙体与梁架构建 (梁端规整顶接、墙柱微嵌
  // 北侧后墙：南北大梁长 7.0 (从 -3.5 到
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, -3.4]);
  addBox(wallNorth, 6.44, wallH, 0.32, 'WallEarth', [0, wallY, -3.4]);
  addLatticeWindow(wallNorth, 1.8, 0.6, 0.40, [0, 1.90, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  // 西侧墙体：东西穿枋长 6.56 (从 -3.28
  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.24, 0.20, 6.56, 'WoodPillar', [-3.4, beamY, 0]);
  addBox(wallWest, 0.32, wallH, 6.44, 'WallEarth', [-3.4, wallY, 0]);
  addLatticeWindow(wallWest, 1.6, 1.1, 0.40, [-3.4, 1.35, 0], [0, -Math.PI / 2, 0], { extraGrid: true });
  group.add(wallWest);

  // 东侧墙体：东西穿枋长 6.56
  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.24, 0.20, 6.56, 'WoodPillar', [3.4, beamY, 0]);
  addBox(wallEast, 0.32, wallH, 6.44, 'WallEarth', [3.4, wallY, 0]);
  addLatticeWindow(wallEast, 1.6, 1.1, 0.40, [3.4, 1.35, 0], [0, Math.PI / 2, 0], { extraGrid: true });
  group.add(wallEast);

  // 南侧正门墙体：南北大梁长 7.0；左右两段夯土墙对
  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, 3.4]);
  addBox(wallSouth, 2.12, wallH, 0.32, 'WallEarth', [-2.16, wallY, 3.4]);
  addBox(wallSouth, 2.12, wallH, 0.32, 'WallEarth', [2.16, wallY, 3.4]);
  if (options.proppedFront) {
    addLatticeWindow(wallSouth, 1.1, 1.0, 0.40, [-2.16, 1.35, 3.4], [0, 0, 0], { propped: true });
  } else {
    addLatticeWindow(wallSouth, 1.1, 1.0, 0.40, [-2.16, 1.35, 3.4]);
  }
  addLatticeWindow(wallSouth, 1.1, 1.0, 0.40, [2.16, 1.35, 3.4]);
  // 严密无门闩实木门 (零间隙绝不漏风)
  addAirtightUnboltedDoor(wallSouth, [0, wallY, 3.4]);
  // 门前青石踏步台阶 (自台基 0.20 平滑过渡至院
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  // 上阶踏步：顶标高 Y: 0.17 (低于台基 0.
  addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
  // 下阶踏步：顶标高 Y: 0.14 (高出土地面 0
  addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  return group;
}

function makeWallSolidWindow(roomGroup, wallName = 'wall_south') {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;
  const door = wall.getObjectByName('airtight_unbolted_door');
  const steps = wall.getObjectByName('entrance_steps');
  if (!door && !steps) return;
  if (door) wall.remove(door);
  if (steps) wall.remove(steps);

  const toRemove = [];
  wall.traverse(child => {
    if (child.isMesh && child.material && child.material.name === 'Stone') {
      toRemove.push(child);
    }
  });
  for (const r of toRemove) wall.remove(r);

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2;

  if (wallName === 'wall_south') {
    addBox(wall, 2.24, wallH, 0.32, 'WallEarth', [0, wallY, 3.4]);
    addLatticeWindow(wall, 1.4, 1.1, 0.40, [0, 1.35, 3.4], [0, 0, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.24, wallH, 0.32, 'WallEarth', [0, wallY, -3.4]);
    addLatticeWindow(wall, 1.4, 1.1, 0.40, [0, 1.35, -3.4], [0, Math.PI, 0]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.32, wallH, 2.24, 'WallEarth', [3.4, wallY, 0]);
    addLatticeWindow(wall, 1.4, 1.1, 0.40, [3.4, 1.35, 0], [0, Math.PI / 2, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.32, wallH, 2.24, 'WallEarth', [-3.4, wallY, 0]);
    addLatticeWindow(wall, 1.4, 1.1, 0.40, [-3.4, 1.35, 0], [0, -Math.PI / 2, 0]);
  }
}

function setRoomCourtyardDoor(roomGroup, wallName) {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2;
  const beamY = 2.46;

  // 清空现有墙面构件
  while (wall.children.length > 0) {
    wall.remove(wall.children[0]);
  }

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';

  if (wallName === 'wall_south') {
    addBox(wall, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, 3.4]);
    addBox(wall, 2.12, wallH, 0.32, 'WallEarth', [-2.16, wallY, 3.4]);
    addBox(wall, 2.12, wallH, 0.32, 'WallEarth', [2.16, wallY, 3.4]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [-2.16, 1.35, 3.4]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [2.16, 1.35, 3.4]);
    addAirtightUnboltedDoor(wall, [0, wallY, 3.4]);
    addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, 3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, 4.125]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.24, 0.20, 6.56, 'WoodPillar', [3.4, beamY, 0]);
    addBox(wall, 0.32, wallH, 2.12, 'WallEarth', [3.4, wallY, -2.16]);
    addBox(wall, 0.32, wallH, 2.12, 'WallEarth', [3.4, wallY, 2.16]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [3.4, 1.35, -2.16], [0, Math.PI / 2, 0]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [3.4, 1.35, 2.16], [0, Math.PI / 2, 0]);
    addAirtightUnboltedDoor(wall, [3.4, wallY, 0], [0, Math.PI / 2, 0]);
    addBox(steps, 0.35, 0.12, 2.4, 'Stone', [3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'Stone', [4.125, 0.095, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.24, 0.20, 6.56, 'WoodPillar', [-3.4, beamY, 0]);
    addBox(wall, 0.32, wallH, 2.12, 'WallEarth', [-3.4, wallY, -2.16]);
    addBox(wall, 0.32, wallH, 2.12, 'WallEarth', [-3.4, wallY, 2.16]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [-3.4, 1.35, -2.16], [0, -Math.PI / 2, 0]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [-3.4, 1.35, 2.16], [0, -Math.PI / 2, 0]);
    addAirtightUnboltedDoor(wall, [-3.4, wallY, 0], [0, -Math.PI / 2, 0]);
    addBox(steps, 0.35, 0.12, 2.4, 'Stone', [-3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'Stone', [-4.125, 0.095, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 7.0, 0.20, 0.24, 'WoodPillar', [0, beamY, -3.4]);
    addBox(wall, 2.12, wallH, 0.32, 'WallEarth', [-2.16, wallY, -3.4]);
    addBox(wall, 2.12, wallH, 0.32, 'WallEarth', [2.16, wallY, -3.4]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [-2.16, 1.35, -3.4], [0, Math.PI, 0]);
    addLatticeWindow(wall, 1.1, 1.0, 0.40, [2.16, 1.35, -3.4], [0, Math.PI, 0]);
    addAirtightUnboltedDoor(wall, [0, wallY, -3.4], [0, Math.PI, 0]);
    addBox(steps, 2.4, 0.12, 0.35, 'Stone', [0, 0.11, -3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'Stone', [0, 0.095, -4.125]);
  }
  wall.add(steps);
}

function buildRoomMain() {
  const group = buildRoomBaseStructure('house_1001_room_1_main');
  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomWing() {
  const group = buildRoomBaseStructure('house_1001_room_1_wing', { proppedFront: true });
  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.0, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomKitchen() {
  const group = buildRoomBaseStructure('house_1001_room_1_kitchen');
  // 外设土烟囱 (高耸穿顶，靠西北外墙)
  addBox(group, 0.65, 4.6, 0.65, 'ClayPot', [-3.2, 2.3, -2.4]);
  addBox(group, 0.82, 0.18, 0.82, 'Stone', [-3.2, 4.6, -2.4]); // 烟囱石帽
  // 外墙劈柴火垛
  for (let z = -0.4; z <= 0.4; z += 0.3) {
    for (let y = 0.3; y <= 0.8; y += 0.25) {
      addCyl(group, 0.11, 0.11, 1.4, 6, 'WoodPillar', [3.55, y, z], [0, 0, Math.PI / 2]);
    }
  }
  // 储水大陶缸
  addCyl(group, 0.55, 0.40, 1.0, 8, 'ClayPot', [2.6, 0.7, 3.8]);
  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomStorage() {
  const group = buildRoomBaseStructure('house_1001_room_1_storage');
  // 外檐吊挂金黄玉米串与火红辣椒串
  const eaveHang = new THREE.Group();
  eaveHang.name = 'eave_hangings';
  eaveHang.position.set(0, 2.65, 3.7);
  for (let dy = 0; dy < 3; dy++) {
    addCyl(eaveHang, 0.06, 0.05, 0.28, 5, 'ThatchMain', [-2.0, -dy * 0.26, 0], [0.2, 0, 0.1]);
    addCyl(eaveHang, 0.06, 0.05, 0.28, 5, 'ThatchMain', [-1.8, -dy * 0.26, 0], [-0.2, 0, -0.1]);
  }
  for (let dy = 0; dy < 4; dy++) {
    addCone(eaveHang, 0.04, 0.22, 4, 'FlowerRed', [2.0, -dy * 0.22, 0], [0.3, 0, 0.2]);
    addCone(eaveHang, 0.04, 0.22, 4, 'FlowerRed', [1.85, -dy * 0.22, 0], [-0.3, 0, -0.2]);
  }
  group.add(eaveHang);
  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomCorridor() {
  const group = buildRoomBaseStructure('house_1001_room_1_corridor');

  // 外设清雅茶舍道具
  // 1. 西侧外墙石台与储茶大陶瓮 (Tea Urn
  addBox(group, 1.2, 0.35, 1.2, 'Stone', [-3.8, 0.35, 0.8]);
  addCyl(group, 0.45, 0.38, 0.85, 8, 'ClayPot', [-3.8, 0.95, 0.8]);
  addBox(group, 0.52, 0.08, 0.52, 'WoodDark', [-3.8, 1.40, 0.8]);

  // 2. 南侧正门旁竹编晾茶/晒茶架 (Bamboo
  const rack = new THREE.Group();
  rack.position.set(2.4, 0.10, 3.8);
  addCyl(rack, 0.04, 0.04, 1.3, 4, 'Bamboo', [-0.6, 0.65, 0]);
  addCyl(rack, 0.04, 0.04, 1.3, 4, 'Bamboo', [0.6, 0.65, 0]);
  addBox(rack, 1.4, 0.04, 0.04, 'Bamboo', [0, 0.7, 0]);
  addBox(rack, 1.4, 0.04, 0.04, 'Bamboo', [0, 1.2, 0]);
  addCyl(rack, 0.45, 0.45, 0.03, 8, 'Bamboo', [0, 1.25, 0]);
  addCyl(rack, 0.38, 0.38, 0.02, 6, 'HerbGreen', [0, 1.27, 0]);
  group.add(rack);

  // 3. 门楣悬挂古风木质茶幌木牌 (Tea Sign
  const sign = new THREE.Group();
  sign.position.set(-1.15, 2.30, 3.75);
  addCyl(sign, 0.015, 0.015, 0.45, 3, 'WoodDark', [0, 0.15, 0], [0, 0, Math.PI / 2]);
  addBox(sign, 0.45, 0.55, 0.04, 'WoodDark', [0, -0.22, 0]);
  addBox(sign, 0.35, 0.45, 0.05, 'WallBase', [0, -0.22, 0]);
  addBox(sign, 0.18, 0.18, 0.06, 'WoodDark', [0, -0.22, 0]);
  group.add(sign);

  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomGranary() {
  const group = buildRoomBaseStructure('house_1001_room_1_granary');

  // 1. 木制风谷车 (飐风车 / 农家风柜，置于南面
  const winnower = new THREE.Group();
  winnower.name = 'prop_winnower';
  winnower.position.set(2.2, 0.20, 3.75);

  // 4 根斜撑木支腿
  addCyl(winnower, 0.03, 0.03, 0.72, 4, 'WoodPillar', [-0.3, 0.36, -0.15], [0.1, 0, -0.1]);
  addCyl(winnower, 0.03, 0.03, 0.72, 4, 'WoodPillar', [0.3, 0.36, -0.15], [0.1, 0, 0.1]);
  addCyl(winnower, 0.03, 0.03, 0.72, 4, 'WoodPillar', [-0.3, 0.36, 0.15], [-0.1, 0, -0.1]);
  addCyl(winnower, 0.03, 0.03, 0.72, 4, 'WoodPillar', [0.3, 0.36, 0.15], [-0.1, 0, 0.1]);
  // 底部横撑档
  addBox(winnower, 0.65, 0.03, 0.03, 'WoodDark', [0, 0.22, -0.15]);
  addBox(winnower, 0.65, 0.03, 0.03, 'WoodDark', [0, 0.22, 0.15]);

  // 圆柱形鼓风风仓 (Drum Housing)
  addCyl(winnower, 0.32, 0.32, 0.40, 8, 'WoodDark', [-0.22, 0.62, 0], [0, 0, Math.PI / 2]);
  // 曲柄手摇把 (Hand Crank)
  addCyl(winnower, 0.018, 0.018, 0.15, 4, 'IronMetal', [-0.44, 0.62, 0], [0, 0, Math.PI / 2]);
  addBox(winnower, 0.03, 0.14, 0.02, 'IronMetal', [-0.52, 0.68, 0]);
  addCyl(winnower, 0.02, 0.02, 0.08, 4, 'WoodDark', [-0.55, 0.73, 0], [0, 0, Math.PI / 2]);

  // 上方进料漏斗 (Hopper)
  addBox(winnower, 0.40, 0.24, 0.36, 'WoodPlank', [0.08, 0.88, 0]);
  addBox(winnower, 0.34, 0.04, 0.30, 'ThatchMain', [0.08, 0.94, 0]); // 斗内金黄稻谷

  // 侧面出谷斜槽与溜嘴 (Grain Chute)
  addBox(winnower, 0.30, 0.08, 0.22, 'WoodPlank', [0.32, 0.48, 0], [0, 0, -0.35]);

  group.add(winnower);

  // 2. 西侧高围圆席竹篾粮囤 (Bamboo Wic
  const silo = new THREE.Group();
  silo.name = 'prop_grain_silo';
  silo.position.set(-3.75, 0.20, -1.2);
  // 底座青石垫脚
  addBox(silo, 1.4, 0.06, 1.4, 'Stone', [0, 0.03, 0]);
  // 席围圆柱囤身
  addCyl(silo, 0.62, 0.68, 1.25, 8, 'Bamboo', [0, 0.68, 0]);
  // 囤腰加固篾箍
  addCyl(silo, 0.66, 0.66, 0.04, 8, 'WoodDark', [0, 0.45, 0]);
  addCyl(silo, 0.64, 0.64, 0.04, 8, 'WoodDark', [0, 0.95, 0]);
  // 斗笠形茅草防雨锥顶
  addCone(silo, 0.82, 0.45, 8, 'ThatchMain', [0, 1.52, 0]);
  addCyl(silo, 0.08, 0.08, 0.12, 4, 'ThatchRidge', [0, 1.78, 0]);
  group.add(silo);

  // 3. 扎口麻布粮袋与量谷木斗 (Burlap Gr
  const grainSacks = new THREE.Group();
  grainSacks.name = 'prop_grain_sacks';
  grainSacks.position.set(-2.2, 0.20, 3.75);
  // 大粮袋 (麻袋鼓胀体态)
  addBox(grainSacks, 0.42, 0.48, 0.38, 'StrawBed', [-0.25, 0.24, 0]);
  addCyl(grainSacks, 0.09, 0.11, 0.14, 5, 'WoodDark', [-0.25, 0.54, 0]); // 扎口袋口
  // 中粮袋
  addBox(grainSacks, 0.38, 0.38, 0.34, 'StrawBed', [0.22, 0.19, -0.05]);
  addCyl(grainSacks, 0.08, 0.10, 0.12, 5, 'WoodDark', [0.22, 0.43, -0.05]);
  // 传统木方斗 (量谷斗)
  addBox(grainSacks, 0.32, 0.22, 0.32, 'WoodPlank', [0.65, 0.11, 0.05]);
  addBox(grainSacks, 0.26, 0.04, 0.26, 'ThatchMain', [0.65, 0.18, 0.05]); // 斗内平整谷面
  group.add(grainSacks);

  // 4. 外檐下吊挂金黄麦穗束 (Hanging Gr
  const eaveSheaves = new THREE.Group();
  eaveSheaves.name = 'prop_grain_sheaves';
  eaveSheaves.position.set(-1.2, 2.65, 3.7);
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * 0.22;
    addCyl(eaveSheaves, 0.04, 0.06, 0.35, 5, 'ThatchMain', [ox, -0.18, 0], [0.15, 0, (i - 1) * 0.1]);
    addCone(eaveSheaves, 0.05, 0.15, 4, 'ThatchRidge', [ox, -0.40, 0]);
  }
  group.add(eaveSheaves);

  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomWinery() {
  const group = buildRoomBaseStructure('house_1001_room_1_winery');

  // 1. 挑杆竹竿长方酒旗 (Wine Tavern
  const flagGroup = new THREE.Group();
  flagGroup.name = 'prop_wine_flag';
  flagGroup.position.set(-2.4, 0.20, 3.8);
  // 斜插老竹竿
  addCyl(flagGroup, 0.035, 0.035, 2.7, 4, 'Bamboo', [0, 1.35, 0], [0.12, 0, 0.12]);
  // 挑旗横木梢
  addCyl(flagGroup, 0.018, 0.018, 0.55, 4, 'Bamboo', [0.18, 2.55, 0], [0, 0, Math.PI / 2]);
  // 垂挂蓝布酒旗
  addBox(flagGroup, 0.42, 0.65, 0.02, 'CurtainCloth', [0.18, 2.18, 0]);
  // 菱形红布底心 ("酒"字红菱块)
  addBox(flagGroup, 0.22, 0.22, 0.03, 'FlowerRed', [0.18, 2.18, 0], [0, 0, Math.PI / 4]);
  group.add(flagGroup);

  // 2. 封泥红布老陶酒坛堆垛 (Red-Sealed
  const jarsGroup = new THREE.Group();
  jarsGroup.name = 'prop_wine_jars';
  jarsGroup.position.set(2.35, 0.20, 3.84);

  // 防潮垫枕木方 (承托酒坛，桥接地面与台基，彻底避免
  addBox(jarsGroup, 0.12, 0.07, 0.64, 'WoodDark', [-0.16, -0.035, 0.14]);
  addBox(jarsGroup, 0.12, 0.07, 0.64, 'WoodDark', [0.16, -0.035, 0.12]);

  // 大号黑陶酒坛 (后左侧大酒瓮，圆鼓腹、收肩、立口封
  addWineJar(jarsGroup, {
    rBase: 0.18,
    rBelly: 0.26,
    rNeck: 0.15,
    rRim: 0.17,
    hLower: 0.28,
    hUpper: 0.26,
    hNeck: 0.09,
    matBody: 'ClayPot',
    matCloth: 'FlowerRed',
    matRope: 'Bamboo',
    pos: [-0.30, 0, 0.00],
  });

  // 中号老陶酒坛 (后右侧中瓮，间隙清晰绝不穿模)
  addWineJar(jarsGroup, {
    rBase: 0.15,
    rBelly: 0.22,
    rNeck: 0.13,
    rRim: 0.145,
    hLower: 0.24,
    hUpper: 0.22,
    hNeck: 0.08,
    matBody: 'ClayPot',
    matCloth: 'FlowerRed',
    matRope: 'Bamboo',
    pos: [0.26, 0, -0.04],
  });

  // 小号深青老泥坛 (前中侧小酒坛，错落堆垛)
  addWineJar(jarsGroup, {
    rBase: 0.12,
    rBelly: 0.17,
    rNeck: 0.10,
    rRim: 0.115,
    hLower: 0.18,
    hUpper: 0.17,
    hNeck: 0.07,
    matBody: 'StoneDark',
    matCloth: 'FlowerRed',
    matRope: 'Bamboo',
    pos: [0.00, 0, 0.35],
  });
  group.add(jarsGroup);

  // 3. 西侧外墙压酒木榨床与斜靠凉醅竹箅 (Wine
  const pressGroup = new THREE.Group();
  pressGroup.name = 'prop_wine_press';
  pressGroup.position.set(-3.8, 0.20, 0.6);
  // 木榨底槽 (厚原木榨床)
  addBox(pressGroup, 0.48, 0.35, 1.3, 'WoodDark', [0, 0.175, 0]);
  addBox(pressGroup, 0.12, 0.12, 1.45, 'WoodPillar', [0, 0.40, 0]); // 压榨悬臂大木梁
  addCyl(pressGroup, 0.04, 0.04, 0.55, 4, 'WoodPillar', [0, 0.55, 0.5]); // 压榨立柱木梢
  // 斜靠墙面的凉醅大圆竹箅
  addCyl(pressGroup, 0.52, 0.52, 0.04, 8, 'Bamboo', [0, 0.52, -1.2], [0, 0, 0.28]);
  group.add(pressGroup);

  // 4. 门边木柱悬挂天然干酒葫芦 (Gourd Fl
  const gourd = new THREE.Group();
  gourd.name = 'prop_wine_gourd';
  gourd.position.set(1.22, 2.05, 3.75);
  addCyl(gourd, 0.05, 0.035, 0.10, 6, 'WoodDark', [0, 0.06, 0]);
  addCyl(gourd, 0.08, 0.06, 0.13, 6, 'WoodDark', [0, -0.05, 0]);
  addCyl(gourd, 0.02, 0.02, 0.05, 4, 'FlowerRed', [0, 0.13, 0]); // 红塞红绳
  group.add(gourd);

  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomWeaver() {
  const group = buildRoomBaseStructure('house_1001_room_1_weaver');

  // 1. 传统老木手摇纺车 (Spinning Whe
  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'prop_spinning_wheel';
  wheelGroup.position.set(2.3, 0.20, 3.75);
  // 三脚倾斜木底座
  addBox(wheelGroup, 0.38, 0.06, 0.95, 'WoodPlank', [0, 0.03, 0]);
  // 大纺轮立架
  addCyl(wheelGroup, 0.03, 0.03, 0.48, 4, 'WoodPillar', [-0.08, 0.28, -0.25]);
  addCyl(wheelGroup, 0.03, 0.03, 0.48, 4, 'WoodPillar', [0.08, 0.28, -0.25]);
  // 大木纺轮 (径向辐条与轮辋)
  addCyl(wheelGroup, 0.38, 0.38, 0.04, 8, 'WoodDark', [0, 0.48, -0.25], [Math.PI / 2, 0, 0]);
  addBox(wheelGroup, 0.70, 0.03, 0.02, 'WoodDark', [0, 0.48, -0.25]);
  addBox(wheelGroup, 0.03, 0.70, 0.02, 'WoodDark', [0, 0.48, -0.25]);
  // 纺轮手摇曲柄
  addCyl(wheelGroup, 0.015, 0.015, 0.14, 4, 'WoodDark', [0.12, 0.48, -0.25], [0, 0, Math.PI / 2]);
  // 另一侧锭子支架与细竹锭子 (Spindle)
  addCyl(wheelGroup, 0.025, 0.025, 0.32, 4, 'WoodDark', [0, 0.18, 0.32]);
  addCyl(wheelGroup, 0.012, 0.012, 0.22, 4, 'Bamboo', [0, 0.32, 0.32], [Math.PI / 2, 0, 0]);
  group.add(wheelGroup);

  // 2. 西侧外墙挑竹晾布架与垂挂蓝印花土布 (Clo
  const fabricGroup = new THREE.Group();
  fabricGroup.name = 'prop_drying_fabric';
  fabricGroup.position.set(-3.8, 1.8, 0.3);
  // 两根出挑竹竿支托
  addCyl(fabricGroup, 0.03, 0.03, 0.8, 4, 'Bamboo', [0, 0.3, -0.65], [0, 0, Math.PI / 2]);
  addCyl(fabricGroup, 0.03, 0.03, 0.8, 4, 'Bamboo', [0, 0.3, 0.65], [0, 0, Math.PI / 2]);
  // 横搭长竹晾布竿
  addCyl(fabricGroup, 0.035, 0.035, 1.8, 4, 'Bamboo', [0, 0.3, 0]);
  // 垂挂的蓝印土布 (深蓝布面、内侧衬白、下摆自然折褶
  addBox(fabricGroup, 0.03, 0.08, 1.35, 'CurtainCloth', [0, 0.32, 0]); // 搭竿顶部包折
  addBox(fabricGroup, 0.02, 1.35, 1.35, 'CurtainCloth', [0.01, -0.35, 0]); // 外垂布面
  addBox(fabricGroup, 0.015, 0.95, 1.35, 'WindowPaper', [-0.01, -0.15, 0]); // 内折浅白布背
  group.add(fabricGroup);

  // 3. 矮木凳置圆竹篾筐与白蚕茧 (Stool wi
  const cocoonGroup = new THREE.Group();
  cocoonGroup.name = 'prop_silkworm_basket';
  cocoonGroup.position.set(-2.3, 0.20, 3.75);
  // 矮木凳
  addBox(cocoonGroup, 0.48, 0.20, 0.48, 'WoodPlank', [0, 0.10, 0]);
  // 圆竹篾箩
  addCyl(cocoonGroup, 0.36, 0.32, 0.09, 8, 'Bamboo', [0, 0.24, 0]);
  // 箩内饱满的白蚕茧团 (Low Poly 多边形小球
  addCyl(cocoonGroup, 0.31, 0.31, 0.05, 6, 'VegTurnip', [0, 0.28, 0]);
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2 + 0.3;
    addCyl(cocoonGroup, 0.06, 0.06, 0.05, 5, 'VegTurnip', [Math.cos(ang) * 0.15, 0.31, Math.sin(ang) * 0.15]);
  }
  group.add(cocoonGroup);

  // 4. 门边木插线轴架 (Thread Spool
  const spoolRack = new THREE.Group();
  spoolRack.name = 'prop_spool_rack';
  spoolRack.position.set(-1.6, 0.20, 3.75);
  addBox(spoolRack, 0.20, 0.05, 0.45, 'WoodPlank', [0, 0.025, 0]);
  // 3 枚插线轴 (红、蓝、原麻三色彩线卷)
  const spoolColors = ['FlowerRed', 'CurtainCloth', 'Bamboo'];
  for (let s = 0; s < 3; s++) {
    const oz = (s - 1) * 0.14;
    addCyl(spoolRack, 0.015, 0.015, 0.22, 4, 'WoodDark', [0, 0.13, oz]);
    addCyl(spoolRack, 0.05, 0.05, 0.12, 6, spoolColors[s], [0, 0.11, oz]);
  }
  group.add(spoolRack);

  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomHerbal() {
  const group = buildRoomBaseStructure('house_1001_room_1_herbal');

  // 1. 门楣悬挂悬壶药招牌 (Hanging Med
  const sign = new THREE.Group();
  sign.name = 'prop_clinic_sign';
  sign.position.set(-1.15, 2.30, 3.75);
  addCyl(sign, 0.015, 0.015, 0.45, 3, 'WoodDark', [0, 0.15, 0], [0, 0, Math.PI / 2]);
  addBox(sign, 0.45, 0.55, 0.04, 'WoodDark', [0, -0.22, 0]);
  addBox(sign, 0.35, 0.45, 0.05, 'WallBase', [0, -0.22, 0]);
  // 招牌下方吊挂药葫芦 (悬壶标志)
  addCyl(sign, 0.04, 0.03, 0.08, 6, 'ClayPot', [0, -0.54, 0]);
  addCyl(sign, 0.065, 0.05, 0.11, 6, 'ClayPot', [0, -0.63, 0]);
  addCyl(sign, 0.015, 0.015, 0.04, 4, 'FlowerRed', [0, -0.48, 0]); // 红结绳
  group.add(sign);

  // 2. 外檐悬挂风干中药草束 (Hanging Dr
  const herbHangs = new THREE.Group();
  herbHangs.name = 'prop_drying_herbs';
  herbHangs.position.set(0, 2.65, 3.7);
  // 横系细竹竿
  addCyl(herbHangs, 0.018, 0.018, 1.4, 4, 'Bamboo', [1.8, -0.05, 0], [0, 0, Math.PI / 2]);
  // 吊挂 4 束不同色泽的药草束
  const herbBundles = [
    { ox: 1.3, c1: 'HerbGreen', c2: 'HerbBerry' },
    { ox: 1.6, c1: 'FlowerYellow', c2: 'ThatchRidge' },
    { ox: 1.9, c1: 'HerbFlower', c2: 'HerbGreen' },
    { ox: 2.2, c1: 'StrawBed', c2: 'WoodDark' },
  ];
  for (const b of herbBundles) {
    addCone(herbHangs, 0.06, 0.32, 4, b.c1, [b.ox, -0.24, 0], [0.1, 0, 0]);
    addCone(herbHangs, 0.045, 0.15, 4, b.c2, [b.ox, -0.42, 0]);
  }
  group.add(herbHangs);

  // 3. 切药弧形长铡刀长凳 (Herbal Guil
  const benchGroup = new THREE.Group();
  benchGroup.name = 'prop_cutter_bench';
  benchGroup.position.set(2.3, 0.20, 3.75);
  // 厚重长木凳
  addBox(benchGroup, 0.45, 0.35, 1.25, 'WoodPlank', [0, 0.175, 0]);
  // 铁质弧形铡刀与木把手
  addBox(benchGroup, 0.08, 0.10, 0.60, 'WoodDark', [-0.05, 0.38, 0]); // 铡槽固定底座
  addBox(benchGroup, 0.03, 0.12, 0.72, 'IronMetal', [0.06, 0.46, 0], [0.32, 0, 0]); // 弧刃铡刀
  addCyl(benchGroup, 0.025, 0.025, 0.30, 4, 'WoodDark', [0.06, 0.62, 0.28], [0.32, 0, 0]); // 手握木把
  // 凳面木盘中的已切药草碎
  addBox(benchGroup, 0.28, 0.03, 0.32, 'WoodDark', [0, 0.36, -0.38]);
  addBox(benchGroup, 0.24, 0.03, 0.28, 'HerbGreen', [0, 0.38, -0.38]);
  group.add(benchGroup);

  // 4. 青石捣药臼与木药杵 (Stone Morta
  const mortarGroup = new THREE.Group();
  mortarGroup.name = 'prop_mortar';
  mortarGroup.position.set(-2.2, 0.20, 3.75);
  // 深青石厚臼
  addCyl(mortarGroup, 0.28, 0.22, 0.36, 8, 'StoneDark', [0, 0.18, 0]);
  // 斜插木杵
  addCyl(mortarGroup, 0.04, 0.04, 0.45, 4, 'WoodDark', [0, 0.34, 0], [0.22, 0, 0.22]);
  group.add(mortarGroup);

  // 5. 西侧外墙晾药双层竹筛 (Double Bam
  const sieveStand = new THREE.Group();
  sieveStand.name = 'prop_sieve_stand';
  sieveStand.position.set(-3.8, 0.20, 0.6);
  // 简易立架
  addCyl(sieveStand, 0.035, 0.035, 1.3, 4, 'WoodPillar', [0, 0.65, -0.4]);
  addCyl(sieveStand, 0.035, 0.035, 1.3, 4, 'WoodPillar', [0, 0.65, 0.4]);
  addBox(sieveStand, 0.1, 0.03, 0.9, 'Bamboo', [0, 0.55, 0]);
  addBox(sieveStand, 0.1, 0.03, 0.9, 'Bamboo', [0, 1.05, 0]);
  // 下层大竹筛 (盛晒干人参片/黄药)
  addCyl(sieveStand, 0.45, 0.45, 0.03, 8, 'Bamboo', [0, 0.58, 0]);
  addCyl(sieveStand, 0.38, 0.38, 0.02, 6, 'FlowerYellow', [0, 0.60, 0]);
  // 上层小竹筛 (盛晒紫草药花)
  addCyl(sieveStand, 0.40, 0.40, 0.03, 8, 'Bamboo', [0, 1.08, 0]);
  addCyl(sieveStand, 0.34, 0.34, 0.02, 6, 'HerbFlower', [0, 1.10, 0]);
  group.add(sieveStand);

  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

function buildRoomWorkshop() {
  const group = buildRoomBaseStructure('house_1001_room_1_workshop');

  // 1. 木工大案台与工具群 (Carpenter's
  const benchGroup = new THREE.Group();
  benchGroup.name = 'prop_carpenter_bench';
  benchGroup.position.set(2.2, 0.20, 3.75);
  // 厚实长条木工桌
  addBox(benchGroup, 0.65, 0.09, 1.45, 'WoodPlank', [0, 0.58, 0]);
  // 4 根粗原木桌腿与下撑
  addCyl(benchGroup, 0.05, 0.05, 0.54, 4, 'WoodPillar', [-0.25, 0.27, -0.6]);
  addCyl(benchGroup, 0.05, 0.05, 0.54, 4, 'WoodPillar', [0.25, 0.27, -0.6]);
  addCyl(benchGroup, 0.05, 0.05, 0.54, 4, 'WoodPillar', [-0.25, 0.27, 0.6]);
  addCyl(benchGroup, 0.05, 0.05, 0.54, 4, 'WoodPillar', [0.25, 0.27, 0.6]);
  addBox(benchGroup, 0.55, 0.04, 0.04, 'WoodDark', [0, 0.18, -0.6]);
  addBox(benchGroup, 0.55, 0.04, 0.04, 'WoodDark', [0, 0.18, 0.6]);
  // (1) 中式木推刨 (Hand Plane)
  addBox(benchGroup, 0.12, 0.08, 0.28, 'WoodDark', [-0.08, 0.66, -0.35]);
  addCyl(benchGroup, 0.015, 0.015, 0.22, 4, 'WoodDark', [-0.08, 0.70, -0.35], [0, 0, Math.PI / 2]); // 横木把
  // (2) 木工曲尺 (Carpenter's Squ
  addBox(benchGroup, 0.025, 0.01, 0.28, 'WoodDark', [0.12, 0.63, 0.10]);
  addBox(benchGroup, 0.18, 0.01, 0.025, 'WoodDark', [0.04, 0.63, -0.03]);
  // (3) 古代木墨斗 (Ink Marker)
  addBox(benchGroup, 0.09, 0.06, 0.16, 'WoodDark', [0.05, 0.65, 0.45]);
  addCyl(benchGroup, 0.025, 0.025, 0.04, 4, 'WoodPlank', [0.05, 0.68, 0.45], [Math.PI / 2, 0, 0]);
  // (4) 木工大木槌 (Wooden Mallet)
  addBox(benchGroup, 0.08, 0.08, 0.14, 'WoodPillar', [-0.15, 0.66, 0.20]);
  addCyl(benchGroup, 0.018, 0.018, 0.22, 4, 'WoodDark', [-0.15, 0.66, 0.35], [Math.PI / 2, 0, 0]);
  // 案台下散落边角余料木块
  addBox(benchGroup, 0.12, 0.06, 0.15, 'WoodPlank', [0.05, 0.03, -0.15], [0, 0.3, 0]);
  addBox(benchGroup, 0.10, 0.05, 0.18, 'WoodDark', [-0.10, 0.025, 0.20], [0, -0.4, 0]);
  group.add(benchGroup);

  // 2. 挂在南立柱上的中式双人木框大拉锯 (Chin
  const saw = new THREE.Group();
  saw.name = 'prop_frame_saw';
  saw.position.set(-3.4, 1.45, 3.42);
  // 两侧竖把立手
  addCyl(saw, 0.025, 0.025, 0.72, 4, 'WoodDark', [-0.35, 0, 0]);
  addCyl(saw, 0.025, 0.025, 0.72, 4, 'WoodDark', [0.35, 0, 0]);
  // 中撑木档
  addBox(saw, 0.70, 0.035, 0.035, 'WoodDark', [0, 0, 0]);
  // 下方薄铁锯条
  addBox(saw, 0.70, 0.02, 0.008, 'IronMetal', [0, -0.28, 0]);
  // 上方紧绳与绞木梢
  addBox(saw, 0.66, 0.015, 0.015, 'Bamboo', [0, 0.28, 0]);
  addCyl(saw, 0.015, 0.015, 0.18, 4, 'WoodPlank', [0, 0.28, 0], [0, 0, 0.35]);
  group.add(saw);

  // 3. 西侧外墙斜倚原木料与刨光木板堆 (Leani
  const timberGroup = new THREE.Group();
  timberGroup.name = 'prop_leaning_timber';
  timberGroup.position.set(-3.8, 0.20, 0.5);
  // 斜靠原木树干
  addCyl(timberGroup, 0.14, 0.16, 2.3, 6, 'WoodPillar', [0, 1.1, -0.35], [0.22, 0, 0]);
  addCyl(timberGroup, 0.12, 0.14, 2.1, 6, 'WoodPillar', [0, 1.0, 0.15], [0.20, 0, 0]);
  // 刨光黄木板材
  addBox(timberGroup, 0.06, 2.0, 0.32, 'WoodPlank', [0.06, 0.98, 0.65], [0.18, 0, 0]);
  addBox(timberGroup, 0.06, 1.8, 0.28, 'WoodPlank', [0.08, 0.88, 1.02], [0.18, 0, 0]);
  group.add(timberGroup);

  // 4. 树桩木砧与深嵌劈柴铁斧 (Stump Anv
  const stumpGroup = new THREE.Group();
  stumpGroup.name = 'prop_ax_stump';
  stumpGroup.position.set(-2.3, 0.20, 3.75);
  // 原木树桩
  addCyl(stumpGroup, 0.32, 0.36, 0.45, 6, 'WoodPillar', [0, 0.225, 0]);
  // 嵌在树桩顶部的铁斧头
  addBox(stumpGroup, 0.04, 0.14, 0.20, 'IronMetal', [0, 0.50, 0]);
  // 倾斜向上的长木斧柄
  addCyl(stumpGroup, 0.025, 0.025, 0.46, 4, 'WoodDark', [0, 0.64, 0.12], [-0.35, 0, 0]);
  group.add(stumpGroup);

  const roof = createRectangularThatchRoof(0, 0, 8.4, 8.4, 5.2, 'X');
  roof.name = 'unit_roof';
  group.add(roof);
  return group;
}

// 4. 八种院单元道具景观构建 (地面 8x8，不带

function createBaseYardGroup(name) {
  const group = new THREE.Group();
  group.name = name;
  addBox(group, 8.0, 0.10, 8.0, 'Ground', [0, 0.05, 0]);
  return group;
}

/* 单体预览时附带的四周篱笆 (统一放入 standa */
function addStandaloneFence(group) {
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'standalone_fence';

  const fenceH = 0.95;
  const fMat = 'WoodPlank';
  // 北、西、东围栏
  addBox(fenceGroup, 7.6, 0.08, 0.08, fMat, [0, 0.65, -3.9]);
  addBox(fenceGroup, 7.6, 0.08, 0.08, fMat, [0, 0.32, -3.9]);
  addBox(fenceGroup, 0.08, 0.08, 7.6, fMat, [-3.9, 0.65, 0]);
  addBox(fenceGroup, 0.08, 0.08, 7.6, fMat, [-3.9, 0.32, 0]);
  addBox(fenceGroup, 0.08, 0.08, 7.6, fMat, [3.9, 0.65, 0]);
  addBox(fenceGroup, 0.08, 0.08, 7.6, fMat, [3.9, 0.32, 0]);
  // 南侧围栏 (完整封闭篱笆，不设对外的门)
  addBox(fenceGroup, 7.6, 0.08, 0.08, fMat, [0, 0.65, 3.9]);
  addBox(fenceGroup, 7.6, 0.08, 0.08, fMat, [0, 0.32, 3.9]);
  for (let x = -3.3; x <= 3.3; x += 1.2) {
    addCyl(fenceGroup, 0.06, 0.06, fenceH, 8, 'WoodPillar', [x, 0.48, 3.9]);
  }

  group.add(fenceGroup);
}

function buildYardWild() {
  const group = createBaseYardGroup('house_1001_yard_1_wild');
  // 杂草
  const grassLocs = [[-2.5, -2.0], [2.2, -1.8], [-1.0, 1.2], [1.8, 2.2], [-2.8, 2.5], [0.5, -2.5], [3.0, 0.5]];
  for (const [gx, gz] of grassLocs) {
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2 + 0.3;
      addCone(group, 0.08, 0.55, 3, 'Grass', [gx + Math.cos(ang) * 0.12, 0.35, gz + Math.sin(ang) * 0.12], [0.2 * Math.cos(ang), 0, 0.2 * Math.sin(ang)]);
    }
  }
  // 石碾
  addCyl(group, 1.1, 1.15, 0.35, 8, 'Stone', [-1.4, 0.25, -1.4]);
  addCyl(group, 0.45, 0.45, 0.8, 6, 'StoneDark', [-1.4, 0.65, -1.4], [Math.PI / 2, 0, 0.4]);
  addCyl(group, 0.08, 0.08, 0.7, 4, 'WoodDark', [-1.4, 0.55, -1.4]);
  // 木车轮
  const wheel = new THREE.Group();
  wheel.position.set(3.2, 0.7, -3.2);
  wheel.rotation.set(0.2, -0.4, 0.3);
  addCyl(wheel, 0.7, 0.7, 0.1, 8, 'WoodPlank');
  addCyl(wheel, 0.18, 0.18, 0.18, 6, 'WoodDark');
  for (let s = 0; s < 4; s++) {
    addBox(wheel, 1.3, 0.05, 0.05, 'WoodDark', [0, 0, 0], [0, 0, (s * Math.PI) / 4]);
  }
  group.add(wheel);
  // 枯木桩与破陶罐
  addCyl(group, 0.35, 0.42, 0.5, 6, 'WoodDark', [1.8, 0.32, 1.6]);
  addCyl(group, 0.25, 0.2, 0.5, 6, 'ClayPot', [-2.6, 0.2, 2.4], [Math.PI / 2, 0, 0.6]);

  addStandaloneFence(group);
  return group;
}

function buildYardPoultry() {
  const group = createBaseYardGroup('house_1001_yard_1_poultry');
  // 高脚鸡舍
  const coop = new THREE.Group();
  coop.position.set(-1.8, 0, -1.8);
  for (const [cx, cz] of [[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]]) {
    addCyl(coop, 0.08, 0.08, 0.8, 4, 'WoodPillar', [cx, 0.4, cz]);
  }
  addBox(coop, 1.8, 1.0, 1.6, 'WoodPlank', [0, 1.3, 0]);
  addBox(coop, 2.2, 0.22, 2.0, 'ThatchMain', [0, 1.9, 0], [0.2, 0, 0]);
  addBox(coop, 0.5, 0.6, 0.1, 'WoodDark', [0, 1.15, 0.81]);
  // 鸡道坡梯
  const ramp = new THREE.Group();
  ramp.position.set(0, 0.4, 1.3);
  ramp.rotation.x = 0.55;
  addBox(ramp, 0.45, 0.04, 1.2, 'WoodPlank');
  for (let rz = -0.4; rz <= 0.4; rz += 0.25) {
    addBox(ramp, 0.45, 0.03, 0.04, 'WoodDark', [0, 0.03, rz]);
  }
  coop.add(ramp);
  group.add(coop);
  // 食槽与水钵
  addBox(group, 1.6, 0.25, 0.4, 'WoodPlank', [1.2, 0.2, -1.8]);
  addBox(group, 1.4, 0.08, 0.25, 'StrawBed', [1.2, 0.28, -1.8]);
  addCyl(group, 0.28, 0.2, 0.15, 6, 'ClayPot', [2.5, 0.15, -1.8]);
  // 鸡栖架
  const perch = new THREE.Group();
  perch.position.set(1.5, 0, 1.2);
  addCyl(perch, 0.06, 0.06, 1.4, 4, 'WoodPillar', [-0.7, 0.7, 0]);
  addCyl(perch, 0.06, 0.06, 1.4, 4, 'WoodPillar', [0.7, 0.7, 0]);
  addCyl(perch, 0.05, 0.05, 1.6, 4, 'Bamboo', [0, 0.6, 0], [0, 0, Math.PI / 2]);
  addCyl(perch, 0.05, 0.05, 1.6, 4, 'Bamboo', [0, 1.2, 0], [0, 0, Math.PI / 2]);
  group.add(perch);

  addStandaloneFence(group);
  return group;
}

function buildYardPigsty() {
  const group = createBaseYardGroup('house_1001_yard_1_pigsty');
  // 泥洼水坑
  addBox(group, 3.6, 0.04, 3.2, 'Mud', [0.4, 0.11, 0.4]);
  // 遮雨草棚
  const shelter = new THREE.Group();
  shelter.position.set(-2.0, 0, -2.0);
  addCyl(shelter, 0.12, 0.14, 1.7, 5, 'WoodPillar', [-1.0, 0.85, 1.0]);
  addCyl(shelter, 0.12, 0.14, 1.7, 5, 'WoodPillar', [1.0, 0.85, 1.0]);
  addBox(shelter, 2.6, 0.25, 2.6, 'ThatchMain', [0, 1.8, 0], [0.35, 0, 0]);
  addBox(shelter, 1.8, 0.3, 1.6, 'StrawBed', [0, 0.25, -0.3]);
  group.add(shelter);
  // 猪食槽
  const trough = new THREE.Group();
  trough.position.set(1.6, 0.1, -1.8);
  addBox(trough, 2.2, 0.4, 0.7, 'WoodDark', [0, 0.2, 0]);
  addBox(trough, 1.9, 0.15, 0.45, 'Mud', [0, 0.35, 0]);
  addBox(trough, 0.3, 0.06, 0.2, 'VegGreen', [-0.4, 0.43, 0]);
  group.add(trough);
  // 铁草叉
  const pitchfork = new THREE.Group();
  pitchfork.position.set(-3.5, 0.1, 1.8);
  pitchfork.rotation.set(0.1, 0, -0.15);
  addCyl(pitchfork, 0.03, 0.03, 1.6, 4, 'WoodDark', [0, 0.8, 0]);
  addBox(pitchfork, 0.32, 0.04, 0.04, 'IronMetal', [0, 1.6, 0]);
  addCyl(pitchfork, 0.015, 0.015, 0.35, 3, 'IronMetal', [-0.14, 1.8, 0]);
  addCyl(pitchfork, 0.015, 0.015, 0.35, 3, 'IronMetal', [0, 1.8, 0]);
  addCyl(pitchfork, 0.015, 0.015, 0.35, 3, 'IronMetal', [0.14, 1.8, 0]);
  group.add(pitchfork);

  addStandaloneFence(group);
  return group;
}

function buildYardCattleshed() {
  const group = createBaseYardGroup('house_1001_yard_1_cattleshed');
  // 牛棚排架
  const barn = new THREE.Group();
  barn.position.set(0, 0, -1.4);
  const bPostH = 2.4;
  for (const [bx, bz] of [[-1.8, -1.4], [1.8, -1.4], [-1.8, 1.4], [1.8, 1.4]]) {
    addCyl(barn, 0.18, 0.22, bPostH, 6, 'WoodPillar', [bx, bPostH / 2 + 0.1, bz]);
  }
  addBox(barn, 4.0, 0.18, 0.2, 'WoodPillar', [0, bPostH + 0.1, -1.4]);
  addBox(barn, 4.0, 0.18, 0.2, 'WoodPillar', [0, bPostH + 0.1, 1.4]);
  addBox(barn, 0.2, 0.18, 3.2, 'WoodPillar', [-1.8, bPostH + 0.1, 0]);
  addBox(barn, 0.2, 0.18, 3.2, 'WoodPillar', [1.8, bPostH + 0.1, 0]);
  addBox(barn, 4.6, 0.35, 3.6, 'ThatchMain', [0, bPostH + 0.45, 0], [0.15, 0, 0]);
  group.add(barn);
  // 草料架与石水槽
  const manger = new THREE.Group();
  manger.position.set(-0.2, 0.1, -2.2);
  addBox(manger, 2.6, 0.85, 0.8, 'WoodPlank', [0, 0.45, 0]);
  addBox(manger, 2.4, 0.5, 0.65, 'StrawBed', [0, 0.75, 0]);
  group.add(manger);
  addBox(group, 1.6, 0.45, 0.75, 'Stone', [2.5, 0.32, -1.2]);
  // 拴牛木桩
  const post = new THREE.Group();
  post.position.set(-2.2, 0.1, 1.2);
  addCyl(post, 0.15, 0.18, 1.3, 6, 'WoodDark', [0, 0.65, 0]);
  addCyl(post, 0.05, 0.05, 0.4, 4, 'IronMetal', [0, 1.0, 0], [0, 0, Math.PI / 2]);
  group.add(post);

  addStandaloneFence(group);
  return group;
}

function buildYardVeggie() {
  const group = createBaseYardGroup('house_1001_yard_1_veggie');
  // 田垄
  addBox(group, 1.5, 0.18, 6.2, 'Ground', [-2.2, 0.18, 0]);
  addBox(group, 1.5, 0.18, 6.2, 'Ground', [0.0, 0.18, 0]);
  addBox(group, 1.5, 0.18, 6.2, 'Ground', [2.2, 0.18, 0]);
  // 白菜
  for (let z = -2.2; z <= 2.2; z += 1.1) {
    const cabbage = new THREE.Group();
    cabbage.position.set(-2.2, 0.32, z);
    for (let p = 0; p < 5; p++) {
      const ang = (p * Math.PI * 2) / 5;
      addCone(cabbage, 0.18, 0.22, 4, 'VegGreen', [Math.cos(ang) * 0.12, 0.05, Math.sin(ang) * 0.12], [0.3 * Math.cos(ang), 0, 0.3 * Math.sin(ang)]);
    }
    addCone(cabbage, 0.15, 0.26, 5, 'VegGreen', [0, 0.12, 0]);
    group.add(cabbage);
  }
  // 白萝卜
  for (let z = -2.4; z <= 2.4; z += 0.95) {
    const radish = new THREE.Group();
    radish.position.set(0.0, 0.28, z);
    addCyl(radish, 0.09, 0.07, 0.12, 5, 'VegTurnip', [0, 0.06, 0]);
    for (let l = 0; l < 4; l++) {
      const ang = (l * Math.PI) / 2 + 0.2;
      addCone(radish, 0.06, 0.28, 3, 'VegGreen', [Math.cos(ang) * 0.06, 0.18, Math.sin(ang) * 0.06], [0.4 * Math.cos(ang), 0, 0.4 * Math.sin(ang)]);
    }
    group.add(radish);
  }
  // 爬藤豆架
  const trellis = new THREE.Group();
  trellis.position.set(2.2, 0.25, 0);
  const tH = 1.6;
  for (let tz = -2.2; tz <= 2.2; tz += 1.1) {
    addCyl(trellis, 0.03, 0.03, tH, 4, 'Bamboo', [-0.35, tH / 2, tz], [0, 0, -0.22]);
    addCyl(trellis, 0.03, 0.03, tH, 4, 'Bamboo', [0.35, tH / 2, tz], [0, 0, 0.22]);
    addBox(trellis, 0.5, 0.5, 0.5, 'VegGreen', [0, 0.7 + (tz % 2) * 0.3, tz]);
  }
  addCyl(trellis, 0.03, 0.03, 5.0, 4, 'Bamboo', [0, tH - 0.1, 0], [Math.PI / 2, 0, 0]);
  group.add(trellis);
  // 水桶木锄
  addCyl(group, 0.24, 0.2, 0.45, 6, 'WoodPlank', [-3.2, 0.32, 2.8]);
  addCyl(group, 0.02, 0.02, 1.2, 4, 'WoodDark', [-3.1, 0.55, 3.2], [0.4, 0, 0.3]);

  addStandaloneFence(group);
  return group;
}

function buildYardHerb() {
  const group = createBaseYardGroup('house_1001_yard_1_herb');
  // 药草苗圃
  for (const bx of [-1.6, 1.6]) {
    const bed = new THREE.Group();
    bed.position.set(bx, 0.1, 1.2);
    addBox(bed, 2.5, 0.32, 3.4, 'WoodPlank', [0, 0.16, 0]);
    addBox(bed, 2.2, 0.33, 3.1, 'Ground', [0, 0.17, 0]);
    if (bx < 0) {
      for (let pz = -1.0; pz <= 1.0; pz += 0.9) {
        for (let px = -0.6; px <= 0.6; px += 0.6) {
          const ginseng = new THREE.Group();
          ginseng.position.set(px, 0.34, pz);
          addCone(ginseng, 0.16, 0.24, 4, 'HerbGreen', [0, 0.12, 0]);
          addCyl(ginseng, 0.05, 0.04, 0.08, 4, 'HerbBerry', [0, 0.28, 0]);
          bed.add(ginseng);
        }
      }
    } else {
      for (let pz = -1.0; pz <= 1.0; pz += 0.9) {
        for (let px = -0.6; px <= 0.6; px += 0.6) {
          const herb = new THREE.Group();
          herb.position.set(px, 0.34, pz);
          addCone(herb, 0.16, 0.22, 4, 'HerbGreen', [0, 0.1, 0]);
          addCone(herb, 0.08, 0.14, 4, 'HerbFlower', [0, 0.24, 0]);
          bed.add(herb);
        }
      }
    }
    group.add(bed);
  }
  // 晾药架与石臼
  const rack = new THREE.Group();
  rack.position.set(0, 0.1, -2.2);
  for (const [rx, rz] of [[-1.3, -0.4], [1.3, -0.4], [-1.3, 0.4], [1.3, 0.4]]) {
    addCyl(rack, 0.05, 0.05, 1.4, 4, 'WoodPillar', [rx, 0.7, rz]);
  }
  addBox(rack, 2.6, 0.06, 0.06, 'WoodPlank', [0, 0.6, -0.4]);
  addBox(rack, 2.6, 0.06, 0.06, 'WoodPlank', [0, 0.6, 0.4]);
  addBox(rack, 2.6, 0.06, 0.06, 'WoodPlank', [0, 1.2, -0.4]);
  addBox(rack, 2.6, 0.06, 0.06, 'WoodPlank', [0, 1.2, 0.4]);
  addCyl(rack, 0.55, 0.55, 0.05, 8, 'Bamboo', [-0.65, 1.26, 0]);
  addCyl(rack, 0.48, 0.48, 0.02, 6, 'HerbBerry', [-0.65, 1.29, 0]);
  addCyl(rack, 0.55, 0.55, 0.05, 8, 'Bamboo', [0.65, 1.26, 0]);
  addCyl(rack, 0.48, 0.48, 0.02, 6, 'HerbGreen', [0.65, 1.29, 0]);
  group.add(rack);
  addCyl(group, 0.35, 0.38, 0.45, 6, 'WoodDark', [-2.8, 0.32, -1.2]);
  addCyl(group, 0.22, 0.18, 0.3, 6, 'StoneDark', [-2.8, 0.68, -1.2]);

  addStandaloneFence(group);
  return group;
}

function buildYardGarden() {
  const group = createBaseYardGroup('house_1001_yard_1_garden');
  // 鹅卵石花池
  const bed = new THREE.Group();
  bed.position.set(-1.4, 0.1, 1.2);
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI * 2) / 8;
    addCyl(bed, 0.2, 0.22, 0.25, 5, 'Stone', [Math.cos(ang) * 1.5, 0.12, Math.sin(ang) * 1.3]);
  }
  addCyl(bed, 1.35, 1.4, 0.2, 8, 'Ground', [0, 0.1, 0]);
  for (let f = 0; f < 5; f++) {
    const ang = (f * Math.PI * 2) / 5 + 0.3;
    addCone(bed, 0.16, 0.35, 4, 'FlowerYellow', [Math.cos(ang) * 0.7, 0.35, Math.sin(ang) * 0.6]);
  }
  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI * 2) / 4;
    addCone(bed, 0.15, 0.38, 4, 'FlowerRed', [Math.cos(ang) * 0.35, 0.4, Math.sin(ang) * 0.3]);
  }
  group.add(bed);
  // 假山石与石茶桌
  const rock = new THREE.Group();
  rock.position.set(-1.8, 0.1, -1.8);
  addCyl(rock, 0.4, 0.65, 1.1, 5, 'StoneDark', [0, 0.55, 0], [0.1, 0.2, -0.15]);
  addCone(rock, 0.35, 0.6, 4, 'Stone', [0, 1.3, 0], [-0.1, 0, 0.1]);
  group.add(rock);
  const seatGroup = new THREE.Group();
  seatGroup.position.set(1.6, 0.1, -1.2);
  addCyl(seatGroup, 0.6, 0.55, 0.48, 7, 'Stone', [0, 0.24, 0]);
  addCyl(seatGroup, 0.26, 0.24, 0.32, 6, 'Stone', [-0.9, 0.16, 0]);
  addCyl(seatGroup, 0.26, 0.24, 0.32, 6, 'Stone', [0.9, 0.16, 0]);
  group.add(seatGroup);
  // 翠竹（固定种子，保证可复现）
  const bamboo = new THREE.Group();
  bamboo.position.set(2.8, 0.1, 2.5);
  const rand = makeSeededRandom(34555);
  for (const [zx, zz] of [[-0.3, -0.2], [0.3, 0.1], [0, -0.4], [0.2, -0.2]]) {
    const bh = 2.4 + rand() * 0.6;
    addCyl(bamboo, 0.05, 0.06, bh, 5, 'Bamboo', [zx, bh / 2, zz]);
    addCone(bamboo, 0.35, 0.5, 4, 'Grass', [zx, bh + 0.1, zz]);
  }
  group.add(bamboo);

  addStandaloneFence(group);
  return group;
}

function buildYardDoghouse() {
  const group = createBaseYardGroup('house_1001_yard_1_doghouse');
  // 小狗屋
  const kennel = new THREE.Group();
  kennel.position.set(-1.8, 0.1, -1.8);
  addBox(kennel, 1.5, 0.1, 1.5, 'WoodDark', [0, 0.05, 0]);
  addBox(kennel, 1.4, 0.9, 1.4, 'WoodPlank', [0, 0.55, 0]);
  addBox(kennel, 0.45, 0.55, 0.08, 'WoodDark', [0, 0.4, 0.71]);
  addBox(kennel, 1.7, 0.18, 1.7, 'ThatchMain', [0, 1.15, 0], [0.35, 0, 0]);
  addBox(kennel, 1.7, 0.18, 1.7, 'ThatchMain', [0, 1.15, 0], [-0.35, 0, 0]);
  addBox(kennel, 1.8, 0.15, 0.3, 'ThatchRidge', [0, 1.42, 0]);
  group.add(kennel);
  // 食盆骨头与草垫
  addBox(group, 0.8, 0.04, 0.65, 'StrawBed', [-1.8, 0.12, -0.6]);
  addCyl(group, 0.22, 0.16, 0.14, 6, 'WoodPlank', [-0.7, 0.17, -0.8]);
  const bone = new THREE.Group();
  bone.position.set(-0.7, 0.25, -0.8);
  addCyl(bone, 0.03, 0.03, 0.22, 4, 'DogBone', [0, 0, 0], [0, 0, Math.PI / 2]);
  addCyl(bone, 0.045, 0.045, 0.06, 4, 'DogBone', [-0.1, 0, 0]);
  addCyl(bone, 0.045, 0.045, 0.06, 4, 'DogBone', [0.1, 0, 0]);
  group.add(bone);

  addStandaloneFence(group);
  return group;
}

// 5. 四种门单元 (尺寸严格 2.2宽 × 2.2

function buildDoorWicker() {
  const group = new THREE.Group();
  group.name = 'house_1001_door_1_wicker';
  const postH = 2.2;
  // 左右立柱 (轴心位于 X: ±1.0)
  addCyl(group, 0.10, 0.12, postH, 5, 'WoodPillar', [-1.0, postH / 2, 0]);
  addCyl(group, 0.10, 0.12, postH, 5, 'WoodPillar', [1.0, postH / 2, 0]);
  addCyl(group, 0.08, 0.09, 2.2, 5, 'WoodPillar', [0, postH - 0.05, 0], [0, 0, Math.PI / 2]); // 门楣横木

  // 对开编织柴门
  for (const dir of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(dir * 0.46, 0, 0);
    addBox(leaf, 0.84, 0.06, 0.06, 'Bamboo', [0, 0.25, 0]);
    addBox(leaf, 0.84, 0.06, 0.06, 'Bamboo', [0, 1.75, 0]);
    addBox(leaf, 0.06, 1.50, 0.06, 'Bamboo', [dir * 0.38, 1.0, 0]);
    addBox(leaf, 0.06, 1.50, 0.06, 'Bamboo', [-dir * 0.38, 1.0, 0]);
    // 细柴条交织
    for (let x = -0.3; x <= 0.3; x += 0.15) {
      addCyl(leaf, 0.02, 0.02, 1.5, 3, 'WoodDark', [x, 1.0, 0]);
    }
    for (let y = 0.55; y <= 1.45; y += 0.30) {
      addCyl(leaf, 0.02, 0.02, 0.78, 3, 'Bamboo', [0, y, 0], [0, 0, Math.PI / 2]);
    }
    group.add(leaf);
  }
  return group;
}

function buildDoorWooden() {
  const group = new THREE.Group();
  group.name = 'house_1001_door_1_wooden';
  const postH = 2.2;
  // 门套
  addBox(group, 0.14, postH, 0.20, 'WoodDark', [-1.03, postH / 2, 0]);
  addBox(group, 0.14, postH, 0.20, 'WoodDark', [1.03, postH / 2, 0]);
  addBox(group, 2.20, 0.14, 0.22, 'WoodDark', [0, postH - 0.07, 0]);
  addBox(group, 2.20, 0.10, 0.22, 'WoodDark', [0, 0.05, 0]);

  // 后方深色止口背板 (密闭防漏风)
  addBox(group, 1.98, 2.00, 0.04, 'InteriorVoid', [0, 1.08, -0.06]);

  // 双扇木门 (零间隙密闭)
  for (const dir of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(dir * 0.48, 1.08, 0.01);
    addBox(leaf, 0.98, 1.98, 0.06, 'WoodPlank');
    addBox(leaf, 0.96, 0.08, 0.03, 'WoodDark', [0, 0.45, 0.035]);
    addBox(leaf, 0.96, 0.08, 0.03, 'WoodDark', [0, -0.45, 0.035]);
    // 门环
    addCyl(leaf, 0.045, 0.045, 0.02, 6, 'IronMetal', [-dir * 0.24, 0, 0.05], [Math.PI / 2, 0, 0]);
    group.add(leaf);
  }

  // 中缝盖缝压条
  addBox(group, 0.08, 1.98, 0.03, 'WoodDark', [0, 1.08, 0.045]);

  return group;
}

function buildDoorBolted() {
  const group = buildDoorWooden();
  group.name = 'house_1001_door_1_bolted';
  // 内侧门闩 (Z = -0.06)
  const bolt = new THREE.Group();
  bolt.position.set(0, 1.05, -0.06);
  addBox(bolt, 1.75, 0.14, 0.08, 'WoodDark', [0, 0, 0]);
  addBox(bolt, 0.12, 0.18, 0.12, 'WoodDark', [-0.65, 0, 0]);
  addBox(bolt, 0.12, 0.18, 0.12, 'WoodDark', [0.65, 0, 0]);
  addBox(bolt, 0.12, 0.18, 0.12, 'WoodDark', [-0.18, 0, 0]);
  addBox(bolt, 0.12, 0.18, 0.12, 'WoodDark', [0.18, 0, 0]);
  group.add(bolt);
  return group;
}

function buildDoorCurtained() {
  const group = buildDoorBolted();
  group.name = 'house_1001_door_1_curtained';
  // 外悬布帘
  const curtain = new THREE.Group();
  curtain.position.set(0, 2.05, 0.10);
  addCyl(curtain, 0.025, 0.025, 1.95, 5, 'Bamboo', [0, 0, 0], [0, 0, Math.PI / 2]);
  for (const dir of [-1, 1]) {
    const flap = new THREE.Group();
    flap.position.set(dir * 0.44, -0.85, 0);
    addBox(flap, 0.84, 1.65, 0.02, 'CurtainCloth');
    addBox(flap, 0.84, 0.05, 0.03, 'WoodDark', [0, -0.80, 0.01]);
    curtain.add(flap);
  }
  group.add(curtain);
  return group;
}

// 6. 核心组装管线：连续接续屋顶 + 智能合并庭院

function createMergedPerimeterFence(yardSlots, gaps = []) {
  const group = new THREE.Group();
  group.name = 'merged_perimeter_fences';

  const fMat = 'WoodPlank';
  const fenceH = 0.95;

  function addFenceSegment(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    const isZAxis = Math.abs(x1 - x2) < 0.01;

    if (isZAxis) {
      addBox(group, 0.08, 0.08, len, fMat, [midX, 0.65, midZ]);
      addBox(group, 0.08, 0.08, len, fMat, [midX, 0.32, midZ]);
      for (let z = Math.min(z1, z2) + 0.3; z <= Math.max(z1, z2) - 0.2; z += 1.2) {
        addCyl(group, 0.06, 0.06, fenceH, 5, 'WoodPillar', [midX, 0.48, z]);
      }
    } else {
      addBox(group, len, 0.08, 0.08, fMat, [midX, 0.65, midZ]);
      addBox(group, len, 0.08, 0.08, fMat, [midX, 0.32, midZ]);
      for (let x = Math.min(x1, x2) + 0.3; x <= Math.max(x1, x2) - 0.2; x += 1.2) {
        addCyl(group, 0.06, 0.06, fenceH, 5, 'WoodPillar', [x, 0.48, midZ]);
      }
    }
  }

  const segments = buildYardWallSegments(yardSlots, gaps);
  for (const seg of segments) {
    if (seg.s[0] > seg.s[1]) {
      addFenceSegment(seg.p[0] - seg.s[0] / 2 + 0.1, seg.p[2], seg.p[0] + seg.s[0] / 2 - 0.1, seg.p[2]);
    } else {
      addFenceSegment(seg.p[0], seg.p[2] - seg.s[1] / 2 + 0.1, seg.p[0], seg.p[2] + seg.s[1] / 2 - 0.1);
    }
  }

  return group;
}

function createLShapedThatchRoof(missingSlot = 'BR') {
  const root = new THREE.Group();
  root.name = 'l_shaped_thatch_roof';

  const baseH = 2.66;
  const peakH = 4.25;
  const eavesH = 2.76;

  const sub = new THREE.Group();

  // 0. 底层厚茅草出檐垫圈 (Layered Eav
  addBox(sub, 16.4, 0.33, 8.4, 'ThatchMain', [0, baseH + 0.165, -4.0]);
  addBox(sub, 8.4, 0.33, 8.0, 'ThatchMain', [-4.0, baseH + 0.165, 4.2]);

  // 1. 底层木椽垫圈
  addBox(sub, 16.4, 0.16, 0.5, 'WoodDark', [0, baseH + 0.08, -8.0]);
  addBox(sub, 8.4, 0.16, 0.4, 'WoodDark', [4.0, baseH + 0.08, 0.2]);
  addBox(sub, 0.5, 0.16, 16.4, 'WoodDark', [-8.0, baseH + 0.08, 0]);
  addBox(sub, 0.4, 0.16, 8.4, 'WoodDark', [0.2, baseH + 0.08, 4.0]);

  // 2. 正脊
  addBox(sub, 12.2, 0.32, 0.75, 'ThatchRidge', [2.1, peakH, -4.0]);
  addBox(sub, 0.75, 0.32, 12.2, 'ThatchRidge', [-4.0, peakH, 2.1]);
  addBox(sub, 0.95, 0.36, 0.95, 'ThatchRidge', [-4.0, peakH + 0.02, -4.0]);
  addCyl(sub, 0.04, 0.04, 1.1, 4, 'WoodDark', [-4.0, peakH + 0.14, -4.0], [0.35, 0, -0.35]);

  // 压草木架
  const pinStep = 1.35;
  for (let x = -2.0; x <= 7.4; x += pinStep) {
    addCyl(sub, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, -4.22], [0.5, 0, 0]);
    addCyl(sub, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, -3.78], [-0.5, 0, 0]);
  }
  for (let z = -2.0; z <= 7.4; z += pinStep) {
    addCyl(sub, 0.035, 0.035, 0.9, 4, 'WoodDark', [-4.22, peakH + 0.1, z], [0, 0, -0.5]);
    addCyl(sub, 0.035, 0.035, 0.9, 4, 'WoodDark', [-3.78, peakH + 0.1, z], [0, 0, 0.5]);
  }

  // 3. 转角外斜脊与内天沟
  const distHorizOut = Math.hypot(-8.2 - (-4.0), -8.2 - (-4.0));
  const dist3DOut = Math.hypot(distHorizOut, peakH - eavesH);
  const hip = addBox(sub, 0.50, 0.26, dist3DOut, 'ThatchRidge', [(-4.0 - 8.2) / 2, (peakH + eavesH) / 2 + 0.06, (-4.0 - 8.2) / 2]);
  hip.lookAt(-8.2, eavesH, -8.2);

  const distHorizIn = Math.hypot(0.2 - (-4.0), 0.2 - (-4.0));
  const dist3DIn = Math.hypot(distHorizIn, peakH - eavesH);
  const valley = addBox(sub, 0.40, 0.18, dist3DIn, 'ThatchRidge', [(-4.0 + 0.2) / 2, (peakH + eavesH) / 2 - 0.02, (-4.0 + 0.2) / 2]);
  valley.lookAt(0.2, eavesH, 0.2);

  // 4. 梯形茅草收分阶梯（每层实体铺设，与 1房、2
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(baseH + 0.18, peakH - 0.22, t);
    const dOut = THREE.MathUtils.lerp(4.2, 0.45, t);
    const yTop = curY + 0.16;
    const yBot = curY - 0.16;

    // 北翼整体收分实体层 (从正脊 Z=-4 沿 45°
    addTrapezoidPrism(
      sub,
      [-4.0 - dOut, -4.0 - dOut],
      [8.2, -4.0 - dOut],
      [8.2, -4.0 + dOut],
      [-4.0 + dOut, -4.0 + dOut],
      yBot, yTop, 'ThatchMain'
    );

    // 西翼整体收分实体层 (从正脊 X=-4 沿 45°
    addTrapezoidPrism(
      sub,
      [-4.0 - dOut, -4.0 - dOut],
      [-4.0 - dOut, 8.2],
      [-4.0 + dOut, 8.2],
      [-4.0 + dOut, -4.0 + dOut],
      yBot, yTop, 'ThatchMain'
    );
  }

  // 5. 封堵两端悬山山墙三角形与出檐（彻底杜绝漏风）
  // 东端山墙 (X = 7.4, 进深 Z: -7.4
  addBox(sub, 0.32, 0.20, 6.8, 'WallEarth', [7.4, 2.66, -4.0]);
  addBox(sub, 0.32, 0.39, 6.8 * 0.82, 'WallEarth', [7.4, 2.955, -4.0]);
  addBox(sub, 0.32, 0.40, 6.8 * 0.54, 'WallEarth', [7.4, 3.35, -4.0]);
  addBox(sub, 0.32, 0.40, 6.8 * 0.28, 'WallEarth', [7.4, 3.75, -4.0]);
  addBox(sub, 0.32, 0.25, 0.8, 'WallEarth', [7.4, 4.075, -4.0]);

  // 南端山墙 (Z = 7.4, 跨度 X: -7.4
  addBox(sub, 6.8, 0.20, 0.32, 'WallEarth', [-4.0, 2.66, 7.4]);
  addBox(sub, 6.8 * 0.82, 0.39, 0.32, 'WallEarth', [-4.0, 2.955, 7.4]);
  addBox(sub, 6.8 * 0.54, 0.40, 0.32, 'WallEarth', [-4.0, 3.35, 7.4]);
  addBox(sub, 6.8 * 0.28, 0.40, 0.32, 'WallEarth', [-4.0, 3.75, 7.4]);
  addBox(sub, 0.8, 0.25, 0.32, 'WallEarth', [-4.0, 4.075, 7.4]);

  // 四侧出檐底部与额枋上部缝隙封板 (Y: 2.56
  addBox(sub, 14.8, 0.20, 0.32, 'WallEarth', [0, 2.66, -7.4]);
  addBox(sub, 0.32, 0.20, 14.8, 'WallEarth', [-7.4, 2.66, 0]);
  addBox(sub, 8.0, 0.20, 0.32, 'WallEarth', [3.4, 2.66, -0.6]);
  addBox(sub, 0.32, 0.20, 8.0, 'WallEarth', [-0.6, 2.66, 3.4]);

  const rotMap = { BR: 0, BL: -Math.PI / 2, TL: Math.PI, TR: Math.PI / 2 };
  sub.rotation.y = rotMap[missingSlot] || 0;

  root.add(sub);
  return root;
}

function createQuadMiteredThatchRoof() {
  const roof = new THREE.Group();
  roof.name = 'quad_mitered_thatch_roof';

  const baseH = 2.66;
  const peakH = 4.25;
  const eavesH = 2.76;
  const innerEavesH = 2.92;

  // 0. 底层厚茅草出檐垫圈 (Layered Eav
  addBox(roof, 16.4, 0.33, 7.2, 'ThatchMain', [0, baseH + 0.165, -4.6]);
  addBox(roof, 16.4, 0.33, 7.2, 'ThatchMain', [0, baseH + 0.165, 4.6]);
  addBox(roof, 7.2, 0.33, 2.0, 'ThatchMain', [-4.6, baseH + 0.165, 0]);
  addBox(roof, 7.2, 0.33, 2.0, 'ThatchMain', [4.6, baseH + 0.165, 0]);

  // 1. 底层木椽垫圈
  addBox(roof, 16.4, 0.16, 0.5, 'WoodDark', [0, baseH + 0.08, -8.0]);
  addBox(roof, 16.4, 0.16, 0.5, 'WoodDark', [0, baseH + 0.08, 8.0]);
  addBox(roof, 0.5, 0.16, 15.4, 'WoodDark', [-8.0, baseH + 0.08, 0]);
  addBox(roof, 0.5, 0.16, 15.4, 'WoodDark', [8.0, baseH + 0.08, 0]);

  addBox(roof, 2.4, 0.16, 0.3, 'WoodDark', [0, baseH + 0.08, -1.0]);
  addBox(roof, 2.4, 0.16, 0.3, 'WoodDark', [0, baseH + 0.08, 1.0]);
  addBox(roof, 0.3, 0.16, 1.8, 'WoodDark', [-1.0, baseH + 0.08, 0]);
  addBox(roof, 0.3, 0.16, 1.8, 'WoodDark', [1.0, baseH + 0.08, 0]);

  // 2. 闭合回字形正脊 (四角无缝闭合)
  addBox(roof, 8.0, 0.32, 0.75, 'ThatchRidge', [0, peakH, -4.0]);
  addBox(roof, 8.0, 0.32, 0.75, 'ThatchRidge', [0, peakH, 4.0]);
  addBox(roof, 0.75, 0.32, 7.25, 'ThatchRidge', [-4.0, peakH, 0]);
  addBox(roof, 0.75, 0.32, 7.25, 'ThatchRidge', [4.0, peakH, 0]);

  // 四角相交宝顶块与防风交叉木架
  const cornerCoords = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
  for (const [cx, cz] of cornerCoords) {
    addBox(roof, 0.95, 0.36, 0.95, 'ThatchRidge', [cx, peakH + 0.02, cz]);
    addCyl(roof, 0.04, 0.04, 1.1, 4, 'WoodDark', [cx, peakH + 0.14, cz], [0.35, 0, -0.35]);
  }

  // 四条正脊的防风压草木架 (Ridge Pins)
  const pinStep = 1.35;
  for (let x = -2.7; x <= 2.7; x += pinStep) {
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, -4.22], [0.5, 0, 0]);
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, -3.78], [-0.5, 0, 0]);
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, 3.78], [0.5, 0, 0]);
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [x, peakH + 0.1, 4.22], [-0.5, 0, 0]);
  }
  for (let z = -2.7; z <= 2.7; z += pinStep) {
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [-4.22, peakH + 0.1, z], [0, 0, -0.5]);
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [-3.78, peakH + 0.1, z], [0, 0, 0.5]);
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [3.78, peakH + 0.1, z], [0, 0, -0.5]);
    addCyl(roof, 0.035, 0.035, 0.9, 4, 'WoodDark', [4.22, peakH + 0.1, z], [0, 0, 0.5]);
  }

  // 3. 四角 45° 外斜脊与内天沟
  const outerCorners = [
    { start: [-4, peakH, -4], end: [-8.2, eavesH, -8.2] },
    { start: [4, peakH, -4], end: [8.2, eavesH, -8.2] },
    { start: [4, peakH, 4], end: [8.2, eavesH, 8.2] },
    { start: [-4, peakH, 4], end: [-8.2, eavesH, 8.2] },
  ];
  for (const c of outerCorners) {
    const [sx, sy, sz] = c.start;
    const [ex, ey, ez] = c.end;
    const distHoriz = Math.hypot(ex - sx, ez - sz);
    const dist3D = Math.hypot(distHoriz, sy - ey);
    const hip = addBox(roof, 0.50, 0.26, dist3D, 'ThatchRidge', [(sx + ex) / 2, (sy + ey) / 2 + 0.06, (sz + ez) / 2]);
    hip.lookAt(ex, ey, ez);
  }

  const innerCorners = [
    { start: [-4, peakH, -4], end: [-1.0, innerEavesH, -1.0] },
    { start: [4, peakH, -4], end: [1.0, innerEavesH, -1.0] },
    { start: [4, peakH, 4], end: [1.0, innerEavesH, 1.0] },
    { start: [-4, peakH, 4], end: [-1.0, innerEavesH, 1.0] },
  ];
  for (const c of innerCorners) {
    const [sx, sy, sz] = c.start;
    const [ex, ey, ez] = c.end;
    const distHoriz = Math.hypot(ex - sx, ez - sz);
    const dist3D = Math.hypot(distHoriz, sy - ey);
    const valley = addBox(roof, 0.40, 0.18, dist3D, 'ThatchRidge', [(sx + ex) / 2, (sy + ey) / 2 - 0.02, (sz + ez) / 2]);
    valley.lookAt(ex, ey, ez);
  }

  // 4. 四面梯形茅草阶梯收分（每层实体铺设，与 1房
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(baseH + 0.18, peakH - 0.22, t);
    const dOut = THREE.MathUtils.lerp(4.2, 0.45, t);
    const yTop = curY + 0.16;
    const yBot = curY - 0.16;

    // 北外坡
    addTrapezoidPrism(
      roof,
      [-4.0 - dOut, -4.0 - dOut],
      [4.0 + dOut, -4.0 - dOut],
      [4.0, -4.0],
      [-4.0, -4.0],
      yBot, yTop, 'ThatchMain'
    );
    // 南外坡
    addTrapezoidPrism(
      roof,
      [4.0 + dOut, 4.0 + dOut],
      [-4.0 - dOut, 4.0 + dOut],
      [-4.0, 4.0],
      [4.0, 4.0],
      yBot, yTop, 'ThatchMain'
    );
    // 东外坡
    addTrapezoidPrism(
      roof,
      [4.0 + dOut, -4.0 - dOut],
      [4.0 + dOut, 4.0 + dOut],
      [4.0, 4.0],
      [4.0, -4.0],
      yBot, yTop, 'ThatchMain'
    );
    // 西外坡
    addTrapezoidPrism(
      roof,
      [-4.0 - dOut, 4.0 + dOut],
      [-4.0 - dOut, -4.0 - dOut],
      [-4.0, -4.0],
      [-4.0, 4.0],
      yBot, yTop, 'ThatchMain'
    );
  }

  // 5. 内天井四面梯形茅草阶梯收分
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curY = THREE.MathUtils.lerp(baseH + 0.26, peakH - 0.22, t);
    const dIn = THREE.MathUtils.lerp(3.0, 0.45, t);
    const yTop = curY + 0.16;
    const yBot = curY - 0.16;

    // 北内坡
    addTrapezoidPrism(
      roof,
      [-4.0, -4.0],
      [4.0, -4.0],
      [4.0 - dIn, -4.0 + dIn],
      [-4.0 + dIn, -4.0 + dIn],
      yBot, yTop, 'ThatchMain'
    );
    // 南内坡
    addTrapezoidPrism(
      roof,
      [4.0, 4.0],
      [-4.0, 4.0],
      [-4.0 + dIn, 4.0 - dIn],
      [4.0 - dIn, 4.0 - dIn],
      yBot, yTop, 'ThatchMain'
    );
    // 东内坡
    addTrapezoidPrism(
      roof,
      [4.0, -4.0],
      [4.0, 4.0],
      [4.0 - dIn, 4.0 - dIn],
      [4.0 - dIn, -4.0 + dIn],
      yBot, yTop, 'ThatchMain'
    );
    // 西内坡
    addTrapezoidPrism(
      roof,
      [-4.0, 4.0],
      [-4.0, -4.0],
      [-4.0 + dIn, -4.0 + dIn],
      [-4.0 + dIn, 4.0 - dIn],
      yBot, yTop, 'ThatchMain'
    );
  }

  // 6. 封堵四面外檐与内天井檐口缝隙（杜绝漏风）
  addBox(roof, 14.8, 0.20, 0.32, 'WallEarth', [0, 2.66, -7.4]);
  addBox(roof, 14.8, 0.20, 0.32, 'WallEarth', [0, 2.66, 7.4]);
  addBox(roof, 0.32, 0.20, 14.8, 'WallEarth', [-7.4, 2.66, 0]);
  addBox(roof, 0.32, 0.20, 14.8, 'WallEarth', [7.4, 2.66, 0]);

  addBox(roof, 1.2, 0.20, 0.32, 'WallEarth', [0, 2.66, -0.6]);
  addBox(roof, 1.2, 0.20, 0.32, 'WallEarth', [0, 2.66, 0.6]);
  addBox(roof, 0.32, 0.20, 1.2, 'WallEarth', [-0.6, 2.66, 0]);
  addBox(roof, 0.32, 0.20, 1.2, 'WallEarth', [0.6, 2.66, 0]);

  return roof;
}

function createConnectedCompoundRoof(roomSlots) {
  const roofGroup = new THREE.Group();
  roofGroup.name = 'connected_compound_roof';

  const roomSet = new Set(roomSlots);

  // 1 房：单格独立大坡顶
  if (roomSlots.length === 1) {
    const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };
    const [cx, cz] = coords[roomSlots[0]];
    roofGroup.add(createRectangularThatchRoof(cx, cz, 8.4, 8.4, 5.2, 'X'));
    return roofGroup;
  }

  // 2 房正交：
  if (roomSlots.length === 2) {
    if (roomSet.has('TL') && roomSet.has('TR')) {
      roofGroup.add(createRectangularThatchRoof(0, -4, 16.4, 8.4, 13.2, 'X'));
    } else if (roomSet.has('BL') && roomSet.has('BR')) {
      roofGroup.add(createRectangularThatchRoof(0, 4, 16.4, 8.4, 13.2, 'X'));
    } else if (roomSet.has('TL') && roomSet.has('BL')) {
      roofGroup.add(createRectangularThatchRoof(-4, 0, 8.4, 16.4, 13.2, 'Z'));
    } else if (roomSet.has('TR') && roomSet.has('BR')) {
      roofGroup.add(createRectangularThatchRoof(4, 0, 8.4, 16.4, 13.2, 'Z'));
    }
    return roofGroup;
  }

  // 3 房 L 型：使用真实转角 L 型屋顶生成器
  if (roomSlots.length === 3) {
    const missingSlot = ['TL', 'TR', 'BL', 'BR'].find(s => !roomSet.has(s));
    roofGroup.add(createLShapedThatchRoof(missingSlot));
    return roofGroup;
  }

  // 4 房合院：闭合回字形转折连续大坡顶 (四角 45
  if (roomSlots.length === 4) {
    roofGroup.add(createQuadMiteredThatchRoof());
    return roofGroup;
  }

  return roofGroup;
}

function createCompoundRoomBridges(roomSlots, addBoxFn = addBox, addCylFn = addCyl) {
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'connecting_room_walls';
  const roomSet = new Set(roomSlots);

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2; // 1.28
  const beamY = 2.46;

  // 1. 水平连接：TL 与 TR 均为房
  if (roomSet.has('TL') && roomSet.has('TR')) {
    // 基座连通 [0, 0.125, -4]，宽 1.0
    addBoxFn(bridgeGroup, 1.0, 0.15, 7.2, 'WallBase', [0, 0.125, -4]);
    // 北侧外墙封闭接续 (宽 1.00，两端与房间额枋零
    addBoxFn(bridgeGroup, 1.00, wallH, 0.32, 'WallEarth', [0, wallY, -7.4]);
    addBoxFn(bridgeGroup, 1.00, 0.20, 0.24, 'WoodPillar', [0, beamY, -7.4]);
    // 南侧外墙封闭接续 (若南侧不连通为合院房间，即 B
    if (!roomSet.has('BL') || !roomSet.has('BR')) {
      addBoxFn(bridgeGroup, 1.00, wallH, 0.32, 'WallEarth', [0, wallY, -0.6]);
      addBoxFn(bridgeGroup, 1.00, 0.20, 0.24, 'WoodPillar', [0, beamY, -0.6]);
    }
    // 室内大跨穿枋大梁 (净跨 6.56，精准顶入两端大
    addBoxFn(bridgeGroup, 0.20, 0.20, 6.56, 'WoodPillar', [0, beamY, -4]);
  }

  // 2. 水平连接：BL 与 BR 均为房
  if (roomSet.has('BL') && roomSet.has('BR')) {
    // 基座连通 [0, 0.125, 4]
    addBoxFn(bridgeGroup, 1.0, 0.15, 7.2, 'WallBase', [0, 0.125, 4]);
    // 南侧外墙封闭接续
    addBoxFn(bridgeGroup, 1.00, wallH, 0.32, 'WallEarth', [0, wallY, 7.4]);
    addBoxFn(bridgeGroup, 1.00, 0.20, 0.24, 'WoodPillar', [0, beamY, 7.4]);
    // 北侧外墙封闭接续 (若北侧不全为房)
    if (!roomSet.has('TL') || !roomSet.has('TR')) {
      addBoxFn(bridgeGroup, 1.00, wallH, 0.32, 'WallEarth', [0, wallY, 0.6]);
      addBoxFn(bridgeGroup, 1.00, 0.20, 0.24, 'WoodPillar', [0, beamY, 0.6]);
    }
    // 室内大跨穿枋大梁
    addBoxFn(bridgeGroup, 0.20, 0.20, 6.56, 'WoodPillar', [0, beamY, 4]);
  }

  // 3. 垂直连接：TL 与 BL 均为房
  if (roomSet.has('TL') && roomSet.has('BL')) {
    // 基座连通 [-4, 0.125, 0]
    addBoxFn(bridgeGroup, 7.2, 0.15, 1.0, 'WallBase', [-4, 0.125, 0]);
    // 西侧外墙封闭接续 (长 1.44，顶接两端大梁，零
    addBoxFn(bridgeGroup, 0.32, wallH, 1.44, 'WallEarth', [-7.4, wallY, 0]);
    addBoxFn(bridgeGroup, 0.24, 0.20, 1.44, 'WoodPillar', [-7.4, beamY, 0]);
    // 东侧外墙封闭接续 (若东侧不全为房)
    if (!roomSet.has('TR') || !roomSet.has('BR')) {
      addBoxFn(bridgeGroup, 0.32, wallH, 1.44, 'WallEarth', [-0.6, wallY, 0]);
      addBoxFn(bridgeGroup, 0.24, 0.20, 1.44, 'WoodPillar', [-0.6, beamY, 0]);
    }
    // 室内大跨穿枋大梁
    addBoxFn(bridgeGroup, 6.56, 0.20, 0.20, 'WoodPillar', [-4, beamY, 0]);
  }

  // 4. 垂直连接：TR 与 BR 均为房
  if (roomSet.has('TR') && roomSet.has('BR')) {
    // 基座连通 [4, 0.125, 0]
    addBoxFn(bridgeGroup, 7.2, 0.15, 1.0, 'WallBase', [4, 0.125, 0]);
    // 东侧外墙封闭接续
    addBoxFn(bridgeGroup, 0.32, wallH, 1.44, 'WallEarth', [7.4, wallY, 0]);
    addBoxFn(bridgeGroup, 0.24, 0.20, 1.44, 'WoodPillar', [7.4, beamY, 0]);
    // 西侧外墙封闭接续 (若西侧不全为房)
    if (!roomSet.has('TL') || !roomSet.has('BL')) {
      addBoxFn(bridgeGroup, 0.32, wallH, 1.44, 'WallEarth', [0.6, wallY, 0]);
      addBoxFn(bridgeGroup, 0.24, 0.20, 1.44, 'WoodPillar', [0.6, beamY, 0]);
    }
    // 室内大跨穿枋大梁
    addBoxFn(bridgeGroup, 6.56, 0.20, 0.20, 'WoodPillar', [4, beamY, 0]);
  }

  // 5. 四房合院中心基座平接
  if (roomSlots.length === 4) {
    addBoxFn(bridgeGroup, 1.0, 0.15, 1.0, 'WallBase', [0, 0.125, 0]);
  }

  return bridgeGroup;
}

function assembleSmartFarmhouse(config, rawRegistry) {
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
  const roomClones = new Map();

  for (const [slot, unitId] of Object.entries(config.slots)) {
    const isRoom = unitId.includes('_room_') || unitId.startsWith('room_');
    if (isRoom) roomSlots.push(slot);
    else yardSlots.push(slot);
  }

  for (const [slot, unitId] of Object.entries(config.slots)) {
    const isRoom = unitId.includes('_room_') || unitId.startsWith('room_');
    const rawMesh = rawRegistry[unitId].mesh;
    const clone = rawMesh.clone(true);

    if (isRoom) {
      roomClones.set(slot, clone);
      // 1. 移除单体模型自带的独立屋顶，由连贯大屋顶统一
      const roofsToRemove = [];
      clone.traverse((child) => {
        if (child.name && (child.name === 'unit_roof' || child.name.startsWith('unit_roof'))) {
          roofsToRemove.push(child);
        }
      });
      roofsToRemove.forEach(r => r.removeFromParent?.() || r.parent?.remove(r) || clone.remove(r));

      // 2. 移除与相邻房单元接触的内侧阻隔墙，打通室内空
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
      // 院单元：移除自带的单体四方小围栏，由外围合并篱笆统
      const f = clone.getObjectByName('standalone_fence');
      if (f) (f.removeFromParent?.() || clone.remove(f));
    }

    clone.position.set(...positions[slot]);
    compound.add(clone);
  }

  const layout = resolveHouseLayout(config.slots);
  const plannedDoors = planHouseDoors(config.slots);
  const plannedBySlot = new Map();
  for (const d of plannedDoors) {
    if (!plannedBySlot.has(d.slot)) plannedBySlot.set(d.slot, []);
    plannedBySlot.get(d.slot).push(d);
  }

  const chosenDoorDef = rawRegistry[config.door];

  for (const [slot, clone] of roomClones.entries()) {
    const slotDoors = plannedBySlot.get(slot) || [];
    const activeWalls = new Set(slotDoors.map((d) => d.wall));
    const roomPlan = layout.rooms.find((r) => r.slot === slot);
    const mergedWalls = new Set(roomPlan?.mergedWalls || []);

    // 除了开门墙与合并墙以外的其余墙面，一律封闭为夯土墙
    for (const wallName of ['wall_south', 'wall_north', 'wall_east', 'wall_west']) {
      if (activeWalls.has(wallName) || mergedWalls.has(wallName)) continue;
      makeWallSolidWindow(clone, wallName);
    }

    // 安装规划的门
    for (const d of slotDoors) {
      setRoomCourtyardDoor(clone, d.wall);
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

  // 4. 生成并连接连续相接的房单元外墙、梁架、基座连
  if (roomSlots.length > 1) {
    const bridges = createCompoundRoomBridges(roomSlots);
    compound.add(bridges);
  }

  // 5. 添加平滑接续连续屋顶 (含 3 房真实 L
  const compoundRoof = createConnectedCompoundRoof(roomSlots);
  compound.add(compoundRoof);

  // 6. 添加智能合并院落外围篱笆 (单屋格局主门一侧
  if (yardSlots.length > 0) {
    const mergedFences = createMergedPerimeterFence(yardSlots, layout.yardWallGaps);
    compound.add(mergedFences);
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

// 7. 导出管线 (.glb + manifest.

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
    }
  });

  box.setFromObject(object);
  const size = new THREE.Vector3();
  box.getSize(size);

  return {
    vertices,
    triangles,
    bounds: {
      min: [parseFloat(box.min.x.toFixed(2)), parseFloat(box.min.y.toFixed(2)), parseFloat(box.min.z.toFixed(2))],
      max: [parseFloat(box.max.x.toFixed(2)), parseFloat(box.max.y.toFixed(2)), parseFloat(box.max.z.toFixed(2))],
      size: [parseFloat(size.x.toFixed(2)), parseFloat(size.y.toFixed(2)), parseFloat(size.z.toFixed(2))],
    },
  };
}

// 8. 主执行函数
// 10. 模型注册表与主执行流程
export function createRegistry() {
  return {
    house_1001_room_1_main: { mesh: buildRoomMain(), nameZh: '正房(主屋)', type: 'room', size: [8, 8], desc: '宽敞堂屋，四面出檐厚茅草顶，木棂方窗与向阳实木板门，零穿模绝不漏风' },
    house_1001_room_1_wing: { mesh: buildRoomWing(), nameZh: '厢房(侧卧)', type: 'room', size: [8, 8], desc: '起居侧房，正面设古代可撑开通风的竹木支撑窗（撑窗）与采光木格窗' },
    house_1001_room_1_kitchen: { mesh: buildRoomKitchen(), nameZh: '灶房(厨房)', type: 'room', size: [8, 8], desc: '外设高耸穿顶土烟囱、整齐劈柴垛与储水大陶缸' },
    house_1001_room_1_storage: { mesh: buildRoomStorage(), nameZh: '库房(杂物间)', type: 'room', size: [8, 8], desc: '防潮实墙高窗，外檐下吊挂金黄玉米串与红辣椒串' },
    house_1001_room_1_corridor: { mesh: buildRoomCorridor(), nameZh: '茶室(雅房)', type: 'room', size: [8, 8], desc: '古朴清雅封闭茶舍，四壁夯土、储茶大陶瓮、竹编晾茶架与悬挂茶幌' },
    house_1001_room_1_granary: { mesh: buildRoomGranary(), nameZh: '粮仓(砻谷房)', type: 'room', size: [8, 8], desc: '外设木制风谷车、高围圆席竹篾粮囤、扎口麻布粮袋与量谷木斗，檐下悬挂麦穗束' },
    house_1001_room_1_winery: { mesh: buildRoomWinery(), nameZh: '酒坊(糟坊)', type: 'room', size: [8, 8], desc: '外设挑杆竹竿长方酒旗、封泥红布老陶酒坛堆垛、压酒木榨槽与凉醅竹箅、门柱天然干酒葫芦' },
    house_1001_room_1_weaver: { mesh: buildRoomWeaver(), nameZh: '织坊(蚕室)', type: 'room', size: [8, 8], desc: '外设传统老木手摇纺车、挑竹架悬晾蓝印花布匹、木凳竹盘盛白蚕茧与插线轴木架' },
    house_1001_room_1_herbal: { mesh: buildRoomHerbal(), nameZh: '药庐(医堂)', type: 'room', size: [8, 8], desc: '门楣悬挂悬壶药招牌、檐下悬风干草药束、切药大铡刀长凳、青石捣药臼、西墙双层晾药竹筛架' },
    house_1001_room_1_workshop: { mesh: buildRoomWorkshop(), nameZh: '木坊(匠舍)', type: 'room', size: [8, 8], desc: '外设木工大案台带推刨/曲尺/墨斗/大木槌、立柱挂双人木框大拉锯、斜倚原木料与桩嵌铁斧' },

    house_1001_yard_1_wild: { mesh: buildYardWild(), nameZh: '荒院', type: 'yard', size: [8, 8], desc: '野草丛生，残破石碾、废旧老车轮、枯桩断木与倒伏破罐' },
    house_1001_yard_1_poultry: { mesh: buildYardPoultry(), nameZh: '禽类窝', type: 'yard', size: [8, 8], desc: '高脚竹木鸡舍带爬坡木道、长食槽、水钵、鸡栖架' },
    house_1001_yard_1_pigsty: { mesh: buildYardPigsty(), nameZh: '猪圈', type: 'yard', size: [8, 8], desc: '低矮粗石围栏、泥洼水坑、遮雨草棚、整木食槽与铁草叉（无生灵模型）' },
    house_1001_yard_1_cattleshed: { mesh: buildYardCattleshed(), nameZh: '牛棚', type: 'yard', size: [8, 8], desc: '四柱高大斜草棚、大型木料草架、青石水槽与拴牛桩' },
    house_1001_yard_1_veggie: { mesh: buildYardVeggie(), nameZh: '菜园', type: 'yard', size: [8, 8], desc: '高起田垄，大白菜、绿缨水萝卜、人字形豆角爬藤架与水桶' },
    house_1001_yard_1_herb: { mesh: buildYardHerb(), nameZh: '药草园', type: 'yard', size: [8, 8], desc: '木框畦圃，人参红果、紫草药花、双层晾药架与石药臼' },
    house_1001_yard_1_garden: { mesh: buildYardGarden(), nameZh: '花园', type: 'yard', size: [8, 8], desc: '卵石曲池，秋菊山花，青石假山立石，石桌圆凳与翠竹' },
    house_1001_yard_1_doghouse: { mesh: buildYardDoghouse(), nameZh: '狗舍', type: 'yard', size: [8, 8], desc: '小茅草顶木狗屋、草卧垫、小食盆带骨头与系绳木桩' },

    house_1001_door_1_wicker: { mesh: buildDoorWicker(), nameZh: '柴门', type: 'door', size: [2.2, 2.2, 0.2], desc: '粗木门框，细枝柴条编织门扇，门柱门套精准对齐' },
    house_1001_door_1_wooden: { mesh: buildDoorWooden(), nameZh: '木门', type: 'door', size: [2.2, 2.2, 0.2], desc: '厚实木板双开门扇，门楣门槛齐全，带铸铁门环，严密不漏风' },
    house_1001_door_1_bolted: { mesh: buildDoorBolted(), nameZh: '带门闩的木门', type: 'door', size: [2.2, 2.2, 0.2], desc: '木门内侧横贯粗重木制门闩与固定闩耳，结构分明' },
    house_1001_door_1_curtained: { mesh: buildDoorCurtained(), nameZh: '带门闩和门帘的木门', type: 'door', size: [2.2, 2.2, 0.2], desc: '带木门闩，外悬蓝印粗布门帘，垂褶遮蔽' },
  };
}

async function main() {
  console.log('=== 开始构建 16x16 古代农舍低模模型套件 (V2) ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }
  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_1001',
      name: '古代农舍 Low Poly 组合模型套件 (house_1001)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在导出单体单元 ---');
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

    console.log(`[OK] ${id.padEnd(16)} | ${def.nameZh.padEnd(10)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 4. 写入更新后的 manifest.json
  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已更新: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== 全部模型与文件已完美重构并导出！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
