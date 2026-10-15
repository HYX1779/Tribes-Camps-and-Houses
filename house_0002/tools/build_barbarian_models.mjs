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

console.log(`[house_0002] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (Low Poly 蛮族大地与荒野
const MAT_DEFS = {
  // 垦平地面（用户指定：0.3m深灰褐色垦平地面及泥土
  DirtClearing: { color: 0x43362A, roughness: 0.98, metalness: 0.02, desc: '深灰褐色垦平地面及泥土' },
  DirtMud: { color: 0x33261C, roughness: 0.92, metalness: 0.04, desc: '踩踏泥泞黑土地' },

  // 荒野茅草体系（更粗糙、狂乱金黄与老枯灰黑）
  ThatchWild: { color: 0xC69943, roughness: 0.94, metalness: 0.0, desc: '粗野狂乱深金黄茅草' },
  ThatchDark: { color: 0x885E23, roughness: 0.96, metalness: 0.0, desc: '烟熏陈年老茅草' },
  ThatchRidge: { color: 0x664518, roughness: 0.98, metalness: 0.0, desc: '压顶老枯草脊' },
  ThatchWeathered: { color: 0x4D381F, roughness: 0.95, metalness: 0.0, desc: '风化黑褐残草' },

  // 原木树干与削尖木刺体系
  WoodRough: { color: 0x4A3420, roughness: 0.88, metalness: 0.06, desc: '未去皮粗裂原木大桩' },
  WoodBranch: { color: 0x66472C, roughness: 0.84, metalness: 0.05, desc: '扭曲横木/粗树枝' },
  WoodPlank: { color: 0x573B25, roughness: 0.86, metalness: 0.05, desc: '粗暴手劈厚木板' },
  WoodCharred: { color: 0x1F1C1B, roughness: 0.96, metalness: 0.04, desc: '火淬硬化尖端/焦炭木' },

  // 骨骼与獠牙体系
  BoneIvory: { color: 0xDDD4C2, roughness: 0.62, metalness: 0.04, desc: '巨兽獠牙/白骨/颅骨' },
  BoneWeathered: { color: 0xB5A992, roughness: 0.75, metalness: 0.02, desc: '风化灰黄肋骨/骨刺' },

  // 粗制缝合兽皮与绳索
  HideLeather: { color: 0x7A4322, roughness: 0.9, metalness: 0.02, desc: '粗制缝合红棕生兽皮' },
  HideFur: { color: 0x96754E, roughness: 0.92, metalness: 0.0, desc: '蛮荒灰褐厚毛皮' },
  HideDark: { color: 0x443021, roughness: 0.92, metalness: 0.0, desc: '黑熊粗厚硬皮补丁' },
  RopeRawhide: { color: 0x8F6C43, roughness: 0.9, metalness: 0.0, desc: '生牛皮条/粗韧藤蔓绑带' },

  FoliageGreen: { color: 0x3C6129, roughness: 0.85, metalness: 0.0, desc: '阔叶青绿藤蔓叶片' },
  FoliageLight: { color: 0x538035, roughness: 0.85, metalness: 0.0, desc: '嫩绿风干叶尖' },

  // 玄武岩石材与燧石刀斧体系
  StoneBasalt: { color: 0x525658, roughness: 0.92, metalness: 0.04, desc: '沉重玄武岩石砧/巨石' },
  StoneRiver: { color: 0x6E726D, roughness: 0.86, metalness: 0.05, desc: '暗灰河卵石/火塘圈' },
  StoneFlint: { color: 0x323538, roughness: 0.68, metalness: 0.15, desc: '黑灰燧石打制斧刃/刮刀' },

  // 烈火、余烬与食物
  FlameOrange: { color: 0xF39C12, roughness: 0.3, metalness: 0.0, emissive: 0xE67E22, desc: '熊熊烈火明焰' },
  EmberRed: { color: 0xC0392B, roughness: 0.5, metalness: 0.0, emissive: 0x962D22, desc: '灼热炭火余烬' },
  DriedMeat: { color: 0x842E25, roughness: 0.82, metalness: 0.0, desc: '粗犷大块风干生肉' },
  DriedFish: { color: 0x8E7D6A, roughness: 0.82, metalness: 0.0, desc: '晾晒河鱼干' },
  DriedRoot: { color: 0x566336, roughness: 0.88, metalness: 0.0, desc: '野山草药与根茎束' },

  // 野蛮人图腾战纹颜料
  WarOchre: { color: 0x8A221C, roughness: 0.88, metalness: 0.0, desc: '红赭石战纹矿物颜料' },
  WarBlack: { color: 0x1A1918, roughness: 0.9, metalness: 0.0, desc: '烟炱黑炭战纹颜料' },
  InteriorDark: { color: 0x12100E, roughness: 1.0, metalness: 0.0, desc: '茅草屋内阻光暗影板' },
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

function addPetalLeaf(group, center, bearing, length, width, matName, opts = {}) {
  const [cx, cy, cz] = center;
  const pitch = opts.pitch ?? 0.32;
  const cup = opts.cup ?? 0.30;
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

  // 4 个顶点，构建双面渲染的面（正面 2 三角形 +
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

  const mesh = new THREE.Mesh(geom, MATERIALS[matName]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// 3. 茅草屋底座：0.3m 深灰褐色垦平地面（及泥
function addHutClearingGround(group) {
  // Y 轴范围严格为 -0.30 ~ 0.00，中心在
  // 主地台: 7.8 x 0.30 x 7.8
  addBox(group, 7.8, 0.30, 7.8, 'DirtClearing', [0, -0.15, 0]);

  // 周边斜坡倒角咬合泥土带
  const rimOffsets = [
    [0, -0.15, -3.95, 7.9, 0.28, 0.22],
    [0, -0.15, 3.95, 7.9, 0.28, 0.22],
    [-3.95, -0.15, 0, 0.22, 0.28, 7.9],
    [3.95, -0.15, 0, 0.22, 0.28, 7.9],
  ];
  for (const [x, y, z, w, h, d] of rimOffsets) {
    addBox(group, w, h, d, 'DirtMud', [x, y, z]);
  }
}

// 4. 野蛮人茅草屋基础主体构建器（极其简陋粗犷）
function buildBarbarianHutBase() {
  const group = new THREE.Group();

  // 1. 0.3m 深灰褐色垦平泥土地基（负向轴）
  addHutClearingGround(group);

  // 2. 更加粗粝扭曲的倾斜原木树干立柱（粗桩脚深入土
  const pillarDefs = [
    { pos: [-2.55, 1.85, -2.55], rot: [0.22, 0.1, -0.2] },
    { pos: [2.55, 1.85, -2.55], rot: [0.2, -0.1, 0.22] },
    { pos: [-2.55, 1.85, 2.55], rot: [-0.22, -0.1, -0.2] },
    { pos: [2.55, 1.85, 2.55], rot: [-0.2, 0.1, 0.22] },
  ];
  for (const p of pillarDefs) {
    addCylinder(group, 0.16, 0.22, 4.4, 6, 'WoodRough', p.pos, p.rot);
  }

  // 3. 粗树干搭接的顶部十字横梁与粗糙皮条捆扎
  addCylinder(group, 0.14, 0.14, 5.5, 6, 'WoodRough', [0, 3.75, 0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.13, 0.13, 5.5, 6, 'WoodRough', [0, 3.88, 0], [Math.PI / 2, 0, 0]);
  addBox(group, 0.55, 0.45, 0.55, 'RopeRawhide', [0, 3.82, 0]);

  // 4. 野蛮狂乱的多层茅草屋顶（金黄与烟熏老茅草相错
  // 底部大茅草披棚（10棱）
  addCone(group, 3.95, 2.85, 10, 'ThatchWild', [0, 1.55, 0]);
  // 中部老茅草披棚（9棱）
  addCone(group, 3.2, 2.45, 9, 'ThatchDark', [0, 2.35, 0]);
  // 顶部枯草冠（8棱）
  addCone(group, 2.1, 1.95, 8, 'ThatchRidge', [0, 3.15, 0]);

  // 5. 参差犬牙交错的野蛮茅草下摆与防风横压原木
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    if (Math.abs(a - Math.PI / 2) < 0.38) continue; // 避开正面门洞
    const ex = Math.cos(a) * 3.5;
    const ez = Math.sin(a) * 3.5;
    addBox(group, 0.8, 0.45, 0.22, 'ThatchDark', [ex, 0.4, ez], [0.25, -a, 0]);
  }
  // 屋顶防狂风的斜压粗木棒与压顶石
  addCylinder(group, 0.08, 0.08, 4.2, 5, 'WoodBranch', [-1.2, 2.8, -0.6], [0.6, 0.4, -0.3]);
  addCylinder(group, 0.08, 0.08, 4.2, 5, 'WoodBranch', [1.2, 2.8, 0.6], [-0.5, -0.3, 0.4]);
  addCylinder(group, 0.25, 0.3, 0.25, 6, 'StoneRiver', [-1.8, 2.1, -1.2]);
  addCylinder(group, 0.22, 0.26, 0.22, 6, 'StoneRiver', [1.7, 2.2, 1.1]);

  // 6. 朝南大门洞 (Z: 2.8 ~ 3.2)
  // 门两侧粗裂门框立柱
  addCylinder(group, 0.15, 0.18, 2.6, 6, 'WoodRough', [-1.1, 1.05, 3.1], [0, 0, 0.06]);
  addCylinder(group, 0.15, 0.18, 2.6, 6, 'WoodRough', [1.1, 1.05, 3.1], [0, 0, -0.06]);
  // 门楣粗原木
  addCylinder(group, 0.14, 0.14, 2.6, 6, 'WoodRough', [0, 2.3, 3.1], [0, 0, Math.PI / 2]);
  // 粗生皮绑结
  addBox(group, 0.32, 0.32, 0.32, 'RopeRawhide', [-1.1, 2.3, 3.1]);
  addBox(group, 0.32, 0.32, 0.32, 'RopeRawhide', [1.1, 2.3, 3.1]);

  // 门洞内暗影阻光板
  addBox(group, 1.95, 2.15, 0.15, 'InteriorDark', [0, 1.05, 2.8]);

  // 7. 门挂点 socket
  addSocket(group, 'socket_door', [0, 0, 3.1], [0, 0, 0]);

  return group;
}

// 5. 屋单位 1~5 具体实现

/* 1. 巨兽骨角茅草屋 (room_hut_tusk */
function buildHutTusks() {
  const group = buildBarbarianHutBase();

  // 门楣正上方横向架设粗木架
  addBox(group, 1.8, 0.15, 0.18, 'WoodBranch', [0, 2.5, 3.18]);

  // 门上方一对巨大弯曲白骨巨兽獠牙（向两侧外撇高挑）
  // 左獠牙
  addCylinder(group, 0.05, 0.14, 1.3, 6, 'BoneIvory', [-0.65, 2.8, 3.25], [0.2, 0.3, -0.6]);
  addCone(group, 0.08, 0.7, 5, 'BoneIvory', [-1.1, 3.3, 3.3], [0.3, 0.5, -0.9]);
  // 右獠牙
  addCylinder(group, 0.05, 0.14, 1.3, 6, 'BoneIvory', [0.65, 2.8, 3.25], [0.2, -0.3, 0.6]);
  addCone(group, 0.08, 0.7, 5, 'BoneIvory', [1.1, 3.3, 3.3], [0.3, -0.5, 0.9]);

  // 门楣下方垂挂兽肋骨串 (6根垂悬)
  for (let i = 0; i < 6; i++) {
    const rx = -0.75 + i * 0.3;
    const len = 0.5 + (i % 2) * 0.2;
    addCylinder(group, 0.02, 0.035, len, 4, 'BoneWeathered', [rx, 2.15 - len / 2, 3.22], [0, 0, (i - 2.5) * 0.08]);
  }

  // 门侧两根深插地面的兽骨长矛柱
  addCylinder(group, 0.04, 0.07, 2.6, 5, 'BoneWeathered', [-1.45, 1.1, 3.0], [0.1, 0, -0.15]);
  addCylinder(group, 0.04, 0.07, 2.6, 5, 'BoneWeathered', [1.45, 1.1, 3.0], [0.1, 0, 0.15]);

  return group;
}

/* 2. 战矛刺桩茅草屋 (room_hut_wars */
function buildHutWarspears() {
  const group = buildBarbarianHutBase();

  // 门两侧斜插地面的尖锐削尖木桩拒马刺（深入泥土）
  const stakeSpikes = [
    { pos: [-1.6, 0.8, 2.9], rot: [0.3, 0.4, -0.5] },
    { pos: [-1.9, 0.7, 2.5], rot: [0.1, 0.6, -0.6] },
    { pos: [1.6, 0.8, 2.9], rot: [0.3, -0.4, 0.5] },
    { pos: [1.9, 0.7, 2.5], rot: [0.1, -0.6, 0.6] },
  ];
  for (const s of stakeSpikes) {
    addCylinder(group, 0.04, 0.11, 2.1, 5, 'WoodRough', s.pos, s.rot);
    // 淬火发黑的尖端
    addCone(group, 0.08, 0.4, 5, 'WoodCharred', [s.pos[0] * 1.15, s.pos[1] + 0.55, s.pos[2] * 1.05], s.rot);
  }

  // 门左侧立战矛插桩：顶端插有带角的风化兽头骨
  addCylinder(group, 0.07, 0.1, 2.8, 6, 'WoodRough', [-1.4, 1.2, 3.15]);
  addBox(group, 0.35, 0.28, 0.42, 'BoneIvory', [-1.4, 2.6, 3.15], [0.15, 0.2, 0]);
  addCylinder(group, 0.03, 0.05, 0.5, 4, 'BoneIvory', [-1.6, 2.8, 3.1], [0.3, 0, -0.5]);
  addCylinder(group, 0.03, 0.05, 0.5, 4, 'BoneIvory', [-1.2, 2.8, 3.1], [0.3, 0, 0.5]);

  // 门顶战矛斜交叉架设 (两把蛮族黑石长战矛)
  addCylinder(group, 0.03, 0.04, 2.8, 5, 'WoodBranch', [0, 2.6, 3.22], [0, 0, 0.75]);
  addBox(group, 0.12, 0.35, 0.05, 'StoneFlint', [-0.95, 3.5, 3.25], [0, 0, 0.75]);
  addCylinder(group, 0.03, 0.04, 2.8, 5, 'WoodBranch', [0, 2.6, 3.22], [0, 0, -0.75]);
  addBox(group, 0.12, 0.35, 0.05, 'StoneFlint', [0.95, 3.5, 3.25], [0, 0, -0.75]);

  // 挂在门楣上的蛮族破旧血红战幡条
  addBox(group, 0.25, 0.7, 0.04, 'WarOchre', [-0.4, 1.8, 3.18], [0, 0, 0.1]);
  addBox(group, 0.22, 0.8, 0.04, 'WarBlack', [0.4, 1.75, 3.18], [0, 0, -0.08]);

  return group;
}

/* 3. 缝合兽皮补丁茅草屋 (room_hut_pa */
function buildHutPatchfur() {
  const group = buildBarbarianHutBase();

  // 屋顶大面积披覆斑驳的粗缝生兽皮补丁 (红棕革皮、黑
  // 西侧大毛皮补丁
  addBox(group, 2.3, 0.1, 1.8, 'HideLeather', [-1.9, 2.1, 0.8], [0.4, 0.6, -0.45]);
  // 东侧厚黑兽皮补丁
  addBox(group, 2.1, 0.1, 1.9, 'HideDark', [1.8, 2.2, -0.7], [-0.5, -0.7, 0.4]);
  // 顶部灰褐毛皮披垫
  addBox(group, 1.6, 0.08, 1.5, 'HideFur', [0.3, 3.2, 0.4], [0.2, 0.1, 0.3]);

  // 粗生皮缝合交叉扎线 (Low Poly 缝合线痕)
  for (let i = 0; i < 4; i++) {
    addBox(group, 0.06, 0.06, 0.35, 'RopeRawhide', [-1.2 + i * 0.3, 2.35, 1.4], [0.3, 0.5, 0.4]);
  }

  // 门侧靠墙立着的人字形晾皮木架
  addCylinder(group, 0.05, 0.06, 2.1, 5, 'WoodBranch', [1.6, 0.95, 2.8], [0.2, 0, -0.2]);
  addCylinder(group, 0.05, 0.06, 2.1, 5, 'WoodBranch', [2.3, 0.95, 2.6], [0.2, 0, 0.2]);
  addCylinder(group, 0.04, 0.04, 1.2, 4, 'WoodBranch', [1.95, 1.6, 2.7], [0, 0.3, Math.PI / 2]);
  // 紧绷在架上的生兽皮
  addBox(group, 0.8, 0.9, 0.05, 'HideLeather', [1.95, 1.1, 2.72], [0.2, 0.1, 0]);

  // 悬挂在檐角下的风干小兽皮卷
  addCylinder(group, 0.12, 0.12, 0.6, 6, 'HideFur', [-1.4, 1.8, 3.1], [0, 0, Math.PI / 2]);

  return group;
}

/* 4. 拒马荆棘茅草屋 (room_hut_barr */
function buildHutBarricade() {
  const group = buildBarbarianHutBase();

  // 门前右侧与左侧布置粗木拒马 (X型交叉扎木 + 贯
  // 左侧拒马
  addCylinder(group, 0.06, 0.08, 1.8, 5, 'WoodRough', [-1.8, 0.7, 3.2], [0.4, 0, 0.5]);
  addCylinder(group, 0.06, 0.08, 1.8, 5, 'WoodRough', [-1.8, 0.7, 3.2], [-0.4, 0, 0.5]);
  addCylinder(group, 0.05, 0.07, 1.9, 5, 'WoodRough', [-1.8, 0.7, 3.2], [0, 0, -0.5]);
  // 贯穿尖刺
  addCylinder(group, 0.05, 0.07, 2.2, 5, 'WoodBranch', [-1.8, 0.75, 3.2], [0, Math.PI / 2, 0]);
  addCone(group, 0.07, 0.35, 5, 'WoodCharred', [-1.8, 0.75, 4.3], [Math.PI / 2, 0, 0]);

  // 右侧拒马
  addCylinder(group, 0.06, 0.08, 1.8, 5, 'WoodRough', [1.8, 0.7, 3.2], [0.4, 0, -0.5]);
  addCylinder(group, 0.06, 0.08, 1.8, 5, 'WoodRough', [1.8, 0.7, 3.2], [-0.4, 0, -0.5]);
  addCylinder(group, 0.05, 0.07, 1.9, 5, 'WoodRough', [1.8, 0.7, 3.2], [0, 0, 0.5]);
  addCylinder(group, 0.05, 0.07, 2.2, 5, 'WoodBranch', [1.8, 0.75, 3.2], [0, Math.PI / 2, 0]);
  addCone(group, 0.07, 0.35, 5, 'WoodCharred', [1.8, 0.75, 4.3], [Math.PI / 2, 0, 0]);

  // 屋檐缠绕的荒野带刺荆棘与警示枯骨串
  addCylinder(group, 0.03, 0.03, 2.5, 4, 'WoodCharred', [0, 2.45, 3.16], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 5; i++) {
    const rx = -0.8 + i * 0.4;
    addBox(group, 0.08, 0.08, 0.08, 'WoodCharred', [rx, 2.45, 3.2], [0.5, i * 0.6, 0.3]);
    addCylinder(group, 0.015, 0.025, 0.35, 4, 'BoneWeathered', [rx, 2.1, 3.2], [0, 0, (i % 2 === 0 ? 0.1 : -0.1)]);
  }

  return group;
}

/* 5. 蛮族火把祭石茅草屋 (room_hut_sh */
function buildHutShrine() {
  const group = buildBarbarianHutBase();

  // 门两侧两根粗壮高耸的原木火把支柱 (原木桩深入地下
  // 左火把
  addCylinder(group, 0.08, 0.11, 2.6, 6, 'WoodRough', [-1.45, 1.1, 3.15]);
  addBox(group, 0.28, 0.32, 0.28, 'WoodCharred', [-1.45, 2.3, 3.15]);
  addCone(group, 0.2, 0.45, 6, 'FlameOrange', [-1.45, 2.6, 3.15]);
  addCone(group, 0.12, 0.25, 5, 'EmberRed', [-1.45, 2.42, 3.15]);

  // 右火把
  addCylinder(group, 0.08, 0.11, 2.6, 6, 'WoodRough', [1.45, 1.1, 3.15]);
  addBox(group, 0.28, 0.32, 0.28, 'WoodCharred', [1.45, 2.3, 3.15]);
  addCone(group, 0.2, 0.45, 6, 'FlameOrange', [1.45, 2.6, 3.15]);
  addCone(group, 0.12, 0.25, 5, 'EmberRed', [1.45, 2.42, 3.15]);

  // 门侧左下角的暗黑玄武岩祭祀石堆与血红颜料涂层
  addCylinder(group, 0.35, 0.45, 0.5, 6, 'StoneBasalt', [-2.0, 0.2, 2.7]);
  addCylinder(group, 0.25, 0.32, 0.4, 5, 'StoneBasalt', [-1.9, 0.6, 2.7]);
  addBox(group, 0.18, 0.15, 0.18, 'StoneFlint', [-2.1, 0.35, 2.3]);
  // 祭石顶部的血色涂抹与奉纳粗陶小碗
  addBox(group, 0.3, 0.04, 0.3, 'WarOchre', [-1.9, 0.81, 2.7]);
  addCylinder(group, 0.09, 0.07, 0.1, 6, 'WoodCharred', [-1.9, 0.86, 2.7]);

  // 门楣上雕刻的蛮族图腾红赭印记横板
  addBox(group, 1.2, 0.22, 0.12, 'WoodBranch', [0, 2.5, 3.18]);
  addBox(group, 0.8, 0.1, 0.04, 'WarOchre', [0, 2.5, 3.25]);

  return group;
}

/* 1. 篝火堆 (yard_campfire) */
function buildYardCampfire() {
  const group = new THREE.Group();

  // 中心天然深灰粗糙河卵石与玄武岩围圈 (直径 2.4
  const rockCount = 10;
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2;
    const rx = Math.cos(a) * 1.15;
    const rz = Math.sin(a) * 1.15;
    const rMat = i % 3 === 0 ? 'StoneBasalt' : 'StoneRiver';
    addCylinder(group, 0.18, 0.22, 0.38, 6, rMat, [rx, 0.12, rz], [0.1, a, 0.1]);
  }

  // 内部焦黑原木与堆叠炭木
  const logs = [
    { p: [0, 0.16, 0], r: [0, 0.4, Math.PI / 2] },
    { p: [0.08, 0.24, 0.05], r: [0, -0.8, Math.PI / 2] },
    { p: [-0.05, 0.32, -0.05], r: [0, 1.2, Math.PI / 2] },
    { p: [0.1, 0.38, 0], r: [0.2, 0.1, Math.PI / 2] },
  ];
  for (const l of logs) {
    addCylinder(group, 0.11, 0.13, 1.4, 6, 'WoodCharred', l.p, l.r);
  }

  // 炽烈橙黄明火与底层暗红余烬
  addCone(group, 0.55, 1.1, 6, 'FlameOrange', [0, 0.65, 0]);
  addCone(group, 0.4, 0.9, 5, 'FlameOrange', [0.15, 0.7, 0.15], [0.1, 0.5, 0]);
  addCone(group, 0.35, 0.75, 5, 'FlameOrange', [-0.15, 0.65, -0.1], [-0.1, -0.3, 0]);
  addCylinder(group, 0.7, 0.75, 0.22, 7, 'EmberRed', [0, 0.12, 0]);

  // 人字形烤肉木叉支架 (两侧深入地下 -0.3m，高
  addCylinder(group, 0.05, 0.07, 1.9, 5, 'WoodBranch', [-1.4, 0.7, 0], [0, 0, 0.1]);
  addCylinder(group, 0.04, 0.05, 1.2, 4, 'WoodBranch', [-1.4, 0.6, -0.4], [0.4, 0, 0]);
  addCylinder(group, 0.05, 0.07, 1.9, 5, 'WoodBranch', [1.4, 0.7, 0], [0, 0, -0.1]);
  addCylinder(group, 0.04, 0.05, 1.2, 4, 'WoodBranch', [1.4, 0.6, -0.4], [0.4, 0, 0]);
  // 贯穿横杆烤叉
  addCylinder(group, 0.04, 0.04, 3.1, 5, 'WoodBranch', [0, 1.35, 0], [0, 0, Math.PI / 2]);
  // 串在横杆上的大块整头野兽烤肉
  addBox(group, 0.95, 0.45, 0.55, 'DriedMeat', [0, 1.35, 0], [0.1, 0.2, 0]);
  addCylinder(group, 0.03, 0.05, 0.4, 4, 'BoneIvory', [0.55, 1.35, 0], [0, 0, Math.PI / 2]);

  // 周围 3 根原木坐桩（桩底深扎地下 -0.3m）
  const seats = [
    { p: [-1.8, 0.22, 1.4], r: [0.05, 0.3, 0] },
    { p: [1.8, 0.22, 1.3], r: [-0.05, -0.4, 0] },
    { p: [0.1, 0.22, -1.9], r: [0.08, 1.1, 0] },
  ];
  for (const s of seats) {
    addCylinder(group, 0.24, 0.28, 0.75, 7, 'WoodRough', s.p, s.r);
  }

  addSocket(group, 'socket_campfire', [0, 0, 0]);
  return group;
}

/* 2. 木材架 (yard_woodrack) */
function buildYardWoodrack() {
  const group = new THREE.Group();

  // 左右两组大 X 型斜撑原木支架（桩脚深扎地下 -0
  for (const x of [-1.8, 1.8]) {
    addCylinder(group, 0.09, 0.12, 2.4, 6, 'WoodRough', [x, 0.85, 0], [0.45, 0, 0]);
    addCylinder(group, 0.09, 0.12, 2.4, 6, 'WoodRough', [x, 0.85, 0], [-0.45, 0, 0]);
    // 粗绳十字绑扎
    addBox(group, 0.26, 0.26, 0.26, 'RopeRawhide', [x, 0.85, 0]);
  }

  // 架底纵向连接粗木
  addCylinder(group, 0.08, 0.09, 4.0, 5, 'WoodRough', [0, 0.35, -0.5], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.08, 0.09, 4.0, 5, 'WoodRough', [0, 0.35, 0.5], [0, 0, Math.PI / 2]);

  // 分层堆叠的粗原木 (底层 4 根，中层 3 根，顶
  for (let i = 0; i < 4; i++) {
    const z = -0.55 + i * 0.36;
    addCylinder(group, 0.11, 0.13, 3.8, 6, 'WoodRough', [0, 0.72, z], [0, 0, Math.PI / 2]);
  }
  for (let i = 0; i < 3; i++) {
    const z = -0.36 + i * 0.36;
    addCylinder(group, 0.10, 0.12, 3.6, 6, 'WoodRough', [0, 0.95, z], [0, 0, Math.PI / 2]);
  }
  for (let i = 0; i < 2; i++) {
    const z = -0.18 + i * 0.36;
    addCylinder(group, 0.09, 0.11, 3.4, 6, 'WoodRough', [0, 1.16, z], [0, 0, Math.PI / 2]);
  }

  // 旁侧地面劈柴堆与砧木树桩 (深入地下 -0.3m)
  addCylinder(group, 0.32, 0.36, 0.85, 7, 'WoodRough', [0, 0.22, 1.8]);
  // 树桩上嵌入的打制黑灰燧石重斧
  addBox(group, 0.28, 0.08, 0.16, 'StoneFlint', [0.05, 0.72, 1.8], [0, 0.2, 0.3]);
  addCylinder(group, 0.03, 0.035, 0.7, 5, 'WoodBranch', [0.28, 0.85, 1.85], [0, 0, -0.6]);

  // 散落劈裂短木柴堆
  const piles = [
    { p: [-0.9, 0.12, 1.7], r: [0.1, 0.6, Math.PI / 2] },
    { p: [-0.7, 0.15, 1.9], r: [-0.2, -0.4, Math.PI / 2] },
    { p: [0.9, 0.12, 1.7], r: [0.3, 0.2, Math.PI / 2] },
  ];
  for (const p of piles) {
    addCylinder(group, 0.06, 0.08, 0.9, 5, 'WoodBranch', p.p, p.r);
  }

  addSocket(group, 'socket_woodrack', [0, 0, 0]);
  return group;
}

/* 3. 晾晒架 (yard_dryingrack) */
function buildYardDryingrack() {
  const group = new THREE.Group();

  // 三根粗树叉立柱搭建的双跨高木架 (桩脚深扎 -0.
  const posts = [-2.2, 0.0, 2.2];
  for (const px of posts) {
    addCylinder(group, 0.09, 0.12, 2.8, 6, 'WoodRough', [px, 1.1, 0]);
    addCylinder(group, 0.05, 0.07, 1.9, 5, 'WoodBranch', [px, 0.7, -0.7], [0.55, 0, 0]);
    addCylinder(group, 0.05, 0.07, 1.9, 5, 'WoodBranch', [px, 0.7, 0.7], [-0.55, 0, 0]);
  }
  // 上下两道长挂木杆
  addCylinder(group, 0.07, 0.08, 5.2, 6, 'WoodRough', [0, 2.2, 0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.06, 0.06, 5.0, 5, 'WoodBranch', [0, 1.55, 0], [0, 0, Math.PI / 2]);

  // 垂挂悬晒物：粗红肉块条、干鱼、野山草药根
  const hangList = [
    { x: -1.7, type: 'meat', y: 1.45 },
    { x: -1.1, type: 'fish', y: 1.45 },
    { x: -0.5, type: 'root', y: 1.45 },
    { x: 0.5, type: 'meat', y: 1.45 },
    { x: 1.1, type: 'fish', y: 1.45 },
    { x: 1.7, type: 'root', y: 1.45 },
    { x: -0.8, type: 'meat', y: 2.1 },
    { x: 0.8, type: 'meat', y: 2.1 },
  ];
  for (const it of hangList) {
    addCylinder(group, 0.015, 0.015, 0.35, 4, 'RopeRawhide', [it.x, it.y + 0.1, 0]);
    if (it.type === 'meat') {
      addBox(group, 0.22, 0.7, 0.14, 'DriedMeat', [it.x, it.y - 0.28, 0]);
    } else if (it.type === 'fish') {
      addCylinder(group, 0.08, 0.11, 0.65, 5, 'DriedFish', [it.x, it.y - 0.28, 0]);
    } else {
      addBox(group, 0.24, 0.6, 0.22, 'DriedRoot', [it.x, it.y - 0.26, 0]);
    }
  }

  // 晾架下方铺设的粗糙树皮垫 (摊晒野山坚果与红浆果)
  addBox(group, 1.8, 0.03, 1.1, 'ThatchDark', [0, 0.02, 1.5]);
  addBox(group, 1.4, 0.03, 0.8, 'WarOchre', [0, 0.05, 1.5]);

  addSocket(group, 'socket_dryingrack', [0, 0, 0]);
  return group;
}

/* 4. 神秘木图腾 (yard_woodtotem) */
function buildYardWoodtotem() {
  const group = new THREE.Group();

  // 1. 中心高耸的神秘原木主图腾柱（高 4.2m，底
  addCylinder(group, 0.22, 0.28, 4.4, 7, 'WoodRough', [0, 1.85, 0]);

  // 2. 柱身雕凿的凹凸狰狞鬼面与螺旋神纹节
  addCylinder(group, 0.32, 0.35, 0.8, 7, 'WoodCharred', [0, 1.6, 0]);
  addCylinder(group, 0.30, 0.33, 0.7, 7, 'WoodCharred', [0, 2.7, 0]);
  // 红色与黑色战纹彩绘圈
  addBox(group, 0.55, 0.18, 0.55, 'WarOchre', [0, 1.3, 0]);
  addBox(group, 0.52, 0.18, 0.52, 'WarBlack', [0, 2.2, 0]);
  addBox(group, 0.48, 0.18, 0.48, 'WarOchre', [0, 3.2, 0]);

  // 3. 图腾顶部横木与巨兽头骨
  addCylinder(group, 0.08, 0.08, 1.9, 6, 'WoodRough', [0, 3.75, 0], [0, 0, Math.PI / 2]);
  // 顶端大兽颅骨
  addBox(group, 0.45, 0.36, 0.55, 'BoneIvory', [0, 4.05, 0], [0.1, 0, 0]);
  // 左右一对张扬长兽角
  addCylinder(group, 0.04, 0.07, 1.1, 5, 'BoneIvory', [-0.65, 4.3, 0], [0.2, 0, -0.65]);
  addCylinder(group, 0.04, 0.07, 1.1, 5, 'BoneIvory', [0.65, 4.3, 0], [0.2, 0, 0.65]);

  // 4. 横木两端悬挂的羽毛骨饰与生皮绳带
  addBox(group, 0.12, 0.6, 0.03, 'BoneWeathered', [-0.85, 3.3, 0], [0, 0, 0.1]);
  addBox(group, 0.12, 0.6, 0.03, 'BoneWeathered', [0.85, 3.3, 0], [0, 0, -0.1]);

  // 5. 周围 4 根倾斜环绕的小祭司木桩（插在土中，
  const subStakes = [
    { p: [-1.4, 0.6, -1.2], r: [0.15, 0, -0.15] },
    { p: [1.4, 0.6, -1.2], r: [0.15, 0, 0.15] },
    { p: [-1.4, 0.6, 1.2], r: [-0.15, 0, -0.15] },
    { p: [1.4, 0.6, 1.2], r: [-0.15, 0, 0.15] },
  ];
  for (const st of subStakes) {
    addCylinder(group, 0.07, 0.09, 1.6, 5, 'WoodRough', st.p, st.r);
    addBox(group, 0.18, 0.15, 0.18, 'BoneWeathered', [st.p[0], 1.25, st.p[2]]);
  }

  addSocket(group, 'socket_woodtotem', [0, 0, 0]);
  return group;
}

/* 5. 插在木桩上的石斧和削尖的木棍 (yard_w */
function buildYardWeaponposts() {
  const group = new THREE.Group();

  // 1. 三根错落有致的粗糙大树桩（桩底深扎地下 -0
  // 树桩 A (主桩，左侧)
  addCylinder(group, 0.32, 0.38, 1.1, 7, 'WoodRough', [-1.1, 0.35, 0.2]);
  // 树桩 B (矮宽桩，右侧)
  addCylinder(group, 0.36, 0.42, 0.85, 8, 'WoodRough', [1.2, 0.22, -0.3]);
  // 树桩 C (次桩，后侧)
  addCylinder(group, 0.26, 0.30, 1.3, 7, 'WoodRough', [-0.2, 0.45, -1.4]);

  // 2. 插在木桩上的石斧 (两把打制石战斧深劈嵌入树
  // 石斧 1：深深砍入树桩 A 顶端
  addBox(group, 0.32, 0.09, 0.18, 'StoneFlint', [-1.1, 0.95, 0.2], [0, 0.3, 0.25]);
  addCylinder(group, 0.035, 0.04, 0.85, 5, 'WoodBranch', [-0.85, 1.1, 0.3], [0, 0, -0.55]);
  addBox(group, 0.14, 0.14, 0.14, 'RopeRawhide', [-1.02, 0.98, 0.25]); // 绑绳节点

  // 石斧 2：斜劈入树桩 B 顶端
  addBox(group, 0.30, 0.08, 0.16, 'StoneFlint', [1.2, 0.72, -0.3], [0.2, -0.4, -0.15]);
  addCylinder(group, 0.035, 0.04, 0.8, 5, 'WoodBranch', [1.4, 0.88, -0.2], [0.4, 0, 0.5]);
  addBox(group, 0.13, 0.13, 0.13, 'RopeRawhide', [1.28, 0.76, -0.25]);

  // 3. 削尖的木棍 (斜插在地面与木架上的凶猛淬火木
  // 一排斜插在地面、斜指前方的削尖木棍防卫刺 (削尖且
  const sharpStakes = [
    { p: [-1.8, 0.65, 1.4], r: [-0.45, 0.2, -0.2] },
    { p: [-1.3, 0.75, 1.5], r: [-0.5, 0, 0] },
    { p: [-0.7, 0.8, 1.6], r: [-0.48, -0.15, 0.1] },
    { p: [0.6, 0.75, 1.5], r: [-0.52, 0.1, 0] },
    { p: [1.2, 0.7, 1.4], r: [-0.45, -0.2, 0.2] },
    { p: [1.7, 0.65, 1.3], r: [-0.4, -0.3, 0.3] },
  ];
  for (const s of sharpStakes) {
    // 粗木棍竿体 (长 2.1m)
    addCylinder(group, 0.035, 0.055, 1.8, 5, 'WoodRough', s.p, s.r);
    // 削尖的淬火硬刺尖端
    const tipX = s.p[0] + Math.sin(s.r[2]) * 0.9;
    const tipY = s.p[1] + Math.cos(s.r[0]) * 0.8;
    const tipZ = s.p[2] + Math.sin(s.r[0]) * 0.9;
    addCone(group, 0.05, 0.45, 5, 'WoodCharred', [tipX, tipY, tipZ], s.r);
  }

  addCylinder(group, 0.04, 0.04, 2.2, 5, 'WoodBranch', [-0.5, 0.9, -1.2], [0.2, 0, -0.15]);
  addCone(group, 0.045, 0.4, 5, 'WoodCharred', [-0.5, 1.9, -1.2], [0.2, 0, -0.15]);
  addCylinder(group, 0.04, 0.04, 2.2, 5, 'WoodBranch', [0.1, 0.9, -1.3], [-0.15, 0, 0.18]);
  addCone(group, 0.045, 0.4, 5, 'WoodCharred', [0.1, 1.9, -1.3], [-0.15, 0, 0.18]);

  addSocket(group, 'socket_weaponposts', [0, 0, 0]);
  return group;
}

/* 6. 石器台 (yard_stonework) */
function buildYardStonework() {
  const group = new THREE.Group();

  // 中心巨大平顶玄武岩石砧台 (巨石基底深入地下 -0
  addCylinder(group, 1.0, 1.25, 1.15, 8, 'StoneBasalt', [0, 0.32, 0]);
  // 经年砸打的微凹工作台顶面
  addCylinder(group, 0.92, 0.98, 0.22, 8, 'StoneFlint', [0, 0.88, 0]);

  // 台面上放置的打制石器与工具：
  // 1. 打制中的双面燧石手斧毛坯
  addBox(group, 0.38, 0.07, 0.2, 'StoneFlint', [0.18, 1.02, 0.12], [0, 0.35, 0]);
  // 2. 燧石锋利刮削器
  addBox(group, 0.2, 0.04, 0.12, 'StoneFlint', [-0.28, 1.01, -0.18], [0, -0.45, 0]);
  // 3. 浑圆河卵石打制石锤
  addCylinder(group, 0.14, 0.15, 0.18, 6, 'StoneRiver', [0.38, 1.05, -0.25]);

  // 台旁堆放的毛料巨石 (深入地下 -0.25m)
  addCylinder(group, 0.35, 0.42, 0.45, 6, 'StoneBasalt', [-1.5, 0.18, 0.9]);
  addCylinder(group, 0.28, 0.34, 0.35, 6, 'StoneRiver', [-1.8, 0.15, 0.5]);

  // 原始工匠坐桩 (深入地下 -0.3m)
  addCylinder(group, 0.3, 0.34, 0.7, 7, 'WoodRough', [0, 0.16, 1.5]);

  // 散落一地的崩落锋利碎燧石屑
  for (let i = 0; i < 7; i++) {
    const rx = (i % 2 === 0 ? 1 : -1) * (0.6 + i * 0.16);
    const rz = (i % 3 === 0 ? 1 : -1) * (0.5 + i * 0.12);
    addBox(group, 0.11, 0.02, 0.09, 'StoneFlint', [rx, 0.02, rz], [0, i * 0.6, 0]);
  }

  addSocket(group, 'socket_stonework', [0, 0, 0]);
  return group;
}

// 7. 门单位构建器 (木板门、骨头装饰门、叶片装饰

/* 基础粗厚双开木板门架构建器 */
function buildDoorBaseWoodPlanks() {
  const group = new THREE.Group();

  // 粗原木门柱立柱 (两侧深入地下 -0.2m)
  addCylinder(group, 0.13, 0.15, 2.5, 7, 'WoodRough', [-1.02, 1.05, 0]);
  addCylinder(group, 0.13, 0.15, 2.5, 7, 'WoodRough', [1.02, 1.05, 0]);
  // 门楣粗横梁
  addCylinder(group, 0.12, 0.12, 2.4, 6, 'WoodRough', [0, 2.2, 0], [0, 0, Math.PI / 2]);

  // 双扇厚木板门页 (左扇与右扇，略带不同微开角度)
  // 左门扇 (由粗厚木板拼成)
  addBox(group, 0.92, 1.98, 0.12, 'WoodPlank', [-0.49, 1.05, 0.03], [0, 0.06, 0]);
  // 右门扇
  addBox(group, 0.92, 1.98, 0.12, 'WoodPlank', [0.49, 1.05, -0.03], [0, -0.06, 0]);

  // 上下加固横木条
  addBox(group, 1.88, 0.13, 0.16, 'WoodBranch', [0, 0.52, 0]);
  addBox(group, 1.88, 0.13, 0.16, 'WoodBranch', [0, 1.62, 0]);

  // 粗生皮绳拉手
  addBox(group, 0.08, 0.2, 0.12, 'HideLeather', [-0.16, 1.08, 0.1]);
  addBox(group, 0.08, 0.2, 0.12, 'HideLeather', [0.16, 1.08, 0.1]);

  return group;
}

/* 1. 木板门 (door_woodplank) */
function buildDoorWoodplank() {
  const group = buildDoorBaseWoodPlanks();

  // 原木销钉与额外的皮带斜撑
  addBox(group, 1.4, 0.08, 0.14, 'WoodBranch', [-0.48, 1.08, 0.04], [0, 0, 0.65]);
  addBox(group, 1.4, 0.08, 0.14, 'WoodBranch', [0.48, 1.08, -0.04], [0, 0, -0.65]);

  return group;
}

/* 2. 骨头装饰的木板门 (door_bonepla */
function buildDoorBoneplank() {
  const group = buildDoorBaseWoodPlanks();

  // 门楣上方悬挂横向兽角与兽骨
  addBox(group, 0.5, 0.32, 0.45, 'BoneIvory', [0, 2.38, 0.1], [0.1, 0, 0]);
  addCylinder(group, 0.035, 0.06, 0.8, 5, 'BoneIvory', [-0.45, 2.55, 0.1], [0.2, 0, -0.55]);
  addCylinder(group, 0.035, 0.06, 0.8, 5, 'BoneIvory', [0.45, 2.55, 0.1], [0.2, 0, 0.55]);

  // 门扇面上镶嵌加固的兽肋骨斜交叉装饰 (左右两侧各三
  for (let i = 0; i < 3; i++) {
    const y = 0.6 + i * 0.45;
    // 左门扇肋骨
    addCylinder(group, 0.02, 0.035, 0.75, 4, 'BoneWeathered', [-0.5, y, 0.12], [0, 0, 0.55]);
    // 右门扇肋骨
    addCylinder(group, 0.02, 0.035, 0.75, 4, 'BoneWeathered', [0.5, y, 0.12], [0, 0, -0.55]);
  }

  // 门中央装饰的一对兽下颌骨
  addBox(group, 0.12, 0.4, 0.08, 'BoneIvory', [-0.18, 1.4, 0.12], [0, 0, 0.2]);
  addBox(group, 0.12, 0.4, 0.08, 'BoneIvory', [0.18, 1.4, 0.12], [0, 0, -0.2]);

  return group;
}

/* 3. 叶片装饰的木板门 (door_leafpla */
function buildDoorLeafplank() {
  const group = buildDoorBaseWoodPlanks();

  // 门楣与门框缠绕的天然野山粗藤蔓
  addCylinder(group, 0.04, 0.04, 2.3, 5, 'WoodBranch', [0, 2.22, 0.1], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.035, 0.035, 2.2, 5, 'WoodBranch', [-0.98, 1.1, 0.09]);
  addCylinder(group, 0.035, 0.035, 2.2, 5, 'WoodBranch', [0.98, 1.1, 0.09]);

  // 统一花瓣/叶片单位（来自 000base/vege
  // 在门楣粗藤蔓与门扇正面编织密集的野生阔叶串（深绿
  // 1. 门楣横向叶片带 (共 16 片风筝形上扬兜状
  for (let i = 0; i < 16; i++) {
    const lx = -0.9 + i * 0.12;
    const ly = 2.22 + (i % 3 === 0 ? 0.06 : -0.04);
    const lz = 0.13 + (i % 2 === 0 ? 0.02 : 0);
    const bearing = (i % 2 === 0 ? 1 : -1) * (Math.PI / 4 + (i * 0.15));
    const mat = i % 3 === 0 ? 'FoliageLight' : 'FoliageGreen';
    addPetalLeaf(group, [lx, ly, lz], bearing, 0.28, 0.18, mat, {
      pitch: 0.25 + (i % 3) * 0.08,
      cup: 0.32,
    });
  }

  // 2. 门框左立柱垂下的野生藤蔓叶片串 (10 片)
  for (let i = 0; i < 10; i++) {
    const ly = 0.4 + i * 0.17;
    const lx = -0.96 + (i % 2 === 0 ? 0.05 : -0.03);
    const lz = 0.12;
    const bearing = (i % 2 === 0 ? Math.PI * 0.8 : Math.PI * 1.2);
    const mat = i % 2 === 0 ? 'FoliageGreen' : 'FoliageLight';
    addPetalLeaf(group, [lx, ly, lz], bearing, 0.26, 0.16, mat, {
      pitch: 0.35,
      cup: 0.28,
    });
  }

  // 3. 门框右立柱垂下的野生藤蔓叶片串 (10 片)
  for (let i = 0; i < 10; i++) {
    const ly = 0.4 + i * 0.17;
    const lx = 0.96 + (i % 2 === 0 ? -0.05 : 0.03);
    const lz = 0.12;
    const bearing = (i % 2 === 0 ? -Math.PI * 0.2 : Math.PI * 0.2);
    const mat = i % 2 === 0 ? 'FoliageLight' : 'FoliageGreen';
    addPetalLeaf(group, [lx, ly, lz], bearing, 0.26, 0.16, mat, {
      pitch: 0.35,
      cup: 0.28,
    });
  }

  // 4. 门扇中间装饰的垂悬草叶花环结 (中央圆环编织
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const lx = Math.cos(angle) * 0.22;
    const ly = 1.45 + Math.sin(angle) * 0.22;
    const lz = 0.12;
    addPetalLeaf(group, [lx, ly, lz], angle, 0.24, 0.15, 'FoliageGreen', {
      pitch: 0.28,
      cup: 0.35,
    });
  }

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

  // 朝向内院放置门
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
  let lines = ['# Wavefront MTL file for Barbarian Camp Low Poly (house_0002)', ''];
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

// 10. 主执行流程
// 10. 模型注册表与主执行流程
export function createRegistry() {
  const registry = {
    // 5 种外侧装饰不同的茅草屋 (下带 0.3m 深灰
    room_hut_tusks: { mesh: buildHutTusks(), nameZh: '巨兽獠牙茅草屋', type: 'room', size: [8, 8], desc: '门楣悬挂粗壮巨兽弯獠牙与兽肋骨串，门侧设白骨战矛，负向轴带0.3m深灰褐色垦平泥土地基' },
    room_hut_warspears: { mesh: buildHutWarspears(), nameZh: '战矛刺桩茅草屋', type: 'room', size: [8, 8], desc: '门侧斜插削尖木桩拒马刺，立头骨战矛与血色战幡，负向轴带0.3m深灰褐色垦平泥土地基' },
    room_hut_patchfur: { mesh: buildHutPatchfur(), nameZh: '缝合兽皮补丁茅草屋', type: 'room', size: [8, 8], desc: '屋顶披覆缝合生牛皮与黑熊厚皮补丁，侧立人字晾皮架，负向轴带0.3m深灰褐色垦平泥土地基' },
    room_hut_barricade: { mesh: buildHutBarricade(), nameZh: '拒马荆棘茅草屋', type: 'room', size: [8, 8], desc: '门前置X型粗木尖刺拒马与缠绕带刺荆棘枯骨串，负向轴带0.3m深灰褐色垦平泥土地基' },
    room_hut_shrine: { mesh: buildHutShrine(), nameZh: '蛮族火把祭石茅草屋', type: 'room', size: [8, 8], desc: '门侧立高耸燃烧原木火把，置红赭血纹玄武岩祭台石堆，负向轴带0.3m深灰褐色垦平泥土地基' },

    // 6 种院单位 (完全无围栏，起伏地势适配，立柱深埋
    yard_campfire: { mesh: buildYardCampfire(), nameZh: '篝火堆', type: 'yard', size: [8, 8], desc: '天然河卵石圈、跳跃烈火、烤全兽人字木支架与原木坐桩，无围栏，柱脚深入地下' },
    yard_woodrack: { mesh: buildYardWoodrack(), nameZh: '木材架', type: 'yard', size: [8, 8], desc: 'X型粗树干绑扎储木架、分层堆叠原木、劈柴堆与嵌石斧树桩，无围栏，柱脚深入地下' },
    yard_dryingrack: { mesh: buildYardDryingrack(), nameZh: '晾晒架', type: 'yard', size: [8, 8], desc: '三叉双跨高木架、悬挂肉条鱼干药草根与晒果树皮垫，无围栏，柱脚深入地下' },
    yard_woodtotem: { mesh: buildYardWoodtotem(), nameZh: '神秘木图腾', type: 'yard', size: [8, 8], desc: '高耸狰狞鬼面原木图腾柱、兽骨长角、战纹彩绘与环绕祈福木桩，无围栏，柱脚深入地下' },
    yard_weaponposts: { mesh: buildYardWeaponposts(), nameZh: '插在木桩上的石斧和削尖的木棍', type: 'yard', size: [8, 8], desc: '多根大树桩深劈嵌石战斧，斜插成排淬火削尖尖锐木棍防卫刺，无围栏，柱脚深入地下' },
    yard_stonework: { mesh: buildYardStonework(), nameZh: '石器台', type: 'yard', size: [8, 8], desc: '巨型平顶玄武岩石砧台、燧石手斧毛坯、打制石锤与崩落石屑，无围栏，石基深入地下' },

    // 3 种门单位 (木板门、骨头装饰门、叶片装饰门)
    door_woodplank: { mesh: buildDoorWoodplank(), nameZh: '木板门', type: 'door', size: [2.2, 2.2, 0.2], desc: '粗原木门柱门框，粗糙手劈厚木板双开门扇带斜撑加固与生皮拉绳' },
    door_boneplank: { mesh: buildDoorBoneplank(), nameZh: '骨头装饰的木板门', type: 'door', size: [2.2, 2.2, 0.2], desc: '粗木板门上镶嵌排列兽肋骨交叉阵列、兽角门顶与下颌骨，生皮绑扎' },
    door_leafplank: { mesh: buildDoorLeafplank(), nameZh: '叶片装饰的木板门', type: 'door', size: [2.2, 2.2, 0.2], desc: '木板门缠绕野生藤蔓，镶嵌植物系统统一风筝形薄片叶片花环与下垂藤叶' },
  };

  return registry;
}

async function main() {
  console.log('\n=== house_0002 野蛮人营地 Low Poly 模型套件 (纯代码真源规范) ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(HOUSE_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_0002',
      name: '野蛮人营地 Low Poly 组合模型套件 (house_0002)',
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

    console.log(`[OK] ${id.padEnd(22)} | ${def.nameZh.padEnd(16)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入套件清单 manifest.json
  const manifestPath = path.resolve(HOUSE_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已更新: ${path.relative(HOUSE_DIR, manifestPath)}`);

  console.log('\n=== house_0002 野蛮人营地单体构建与元数据更新完毕！ ===\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[Error] 生成失败:', err);
    process.exit(1);
  });
}
