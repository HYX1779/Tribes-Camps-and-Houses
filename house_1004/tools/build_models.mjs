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

console.log(`[house_1004] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (白垩平顶/海滨海滨白垩灰泥与红陶
const MAT_DEFS = {
  GroundMed: { color: 0xC4B296, roughness: 0.98, metalness: 0.01, desc: '白垩平顶沿海砂石土地面' },
  LimestoneBase: { color: 0xB5ADA0, roughness: 0.92, metalness: 0.04, desc: '浅暖灰石灰岩基础台基/石阶' },
  WallStuccoWhite: { color: 0xF3F1EB, roughness: 0.92, metalness: 0.02, desc: '石灰白垩抹灰外墙' },
  WallPlasterWarm: { color: 0xE5DCCD, roughness: 0.94, metalness: 0.02, desc: '浅暖米色抹灰' },
  TerracottaRoof: { color: 0xBA6F48, roughness: 0.90, metalness: 0.02, desc: '红陶平顶天台地面与压顶' },
  DomeBlue: { color: 0x2A6592, roughness: 0.85, metalness: 0.02, desc: '海滨蔚蓝穹顶' },
  DomeWhite: { color: 0xEDEAE1, roughness: 0.90, metalness: 0.02, desc: '古典白垩穹顶/圆顶环带' },
  WoodOlive: { color: 0x6E583E, roughness: 0.84, metalness: 0.08, desc: '风化橄榄原木梁柱/花架' },
  WoodDark: { color: 0x3D2E1E, roughness: 0.86, metalness: 0.10, desc: '老深木/门框/窗棂' },
  WoodPlank: { color: 0x886F51, roughness: 0.82, metalness: 0.06, desc: '木板材/案台/桌凳' },
  ReedMat: { color: 0xCDB072, roughness: 0.92, metalness: 0.0, desc: '编织芦苇遮阳席/晒垫/干草' },
  LinenWhite: { color: 0xEEE7D8, roughness: 0.90, metalness: 0.02, desc: '天然亚麻遮阳篷布/麻袋' },
  TerracottaClay: { color: 0xB55734, roughness: 0.82, metalness: 0.04, desc: '红陶双耳瓮/陶盆/陶灶' },
  BronzeMetal: { color: 0xA4793F, roughness: 0.48, metalness: 0.50, desc: '古代青铜盾牌/火盆/环' },
  IronDark: { color: 0x2C2C2C, roughness: 0.45, metalness: 0.60, desc: '锻铁/铁砧/铁斧/铁锅' },
  PlantLeaf: { color: 0x587238, roughness: 0.80, metalness: 0.0, desc: '橄榄叶/常春藤叶片' },
  PlantVine: { color: 0x41542A, roughness: 0.82, metalness: 0.0, desc: '攀爬藤蔓主枝' },
  PlantFlower: { color: 0xE87D92, roughness: 0.75, metalness: 0.0, desc: '沿海粉红山花' },
  FlowerGold: { color: 0xEDB83B, roughness: 0.70, metalness: 0.0, desc: '金黄花蕊/金花' },
  DyePurple: { color: 0x581C65, roughness: 0.80, metalness: 0.05, desc: '推罗紫染液' },
  DyeIndigo: { color: 0x1E4268, roughness: 0.80, metalness: 0.05, desc: '海滨蓝染液' },
  DyeCrimson: { color: 0x8B2222, roughness: 0.80, metalness: 0.05, desc: '茜草红染液' },
  SeafoodSilver: { color: 0x8CA1A8, roughness: 0.55, metalness: 0.20, desc: '银光鲜海鱼' },
  SeafoodDark: { color: 0x364856, roughness: 0.60, metalness: 0.15, desc: '风干咸鱼/墨鱼' },
  WaterClean: { color: 0x38687A, roughness: 0.20, metalness: 0.20, desc: '蓄水槽清澈海水' },
  ForgeCoal: { color: 0x222222, roughness: 0.95, metalness: 0.05, desc: '锻炉炭火底床' },
  InteriorVoid: { color: 0x161311, roughness: 1.0, metalness: 0.0, desc: '室内暗部遮挡板' },
  VegTurnip: { color: 0xECEAE4, roughness: 0.75, metalness: 0.0, desc: '大蒜白皮' },
  OliveFruit: { color: 0x2E2C33, roughness: 0.60, metalness: 0.05, desc: '黑紫橄榄果' },
};

const MATERIALS = {};
for (const [name, def] of Object.entries(MAT_DEFS)) {
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.roughness,
    metalness: def.metalness,
    flatShading: true,
    side: (name === 'PlantLeaf' || name === 'PlantFlower' || name === 'LinenWhite') ? THREE.DoubleSide : THREE.FrontSide,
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
    ...base, ...left, ...tip,
    ...tip, ...right, ...base,
    ...base, ...tip, ...left,
    ...base, ...right, ...tip,
  ]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCoastalWindow(group, w, h, d, pos, rot = [0, 0, 0], options = {}) {
  const sub = new THREE.Group();
  sub.position.set(...pos);
  sub.rotation.set(...rot);

  // 内部深色避光板
  addBox(sub, w - 0.04, h - 0.04, 0.02, 'InteriorVoid', [0, 0, -0.04]);

  // 外框木质/石质窗套
  const fThick = 0.08;
  addBox(sub, w, fThick, d, 'WoodDark', [0, h / 2 - fThick / 2, 0]);
  addBox(sub, w, fThick, d, 'WoodDark', [0, -h / 2 + fThick / 2, 0]);
  addBox(sub, fThick, h - fThick * 2, d, 'WoodDark', [-w / 2 + fThick / 2, 0, 0]);
  addBox(sub, fThick, h - fThick * 2, d, 'WoodDark', [w / 2 - fThick / 2, 0, 0]);

  // 竖向青铜/深木防盗窗棂
  const bars = options.bars ?? 2;
  for (let i = 1; i <= bars; i++) {
    const t = (i / (bars + 1)) * 2 - 1;
    addCyl(sub, 0.02, 0.02, h - fThick * 2, 4, 'BronzeMetal', [t * (w / 2 - fThick), 0, 0]);
  }

  group.add(sub);
  return sub;
}

function addCoastalDoorway(group, pos = [0, 1.28, 3.4], rot = [0, 0, 0]) {
  const doorway = new THREE.Group();
  doorway.name = 'airtight_unbolted_door';
  doorway.position.set(...pos);
  doorway.rotation.set(...rot);

  const frameW = 2.20;
  const frameH = 2.16;
  const jambThick = 0.14;
  const jambDepth = 0.38;

  // 门套与过梁 (老深木与石灰石相交)
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [-frameW / 2 + jambThick / 2, 0, 0]);
  addBox(doorway, jambThick, frameH, jambDepth, 'WoodDark', [frameW / 2 - jambThick / 2, 0, 0]);
  addBox(doorway, frameW, 0.16, jambDepth + 0.02, 'WoodDark', [0, frameH / 2 - 0.08, 0]); // 门楣额枋
  addBox(doorway, frameW, 0.12, jambDepth + 0.02, 'WoodDark', [0, -frameH / 2 + 0.06, 0]); // 门槛

  // 内部深色止口背板
  addBox(doorway, frameW - 0.18, frameH - 0.18, 0.04, 'InteriorVoid', [0, 0, -0.08]);

  // 门扇挂点：标准 socket_door
  const doorSocket = new THREE.Group();
  doorSocket.name = 'socket_door';
  doorSocket.position.set(0, -1.12, 0.04);
  doorway.add(doorSocket);

  group.add(doorway);
  return doorway;
}

// 3. 房单元主体墙架构建 (8x8 单元，白垩平顶

function buildRoomBaseStructure(name) {
  const group = new THREE.Group();
  group.name = name;

  // 1. 地面与石灰岩台基
  const fGroup = new THREE.Group();
  fGroup.name = 'foundation';
  // (1) 基础地面：8.0 × 0.10 × 8.0
  addBox(fGroup, 8.0, 0.10, 8.0, 'GroundMed', [0, 0.05, 0]);
  // (2) 房屋石灰岩台基：7.2 × 0.15 ×
  addBox(fGroup, 7.2, 0.15, 7.2, 'LimestoneBase', [0, 0.125, 0]);
  group.add(fGroup);

  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2; // 1.28
  const beamY = 2.46;

  // 2. 四面白垩抹灰实墙
  // 北侧后墙
  const wallNorth = new THREE.Group();
  wallNorth.name = 'wall_north';
  addBox(wallNorth, 6.44, wallH, 0.36, 'WallStuccoWhite', [0, wallY, -3.4]);
  addBox(wallNorth, 6.44, 0.18, 0.38, 'LimestoneBase', [0, 0.29, -3.4]); // 踢脚线
  addCoastalWindow(wallNorth, 1.2, 0.75, 0.40, [-1.6, 1.65, -3.4], [0, Math.PI, 0], { bars: 2 });
  addCoastalWindow(wallNorth, 1.2, 0.75, 0.40, [1.6, 1.65, -3.4], [0, Math.PI, 0], { bars: 2 });
  group.add(wallNorth);

  // 西侧墙体
  const wallWest = new THREE.Group();
  wallWest.name = 'wall_west';
  addBox(wallWest, 0.36, wallH, 6.44, 'WallStuccoWhite', [-3.4, wallY, 0]);
  addBox(wallWest, 0.38, 0.18, 6.44, 'LimestoneBase', [-3.4, 0.29, 0]);
  addCoastalWindow(wallWest, 1.2, 0.85, 0.40, [-3.4, 1.45, 0], [0, -Math.PI / 2, 0], { bars: 3 });
  group.add(wallWest);

  // 东侧墙体
  const wallEast = new THREE.Group();
  wallEast.name = 'wall_east';
  addBox(wallEast, 0.36, wallH, 6.44, 'WallStuccoWhite', [3.4, wallY, 0]);
  addBox(wallEast, 0.38, 0.18, 6.44, 'LimestoneBase', [3.4, 0.29, 0]);
  addCoastalWindow(wallEast, 1.2, 0.85, 0.40, [3.4, 1.45, 0], [0, Math.PI / 2, 0], { bars: 3 });
  group.add(wallEast);

  // 南侧正门墙体
  const wallSouth = new THREE.Group();
  wallSouth.name = 'wall_south';
  addBox(wallSouth, 2.12, wallH, 0.36, 'WallStuccoWhite', [-2.16, wallY, 3.4]);
  addBox(wallSouth, 2.12, wallH, 0.36, 'WallStuccoWhite', [2.16, wallY, 3.4]);
  addBox(wallSouth, 2.12, 0.18, 0.38, 'LimestoneBase', [-2.16, 0.29, 3.4]);
  addBox(wallSouth, 2.12, 0.18, 0.38, 'LimestoneBase', [2.16, 0.29, 3.4]);
  addCoastalWindow(wallSouth, 0.95, 0.8, 0.40, [-2.16, 1.45, 3.4], [0, 0, 0], { bars: 2 });
  addCoastalWindow(wallSouth, 0.95, 0.8, 0.40, [2.16, 1.45, 3.4], [0, 0, 0], { bars: 2 });
  addCoastalDoorway(wallSouth, [0, wallY, 3.4]);

  // 门前双层石灰岩台阶 (防共面标高)
  const steps = new THREE.Group();
  steps.name = 'entrance_steps';
  addBox(steps, 2.4, 0.12, 0.35, 'LimestoneBase', [0, 0.11, 3.775]);
  addBox(steps, 2.6, 0.09, 0.35, 'LimestoneBase', [0, 0.095, 4.125]);
  wallSouth.add(steps);
  group.add(wallSouth);

  // 3. 出挑橄榄木梁头 (Viga Beams -
  const beamGroup = new THREE.Group();
  beamGroup.name = 'eave_beams';
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.35;
    addCyl(beamGroup, 0.08, 0.08, 0.42, 6, 'WoodOlive', [x, beamY, 3.65], [Math.PI / 2, 0, 0]);
    addCyl(beamGroup, 0.08, 0.08, 0.42, 6, 'WoodOlive', [x, beamY, -3.65], [Math.PI / 2, 0, 0]);
  }
  group.add(beamGroup);

  // 4. 平顶天台结构与白垩女儿墙 (Flat Roo
  const roof = new THREE.Group();
  roof.name = 'unit_roof';

  // 平顶红陶黏土厚楼板 (顶标高 Y = 2.52)
  addBox(roof, 7.16, 0.16, 7.16, 'TerracottaRoof', [0, 2.44, 0]);

  // 四周白垩抹灰女儿墙 (高出屋面 0.42m，顶标高
  const parapetH = 0.42;
  const parapetY = 2.52 + parapetH / 2;

  const parapetNorth = new THREE.Group();
  parapetNorth.name = 'parapet_north';
  addBox(parapetNorth, 7.16, parapetH, 0.28, 'WallStuccoWhite', [0, parapetY, -3.44]);
  addBox(parapetNorth, 7.20, 0.06, 0.32, 'TerracottaRoof', [0, 2.52 + parapetH + 0.03, -3.44]);
  roof.add(parapetNorth);

  const parapetSouth = new THREE.Group();
  parapetSouth.name = 'parapet_south';
  addBox(parapetSouth, 7.16, parapetH, 0.28, 'WallStuccoWhite', [0, parapetY, 3.44]);
  addBox(parapetSouth, 7.20, 0.06, 0.32, 'TerracottaRoof', [0, 2.52 + parapetH + 0.03, 3.44]);
  roof.add(parapetSouth);

  const parapetWest = new THREE.Group();
  parapetWest.name = 'parapet_west';
  addBox(parapetWest, 0.28, parapetH, 6.60, 'WallStuccoWhite', [-3.44, parapetY, 0]);
  addBox(parapetWest, 0.32, 0.06, 6.64, 'TerracottaRoof', [-3.44, 2.52 + parapetH + 0.03, 0]);
  roof.add(parapetWest);

  const parapetEast = new THREE.Group();
  parapetEast.name = 'parapet_east';
  addBox(parapetEast, 0.28, parapetH, 6.60, 'WallStuccoWhite', [3.44, parapetY, 0]);
  addBox(parapetEast, 0.32, 0.06, 6.64, 'TerracottaRoof', [3.44, 2.52 + parapetH + 0.03, 0]);
  roof.add(parapetEast);

  group.add(roof);
  return group;
}

// 4. 六种房单元构建 (5种平顶用途不同 + 1种

/* 1. 纳凉露台起居房: 楼顶设橄榄木遮阳花架(Pe */
function buildRoomLiving() {
  const group = buildRoomBaseStructure('house_1004_room_1_living');
  const roof = group.getObjectByName('unit_roof');

  // (1) 楼顶橄榄木遮阳花架 (Pergola on
  const pergola = new THREE.Group();
  pergola.name = 'prop_pergola';
  pergola.position.set(0, 2.52, 0);

  // 4 根原木立柱
  const posts = [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]];
  for (const [px, pz] of posts) {
    addCyl(pergola, 0.07, 0.07, 2.1, 6, 'WoodOlive', [px, 1.05, pz]);
  }
  // 纵横向大梁
  addBox(pergola, 4.0, 0.10, 0.12, 'WoodOlive', [0, 2.15, -1.8]);
  addBox(pergola, 4.0, 0.10, 0.12, 'WoodOlive', [0, 2.15, 1.8]);
  // 上铺横向密肋椽条
  for (let z = -1.8; z <= 1.8; z += 0.72) {
    addBox(pergola, 0.08, 0.08, 4.0, 'WoodOlive', [0, 2.25, z]);
  }
  // 垂挂淡米白亚麻遮阳篷布 (Linen Canopy
  addBox(pergola, 3.4, 0.02, 2.8, 'LinenWhite', [0, 2.22, 0]);

  // 天台石榻与陶酒瓮
  addBox(pergola, 1.6, 0.35, 0.75, 'LimestoneBase', [-0.8, 0.175, 0.8]);
  addBox(pergola, 1.5, 0.05, 0.70, 'ReedMat', [-0.8, 0.375, 0.8]);
  addCyl(pergola, 0.18, 0.12, 0.45, 6, 'TerracottaClay', [0.8, 0.225, 0.8]);

  roof.add(pergola);

  // (2) 西侧外墙直通平顶的风化木梯 (Access
  const ladder = new THREE.Group();
  ladder.name = 'prop_ladder';
  ladder.position.set(-3.72, 0.20, 0.6);
  ladder.rotation.set(0, -Math.PI / 2, 0.12);
  addCyl(ladder, 0.03, 0.03, 2.8, 4, 'WoodOlive', [-0.25, 1.4, 0]);
  addCyl(ladder, 0.03, 0.03, 2.8, 4, 'WoodOlive', [0.25, 1.4, 0]);
  for (let y = 0.3; y <= 2.6; y += 0.35) {
    addBox(ladder, 0.50, 0.03, 0.04, 'WoodPlank', [0, y, 0]);
  }
  group.add(ladder);

  // (3) 正门侧阶沿立放红陶双耳瓮 (Amphora
  addCyl(group, 0.24, 0.14, 0.75, 8, 'TerracottaClay', [2.5, 0.575, 3.7]);
  addCyl(group, 0.10, 0.08, 0.18, 6, 'TerracottaClay', [2.5, 0.98, 3.7]); // 瓮颈

  return group;
}

/* 2. 晒谷橄榄仓储房: 楼顶设大圆草席晒麦堆与黑紫 */
function buildRoomGranary() {
  const group = buildRoomBaseStructure('house_1004_room_1_granary');
  const roof = group.getObjectByName('unit_roof');

  // (1) 楼顶晒席与农获 (Grain & Oliv
  const dryArea = new THREE.Group();
  dryArea.name = 'prop_grain_terrace';
  dryArea.position.set(0, 2.52, 0);

  // 席 1：金黄小麦晾晒席
  addCyl(dryArea, 1.25, 1.25, 0.02, 8, 'ReedMat', [-1.4, 0.01, -0.6]);
  addCone(dryArea, 0.85, 0.22, 6, 'TerracottaRoof', [-1.4, 0.12, -0.6]); // 金黄麦丘

  // 席 2：黑紫橄榄果晾晒席
  addCyl(dryArea, 1.15, 1.15, 0.02, 8, 'ReedMat', [1.3, 0.01, -0.6]);
  addCyl(dryArea, 0.75, 0.75, 0.06, 6, 'OliveFruit', [1.3, 0.04, -0.6]); // 橄榄果层

  // 扬谷木铲与扎口麻袋
  const shovel = new THREE.Group();
  shovel.position.set(-0.2, 0.02, 1.0);
  shovel.rotation.set(0.1, 0.4, 0);
  addBox(shovel, 0.35, 0.03, 0.45, 'WoodPlank', [0, 0.02, 0]);
  addCyl(shovel, 0.02, 0.02, 1.1, 4, 'WoodOlive', [0, 0.02, -0.7]);
  dryArea.add(shovel);

  addBox(dryArea, 0.45, 0.52, 0.38, 'LinenWhite', [1.4, 0.26, 1.2]);
  addBox(dryArea, 0.40, 0.42, 0.35, 'LinenWhite', [0.85, 0.21, 1.3]);

  roof.add(dryArea);

  // (2) 外檐挂大蒜洋葱串与麦穗 (Hanging
  const eaveHang = new THREE.Group();
  eaveHang.name = 'eave_hangings';
  eaveHang.position.set(0, 2.45, 3.65);
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * 0.25 - 2.0;
    addCyl(eaveHang, 0.03, 0.04, 0.28, 4, 'VegTurnip', [ox, -0.15, 0]);
    addCyl(eaveHang, 0.03, 0.04, 0.28, 4, 'VegTurnip', [ox, -0.38, 0]);
  }
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * 0.22 + 2.0;
    addCone(eaveHang, 0.05, 0.35, 4, 'TerracottaRoof', [ox, -0.25, 0]);
  }
  group.add(eaveHang);

  // 侧边木梯
  const ladder = new THREE.Group();
  ladder.position.set(-3.72, 0.20, 0.6);
  ladder.rotation.set(0, -Math.PI / 2, 0.12);
  addCyl(ladder, 0.03, 0.03, 2.8, 4, 'WoodOlive', [-0.25, 1.4, 0]);
  addCyl(ladder, 0.03, 0.03, 2.8, 4, 'WoodOlive', [0.25, 1.4, 0]);
  for (let y = 0.3; y <= 2.6; y += 0.35) {
    addBox(ladder, 0.50, 0.03, 0.04, 'WoodPlank', [0, y, 0]);
  }
  group.add(ladder);

  return group;
}

/* 3. 观海日晷房: 楼顶设大理石日晷立柱(Sund */
function buildRoomTerrace() {
  const group = buildRoomBaseStructure('house_1004_room_1_terrace');
  const roof = group.getObjectByName('unit_roof');

  // (1) 楼顶日晷与青铜火盆 (Sundial &
  const sundialGroup = new THREE.Group();
  sundialGroup.name = 'prop_sundial';
  sundialGroup.position.set(0, 2.52, 0);

  // 中央古典石灰石日晷台
  addCyl(sundialGroup, 0.35, 0.40, 0.85, 8, 'LimestoneBase', [0, 0.425, 0]);
  addCyl(sundialGroup, 0.42, 0.42, 0.06, 8, 'LimestoneBase', [0, 0.88, 0]); // 晷面
  addBox(sundialGroup, 0.02, 0.22, 0.12, 'BronzeMetal', [0, 0.99, 0], [0.45, 0, 0]); // 青铜晷针

  // 石桌与两张石圆凳
  addCyl(sundialGroup, 0.55, 0.50, 0.65, 8, 'LimestoneBase', [1.5, 0.325, 0.8]);
  addCyl(sundialGroup, 0.22, 0.22, 0.42, 6, 'LimestoneBase', [1.5, 0.21, 1.6]);
  addCyl(sundialGroup, 0.22, 0.22, 0.42, 6, 'LimestoneBase', [2.2, 0.21, 0.8]);

  // 天台角部青铜三脚小火盆 (Bronze Brazi
  const brazierA = new THREE.Group();
  brazierA.position.set(-2.2, 0, -2.2);
  addCyl(brazierA, 0.32, 0.18, 0.30, 6, 'BronzeMetal', [0, 0.55, 0]);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    addCyl(brazierA, 0.03, 0.03, 0.58, 4, 'BronzeMetal', [Math.cos(a) * 0.22, 0.29, Math.sin(a) * 0.22], [0.1 * Math.sin(a), 0, -0.1 * Math.cos(a)]);
  }
  sundialGroup.add(brazierA);

  roof.add(sundialGroup);

  // (2) 正立面圆拱壁龛 (Arched Niche
  const niche = new THREE.Group();
  niche.name = 'wall_niche';
  niche.position.set(-2.16, 1.45, 3.6);
  addBox(niche, 0.45, 0.55, 0.15, 'LimestoneBase', [0, 0, 0]);
  addCyl(niche, 0.08, 0.06, 0.12, 6, 'TerracottaClay', [0, -0.12, 0.05]); // 陶油灯
  group.add(niche);

  // 登顶梯
  const ladder = new THREE.Group();
  ladder.position.set(-3.72, 0.20, 0.6);
  ladder.rotation.set(0, -Math.PI / 2, 0.12);
  addCyl(ladder, 0.03, 0.03, 2.8, 4, 'WoodOlive', [-0.25, 1.4, 0]);
  addCyl(ladder, 0.03, 0.03, 2.8, 4, 'WoodOlive', [0.25, 1.4, 0]);
  for (let y = 0.3; y <= 2.6; y += 0.35) {
    addBox(ladder, 0.50, 0.03, 0.04, 'WoodPlank', [0, y, 0]);
  }
  group.add(ladder);

  return group;
}

/* 4. 陶艺工坊平顶房: 楼顶设双层木架陈列未烧陶坯 */
function buildRoomWorkshop() {
  const group = buildRoomBaseStructure('house_1004_room_1_workshop');
  const roof = group.getObjectByName('unit_roof');

  // (1) 楼顶陶坯晾晒架 (Clay Pottery
  const dryingRacks = new THREE.Group();
  dryingRacks.name = 'prop_pottery_terrace';
  dryingRacks.position.set(0, 2.52, 0);

  // 4 柱双层长木架
  for (const [rx, rz] of [[-1.2, -1.0], [1.2, -1.0], [-1.2, 0.8], [1.2, 0.8]]) {
    addCyl(dryingRacks, 0.04, 0.04, 1.4, 4, 'WoodOlive', [rx, 0.7, rz]);
  }
  addBox(dryingRacks, 2.6, 0.04, 1.9, 'WoodPlank', [0, 0.65, -0.1]); // 下层板
  addBox(dryingRacks, 2.6, 0.04, 1.9, 'WoodPlank', [0, 1.25, -0.1]); // 上层板

  // 架上排列陶坯 (Unbaked clay pott
  for (let x = -0.9; x <= 0.9; x += 0.45) {
    addCyl(dryingRacks, 0.12, 0.08, 0.22, 6, 'TerracottaClay', [x, 0.78, -0.5]);
    addCyl(dryingRacks, 0.15, 0.08, 0.12, 6, 'TerracottaClay', [x, 0.73, 0.4]);
    addCyl(dryingRacks, 0.10, 0.06, 0.28, 6, 'TerracottaClay', [x, 1.41, 0]);
  }

  // 遮阳斜芦苇席
  const mat = new THREE.Group();
  mat.position.set(-1.8, 0.7, 0);
  mat.rotation.set(0, 0, 0.35);
  addBox(mat, 1.4, 0.03, 2.2, 'ReedMat');
  dryingRacks.add(mat);

  roof.add(dryingRacks);

  // (2) 外檐下拉坯转轮 (Potter's Kic
  const wheel = new THREE.Group();
  wheel.name = 'prop_kick_wheel';
  wheel.position.set(2.4, 0.20, 3.75);
  addCyl(wheel, 0.45, 0.45, 0.08, 8, 'WoodPlank', [0, 0.15, 0]); // 下踢轮
  addCyl(wheel, 0.06, 0.06, 0.55, 4, 'IronDark', [0, 0.42, 0]); // 中轴
  addCyl(wheel, 0.28, 0.28, 0.06, 8, 'WoodPlank', [0, 0.70, 0]); // 上拉轮
  addCyl(wheel, 0.14, 0.10, 0.18, 6, 'TerracottaClay', [0, 0.82, 0]); // 正在拉胚的陶土
  group.add(wheel);

  // 墙角整齐堆码双耳瓮 (Stack of Ampho
  addCyl(group, 0.25, 0.14, 0.75, 8, 'TerracottaClay', [-2.4, 0.575, 3.7]);
  addCyl(group, 0.22, 0.12, 0.65, 8, 'TerracottaClay', [-1.8, 0.525, 3.75]);

  return group;
}

/* 5. 白垩平顶烘烤炊房: 楼顶设大圆盘晾晒香草、干 */
function buildRoomBakery() {
  const group = buildRoomBaseStructure('house_1004_room_1_bakery');
  const roof = group.getObjectByName('unit_roof');

  // (1) 楼顶晾晒编盘与排烟管 (Herb Tray
  const bakeRooftop = new THREE.Group();
  bakeRooftop.name = 'prop_bakery_terrace';
  bakeRooftop.position.set(0, 2.52, 0);

  // 红陶排烟通气筒 (Terracotta Roof
  addCyl(bakeRooftop, 0.22, 0.22, 0.85, 8, 'TerracottaClay', [-1.8, 0.425, -1.8]);
  addCyl(bakeRooftop, 0.28, 0.28, 0.08, 8, 'LimestoneBase', [-1.8, 0.88, -1.8]); // 烟囱石帽

  // 3 张圆形编织篾盘 (晾晒香草与干无花果)
  addCyl(bakeRooftop, 0.65, 0.65, 0.03, 8, 'ReedMat', [1.2, 0.02, -0.8]);
  addCyl(bakeRooftop, 0.50, 0.50, 0.04, 6, 'PlantLeaf', [1.2, 0.05, -0.8]); // 香草碎

  addCyl(bakeRooftop, 0.60, 0.60, 0.03, 8, 'ReedMat', [1.2, 0.02, 0.8]);
  addCyl(bakeRooftop, 0.45, 0.45, 0.04, 6, 'OliveFruit', [1.2, 0.05, 0.8]); // 干果

  addCyl(bakeRooftop, 0.55, 0.55, 0.03, 8, 'ReedMat', [-0.4, 0.02, 1.2]);
  addCyl(bakeRooftop, 0.40, 0.40, 0.04, 6, 'TerracottaRoof', [-0.4, 0.05, 1.2]);

  roof.add(bakeRooftop);

  // (2) 外立面圆拱石烤炉 (Traditional
  const oven = new THREE.Group();
  oven.name = 'prop_bread_oven';
  oven.position.set(-2.3, 0.20, 3.75);
  addBox(oven, 1.2, 0.40, 1.1, 'LimestoneBase', [0, 0.20, 0]); // 炉座
  addCyl(oven, 0.55, 0.58, 0.70, 8, 'WallStuccoWhite', [0, 0.75, 0]); // 圆拱炉穹
  addBox(oven, 0.35, 0.35, 0.15, 'IronDark', [0, 0.65, 0.50]); // 炉膛拱口
  addBox(oven, 0.28, 0.08, 0.10, 'ForgeCoal', [0, 0.52, 0.48]); // 炭火底床
  group.add(oven);

  // 劈柴堆 (Firewood Stack)
  for (let z = -0.3; z <= 0.3; z += 0.25) {
    for (let y = 0.25; y <= 0.65; y += 0.20) {
      addCyl(group, 0.08, 0.08, 1.2, 5, 'WoodOlive', [3.55, y, z], [0, 0, Math.PI / 2]);
    }
  }

  return group;
}

/* 6. 海滨圆顶起居房: 楼顶设经典海滨半球形蔚蓝穹 */
function buildRoomDome() {
  const group = buildRoomBaseStructure('house_1004_room_1_dome');
  const roof = group.getObjectByName('unit_roof');

  // (1) 经典白垩平顶/海滨半球形圆顶 (Medit
  const domeGroup = new THREE.Group();
  domeGroup.name = 'prop_aegean_dome';
  domeGroup.position.set(0, 2.52, 0);

  // 圆台鼓座 (Drum Base, 宽 4.6m,
  addCyl(domeGroup, 2.25, 2.35, 0.45, 16, 'WallStuccoWhite', [0, 0.225, 0]);
  addCyl(domeGroup, 2.38, 2.38, 0.08, 16, 'DomeWhite', [0, 0.48, 0]); // 压线圈

  // 半球形穹顶 (Hemispherical Dome
  addCyl(domeGroup, 0.8, 2.20, 0.90, 16, 'DomeBlue', [0, 0.95, 0]);
  addCyl(domeGroup, 0.2, 0.85, 0.65, 12, 'DomeBlue', [0, 1.70, 0]);
  // 穹顶宝顶与古典线脚 (Dome Finial)
  addCyl(domeGroup, 0.22, 0.22, 0.12, 8, 'DomeWhite', [0, 2.05, 0]);
  addCone(domeGroup, 0.14, 0.28, 6, 'LimestoneBase', [0, 2.25, 0]);

  roof.add(domeGroup);

  // (2) 外墙圆拱壁龛与青铜悬挂油灯 (Arched
  const lamp = new THREE.Group();
  lamp.position.set(0, 2.25, 3.65);
  addBox(lamp, 0.03, 0.03, 0.35, 'BronzeMetal', [0, 0, 0]);
  addCyl(lamp, 0.10, 0.08, 0.22, 6, 'BronzeMetal', [0, -0.15, 0.15]);
  group.add(lamp);

  // 正门侧阶沿立放古典陶罐
  addCyl(group, 0.25, 0.14, 0.75, 8, 'TerracottaClay', [2.5, 0.575, 3.7]);

  return group;
}

// 5. 九种院单元构建 (木材架、晾晒架、3种牲畜棚

function createBaseYardGroup(name) {
  const group = new THREE.Group();
  group.name = name;
  addBox(group, 8.0, 0.10, 8.0, 'GroundMed', [0, 0.05, 0]);
  return group;
}

/* 单体预览时附带的四周石灰岩矮墙 (统一放入 sta */
function addStandaloneFence(group) {
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'standalone_fence';

  const wallH = 0.85;
  const wallThick = 0.28;
  const wallMat = 'WallStuccoWhite';
  const topMat = 'TerracottaRoof';

  // 北、西、东石矮墙
  addBox(fenceGroup, 7.6, wallH, wallThick, wallMat, [0, wallH / 2 + 0.10, -3.86]);
  addBox(fenceGroup, 7.64, 0.06, wallThick + 0.04, topMat, [0, wallH + 0.13, -3.86]);

  addBox(fenceGroup, wallThick, wallH, 7.6, wallMat, [-3.86, wallH / 2 + 0.10, 0]);
  addBox(fenceGroup, wallThick + 0.04, 0.06, 7.64, topMat, [-3.86, wallH + 0.13, 0]);

  addBox(fenceGroup, wallThick, wallH, 7.6, wallMat, [3.86, wallH / 2 + 0.10, 0]);
  addBox(fenceGroup, wallThick + 0.04, 0.06, 7.64, topMat, [3.86, wallH + 0.13, 0]);

  // 南侧封闭石矮墙 (不设对外的门)
  addBox(fenceGroup, 7.6, wallH, wallThick, wallMat, [0, wallH / 2 + 0.10, 3.86]);
  addBox(fenceGroup, 7.64, 0.06, wallThick + 0.04, topMat, [0, wallH + 0.13, 3.86]);

  // 四角与门侧方形石柱墩
  for (const [px, pz] of [[-3.86, -3.86], [3.86, -3.86], [-3.86, 3.86], [3.86, 3.86]]) {
    addBox(fenceGroup, 0.38, wallH + 0.12, 0.38, 'LimestoneBase', [px, (wallH + 0.12) / 2 + 0.10, pz]);
    addBox(fenceGroup, 0.42, 0.08, 0.42, topMat, [px, wallH + 0.18, pz]);
  }

  group.add(fenceGroup);
}

/* 1. 木材架: 4柱橄榄木棚草架、分层码放原木柴火 */
function buildYardWoodrack() {
  const group = createBaseYardGroup('house_1004_yard_1_woodrack');

  // 4柱原木草棚
  const shelter = new THREE.Group();
  shelter.position.set(-1.6, 0.10, -1.6);
  for (const [cx, cz] of [[-1.2, -1.0], [1.2, -1.0], [-1.2, 1.0], [1.2, 1.0]]) {
    addCyl(shelter, 0.08, 0.08, 2.0, 5, 'WoodOlive', [cx, 1.0, cz]);
  }
  addBox(shelter, 2.9, 0.12, 2.5, 'WoodOlive', [0, 2.0, 0]);
  addBox(shelter, 3.1, 0.15, 2.7, 'ReedMat', [0, 2.12, 0], [0.15, 0, 0]);

  // 分层码放圆木与木板
  for (let y = 0.2; y <= 0.8; y += 0.25) {
    for (let z = -0.6; z <= 0.6; z += 0.4) {
      addCyl(shelter, 0.11, 0.11, 2.0, 6, 'WoodOlive', [0, y, z], [0, 0, Math.PI / 2]);
    }
  }
  group.add(shelter);

  // 树桩木砧与深嵌劈柴铁斧
  const stump = new THREE.Group();
  stump.position.set(1.8, 0.10, 1.2);
  addCyl(stump, 0.32, 0.36, 0.45, 6, 'WoodOlive', [0, 0.225, 0]);
  addBox(stump, 0.04, 0.14, 0.20, 'IronDark', [0, 0.50, 0]);
  addCyl(stump, 0.025, 0.025, 0.46, 4, 'WoodDark', [0, 0.64, 0.12], [-0.35, 0, 0]);
  group.add(stump);

  addStandaloneFence(group);
  return group;
}

/* 2. 晾晒架: 高挑双跨晾架挂咸鱼、干鱿鱼与药草束 */
function buildYardDryingrack() {
  const group = createBaseYardGroup('house_1004_yard_1_dryingrack');

  // 双跨高挑木晾架
  const rack = new THREE.Group();
  rack.position.set(0, 0.10, -1.0);
  for (const rx of [-2.0, 0, 2.0]) {
    addCyl(rack, 0.06, 0.06, 2.3, 4, 'WoodOlive', [rx, 1.15, 0]);
  }
  addCyl(rack, 0.04, 0.04, 4.4, 4, 'WoodOlive', [0, 2.2, 0], [0, 0, Math.PI / 2]);
  addCyl(rack, 0.035, 0.035, 4.4, 4, 'WoodOlive', [0, 1.5, 0], [0, 0, Math.PI / 2]);

  // 挂银光咸鱼与干鱿鱼
  for (let x = -1.8; x <= 1.8; x += 0.45) {
    addBox(rack, 0.08, 0.38, 0.04, 'SeafoodSilver', [x, 1.95, 0], [0.1, 0, 0.05]);
    addCone(rack, 0.06, 0.28, 4, 'SeafoodDark', [x + 0.15, 1.25, 0]);
  }
  group.add(rack);

  // 地面大编织晒席 (晾晒粗海盐与干鱼)
  addBox(group, 2.8, 0.02, 2.0, 'ReedMat', [0, 0.11, 1.8]);
  for (let i = 0; i < 4; i++) {
    const ox = (i - 1.5) * 0.55;
    addBox(group, 0.14, 0.04, 0.38, 'SeafoodSilver', [ox, 0.14, 1.8], [0, 0.2 * i, 0]);
  }

  addStandaloneFence(group);
  return group;
}

/* 3. 石围牲畜棚: 石灰岩粗石矮墙围栏、单坡遮阴草 */
function buildYardPenStone() {
  const group = createBaseYardGroup('house_1004_yard_1_pen_stone');

  // 单坡避雨草棚
  const shelter = new THREE.Group();
  shelter.position.set(-1.8, 0.10, -1.8);
  addCyl(shelter, 0.08, 0.08, 1.8, 4, 'WoodOlive', [-1.0, 0.9, 1.0]);
  addCyl(shelter, 0.08, 0.08, 1.8, 4, 'WoodOlive', [1.0, 0.9, 1.0]);
  addBox(shelter, 2.6, 0.18, 2.6, 'ReedMat', [0, 1.8, 0], [0.32, 0, 0]);
  addBox(shelter, 2.0, 0.15, 1.8, 'ReedMat', [0, 0.08, -0.2]); // 地面干草垫
  group.add(shelter);

  // 石凿长食槽与深水槽
  const trough = new THREE.Group();
  trough.position.set(1.4, 0.10, -1.6);
  addBox(trough, 2.0, 0.35, 0.65, 'LimestoneBase', [0, 0.175, 0]);
  addBox(trough, 1.7, 0.08, 0.45, 'ReedMat', [0, 0.30, 0]); // 槽内干草料
  group.add(trough);

  // 靠墙铁草叉
  const fork = new THREE.Group();
  fork.position.set(2.8, 0.10, 0);
  fork.rotation.set(0, 0, -0.2);
  addCyl(fork, 0.02, 0.02, 1.6, 4, 'WoodDark', [0, 0.8, 0]);
  addBox(fork, 0.25, 0.20, 0.02, 'IronDark', [0, 1.5, 0]);
  group.add(fork);

  addStandaloneFence(group);
  return group;
}

/* 4. 木栏牲畜棚: 原木排架栏杆、悬挂粗麻草料网袋 */
function buildYardPenWood() {
  const group = createBaseYardGroup('house_1004_yard_1_pen_wood');

  // 原木栅栏圈栏 (内圈栏位)
  const pen = new THREE.Group();
  pen.position.set(-1.0, 0.10, -1.0);
  for (let x = -1.8; x <= 1.8; x += 1.2) {
    addCyl(pen, 0.06, 0.06, 1.1, 4, 'WoodOlive', [x, 0.55, 1.8]);
    addCyl(pen, 0.06, 0.06, 1.1, 4, 'WoodOlive', [1.8, 0.55, x]);
  }
  addBox(pen, 3.8, 0.06, 0.08, 'WoodPlank', [0, 0.85, 1.8]);
  addBox(pen, 3.8, 0.06, 0.08, 'WoodPlank', [0, 0.45, 1.8]);
  addBox(pen, 0.08, 0.06, 3.8, 'WoodPlank', [1.8, 0.85, 0]);
  addBox(pen, 0.08, 0.06, 3.8, 'WoodPlank', [1.8, 0.45, 0]);
  group.add(pen);

  // 悬挂草料袋与长饮水木槽
  const trough = new THREE.Group();
  trough.position.set(1.5, 0.10, 1.8);
  addBox(trough, 2.0, 0.32, 0.55, 'WoodPlank', [0, 0.16, 0]);
  addBox(trough, 1.8, 0.05, 0.40, 'WaterClean', [0, 0.28, 0]); // 槽中清水
  group.add(trough);

  addStandaloneFence(group);
  return group;
}

/* 5. 凉棚牲畜棚: 4柱高大编织芦苇遮阳凉棚、干草 */
function buildYardPenShade() {
  const group = createBaseYardGroup('house_1004_yard_1_pen_shade');

  // 高大芦苇遮阳凉棚
  const canopy = new THREE.Group();
  canopy.position.set(-0.5, 0.10, -0.5);
  for (const [cx, cz] of [[-1.8, -1.6], [1.8, -1.6], [-1.8, 1.6], [1.8, 1.6]]) {
    addCyl(canopy, 0.07, 0.07, 2.2, 5, 'WoodOlive', [cx, 1.1, cz]);
  }
  addBox(canopy, 4.0, 0.10, 3.6, 'WoodOlive', [0, 2.2, 0]);
  addBox(canopy, 4.2, 0.15, 3.8, 'ReedMat', [0, 2.32, 0]);
  addBox(canopy, 3.4, 0.10, 3.0, 'ReedMat', [0, 0.05, 0]); // 地面干草铺垫
  group.add(canopy);

  // 石灰岩大水盆与青铜环拴牲桩
  const basin = new THREE.Group();
  basin.position.set(2.0, 0.10, 1.8);
  addCyl(basin, 0.65, 0.60, 0.45, 8, 'LimestoneBase', [0, 0.225, 0]);
  addCyl(basin, 0.52, 0.52, 0.05, 8, 'WaterClean', [0, 0.40, 0]);
  // 拴牲桩
  addCyl(basin, 0.07, 0.07, 0.85, 4, 'WoodOlive', [0.8, 0.425, 0]);
  addCyl(basin, 0.03, 0.03, 0.08, 4, 'BronzeMetal', [0.8, 0.75, 0.08], [Math.PI / 2, 0, 0]); // 铜环
  group.add(basin);

  addStandaloneFence(group);
  return group;
}

/* 6. 海产处理台: 厚石木大案板、剖鱼短刀、盐渍木 */
function buildYardSeafood() {
  const group = createBaseYardGroup('house_1004_yard_1_seafood');

  // 厚石墩与粗木大处理案
  const table = new THREE.Group();
  table.position.set(0, 0.10, -0.8);
  addBox(table, 0.65, 0.65, 0.70, 'LimestoneBase', [-1.1, 0.325, 0]);
  addBox(table, 0.65, 0.65, 0.70, 'LimestoneBase', [1.1, 0.325, 0]);
  addBox(table, 3.2, 0.12, 1.2, 'WoodPlank', [0, 0.71, 0]);

  // 案板上的海鱼、剖刀与木盆
  addBox(table, 0.15, 0.03, 0.55, 'SeafoodSilver', [-0.4, 0.79, 0.1], [0, 0.3, 0]);
  addBox(table, 0.14, 0.03, 0.48, 'SeafoodSilver', [-0.2, 0.79, -0.1], [0, -0.2, 0]);
  addBox(table, 0.03, 0.06, 0.35, 'IronDark', [0.25, 0.80, 0.1], [0, 0.5, 0]); // 铁短刀
  addCyl(table, 0.28, 0.22, 0.20, 6, 'WoodDark', [0.8, 0.87, 0]); // 盐卤小木钵
  group.add(table);

  // 地面盐渍大木桶与编织鱼篓
  const barrel = new THREE.Group();
  barrel.position.set(-1.8, 0.10, 1.6);
  addCyl(barrel, 0.45, 0.42, 0.85, 8, 'WoodDark', [0, 0.425, 0]);
  addCyl(barrel, 0.40, 0.40, 0.05, 8, 'WaterClean', [0, 0.80, 0]);
  group.add(barrel);

  const creel = new THREE.Group();
  creel.position.set(1.6, 0.10, 1.6);
  addCyl(creel, 0.35, 0.28, 0.45, 8, 'ReedMat', [0, 0.225, 0]);
  addBox(creel, 0.10, 0.05, 0.35, 'SeafoodSilver', [0, 0.42, 0], [0.3, 0.2, 0]);
  group.add(creel);

  addStandaloneFence(group);
  return group;
}

/* 7. 露天石灶: 双眼石灰石砌灶台、黑铁大汤锅、陶 */
function buildYardStove() {
  const group = createBaseYardGroup('house_1004_yard_1_stove');

  // 双眼石灰岩烹饪石灶
  const stove = new THREE.Group();
  stove.position.set(0, 0.10, -1.0);
  addBox(stove, 2.6, 0.75, 1.4, 'LimestoneBase', [0, 0.375, 0]);
  // 左右两眼灶膛火口
  addBox(stove, 0.7, 0.45, 0.2, 'IronDark', [-0.7, 0.35, 0.65]);
  addBox(stove, 0.6, 0.06, 0.15, 'ForgeCoal', [-0.7, 0.15, 0.62]);
  addBox(stove, 0.7, 0.45, 0.2, 'IronDark', [0.7, 0.35, 0.65]);
  addBox(stove, 0.6, 0.06, 0.15, 'ForgeCoal', [0.7, 0.15, 0.62]);

  // 灶台上方架设的黑铁大汤锅与红陶炖罐
  addCyl(stove, 0.42, 0.32, 0.40, 8, 'IronDark', [-0.7, 0.95, 0]);
  addCyl(stove, 0.30, 0.24, 0.35, 8, 'TerracottaClay', [0.7, 0.92, 0]);
  group.add(stove);

  // 整齐劈柴垛与储水双耳罐
  for (let z = 1.0; z <= 1.8; z += 0.35) {
    for (let y = 0.2; y <= 0.6; y += 0.22) {
      addCyl(group, 0.09, 0.09, 1.4, 5, 'WoodOlive', [-1.6, y, z], [0, 0, Math.PI / 2]);
    }
  }
  addCyl(group, 0.32, 0.20, 0.75, 8, 'TerracottaClay', [1.8, 0.475, 1.4]);

  addStandaloneFence(group);
  return group;
}

/* 8. 染缸: 3口圆形石砌深染缸（推罗紫、海蓝、茜 */
function buildYardDyevat() {
  const group = createBaseYardGroup('house_1004_yard_1_dyevat');

  // 3口圆形深染缸 (Sunken Dye Vats)
  const vats = [
    { x: -1.8, z: -1.2, color: 'DyePurple', desc: '推罗紫' },
    { x: 0, z: -1.2, color: 'DyeIndigo', desc: '海滨蓝' },
    { x: 1.8, z: -1.2, color: 'DyeCrimson', desc: '茜草红' },
  ];

  for (const v of vats) {
    const vat = new THREE.Group();
    vat.position.set(v.x, 0.10, v.z);
    addCyl(vat, 0.75, 0.70, 0.75, 8, 'LimestoneBase', [0, 0.375, 0]);
    addCyl(vat, 0.62, 0.62, 0.05, 8, v.color, [0, 0.70, 0]); // 染液液面
    // 缸中斜插搅拌木棒
    addCyl(vat, 0.03, 0.03, 1.2, 4, 'WoodOlive', [0.1, 0.75, 0], [0.35, 0, 0.2]);
    group.add(vat);
  }

  // 晾染布架与悬挂长布匹 (Drying Rack w
  const dryRack = new THREE.Group();
  dryRack.position.set(0, 0.10, 1.6);
  addCyl(dryRack, 0.05, 0.05, 2.2, 4, 'WoodOlive', [-2.0, 1.1, 0]);
  addCyl(dryRack, 0.05, 0.05, 2.2, 4, 'WoodOlive', [2.0, 1.1, 0]);
  addCyl(dryRack, 0.04, 0.04, 4.4, 4, 'WoodOlive', [0, 2.1, 0], [0, 0, Math.PI / 2]);

  // 垂挂三色染好的长亚麻布
  addBox(dryRack, 1.1, 1.4, 0.03, 'DyePurple', [-1.3, 1.35, 0]);
  addBox(dryRack, 1.1, 1.5, 0.03, 'DyeIndigo', [0, 1.30, 0]);
  addBox(dryRack, 1.1, 1.4, 0.03, 'DyeCrimson', [1.3, 1.35, 0]);
  group.add(dryRack);

  addStandaloneFence(group);
  return group;
}

/* 9. 露天锻炉: 石砌圆拱锻铁炉膛（含焦炭床与 s */
function buildYardForge() {
  const group = createBaseYardGroup('house_1004_yard_1_forge');

  // 石砌圆拱锻铁炉膛 (Forge Furnace)
  const furnace = new THREE.Group();
  furnace.name = 'prop_furnace';
  furnace.position.set(-1.6, 0.10, -1.6);
  addBox(furnace, 1.6, 0.55, 1.4, 'LimestoneBase', [0, 0.275, 0]); // 底座
  addCyl(furnace, 0.65, 0.75, 0.85, 8, 'LimestoneBase', [0, 0.95, 0]); // 拱顶
  addBox(furnace, 0.55, 0.45, 0.25, 'IronDark', [0, 0.85, 0.65]); // 炉口
  addBox(furnace, 0.48, 0.08, 0.20, 'ForgeCoal', [0, 0.66, 0.62]); // 炭火底床

  // socket_fire 火焰特效挂点
  const socketFire = new THREE.Group();
  socketFire.name = 'socket_fire';
  socketFire.position.set(0, 0.80, 0.62);
  furnace.add(socketFire);

  // 侧后方双囊送风皮风箱 (Twin Bellows)
  const bellows = new THREE.Group();
  bellows.position.set(1.2, 0.35, 0);
  addBox(bellows, 0.65, 0.22, 0.55, 'WoodDark', [0, 0, 0]);
  addCyl(bellows, 0.04, 0.04, 0.65, 4, 'IronDark', [-0.4, 0, 0], [0, 0, Math.PI / 2]); // 吹风喷铁管
  furnace.add(bellows);
  group.add(furnace);

  // 粗原木桩基上的厚重铁砧 (Anvil on Log
  const anvilGroup = new THREE.Group();
  anvilGroup.name = 'prop_anvil';
  anvilGroup.position.set(1.4, 0.10, -0.6);
  addCyl(anvilGroup, 0.38, 0.42, 0.55, 6, 'WoodOlive', [0, 0.275, 0]);
  addBox(anvilGroup, 0.32, 0.22, 0.65, 'IronDark', [0, 0.66, 0]); // 铁砧身
  addCone(anvilGroup, 0.12, 0.28, 4, 'IronDark', [0, 0.66, 0.42], [Math.PI / 2, 0, 0]); // 砧角
  // 砧上放锻锤与铁钳
  addBox(anvilGroup, 0.06, 0.06, 0.14, 'IronDark', [0.08, 0.80, -0.1]);
  addCyl(anvilGroup, 0.015, 0.015, 0.32, 4, 'WoodOlive', [0.08, 0.80, 0.05], [Math.PI / 2, 0, 0]);
  group.add(anvilGroup);

  // 石凿长条淬火水槽 (Quench Basin)
  const quench = new THREE.Group();
  quench.position.set(0.8, 0.10, 1.6);
  addBox(quench, 1.8, 0.45, 0.75, 'LimestoneBase', [0, 0.225, 0]);
  addBox(quench, 1.5, 0.05, 0.55, 'WaterClean', [0, 0.40, 0]);
  group.add(quench);

  addStandaloneFence(group);
  return group;
}

// 6. 三种门单元构建 (木板门、挂盾木门、挂植物装

/* 1. 木板门: 风化橄榄木厚拼板双开门、斜向穿带、 */
function buildDoorWooden() {
  const door = new THREE.Group();
  door.name = 'house_1004_door_1_wooden';

  const w = 2.20;
  const h = 2.16;
  const d = 0.22;
  const leafW = 0.94;
  const leafH = 1.96;
  const leafThick = 0.07;

  // 双扇门板 (左右对称)
  for (const dir of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(dir * (leafW / 2 + 0.01), h / 2, 0);

    // 垂直拼木板面
    addBox(leaf, leafW, leafH, leafThick, 'WoodOlive', [0, 0, 0]);

    // 斜向加固大穿带
    addBox(leaf, leafW - 0.08, 0.12, 0.03, 'WoodDark', [0, leafH * 0.35, 0.04]);
    addBox(leaf, leafW - 0.08, 0.12, 0.03, 'WoodDark', [0, -leafH * 0.35, 0.04]);
    addBox(leaf, 0.12, leafH * 0.85, 0.025, 'WoodDark', [0, 0, 0.04], [0, 0, dir * 0.45]);

    // 古代青铜拉环与钉饰
    addCyl(leaf, 0.04, 0.04, 0.03, 6, 'BronzeMetal', [-dir * 0.32, 0, 0.05], [Math.PI / 2, 0, 0]);
    addCyl(leaf, 0.06, 0.06, 0.02, 8, 'BronzeMetal', [-dir * 0.32, -0.06, 0.06]);
    door.add(leaf);
  }

  return door;
}

/* 2. 悬挂盾牌的木板门: 门中央高挂白垩平顶圆形古 */
function buildDoorShield() {
  const door = new THREE.Group();
  door.name = 'house_1004_door_1_shield';

  // 基础木门
  const baseDoor = buildDoorWooden();
  door.add(baseDoor);

  // 中央古典白垩平顶步兵大圆盾 (Aspis / Ho
  const shield = new THREE.Group();
  shield.name = 'prop_hoplon_shield';
  shield.position.set(0, 1.25, 0.12);

  // 青铜凸缘外圈外辋 (Bronze Rim)
  addCyl(shield, 0.48, 0.48, 0.04, 16, 'BronzeMetal', [0, 0, 0], [Math.PI / 2, 0, 0]);
  // 盾面浅凸弧盘 (木质胎体上贴红漆面)
  addCyl(shield, 0.43, 0.43, 0.06, 16, 'DyeCrimson', [0, 0, 0.01], [Math.PI / 2, 0, 0]);
  // 中央青铜盾脐浮雕 (Bronze Umbo)
  addCone(shield, 0.14, 0.12, 8, 'BronzeMetal', [0, 0, 0.05], [-Math.PI / 2, 0, 0]);

  door.add(shield);
  return door;
}

/* 3. 悬挂植物装饰的门: 严格调用 000base */
function buildDoorPlants() {
  const door = new THREE.Group();
  door.name = 'house_1004_door_1_plants';

  // 基础木门
  const baseDoor = buildDoorWooden();
  door.add(baseDoor);

  // 攀爬藤蔓与立体叶片组
  const vineGroup = new THREE.Group();
  vineGroup.name = 'prop_vine_plants';

  // 左立柱攀藤主干
  addCyl(vineGroup, 0.025, 0.025, 2.0, 5, 'WoodDark', [-0.98, 1.1, 0.14], [0.1, 0, 0.08]);
  // 右立柱攀藤主干
  addCyl(vineGroup, 0.025, 0.025, 2.0, 5, 'WoodDark', [0.98, 1.1, 0.14], [-0.1, 0, -0.08]);
  // 门楣横向主藤条
  addCyl(vineGroup, 0.025, 0.025, 2.2, 5, 'WoodDark', [0, 2.12, 0.14], [0, 0, Math.PI / 2]);

  // 左侧立柱常春藤叶片群 (调用 addUnified
  for (let y = 0.3; y <= 2.0; y += 0.22) {
    const bearing = (y * 5) % (Math.PI * 2);
    addUnifiedPetal(vineGroup, [-0.98, y, 0.15], bearing, 0.18, 0.11, 'PlantLeaf', { pitch: 0.32, cup: 0.4 });
  }

  // 右侧立柱常春藤叶片群
  for (let y = 0.3; y <= 2.0; y += 0.22) {
    const bearing = (y * 4.3 + 1.2) % (Math.PI * 2);
    addUnifiedPetal(vineGroup, [0.98, y, 0.15], bearing, 0.18, 0.11, 'PlantLeaf', { pitch: 0.32, cup: 0.4 });
  }

  // 门楣上方叶片横排
  for (let x = -0.9; x <= 0.9; x += 0.22) {
    addUnifiedPetal(vineGroup, [x, 2.14, 0.15], (x * 3) % (Math.PI * 2), 0.19, 0.12, 'PlantLeaf', { pitch: 0.35, cup: 0.42 });
  }

  // 门楣中央盛开五瓣海滨粉花 (5片统一花瓣围绕花心)
  const flowerCenter = [0, 2.22, 0.16];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addUnifiedPetal(vineGroup, flowerCenter, a, 0.15, 0.10, 'PlantFlower', { pitch: 0.28, cup: 0.35 });
  }
  // 金黄花蕊
  addBox(vineGroup, 0.05, 0.05, 0.05, 'FlowerGold', [flowerCenter[0], flowerCenter[1], flowerCenter[2] + 0.02]);

  door.add(vineGroup);
  return door;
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
export function createRegistry() {
  return {
    // 6 种房单元
    house_1004_room_1_living: { mesh: buildRoomLiving(), nameZh: '纳凉露台起居房', type: 'room', size: [8, 8], desc: '楼顶设橄榄木遮阳花架(Pergola)、亚麻布遮阳帘、石榻与陶酒瓮；外设爬梯与出挑梁' },
    house_1004_room_1_granary: { mesh: buildRoomGranary(), nameZh: '晒谷橄榄仓储房', type: 'room', size: [8, 8], desc: '楼顶设大圆草席晒麦堆与黑紫橄榄果、扬谷木铲与粮袋；外墙挂大蒜串与麦穗' },
    house_1004_room_1_terrace: { mesh: buildRoomTerrace(), nameZh: '观海日晷房', type: 'room', size: [8, 8], desc: '楼顶设大理石日晷立柱(Sundial)、石茶桌与圆凳、青铜火盆；立面圆拱壁龛置海螺与陶灯' },
    house_1004_room_1_workshop: { mesh: buildRoomWorkshop(), nameZh: '陶艺工坊平顶房', type: 'room', size: [8, 8], desc: '楼顶设双层木架陈列未烧陶坯与陶盘、大遮阳草席；外廊设拉坯转轮与堆叠双耳瓮' },
    house_1004_room_1_bakery: { mesh: buildRoomBakery(), nameZh: '白垩平顶烘烤炊房', type: 'room', size: [8, 8], desc: '楼顶设大圆盘晾晒香草、干无花果与椰枣、红陶排烟管；外墙圆拱石烤炉与劈柴堆' },
    house_1004_room_1_dome: { mesh: buildRoomDome(), nameZh: '海滨圆顶起居房', type: 'room', size: [8, 8], desc: '楼顶设经典海滨半球形蔚蓝穹顶(Hemispherical Dome)与环形观景平顶边道' },

    // 9 种院落设施单元
    house_1004_yard_1_woodrack: { mesh: buildYardWoodrack(), nameZh: '木材架', type: 'yard', size: [8, 8], desc: '4柱橄榄木棚草架、分层码放原木柴火、树桩木砧插铁斧' },
    house_1004_yard_1_dryingrack: { mesh: buildYardDryingrack(), nameZh: '晾晒架', type: 'yard', size: [8, 8], desc: '高挑双跨晾架挂咸鱼、干鱿鱼与药草束，地面置大编织晒席' },
    house_1004_yard_1_pen_stone: { mesh: buildYardPenStone(), nameZh: '石围牲畜棚', type: 'yard', size: [8, 8], desc: '石灰岩粗石矮墙围栏、单坡遮阴草棚、石凿长食槽水槽与草叉（无牲畜）' },
    house_1004_yard_1_pen_wood: { mesh: buildYardPenWood(), nameZh: '木栏牲畜棚', type: 'yard', size: [8, 8], desc: '原木排架栏杆、悬挂粗麻草料网袋、长木料水槽与拴牲桩（无牲畜）' },
    house_1004_yard_1_pen_shade: { mesh: buildYardPenShade(), nameZh: '凉棚牲畜棚', type: 'yard', size: [8, 8], desc: '4柱高大编织芦苇遮阳凉棚、干草垫层、青石大水盆与青铜系环（无牲畜）' },
    house_1004_yard_1_seafood: { mesh: buildYardSeafood(), nameZh: '海产处理台', type: 'yard', size: [8, 8], desc: '厚石木大案板、剖鱼短刀、盐渍木桶、编织鱼篓与银光海鱼堆' },
    house_1004_yard_1_stove: { mesh: buildYardStove(), nameZh: '露天石灶', type: 'yard', size: [8, 8], desc: '双眼石灰石砌灶台、黑铁大汤锅、陶罐、炭火底床与劈柴堆' },
    house_1004_yard_1_dyevat: { mesh: buildYardDyevat(), nameZh: '染缸', type: 'yard', size: [8, 8], desc: '3口圆形石砌深染缸（推罗紫、海蓝、茜草红染液）、搅染木棒与双跨晾染布架' },
    house_1004_yard_1_forge: { mesh: buildYardForge(), nameZh: '露天锻炉', type: 'yard', size: [8, 8], desc: '石砌圆拱锻铁炉膛（含焦炭床与 socket_fire 挂点）、双囊风箱、厚铁砧与石淬火槽' },

    // 3 种门单元
    house_1004_door_1_wooden: { mesh: buildDoorWooden(), nameZh: '木板门', type: 'door', size: [2.2, 2.2, 0.22], desc: '风化橄榄木拼板双开门、斜向穿带、青铜门钉与门环' },
    house_1004_door_1_shield: { mesh: buildDoorShield(), nameZh: '悬挂盾牌的木板门', type: 'door', size: [2.2, 2.2, 0.22], desc: '木门中央高挂白垩平顶圆形古典步兵大盾牌(Aspis/Hoplon)，青铜包边' },
    house_1004_door_1_plants: { mesh: buildDoorPlants(), nameZh: '悬挂植物装饰的门', type: 'door', size: [2.2, 2.2, 0.22], desc: '严格调用 000base 规范统一 addUnifiedPetal 单瓣叶片算法，常春藤蔓与盛开粉花' },
  };
}

async function main() {
  console.log('=== 开始构建 16x16 白垩平顶风格平顶房屋套件 (house_1004) ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(ROOT_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }
  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_1004',
      name: '白垩平顶风格平顶房屋 Low Poly 组合模型套件 (house_1004)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在导出 18 个单体单元 ---');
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

    console.log(`[OK] ${id.padEnd(28)} | ${def.nameZh.padEnd(12)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入 manifest.json
  const manifestPath = path.resolve(ROOT_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已生成: ${path.relative(ROOT_DIR, manifestPath)}`);

  console.log('\n=== house_1004 全部模型构建并导出完毕！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
