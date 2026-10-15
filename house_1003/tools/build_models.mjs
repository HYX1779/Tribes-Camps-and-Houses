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
} from '../house1003_orientation.mjs';

console.log(`[house_1003] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质库定义 (古代干旱区/干旱泥砖泥砖黄沙岩
const MAT_DEFS = {
  SandGround: { color: 0xD4B886, roughness: 0.98, metalness: 0.01, desc: '沙漠细砂干土' },
  MudBrick: { color: 0xC49968, roughness: 0.94, metalness: 0.02, desc: '晒干泥坯/泥砖主墙' },
  MudBrickDark: { color: 0xA87D4E, roughness: 0.96, metalness: 0.02, desc: '深色阴面泥砖' },
  MudPlaster: { color: 0xD9B888, roughness: 0.92, metalness: 0.02, desc: '浅沙泥抹面墙体' },
  MudBase: { color: 0x9E7547, roughness: 0.95, metalness: 0.03, desc: '房屋泥砖夯土台基' },
  RoofClay: { color: 0xB88C5C, roughness: 0.93, metalness: 0.02, desc: '平顶夯土黏土层' },
  PalmWood: { color: 0x5C4028, roughness: 0.85, metalness: 0.08, desc: '棕榈原木梁柱/挑梁' },
  WoodWeathered: { color: 0x7E6144, roughness: 0.88, metalness: 0.06, desc: '沙漠风化老木/木梯' },
  WoodDark: { color: 0x422B18, roughness: 0.86, metalness: 0.10, desc: '老深木/门框横木' },
  ReedThatch: { color: 0xC8A86B, roughness: 0.92, metalness: 0.0, desc: '芦苇/椰枣叶遮阳编织席' },
  LinenWhite: { color: 0xEDE5D2, roughness: 0.90, metalness: 0.02, desc: '埃及白亚麻布' },
  LinenOchre: { color: 0x9B4434, roughness: 0.88, metalness: 0.02, desc: '红赭石染亚麻布' },
  StoneSand: { color: 0xA28E75, roughness: 0.90, metalness: 0.05, desc: '黄砂岩台阶/石案/水盆' },
  StoneBasalt: { color: 0x484540, roughness: 0.88, metalness: 0.06, desc: '深玄武岩/磨石/铁砧墩' },
  ForgeCoal: { color: 0x242424, roughness: 0.95, metalness: 0.05, desc: '木炭/碎煤' },
  IronMetal: { color: 0x333333, roughness: 0.45, metalness: 0.65, desc: '锻铁铁砧/工具/铜钉' },
  BronzeMetal: { color: 0x986F3E, roughness: 0.50, metalness: 0.45, desc: '古代青铜环/香炉' },
  CeramicClay: { color: 0xA45B38, roughness: 0.82, metalness: 0.04, desc: '红褐粗陶双耳瓮/陶罐' },
  BoneWhite: { color: 0xE3DAC9, roughness: 0.75, metalness: 0.04, desc: '沙漠动物兽骨/角饰' },
  PalmGreen: { color: 0x546E34, roughness: 0.82, metalness: 0.0, desc: '椰枣棕榈叶/爬藤翠叶' },
  VegGreen: { color: 0x4A782F, roughness: 0.80, metalness: 0.0, desc: '水渠畦甘蓝阔叶' },
  VegOnion: { color: 0x9B4E32, roughness: 0.72, metalness: 0.0, desc: '紫红洋葱/蒜头' },
  DateFruit: { color: 0x542316, roughness: 0.65, metalness: 0.0, desc: '深褐红椰枣干' },
  WaterOasis: { color: 0x315C6B, roughness: 0.18, metalness: 0.25, desc: '绿洲水渠/石槽清水' },
  InteriorVoid: { color: 0x161311, roughness: 1.0, metalness: 0.0, desc: '室内暗部遮挡板' },
};

const MATERIALS = {};
for (const [name, def] of Object.entries(MAT_DEFS)) {
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.roughness,
    metalness: def.metalness,
    flatShading: true,
    side: def.side || (name.includes('Thatch') ? THREE.DoubleSide : THREE.FrontSide),
  });
  mat.name = name;
  MATERIALS[name] = mat;
}

// 2. 几何构建基础函数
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

function addSocket(group, name, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const socket = new THREE.Group();
  socket.name = name;
  socket.position.set(...pos);
  socket.rotation.set(...rot);
  group.add(socket);
  return socket;
}

function addDesertWindow(group, w, h, d, pos, rot = [0, 0, 0], opts = {}) {
  const sub = new THREE.Group();
  sub.position.set(...pos);
  sub.rotation.set(...rot);

  // 内部深色遮光板 (视线阻断)
  addBox(sub, w - 0.04, h - 0.04, 0.02, 'InteriorVoid', [0, 0, -0.04]);

  // 厚木窗楣与窗台
  addBox(sub, w + 0.12, 0.10, d + 0.04, 'PalmWood', [0, h / 2 - 0.05, 0]);
  addBox(sub, w + 0.12, 0.08, d + 0.04, 'PalmWood', [0, -h / 2 + 0.04, 0]);

  // 两侧泥砖框
  addBox(sub, 0.08, h - 0.18, d, 'MudBrickDark', [-w / 2 + 0.04, 0, 0]);
  addBox(sub, 0.08, h - 0.18, d, 'MudBrickDark', [w / 2 - 0.04, 0, 0]);

  // 防尘防晒竖向木棂条
  const numBars = opts.bars ?? 2;
  const barSpacing = (w - 0.24) / (numBars + 1);
  for (let i = 1; i <= numBars; i++) {
    const bx = -w / 2 + 0.12 + i * barSpacing;
    addCyl(sub, 0.02, 0.02, h - 0.18, 4, 'WoodWeathered', [bx, 0, 0]);
  }

  group.add(sub);
  return sub;
}

function addDesertDoorway(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
  const doorway = new THREE.Group();
  doorway.name = 'airtight_unbolted_door';
  doorway.position.set(...pos);
  doorway.rotation.set(...rot);

  const frameW = 2.20;
  const frameH = 2.16;
  const jambThick = 0.16;
  const jambDepth = 0.40;

  // 1. 厚重棕榈圆木/风化老木门框
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW + 0.12, 0.20, jambDepth + 0.04, 'PalmWood', [0, frameH / 2 - 0.10, 0]); // 粗厚原木门楣
  addBox(doorway, frameW, 0.12, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.06, 0]); // 门槛

  // 门楣上方干旱区防风沙泥砖过梁装饰饰带
  addBox(doorway, frameW + 0.24, 0.10, jambDepth * 0.7, 'MudBrickDark', [0, frameH / 2 + 0.05, 0]);

  // 2. 净空内部深色止口背板 (挂上门扇后遮住)
  const clearW = frameW - jambThick * 2;
  const clearH = frameH - 0.20 - 0.12;
  addBox(doorway, clearW + 0.08, clearH + 0.08, 0.04, 'InteriorVoid', [0, -0.02, -0.08]);

  // 3. 门扇挂接挂点 socket_door (门底
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  group.add(doorway);
  return doorway;
}

// 3. 房单元主体结构 (8x8 格网，泥砖厚墙，平

function buildBaseAridRoomStructure(name, options = {}) {
  const group = new THREE.Group();
  group.name = name;

  // 1. 地面与泥砖台基 (无缝平顺咬合)
  const fGroup = new THREE.Group();
  fGroup.name = 'foundation';
  // (1) 基础地面：整格 8.0 x 8.0，标高
  addBox(fGroup, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);
  // (2) 房屋泥砖台基：下沉入砂至 Y: 0.05，
  addBox(fGroup, 7.2, 0.15, 7.2, 'MudBase', [0, 0.125, 0]);
  group.add(fGroup);

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2; // 1.28 (Y: 0.20 ~ 2.36)
  const beamY = 2.30;             // 原木出挑天花大梁中心高

  // 2. 四角泥砖加固角墩 (埃及/干旱区传统斜收加固
  const buttresses = new THREE.Group();
  buttresses.name = 'buttresses';
  const corners = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];
  for (const [cx, cz] of corners) {
    addBox(buttresses, 0.50, wallH, 0.50, 'MudBrickDark', [cx, wallY, cz]);
  }
  group.add(buttresses);

  // 3. 四面泥砖实墙构件
  // 北侧墙体 (后墙)：厚实泥砖墙，开两个高置避光狭条
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 6.44, wallH, 0.36, 'MudBrick', [0, wallY, -3.4]);
  addDesertWindow(wallNorth, 0.9, 0.65, 0.40, [-1.8, 1.85, -3.4], [0, Math.PI, 0]);
  addDesertWindow(wallNorth, 0.9, 0.65, 0.40, [1.8, 1.85, -3.4], [0, Math.PI, 0]);
  group.add(wallNorth);

  // 西侧墙体：厚实泥砖墙，开一个适中避光气窗
  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.36, wallH, 6.44, 'MudBrick', [-3.4, wallY, 0]);
  addDesertWindow(wallWest, 1.1, 0.8, 0.40, [-3.4, 1.45, 0], [0, -Math.PI / 2, 0], { bars: 3 });
  group.add(wallWest);

  // 东侧墙体：厚实泥砖墙，开一个适中避光气窗
  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.36, wallH, 6.44, 'MudBrick', [3.4, wallY, 0]);
  addDesertWindow(wallEast, 1.1, 0.8, 0.40, [3.4, 1.45, 0], [0, Math.PI / 2, 0], { bars: 3 });
  group.add(wallEast);

  // 南侧墙体 (正立面)：对称泥砖墙段，中央标准门洞与
  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 2.12, wallH, 0.36, 'MudBrick', [-2.16, wallY, 3.4]);
  addBox(wallSouth, 2.12, wallH, 0.36, 'MudBrick', [2.16, wallY, 3.4]);
  addDesertWindow(wallSouth, 0.9, 0.7, 0.40, [-2.16, 1.50, 3.4], [0, 0, 0]);
  addDesertWindow(wallSouth, 0.9, 0.7, 0.40, [2.16, 1.50, 3.4], [0, 0, 0]);
  addDesertDoorway(wallSouth, [0, wallY, 3.4]);

  // 门前黄砂岩防滑阶梯 (底面埋入土中，顶面阶梯分层防
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.12, 0.35, 'StoneSand', [0, 0.11, 3.775]);
  addBox(steps, 2.6, 0.09, 0.35, 'StoneSand', [0, 0.095, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  // 4. 外凸出挑棕榈原木梁头 (Viga Beams
  const vigaGroup = new THREE.Group();
  vigaGroup.name = 'viga_beams';
  // 南北向穿出南立面与北立面的圆木梁头 (每侧 5 根
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.35;
    // 南出挑
    addCyl(vigaGroup, 0.09, 0.09, 0.38, 8, 'PalmWood', [x, beamY, 3.65], [Math.PI / 2, 0, 0]);
    // 北出挑
    addCyl(vigaGroup, 0.09, 0.09, 0.38, 8, 'PalmWood', [x, beamY, -3.65], [Math.PI / 2, 0, 0]);
  }
  group.add(vigaGroup);

  // 5. 平顶天台结构与女儿墙 (Flat Roof
  const roof = new THREE.Group();
  roof.name = 'unit_roof';

  // 平顶夯实黏土厚楼板 (Y: 2.36 ~ 2.52
  addBox(roof, 7.16, 0.16, 7.16, 'RoofClay', [0, 2.44, 0]);

  // 四周泥砖女儿墙 (Parapets，高出屋面 0.
  const parapetH = 0.42;
  const parapetY = 2.52 + parapetH / 2; // 2.73

  const parapetNorth = new THREE.Group();
  parapetNorth.name = 'parapet_north';
  addBox(parapetNorth, 7.16, parapetH, 0.28, 'MudBrick', [0, parapetY, -3.44]);
  addBox(parapetNorth, 7.20, 0.06, 0.32, 'MudBrickDark', [0, 2.52 + parapetH + 0.03, -3.44]); // 压顶泥脊
  roof.add(parapetNorth);

  const parapetSouth = new THREE.Group();
  parapetSouth.name = 'parapet_south';
  addBox(parapetSouth, 7.16, parapetH, 0.28, 'MudBrick', [0, parapetY, 3.44]);
  addBox(parapetSouth, 7.20, 0.06, 0.32, 'MudBrickDark', [0, 2.52 + parapetH + 0.03, 3.44]);
  roof.add(parapetSouth);

  const parapetWest = new THREE.Group();
  parapetWest.name = 'parapet_west';
  addBox(parapetWest, 0.28, parapetH, 6.60, 'MudBrick', [-3.44, parapetY, 0]);
  addBox(parapetWest, 0.32, 0.06, 6.64, 'MudBrickDark', [-3.44, 2.52 + parapetH + 0.03, 0]);
  roof.add(parapetWest);

  const parapetEast = new THREE.Group();
  parapetEast.name = 'parapet_east';
  addBox(parapetEast, 0.28, parapetH, 6.60, 'MudBrick', [3.44, parapetY, 0]);
  addBox(parapetEast, 0.32, 0.06, 6.64, 'MudBrickDark', [3.44, 2.52 + parapetH + 0.03, 0]);
  roof.add(parapetEast);

  group.add(roof);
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

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2;

  if (wallName === 'wall_south') {
    addBox(wall, 2.24, wallH, 0.36, 'MudBrick', [0, wallY, 3.4]);
    addDesertWindow(wall, 1.2, 0.8, 0.40, [0, 1.45, 3.4], [0, 0, 0], { bars: 3 });
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.24, wallH, 0.36, 'MudBrick', [0, wallY, -3.4]);
    addDesertWindow(wall, 1.2, 0.8, 0.40, [0, 1.45, -3.4], [0, Math.PI, 0], { bars: 3 });
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.36, wallH, 2.24, 'MudBrick', [3.4, wallY, 0]);
    addDesertWindow(wall, 1.2, 0.8, 0.40, [3.4, 1.45, 0], [0, Math.PI / 2, 0], { bars: 3 });
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.36, wallH, 2.24, 'MudBrick', [-3.4, wallY, 0]);
    addDesertWindow(wall, 1.2, 0.8, 0.40, [-3.4, 1.45, 0], [0, -Math.PI / 2, 0], { bars: 3 });
  }
}

function setRoomCourtyardDoor(roomGroup, wallName) {
  const wall = roomGroup.getObjectByName(wallName);
  if (!wall) return;

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2;

  while (wall.children.length > 0) {
    wall.remove(wall.children[0]);
  }

  const steps = new THREE.Group();
  steps.name = 'entrance_steps';

  if (wallName === 'wall_south') {
    addBox(wall, 2.12, wallH, 0.36, 'MudBrick', [-2.16, wallY, 3.4]);
    addBox(wall, 2.12, wallH, 0.36, 'MudBrick', [2.16, wallY, 3.4]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [-2.16, 1.50, 3.4]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [2.16, 1.50, 3.4]);
    addDesertDoorway(wall, [0, wallY, 3.4]);
    addBox(steps, 2.4, 0.12, 0.35, 'StoneSand', [0, 0.11, 3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'StoneSand', [0, 0.095, 4.125]);
  } else if (wallName === 'wall_east') {
    addBox(wall, 0.36, wallH, 2.12, 'MudBrick', [3.4, wallY, -2.16]);
    addBox(wall, 0.36, wallH, 2.12, 'MudBrick', [3.4, wallY, 2.16]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [3.4, 1.50, -2.16], [0, Math.PI / 2, 0]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [3.4, 1.50, 2.16], [0, Math.PI / 2, 0]);
    addDesertDoorway(wall, [3.4, wallY, 0], [0, Math.PI / 2, 0]);
    addBox(steps, 0.35, 0.12, 2.4, 'StoneSand', [3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'StoneSand', [4.125, 0.095, 0]);
  } else if (wallName === 'wall_west') {
    addBox(wall, 0.36, wallH, 2.12, 'MudBrick', [-3.4, wallY, -2.16]);
    addBox(wall, 0.36, wallH, 2.12, 'MudBrick', [-3.4, wallY, 2.16]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [-3.4, 1.50, -2.16], [0, -Math.PI / 2, 0]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [-3.4, 1.50, 2.16], [0, -Math.PI / 2, 0]);
    addDesertDoorway(wall, [-3.4, wallY, 0], [0, -Math.PI / 2, 0]);
    addBox(steps, 0.35, 0.12, 2.4, 'StoneSand', [-3.775, 0.11, 0]);
    addBox(steps, 0.35, 0.09, 2.6, 'StoneSand', [-4.125, 0.095, 0]);
  } else if (wallName === 'wall_north') {
    addBox(wall, 2.12, wallH, 0.36, 'MudBrick', [-2.16, wallY, -3.4]);
    addBox(wall, 2.12, wallH, 0.36, 'MudBrick', [2.16, wallY, -3.4]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [-2.16, 1.50, -3.4], [0, Math.PI, 0]);
    addDesertWindow(wall, 0.9, 0.7, 0.40, [2.16, 1.50, -3.4], [0, Math.PI, 0]);
    addDesertDoorway(wall, [0, wallY, -3.4], [0, Math.PI, 0]);
    addBox(steps, 2.4, 0.12, 0.35, 'StoneSand', [0, 0.11, -3.775]);
    addBox(steps, 2.6, 0.09, 0.35, 'StoneSand', [0, 0.095, -4.125]);
  }
  wall.add(steps);
}

// 4. 屋单位实例化 (5 种外侧装饰不同平顶房屋，

function buildRoomLiving() {
  const room = buildBaseAridRoomStructure('house_1003_room_1_living');

  // 外墙木梯 (斜靠东侧外墙，直通平顶女儿墙入口)
  const ladder = new THREE.Group();
  ladder.position.set(3.72, 1.35, -0.6);
  ladder.rotation.z = -0.18; // 轻微向墙体倾斜
  // 两根侧立木柱
  addCyl(ladder, 0.04, 0.04, 2.8, 6, 'WoodWeathered', [0, 0, -0.28]);
  addCyl(ladder, 0.04, 0.04, 2.8, 6, 'WoodWeathered', [0, 0, 0.28]);
  // 7 根横向踏棍
  for (let i = 0; i < 7; i++) {
    const y = -1.2 + i * 0.40;
    addCyl(ladder, 0.025, 0.025, 0.54, 4, 'PalmWood', [0, y, 0], [Math.PI / 2, 0, 0]);
  }
  room.add(ladder);

  // 楼顶纳凉天棚设施 (架在 unit_roof 上)
  const roof = room.getObjectByName('unit_roof');
  const terraceLiving = new THREE.Group();
  terraceLiving.name = 'rooftop_living_terrace';

  // (1) 4 柱粗木棕榈遮阳棚 (占地 2.8 ×
  const pergola = new THREE.Group();
  pergola.position.set(-0.6, 2.52, -0.4);
  const posts = [[-1.2, -1.1], [1.2, -1.1], [-1.2, 1.1], [1.2, 1.1]];
  for (const [px, pz] of posts) {
    addCyl(pergola, 0.06, 0.06, 1.6, 6, 'PalmWood', [px, 0.8, pz]);
  }
  // 顶层横梁
  addBox(pergola, 2.7, 0.08, 0.08, 'PalmWood', [0, 1.62, -1.1]);
  addBox(pergola, 2.7, 0.08, 0.08, 'PalmWood', [0, 1.62, 1.1]);
  addBox(pergola, 0.08, 0.08, 2.4, 'PalmWood', [-1.2, 1.62, 0]);
  addBox(pergola, 0.08, 0.08, 2.4, 'PalmWood', [1.2, 1.62, 0]);
  // 芦苇/椰枣叶编织遮阳顶棚
  addBox(pergola, 2.8, 0.06, 2.5, 'ReedThatch', [0, 1.68, 0]);
  terraceLiving.add(pergola);

  // (2) 凉棚下起居席垫与低矮木榻
  addBox(terraceLiving, 2.2, 0.03, 1.8, 'ReedThatch', [-0.6, 2.535, -0.4]); // 编织地席
  // 低矮简易原木起居榻 (低矮日床)
  addBox(terraceLiving, 1.6, 0.22, 0.75, 'WoodWeathered', [-0.7, 2.63, -0.5]);
  addBox(terraceLiving, 0.35, 0.12, 0.65, 'LinenWhite', [-1.25, 2.76, -0.5]); // 亚麻靠枕
  // 纳凉储水粗陶罐与陶杯
  addCyl(terraceLiving, 0.22, 0.14, 0.42, 8, 'CeramicClay', [0.4, 2.73, -0.8]);
  addCyl(terraceLiving, 0.05, 0.04, 0.10, 6, 'CeramicClay', [0.35, 2.57, -0.4]);

  roof.add(terraceLiving);
  return room;
}

function buildRoomGranary() {
  const room = buildBaseAridRoomStructure('house_1003_room_1_granary');

  // 外立面悬挂风干谷物穗与麻袋
  const decor = new THREE.Group();
  decor.position.set(0, 0, 3.65);
  // 悬挂横木架与谷穗串
  addCyl(decor, 0.03, 0.03, 1.6, 4, 'PalmWood', [-2.16, 2.1, 0], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 4; i++) {
    const x = -2.6 + i * 0.30;
    addCone(decor, 0.08, 0.38, 5, 'ReedThatch', [x, 1.85, 0]); // 金黄谷穗
  }
  // 墙脚倚靠 3 只粗麻粮袋
  addBox(decor, 0.45, 0.55, 0.35, 'LinenWhite', [1.5, 0.475, 0], [0.1, 0.2, 0]);
  addBox(decor, 0.42, 0.50, 0.32, 'LinenWhite', [1.9, 0.45, 0], [-0.1, -0.15, 0]);
  addBox(decor, 0.40, 0.42, 0.30, 'LinenWhite', [1.7, 0.85, 0], [0.05, 0.3, 0]);
  room.add(decor);

  // 楼顶晒谷粮仓设施
  const roof = room.getObjectByName('unit_roof');
  const terraceGranary = new THREE.Group();
  terraceGranary.name = 'rooftop_granary_terrace';

  // (1) 2 座圆锥穹顶泥坯小粮仓 (Mud Gra
  const silos = [[-1.5, -1.3], [1.4, -1.3]];
  for (const [sx, sz] of silos) {
    const silo = new THREE.Group();
    silo.position.set(sx, 2.52, sz);
    addCyl(silo, 0.75, 0.85, 0.95, 10, 'MudBrick', [0, 0.475, 0]); // 仓身
    addCone(silo, 0.82, 0.55, 10, 'MudBrickDark', [0, 1.225, 0]); // 穹顶
    // 下部圆形出粮口
    addCyl(silo, 0.16, 0.16, 0.18, 6, 'WoodDark', [0, 0.22, 0.78], [Math.PI / 2, 0, 0]);
    terraceGranary.add(silo);
  }

  // (2) 圆形竹篾草席与晒金麦堆
  const dryingMat = new THREE.Group();
  dryingMat.position.set(0, 2.52, 1.2);
  addCyl(dryingMat, 1.45, 1.45, 0.03, 12, 'ReedThatch', [0, 0.015, 0]); // 圆草席
  addCone(dryingMat, 0.9, 0.28, 8, 'ReedThatch', [0, 0.16, 0]); // 金麦堆
  // 木制扬谷铲
  addBox(dryingMat, 0.32, 0.02, 0.45, 'WoodWeathered', [1.1, 0.04, 0.3], [0, 0.4, 0]);
  addCyl(dryingMat, 0.02, 0.02, 1.1, 4, 'PalmWood', [1.3, 0.10, 0.8], [0.3, 0.4, 0]);
  terraceGranary.add(dryingMat);

  roof.add(terraceGranary);
  return room;
}

function buildRoomTerrace() {
  const room = buildBaseAridRoomStructure('house_1003_room_1_terrace');

  // 将女儿墙替换为凹凸神庙城垛 (Crenellate
  const roof = room.getObjectByName('unit_roof');
  const parapetNorth = roof.getObjectByName('parapet_north');
  const parapetSouth = roof.getObjectByName('parapet_south');
  const parapetWest = roof.getObjectByName('parapet_west');
  const parapetEast = roof.getObjectByName('parapet_east');

  // 顶层添加方齿城垛凸块
  const addCrenellations = (parent, count, span, dir, basePos) => {
    const spacing = span / count;
    for (let i = 0; i < count; i += 2) {
      const offset = -span / 2 + (i + 0.5) * spacing;
      if (dir === 'X') {
        addBox(parent, spacing * 0.78, 0.22, 0.30, 'MudBrickDark', [basePos[0] + offset, basePos[1] + 0.35, basePos[2]]);
      } else {
        addBox(parent, 0.30, 0.22, spacing * 0.78, 'MudBrickDark', [basePos[0], basePos[1] + 0.35, basePos[2] + offset]);
      }
    }
  };
  if (parapetNorth) addCrenellations(parapetNorth, 8, 6.8, 'X', [0, 2.73, -3.44]);
  if (parapetSouth) addCrenellations(parapetSouth, 8, 6.8, 'X', [0, 2.73, 3.44]);
  if (parapetWest) addCrenellations(parapetWest, 8, 6.4, 'Z', [-3.44, 2.73, 0]);
  if (parapetEast) addCrenellations(parapetEast, 8, 6.4, 'Z', [3.44, 2.73, 0]);

  // 外立面泥砖几何装饰壁龛
  const wallSouth = room.getObjectByName('wall_south');
  if (wallSouth) {
    addBox(wallSouth, 0.8, 1.2, 0.08, 'MudBrickDark', [-2.16, 1.5, 3.59]);
    addBox(wallSouth, 0.8, 1.2, 0.08, 'MudBrickDark', [2.16, 1.5, 3.59]);
  }

  // 楼顶祭祀观星设施
  const terraceAltar = new THREE.Group();
  terraceAltar.name = 'rooftop_altar_terrace';

  // (1) 中央黄砂岩方石祭台与日晷台 (两层台基)
  const altar = new THREE.Group();
  altar.position.set(0, 2.52, 0);
  addBox(altar, 1.8, 0.20, 1.8, 'StoneSand', [0, 0.10, 0]);
  addBox(altar, 1.3, 0.45, 1.3, 'StoneSand', [0, 0.425, 0]);
  addBox(altar, 1.4, 0.12, 1.4, 'StoneSand', [0, 0.71, 0]); // 台面
  // 台面日晷指针 (晷针)
  addCone(altar, 0.05, 0.28, 4, 'BronzeMetal', [0, 0.88, 0], [0.3, 0, 0]);
  terraceAltar.add(altar);

  // (2) 四角立柱与青铜香炉火盆
  const braziers = [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]];
  for (const [bx, bz] of braziers) {
    const braz = new THREE.Group();
    braz.position.set(bx, 2.52, bz);
    addBox(braz, 0.38, 0.65, 0.38, 'MudBrick', [0, 0.325, 0]); // 基座
    addCyl(braz, 0.24, 0.16, 0.20, 8, 'BronzeMetal', [0, 0.75, 0]); // 铜香炉
    addCyl(braz, 0.14, 0.14, 0.06, 6, 'ForgeCoal', [0, 0.86, 0]); // 焦炭底床
    addSocket(braz, 'socket_fire', [0, 0.90, 0]); // 火焰挂载点
    terraceAltar.add(braz);
  }

  roof.add(terraceAltar);
  return room;
}

function buildRoomWorkshop() {
  const room = buildBaseAridRoomStructure('house_1003_room_1_workshop');

  // 外立面门檐出挑亚麻遮阳帘与陶瓮
  const facade = new THREE.Group();
  facade.position.set(0, 0, 3.6);
  // 横木挑杆与垂挂亚麻布
  addCyl(facade, 0.04, 0.04, 2.6, 6, 'PalmWood', [0, 2.38, 0], [0, 0, Math.PI / 2]);
  addBox(facade, 2.1, 0.85, 0.03, 'LinenOchre', [0, 1.95, 0]);
  // 墙角 3 只粗陶染罐
  addCyl(facade, 0.32, 0.22, 0.65, 8, 'CeramicClay', [-2.6, 0.425, 0]);
  addCyl(facade, 0.28, 0.18, 0.55, 8, 'CeramicClay', [-2.0, 0.375, 0]);
  addCyl(facade, 0.24, 0.16, 0.45, 8, 'CeramicClay', [2.5, 0.325, 0]);
  room.add(facade);

  // 楼顶染织工坊设施
  const roof = room.getObjectByName('unit_roof');
  const terraceWeaving = new THREE.Group();
  terraceWeaving.name = 'rooftop_weaving_terrace';

  // (1) 晾布双跨木排架与晾晒亚麻长布 (长 3.2
  const loomRack = new THREE.Group();
  loomRack.position.set(0, 2.52, -0.6);
  // 3 根直立木杆
  for (const x of [-1.5, 0, 1.5]) {
    addCyl(loomRack, 0.05, 0.05, 1.6, 6, 'PalmWood', [x, 0.8, 0]);
  }
  // 顶层横梁
  addBox(loomRack, 3.4, 0.06, 0.06, 'PalmWood', [0, 1.6, 0]);
  // 垂挂大幅白亚麻布 (西侧) 与土红亚麻布 (东侧)
  addBox(loomRack, 1.3, 1.1, 0.03, 'LinenWhite', [-0.75, 1.05, 0]);
  addBox(loomRack, 1.3, 1.1, 0.03, 'LinenOchre', [0.75, 1.05, 0]);
  terraceWeaving.add(loomRack);

  // (2) 缠线轮轴与卷布轴 (放置在地面席上)
  const craftMat = new THREE.Group();
  craftMat.position.set(0, 2.52, 1.4);
  addBox(craftMat, 2.6, 0.03, 1.5, 'ReedThatch', [0, 0.015, 0]);
  // 缠线架 (两根矮立柱顶着横轴)
  addCyl(craftMat, 0.03, 0.03, 0.65, 4, 'WoodWeathered', [-0.6, 0.325, 0]);
  addCyl(craftMat, 0.03, 0.03, 0.65, 4, 'WoodWeathered', [0.6, 0.325, 0]);
  addCyl(craftMat, 0.06, 0.06, 1.3, 8, 'LinenOchre', [0, 0.55, 0], [0, 0, Math.PI / 2]); // 线轴
  // 卷成卷的白亚麻布卷
  addCyl(craftMat, 0.12, 0.12, 0.9, 8, 'LinenWhite', [0.7, 0.12, 0.4], [0, 0, Math.PI / 2]);
  // 陶线钵
  addCyl(craftMat, 0.18, 0.12, 0.22, 8, 'CeramicClay', [-0.8, 0.11, 0.4]);
  terraceWeaving.add(craftMat);

  roof.add(terraceWeaving);
  return room;
}

function buildRoomBakery() {
  const room = buildBaseAridRoomStructure('house_1003_room_1_bakery');

  // 外立面圆拱泥砖烤炉 (Tabun Oven) 与大
  const bakeryExterior = new THREE.Group();
  bakeryExterior.position.set(0, 0, 3.65);

  // 泥烤炉 (圆顶，直径 1.2m，高 1.0m)
  const oven = new THREE.Group();
  oven.position.set(-2.2, 0, 0);
  addCyl(oven, 0.62, 0.68, 0.55, 10, 'MudBrick', [0, 0.375, 0]);
  addCone(oven, 0.64, 0.45, 10, 'MudBrickDark', [0, 0.875, 0]);
  // 拱形炉膛口与炉膛焦炭底床
  addBox(oven, 0.38, 0.36, 0.22, 'InteriorVoid', [0, 0.32, 0.55]);
  addBox(oven, 0.28, 0.12, 0.18, 'ForgeCoal', [0, 0.18, 0.52]);
  addSocket(oven, 'socket_fire', [0, 0.24, 0.52]);
  bakeryExterior.add(oven);

  // 棕榈干柴捆
  const firewood = new THREE.Group();
  firewood.position.set(-1.2, 0.20, 0);
  for (let i = 0; i < 6; i++) {
    const rx = (i % 3) * 0.12 - 0.12;
    const ry = Math.floor(i / 3) * 0.12;
    addCyl(firewood, 0.045, 0.045, 0.9, 4, 'PalmWood', [rx, ry, 0], [Math.PI / 2, 0, 0]);
  }
  bakeryExterior.add(firewood);

  // 2 只高大双耳储水陶瓮 (Amphorae)
  const jarA = new THREE.Group();
  jarA.position.set(2.4, 0, 0);
  addCyl(jarA, 0.40, 0.25, 0.85, 8, 'CeramicClay', [0, 0.525, 0]);
  addCyl(jarA, 0.22, 0.38, 0.30, 8, 'CeramicClay', [0, 1.05, 0]); // 瓮口
  bakeryExterior.add(jarA);

  const jarB = new THREE.Group();
  jarB.position.set(1.6, 0, 0);
  addCyl(jarB, 0.32, 0.20, 0.70, 8, 'CeramicClay', [0, 0.45, 0]);
  bakeryExterior.add(jarB);

  room.add(bakeryExterior);

  // 楼顶晾晒椰枣与排烟管
  const roof = room.getObjectByName('unit_roof');
  const terraceBakery = new THREE.Group();
  terraceBakery.name = 'rooftop_bakery_terrace';

  // 泥排烟管 (穿顶而出)
  addCyl(terraceBakery, 0.18, 0.22, 0.75, 8, 'MudBrickDark', [-2.2, 2.52 + 0.375, -2.0]);
  addBox(terraceBakery, 0.48, 0.08, 0.48, 'MudBrick', [-2.2, 2.52 + 0.78, -2.0]);

  // 3 个编织大圆盘晒椰枣与香料
  const trays = [
    { x: -0.8, z: 0.6, r: 0.72, mat: 'DateFruit' },
    { x: 0.9, z: 0.4, r: 0.65, mat: 'DateFruit' },
    { x: 0.2, z: -1.2, r: 0.68, mat: 'ReedThatch' },
  ];
  for (const t of trays) {
    const tray = new THREE.Group();
    tray.position.set(t.x, 2.52, t.z);
    addCyl(tray, t.r, t.r, 0.04, 10, 'ReedThatch', [0, 0.02, 0]); // 编织浅盘
    // 盘中椰枣/香料颗粒堆
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const dist = t.r * 0.55;
      addCone(tray, 0.10, 0.08, 5, t.mat, [Math.cos(ang) * dist, 0.07, Math.sin(ang) * dist]);
    }
    addCone(tray, 0.12, 0.10, 6, t.mat, [0, 0.08, 0]);
    terraceBakery.add(tray);
  }

  roof.add(terraceBakery);
  return room;
}

// 5. 院落外围泥砖矮墙辅助 (单体预览与组合合并)

function addStandaloneAridYardFence(group) {
  const fence = new THREE.Group();
  fence.name = 'standalone_fence';

  const wallH = 1.15;
  const wallY = 0.10 + wallH / 2; // 0.675
  const capY = 0.10 + wallH + 0.06; // 1.31

  const borders = [
    { p: [0, -3.85], s: [7.8, 0.28] },
    { p: [0, 3.85], s: [7.8, 0.28] },
    { p: [-3.85, 0], s: [0.28, 7.8] },
    { p: [3.85, 0], s: [0.28, 7.8] },
  ];

  for (const b of borders) {
    // 墙基石层 (Y: 0.10 ~ 0.30)
    addBox(fence, b.s[0], 0.20, b.s[1], 'MudBase', [b.p[0], 0.20, b.p[1]]);
    // 泥砖墙体 (Y: 0.30 ~ 1.25)
    addBox(fence, b.s[0], 0.95, b.s[1] * 0.92, 'MudBrick', [b.p[0], 0.775, b.p[1]]);
    // 圆润黏土压顶 (Y: 1.25 ~ 1.37)
    addBox(fence, b.s[0] + (b.s[0] > b.s[1] ? 0.15 : 0), 0.12, b.s[1] + (b.s[1] > b.s[0] ? 0.15 : 0), 'MudBrickDark', [b.p[0], capY, b.p[1]]);
  }

  // 四角泥砖加固立柱
  const corners = [
    [-3.85, -3.85],
    [3.85, -3.85],
    [-3.85, 3.85],
    [3.85, 3.85],
  ];
  for (const [cx, cz] of corners) {
    addBox(fence, 0.42, 1.38, 0.42, 'MudBrickDark', [cx, 0.10 + 0.69, cz]);
  }

  group.add(fence);
  return fence;
}

// 6. 院单位实例化 (10 种干旱区生活、农业、劳

/* 1. 木材架 (yard_1_woodrack) */
function buildYardWoodrack() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_woodrack';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 4 柱粗原木草料/木材棚 (占地 3.4 × 2.
  const shelter = new THREE.Group();
  shelter.position.set(0, 0, -1.0);
  const posts = [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]];
  for (const [px, pz] of posts) {
    addCyl(shelter, 0.08, 0.08, 2.2, 6, 'PalmWood', [px, 1.2, pz]);
  }
  // 顶层横梁与单坡棕榈叶遮阳顶
  addBox(shelter, 3.4, 0.10, 0.10, 'PalmWood', [0, 2.25, -1.1]);
  addBox(shelter, 3.4, 0.10, 0.10, 'PalmWood', [0, 2.15, 1.1]);
  addBox(shelter, 3.6, 0.12, 2.6, 'ReedThatch', [0, 2.25, 0], [0.05, 0, 0]); // 微微倾斜单坡

  // 棚下堆放沙漠原木与风化木料
  for (let layer = 0; layer < 3; layer++) {
    const numLogs = 4 - layer;
    const y = 0.28 + layer * 0.24;
    for (let i = 0; i < numLogs; i++) {
      const z = -0.6 + i * 0.38 + (layer * 0.18);
      addCyl(shelter, 0.11, 0.11, 2.6, 8, 'PalmWood', [0, y, z], [0, 0, Math.PI / 2]);
    }
  }
  yard.add(shelter);

  // 砍柴砧木树桩插铁斧、整齐柴火堆与手锯
  const chopping = new THREE.Group();
  chopping.position.set(1.6, 0, 1.6);
  addCyl(chopping, 0.35, 0.38, 0.55, 8, 'WoodWeathered', [0, 0.375, 0]); // 树桩
  // 铁斧插在树桩上
  addBox(chopping, 0.04, 0.18, 0.22, 'IronMetal', [0, 0.72, 0]);
  addBox(chopping, 0.05, 0.65, 0.06, 'PalmWood', [0, 0.85, -0.15], [-0.35, 0, 0]);
  yard.add(chopping);

  // 整齐小柴堆
  const woodPile = new THREE.Group();
  woodPile.position.set(-1.6, 0, 1.6);
  addBox(woodPile, 1.8, 0.75, 0.75, 'WoodWeathered', [0, 0.475, 0]);
  yard.add(woodPile);

  addStandaloneAridYardFence(yard);
  return yard;
}

/* 2. 晾晒架 (yard_1_dryingrack */
function buildYardDryingrack() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_dryingrack';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 高挑双跨木排晾晒架 (高 2.6m，横跨 4.8m
  const rack = new THREE.Group();
  rack.position.set(0, 0, -0.6);
  for (const x of [-2.0, 0, 2.0]) {
    addCyl(rack, 0.07, 0.07, 2.5, 6, 'PalmWood', [x, 1.35, 0]);
  }
  // 双层横梁 (高层与中层)
  addBox(rack, 4.6, 0.07, 0.07, 'PalmWood', [0, 2.45, 0]);
  addBox(rack, 4.6, 0.07, 0.07, 'PalmWood', [0, 1.70, 0]);

  // 垂挂风干肉条(赭红)、干鱼与大蒜/洋葱辫
  // 肉条
  for (let i = 0; i < 5; i++) {
    const x = -1.6 + i * 0.28;
    addBox(rack, 0.06, 0.55, 0.04, 'LinenOchre', [x, 2.05, 0]);
  }
  // 洋葱大蒜串
  for (let i = 0; i < 4; i++) {
    const x = 0.4 + i * 0.35;
    addCone(rack, 0.07, 0.65, 5, 'VegOnion', [x, 1.95, 0]);
  }
  // 草药干束 (中层)
  for (let i = 0; i < 5; i++) {
    const x = -1.2 + i * 0.6;
    addCone(rack, 0.10, 0.45, 5, 'PalmGreen', [x, 1.40, 0], [Math.PI, 0, 0]);
  }
  yard.add(rack);

  // 地面置大编织晒席与晒椰枣盘
  const groundMats = new THREE.Group();
  groundMats.position.set(0, 0, 1.8);
  addBox(groundMats, 2.8, 0.03, 1.8, 'ReedThatch', [0, 0.115, 0]);
  // 席上晒椰枣干堆
  addCone(groundMats, 0.45, 0.18, 6, 'DateFruit', [-0.7, 0.22, 0]);
  addCone(groundMats, 0.45, 0.18, 6, 'DateFruit', [0.7, 0.22, 0]);
  yard.add(groundMats);

  addStandaloneAridYardFence(yard);
  return yard;
}

/* 3. 牲畜棚A·棕榈棚羊圈 (yard_1_liv */
function buildYardLivestockPenA() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_livestock_pen_a';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 原木围栏圈 (粗木围杆，占地 5.4 × 5.4)
  const pen = new THREE.Group();
  pen.position.set(0, 0, 0);

  // 单坡棕榈叶遮阳棚 (西北角，占地 3.2 × 2.
  const shelter = new THREE.Group();
  shelter.position.set(-1.2, 0, -1.2);
  const posts = [[-1.2, -1.0], [1.2, -1.0], [-1.2, 1.0], [1.2, 1.0]];
  for (const [px, pz] of posts) {
    addCyl(shelter, 0.07, 0.07, 2.0, 6, 'PalmWood', [px, 1.1, pz]);
  }
  addBox(shelter, 2.8, 0.10, 2.4, 'ReedThatch', [0, 2.05, 0], [0.08, 0, 0]); // 棕榈遮阴顶
  // 棚下干草料铺垫层
  addBox(shelter, 2.4, 0.08, 2.0, 'ReedThatch', [0, 0.14, 0]);
  // 悬挂干草料网架
  addBox(shelter, 1.4, 0.45, 0.28, 'WoodWeathered', [0, 0.95, -0.9]);
  pen.add(shelter);

  // 黄砂岩开凿饮水槽与木食槽
  addBox(pen, 1.4, 0.35, 0.55, 'StoneSand', [1.2, 0.275, -1.5]);
  addBox(pen, 1.2, 0.15, 0.35, 'WaterOasis', [1.2, 0.36, -1.5]); // 水槽清水
  addBox(pen, 1.6, 0.28, 0.45, 'WoodWeathered', [1.2, 0.24, 0.5]); // 木食槽

  // 系牲畜木桩与麻绳 (无动物模型)
  addCyl(pen, 0.08, 0.09, 0.95, 6, 'PalmWood', [-1.4, 0.575, 1.6]);
  addCyl(pen, 0.09, 0.09, 0.06, 6, 'BronzeMetal', [-1.4, 0.75, 1.6]); // 铜铁系环

  yard.add(pen);
  addStandaloneAridYardFence(yard);
  return yard;
}

/* 4. 牲畜棚B·泥砖圈草料棚 (yard_1_li */
function buildYardLivestockPenB() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_livestock_pen_b';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 厚实泥砖围墙圈舍 (转角处带泥砖平顶避暑棚)
  const pen = new THREE.Group();
  pen.position.set(0, 0, 0);

  // 转角泥砖避雨避暑棚 (占地 3.4 × 3.0，泥
  const shelter = new THREE.Group();
  shelter.position.set(-1.0, 0, -1.2);
  addBox(shelter, 0.45, 1.9, 0.45, 'MudBrick', [-1.4, 1.05, 1.2]); // 支柱
  addBox(shelter, 0.45, 1.9, 0.45, 'MudBrick', [1.4, 1.05, 1.2]);
  addBox(shelter, 3.2, 0.14, 2.8, 'RoofClay', [0, 2.05, 0]); // 平泥顶
  // 棚下干草料铺垫
  addBox(shelter, 2.8, 0.08, 2.4, 'ReedThatch', [0, 0.14, 0]);
  pen.add(shelter);

  // 整石大深食槽与水池
  addBox(pen, 1.8, 0.45, 0.65, 'StoneSand', [1.4, 0.325, -1.4]);
  addBox(pen, 1.6, 0.20, 0.45, 'WaterOasis', [1.4, 0.42, -1.4]); // 水槽

  // 靠墙铁草叉与棕榈叶扫帚 (无生灵实体)
  const tools = new THREE.Group();
  tools.position.set(-2.4, 0, 1.8);
  addCyl(tools, 0.02, 0.02, 1.6, 4, 'WoodWeathered', [0, 0.85, 0], [0.2, 0, 0]); // 草叉柄
  addBox(tools, 0.24, 0.28, 0.04, 'IronMetal', [0, 1.55, 0.15]); // 铁叉齿
  pen.add(tools);

  yard.add(pen);
  addStandaloneAridYardFence(yard);
  return yard;
}

/* 5. 牲畜棚C·大牲口拴系遮凉棚 (yard_1_ */
function buildYardLivestockPenC() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_livestock_pen_c';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 高大原木排架骆驼/毛驴遮凉高棚 (高 2.8m，占
  const camelShelter = new THREE.Group();
  camelShelter.position.set(0, 0, -0.6);
  const posts = [[-2.0, -1.2], [0, -1.2], [2.0, -1.2], [-2.0, 1.2], [0, 1.2], [2.0, 1.2]];
  for (const [px, pz] of posts) {
    addCyl(camelShelter, 0.09, 0.09, 2.6, 6, 'PalmWood', [px, 1.4, pz]);
  }
  // 顶层梁架与芦苇棕榈遮阳顶
  addBox(camelShelter, 4.6, 0.12, 0.12, 'PalmWood', [0, 2.68, -1.2]);
  addBox(camelShelter, 4.6, 0.12, 0.12, 'PalmWood', [0, 2.68, 1.2]);
  addBox(camelShelter, 4.8, 0.10, 2.8, 'ReedThatch', [0, 2.76, 0]);
  yard.add(camelShelter);

  // 贯通式高架长木草料食槽 (高 0.75m，适合大牲
  const manger = new THREE.Group();
  manger.position.set(0, 0, -1.4);
  addBox(manger, 3.8, 0.45, 0.65, 'WoodWeathered', [0, 0.625, 0]);
  addBox(manger, 3.6, 0.15, 0.45, 'ReedThatch', [0, 0.75, 0]); // 槽内干草
  yard.add(manger);

  // 坚固粗原木拴系柱 (配青铜系环)
  const tiePosts = [[-1.2, 1.5], [1.2, 1.5]];
  for (const [tx, tz] of tiePosts) {
    addCyl(yard, 0.11, 0.12, 1.1, 8, 'PalmWood', [tx, 0.65, tz]);
    addCyl(yard, 0.12, 0.12, 0.06, 6, 'BronzeMetal', [tx, 0.88, tz]); // 铜系环
  }

  // 大砂岩饮水盆
  addBox(yard, 1.6, 0.40, 0.8, 'StoneSand', [0, 0.30, 1.5]);
  addBox(yard, 1.4, 0.15, 0.6, 'WaterOasis', [0, 0.42, 1.5]);

  addStandaloneAridYardFence(yard);
  return yard;
}

/* 6. 菜圃A·方格水渠灌溉 (yard_1_veg */
function buildYardVeggieGrid() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_veggie_grid';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 干旱泥砖经典方格水渠网格畦 (Basin Irri
  const veggie = new THREE.Group();
  veggie.position.set(0, 0, 0);

  // 1. 水渠底床垫层 (Y: 0.10 ~ 0.14
  addBox(veggie, 6.2, 0.04, 0.64, 'MudBrick', [0, 0.12, 0]);
  addBox(veggie, 0.64, 0.04, 2.78, 'MudBrick', [0, 0.12, 1.71]);
  addBox(veggie, 0.64, 0.04, 2.78, 'MudBrick', [0, 0.12, -1.71]);

  // 2. 泥砖水渠侧向堤埂与渠首渠尾阻水墙 (顶标高
  // 东西向主渠南北堤埂 (西段 x ∈ [-3.10,
  addBox(veggie, 2.78, 0.14, 0.16, 'MudBrick', [-1.71, 0.17, 0.24]);
  addBox(veggie, 2.78, 0.14, 0.16, 'MudBrick', [1.71, 0.17, 0.24]);
  addBox(veggie, 2.78, 0.14, 0.16, 'MudBrick', [-1.71, 0.17, -0.24]);
  addBox(veggie, 2.78, 0.14, 0.16, 'MudBrick', [1.71, 0.17, -0.24]);

  // 南北向支渠东西堤埂 (北段 z ∈ [0.32,
  addBox(veggie, 0.16, 0.14, 2.78, 'MudBrick', [-0.24, 0.17, 1.71]);
  addBox(veggie, 0.16, 0.14, 2.78, 'MudBrick', [0.24, 0.17, 1.71]);
  addBox(veggie, 0.16, 0.14, 2.78, 'MudBrick', [-0.24, 0.17, -1.71]);
  addBox(veggie, 0.16, 0.14, 2.78, 'MudBrick', [0.24, 0.17, -1.71]);

  // 四端限水止水砖
  addBox(veggie, 0.18, 0.14, 0.64, 'MudBrick', [-3.10, 0.17, 0]);
  addBox(veggie, 0.18, 0.14, 0.64, 'MudBrick', [3.10, 0.17, 0]);
  addBox(veggie, 0.64, 0.14, 0.18, 'MudBrick', [0, 0.17, -3.10]);
  addBox(veggie, 0.64, 0.14, 0.18, 'MudBrick', [0, 0.17, 3.10]);

  // 3. 槽内清亮蓄水面 (顶标高 y = 0.19，
  // 东西向通水段 (长 6.0m, 宽 0.30m,
  addBox(veggie, 6.00, 0.06, 0.30, 'WaterOasis', [0, 0.16, 0]);
  // 南北向分支水段 (从 |z| = 0.15 延伸至
  addBox(veggie, 0.30, 0.06, 2.85, 'WaterOasis', [0, 0.16, 1.575]);
  addBox(veggie, 0.30, 0.06, 2.85, 'WaterOasis', [0, 0.16, -1.575]);

  // 4. 4 个下凹菜畦 (每个 2.36 × 2.3
  const plots = [
    [-1.71, -1.71],
    [1.71, -1.71],
    [-1.71, 1.71],
    [1.71, 1.71],
  ];
  for (const [px, pz] of plots) {
    // 湿润深色肥土 (标高 y: 0.10 ~ 0.18
    addBox(veggie, 2.36, 0.08, 2.36, 'MudBrickDark', [px, 0.14, pz]);
    // 种植 4 丛青翠耐旱甘蓝菜 (利用 addUnif
    for (let r = -0.55; r <= 0.55; r += 1.1) {
      for (let c = -0.55; c <= 0.55; c += 1.1) {
        const plantCenter = [px + r, 0.18, pz + c];
        addCone(veggie, 0.22, 0.28, 6, 'VegGreen', plantCenter);
        // 4 片外张翠叶
        for (let a = 0; a < 4; a++) {
          const ang = (a / 4) * Math.PI * 2;
          addUnifiedPetal(veggie, plantCenter, ang, 0.35, 0.20, 'VegGreen', { pitch: 0.25 });
        }
      }
    }
  }

  // 渠边打水陶罐、风化泥铲与分水木闸板
  addCyl(veggie, 0.25, 0.16, 0.50, 8, 'CeramicClay', [0.85, 0.35, 0.85]);
  addBox(veggie, 0.18, 0.03, 0.85, 'WoodWeathered', [1.25, 0.16, 0.85], [0, 0.3, 0]); // 泥铲
  addBox(veggie, 0.04, 0.16, 0.32, 'WoodWeathered', [0.48, 0.20, 0], [0, 0, 0.08]); // 引水木闸插板

  yard.add(veggie);
  addStandaloneAridYardFence(yard);
  return yard;
}

/* 7. 菜圃B·遮阴搭架瓜圃 (yard_1_veg */
function buildYardVeggieTrellis() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_veggie_trellis';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  const trellis = new THREE.Group();
  trellis.position.set(0, 0, 0);

  // 1. 瓜圃深耕垄畦 (泥埂底床与湿润深色垄土，层次
  addBox(trellis, 5.2, 0.06, 2.2, 'MudBrick', [0, 0.13, 0]);
  addBox(trellis, 4.8, 0.04, 1.8, 'MudBrickDark', [0, 0.17, 0]);

  // 2. 5 组正宗人字剪刀叉棕榈原木排架 (A-Fr
  // 底部插地支点 z = ±0.88, y = 0.1
  const xPositions = [-2.0, -1.0, 0.0, 1.0, 2.0];
  const poleL = 2.32;
  const poleTilt = 0.428; // 倾角约 24.5°

  for (const x of xPositions) {
    // 南侧斜木立柱 (底脚位于 z = -0.88, 往
    addCyl(trellis, 0.04, 0.04, poleL, 5, 'PalmWood', [x, 1.175, -0.40], [poleTilt, 0, 0]);
    // 北侧斜木立柱 (底脚位于 z = +0.88, 往
    addCyl(trellis, 0.04, 0.04, poleL, 5, 'PalmWood', [x, 1.175, 0.40], [-poleTilt, 0, 0]);
    // 人字木立柱底部加固柱础 (增强地面生根稳固感)
    addCyl(trellis, 0.055, 0.055, 0.16, 5, 'WoodDark', [x, 0.18, -0.88]);
    addCyl(trellis, 0.055, 0.055, 0.16, 5, 'WoodDark', [x, 0.18, 0.88]);
    // 顶端剪刀叉交叉绑扎横销
    addCyl(trellis, 0.02, 0.02, 0.22, 4, 'WoodWeathered', [x, 2.05, 0], [0, 0, Math.PI / 2]);
  }

  // 3. 顶层脊木与两侧攀藤横杆
  // 顶层主脊木 (平稳架设在全部 5 组人字剪刀木叉凹
  addBox(trellis, 5.2, 0.08, 0.08, 'PalmWood', [0, 2.08, 0]);

  // 南北两侧中层横拉杆 (y = 1.45, z =
  addBox(trellis, 5.0, 0.05, 0.05, 'PalmWood', [0, 1.45, -0.275]);
  addBox(trellis, 5.0, 0.05, 0.05, 'PalmWood', [0, 1.45, 0.275]);

  // 南北两侧下层横拉杆 (y = 0.85, z =
  addBox(trellis, 5.0, 0.05, 0.05, 'PalmWood', [0, 0.85, -0.55]);
  addBox(trellis, 5.0, 0.05, 0.05, 'PalmWood', [0, 0.85, 0.55]);

  // 4. 攀爬遮荫藤蔓与绿叶层 (沿人字架顶部与横杆自
  for (let i = 0; i <= 6; i++) {
    const x = -1.8 + i * 0.60;
    // 顶部遮阳叶簇 (覆在脊木顶端两侧，沿人字坡度向下披
    addCone(trellis, 0.28, 0.28, 5, 'PalmGreen', [x, 2.08, -0.16], [0.42, 0, 0]);
    addCone(trellis, 0.28, 0.28, 5, 'PalmGreen', [x, 2.08, 0.16], [-0.42, 0, 0]);
    // 脊梁中心嫩叶
    addCone(trellis, 0.22, 0.20, 5, 'VegGreen', [x + 0.10, 2.15, 0]);
  }

  // 5. 垂吊沙漠甜瓜/西瓜 (带瓜蔓藤蒂悬挂在中层横
  const melonConfigs = [
    { x: -1.5, z: -0.275, r: 0.16, h: 0.24, mat: 'PalmGreen', tilt: 0.10 },
    { x: -0.8, z: 0.275, r: 0.14, h: 0.22, mat: 'VegGreen', tilt: -0.10 },
    { x: -0.1, z: -0.275, r: 0.17, h: 0.26, mat: 'PalmGreen', tilt: -0.08 },
    { x: 0.6, z: 0.275, r: 0.15, h: 0.22, mat: 'VegGreen', tilt: 0.12 },
    { x: 1.3, z: -0.275, r: 0.16, h: 0.25, mat: 'PalmGreen', tilt: 0.05 },
    { x: 1.8, z: 0.275, r: 0.13, h: 0.20, mat: 'VegGreen', tilt: -0.10 },
  ];

  for (const m of melonConfigs) {
    // 瓜蒂吊藤 (从横杆 y = 1.45 垂直挂下)
    addCyl(trellis, 0.015, 0.015, 0.16, 4, 'PalmWood', [m.x, 1.37, m.z]);
    // 瓜顶藤叶
    addCone(trellis, 0.14, 0.12, 4, 'VegGreen', [m.x, 1.43, m.z]);
    // 饱满瓜身 (垂挂于 y = 1.22 处)
    addCyl(trellis, m.r, m.r, m.h, 7, m.mat, [m.x, 1.22, m.z], [m.tilt, 0, m.tilt]);
  }

  // 6. 菜圃劳作道具：防漏木水桶与木耙
  addCyl(trellis, 0.18, 0.15, 0.35, 8, 'WoodWeathered', [2.3, 0.275, 1.4]); // 木水桶
  addCyl(trellis, 0.14, 0.14, 0.02, 8, 'WaterOasis', [2.3, 0.38, 1.4]);     // 桶内水面
  addBox(trellis, 0.04, 0.04, 1.20, 'PalmWood', [-2.4, 0.40, 1.3], [0.3, 0.2, 0.4]); // 倚放的农具木柄
  addBox(trellis, 0.24, 0.04, 0.08, 'WoodWeathered', [-2.4, 0.15, 1.3]);              // 木耙头

  yard.add(trellis);
  addStandaloneAridYardFence(yard);
  return yard;
}

/* 8. 菜圃C·蓄水瓮渗灌畦 (yard_1_veg */
function buildYardVeggieOasis() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_veggie_oasis';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 两个高起泥砖苗床畦 (每个 5.0 × 2.0，中
  const garden = new THREE.Group();
  garden.position.set(0, 0, 0);

  const beds = [-1.55, 1.55];
  for (const bz of beds) {
    const bed = new THREE.Group();
    bed.position.set(0, 0, bz);

    // 1. 泥砖边框 (4 面封闭泥砖围埂，不使用实心底
    const wallH = 0.30;
    const wallY = 0.10 + wallH / 2; // 0.25，顶标高 0.40
    // 南北长埂 (长 5.0m, 厚 0.20m)
    addBox(bed, 5.0, wallH, 0.20, 'MudBrick', [0, wallY, 0.90]);
    addBox(bed, 5.0, wallH, 0.20, 'MudBrick', [0, wallY, -0.90]);
    // 东西短埂 (长 1.60m, 厚 0.20m)
    addBox(bed, 0.20, wallH, 1.60, 'MudBrick', [-2.40, wallY, 0]);
    addBox(bed, 0.20, wallH, 1.60, 'MudBrick', [2.40, wallY, 0]);

    // 2. 内部肥沃深色菜土 (内嵌于围埂中，表面标高
    const soilH = 0.25;
    const soilY = 0.10 + soilH / 2; // 0.225，底标高 0.10，顶标高 0.35
    addBox(bed, 4.56, soilH, 1.56, 'MudBrickDark', [0, soilY, 0]);

    // 3. 中央半埋多孔陶水瓮 (Olla 渗水微灌系统
    addCyl(bed, 0.38, 0.28, 0.58, 8, 'CeramicClay', [0, 0.45, 0]);
    addCyl(bed, 0.32, 0.32, 0.05, 8, 'WoodWeathered', [0, 0.765, 0]); // 木盖

    // 4. 畦中整齐排布洋葱与大蒜苗
    for (let c = -1.8; c <= 1.8; c += 0.9) {
      if (Math.abs(c) < 0.4) continue; // 避开陶瓮
      // 露出泥面的紫红洋葱头 (半埋在土壤中，底 0.34
      addCyl(bed, 0.08, 0.08, 0.08, 6, 'VegOnion', [c, 0.38, -0.4]);
      addCyl(bed, 0.08, 0.08, 0.08, 6, 'VegOnion', [c, 0.38, 0.4]);
      // 葱蒜青翠嫩苗 (从葱头顶端抽出)
      addCone(bed, 0.14, 0.22, 5, 'VegGreen', [c, 0.49, -0.4]);
      addCone(bed, 0.14, 0.22, 5, 'VegGreen', [c, 0.49, 0.4]);
    }
    garden.add(bed);
  }

  // 苗床旁置小锄头与粗陶水瓮
  addBox(garden, 0.03, 0.03, 0.90, 'PalmWood', [2.8, 0.35, 0], [0.3, 0, 0]);
  addBox(garden, 0.15, 0.08, 0.04, 'IronMetal', [2.8, 0.15, -0.3]);
  addCyl(garden, 0.30, 0.20, 0.65, 8, 'CeramicClay', [-2.8, 0.425, 0]);

  yard.add(garden);
  addStandaloneAridYardFence(yard);
  return yard;
}

/* 9. 石制工具台 (yard_1_stonewor */
function buildYardStonework() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_stonework';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 厚重黄砂岩大型石匠工作台 (占地 2.8 × 1.
  const bench = new THREE.Group();
  bench.position.set(0, 0, 0);

  // 两侧厚石墩支撑
  addBox(bench, 0.55, 0.70, 1.2, 'StoneSand', [-1.0, 0.45, 0]);
  addBox(bench, 0.55, 0.70, 1.2, 'StoneSand', [1.0, 0.45, 0]);
  // 坚厚黄砂岩台面
  addBox(bench, 2.9, 0.18, 1.5, 'StoneSand', [0, 0.89, 0]);

  // 台面上工具：石砧、青铜/铁凿、石锤、磨刀石与水钵
  // 石砧
  addBox(bench, 0.45, 0.22, 0.45, 'StoneBasalt', [-0.7, 1.09, 0]);
  // 凿子
  addCyl(bench, 0.02, 0.02, 0.28, 4, 'IronMetal', [-0.2, 0.99, 0.3], [0, 0, Math.PI / 2]);
  addCyl(bench, 0.02, 0.02, 0.28, 4, 'BronzeMetal', [-0.2, 0.99, 0.15], [0, 0, Math.PI / 2]);
  // 木柄石锤
  addBox(bench, 0.12, 0.14, 0.24, 'StoneBasalt', [0.3, 1.05, 0]);
  addCyl(bench, 0.025, 0.025, 0.45, 4, 'WoodWeathered', [0.3, 1.05, -0.2], [Math.PI / 2, 0, 0]);
  // 研磨水钵与磨刀石
  addCyl(bench, 0.20, 0.15, 0.15, 8, 'StoneSand', [0.9, 1.05, -0.2]);
  addBox(bench, 0.12, 0.06, 0.28, 'StoneBasalt', [0.8, 1.01, 0.3]);
  yard.add(bench);

  // 台旁整齐码放的晒干泥砖垛与已切方石块
  const stonePiles = new THREE.Group();
  stonePiles.position.set(-1.8, 0, 2.0);
  addBox(stonePiles, 1.6, 0.65, 0.9, 'MudBrick', [0, 0.425, 0]); // 泥砖堆
  addBox(stonePiles, 0.9, 0.45, 0.8, 'StoneSand', [1.6, 0.325, 0]); // 砂岩块
  yard.add(stonePiles);

  addStandaloneAridYardFence(yard);
  return yard;
}

/* 10. 露天锻炉 (yard_1_forge) */
function buildYardForge() {
  const yard = new THREE.Group();
  yard.name = 'house_1003_yard_1_forge';
  addBox(yard, 8.0, 0.10, 8.0, 'SandGround', [0, 0.05, 0]);

  // 露天泥砖高温锻炉/圆拱熔炉 (直径 1.6m，高
  const forge = new THREE.Group();
  forge.position.set(-1.2, 0, -1.0);
  addCyl(forge, 0.85, 0.95, 0.85, 10, 'MudBrick', [0, 0.525, 0]); // 炉身
  addCone(forge, 0.88, 0.75, 10, 'MudBrickDark', [0, 1.325, 0]); // 炉顶穹顶
  // 拱形炉膛口与焦炭底床
  addBox(forge, 0.55, 0.45, 0.30, 'InteriorVoid', [0, 0.45, 0.75]);
  addBox(forge, 0.45, 0.18, 0.25, 'ForgeCoal', [0, 0.28, 0.72]); // 焦炭底床
  addSocket(forge, 'socket_fire', [0, 0.38, 0.72]); // 锻炉火焰起燃挂载点

  // 双皮风箱 (Leather pot bellows
  const bellows = new THREE.Group();
  bellows.position.set(0.9, 0, -0.4);
  addCyl(bellows, 0.32, 0.35, 0.45, 8, 'CeramicClay', [-0.3, 0.325, 0]); // 风箱罐
  addCyl(bellows, 0.32, 0.35, 0.45, 8, 'CeramicClay', [0.3, 0.325, 0]);
  // 输风陶管接入炉口
  addCyl(bellows, 0.04, 0.04, 0.9, 4, 'CeramicClay', [-0.6, 0.25, -0.4], [0, 0.7, 0]);
  forge.add(bellows);
  yard.add(forge);

  // 硬木大树桩上的重铁砧 (Anvil)
  const anvilGroup = new THREE.Group();
  anvilGroup.position.set(1.2, 0, 0.5);
  addCyl(anvilGroup, 0.45, 0.48, 0.65, 8, 'WoodWeathered', [0, 0.425, 0]); // 树桩
  // 铁砧 (底座、腰部、砧台面与砧角)
  addBox(anvilGroup, 0.42, 0.15, 0.65, 'IronMetal', [0, 0.825, 0]);
  addBox(anvilGroup, 0.32, 0.18, 0.85, 'IronMetal', [0, 0.99, 0]);
  addCone(anvilGroup, 0.12, 0.28, 6, 'IronMetal', [0, 0.99, 0.52], [Math.PI / 2, 0, 0]); // 尖砧角
  yard.add(anvilGroup);

  // 淬水冷却石水槽
  const trough = new THREE.Group();
  trough.position.set(1.2, 0, -1.4);
  addBox(trough, 1.4, 0.40, 0.65, 'StoneSand', [0, 0.30, 0]);
  addBox(trough, 1.2, 0.18, 0.45, 'WaterOasis', [0, 0.41, 0]); // 清澈淬火水
  yard.add(trough);

  // 木炭焦炭堆与锻工工具
  const coal = new THREE.Group();
  coal.position.set(-1.6, 0, 1.4);
  addCone(coal, 0.75, 0.45, 8, 'ForgeCoal', [0, 0.325, 0]); // 碎炭堆
  // 长柄锻锤与铁钳斜靠炭堆
  addCyl(coal, 0.02, 0.02, 0.75, 4, 'PalmWood', [0.4, 0.35, 0.2], [0.4, 0, 0]);
  addBox(coal, 0.08, 0.10, 0.18, 'IronMetal', [0.4, 0.65, 0.3]);
  yard.add(coal);

  addStandaloneAridYardFence(yard);
  return yard;
}

// 7. 门单位实例化 (3 种，2.2 × 2.2

/* 1. 木板门 (door_1_wooden) */
function buildDoorWooden() {
  const door = new THREE.Group();
  door.name = 'house_1003_door_1_wooden';

  const w = 2.20;
  const h = 2.20;
  const jambT = 0.14;
  const jambD = 0.24;

  // 1. 深色老木门框
  addBox(door, jambT, h, jambD, 'WoodDark', [-w / 2 + jambT / 2, h / 2, 0]);
  addBox(door, jambT, h, jambD, 'WoodDark', [w / 2 - jambT / 2, h / 2, 0]);
  addBox(door, w, 0.18, jambD, 'WoodDark', [0, h - 0.09, 0]); // 门楣
  addBox(door, w, 0.12, jambD, 'WoodDark', [0, 0.06, 0]);     // 门槛

  // 2. 双开厚实风化木拼板门扇 (厚度 0.08m)
  const leafW = (w - jambT * 2 - 0.02) / 2;
  const leafH = h - 0.18 - 0.12;
  const leafY = 0.12 + leafH / 2;

  // 左门扇
  const leftLeaf = new THREE.Group();
  leftLeaf.position.set(-leafW / 2 - 0.01, leafY, 0);
  addBox(leftLeaf, leafW, leafH, 0.07, 'WoodWeathered', [0, 0, 0]);
  // 斜向加固穿带
  addBox(leftLeaf, leafW * 0.9, 0.10, 0.09, 'PalmWood', [0, leafH * 0.3, 0.01]);
  addBox(leftLeaf, leafW * 0.9, 0.10, 0.09, 'PalmWood', [0, -leafH * 0.3, 0.01]);
  addBox(leftLeaf, 0.10, leafH * 0.75, 0.09, 'PalmWood', [0, 0, 0.01], [0, 0, 0.45]);
  // 青铜拉环
  addCyl(leftLeaf, 0.06, 0.06, 0.02, 8, 'BronzeMetal', [leafW * 0.35, 0, 0.05], [Math.PI / 2, 0, 0]);
  door.add(leftLeaf);

  // 右门扇
  const rightLeaf = new THREE.Group();
  rightLeaf.position.set(leafW / 2 + 0.01, leafY, 0);
  addBox(rightLeaf, leafW, leafH, 0.07, 'WoodWeathered', [0, 0, 0]);
  addBox(rightLeaf, leafW * 0.9, 0.10, 0.09, 'PalmWood', [0, leafH * 0.3, 0.01]);
  addBox(rightLeaf, leafW * 0.9, 0.10, 0.09, 'PalmWood', [0, -leafH * 0.3, 0.01]);
  addBox(rightLeaf, 0.10, leafH * 0.75, 0.09, 'PalmWood', [0, 0, 0.01], [0, 0, -0.45]);
  addCyl(rightLeaf, 0.06, 0.06, 0.02, 8, 'BronzeMetal', [-leafW * 0.35, 0, 0.05], [Math.PI / 2, 0, 0]);
  door.add(rightLeaf);

  return door;
}

/* 2. 骨头装饰木板门 (door_1_bone) */
function buildDoorBone() {
  const door = buildDoorWooden();
  door.name = 'house_1003_door_1_bone';

  // 正中央门楣上方与门扇上镶嵌干旱区动物头骨与兽角 (
  const skull = new THREE.Group();
  skull.position.set(0, 1.25, 0.08);

  // 头骨中央骨块
  addCone(skull, 0.14, 0.28, 6, 'BoneWhite', [0, 0, 0], [Math.PI, 0, 0]);
  // 左右弯角
  addCone(skull, 0.05, 0.45, 5, 'BoneWhite', [-0.24, 0.12, 0], [0, 0, -0.85]);
  addCone(skull, 0.05, 0.45, 5, 'BoneWhite', [0.24, 0.12, 0], [0, 0, 0.85]);
  // 门面上镶嵌两排兽牙与骨钉饰
  for (let i = -2; i <= 2; i++) {
    const y = i * 0.32;
    addCone(skull, 0.03, 0.08, 4, 'BoneWhite', [-0.65, y - 0.1, 0], [Math.PI / 2, 0, 0]);
    addCone(skull, 0.03, 0.08, 4, 'BoneWhite', [0.65, y - 0.1, 0], [Math.PI / 2, 0, 0]);
  }
  door.add(skull);

  return door;
}

/* 3. 叶片装饰木板门 (door_1_leaf) */
function buildDoorLeaf() {
  const door = buildDoorWooden();
  door.name = 'house_1003_door_1_leaf';

  // 门楣与门扇编织绿洲棕榈长叶与芦苇草绳花环
  const foliage = new THREE.Group();
  foliage.position.set(0, 1.25, 0.08);

  // 门楣上方芦苇草席横饰带
  addBox(foliage, 1.8, 0.14, 0.06, 'ReedThatch', [0, 0.78, 0]);

  // 门中心垂挂椰枣棕榈长叶 (采用统一 addUnif
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    addUnifiedPetal(foliage, [0, 0.05, 0], ang, 0.48, 0.22, 'PalmGreen', { pitch: 0.15 });
  }
  // 中央草编圆结
  addCyl(foliage, 0.14, 0.14, 0.06, 8, 'ReedThatch', [0, 0.05, 0.02], [Math.PI / 2, 0, 0]);

  door.add(foliage);
  return door;
}

// 8. 组合装配核心逻辑 (16x16 智能连通干旱

function createMergedAridPerimeterWall(yardSlots, gaps = []) {
  const wallGroup = new THREE.Group();
  wallGroup.name = 'compound_perimeter_mudwall';
  const wallH = 1.15;
  const wallY = 0.10 + wallH / 2;
  const capY = 0.10 + wallH + 0.06;
  const segments = buildYardWallSegments(yardSlots, gaps);

  for (const seg of segments) {
    const isX = seg.s[0] > seg.s[1];
    const w = isX ? seg.s[0] : 0.28;
    const d = isX ? 0.28 : seg.s[1];
    const capW = isX ? seg.s[0] + 0.15 : 0.32;
    const capD = isX ? 0.32 : seg.s[1] + 0.15;

    addBox(wallGroup, w, 0.20, d, 'MudBase', [seg.p[0], 0.20, seg.p[2]]);
    addBox(wallGroup, w, wallH - 0.20, d * 0.92, 'MudBrick', [seg.p[0], wallY + 0.10, seg.p[2]]);
    addBox(wallGroup, capW, 0.12, capD, 'MudBrickDark', [seg.p[0], capY, seg.p[2]]);
  }

  const yardSet = new Set(yardSlots);
  const cornerCoords = [];
  if (yardSet.has('TL')) cornerCoords.push([-7.85, -7.85]);
  if (yardSet.has('TR')) cornerCoords.push([7.85, -7.85]);
  if (yardSet.has('BL')) cornerCoords.push([-7.85, 7.85]);
  if (yardSet.has('BR')) cornerCoords.push([7.85, 7.85]);
  for (const [cx, cz] of cornerCoords) {
    addBox(wallGroup, 0.42, 1.38, 0.42, 'MudBrickDark', [cx, 0.10 + 0.69, cz]);
  }
  return wallGroup;
}

function createCompoundAridRoomBridges(roomSlots) {
  const bridges = new THREE.Group();
  bridges.name = 'compound_arid_bridges';
  const roomSet = new Set(roomSlots);

  // (1) 北排并联 (TL + TR)
  if (roomSet.has('TL') && roomSet.has('TR')) {
    addBox(bridges, 0.8, 0.10, 8.0, 'SandGround', [0, 0.05, -4]);
    addBox(bridges, 0.8, 0.15, 6.8, 'MudBase', [0, 0.125, -4]);
    addBox(bridges, 0.8, 0.10, 6.4, 'MudBrick', [0, 0.25, -4]);
    addBox(bridges, 0.84, 0.16, 6.6, 'RoofClay', [0, 2.44, -4]);

    // 北外墙缝合与女儿墙 (宽 1.0, 高 2.16,
    addBox(bridges, 1.0, 2.16, 0.36, 'MudBrick', [0, 1.28, -7.4]);
    addBox(bridges, 1.0, 0.42, 0.28, 'MudBrick', [0, 2.73, -7.44]);
    addBox(bridges, 1.0, 0.06, 0.32, 'MudBrickDark', [0, 2.97, -7.44]);

    // 南庭院内墙缝合与女儿墙 (若南侧不全为房)
    if (!roomSet.has('BL') || !roomSet.has('BR')) {
      addBox(bridges, 1.0, 2.16, 0.36, 'MudBrick', [0, 1.28, -0.6]);
      addBox(bridges, 1.0, 0.42, 0.28, 'MudBrick', [0, 2.73, -0.56]);
      addBox(bridges, 1.0, 0.06, 0.32, 'MudBrickDark', [0, 2.97, -0.56]);
    }
  }

  // (2) 南排并联 (BL + BR)
  if (roomSet.has('BL') && roomSet.has('BR')) {
    addBox(bridges, 0.8, 0.10, 8.0, 'SandGround', [0, 0.05, 4]);
    addBox(bridges, 0.8, 0.15, 6.8, 'MudBase', [0, 0.125, 4]);
    addBox(bridges, 0.8, 0.10, 6.4, 'MudBrick', [0, 0.25, 4]);
    addBox(bridges, 0.84, 0.16, 6.6, 'RoofClay', [0, 2.44, 4]);

    // 南外墙缝合与女儿墙
    addBox(bridges, 1.0, 2.16, 0.36, 'MudBrick', [0, 1.28, 7.4]);
    addBox(bridges, 1.0, 0.42, 0.28, 'MudBrick', [0, 2.73, 7.44]);
    addBox(bridges, 1.0, 0.06, 0.32, 'MudBrickDark', [0, 2.97, 7.44]);

    // 北庭院内墙缝合与女儿墙 (若北侧不全为房)
    if (!roomSet.has('TL') || !roomSet.has('TR')) {
      addBox(bridges, 1.0, 2.16, 0.36, 'MudBrick', [0, 1.28, 0.6]);
      addBox(bridges, 1.0, 0.42, 0.28, 'MudBrick', [0, 2.73, 0.56]);
      addBox(bridges, 1.0, 0.06, 0.32, 'MudBrickDark', [0, 2.97, 0.56]);
    }
  }

  // (3) 西列并联 (TL + BL)
  if (roomSet.has('TL') && roomSet.has('BL')) {
    addBox(bridges, 8.0, 0.10, 0.8, 'SandGround', [-4, 0.05, 0]);
    addBox(bridges, 6.8, 0.15, 0.8, 'MudBase', [-4, 0.125, 0]);
    addBox(bridges, 6.4, 0.10, 0.8, 'MudBrick', [-4, 0.25, 0]);
    addBox(bridges, 6.6, 0.16, 0.84, 'RoofClay', [-4, 2.44, 0]);

    // 西外墙缝合与女儿墙
    addBox(bridges, 0.36, 2.16, 1.0, 'MudBrick', [-7.4, 1.28, 0]);
    addBox(bridges, 0.28, 0.42, 1.0, 'MudBrick', [-7.44, 2.73, 0]);
    addBox(bridges, 0.32, 0.06, 1.0, 'MudBrickDark', [-7.44, 2.97, 0]);

    // 东庭院内墙缝合与女儿墙 (若东侧不全为房)
    if (!roomSet.has('TR') || !roomSet.has('BR')) {
      addBox(bridges, 0.36, 2.16, 1.0, 'MudBrick', [-0.6, 1.28, 0]);
      addBox(bridges, 0.28, 0.42, 1.0, 'MudBrick', [-0.56, 2.73, 0]);
      addBox(bridges, 0.32, 0.06, 1.0, 'MudBrickDark', [-0.56, 2.97, 0]);
    }
  }

  // (4) 东列并联 (TR + BR)
  if (roomSet.has('TR') && roomSet.has('BR')) {
    addBox(bridges, 8.0, 0.10, 0.8, 'SandGround', [4, 0.05, 0]);
    addBox(bridges, 6.8, 0.15, 0.8, 'MudBase', [4, 0.125, 0]);
    addBox(bridges, 6.4, 0.10, 0.8, 'MudBrick', [4, 0.25, 0]);
    addBox(bridges, 6.6, 0.16, 0.84, 'RoofClay', [4, 2.44, 0]);

    // 东外墙缝合与女儿墙
    addBox(bridges, 0.36, 2.16, 1.0, 'MudBrick', [7.4, 1.28, 0]);
    addBox(bridges, 0.28, 0.42, 1.0, 'MudBrick', [7.44, 2.73, 0]);
    addBox(bridges, 0.32, 0.06, 1.0, 'MudBrickDark', [7.44, 2.97, 0]);

    // 西庭院内墙缝合与女儿墙 (若西侧不全为房)
    if (!roomSet.has('TL') || !roomSet.has('BL')) {
      addBox(bridges, 0.36, 2.16, 1.0, 'MudBrick', [0.6, 1.28, 0]);
      addBox(bridges, 0.28, 0.42, 1.0, 'MudBrick', [0.56, 2.73, 0]);
      addBox(bridges, 0.32, 0.06, 1.0, 'MudBrickDark', [0.56, 2.97, 0]);
    }
  }

  // (5) 4 房合院中心十字十字核心地坪与天台交汇
  if (roomSlots.length === 4) {
    addBox(bridges, 0.84, 0.16, 0.84, 'RoofClay', [0, 2.44, 0]);
  }

  return bridges;
}

function assembleSmartAridHouse(config, registry) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const positions = {
    TL: [-4, 0, -4],
    TR: [4, 0, -4],
    BL: [-4, 0, 4],
    BR: [4, 0, 4],
  };

  const slots = config.slots;
  const roomSlots = [];
  const yardSlots = [];

  for (const [slot, unitId] of Object.entries(slots)) {
    const isRoom = unitId.includes('_room_') || unitId.startsWith('room_') || registry[unitId]?.type === 'room';
    if (isRoom) {
      roomSlots.push(slot);
    } else {
      yardSlots.push(slot);
    }
  }

  const roomClones = new Map();

  // 1. 克隆并放置四个单元
  for (const [slot, unitId] of Object.entries(slots)) {
    const orig = registry[unitId].mesh;
    const clone = orig.clone(true);
    clone.name = `${slot}_${unitId}`;
    const isRoom = unitId.includes('_room_') || unitId.startsWith('room_') || registry[unitId]?.type === 'room';

    if (isRoom) {
      roomClones.set(slot, clone);
      const roof = clone.getObjectByName('unit_roof');

      // 移除相邻房之间的内侧实墙与女儿墙隔断，使平顶天台与
      if (slot === 'TL') {
        if (roomSlots.includes('TR')) {
          const w = clone.getObjectByName('wall_east');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_east') || clone.getObjectByName('parapet_east');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
        if (roomSlots.includes('BL')) {
          const w = clone.getObjectByName('wall_south');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_south') || clone.getObjectByName('parapet_south');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
      } else if (slot === 'TR') {
        if (roomSlots.includes('TL')) {
          const w = clone.getObjectByName('wall_west');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_west') || clone.getObjectByName('parapet_west');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
        if (roomSlots.includes('BR')) {
          const w = clone.getObjectByName('wall_south');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_south') || clone.getObjectByName('parapet_south');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
      } else if (slot === 'BL') {
        if (roomSlots.includes('BR')) {
          const w = clone.getObjectByName('wall_east');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_east') || clone.getObjectByName('parapet_east');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
        if (roomSlots.includes('TL')) {
          const w = clone.getObjectByName('wall_north');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_north') || clone.getObjectByName('parapet_north');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
      } else if (slot === 'BR') {
        if (roomSlots.includes('BL')) {
          const w = clone.getObjectByName('wall_west');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_west') || clone.getObjectByName('parapet_west');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
        if (roomSlots.includes('TR')) {
          const w = clone.getObjectByName('wall_north');
          if (w) (w.removeFromParent?.() || clone.remove(w));
          const p = roof?.getObjectByName('parapet_north') || clone.getObjectByName('parapet_north');
          if (p) (p.removeFromParent?.() || p.parent?.remove(p));
        }
      }
    } else {
      // 院单元：移除自带的四方小围栏，改由外围合并泥砖矮墙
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

  const chosenDoorDef = registry[config.door];

  for (const [slot, clone] of roomClones.entries()) {
    const slotDoors = plannedBySlot.get(slot) || [];
    const activeWalls = new Set(slotDoors.map((d) => d.wall));
    const roomPlan = layout.rooms.find((r) => r.slot === slot);
    const mergedWalls = new Set(roomPlan?.mergedWalls || []);

    // 除了开门墙与合并墙以外的其余墙面，一律封闭为泥砖实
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

  // 3. 生成相邻房单元平顶露台自然连通天桥与基础填补
  if (roomSlots.length > 1) {
    compound.add(createCompoundAridRoomBridges(roomSlots));
  }

  // 4. 生成智能合并外围连续泥砖矮围墙 (单屋格局主
  if (yardSlots.length > 0) {
    compound.add(createMergedAridPerimeterWall(yardSlots, layout.yardWallGaps));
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
    // 5 种外侧装饰不同平顶房屋（楼顶有不同的用途）
    house_1003_room_1_living: { mesh: buildRoomLiving(), nameZh: '纳凉天棚起居房', type: 'room', size: [8, 8], desc: '起居主房，楼顶设粗木芦苇遮阳凉棚、席垫、木榻席与纳凉陶罐；外立面设登顶木梯与出挑棕榈梁头' },
    house_1003_room_1_granary: { mesh: buildRoomGranary(), nameZh: '晒谷粮仓平顶房', type: 'room', size: [8, 8], desc: '粮储仓房，楼顶设双座圆顶泥胚小粮仓、大圆草席晒麦堆与扬谷铲；外墙挂风干谷物穗串与麻袋' },
    house_1003_room_1_terrace: { mesh: buildRoomTerrace(), nameZh: '祭祀观星平顶房', type: 'room', size: [8, 8], desc: '祭祀静修房，楼顶设方石祭坛/日晷仪、四方青铜香炉火盆与神庙城垛女儿墙；外墙设泥砖几何壁龛与避光光缝' },
    house_1003_room_1_workshop: { mesh: buildRoomWorkshop(), nameZh: '染织工坊平顶房', type: 'room', size: [8, 8], desc: '纺织作坊，楼顶设双木柱缠线架、晾晒米白与土红亚麻布匹、陶线钵；外墙挑出遮阳横木悬挂亚麻布帘' },
    house_1003_room_1_bakery: { mesh: buildRoomBakery(), nameZh: '烘烤炊事平顶房', type: 'room', size: [8, 8], desc: '炊事厨居，楼顶设编织大圆盘晾晒椰枣干与排烟通气孔；外墙砌有带炭火红光的圆拱泥砖烤炉与大双耳储水陶瓮' },

    // 10 种干旱区院落设施
    house_1003_yard_1_woodrack: { mesh: buildYardWoodrack(), nameZh: '木材架', type: 'yard', size: [8, 8], desc: '4柱棕榈草棚木料架，分层码放沙漠原木与柴火堆，树桩砧木插铁斧与手锯' },
    house_1003_yard_1_dryingrack: { mesh: buildYardDryingrack(), nameZh: '晾晒架', type: 'yard', size: [8, 8], desc: '高挑双跨晾架挂肉干、干鱼、大蒜洋葱串与药草束，地面置大编织晒席晒椰枣' },
    house_1003_yard_1_livestock_pen_a: { mesh: buildYardLivestockPenA(), nameZh: '牲畜棚A(棕榈棚)', type: 'yard', size: [8, 8], desc: '原木立柱与单坡棕榈叶遮阳棚、干草垫层、悬挂草料架、水槽与拴牲桩（无生灵模型）' },
    house_1003_yard_1_livestock_pen_b: { mesh: buildYardLivestockPenB(), nameZh: '牲畜棚B(泥砖圈)', type: 'yard', size: [8, 8], desc: '泥砖矮墙圈栏、转角泥砖避暑棚、整石开凿深水槽与食槽、清扫草料叉（无生灵模型）' },
    house_1003_yard_1_livestock_pen_c: { mesh: buildYardLivestockPenC(), nameZh: '牲畜棚C(大牲口棚)', type: 'yard', size: [8, 8], desc: '高大原木排架骆驼/驴遮凉棚、高架长食槽、砂岩大水盆与拴系铜环（无生灵模型）' },
    house_1003_yard_1_veggie_grid: { mesh: buildYardVeggieGrid(), nameZh: '菜圃A(方格水渠灌溉)', type: 'yard', size: [8, 8], desc: '干旱泥砖经典方格泥埂网格畦、引水明渠与青翠阔叶菜、打水陶罐与泥铲' },
    house_1003_yard_1_veggie_trellis: { mesh: buildYardVeggieTrellis(), nameZh: '菜圃B(遮阴搭架瓜圃)', type: 'yard', size: [8, 8], desc: '棕榈搭架人字遮荫架、攀爬藤蔓悬挂沙漠甜瓜与豆角、湿润垄沟与木桶' },
    house_1003_yard_1_veggie_oasis: { mesh: buildYardVeggieOasis(), nameZh: '菜圃C(蓄水瓮渗灌畦)', type: 'yard', size: [8, 8], desc: '泥砖高起苗床、中央半埋微灌渗水大陶瓮(Olla)、紫红洋葱与细香葱草药' },
    house_1003_yard_1_stonework: { mesh: buildYardStonework(), nameZh: '石制工具台', type: 'yard', size: [8, 8], desc: '厚重黄砂岩工作大案、石砧、青铜/铁凿、石锤、磨石与水钵、堆叠石砖料' },
    house_1003_yard_1_forge: { mesh: buildYardForge(), nameZh: '露天锻炉', type: 'yard', size: [8, 8], desc: '泥砖圆拱熔炉透出红热炭火、双皮风箱送风、坚木墩上重铁砧、石水槽、木炭堆与锻铁工具' },

    house_1003_door_1_wooden: { mesh: buildDoorWooden(), nameZh: '木板门', type: 'door', size: [2.2, 2.2, 0.24], desc: '沙漠风化原木厚拼板双开门、斜向加固穿带、老深木门框与青铜拉环' },
    house_1003_door_1_bone: { mesh: buildDoorBone(), nameZh: '骨头装饰木板门', type: 'door', size: [2.2, 2.2, 0.24], desc: '木板门正中央镶嵌古代干旱区野牛/羚羊头骨与兽角，边缘配骨钉与兽牙饰件' },
    house_1003_door_1_leaf: { mesh: buildDoorLeaf(), nameZh: '叶片装饰木板门', type: 'door', size: [2.2, 2.2, 0.24], desc: '木板门面编织捆扎绿洲椰枣棕榈长叶与芦苇草绳花环，自然野趣' },
  };
}

async function main() {
  console.log('=== 开始构建 16x16 古代干旱区平顶房屋 (house_1003) 低模模型套件 ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }
  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_1003',
      name: '古代干旱区平顶房屋 Low Poly 组合模型套件 (house_1003)',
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

    console.log(`[OK] ${id.padEnd(35)} | ${def.nameZh.padEnd(16)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入 manifest.json
  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已生成: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== house_1003 古代干旱区平顶房屋全部模型已完美生成并导出！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
