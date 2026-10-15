import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const TOOLS_DIR = path.dirname(__filename);
const TENT_DIR = path.resolve(TOOLS_DIR, '..');
const ROOT_PROJECT_DIR = [path.resolve(TENT_DIR, '../../../..'), path.resolve(TENT_DIR, '../../..'), 'E:/501develop'].find(p => fs.existsSync(path.resolve(p, '000base/qianlinchaguan-base'))) || path.resolve(TENT_DIR, '../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');
const BACKUP_DIR = path.resolve(ROOT_PROJECT_DIR, '003backup/1007-tent生成器复原前资产快照/tent_1001/models/glb');
const GLB_DIR = path.resolve(TENT_DIR, 'models/glb');

if (typeof globalThis.FileReader === 'undefined' || !globalThis.FileReader.prototype.readAsDataURL) {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend();
      }).catch((err) => {
        if (this.onerror) this.onerror(err);
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = 'data:' + (blob.type || 'application/octet-stream') + ';base64,' + Buffer.from(buf).toString('base64');
        if (this.onloadend) this.onloadend();
      }).catch((err) => {
        if (this.onerror) this.onerror(err);
      });
    }
  };
}

const { loadThree } = await import('../../tent_shared.mjs');
const { THREE } = await loadThree(BASE_DIR);
const threeRoot = path.join(BASE_DIR, 'node_modules/three');
const loaderPath = path.resolve(threeRoot, 'examples/jsm/loaders/GLTFLoader.js');
const exporterPath = path.resolve(threeRoot, 'examples/jsm/exporters/GLTFExporter.js');
const { GLTFLoader } = await import('file:///' + loaderPath.replace(/\\/g, '/'));
const { GLTFExporter } = await import('file:///' + exporterPath.replace(/\\/g, '/'));

// 备份名 -> 标准ID映射表
const MAPPING = {
  'room_tent_scout.glb': 'tent_1001_room_1_scout',
  'room_tent_spear.glb': 'tent_1001_room_1_spear',
  'room_tent_archery.glb': 'tent_1001_room_1_archery',
  'room_tent_guard.glb': 'tent_1001_room_1_guard',
  'room_tent_banner.glb': 'tent_1001_room_1_banner',
  'room_tent_medic.glb': 'tent_1001_room_1_medic',
  'room_tent_provisions.glb': 'tent_1001_room_1_provisions',
  'room_tent_baggage.glb': 'tent_1001_room_1_baggage',

  'tent_large_command.glb': 'tent_1001_room_2_command',
  'tent_large_general.glb': 'tent_1001_room_2_general',
  'tent_large_armory.glb': 'tent_1001_room_2_armory',

  'yard_campfire.glb': 'tent_1001_yard_1_campfire',
  'yard_pot_campfire.glb': 'tent_1001_yard_1_pot_campfire',
  'yard_weapon_rack.glb': 'tent_1001_yard_1_weapon_rack',
  'yard_polearm_rack.glb': 'tent_1001_yard_1_polearm_rack',
  'yard_shield_rack.glb': 'tent_1001_yard_1_shield_rack',
  'yard_cart_empty.glb': 'tent_1001_yard_1_cart_empty',
  'yard_cart_dirt.glb': 'tent_1001_yard_1_cart_dirt',
  'yard_cart_grain.glb': 'tent_1001_yard_1_cart_grain',
  'yard_workbench.glb': 'tent_1001_yard_1_workbench',
  'yard_unfinished_siege.glb': 'tent_1001_yard_1_unfinished_siege',
  'yard_damaged_arms.glb': 'tent_1001_yard_1_damaged_arms',
};

// 中文名称与描述映射
const META_ZH = {
  tent_1001_room_1_scout: { nameZh: '巡哨轻步帐', type: 'room', desc: '人字三角形行军帐篷，门侧立哨探桩悬铜号角、巡更梆子与铜锣，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_spear: { nameZh: '战枪列戟帐', type: 'room', desc: '人字三角形行军帐篷，帐侧斜插双战枪与长戟，桩顶置铁盔，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_archery: { nameZh: '弓弩行营帐', type: 'room', desc: '人字三角形行军帐篷，帐前人字架挂反曲战弓与羽箭壶、备用弦匣，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_guard: { nameZh: '披甲重卫帐', type: 'room', desc: '人字三角形行军帐篷，外壁斜靠兽面铁木长盾与藤盾，前插环首刀，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_banner: { nameZh: '旌旗前哨帐', type: 'room', desc: '人字三角形行军帐篷，帐脊斜立原木旗杆与铜顶饰，帘面朱砂营印，侧置马鞍水囊，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_medic: { nameZh: '军医药理帐', type: 'room', desc: '人字三角形行军帐篷，门挑医幡横木，外挂草药束与煎药砂铫（设 socket_fire 火焰挂点），全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_provisions: { nameZh: '粮秣行运帐', type: 'room', desc: '人字三角形行军帐篷，侧堆扎绳麻袋粮包、储粮木桶与量斛，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },
  tent_1001_room_1_baggage: { nameZh: '辎重工械帐', type: 'room', desc: '人字三角形行军帐篷，外挂备用帆布卷、粗麻绳圈与铁掌皮箱，全封闭无穿模，下设0.3m深灰褐色垦平泥土地基' },

  tent_1001_room_2_command: { nameZh: '中军指挥帅帐', type: 'room_large', desc: '16x16 宏伟八棱中军帅帐，高耸大帅旗杆与金铜宝顶，雕木脊梁与斜缆地桩，下设0.3m垦平泥土地基' },
  tent_1001_room_2_general: { nameZh: '将领行军牙帐', type: 'room_large', desc: '16x16 将领牙帐(虎帐)，挑高外廊抱厦，立双杆大旌旗杆，门前设双侧青铜火盆（去除静态明火，设 socket_fire_left / socket_fire_right 挂点），悬虎首战牌，牛皮重幄，下设0.3m垦平泥土地基' },
  tent_1001_room_2_armory: { nameZh: '中军军械辎重库大帐', type: 'room_large', desc: '16x16 双联脊重型军械军资大库帐，覆双层防水粗毡，粗木排架外露，设防风压木，下设0.3m垦平泥土地基' },

  tent_1001_yard_1_campfire: { nameZh: '篝火', type: 'yard', desc: '天然河石圈、焦黑木炭底床（去除静态明火，设 socket_fire 挂载点）、原木柴堆与坐墩，柱脚下扎 -0.28m 支持斜置' },
  tent_1001_yard_1_pot_campfire: { nameZh: '带锅的篝火', type: 'yard', desc: '粗木三脚支架铁链悬大铁锅、焦黑木炭底床（去除静态明火，设 socket_fire 挂载点），配水桶长勺，支脚下扎 -0.28m 支持斜置' },
  tent_1001_yard_1_weapon_rack: { nameZh: '兵器架', type: 'yard', desc: '双层原木短兵器架，插排多柄环首刀、短剑、战斧与铁盔，立柱深扎土层' },
  tent_1001_yard_1_polearm_rack: { nameZh: '长兵器架', type: 'yard', desc: '高耸人字斜撑长兵架，整齐立放红缨战枪、大戟与长矛，立柱深扎土层' },
  tent_1001_yard_1_shield_rack: { nameZh: '盾牌架', type: 'yard', desc: '横梁木排盾牌插架，立放彩绘重步长木盾、皮盾与黑漆燕尾盾，底座深入土层' },
  tent_1001_yard_1_cart_empty: { nameZh: '空的小推车', type: 'yard', desc: '古代单轮独轮手推车，双长把手，辐条木轮与空载木板箱斗，支脚车轮深入土层' },
  tent_1001_yard_1_cart_dirt: { nameZh: '装着土的小推车', type: 'yard', desc: '独轮小推车满载深灰褐色土石堆，插一把铁铲，支脚车轮深入土层' },
  tent_1001_yard_1_cart_grain: { nameZh: '装着粮食的小推车', type: 'yard', desc: '独轮小推车装载 3 袋扎绳麻袋粮包，附防雨油布包裹，支脚车轮深入土层' },
  tent_1001_yard_1_workbench: { nameZh: '工具台', type: 'yard', desc: '厚重实木工匠台，平整台面置铁锤、木刨、框锯、铁钉匣与短木料，桌腿深扎土层' },
  tent_1001_yard_1_unfinished_siege: { nameZh: '未完成的大型木制工具', type: 'yard', desc: '赶制中的攻城重器梯形底座粗坯，粗大榫卯木梁、支柱斜撑与半搭滚轴，底梁深入地下' },
  tent_1001_yard_1_damaged_arms: { nameZh: '一堆损坏的兵器盾牌盔甲', type: 'yard', desc: '战后巡防破损物资堆：折断枪矛、裂开木盾、凹陷残铁甲、散落断箭与生锈残刃' },
};

function removeFlamesAndAddSockets(scene, stdId) {
  const toRemove = [];
  const flamePositions = [];
  let modified = false;

  scene.traverse(o => {
    if (o.isMesh && o.material) {
      const matName = o.material.name || '';
      if (/fire|flame/i.test(matName)) {
        toRemove.push(o);
        const wp = new THREE.Vector3();
        o.getWorldPosition(wp);
        flamePositions.push({ parent: o.parent, pos: o.position.clone(), worldPos: wp });
        modified = true;
      } else if (/ember/i.test(matName)) {
        o.material.name = 'Charcoal';
        o.material.color.setHex(0x222222);
        o.material.emissive.setHex(0x000000);
        if (o.material.emissiveIntensity !== undefined) o.material.emissiveIntensity = 0;
        o.material.roughness = 0.95;
        modified = true;
      }
    }
  });

  for (const m of toRemove) {
    m.parent.remove(m);
  }

  if (stdId === 'tent_1001_yard_1_campfire') {
    const s = new THREE.Group();
    s.name = 'socket_fire';
    s.position.set(0, 0.42, 0);
    scene.add(s);
    modified = true;
  } else if (stdId === 'tent_1001_yard_1_pot_campfire') {
    const s = new THREE.Group();
    s.name = 'socket_fire';
    s.position.set(0, 0.38, 0);
    scene.add(s);
    modified = true;
  } else if (stdId === 'tent_1001_room_1_medic') {
    const s = new THREE.Group();
    s.name = 'socket_fire';
    s.position.set(1.9, 0.25, 1.8);
    scene.add(s);
    modified = true;
  } else if (stdId === 'tent_1001_room_2_general') {
    const s1 = new THREE.Group();
    s1.name = 'socket_fire_left';
    s1.position.set(-1.8, 0.65, 6.4);
    const s2 = new THREE.Group();
    s2.name = 'socket_fire_right';
    s2.position.set(1.8, 0.65, 6.4);
    scene.add(s1);
    scene.add(s2);
    modified = true;
  } else if (toRemove.length > 0) {
    const clusters = [];
    for (const fp of flamePositions) {
      let found = false;
      for (const c of clusters) {
        if (c.pos.distanceTo(fp.worldPos) < 1.0) {
          found = true;
          break;
        }
      }
      if (!found) {
        clusters.push({ pos: fp.worldPos.clone() });
      }
    }
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const s = new THREE.Group();
      s.name = clusters.length === 1 ? 'socket_fire' : (clusters.length === 2 && Math.abs(c.pos.x) > 0.5 ? (c.pos.x < 0 ? 'socket_fire_left' : 'socket_fire_right') : `socket_fire_${i + 1}`);
      s.position.copy(c.pos);
      scene.add(s);
    }
  }

  return modified;
}

async function main() {
  console.log('=== tent_1001 古代行军帐篷营地资产同步与验证 ===\n');

  if (!fs.existsSync(GLB_DIR)) {
    fs.mkdirSync(GLB_DIR, { recursive: true });
  }

  const loader = new GLTFLoader();
  const exporter = new GLTFExporter();
  const manifestUnits = {};

  for (const [backupFile, stdId] of Object.entries(MAPPING)) {
    const srcPath = path.join(BACKUP_DIR, backupFile);
    if (!fs.existsSync(srcPath)) {
      console.warn(`[SKIP] 备份文件未找到: ${srcPath}`);
      continue;
    }

    const dstStdPath = path.join(GLB_DIR, `${stdId}.glb`);
    const dstLegacyPath = path.join(GLB_DIR, backupFile);

    const buf = fs.readFileSync(srcPath);
    await new Promise((resolve, reject) => {
      loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', async (gltf) => {
        try {
          const modified = removeFlamesAndAddSockets(gltf.scene, stdId);

          if (modified) {
            const result = await new Promise((res, rej) => {
              exporter.parse(gltf.scene, res, rej, { binary: true });
            });
            const outBuf = Buffer.from(result);
            fs.writeFileSync(dstStdPath, outBuf);
            fs.writeFileSync(dstLegacyPath, outBuf);
          } else {
            fs.copyFileSync(srcPath, dstStdPath);
            fs.copyFileSync(srcPath, dstLegacyPath);
          }
        let tris = 0, verts = 0;
        gltf.scene.traverse(o => {
          if (o.isMesh && o.geometry) {
            const pos = o.geometry.attributes.position;
            verts += pos ? pos.count : 0;
            tris += o.geometry.index ? o.geometry.index.count / 3 : (pos ? pos.count / 3 : 0);
          }
        });
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const min = [Math.round(box.min.x * 100) / 100, Math.round(box.min.y * 100) / 100, Math.round(box.min.z * 100) / 100];
        const max = [Math.round(box.max.x * 100) / 100, Math.round(box.max.y * 100) / 100, Math.round(box.max.z * 100) / 100];
        const sizeVec = box.getSize(new THREE.Vector3());
        const size = [Math.round(sizeVec.x * 100) / 100, Math.round(sizeVec.y * 100) / 100, Math.round(sizeVec.z * 100) / 100];

        const stats = { vertices: verts, triangles: Math.round(tris), bounds: { min, max, size } };
        const meta = META_ZH[stdId] || {};

        manifestUnits[stdId] = {
          id: stdId,
          nameZh: meta.nameZh,
          type: meta.type,
          size: meta.type === 'room_large' ? [16, 16] : [8, 8],
          stats,
          files: { glb: `models/glb/${stdId}.glb` },
        };

        console.log(`[OK] ${stdId.padEnd(38)} | 三角面: ${String(Math.round(tris)).padStart(5)} | 尺寸: [${size.join(', ')}]`);
        resolve();
      } catch (err) {
        reject(err);
      }
    }, reject);
  });
  }

  // 4. 重建 manifest.json
  const manifest = {
    meta: {
      category: 'tent_1001',
      name: '古代行军帐篷营地 Low Poly 组合模型套件 (tent_1001)',
      gridSize: '16x16 (由四个 8x8 单元构成)',
                  generatedAt: new Date().toISOString(),
      formats: ['glb'],
    },
    units: manifestUnits,
    yards: [
      'tent_1001_yard_1_campfire',
      'tent_1001_yard_1_pot_campfire',
      'tent_1001_yard_1_weapon_rack',
      'tent_1001_yard_1_polearm_rack',
      'tent_1001_yard_1_shield_rack',
      'tent_1001_yard_1_cart_empty',
      'tent_1001_yard_1_cart_dirt',
      'tent_1001_yard_1_cart_grain',
      'tent_1001_yard_1_workbench',
      'tent_1001_yard_1_unfinished_siege',
      'tent_1001_yard_1_damaged_arms',
    ],
  };

  const manifestPath = path.join(TENT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n[OK] 清单已更新: ${path.relative(TENT_DIR, manifestPath)}`);
  console.log('=== tent_1001 资产同步完毕 ===\n');
}

main().catch(err => {
  console.error('[ERROR]', err);
  process.exit(1);
});
