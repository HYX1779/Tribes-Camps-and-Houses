import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const TOOLS_DIR = path.dirname(__filename);
const HOUSE_DIR = path.resolve(TOOLS_DIR, '..');
const ROOT_PROJECT_DIR = path.resolve(HOUSE_DIR, '../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');

const THREE_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/build/three.module.js')).href;
const GLTF_LOADER_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js')).href;
const GLTF_EXP_PATH = pathToFileURL(path.resolve(BASE_DIR, 'node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;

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

const THREE = await import(THREE_PATH);
const { GLTFLoader } = await import(GLTF_LOADER_PATH);
const { GLTFExporter } = await import(GLTF_EXP_PATH);
const loader = new GLTFLoader();
const exporter = new GLTFExporter();

function computeStats(obj) {
  let tris = 0, verts = 0;
  obj.traverse(o => {
    if (o.isMesh && o.geometry) {
      const pos = o.geometry.attributes.position;
      verts += pos ? pos.count : 0;
      tris += o.geometry.index ? o.geometry.index.count / 3 : (pos ? pos.count / 3 : 0);
    }
  });
  const box = new THREE.Box3().setFromObject(obj);
  const min = [Math.round(box.min.x * 100) / 100, Math.round(box.min.y * 100) / 100, Math.round(box.min.z * 100) / 100];
  const max = [Math.round(box.max.x * 100) / 100, Math.round(box.max.y * 100) / 100, Math.round(box.max.z * 100) / 100];
  const sizeVec = box.getSize(new THREE.Vector3());
  const size = [Math.round(sizeVec.x * 100) / 100, Math.round(sizeVec.y * 100) / 100, Math.round(sizeVec.z * 100) / 100];
  return { vertices: verts, triangles: Math.round(tris), bounds: { min, max, size } };
}

// 一、修复 house_0003_yard_1_ca
async function updateCampfire() {
  const glbPath = path.join(HOUSE_DIR, 'models/glb/house_0003_yard_1_campfire.glb');
  const buf = fs.readFileSync(glbPath);
  const gltf = await new Promise((res, rej) => {
    loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej);
  });

  const root = gltf.scene;
  const mats = {};
  root.traverse(o => {
    if (o.isMesh && o.material) mats[o.material.name] = o.material;
  });

  // 1. 保留原始基石、炭床与坐桩，移除旧支架与重复生
  const baseKeep = new Set([
    'mesh_0', 'mesh_1', 'mesh_2', 'mesh_3', 'mesh_4',
    'mesh_5', 'mesh_6', 'mesh_7', 'mesh_8', 'mesh_9',
    'mesh_10', 'mesh_11', 'mesh_12', 'mesh_13',
    'mesh_21', 'mesh_22'
  ]);
  const toRemove = [];
  root.traverse(o => {
    if (o.isMesh && !baseKeep.has(o.name)) {
      toRemove.push(o);
    }
  });
  for (const o of toRemove) o.parent.remove(o);

  const tripodGroup = new THREE.Group();
  tripodGroup.name = 'TripodPotSystem';

  const addCylBetween = (p1, p2, rTop, rBot, segs, mat) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
    const geo = new THREE.CylinderGeometry(rTop, rBot, len, segs);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(mid);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    tripodGroup.add(m);
    return m;
  };

  const addBox = (w, h, d, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    tripodGroup.add(m);
    return m;
  };

  const addCyl = (rt, rb, h, segs, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    tripodGroup.add(m);
    return m;
  };

  // 2. 真实原木三脚架（三足鼎立，扎根深地下 -0.
  const apex = [0, 1.72, 0];
  const legAngles = [
    -Math.PI / 2,                  // 后方主支柱 (-Z)
    Math.PI / 6,                   // 右前支柱 (+X, +Z)
    Math.PI * 5 / 6,               // 左前支柱 (-X, +Z)
  ];

  for (let i = 0; i < 3; i++) {
    const a = legAngles[i];
    const rFoot = 0.88;
    const pFoot = [rFoot * Math.cos(a), -0.22, rFoot * Math.sin(a)];
    const dx = apex[0] - pFoot[0];
    const dy = apex[1] - pFoot[1];
    const dz = apex[2] - pFoot[2];
    const dist = Math.hypot(dx, dy, dz);
    const overhang = 0.22 + (i === 1 ? 0.05 : (i === 2 ? -0.03 : 0.02));
    const pTop = [
      apex[0] + (dx / dist) * overhang,
      apex[1] + (dy / dist) * overhang,
      apex[2] + (dz / dist) * overhang,
    ];
    const legMesh = addCylBetween(pFoot, pTop, 0.036, 0.048, 5, mats.WoodBranch);
    legMesh.name = `tripod_leg_${i}`;
  }

  // 3. 顶部粗麻绳/藤蔓捆扎紧结
  const ropeLash = addCyl(0.08, 0.085, 0.10, 6, mats.RopeFiber, [0, 1.70, 0]);
  ropeLash.name = 'tripod_rope_lashing';
  const knot = addCyl(0.045, 0.04, 0.06, 5, mats.RopeFiber, [0.06, 1.70, 0.05], [0.3, 0.2, 0]);
  knot.name = 'tripod_rope_knot';

  // 4. 垂吊索与木质吊钩
  const hangRope = addCylBetween([0, 1.66, 0], [0, 1.25, 0], 0.012, 0.012, 4, mats.RopeFiber);
  hangRope.name = 'pot_hang_rope';

  const hookShaft = addCyl(0.016, 0.016, 0.12, 4, mats.WoodBranch, [0, 1.22, 0]);
  hookShaft.name = 'pot_hook_shaft';
  const hookBend = addBox(0.03, 0.05, 0.03, mats.WoodBranch, [0.02, 1.16, 0], [0, 0, 0.35]);
  hookBend.name = 'pot_hook_bend';

  // 5. 粗陶双耳吊锅提梁（拱形提梁跨越锅口）
  addCylBetween([-0.23, 1.05, 0], [-0.10, 1.18, 0], 0.015, 0.015, 4, mats.WoodBranch);
  addCylBetween([-0.10, 1.18, 0], [0.10, 1.18, 0], 0.015, 0.015, 4, mats.WoodBranch);
  addCylBetween([0.10, 1.18, 0], [0.23, 1.05, 0], 0.015, 0.015, 4, mats.WoodBranch);

  for (const s of [-1, 1]) {
    const ear = addBox(0.04, 0.06, 0.05, mats.ClayPot, [s * 0.24, 1.03, 0]);
    ear.name = `pot_ear_${s}`;
  }

  // 6. 粗陶汤锅本体（深腹圆底折沿，悬挂于 sock
  const potBelly = addCyl(0.24, 0.16, 0.20, 8, mats.ClayPot, [0, 0.84, 0]);
  potBelly.name = 'pot_belly';
  const potShoulder = addCyl(0.22, 0.24, 0.14, 8, mats.ClayPot, [0, 1.01, 0]);
  potShoulder.name = 'pot_shoulder';
  const potRim = addCyl(0.25, 0.24, 0.04, 8, mats.ClayPot, [0, 1.09, 0]);
  potRim.name = 'pot_rim';

  // 锅内沸煮谷物野菜汤水
  const soupMat = new THREE.MeshStandardMaterial({
    name: 'CropGrain',
    color: 0xd4b36a,
    roughness: 0.85,
    metalness: 0.0,
    flatShading: true
  });
  const broth = addCyl(0.21, 0.21, 0.02, 8, soupMat, [0, 1.04, 0]);
  broth.name = 'pot_broth';

  // 斜倚锅口的搅拌木勺
  const ladle = addCylBetween([0.05, 1.04, 0.08], [0.18, 1.24, 0.16], 0.014, 0.012, 4, mats.WoodBranch);
  ladle.name = 'pot_ladle';

  root.children[0].add(tripodGroup);

  const exportTarget = (root.children.length === 1 && root.children[0].type === 'Group')
    ? root.children[0]
    : root;

  const result = await new Promise((res, rej) => {
    exporter.parse(exportTarget, res, rej, { binary: true });
  });

  fs.writeFileSync(glbPath, Buffer.from(result));
  const stats = computeStats(root);
  console.log('[OK] house_0003_yard_1_campfire 已成功更新:', stats);
  return stats;
}

// 二、丰富 house_0003_yard_1_ga
async function updateGardenEmpty() {
  const glbPath = path.join(HOUSE_DIR, 'models/glb/house_0003_yard_1_garden_empty.glb');
  const buf = fs.readFileSync(glbPath);
  const gltf = await new Promise((res, rej) => {
    loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej);
  });

  const root = gltf.scene;
  const mats = {};
  root.traverse(o => {
    if (o.isMesh && o.material) mats[o.material.name] = o.material;
  });

  // 补充所需的新石器时代材质
  if (!mats.StoneFlint) {
    mats.StoneFlint = new THREE.MeshStandardMaterial({
      name: 'StoneFlint', color: 0x3b3d40, roughness: 0.75, metalness: 0.1, flatShading: true
    });
  }
  if (!mats.StoneBasalt) {
    mats.StoneBasalt = new THREE.MeshStandardMaterial({
      name: 'StoneBasalt', color: 0x585b5d, roughness: 0.90, metalness: 0.04, flatShading: true
    });
  }
  if (!mats.StoneRiver) {
    mats.StoneRiver = new THREE.MeshStandardMaterial({
      name: 'StoneRiver', color: 0x797c77, roughness: 0.86, metalness: 0.05, flatShading: true
    });
  }
  if (!mats.CropGrain) {
    mats.CropGrain = new THREE.MeshStandardMaterial({
      name: 'CropGrain', color: 0xd4b36a, roughness: 0.85, metalness: 0.0, flatShading: true
    });
  }
  if (!mats.FabricCoarse) {
    mats.FabricCoarse = new THREE.MeshStandardMaterial({
      name: 'FabricCoarse', color: 0xc2b295, roughness: 0.92, metalness: 0.0, flatShading: true
    });
  }
  if (!mats.VegYellow) {
    mats.VegYellow = new THREE.MeshStandardMaterial({
      name: 'VegYellow', color: 0xe08826, roughness: 0.72, metalness: 0.0, flatShading: true
    });
  }
  if (!mats.RopeFiber) {
    mats.RopeFiber = new THREE.MeshStandardMaterial({
      name: 'RopeFiber', color: 0xa4844d, roughness: 0.92, metalness: 0.0, flatShading: true
    });
  }
  if (!mats.WoodLog) {
    mats.WoodLog = new THREE.MeshStandardMaterial({
      name: 'WoodLog', color: 0x5c422d, roughness: 0.88, metalness: 0.08, flatShading: true
    });
  }

  const baseKeepGarden = new Set([
    'mesh_0', 'mesh_1', 'mesh_2', 'mesh_3', 'mesh_4',
    'mesh_5', 'mesh_6', 'mesh_7', 'mesh_8', 'mesh_9',
    'mesh_10', 'mesh_11', 'mesh_12', 'mesh_13', 'mesh_14',
    'mesh_15', 'mesh_16', 'mesh_17', 'mesh_18'
  ]);
  const toRemoveGarden = [];
  root.traverse(o => {
    if (o.isMesh && !baseKeepGarden.has(o.name)) {
      toRemoveGarden.push(o);
    }
  });
  for (const o of toRemoveGarden) o.parent.remove(o);

  const toolsGroup = new THREE.Group();
  toolsGroup.name = 'StoneAgeAgriculturalTools';

  const addCylBetween = (p1, p2, rTop, rBot, segs, mat) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
    const geo = new THREE.CylinderGeometry(rTop, rBot, len, segs);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(mid);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    toolsGroup.add(m);
    return m;
  };

  const addBox = (w, h, d, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    toolsGroup.add(m);
    return m;
  };

  const addCyl = (rt, rb, h, segs, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    toolsGroup.add(m);
    return m;
  };

  const addCone = (r, h, segs, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    toolsGroup.add(m);
    return m;
  };

  // 1. 新石器时代双齿木耒/骨耜（斜插于3号垄头土中
  // 主长木柄（向上向西微倾斜 12°）
  addCylBetween([-2.45, 0.45, 0.70], [-2.68, 1.58, 0.70], 0.022, 0.025, 5, mats.WoodBranch);
  // 踏木横栓（供踏脚发力）
  addCyl(0.018, 0.018, 0.24, 4, mats.WoodBranch, [-2.45, 0.46, 0.70], [Math.PI / 2, 0, 0]);
  addBox(0.05, 0.05, 0.05, mats.RopeFiber, [-2.45, 0.46, 0.70]); // 绳索绑缚
  // 分叉双齿（向垄中扎入）
  addCylBetween([-2.45, 0.45, 0.70], [-2.49, 0.06, 0.63], 0.02, 0.018, 4, mats.WoodBranch);
  addCylBetween([-2.45, 0.45, 0.70], [-2.41, 0.06, 0.77], 0.02, 0.018, 4, mats.WoodBranch);
  // 磨制燧石耜尖（入土锋口）
  addCone(0.024, 0.12, 4, mats.StoneFlint, [-2.49, 0.02, 0.63], [Math.PI, 0, 0]);
  addCone(0.024, 0.12, 4, mats.StoneFlint, [-2.41, 0.02, 0.77], [Math.PI, 0, 0]);

  // 2. 磨制石锄（曲柄原木，斜靠于西北木桩 [-3.
  // 木曲柄（自地面 [-2.75, 0.08, -2.
  addCylBetween([-2.75, 0.08, -2.75], [-2.95, 0.60, -2.95], 0.018, 0.022, 4, mats.WoodBranch);
  // 锄头弯折处绑缚石锄板
  addBox(0.16, 0.035, 0.18, mats.StoneFlint, [-2.72, 0.06, -2.72], [0.2, 0.78, -0.3]);
  addBox(0.06, 0.05, 0.06, mats.RopeFiber, [-2.74, 0.09, -2.74]);

  // 3. 穿孔石环加重尖木棒（掘土棒，斜倚于4号垄头
  // 削尖主木棍
  addCylBetween([-2.25, 0.06, 2.05], [-2.55, 0.95, 2.20], 0.018, 0.022, 4, mats.WoodBranch);
  addCone(0.022, 0.10, 4, mats.WoodBranch, [-2.22, 0.02, 2.03], [-2.6, 0, 0]);
  // 穿孔石环（天然重力加压器）
  addCyl(0.085, 0.085, 0.08, 6, mats.StoneRiver, [-2.35, 0.36, 2.10], [0.3, 0, -0.3]);
  addCyl(0.03, 0.03, 0.10, 4, mats.RopeFiber, [-2.35, 0.36, 2.10], [0.3, 0, -0.3]);

  // 4. 工具修整木桩与磨制石锛（东侧 [2.70,
  // 原木坐墩/工作墩
  addCyl(0.23, 0.25, 0.30, 8, mats.WoodLog, [2.70, 0.15, 1.80]);
  // 搁在木墩上的短柄磨制石锛（清理树根与深土）
  addCyl(0.016, 0.016, 0.42, 4, mats.WoodBranch, [2.68, 0.32, 1.78], [0, 0.4, Math.PI / 2]);
  addBox(0.07, 0.03, 0.14, mats.StoneBasalt, [2.86, 0.32, 1.86], [0, 0.4, 0]);
  addBox(0.05, 0.04, 0.05, mats.RopeFiber, [2.82, 0.32, 1.84]);

  // 5. 草编种子浅筐与散落谷种（放置于田头小道 [2
  // 编织浅筐圈
  addCyl(0.24, 0.22, 0.07, 8, mats.FabricCoarse, [2.45, 0.04, -1.50]);
  // 筐底
  addCyl(0.22, 0.22, 0.02, 8, mats.FabricCoarse, [2.45, 0.01, -1.50]);
  // 金黄谷粒种子堆
  addCyl(0.20, 0.21, 0.04, 8, mats.CropGrain, [2.45, 0.06, -1.50]);
  // 散落木质点种小木铲
  addCyl(0.012, 0.012, 0.20, 4, mats.WoodBranch, [2.48, 0.08, -1.48], [0.1, 0.8, Math.PI / 2]);

  // 6. 汲水粗陶瓮与葫芦水瓢（置于原有陶罐 [2.6
  // 葫芦水瓢瓢身（半圆凹瓢）
  addCyl(0.08, 0.04, 0.08, 6, mats.VegYellow, [2.52, 0.58, -0.69], [0.2, 0, 0.2]);
  // 葫芦细木长柄
  addCyl(0.012, 0.012, 0.24, 4, mats.WoodBranch, [2.36, 0.63, -0.69], [0, 0, Math.PI / 2 - 0.2]);

  // 7. 新翻垄头土块与田角界石（强化生动耕作感）
  // 翻耕碎土块（泥垄3头部）
  addBox(0.14, 0.08, 0.12, mats.SoilTilled, [-2.32, 0.20, 0.62], [0.1, 0.4, 0.2]);
  addBox(0.12, 0.07, 0.15, mats.SoilTilled, [-2.38, 0.19, 0.78], [-0.2, 0.3, 0.1]);
  addBox(0.10, 0.06, 0.10, mats.SoilTilled, [-2.24, 0.18, 0.72], [0.3, -0.2, 0.4]);

  // 田角标志性河卵石
  addCyl(0.12, 0.14, 0.10, 6, mats.StoneRiver, [-2.85, 0.05, -2.60]);
  addCyl(0.09, 0.11, 0.08, 6, mats.StoneRiver, [-2.72, 0.04, -2.52]);

  root.children[0].add(toolsGroup);

  const exportTarget = (root.children.length === 1 && root.children[0].type === 'Group')
    ? root.children[0]
    : root;

  const result = await new Promise((res, rej) => {
    exporter.parse(exportTarget, res, rej, { binary: true });
  });

  fs.writeFileSync(glbPath, Buffer.from(result));
  const stats = computeStats(root);
  console.log('[OK] house_0003_yard_1_garden_empty 已成功更新:', stats);
  return stats;
}

// 三、主流程与清单更新
async function main() {
  console.log('=== 开始更新 house_0003 篝火锅架与空菜圃石器农具 ===\n');

  const campfireStats = await updateCampfire();
  const gardenEmptyStats = await updateGardenEmpty();

  const manifestPath = path.join(HOUSE_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  if (manifest.units) {
    if (manifest.units['house_0003_yard_1_campfire']) {
      manifest.units['house_0003_yard_1_campfire'].stats = campfireStats;
      manifest.units['house_0003_yard_1_campfire'].desc =
        '河卵石圈篝火与焦黑木炭余烬（设 socket_fire 挂载点）、粗原木三脚架牢固交叉绑扎、悬索吊钩稳稳架起粗陶双耳汤锅与搅拌木勺，配原木坐桩，柱脚深扎地下支持斜置';
    }
    if (manifest.units['house_0003_yard_1_garden_empty']) {
      manifest.units['house_0003_yard_1_garden_empty'].stats = gardenEmptyStats;
      manifest.units['house_0003_yard_1_garden_empty'].desc =
        '4道起垄平整深色耕作泥垄台，配整套石器时代农具：斜插双齿木耒骨耜、倚桩曲柄磨制石锄、穿孔石环加重掘土棒、木墩磨制石锛、草编种子浅筐与谷种、汲水陶瓮与葫芦水瓢、翻整碎土块与角隅界石，下设0.3m深灰褐色垦平泥土地基';
    }
  }

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log('\n[OK] house_0003 manifest.json 已同步更新!');
  console.log('=== 更新处理完成 ===');
}

main().catch(err => {
  console.error('[ERROR]', err);
  process.exit(1);
});
