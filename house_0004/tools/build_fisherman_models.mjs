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

const THREE = await import(THREE_PATH);
const { GLTFExporter } = await import(GLTF_EXP_PATH);

console.log(`[house_0004] Three.js 版本: r${THREE.REVISION}`);

// 1. 材质定义 (Low Poly 滨海渔人部落材
const MAT_DEFS = {
  // 浮木与原木体系
  Driftwood: { color: 0x82705E, roughness: 0.88, metalness: 0.04, desc: '风化海滩浮木/灰褐浅木' },
  DriftwoodDark: { color: 0x514032, roughness: 0.90, metalness: 0.06, desc: '潮湿老浮木/深色木桩' },
  WoodPlank: { color: 0x8F6E4A, roughness: 0.84, metalness: 0.05, desc: '劈削厚木板/栈板' },
  WoodPole: { color: 0x9E7D52, roughness: 0.82, metalness: 0.05, desc: '支架直木杆/竹杆' },
  WoodBranch: { color: 0x6E553B, roughness: 0.86, metalness: 0.05, desc: '斜撑粗枝' },
  WoodCharred: { color: 0x22201F, roughness: 0.95, metalness: 0.02, desc: '焦炭烤黑木' },

  // 茅草与棕榈植被
  ThatchPalm: { color: 0xBA985A, roughness: 0.92, metalness: 0.0, desc: '金褐干棕榈叶/干茅草' },
  ThatchDark: { color: 0x8D6F39, roughness: 0.95, metalness: 0.0, desc: '深色老茅草檐' },
  LeafGreen: { color: 0x4A7A38, roughness: 0.82, metalness: 0.0, desc: '统一植物系统阔叶绿' },
  LeafPalmGreen: { color: 0x3D6830, roughness: 0.80, metalness: 0.0, desc: '深翠棕榈阔叶' },

  // 绳索、渔网与帆布
  RopeHemp: { color: 0xBFA470, roughness: 0.92, metalness: 0.0, desc: '粗麻绳/藤蔓绳' },
  FishnetMesh: { color: 0x968266, roughness: 0.90, metalness: 0.0, desc: '风化渔网编织层' },
  CanvasSail: { color: 0xD0C4A4, roughness: 0.95, metalness: 0.0, desc: '盐渍粗帆布/帐篷布' },
  CanvasDark: { color: 0x9F8E73, roughness: 0.96, metalness: 0.0, desc: '深色粗亚麻帐布' },

  // 海洋生物与渔获
  DriedFish: { color: 0x8E7B67, roughness: 0.82, metalness: 0.0, desc: '风干咸鱼' },
  FishSilver: { color: 0xA6B0B5, roughness: 0.55, metalness: 0.25, desc: '新鲜海鱼银鳞' },
  SeaweedKelp: { color: 0x3B4A2E, roughness: 0.78, metalness: 0.0, desc: '墨绿晾晒海带/海藻' },
  BoneIvory: { color: 0xE2DCCB, roughness: 0.70, metalness: 0.04, desc: '鲸鱼肋骨/鱼刺/骨叉' },
  ShellWhite: { color: 0xEAE5D8, roughness: 0.50, metalness: 0.12, desc: '白贝壳/牡蛎壳' },
  ShellConch: { color: 0xD68F7B, roughness: 0.65, metalness: 0.05, desc: '粉红海螺壳' },

  // 椰子体系
  CoconutHusk: { color: 0x6E482B, roughness: 0.94, metalness: 0.02, desc: '粗棕椰子外皮/棕丝' },
  CoconutShell: { color: 0x3D2415, roughness: 0.78, metalness: 0.04, desc: '坚硬深褐椰子壳' },
  CoconutMeat: { color: 0xF5F3EC, roughness: 0.55, metalness: 0.01, desc: '鲜嫩椰肉白' },

  // 石材、金属与矿物
  StoneBeach: { color: 0x767B7C, roughness: 0.88, metalness: 0.05, desc: '海滩圆卵石/石灶石' },
  StoneBasalt: { color: 0x3E4244, roughness: 0.85, metalness: 0.08, desc: '黑玄武岩/石斧刃' },
  FlintDark: { color: 0x2A2D30, roughness: 0.70, metalness: 0.15, desc: '深灰燧石' },
  IronMetal: { color: 0x2D3033, roughness: 0.45, metalness: 0.60, desc: '铁锅/生铁铸件' },

  // 陶器与水
  ClayPot: { color: 0x9E593E, roughness: 0.85, metalness: 0.05, desc: '粗陶水缸/红陶' },
  WaterClear: { color: 0x366878, roughness: 0.18, metalness: 0.20, desc: '缸中淡水/清水' },
  SoupBroth: { color: 0x7F6B48, roughness: 0.30, metalness: 0.10, desc: '石灶鱼汤' },

  // 火焰与余烬
  FireFlame: { color: 0xF39C12, emissive: 0xE67E22, roughness: 0.3, metalness: 0.0, desc: '明亮篝火' },
  FireEmber: { color: 0xC0392B, emissive: 0x962D22, roughness: 0.5, metalness: 0.0, desc: '暗红余烬' },

  // 室内暗部遮光
  InteriorDark: { color: 0x161412, roughness: 1.0, metalness: 0.0, desc: '门内暗部遮挡板' },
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

function addGable(group, w, h, d, matName, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const hw = w / 2, hd = d / 2;
  const verts = [
    -hw, 0, hd,   hw, 0, hd,   0, h, hd,
    -hw, 0, -hd,  hw, 0, -hd,  0, h, -hd
  ];
  const idx = [
    0, 1, 2,
    3, 5, 4,
    0, 3, 4,  0, 4, 1,
    0, 2, 5,  0, 5, 3,
    1, 4, 5,  1, 5, 2
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  const flatGeo = geo.toNonIndexed();
  flatGeo.computeVertexNormals();
  const m = new THREE.Mesh(flatGeo, MATERIALS[matName]);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function addSocket(group, name, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const empty = new THREE.Group();
  empty.name = name;
  empty.position.set(...pos);
  empty.rotation.set(...rot);
  group.add(empty);
  return empty;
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

function buildTentFishnet() {
  const group = new THREE.Group();

  const CONE_BASE_R = 3.3;
  const CONE_H = 3.6;
  const CONE_APEX_Y = 3.7;
  const CONE_BASE_Y = 0.1;

  function getConeRadius(y) {
    if (y >= CONE_APEX_Y) return 0;
    if (y <= CONE_BASE_Y) return CONE_BASE_R;
    return (CONE_BASE_R * (CONE_APEX_Y - y)) / CONE_H;
  }

  // 1. 五根粗浮木倾斜大骨架（两根在正门两侧形成门立
  // 底部深扎入地下至 Y: -0.25m，顶端在 Y:
  const poleThetas = [-0.52, 0.52, 1.72, Math.PI, -1.72];
  for (const th of poleThetas) {
    const groundR = 3.45;
    const gx = Math.sin(th) * groundR;
    const gz = Math.cos(th) * groundR;
    const topR = 0.32;
    const tx = Math.sin(th) * topR;
    const tz = Math.cos(th) * topR;

    // 主杆身 (从 -0.25m 到 4.3m)
    addCylinderBetween(group, [gx, -0.25, gz], [tx, 4.3, tz], 0.13, 0.08, 6, 'Driftwood');
    // 顶端伸出粗树尖 (从 4.3m 到 5.0m)
    const outX = Math.sin(th) * 0.55;
    const outZ = Math.cos(th) * 0.55;
    addCylinderBetween(group, [tx, 4.3, tz], [outX, 5.0, outZ], 0.08, 0.05, 5, 'Driftwood');
  }

  // 顶端交叉原木粗麻绳紧密缠绕捆扎球 (Y = 4.1
  addCylinder(group, 0.42, 0.42, 0.55, 8, 'RopeHemp', [0, 4.15, 0]);

  // 2. 锥形盐渍帆布帐篷主体 (16段平滑低多边形圆
  addCone(group, CONE_BASE_R, CONE_H, 16, 'CanvasSail', [0, 1.9, 0]);
  // 顶部内层深色加强帆布
  addCone(group, 2.4, 2.6, 14, 'CanvasDark', [0, 2.6, 0]);

  // 3. 地面防风固定桩（扎入地下 -0.25m）与斜
  const stakeThetas = [-1.15, -2.3, 0.0, 2.3, 1.15];
  for (const th of stakeThetas) {
    const sx = Math.sin(th) * 3.75;
    const sz = Math.cos(th) * 3.75;
    addCylinder(group, 0.05, 0.06, 0.55, 5, 'DriftwoodDark', [sx, 0.05, sz], [0.25, th, 0]);
    // 紧绷斜拉绳连接帐底与地桩
    const cx = Math.sin(th) * 2.8;
    const cz = Math.cos(th) * 2.8;
    addCylinderBetween(group, [cx, 0.9, cz], [sx, 0.2, sz], 0.015, 0.015, 4, 'RopeHemp');
  }

  // 4. 正南前门门洞结构 (Frame & Flap
  // 门楣粗原木横梁：连接左右门立柱 (Y = 2.15
  const leftDoorPostX = Math.sin(-0.52) * getConeRadius(2.15);
  const leftDoorPostZ = Math.cos(-0.52) * getConeRadius(2.15);
  const rightDoorPostX = Math.sin(0.52) * getConeRadius(2.15);
  const rightDoorPostZ = Math.cos(0.52) * getConeRadius(2.15);
  addCylinderBetween(group, [leftDoorPostX, 2.15, leftDoorPostZ], [rightDoorPostX, 2.15, rightDoorPostZ], 0.07, 0.07, 5, 'Driftwood');

  // 卷边门帘：卷起绑在门楣横梁上
  const beamCenterZ = (leftDoorPostZ + rightDoorPostZ) * 0.5;
  addCylinder(group, 0.10, 0.10, 1.25, 6, 'CanvasDark', [0, 2.22, beamCenterZ], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.11, 0.11, 0.05, 5, 'RopeHemp', [-0.35, 2.22, beamCenterZ], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.11, 0.11, 0.05, 5, 'RopeHemp', [0.35, 2.22, beamCenterZ], [0, 0, Math.PI / 2]);

  // 门两侧微展的帆布帘片 (贴合门框向外微倾)
  addBox(group, 0.28, 1.8, 0.06, 'CanvasSail', [leftDoorPostX + 0.1, 1.0, leftDoorPostZ + 0.15], [0, 0.35, 0.05]);
  addBox(group, 0.28, 1.8, 0.06, 'CanvasSail', [rightDoorPostX - 0.1, 1.0, rightDoorPostZ + 0.15], [0, -0.35, -0.05]);

  // 内部遮光暗板（位于门洞内侧，尺寸与深度严格收敛，绝
  addBox(group, 1.3, 1.85, 0.05, 'InteriorDark', [0, 1.0, 1.15]);

  // 5. 披挂在帐篷表面的真实菱形编织渔网 (Fish
  // 严格贴合圆锥表面半径 getConeRadius(
  // 覆盖范围：从正门右侧 theta = 0.55 环
  const netLevels = [0.45, 1.00, 1.55, 2.10, 2.65, 3.20];
  const netThetas = [0.55, 0.82, 1.08, 1.34, 1.60, 1.86, 2.12];

  // 计算网格节点坐标
  const netGrid = [];
  for (let j = 0; j < netLevels.length; j++) {
    const row = [];
    const y = netLevels[j];
    const r = getConeRadius(y) + 0.035;
    for (let i = 0; i < netThetas.length; i++) {
      const th = netThetas[i];
      row.push([Math.sin(th) * r, y, Math.cos(th) * r]);
    }
    netGrid.push(row);
  }

  // 绘制交叉菱形网格线 (真正的连续连贯渔网)
  for (let j = 0; j < netLevels.length - 1; j++) {
    for (let i = 0; i < netThetas.length - 1; i++) {
      const p00 = netGrid[j][i];
      const p10 = netGrid[j][i + 1];
      const p01 = netGrid[j + 1][i];
      const p11 = netGrid[j + 1][i + 1];

      // 对角线 1: (i, j) -> (i + 1,
      addCylinderBetween(group, p00, p11, 0.012, 0.012, 4, 'FishnetMesh');
      // 对角线 2: (i + 1, j) -> (i,
      addCylinderBetween(group, p10, p01, 0.012, 0.012, 4, 'FishnetMesh');
    }
  }

  // 顶端收拢粗缆绳 (连接顶层节点并绑在木立柱上)
  for (let i = 0; i < netThetas.length - 1; i++) {
    addCylinderBetween(group, netGrid[netLevels.length - 1][i], netGrid[netLevels.length - 1][i + 1], 0.02, 0.02, 4, 'RopeHemp');
  }

  // 网底垂挂陶石网坠 (贴在裙边地面)
  for (let i = 0; i < netThetas.length; i += 2) {
    const botKnot = netGrid[0][i];
    const sinkerY = botKnot[1] - 0.20;
    const sinkerR = getConeRadius(sinkerY) + 0.04;
    const th = netThetas[i];
    const sinkerPos = [Math.sin(th) * sinkerR, sinkerY, Math.cos(th) * sinkerR];
    addCylinderBetween(group, botKnot, sinkerPos, 0.008, 0.008, 4, 'RopeHemp');
    addCylinder(group, 0.04, 0.05, 0.12, 5, 'StoneBasalt', sinkerPos);
  }

  // 渔网节点上点缀的 4 枚白贝壳与干海星 (紧密吸附
  const shellKnots = [
    netGrid[1][1],
    netGrid[2][3],
    netGrid[3][2],
    netGrid[4][4],
  ];
  for (const kp of shellKnots) {
    addBox(group, 0.09, 0.11, 0.04, 'ShellWhite', kp, [0.4, Math.atan2(kp[0], kp[2]), 0]);
  }

  // 6. 门楣木梁垂挂的海螺风铃与贝壳串 (从门楣横梁
  const chimeXs = [-0.55, 0.55];
  for (const cx of chimeXs) {
    const beamY = 2.15;
    const beamZ = beamCenterZ;
    // 垂绳从门楣横梁向下延伸 0.65m
    addCylinderBetween(group, [cx, beamY, beamZ], [cx, beamY - 0.65, beamZ], 0.008, 0.008, 4, 'RopeHemp');
    // 白海贝
    addBox(group, 0.10, 0.12, 0.06, 'ShellWhite', [cx, beamY - 0.35, beamZ], [0.1, 0.2, 0]);
    // 粉红海螺
    addCone(group, 0.07, 0.16, 5, 'ShellConch', [cx, beamY - 0.55, beamZ], [-0.2, 0.3, 0]);
  }

  // 7. 牢牢捆扎在左门立柱上的磨光鲸骨大鱼钩 (零悬
  const hookTieY = 1.65;
  const hookX = leftDoorPostX;
  const hookZ = leftDoorPostZ;
  // 立柱绑绳圈
  addCylinder(group, 0.12, 0.12, 0.14, 6, 'RopeHemp', [hookX, hookTieY, hookZ]);
  // 鲸骨大鱼钩主弯柄
  addCylinder(group, 0.035, 0.025, 0.42, 5, 'BoneIvory', [hookX + 0.05, hookTieY - 0.20, hookZ + 0.10], [0.1, 0.2, 0.15]);
  // 底部倒钩弧
  addCylinder(group, 0.025, 0.02, 0.18, 4, 'BoneIvory', [hookX + 0.12, hookTieY - 0.38, hookZ + 0.12], [0, 0, 1.6]);
  addCone(group, 0.025, 0.08, 4, 'BoneIvory', [hookX + 0.15, hookTieY - 0.30, hookZ + 0.12], [0, 0, 0]);

  return group;
}

function buildTentDriedfish() {
  const group = new THREE.Group();

  // 1. 人字形前后双叉主浮木框架 (四根大木架向外叉
  const aFrames = [
    { z: -2.3, tilt: -0.05 },
    { z: 2.0, tilt: 0.05 },
  ];
  for (const f of aFrames) {
    addCylinderBetween(group, [-2.4, -0.25, f.z], [0, 3.6, f.z], 0.14, 0.09, 6, 'Driftwood');
    addCylinderBetween(group, [2.4, -0.25, f.z], [0, 3.6, f.z], 0.14, 0.09, 6, 'Driftwood');
    // 顶部交叉伸出横叉
    addCylinder(group, 0.08, 0.08, 0.8, 5, 'Driftwood', [-0.25, 3.8, f.z], [0, 0, 0.4]);
    addCylinder(group, 0.08, 0.08, 0.8, 5, 'Driftwood', [0.25, 3.8, f.z], [0, 0, -0.4]);
  }
  // 脊梁长横木 (长 5.2m)
  addCylinder(group, 0.11, 0.11, 5.0, 6, 'Driftwood', [0, 3.55, 0], [Math.PI / 2, 0, 0]);

  // 2. 双坡厚帆布与压顶棕榈草席
  addBox(group, 3.1, 0.12, 4.4, 'CanvasSail', [-1.3, 1.8, -0.1], [0, 0, 0.82]);
  addBox(group, 3.1, 0.12, 4.4, 'CanvasSail', [1.3, 1.8, -0.1], [0, 0, -0.82]);
  addBox(group, 1.0, 0.15, 4.6, 'ThatchPalm', [0, 3.5, -0.1]);

  // 3. 正南前门开放洞口与遮光暗板 (无门挂载点)
  addBox(group, 1.7, 2.2, 0.1, 'InteriorDark', [0, 1.1, 1.85]);
  // 门楣卷边遮阳帆布棚
  addBox(group, 1.8, 0.1, 0.8, 'CanvasDark', [0, 2.2, 2.2], [0.25, 0, 0]);

  // 4. 两侧向外悬挑的外挑晾鱼横杆 (左侧与右侧各一
  const rackSides = [-1, 1];
  for (const s of rackSides) {
    // 支撑悬挑立柱 (深扎入地下 -0.25m)
    addCylinder(group, 0.08, 0.09, 2.3, 5, 'WoodPole', [s * 2.7, 0.9, -0.8]);
    addCylinder(group, 0.08, 0.09, 2.3, 5, 'WoodPole', [s * 2.7, 0.9, 1.2]);
    // 悬挑横杆
    addCylinder(group, 0.05, 0.05, 2.6, 5, 'WoodPole', [s * 2.7, 1.9, 0.2], [Math.PI / 2, 0, 0]);

    // 挂晒咸鱼串 (每边悬挂 4 条开边风干鱼)
    for (let k = 0; k < 4; k++) {
      const fz = -0.6 + k * 0.55;
      const fy = 1.9;
      // 垂挂麻绳
      addCylinder(group, 0.01, 0.01, 0.35, 4, 'RopeHemp', [s * 2.7, fy - 0.15, fz]);
      // 开背风干海鱼 (双面微翘扁鱼)
      const fish = addBox(group, 0.08, 0.45, 0.16, 'DriedFish', [s * 2.7, fy - 0.45, fz], [0, 0, s * 0.15]);
      // 鱼尾收窄
      addBox(group, 0.04, 0.18, 0.08, 'FishSilver', [s * 2.7, fy - 0.70, fz]);
    }
  }

  // 5. 门侧悬挂编织粗竹鱼篓 (Creel / Fi
  // 从前人字木架向外伸出的一根挂篓短木枝 (完全连接在
  addCylinderBetween(group, [-1.2, 1.75, 2.0], [-1.45, 1.85, 2.2], 0.045, 0.04, 5, 'Driftwood');
  addCylinderBetween(group, [-1.45, 1.85, 2.2], [-1.45, 1.55, 2.2], 0.015, 0.015, 4, 'RopeHemp');
  addCylinder(group, 0.24, 0.18, 0.65, 7, 'ThatchDark', [-1.45, 1.25, 2.2], [0.2, 0.1, 0.3]);

  // 6. 门侧粗浮木腌鱼小木桶
  addCylinder(group, 0.32, 0.28, 0.5, 7, 'DriftwoodDark', [1.35, 0.25, 2.3]);
  addCylinder(group, 0.26, 0.26, 0.05, 7, 'DriedFish', [1.35, 0.45, 2.3]);

  return group;
}

function buildTentDriftwood() {
  const group = new THREE.Group();

  // 1. 拱形圆顶框架 (六段粗浮木与鲸肋拱肋，下扎至
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * 2.7;
    const pz = Math.sin(a) * 2.7;
    // 粗浮木底肋
    addCylinderBetween(group, [px, -0.25, pz], [px * 0.65, 2.1, pz * 0.65], 0.13, 0.10, 6, 'Driftwood');
    // 上部骨骼弧肋汇入顶盘
    addCylinderBetween(group, [px * 0.65, 2.1, pz * 0.65], [0, 3.8, 0], 0.10, 0.06, 5, 'BoneIvory');
  }
  // 顶端骨盘环
  addCylinder(group, 0.45, 0.45, 0.25, 7, 'BoneIvory', [0, 3.75, 0]);

  // 2. 斑驳老旧帆布与深色兽皮披覆
  addCone(group, 3.2, 3.3, 8, 'CanvasSail', [0, 1.7, 0]);
  addCone(group, 2.2, 2.0, 7, 'CanvasDark', [0, 2.7, 0]);

  // 3. 正南门洞拱架与遮光暗板 (无门挂载点)
  addCylinderBetween(group, [-1.0, -0.15, 2.3], [-0.5, 2.3, 2.2], 0.12, 0.09, 5, 'Driftwood');
  addCylinderBetween(group, [1.0, -0.15, 2.3], [0.5, 2.3, 2.2], 0.12, 0.09, 5, 'Driftwood');
  addCylinderBetween(group, [-0.5, 2.3, 2.2], [0.5, 2.3, 2.2], 0.09, 0.09, 5, 'Driftwood');
  addBox(group, 1.6, 2.1, 0.1, 'InteriorDark', [0, 1.05, 2.1]);

  // 4. 门侧斜靠的粗重骨矛与捕鱼三叉戟 (3 柄长矛
  const spearDefs = [
    { pos: [1.2, 1.3, 2.3], rot: [0.15, 0.2, -0.3] },
    { pos: [1.4, 1.4, 2.2], rot: [0.10, 0.4, -0.25] },
    { pos: [1.55, 1.25, 2.0], rot: [0.20, 0.1, -0.35] },
  ];
  for (const sp of spearDefs) {
    // 粗长木矛杆 (长 2.8m)
    addCylinder(group, 0.035, 0.04, 2.8, 5, 'WoodPole', sp.pos, sp.rot);
    // 矛尖捆绑绑麻绳
    addCylinder(group, 0.045, 0.045, 0.2, 5, 'RopeHemp', [sp.pos[0] - 0.25, sp.pos[1] + 1.15, sp.pos[2]], sp.rot);
    // 锐利倒钩骨矛刃 (长 0.45m)
    addCone(group, 0.06, 0.45, 4, 'BoneIvory', [sp.pos[0] - 0.35, sp.pos[1] + 1.45, sp.pos[2]], sp.rot);
  }

  // 5. 门另一侧斜靠的两片老浮木雕琢独木舟船桨 (P
  const paddleDefs = [
    { pos: [-1.25, 1.2, 2.3], rot: [0.15, -0.3, 0.28] },
    { pos: [-1.45, 1.3, 2.1], rot: [0.12, -0.5, 0.24] },
  ];
  for (const pd of paddleDefs) {
    // 桨柄
    addCylinder(group, 0.04, 0.04, 2.4, 5, 'Driftwood', pd.pos, pd.rot);
    // 宽扁柳叶形桨叶
    addBox(group, 0.26, 0.75, 0.05, 'DriftwoodDark', [pd.pos[0] + 0.2, pd.pos[1] - 0.7, pd.pos[2]], pd.rot);
  }

  // 6. 门楣横拱木下垂挂的葫芦与浮标串 (直接系在拱
  for (let b = 0; b < 3; b++) {
    const bx = -0.35 + b * 0.35;
    const beamY = 2.30;
    const beamZ = 2.20;
    // 垂绳从门楣横木下垂 0.35m
    addCylinderBetween(group, [bx, beamY, beamZ], [bx, beamY - 0.35, beamZ], 0.008, 0.008, 4, 'RopeHemp');
    addCylinder(group, 0.10, 0.13, 0.24, 6, 'ThatchPalm', [bx, beamY - 0.45, beamZ]);
  }

  return group;
}

// 4. 屋单位：4 种架空 0.5m 的小木屋（严格

function buildElevatedStiltHutBase(opts = {}) {
  const group = new THREE.Group();

  // 1. 9 根深扎入土层的重型浮木立柱桩 (3x3
  // X: -2.3, 0, 2.3; Z: -2.1,
  // 底部标高: Y = -0.30m！
  const xs = [-2.3, 0, 2.3];
  const zs = [-2.1, 0, 2.1];
  for (const px of xs) {
    for (const pz of zs) {
      // 从 -0.30m 延伸至 +0.55m（高 0.8
      addCylinder(group, 0.14, 0.16, 0.85, 7, 'DriftwoodDark', [px, 0.125, pz]);
    }
  }

  // 4 根主要角柱继续向上延伸作为屋身主骨架（延伸至
  const cornerXs = [-2.3, 2.3];
  const cornerZs = [-2.1, 2.1];
  for (const cx of cornerXs) {
    for (const cz of cornerZs) {
      addCylinder(group, 0.12, 0.14, 2.3, 6, 'Driftwood', [cx, 1.70, cz]);
    }
  }

  // 2. 水平托梁 (Underfloor Suppo
  for (const pz of zs) {
    addCylinder(group, 0.12, 0.12, 5.0, 6, 'Driftwood', [0, 0.42, pz], [0, 0, Math.PI / 2]);
  }
  for (const px of xs) {
    addCylinder(group, 0.11, 0.11, 4.6, 6, 'Driftwood', [px, 0.40, 0], [Math.PI / 2, 0, 0]);
  }

  // 桩柱之间的斜向抗浪加固撑杆 (X-Braces,
  addCylinderBetween(group, [-2.3, -0.15, -2.1], [0, 0.42, -2.1], 0.06, 0.06, 5, 'WoodBranch');
  addCylinderBetween(group, [0, 0.42, -2.1], [2.3, -0.15, -2.1], 0.06, 0.06, 5, 'WoodBranch');
  addCylinderBetween(group, [-2.3, -0.15, 2.1], [0, 0.42, 2.1], 0.06, 0.06, 5, 'WoodBranch');
  addCylinderBetween(group, [0, 0.42, 2.1], [2.3, -0.15, 2.1], 0.06, 0.06, 5, 'WoodBranch');

  // 3. 架空 0.5m 粗木栈板甲板台面 (主地面平
  // 主平台大小: 5.2m 宽 x 4.8m 深 (前
  // 用多块厚木条拼成开缝栈道质感
  const plankZCount = 14;
  for (let i = 0; i < plankZCount; i++) {
    const pz = -2.2 + (i / (plankZCount - 1)) * 4.4;
    addBox(group, 5.1, 0.08, 0.28, 'WoodPlank', [0, 0.50, pz]);
  }

  // 4. 木屋墙体结构 (封闭区域：X: -2.3 ~
  // 后墙 (Z = -2.1)
  addBox(group, 4.6, 2.2, 0.14, 'WoodPlank', [0, 1.65, -2.1]);
  // 左墙 (X = -2.3, Z: -2.1 ~ 0
  addBox(group, 0.14, 2.2, 2.8, 'WoodPlank', [-2.3, 1.65, -0.7]);
  // 右墙 (X = 2.3, Z: -2.1 ~ 0.
  addBox(group, 0.14, 2.2, 2.8, 'WoodPlank', [2.3, 1.65, -0.7]);

  // 前隔墙 (Z = 0.7)：中间留出标准门洞口 (
  addBox(group, 1.4, 2.2, 0.14, 'WoodPlank', [-1.6, 1.65, 0.7]);
  addBox(group, 1.4, 2.2, 0.14, 'WoodPlank', [1.6, 1.65, 0.7]);
  // 门洞上部门楣梁 (Y = 2.65)
  addCylinder(group, 0.10, 0.10, 1.8, 6, 'Driftwood', [0, 2.70, 0.7], [0, 0, Math.PI / 2]);
  // 门洞内部暗部遮挡板
  addBox(group, 1.5, 2.1, 0.06, 'InteriorDark', [0, 1.60, 0.55]);

  // 门柱立柱 (两侧粗浮木门框)
  addCylinder(group, 0.11, 0.11, 2.3, 6, 'Driftwood', [-0.85, 1.65, 0.7]);
  addCylinder(group, 0.11, 0.11, 2.3, 6, 'Driftwood', [0.85, 1.65, 0.7]);

  // 5. 山墙三角填隙与屋身梁架结构 (严密封闭屋顶与
  // 后山墙 (Z = -2.10)：封闭房间后部三角形
  addGable(group, 4.6, 1.22, 0.14, 'WoodPlank', [0, 2.75, -2.1]);
  addCylinder(group, 0.09, 0.09, 4.6, 6, 'Driftwood', [0, 2.75, -2.1], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.08, 0.08, 1.10, 5, 'Driftwood', [0, 3.30, -2.1]);

  // 前山墙 (Z = 0.70)：封闭房间前隔墙上方三
  addGable(group, 4.6, 1.22, 0.14, 'WoodPlank', [0, 2.75, 0.7]);
  addCylinder(group, 0.09, 0.09, 4.6, 6, 'Driftwood', [0, 2.75, 0.7], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.08, 0.08, 1.10, 5, 'Driftwood', [0, 3.30, 0.7]);

  // 侧墙顶系梁 (X = ±2.3, 承托左右两侧屋檐
  addCylinder(group, 0.08, 0.08, 4.4, 6, 'Driftwood', [-2.3, 2.75, 0.0], [Math.PI / 2, 0, 0]);
  addCylinder(group, 0.08, 0.08, 4.4, 6, 'Driftwood', [2.3, 2.75, 0.0], [Math.PI / 2, 0, 0]);

  // 前廊开敞挑檐支架 (Z = 2.10：横梁 + 人
  addCylinder(group, 0.09, 0.09, 4.6, 6, 'Driftwood', [0, 2.75, 2.1], [0, 0, Math.PI / 2]);
  addCylinderBetween(group, [-2.3, 2.75, 2.1], [0, 3.85, 2.1], 0.07, 0.07, 5, 'Driftwood');
  addCylinderBetween(group, [2.3, 2.75, 2.1], [0, 3.85, 2.1], 0.07, 0.07, 5, 'Driftwood');
  addCylinder(group, 0.07, 0.07, 1.10, 5, 'Driftwood', [0, 3.30, 2.1]);

  // 6. 【门挂点接口 socket_door】
  // 落位于门槛底心 Y = 0.50m, Z = 0.
  addSocket(group, 'socket_door', [0, 0.50, 0.70]);

  // 7. 前开敞走廊与木踏步台阶 (从地面 Y = -
  // 台阶一：Y = 0.18, Z = 2.65
  addBox(group, 1.8, 0.20, 0.5, 'WoodPlank', [0, 0.18, 2.65]);
  // 台阶二：Y = 0.35, Z = 2.35
  addBox(group, 1.8, 0.20, 0.5, 'WoodPlank', [0, 0.35, 2.35]);
  // 台阶入地基桩 (下扎 -0.25m)
  addCylinder(group, 0.06, 0.07, 0.5, 5, 'DriftwoodDark', [-0.8, 0.0, 2.75]);
  addCylinder(group, 0.06, 0.07, 0.5, 5, 'DriftwoodDark', [0.8, 0.0, 2.75]);

  // 走廊两侧粗树枝护栏 (Y = 0.95, Z: 0
  for (const s of [-2.3, 2.3]) {
    addCylinder(group, 0.07, 0.08, 0.9, 5, 'Driftwood', [s, 0.95, 2.1]);
    addCylinder(group, 0.05, 0.05, 1.6, 5, 'WoodPole', [s, 0.95, 1.4], [Math.PI / 2, 0, 0]);
  }

  // 8. 双坡屋顶 (主梁 Y = 3.85, 覆盖整
  // 屋顶前后出挑梁架
  addCylinder(group, 0.12, 0.12, 5.8, 6, 'Driftwood', [0, 3.85, 0.1], [Math.PI / 2, 0, 0]);
  // 左右双坡厚实茅草/棕榈披覆
  addBox(group, 3.2, 0.20, 5.6, 'ThatchPalm', [-1.4, 3.3, 0.1], [0, 0, 0.52]);
  addBox(group, 3.2, 0.20, 5.6, 'ThatchPalm', [1.4, 3.3, 0.1], [0, 0, -0.52]);
  // 屋脊深色压顶茅草
  addBox(group, 1.1, 0.22, 5.8, 'ThatchDark', [0, 3.88, 0.1]);

  return group;
}

function buildHutHarpoon() {
  const group = buildElevatedStiltHutBase();

  // 1. 走廊右侧立面：横向木枪架 (挂在右前壁 X
  addCylinder(group, 0.04, 0.04, 1.2, 5, 'Driftwood', [1.2, 1.6, 0.85]);
  addCylinder(group, 0.04, 0.04, 1.2, 5, 'Driftwood', [2.0, 1.6, 0.85]);
  // 横向挂置 3 柄捕鱼叉矛
  const harpoons = [1.25, 1.60, 1.95];
  for (const hy of harpoons) {
    // 粗木长矛身 (长 2.4m)
    addCylinder(group, 0.03, 0.03, 2.3, 5, 'WoodPole', [1.6, hy, 0.92], [0, 0, Math.PI / 2]);
    // 倒刺骨尖头
    addCone(group, 0.05, 0.35, 4, 'BoneIvory', [0.4, hy, 0.92], [0, 0, Math.PI / 2]);
    // 捆扎麻绳圈
    addCylinder(group, 0.04, 0.04, 0.12, 4, 'RopeHemp', [0.65, hy, 0.92], [0, 0, Math.PI / 2]);
  }

  // 2. 走廊左侧壁挂盘卷粗海缆麻绳 (X = -1.
  addCylinder(group, 0.28, 0.28, 0.15, 8, 'RopeHemp', [-1.6, 1.6, 0.85], [Math.PI / 2, 0, 0]);

  // 3. 走廊左柱斜靠细长竹钓竿 (长 3.2m)
  addCylinder(group, 0.025, 0.035, 3.2, 5, 'WoodPole', [-2.2, 1.8, 1.6], [0.15, 0, 0.18]);

  return group;
}

function buildHutOar() {
  const group = buildElevatedStiltHutBase();

  // 1. 门洞左侧立柱上交叉绑扎的双木桨 (X = -
  // 桨一
  addCylinder(group, 0.035, 0.035, 2.4, 5, 'Driftwood', [-1.4, 1.7, 0.85], [0, 0, 0.55]);
  addBox(group, 0.22, 0.65, 0.04, 'DriftwoodDark', [-0.9, 2.4, 0.87], [0, 0, 0.55]);
  // 桨二
  addCylinder(group, 0.035, 0.035, 2.4, 5, 'Driftwood', [-1.4, 1.7, 0.85], [0, 0, -0.55]);
  addBox(group, 0.22, 0.65, 0.04, 'DriftwoodDark', [-1.9, 2.4, 0.87], [0, 0, -0.55]);
  // 交叉点绑扎粗麻绳
  addBox(group, 0.18, 0.18, 0.12, 'RopeHemp', [-1.4, 1.7, 0.87]);

  // 2. 右侧走廊角落重型系舟石锚 (圆形穿孔海石 +
  addCylinder(group, 0.35, 0.35, 0.25, 7, 'StoneBeach', [1.6, 0.65, 1.6]);
  addCylinder(group, 0.12, 0.12, 0.30, 6, 'DriftwoodDark', [1.6, 0.65, 1.6]); // 石孔穿心
  addCylinder(group, 0.06, 0.06, 1.2, 5, 'RopeHemp', [1.6, 0.85, 1.6], [0.3, 0, 0]); // 系锚缆绳

  // 3. 前檐下垂挂的墨绿海带条 (Kelp)
  const kelps = [-1.8, -0.9, 0.9, 1.8];
  for (const kx of kelps) {
    addCylinder(group, 0.01, 0.01, 0.3, 4, 'RopeHemp', [kx, 2.8, 1.4]);
    addBox(group, 0.14, 0.75, 0.03, 'SeaweedKelp', [kx, 2.3, 1.4], [0.1, 0.2, 0]);
  }

  return group;
}

function buildHutCreel() {
  const group = buildElevatedStiltHutBase();

  // 1. 走廊护栏外侧悬挂的 3 只编织鱼篓 (Cre
  const creelDefs = [
    { x: -2.35, y: 0.85, z: 1.2, rot: [0.3, 0, 0.1] },
    { x: -2.35, y: 0.80, z: 1.9, rot: [-0.2, 0, 0.1] },
    { x: 2.35, y: 0.85, z: 1.5, rot: [0.1, 0, -0.2] },
  ];
  for (const cd of creelDefs) {
    // 鱼篓桶身 (微圆鼓腹)
    addCylinder(group, 0.22, 0.18, 0.55, 7, 'ThatchDark', [cd.x, cd.y, cd.z], cd.rot);
    addCylinder(group, 0.14, 0.14, 0.12, 6, 'WoodPlank', [cd.x, cd.y + 0.3, cd.z], cd.rot);
    addCylinder(group, 0.01, 0.01, 0.35, 4, 'RopeHemp', [cd.x, cd.y + 0.45, cd.z]);
  }

  // 2. 门楣与前檐垂挂海螺串风铃 (Conch &
  const chimeXs = [-1.4, -0.6, 0.6, 1.4];
  for (const cx of chimeXs) {
    addCylinder(group, 0.01, 0.01, 0.45, 4, 'RopeHemp', [cx, 2.7, 1.0]);
    addCone(group, 0.08, 0.18, 5, 'ShellConch', [cx, 2.45, 1.0], [-0.2, 0.4, 0]);
    addBox(group, 0.10, 0.12, 0.06, 'ShellWhite', [cx, 2.30, 1.0], [0.2, -0.3, 0]);
  }

  // 3. 前廊台面上摊放的小号编织苇席 (晒珍珠贝)
  addBox(group, 0.9, 0.02, 0.7, 'ThatchPalm', [1.4, 0.55, 1.4]);
  for (let i = 0; i < 4; i++) {
    const bx = 1.25 + (i % 2) * 0.3;
    const bz = 1.25 + Math.floor(i / 2) * 0.3;
    addBox(group, 0.08, 0.03, 0.08, 'ShellWhite', [bx, 0.58, bz]);
  }

  return group;
}

function buildHutThatch() {
  const group = buildElevatedStiltHutBase();

  // 1. 强化深远挑出的前坡棕榈茅檐 (宽大前伸至 Z
  addBox(group, 5.4, 0.15, 2.2, 'ThatchPalm', [0, 3.0, 1.5], [0.35, 0, 0]);
  // 挑檐下挂青翠棕榈叶尖 (低模叶片修饰)
  for (let a = -2.2; a <= 2.2; a += 0.8) {
    addUnifiedPetal(group, [a, 2.65, 2.4], 0.4, 0.65, 0.32, 'LeafGreen', { pitch: -0.3, cup: 0.2 });
  }

  // 2. 走廊左角：简易编织木炭熏鱼小炉 (Smoke
  addCylinder(group, 0.28, 0.24, 0.55, 6, 'ClayPot', [-1.5, 0.80, 1.6]);
  addCylinder(group, 0.22, 0.22, 0.05, 6, 'WoodCharred', [-1.5, 0.95, 1.6]); // 炉内黑炭
  // 火焰挂载点（模仿 tent_1002，去除静态火苗
  addSocket(group, 'socket_fire', [-1.5, 1.05, 1.6]);
  // 熏鱼篦子与两条小熏鱼
  addBox(group, 0.35, 0.02, 0.35, 'WoodPole', [-1.5, 1.10, 1.6]);
  addBox(group, 0.06, 0.03, 0.25, 'DriedFish', [-1.55, 1.12, 1.6]);
  addBox(group, 0.06, 0.03, 0.25, 'DriedFish', [-1.45, 1.12, 1.6]);

  // 3. 走廊右侧：密封储鱼木桶
  addCylinder(group, 0.30, 0.26, 0.65, 7, 'DriftwoodDark', [1.5, 0.85, 1.6]);
  addCylinder(group, 0.32, 0.32, 0.04, 7, 'Driftwood', [1.5, 1.18, 1.6]); // 木桶盖

  // 4. 梁下垂挂干葫芦浮子
  addCylinder(group, 0.01, 0.01, 0.35, 4, 'RopeHemp', [-0.9, 2.8, 1.2]);
  addCylinder(group, 0.12, 0.16, 0.32, 6, 'ThatchPalm', [-0.9, 2.5, 1.2]);

  return group;
}

// 5. 院单位：9 种滨海渔人生活与劳作设施（严格契

/* 院落 1：篝火堆 (yard_1_campfire */
function buildYardCampfire() {
  const group = new THREE.Group();

  // 1. 天然海滩圆卵石火塘圈（环形围合，石底深入土层
  const stoneCount = 10;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i * Math.PI * 2) / stoneCount;
    const sx = Math.cos(a) * 1.35;
    const sz = Math.sin(a) * 1.35;
    addCylinder(group, 0.22, 0.26, 0.40, 6, 'StoneBeach', [sx, 0.05, sz], [0.15 * Math.sin(a), a, 0.15 * Math.cos(a)]);
  }

  // 2. 火塘内部焦炭与交错原木柴堆（模仿 tent_
  addCylinder(group, 1.0, 1.0, 0.15, 8, 'WoodCharred', [0, -0.05, 0]);
  // 倾斜交错的粗浮木柴堆
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI) / 2.5;
    addCylinder(group, 0.08, 0.09, 1.4, 5, 'Driftwood', [Math.cos(a) * 0.3, 0.28, Math.sin(a) * 0.3], [0.45 * Math.cos(a), 0, 0.45 * Math.sin(a)]);
  }
  // 底部碎焦炭堆块
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.3;
    addBox(group, 0.22, 0.12, 0.16, 'WoodCharred', [Math.cos(a) * 0.45, 0.08, Math.sin(a) * 0.45], [0, a, 0]);
  }
  // 火焰挂载点（去除静态火苗，供挂载火焰粒子或光源）
  addSocket(group, 'socket_fire', [0, 0.45, 0]);

  // 3. 火塘四周插在土里斜向烤鱼的木棍 (4 根，下
  const fishAngles = [0.4, 1.8, 3.4, 4.9];
  for (const fa of fishAngles) {
    const fx = Math.cos(fa) * 1.7;
    const fz = Math.sin(fa) * 1.7;
    // 插地削尖木棍
    addCylinder(group, 0.025, 0.035, 1.5, 4, 'WoodPole', [fx, 0.5, fz], [0.45 * Math.sin(fa), 0, -0.45 * Math.cos(fa)]);
    // 木棍上穿烤整鱼 (鱼身朝向火塘)
    addBox(group, 0.08, 0.45, 0.15, 'DriedFish', [fx * 0.75, 0.65, fz * 0.75], [0.45 * Math.sin(fa), fa, -0.45 * Math.cos(fa)]);
  }

  // 4. 火堆旁粗浮木坐木桩 (下扎 -0.25m)
  addCylinder(group, 0.28, 0.30, 0.65, 7, 'Driftwood', [-2.2, 0.12, 0.5], [0.05, 0.2, 0]);
  addCylinder(group, 0.25, 0.28, 0.60, 6, 'Driftwood', [2.1, 0.10, -0.8], [-0.08, -0.4, 0]);

  addSocket(group, 'socket_campfire', [0, 0, 0]);
  return group;
}

/* 院落 2：架着锅的石灶 (yard_1_stone */
function buildYardStoneStove() {
  const group = new THREE.Group();

  // 1. 天然巨卵石与海泥砌成的半环形石灶 (底座深扎
  // 灶体高约 0.8m，外径约 1.8m
  const stoveStones = [
    { x: -0.75, z: -0.6, h: 0.75, r: 0.35 },
    { x: 0.0, z: -0.85, h: 0.80, r: 0.38 },
    { x: 0.75, z: -0.6, h: 0.75, r: 0.35 },
    { x: -0.80, z: 0.2, h: 0.70, r: 0.32 },
    { x: 0.80, z: 0.2, h: 0.70, r: 0.32 },
  ];
  for (const s of stoveStones) {
    addCylinder(group, s.r, s.r * 1.1, s.h + 0.25, 6, 'StoneBeach', [s.x, s.h / 2 - 0.12, s.z]);
  }
  // 灶膛底部黑炭与木柴（模仿 tent_1002，去除
  addCylinder(group, 0.6, 0.6, 0.2, 7, 'WoodCharred', [0, -0.05, -0.2]);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3 - 0.5;
    addCylinder(group, 0.05, 0.06, 0.7, 5, 'WoodCharred', [Math.cos(a) * 0.15, 0.12, -0.2 + Math.sin(a) * 0.15], [0.3 * Math.cos(a), 0, 0.3 * Math.sin(a)]);
  }
  // 火焰挂载点（灶膛内部，悬挂锅底正下方）
  addSocket(group, 'socket_fire', [0, 0.38, -0.2]);

  // 2. 架在石灶上方的重型铁/石煮锅 (Cookin
  // 锅底悬于火苗上方 (Y = 0.75)
  addCylinder(group, 0.65, 0.55, 0.55, 8, 'IronMetal', [0, 0.95, -0.2]);
  // 锅耳两只
  addBox(group, 0.12, 0.08, 0.18, 'IronMetal', [-0.70, 1.15, -0.2]);
  addBox(group, 0.12, 0.08, 0.18, 'IronMetal', [0.70, 1.15, -0.2]);
  // 锅内海鲜滚汤与贝壳
  addCylinder(group, 0.58, 0.58, 0.05, 8, 'SoupBroth', [0, 1.15, -0.2]);
  addBox(group, 0.12, 0.06, 0.08, 'ShellWhite', [-0.2, 1.18, -0.25], [0.2, 0.3, 0]);
  addBox(group, 0.10, 0.05, 0.12, 'DriedFish', [0.22, 1.18, -0.15], [0, 0.5, 0]);

  // 3. 倚靠在锅边的粗木汤勺 (Ladle)
  addCylinder(group, 0.02, 0.02, 1.1, 4, 'Driftwood', [0.45, 1.35, 0.15], [-0.55, 0, 0.2]);
  addCylinder(group, 0.09, 0.06, 0.12, 5, 'Driftwood', [0.65, 0.90, 0.35]);

  // 4. 灶台旁整齐堆放的劈柴垛 (彻底消除浮空，基座
  // 地面垫底横木 (两根枕木，深扎入地 -0.15m
  addCylinder(group, 0.06, 0.06, 0.85, 5, 'DriftwoodDark', [-1.8, -0.02, 0.65], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.06, 0.06, 0.85, 5, 'DriftwoodDark', [-1.8, -0.02, 1.35], [0, 0, Math.PI / 2]);
  // 外侧防滚木立桩 (扎入地下 -0.22m)
  addCylinder(group, 0.04, 0.05, 0.75, 5, 'WoodPole', [-2.15, 0.15, 0.72], [0.1, 0, -0.12]);
  addCylinder(group, 0.04, 0.05, 0.75, 5, 'WoodPole', [-2.15, 0.15, 1.28], [-0.1, 0, -0.12]);

  // 底层：4 根原木紧密并排，平实着地 (Y = 0.
  const l1xs = [-2.02, -1.88, -1.74, -1.60];
  for (const x of l1xs) {
    addCylinder(group, 0.065, 0.065, 0.85, 6, 'Driftwood', [x, 0.055, 1.0], [Math.PI / 2, 0, 0]);
  }
  // 第二层：3 根原木嵌在底层凹槽中 (Y = 0.1
  const l2xs = [-1.95, -1.81, -1.67];
  for (const x of l2xs) {
    addCylinder(group, 0.062, 0.062, 0.82, 6, 'DriftwoodDark', [x, 0.165, 1.0], [Math.PI / 2, 0, 0]);
  }
  // 第三层：2 根原木 (Y = 0.275m)
  const l3xs = [-1.88, -1.74];
  for (const x of l3xs) {
    addCylinder(group, 0.060, 0.060, 0.80, 6, 'Driftwood', [x, 0.275, 1.0], [Math.PI / 2, 0, 0]);
  }
  // 顶层：1 根原木压顶 (Y = 0.385m)
  addCylinder(group, 0.058, 0.058, 0.78, 6, 'DriftwoodDark', [-1.81, 0.385, 1.0], [Math.PI / 2, 0, 0]);

  // 柴垛旁散落与斜靠的劈柴、细引火木捆 (贴地摆放)
  addBox(group, 0.09, 0.06, 0.48, 'WoodPlank', [-1.44, 0.03, 1.25], [0, -0.3, 0]);
  addBox(group, 0.08, 0.05, 0.50, 'WoodPlank', [-1.46, 0.10, 0.80], [0.35, 0.2, 0.4]);
  addCylinder(group, 0.06, 0.06, 0.55, 5, 'WoodBranch', [-1.42, 0.04, 1.0], [Math.PI / 2, 0, 0]);
  addCylinder(group, 0.07, 0.07, 0.04, 5, 'RopeHemp', [-1.42, 0.04, 1.0], [Math.PI / 2, 0, 0]);

  // 5. 灶旁砧木与剖鱼石刀 (下扎 -0.25m)
  addCylinder(group, 0.35, 0.38, 0.6, 6, 'DriftwoodDark', [1.8, 0.1, 0.8]);
  addBox(group, 0.08, 0.04, 0.28, 'FlintDark', [1.8, 0.42, 0.8], [0, 0.4, 0]);

  addSocket(group, 'socket_stone_stove', [0, 0, 0]);
  return group;
}

/* 院落 3：木材架 (yard_1_woodrack */
function buildYardWoodrack() {
  const group = new THREE.Group();

  // 1. 重型原木四立柱主体框架（深扎入地下 -0.3
  const posts = [
    [-1.6, -0.85],
    [-1.6, 0.85],
    [1.6, -0.85],
    [1.6, 0.85],
  ];
  for (const [px, pz] of posts) {
    addCylinder(group, 0.11, 0.13, 2.9, 6, 'DriftwoodDark', [px, 1.15, pz]);
  }

  // 地面垫底重型横枕木 (下扎 -0.15m ~ 0.
  addCylinder(group, 0.09, 0.09, 3.6, 6, 'DriftwoodDark', [0, 0.04, -0.85], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.09, 0.09, 3.6, 6, 'DriftwoodDark', [0, 0.04, 0.85], [0, 0, Math.PI / 2]);

  // 2. 框架抗风斜撑与托梁体系
  // 两侧 X 形剪刀原木斜撑 (侧立面防剪切变形)
  for (const px of [-1.6, 1.6]) {
    addCylinderBetween(group, [px, 0.40, -0.85], [px, 2.20, 0.85], 0.055, 0.055, 5, 'WoodBranch');
    addCylinderBetween(group, [px, 0.40, 0.85], [px, 2.20, -0.85], 0.055, 0.055, 5, 'WoodBranch');
    // 侧向分层托梁 (Y = 0.40, 1.30, 2
    addCylinder(group, 0.08, 0.08, 2.0, 5, 'Driftwood', [px, 0.40, 0], [Math.PI / 2, 0, 0]);
    addCylinder(group, 0.08, 0.08, 2.0, 5, 'Driftwood', [px, 1.30, 0], [Math.PI / 2, 0, 0]);
    addCylinder(group, 0.08, 0.08, 2.0, 5, 'Driftwood', [px, 2.20, 0], [Math.PI / 2, 0, 0]);
  }

  // 后面 K 形背部原木斜拉撑 (后立面加固)
  addCylinderBetween(group, [-1.6, 0.40, -0.85], [0.0, 1.30, -0.85], 0.055, 0.055, 5, 'WoodBranch');
  addCylinderBetween(group, [1.6, 0.40, -0.85], [0.0, 1.30, -0.85], 0.055, 0.055, 5, 'WoodBranch');

  // 前后三层纵向连系承重梁 (长 3.5m, Y =
  for (const y of [0.40, 1.30, 2.20]) {
    addCylinder(group, 0.085, 0.085, 3.5, 6, 'Driftwood', [0, y, -0.85], [0, 0, Math.PI / 2]);
    addCylinder(group, 0.085, 0.085, 3.5, 6, 'Driftwood', [0, y, 0.85], [0, 0, Math.PI / 2]);
  }

  // 8 个主要木构节点的粗麻绳紧密交叉捆绑结
  for (const [px, pz] of posts) {
    for (const y of [0.40, 1.30, 2.20]) {
      addBox(group, 0.20, 0.16, 0.20, 'RopeHemp', [px, y, pz]);
    }
  }

  // 3. 顶部防雨棕榈茅草人字挑檐棚顶 (保护内部干燥
  // 顶部中心脊梁 (Y = 2.88m, 长 3.8m
  addCylinder(group, 0.075, 0.075, 3.8, 6, 'Driftwood', [0, 2.88, 0], [0, 0, Math.PI / 2]);
  // 顶部前后两侧檐檩 (Y = 2.50m)
  addCylinder(group, 0.07, 0.07, 3.7, 5, 'Driftwood', [0, 2.50, -0.95], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.07, 0.07, 3.7, 5, 'Driftwood', [0, 2.50, 0.95], [0, 0, Math.PI / 2]);
  // 4 根人字形椽条斜撑
  for (const px of [-1.6, 1.6]) {
    addCylinderBetween(group, [px, 2.50, -0.95], [px, 2.88, 0], 0.05, 0.05, 4, 'Driftwood');
    addCylinderBetween(group, [px, 2.50, 0.95], [px, 2.88, 0], 0.05, 0.05, 4, 'Driftwood');
  }
  // 双坡金褐干棕榈茅草雨檐
  addBox(group, 3.8, 0.09, 1.28, 'ThatchPalm', [0, 2.70, 0.52], [-0.36, 0, 0]);
  addBox(group, 3.8, 0.09, 1.28, 'ThatchPalm', [0, 2.70, -0.52], [0.36, 0, 0]);
  // 屋脊深色压顶茅草
  addBox(group, 3.9, 0.11, 0.40, 'ThatchDark', [0, 2.92, 0]);

  // 4. 多品类木材分层丰富堆存
  // 【底层】：重型粗原木与老浮木干 (粗壮、稳健、大小
  addCylinder(group, 0.12, 0.13, 3.3, 6, 'DriftwoodDark', [0.05, 0.55, -0.58], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.11, 0.12, 3.2, 6, 'Driftwood', [-0.08, 0.54, -0.20], [0, 0.02, Math.PI / 2]);
  addCylinder(group, 0.13, 0.14, 3.4, 6, 'DriftwoodDark', [0.02, 0.56, 0.20], [0, -0.02, Math.PI / 2]);
  addCylinder(group, 0.11, 0.11, 3.2, 6, 'Driftwood', [-0.04, 0.54, 0.58], [0, 0, Math.PI / 2]);
  // 底层上方错落叠放两根粗木
  addCylinder(group, 0.09, 0.10, 3.1, 5, 'Driftwood', [-0.02, 0.75, -0.36], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.09, 0.10, 3.1, 5, 'DriftwoodDark', [0.03, 0.75, 0.36], [0, 0, Math.PI / 2]);

  // 【中层】：整齐码放的劈柴木块与捆扎木料 (左侧整齐
  // 左侧劈柴堆：两层厚木板条
  const splitZs = [-0.55, -0.20, 0.15, 0.50];
  for (const pz of splitZs) {
    addBox(group, 1.4, 0.08, 0.20, 'WoodPlank', [-0.75, 1.46, pz]);
    addBox(group, 1.3, 0.08, 0.18, 'WoodPlank', [-0.75, 1.56, pz]);
  }
  // 右侧粗直木杆捆 (4 根并列，粗麻绳双道缠扎)
  for (const pz of [-0.45, -0.15, 0.15, 0.45]) {
    addCylinder(group, 0.055, 0.055, 1.5, 5, 'WoodPole', [0.8, 1.46, pz], [0, 0, Math.PI / 2]);
  }
  addCylinder(group, 0.065, 0.065, 0.05, 5, 'RopeHemp', [0.35, 1.46, 0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.065, 0.065, 0.05, 5, 'RopeHemp', [1.25, 1.46, 0], [0, 0, Math.PI / 2]);
  // 柴捆上方细引火柴小捆
  addCylinder(group, 0.07, 0.07, 1.3, 5, 'WoodBranch', [0.8, 1.62, 0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.08, 0.08, 0.04, 5, 'RopeHemp', [0.8, 1.62, 0], [0, 0, Math.PI / 2]);

  // 【顶层干燥隔层】：细长笔直鱼叉杆与竹竿 (Y =
  for (const pz of [-0.45, -0.15, 0.15, 0.45]) {
    addCylinder(group, 0.045, 0.045, 3.2, 5, 'WoodPole', [0, 2.30, pz], [0, 0, Math.PI / 2]);
  }

  // 侧向靠放的 2 根长浮木干 (斜立在木架右侧，自然
  addCylinderBetween(group, [2.15, -0.15, 0.35], [1.60, 1.60, 0.20], 0.07, 0.08, 5, 'Driftwood');
  addCylinderBetween(group, [2.05, -0.15, -0.45], [1.60, 1.60, -0.25], 0.065, 0.075, 5, 'DriftwoodDark');

  // 5. 架旁劈木操作台、石楔与工具配景
  // 重型劈木老树桩 (下扎 -0.28m, 直径 0.
  addCylinder(group, 0.38, 0.42, 0.75, 7, 'DriftwoodDark', [-2.35, 0.12, 1.25]);
  addCylinder(group, 0.35, 0.35, 0.04, 7, 'Driftwood', [-2.35, 0.50, 1.25]);
  // 狠狠嵌在砧木顶部的黑玄武岩破木石楔
  addBox(group, 0.08, 0.20, 0.18, 'StoneBasalt', [-2.40, 0.58, 1.25], [0.15, 0.3, 0]);
  // 放在木桩上的重型敲击木槌 (用于锤打石楔破木)
  addCylinder(group, 0.055, 0.055, 0.20, 6, 'Driftwood', [-2.18, 0.54, 1.15], [0, 0.35, Math.PI / 2]);
  addCylinder(group, 0.022, 0.022, 0.32, 4, 'WoodPole', [-2.18, 0.54, 1.30], [0, 0.35, 0]);

  // 砧木旁散落的劈柴小木块与刨花
  addBox(group, 0.12, 0.07, 0.35, 'WoodPlank', [-1.80, 0.035, 1.60], [0, 0.4, 0]);
  addBox(group, 0.10, 0.06, 0.40, 'WoodPlank', [-2.40, 0.030, 1.80], [0, -0.2, 0]);
  addBox(group, 0.11, 0.06, 0.32, 'WoodPlank', [-2.75, 0.030, 1.10], [0, 0.8, 0]);
  for (let i = 0; i < 4; i++) {
    const ox = -2.1 + (i % 2) * 0.5;
    const oz = 1.0 + Math.floor(i / 2) * 0.5;
    addBox(group, 0.07, 0.02, 0.12, 'Driftwood', [ox, 0.02, oz], [0, i * 0.9, 0]);
  }

  // 前立柱上挂着一卷盘好的粗缆麻绳圈
  addCylinder(group, 0.18, 0.18, 0.08, 7, 'RopeHemp', [-1.6, 1.55, 0.95], [Math.PI / 2, 0, 0]);

  addSocket(group, 'socket_woodrack', [0, 0, 0]);
  return group;
}

/* 院落 4：晾晒架 (yard_1_dryingra */
function buildYardDryingrack() {
  const group = new THREE.Group();

  // 1. 三根粗树叉立柱搭建的双跨长条高架 (立柱脚深
  const posts = [-2.2, 0.0, 2.2];
  for (const px of posts) {
    addCylinder(group, 0.09, 0.12, 2.9, 6, 'Driftwood', [px, 1.15, 0]);
    // 侧向人字稳定斜撑 (下扎 -0.25m)
    addCylinder(group, 0.06, 0.07, 1.9, 5, 'WoodBranch', [px, 0.70, -0.65], [0.55, 0, 0]);
    addCylinder(group, 0.06, 0.07, 1.9, 5, 'WoodBranch', [px, 0.70, 0.65], [-0.55, 0, 0]);
  }
  // 上层主横木杆 (长 5.2m, Y = 2.3)
  addCylinder(group, 0.07, 0.07, 5.2, 6, 'Driftwood', [0, 2.35, 0], [0, 0, Math.PI / 2]);
  // 中层副横木杆 (长 5.0m, Y = 1.6)
  addCylinder(group, 0.06, 0.06, 5.0, 5, 'WoodPole', [0, 1.65, 0], [0, 0, Math.PI / 2]);

  // 2. 挂晒大批渔获：风干海鱼串、海带条、鱿鱼
  const hangItems = [
    { x: -1.8, y: 2.35, type: 'fish' },
    { x: -1.3, y: 2.35, type: 'kelp' },
    { x: -0.8, y: 2.35, type: 'fish' },
    { x: -0.3, y: 2.35, type: 'fish' },
    { x: 0.3, y: 2.35, type: 'kelp' },
    { x: 0.8, y: 2.35, type: 'fish' },
    { x: 1.3, y: 2.35, type: 'fish' },
    { x: 1.8, y: 2.35, type: 'kelp' },

    { x: -1.5, y: 1.65, type: 'fish' },
    { x: -1.0, y: 1.65, type: 'fish' },
    { x: -0.5, y: 1.65, type: 'kelp' },
    { x: 0.5, y: 1.65, type: 'fish' },
    { x: 1.0, y: 1.65, type: 'kelp' },
    { x: 1.5, y: 1.65, type: 'fish' },
  ];

  for (const item of hangItems) {
    addCylinder(group, 0.01, 0.01, 0.35, 4, 'RopeHemp', [item.x, item.y - 0.18, 0]);
    if (item.type === 'fish') {
      addBox(group, 0.10, 0.55, 0.18, 'DriedFish', [item.x, item.y - 0.55, 0], [0, 0, 0.05]);
      addBox(group, 0.05, 0.20, 0.09, 'FishSilver', [item.x, item.y - 0.85, 0]);
    } else {
      addBox(group, 0.16, 0.70, 0.04, 'SeaweedKelp', [item.x, item.y - 0.65, 0], [0.1, 0.3, 0]);
    }
  }

  // 3. 晾架下方编织大草席 (晒贝壳与鱼子，厚度 0
  addBox(group, 2.4, 0.04, 1.4, 'ThatchPalm', [0, 0.03, 1.6]);
  for (let i = 0; i < 6; i++) {
    const sx = -0.8 + (i % 3) * 0.8;
    const sz = 1.3 + Math.floor(i / 3) * 0.6;
    addBox(group, 0.12, 0.03, 0.12, 'ShellWhite', [sx, 0.06, sz]);
  }

  addSocket(group, 'socket_dryingrack', [0, 0, 0]);
  return group;
}

/* 院落 5：渔网架 (yard_1_net_rack */
function buildYardNetRack() {
  const group = new THREE.Group();

  // 1. 大型倾斜张网木排架 (四根粗原木主桩，深扎地
  const posts = [
    [-2.2, -1.0],
    [2.2, -1.0],
    [-2.2, 1.0],
    [2.2, 1.0],
  ];
  for (const [px, pz] of posts) {
    addCylinder(group, 0.10, 0.12, 2.8, 6, 'Driftwood', [px, 1.1, pz]);
  }
  // 上下双层粗挑横梁 (长 4.8m)
  addCylinder(group, 0.08, 0.08, 4.7, 5, 'Driftwood', [0, 2.2, -1.0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.08, 0.08, 4.7, 5, 'Driftwood', [0, 2.2, 1.0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.07, 0.07, 4.7, 5, 'WoodPole', [0, 0.6, -1.0], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.07, 0.07, 4.7, 5, 'WoodPole', [0, 0.6, 1.0], [0, 0, Math.PI / 2]);

  // 2. 披挂于横梁上晾晒并展开的大张渔网网被
  // 用多层错落下垂的浅色网片表现自然网褶
  addBox(group, 4.4, 1.8, 0.08, 'FishnetMesh', [0, 1.4, -0.9], [0.1, 0, 0]);
  addBox(group, 4.4, 1.8, 0.08, 'FishnetMesh', [0, 1.4, 0.9], [-0.1, 0, 0]);
  // 顶部落网弧线
  addBox(group, 4.4, 0.15, 2.1, 'FishnetMesh', [0, 2.25, 0]);

  // 3. 渔网上绑扎的铅坠/穿孔陶石坠与干葫芦浮子
  for (let i = 0; i < 6; i++) {
    const wx = -1.8 + i * 0.72;
    // 底部穿孔泥石坠子 (沉子)
    addCylinder(group, 0.05, 0.06, 0.15, 5, 'StoneBasalt', [wx, 0.55, 0.95]);
    // 顶部葫芦浮子 (浮漂)
    addCylinder(group, 0.10, 0.13, 0.24, 6, 'ThatchPalm', [wx, 2.35, 0.95]);
  }

  // 4. 补网工作凳与骨制补网梭 (Shuttle /
  // 木桩凳 (下扎 -0.25m)
  addCylinder(group, 0.25, 0.28, 0.60, 6, 'DriftwoodDark', [-0.8, 0.08, 2.0]);
  // 补网梭 (骨质扁梭)
  addBox(group, 0.08, 0.02, 0.35, 'BoneIvory', [-0.8, 0.40, 2.0], [0, 0.3, 0]);
  // 麻线团
  addCylinder(group, 0.10, 0.10, 0.15, 6, 'RopeHemp', [-0.5, 0.40, 2.0]);

  addSocket(group, 'socket_net_rack', [0, 0, 0]);
  return group;
}

/* 院落 6：插在木桩上的石斧和削尖的木棍 (yard */
function buildYardStumpAxeSpear() {
  const group = new THREE.Group();

  // 1. 中央巨型风化老树桩（劈砍木砧，树桩基座深扎入
  // 直径约 1.2m
  addCylinder(group, 0.58, 0.65, 1.15, 8, 'DriftwoodDark', [0, 0.275, 0]);
  // 树桩上表面自然裂纹与年轮凹面
  addCylinder(group, 0.52, 0.52, 0.05, 8, 'Driftwood', [0, 0.86, 0]);

  // 2. 狠狠劈嵌在树桩顶部的黑玄武岩石斧 (Ston
  // 斧柄 (木质斜向插在木桩上)
  addCylinder(group, 0.04, 0.04, 1.1, 5, 'Driftwood', [0.15, 1.25, -0.1], [0.25, 0, 0.45]);
  // 斧头 (深灰黑玄武岩石刃，半截嵌在树桩内)
  addBox(group, 0.10, 0.32, 0.22, 'StoneBasalt', [-0.15, 0.95, -0.1], [0.25, 0, 0.45]);
  // 绑紧石斧的藤蔓麻绳缠匝
  addBox(group, 0.14, 0.16, 0.14, 'RopeHemp', [-0.08, 1.05, -0.1], [0.25, 0, 0.45]);

  // 3. 倚靠在树桩侧边的多根削尖木棍与捕鱼长矛 (4
  const spearDefs = [
    { px: -0.65, pz: 0.35, rot: [-0.25, 0.1, -0.35], type: 'bone' },
    { px: -0.80, pz: -0.10, rot: [0.15, 0.2, -0.40], type: 'harpoon' },
    { px: 0.55, pz: 0.45, rot: [-0.30, -0.2, 0.35], type: 'wood' },
    { px: 0.70, pz: -0.25, rot: [0.20, -0.1, 0.40], type: 'bone' },
  ];
  for (const sp of spearDefs) {
    const spear = new THREE.Group();
    spear.position.set(sp.px, 1.05, sp.pz);
    spear.rotation.set(...sp.rot);

    // 粗长木质矛杆 (长 2.5m，中心 Y=0，底端
    addCylinder(spear, 0.028, 0.042, 2.5, 5, 'WoodPole', [0, 0, 0]);

    // 矛头与矛杆结合处麻绳绑扎圈 (Y = 1.20m)
    addCylinder(spear, 0.035, 0.035, 0.12, 5, 'RopeHemp', [0, 1.20, 0]);

    // 矛尖：严格从 Y = 1.25m (矛杆顶端) 向
    if (sp.type === 'harpoon') {
      // 倒刺骨鱼叉尖 (BoneIvory)
      addCone(spear, 0.032, 0.40, 5, 'BoneIvory', [0, 1.45, 0]);
      addBox(spear, 0.018, 0.05, 0.09, 'BoneIvory', [0, 1.35, 0.04], [0.35, 0, 0]);
      addBox(spear, 0.018, 0.05, 0.09, 'BoneIvory', [0, 1.28, -0.04], [-0.35, 0, 0]);
    } else if (sp.type === 'wood') {
      // 削尖原木尖头 (天然浅木色 WoodPole，非焦
      addCone(spear, 0.030, 0.38, 5, 'WoodPole', [0, 1.44, 0]);
    } else {
      // 标准白骨尖刺矛头 (BoneIvory)
      addCone(spear, 0.032, 0.38, 5, 'BoneIvory', [0, 1.44, 0]);
    }

    group.add(spear);
  }

  // 4. 地面上平放的磨石块与削木卷刨花
  addBox(group, 0.45, 0.12, 0.30, 'StoneBeach', [1.2, 0.06, 1.0], [0, 0.5, 0]);
  // 碎刨花与木片
  for (let i = 0; i < 5; i++) {
    const cx = -0.8 + (i % 3) * 0.4;
    const cz = 0.9 + (i % 2) * 0.4;
    addBox(group, 0.08, 0.02, 0.15, 'Driftwood', [cx, 0.02, cz], [0, i * 0.7, 0]);
  }

  addSocket(group, 'socket_stump_axe_spear', [0, 0, 0]);
  return group;
}

/* 院落 7：渔具工作台 (yard_1_fishin */
function buildYardFishingBench() {
  const group = new THREE.Group();

  // 1. 厚重粗浮木拼版长条工作案 (案面 3.2m
  // 四根重型木桩桌腿 (深扎地下 -0.30m)
  const legs = [
    [-1.3, -0.5],
    [1.3, -0.5],
    [-1.3, 0.5],
    [1.3, 0.5],
  ];
  for (const [lx, lz] of legs) {
    addCylinder(group, 0.10, 0.12, 1.35, 6, 'DriftwoodDark', [lx, 0.375, lz]);
  }
  // 案腿间水平拉档横木
  addCylinder(group, 0.07, 0.07, 2.6, 5, 'Driftwood', [0, 0.25, -0.5], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.07, 0.07, 2.6, 5, 'Driftwood', [0, 0.25, 0.5], [0, 0, Math.PI / 2]);
  addCylinder(group, 0.07, 0.07, 1.0, 5, 'Driftwood', [-1.3, 0.25, 0], [Math.PI / 2, 0, 0]);
  addCylinder(group, 0.07, 0.07, 1.0, 5, 'Driftwood', [1.3, 0.25, 0], [Math.PI / 2, 0, 0]);

  // 厚木板拼成大工作案面 (Y: 0.90 ~ 1.0
  addBox(group, 3.2, 0.12, 1.4, 'WoodPlank', [0, 0.96, 0]);

  // 2. 工作台面陈设：骨鱼钩、骨锥、麻线轴、贝壳刮刀
  // 一串大小不同的磨光骨鱼钩 (3 支)
  for (let i = 0; i < 3; i++) {
    const gx = -1.0 + i * 0.25;
    addCylinder(group, 0.02, 0.015, 0.22, 4, 'BoneIvory', [gx, 1.04, -0.2], [0, 0, 0.3]);
    addCylinder(group, 0.015, 0.01, 0.10, 4, 'BoneIvory', [gx + 0.06, 0.98, -0.2], [0, 0, 1.6]);
  }
  // 粗麻线线轮 (线轴)
  addCylinder(group, 0.14, 0.14, 0.22, 7, 'RopeHemp', [-0.1, 1.13, -0.25], [Math.PI / 2, 0, 0]);
  // 贝壳打磨刮刀
  addBox(group, 0.15, 0.03, 0.20, 'ShellWhite', [0.4, 1.04, -0.15], [0, 0.3, 0]);
  // 正在雕刻的圆葫芦浮标
  addCylinder(group, 0.14, 0.18, 0.32, 6, 'ThatchPalm', [0.9, 1.10, 0.1], [0.2, 0, 0.4]);
  // 半成品短矛刃
  addBox(group, 0.06, 0.03, 0.45, 'BoneIvory', [0.0, 1.04, 0.3], [0, 0.6, 0]);

  // 3. 台下下搁板上的大绳圈与海兽皮卷
  addBox(group, 2.2, 0.06, 0.9, 'WoodPlank', [0, 0.30, 0]);
  addCylinder(group, 0.35, 0.35, 0.18, 8, 'RopeHemp', [-0.6, 0.42, 0], [Math.PI / 2, 0, 0]);

  // 4. 工作台前低矮长木坐凳 (下扎 -0.25m)
  addBox(group, 1.8, 0.08, 0.45, 'WoodPlank', [0, 0.48, 1.3]);
  addCylinder(group, 0.08, 0.09, 0.75, 5, 'DriftwoodDark', [-0.7, 0.15, 1.3]);
  addCylinder(group, 0.08, 0.09, 0.75, 5, 'DriftwoodDark', [0.7, 0.15, 1.3]);

  addSocket(group, 'socket_fishing_bench', [0, 0, 0]);
  return group;
}

/* 院落 8：水缸 (yard_1_water_vat */
function buildYardWaterVat() {
  const group = new THREE.Group();

  // 1. 大型粗陶储水大缸（腹部饱满，缸底半埋入土中
  // 缸体高 1.6m，肚径 1.8m
  addCylinder(group, 0.75, 0.65, 0.50, 8, 'ClayPot', [0, 1.10, 0]); // 缸口收口
  addCylinder(group, 0.90, 0.85, 0.60, 9, 'ClayPot', [0, 0.55, 0]); // 鼓腹中段
  addCylinder(group, 0.75, 0.60, 0.55, 8, 'ClayPot', [0, 0.00, 0]); // 缸底深埋

  // 2. 缸内清澈淡水水面 (Y = 1.25)
  addCylinder(group, 0.70, 0.70, 0.05, 8, 'WaterClear', [0, 1.25, 0]);

  // 3. 半开搭在水缸口边缘的劈木缸盖 (Lid)
  addCylinder(group, 0.78, 0.78, 0.08, 8, 'Driftwood', [0.25, 1.40, -0.2], [0.2, 0.1, 0.1]);

  // 4. 长竹柄舀水水瓢 (Bamboo Dipper
  addCylinder(group, 0.02, 0.02, 1.2, 4, 'WoodPole', [-0.35, 1.55, 0.35], [-0.45, 0, 0.2]);
  addCylinder(group, 0.12, 0.08, 0.14, 5, 'CoconutShell', [-0.65, 1.25, 0.55]);

  // 5. 接雨水竹导流槽与三脚架 (彻底消除浮空木头，
  // 三脚交叉支撑架 (支脚深扎地下 -0.25m，交叉
  // 支腿 1 (前外侧)：从 [-1.75, -0.2
  addCylinderBetween(group, [-1.75, -0.25, -0.60], [-1.15, 1.95, -1.00], 0.05, 0.06, 5, 'WoodPole');
  // 支腿 2 (前内侧)：从 [-0.95, -0.2
  addCylinderBetween(group, [-0.95, -0.25, -1.35], [-1.42, 1.95, -0.75], 0.05, 0.06, 5, 'WoodPole');
  // 支腿 3 (后方抗风斜撑)：从 [-1.95, -
  addCylinderBetween(group, [-1.95, -0.25, -1.45], [-1.30, 1.62, -0.90], 0.045, 0.055, 5, 'WoodPole');
  // 叉口交汇处粗麻绳交叉捆扎
  addBox(group, 0.15, 0.16, 0.15, 'RopeHemp', [-1.30, 1.62, -0.90]);
  // 底部防滑横拉木
  addCylinderBetween(group, [-1.55, 0.50, -0.80], [-1.15, 0.50, -1.15], 0.035, 0.035, 5, 'WoodPole');

  // 劈开两半的剖光接水竹溜子槽 (长约 2.1m，稳稳
  addCylinderBetween(group, [-2.15, 1.92, -1.48], [-0.50, 1.36, -0.35], 0.065, 0.065, 6, 'WoodPole');
  // 槽内流水
  addCylinderBetween(group, [-2.13, 1.94, -1.46], [-0.50, 1.38, -0.35], 0.038, 0.038, 5, 'WaterClear');
  // 槽与叉架结合处固定扎绳
  addCylinder(group, 0.08, 0.08, 0.08, 5, 'RopeHemp', [-1.30, 1.63, -0.90], [0, 0, Math.PI / 2]);
  // 水流滴入缸中水线
  addCylinder(group, 0.012, 0.010, 0.14, 4, 'WaterClear', [-0.50, 1.30, -0.35]);

  // 6. 缸旁地面防溅水踏步石与粗陶小洗水钵
  addCylinder(group, 0.40, 0.45, 0.18, 6, 'StoneBeach', [0, 0.05, 1.35]);
  addCylinder(group, 0.26, 0.20, 0.25, 6, 'ClayPot', [-1.4, 0.12, 0.6]);

  addSocket(group, 'socket_water_vat', [0, 0, 0]);
  return group;
}

/* 院落 9：椰子处理工作台 (yard_1_coco */
function buildYardCoconutBench() {
  const group = new THREE.Group();

  // 1. 传统的坚硬去皮木桩 (Husking Sta
  addCylinder(group, 0.07, 0.10, 1.05, 5, 'DriftwoodDark', [-1.4, 0.225, 0.0]);
  addCone(group, 0.07, 0.25, 5, 'Driftwood', [-1.4, 0.85, 0.0]);

  // 2. 劈椰粗木大工作案 (四条粗腿下扎 -0.30
  const benchLegs = [
    [0.2, -0.6],
    [2.0, -0.6],
    [0.2, 0.6],
    [2.0, 0.6],
  ];
  for (const [bx, bz] of benchLegs) {
    addCylinder(group, 0.11, 0.13, 1.25, 6, 'DriftwoodDark', [bx, 0.325, bz]);
  }
  // 粗厚劈削台面 (Y: 0.85 ~ 0.98)
  addBox(group, 2.2, 0.14, 1.4, 'WoodPlank', [1.1, 0.92, 0]);

  // 3. 案台上处理中的椰子：
  // 完整未剥皮大绿/棕椰子 (2 颗)
  addCylinder(group, 0.18, 0.22, 0.38, 7, 'CoconutHusk', [0.5, 1.15, -0.3], [0.3, 0.2, 0]);
  addCylinder(group, 0.18, 0.22, 0.38, 7, 'CoconutHusk', [0.8, 1.15, -0.4], [0, 0.5, 0.2]);
  // 已剥去棕毛的圆硬内椰壳 (1 颗)
  addCylinder(group, 0.16, 0.16, 0.28, 7, 'CoconutShell', [1.2, 1.12, -0.2]);
  // 劈成两半的鲜椰子：展露鲜白椰肉与内部椰子水
  // 半边椰子 A
  addCylinder(group, 0.18, 0.12, 0.14, 7, 'CoconutShell', [1.6, 1.05, 0.1]);
  addCylinder(group, 0.14, 0.14, 0.04, 7, 'CoconutMeat', [1.6, 1.12, 0.1]); // 椰肉
  addCylinder(group, 0.10, 0.10, 0.02, 6, 'WaterClear', [1.6, 1.14, 0.1]); // 椰子水
  // 半边椰子 B (扣在桌上)
  addCylinder(group, 0.12, 0.18, 0.14, 7, 'CoconutShell', [1.2, 1.05, 0.3]);

  // 4. 台面上劈椰砍刀/利石刀
  addBox(group, 0.08, 0.03, 0.38, 'StoneBasalt', [0.6, 1.01, 0.2], [0, 0.4, 0]);

  // 5. 地面上堆积成垛的棕色撕下椰棕纤维堆 (Coi
  addCone(group, 0.85, 0.45, 7, 'CoconutHusk', [-1.4, 0.225, 1.2]);
  // 散落剥下的厚椰皮条
  addBox(group, 0.14, 0.06, 0.35, 'CoconutHusk', [-0.6, 0.04, 0.6], [0, 0.8, 0]);
  addBox(group, 0.14, 0.06, 0.35, 'CoconutHusk', [-0.4, 0.04, 1.1], [0, -0.4, 0]);

  // 6. 工作凳 (下扎 -0.25m)
  addCylinder(group, 0.24, 0.26, 0.55, 6, 'Driftwood', [1.1, 0.05, 1.4]);

  addSocket(group, 'socket_coconut_bench', [0, 0, 0]);
  return group;
}

// 6. 门单位构建器 (3 种门扇，标准尺寸 2.2

/* 门 1：木板门 (door_1_woodplank */
function buildDoorWoodplank() {
  const group = new THREE.Group();

  // 1. 天然粗浮木外门框立柱与门楣 (宽 2.2m,
  addCylinder(group, 0.11, 0.13, 2.3, 6, 'DriftwoodDark', [-1.0, 1.05, 0]);
  addCylinder(group, 0.11, 0.13, 2.3, 6, 'DriftwoodDark', [1.0, 1.05, 0]);
  addCylinder(group, 0.10, 0.10, 2.2, 6, 'DriftwoodDark', [0, 2.15, 0], [0, 0, Math.PI / 2]);

  // 2. 厚木板双开门扇 (两扇向内微掩)
  // 左门扇 (由三条竖木板拼合，宽 0.9m, 高 1
  addBox(group, 0.88, 1.95, 0.10, 'WoodPlank', [-0.46, 1.05, 0.03], [0, 0.06, 0]);
  // 右门扇
  addBox(group, 0.88, 1.95, 0.10, 'WoodPlank', [0.46, 1.05, -0.03], [0, -0.06, 0]);

  // 3. 上中下三道横向木加固穿带与 Z 字形斜撑
  for (const y of [0.4, 1.7]) {
    addBox(group, 1.82, 0.10, 0.14, 'Driftwood', [0, y, 0]);
  }
  // 左斜撑与右斜撑
  addBox(group, 0.08, 1.35, 0.14, 'Driftwood', [-0.46, 1.05, 0.04], [0, 0, 0.65]);
  addBox(group, 0.08, 1.35, 0.14, 'Driftwood', [0.46, 1.05, -0.04], [0, 0, -0.65]);

  // 4. 麻绳编织拉手把手
  addBox(group, 0.06, 0.18, 0.12, 'RopeHemp', [-0.15, 1.05, 0.12]);
  addBox(group, 0.06, 0.18, 0.12, 'RopeHemp', [0.15, 1.05, 0.12]);

  return group;
}

/* 门 2：渔网装饰的木板门 (door_1_net) */
function buildDoorNet() {
  const group = buildDoorWoodplank();

  // 门扇正立面覆挂大张网格渔网 (Fishnet me
  addBox(group, 1.75, 1.90, 0.04, 'FishnetMesh', [0, 1.05, 0.10]);

  // 网结处悬挂的白海贝壳与红海螺饰品
  const netShells = [
    { x: -0.5, y: 1.5, z: 0.13 },
    { x: -0.2, y: 0.8, z: 0.13 },
    { x: 0.2, y: 1.4, z: 0.13 },
    { x: 0.5, y: 0.7, z: 0.13 },
    { x: 0.0, y: 1.8, z: 0.13 },
  ];
  for (const s of netShells) {
    addBox(group, 0.10, 0.12, 0.06, 'ShellWhite', [s.x, s.y, s.z], [0.1, 0.2, 0]);
    addCone(group, 0.06, 0.14, 5, 'ShellConch', [s.x, s.y - 0.12, s.z], [-0.2, 0.3, 0]);
  }

  // 门楣悬垂三只穿孔泥石坠子 (网络沉子风铃)
  for (let i = 0; i < 3; i++) {
    const nx = -0.5 + i * 0.5;
    addCylinder(group, 0.01, 0.01, 0.35, 4, 'RopeHemp', [nx, 2.05, 0.12]);
    addCylinder(group, 0.04, 0.05, 0.12, 5, 'StoneBasalt', [nx, 1.85, 0.12]);
  }

  return group;
}

/* 门 3：叶片装饰的木板门 (door_1_leaf */
function buildDoorLeaf() {
  const group = buildDoorWoodplank();

  // 门扇正立面编织固定翠绿棕榈阔叶树叶 (严格统一调用
  // 1. 门楣上方放射状排列的叶冠饰 (5 片扇形展开
  const crownAngles = [-0.6, -0.3, 0.0, 0.3, 0.6];
  for (const a of crownAngles) {
    addUnifiedPetal(group, [0, 2.15, 0.12], a, 0.75, 0.30, 'LeafGreen', { pitch: 0.3, cup: 0.35 });
  }

  // 2. 门扇中央人字交叉编织的两列阔叶花环 (左右各
  for (let i = 0; i < 4; i++) {
    const ly = 1.6 - i * 0.35;
    // 左列叶片
    addUnifiedPetal(group, [-0.45, ly, 0.11], -0.4, 0.60, 0.26, 'LeafGreen', { pitch: 0.25, cup: 0.3 });
    // 右列叶片
    addUnifiedPetal(group, [0.45, ly, 0.11], 0.4, 0.60, 0.26, 'LeafGreen', { pitch: 0.25, cup: 0.3 });
  }

  // 3. 门心中央交叉固定藤蔓麻绳扣
  addBox(group, 0.22, 0.22, 0.08, 'RopeHemp', [0, 1.15, 0.14]);

  return group;
}

// 7. 模型导出与几何统计
function computeMeshStats(group) {
  let vertices = 0;
  let triangles = 0;
  const box = new THREE.Box3();

  group.traverse((child) => {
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
      box.expandByObject(child);
    }
  });

  const min = [
    Math.round(box.min.x * 100) / 100,
    Math.round(box.min.y * 100) / 100,
    Math.round(box.min.z * 100) / 100,
  ];
  const max = [
    Math.round(box.max.x * 100) / 100,
    Math.round(box.max.y * 100) / 100,
    Math.round(box.max.z * 100) / 100,
  ];
  const size = [
    Math.round((box.max.x - box.min.x) * 100) / 100,
    Math.round((box.max.y - box.min.y) * 100) / 100,
    Math.round((box.max.z - box.min.z) * 100) / 100,
  ];

  return {
    vertices: Math.round(vertices),
    triangles: Math.round(triangles),
    bounds: { min, max, size },
  };
}

async function exportGlb(mesh, outputPath) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      mesh,
      (gltf) => {
        writeFile(outputPath, Buffer.from(gltf))
          .then(resolve)
          .catch(reject);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

// 8. 主管线执行
// 10. 模型注册表与主执行流程
export function createRegistry() {
  return {
    // 屋单位：3 种外侧装饰不同的帐篷 (无门挂载点)
    house_0004_room_1_tent_fishnet: {
      nameZh: '渔网贝壳帐篷',
      type: 'room',
      size: [8, 8],
      build: buildTentFishnet,
    },
    house_0004_room_1_tent_driedfish: {
      nameZh: '鱼干挂晒帐篷',
      type: 'room',
      size: [8, 8],
      build: buildTentDriedfish,
    },
    house_0004_room_1_tent_driftwood: {
      nameZh: '浮木骨矛帐篷',
      type: 'room',
      size: [8, 8],
      build: buildTentDriftwood,
    },

    // 屋单位：4 种架空 0.5m 的小木屋 (脚架延到
    house_0004_room_1_hut_harpoon: {
      nameZh: '捕鱼叉矛小木屋',
      type: 'room',
      size: [8, 8],
      build: buildHutHarpoon,
    },
    house_0004_room_1_hut_oar: {
      nameZh: '船桨缆绳小木屋',
      type: 'room',
      size: [8, 8],
      build: buildHutOar,
    },
    house_0004_room_1_hut_creel: {
      nameZh: '鱼篓贝饰小木屋',
      type: 'room',
      size: [8, 8],
      build: buildHutCreel,
    },
    house_0004_room_1_hut_thatch: {
      nameZh: '棕榈茅檐小木屋',
      type: 'room',
      size: [8, 8],
      build: buildHutThatch,
    },

    // 院单位：9 种滨海生活与劳作设施 (完全无围栏)
    house_0004_yard_1_campfire: {
      nameZh: '海滩篝火堆',
      type: 'yard',
      size: [8, 8],
      build: buildYardCampfire,
    },
    house_0004_yard_1_stone_stove: {
      nameZh: '架着锅的石灶',
      type: 'yard',
      size: [8, 8],
      build: buildYardStoneStove,
    },
    house_0004_yard_1_woodrack: {
      nameZh: '海滨木材架',
      type: 'yard',
      size: [8, 8],
      build: buildYardWoodrack,
    },
    house_0004_yard_1_dryingrack: {
      nameZh: '高架晾晒架',
      type: 'yard',
      size: [8, 8],
      build: buildYardDryingrack,
    },
    house_0004_yard_1_net_rack: {
      nameZh: '晾网修网架',
      type: 'yard',
      size: [8, 8],
      build: buildYardNetRack,
    },
    house_0004_yard_1_stump_axe_spear: {
      nameZh: '木桩石斧与削尖木棍',
      type: 'yard',
      size: [8, 8],
      build: buildYardStumpAxeSpear,
    },
    house_0004_yard_1_fishing_bench: {
      nameZh: '渔具制作工作台',
      type: 'yard',
      size: [8, 8],
      build: buildYardFishingBench,
    },
    house_0004_yard_1_water_vat: {
      nameZh: '储水大缸与接水竹槽',
      type: 'yard',
      size: [8, 8],
      build: buildYardWaterVat,
    },
    house_0004_yard_1_coconut_bench: {
      nameZh: '椰子处理工作台',
      type: 'yard',
      size: [8, 8],
      build: buildYardCoconutBench,
    },

    house_0004_door_1_woodplank: {
      nameZh: '粗木板门',
      type: 'door',
      size: [2.2, 2.2],
      build: buildDoorWoodplank,
    },
    house_0004_door_1_net: {
      nameZh: '渔网装饰木板门',
      type: 'door',
      size: [2.2, 2.2],
      build: buildDoorNet,
    },
    house_0004_door_1_leaf: {
      nameZh: '叶片装饰木板门',
      type: 'door',
      size: [2.2, 2.2],
      build: buildDoorLeaf,
    },
  };
}

async function main() {
  console.log('=== 开始构建 house_0004 渔人部落营地 Low Poly 模型套件 ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = path.resolve(HOUSE_DIR, 'models/glb');
    await mkdir(glbDir, { recursive: true });
  }

  const registry = createRegistry();
  const manifest = {
    meta: {
      category: 'house_0004',
      name: '渔人部落营地 Low Poly 组合模型套件 (house_0004)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['mjs'],
    },
    units: {},
  };

  console.log('--- 正在统计单体单元元数据 ---');
  for (const [id, def] of Object.entries(registry)) {
    const mesh = def.build();
    const stats = computeMeshStats(mesh);
    if (shouldExportGlb) {
      const glbPath = path.resolve(glbDir, `${id}.glb`);
      await exportGlb(mesh, glbPath);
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

    console.log(`[OK] ${id.padEnd(36)} | ${def.nameZh.padEnd(16)} | 三角面: ${String(stats.triangles).padStart(5)} | 顶点: ${String(stats.vertices).padStart(5)}`);
  }

  // 写入 manifest.json
  const manifestPath = path.resolve(HOUSE_DIR, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已生成: ${path.relative(HOUSE_DIR, manifestPath)}`);

  console.log('\n=== house_0004 渔人部落全部 19 款模型已成功导出！ ===');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
