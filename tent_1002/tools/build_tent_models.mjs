import fs from 'node:fs';
// tent_1002 游牧帐篷生成器

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadThree, buildMaterials, makePrimitives,
  buildRoundTent, propCampfire, propWeaponRack, propShieldRack,
  propCart, propWorkbench, propBrokenArms, propRack, propLivestockPen, propHitchPost,
  computeMeshStats, exportGlb, assembleCamp, makeManifest, writeManifest, ensureDir,
} from '../../tent_shared.mjs';

const __filename = fileURLToPath(import.meta.url);
const TOOLS_DIR = path.dirname(__filename);
const TENT_DIR = path.resolve(TOOLS_DIR, '..');
const ROOT_PROJECT_DIR = [path.resolve(TENT_DIR, '../../../..'), path.resolve(TENT_DIR, '../../..'), 'E:/501develop'].find(p => fs.existsSync(path.resolve(p, '000base/qianlinchaguan-base'))) || path.resolve(TENT_DIR, '../../..');
const BASE_DIR = path.resolve(ROOT_PROJECT_DIR, '000base/qianlinchaguan-base');

const { THREE, GLTFExporter } = await loadThree(BASE_DIR);
const { MATERIALS } = buildMaterials(THREE, {
  FeltRoyal: { color: 0xD8C48A, roughness: 0.95, metalness: 0.0, desc: '金锦刺绣毡帐布' },
  FeltWhite: { color: 0xE4DCC4, roughness: 0.95, metalness: 0.0, desc: '白毡' },
  HorseHair: { color: 0x2B2622, roughness: 0.85, metalness: 0.05, desc: '黑马鬃/苍狼图腾' },
  Skin: { color: 0xC9A882, roughness: 0.9, metalness: 0.0, desc: '皮囊/皮绳' },
  MilkWine: { color: 0xD9C9A0, roughness: 0.9, metalness: 0.0, desc: '马奶酒囊' },
  Herb: { color: 0x4F7A46, roughness: 0.88, metalness: 0.0, desc: '草原艾草' },
  BerryRed: { color: 0xB33A2E, roughness: 0.85, metalness: 0.0, desc: '干红野果' },
});
const P = makePrimitives(THREE, MATERIALS);

// 一、2 种小帐门 + 2 种大帐门
/* 小帐门（1.26 宽 × 1.74 高，挂在 so */
function buildDoorSmall(kind) {
  const g = new THREE.Group();
  g.name = kind;
  if (kind === 'tent_1002_door_1_felt') {
    // 毛毡帘门：双开毡帘 + 压绳 + 门框
    for (const s of [-1, 1]) {
      P.addBox(g, 0.6, 1.66, 0.1, 'Felt', [s * 0.31, 0.85, 0.02], [0, 0, s * 0.05]);
    }
    P.addBox(g, 0.14, 1.74, 0.14, 'WoodPole', [-0.62, 0.87, 0]);
    P.addBox(g, 0.14, 1.74, 0.14, 'WoodPole', [0.62, 0.87, 0]);
    P.addBox(g, 1.34, 0.14, 0.16, 'WoodPole', [0, 1.7, 0]);
    P.addCyl(g, 0.03, 0.03, 1.2, 5, 'Rope', [0, 1.16, 0.09], [0, 0, Math.PI / 2]);
    P.addBox(g, 0.1, 0.5, 0.06, 'CanvasTrim', [0, 0.9, 0.08]);
  } else {
    // 雕花木门：双扇实木 + 铜环
    for (const s of [-1, 1]) {
      P.addBox(g, 0.58, 1.64, 0.08, 'WoodPole', [s * 0.3, 0.84, 0.02]);
      P.addBox(g, 0.5, 0.1, 0.03, 'WoodDark', [s * 0.3, 1.4, 0.07]);
      P.addBox(g, 0.5, 0.1, 0.03, 'WoodDark', [s * 0.3, 0.42, 0.07]);
      P.addCyl(g, 0.04, 0.04, 0.02, 6, 'Bronze', [s * 0.12, 0.9, 0.08], [Math.PI / 2, 0, 0]);
    }
    P.addBox(g, 0.14, 1.74, 0.14, 'WoodDark', [-0.62, 0.87, 0]);
    P.addBox(g, 0.14, 1.74, 0.14, 'WoodDark', [0.62, 0.87, 0]);
    P.addBox(g, 1.34, 0.14, 0.16, 'WoodDark', [0, 1.7, 0]);
  }
  return g;
}

/* 大帐门（2.36 宽 × 2.47 高） */
function buildDoorLarge(kind) {
  const g = new THREE.Group();
  g.name = kind;
  if (kind === 'tent_1002_door_2_royal') {
    // 金锦刺绣双开门
    for (const s of [-1, 1]) {
      P.addBox(g, 1.08, 2.3, 0.1, 'FeltRoyal', [s * 0.57, 1.2, 0.02]);
      P.addBox(g, 0.98, 0.18, 0.04, 'Gold', [s * 0.57, 1.9, 0.08]);
      P.addBox(g, 0.98, 0.18, 0.04, 'Gold', [s * 0.57, 0.55, 0.08]);
      P.addCyl(g, 0.05, 0.05, 0.03, 6, 'Gold', [s * 0.24, 1.2, 0.1], [Math.PI / 2, 0, 0]);
    }
    for (const s of [-1, 1]) P.addBox(g, 0.18, 2.47, 0.2, 'WoodDark', [s * 1.1, 1.24, 0]);
    P.addBox(g, 2.38, 0.22, 0.24, 'Bronze', [0, 2.36, 0]);
    P.addCone(g, 0.14, 0.34, 6, 'Gold', [-1.1, 2.6, 0]);
    P.addCone(g, 0.14, 0.34, 6, 'Gold', [1.1, 2.6, 0]);
  } else {
    // 厚重革甲门
    P.addBox(g, 2.1, 2.3, 0.14, 'Leather', [0, 1.2, 0.02]);
    for (const y of [0.5, 1.2, 1.9]) P.addBox(g, 2.16, 0.12, 0.06, 'WoodDark', [0, y, 0.1]);
    for (const s of [-1, 1]) {
      P.addBox(g, 0.18, 2.47, 0.2, 'WoodPole', [s * 1.1, 1.24, 0]);
      P.addCyl(g, 0.06, 0.06, 0.05, 6, 'IronMetal', [s * 0.9, 1.2, 0.12], [Math.PI / 2, 0, 0]);
    }
    P.addBox(g, 2.38, 0.2, 0.24, 'IronMetal', [0, 2.36, 0]);
    P.addCyl(g, 0.05, 0.05, 1.1, 5, 'Rope', [0, 1.6, 0.14]);
  }
  return g;
}

// 二、8 种装饰不同的小型圆形毡帐（屋单位）
const TENT_DECOR = {
  tent_1002_room_1_antler: (g) => {
    // 门楣悬雄鹿角木牌 + 门侧兽肋骨符 + 斜插骨尖猎
    P.addBox(g, 0.56, 0.18, 0.10, 'WoodDark', [0, 1.70, 3.55]);
    for (const s of [-1, 1]) {
      P.addCyl(g, 0.05, 0.07, 0.58, 5, 'Bone', [s * 0.34, 1.88, 3.56], [0.15, 0, s * 0.85]);
      P.addCone(g, 0.04, 0.22, 5, 'Bone', [s * 0.20, 1.95, 3.58], [-0.25, 0, s * 0.45]);
    }
    // 门侧兽肋骨符
    P.addCyl(g, 0.04, 0.05, 0.9, 5, 'Bone', [-0.9, 1.45, 3.50], [0.15, 0, 0.2]);
    for (let i = 0; i < 3; i++) P.addCyl(g, 0.035, 0.025, 0.32, 5, 'Bone', [-1.35 + i * 0.11, 0.92, 3.42], [0, 0, 0.18]);
    // 门侧猎矛斜插于地桩支座
    P.addCyl(g, 0.06, 0.06, 0.14, 6, 'WoodDark', [1.38, 0.07, 3.42]);
    P.addCyl(g, 0.035, 0.035, 2.3, 5, 'WoodPole', [1.25, 1.16, 3.32], [0.22, 0, -0.20]);
    P.addCone(g, 0.09, 0.34, 5, 'Bone', [1.46, 2.22, 3.18]);
  },
  tent_1002_room_1_totem: (g) => {
    // 苍狼天鹰图腾柱（黑马鬃）+ 狼首骨符饰牌 + 蓝彩
    P.addCyl(g, 0.22, 0.26, 3.4, 6, 'WoodPole', [-2.6, 1.7, 3.0]);
    P.addBox(g, 0.5, 0.46, 0.5, 'HorseHair', [-2.6, 3.35, 3.0]);
    P.addCyl(g, 0.16, 0.16, 0.3, 6, 'Bone', [-2.6, 3.7, 3.0]);
    for (const s of [-1, 1]) P.addCone(g, 0.09, 0.3, 5, 'Bone', [-2.6 + s * 0.26, 3.55, 3.0], [0, 0, s * 0.6]);
    P.addBox(g, 0.34, 0.3, 0.06, 'ClothBlue', [-2.6, 2.5, 3.26]);
    P.addBox(g, 0.34, 0.3, 0.06, 'ClothBlue', [-2.6, 1.9, 3.26]);
    // 门楣骨符饰牌
    P.addBox(g, 0.46, 0.16, 0.08, 'WoodDark', [0, 1.70, 3.55]);
    P.addBox(g, 0.36, 0.36, 0.06, 'Bone', [0, 1.82, 3.57]);
  },
  tent_1002_room_1_fur: (g) => {
    // 侧壁披挂大块斑驳兽皮（移至侧面两翼，彻底避开正门入
    const sideAngles = [-1.18, -0.72, 0.72, 1.18];
    const furMats = ['Fur', 'Leather', 'Fur', 'Leather'];
    for (let i = 0; i < sideAngles.length; i++) {
      const a = sideAngles[i];
      const mat = furMats[i];
      // 挂在侧壁上的熟皮/兽皮 (高 1.25m, 宽 1
      P.addSlab(g, 1.35, 1.25, mat, [Math.sin(a) * 3.63, 0.95, Math.cos(a) * 3.63], [0, a, 0]);
      // 侧壁挂皮原木栓钉
      P.addBox(g, 0.08, 0.08, 0.08, 'WoodDark', [Math.sin(a) * 3.65, 1.55, Math.cos(a) * 3.65], [0, a, 0]);
    }

    // 西侧地面：立式晾皮木架与撑开风干的大兽皮
    for (const s of [-1, 1]) P.addBox(g, 0.12, 1.9, 0.12, 'WoodPole', [-3.3 + s * 0.65, 0.95, 2.4]);
    P.addBox(g, 1.5, 0.1, 0.1, 'WoodPole', [-3.3, 1.88, 2.4]);
    P.addSlab(g, 1.2, 1.0, 'Fur', [-3.3, 1.3, 2.4]);

    // 东侧地面：捆扎卷起的大毛皮卷
    P.addCyl(g, 0.3, 0.3, 0.9, 8, 'Fur', [3.4, 0.45, 2.2], [0, 0, Math.PI / 2]);
    // 毛皮卷两端皮绳捆带
    P.addCyl(g, 0.32, 0.32, 0.05, 8, 'Leather', [3.15, 0.45, 2.2], [0, 0, Math.PI / 2]);
    P.addCyl(g, 0.32, 0.32, 0.05, 8, 'Leather', [3.65, 0.45, 2.2], [0, 0, Math.PI / 2]);
  },
  tent_1002_room_1_flags: (g) => {
    // 门侧立双杆苏鲁锭战矛旗杆，旗帜去除并在旗杆顶部设置
    const flagPoles = [
      { side: -1, x: -1.5, z: 3.2, socketName: 'socket_flag_mount_left' },
      { side: 1, x: 1.5, z: 3.2, socketName: 'socket_flag_mount_right' },
    ];
    for (const p of flagPoles) {
      // 原木主旗杆
      P.addCyl(g, 0.05, 0.06, 3.5, 5, 'WoodPole', [p.x, 1.75, p.z]);
      // 旗杆顶端金属套环
      P.addCyl(g, 0.08, 0.08, 0.08, 6, 'Bronze', [p.x, 3.50, p.z]);
      // 苏鲁锭青铜矛套与金顶锋尖
      P.addCyl(g, 0.14, 0.1, 0.36, 5, 'Bronze', [p.x, 3.70, p.z]);
      P.addCone(g, 0.1, 0.36, 5, 'Gold', [p.x, 3.95, p.z]);
      // 旗帜挂载点 (旗杆顶部，矛套正下方)
      P.addSocket(g, p.socketName, [p.x, 3.50, p.z]);
    }
  },
  tent_1002_room_1_herbs: (g) => {
    // 弧形外壁木架：沿毡帐圆弧外壁展开，挂晾草原艾草束、
    const rRail = 3.72;
    const yRail = 1.38;
    // 1. 弧形晾晒横杆（分为 4 段紧贴圆弧壁面，自门
    const railAngles = [0.38, 0.59, 0.80, 1.01, 1.22];
    for (let i = 0; i < railAngles.length - 1; i++) {
      const a1 = railAngles[i], a2 = railAngles[i + 1];
      const p1 = [-rRail * Math.sin(a1), yRail, rRail * Math.cos(a1)];
      const p2 = [-rRail * Math.sin(a2), yRail, rRail * Math.cos(a2)];
      P.addCylBetween(g, p1, p2, 0.028, 0.028, 5, 'WoodPole');
    }
    // 2. 支撑托木：3 根径向外挑木栓与悬挑吊绳，将晾
    for (const a of [0.42, 0.80, 1.18]) {
      const sinA = Math.sin(a), cosA = Math.cos(a);
      const pw = [-3.55 * sinA, yRail, 3.55 * cosA];
      const po = [-(rRail + 0.04) * sinA, yRail, (rRail + 0.04) * cosA];
      P.addCylBetween(g, pw, po, 0.032, 0.032, 5, 'WoodPole');
      // 檐部向下吊绳
      P.addCylBetween(g, [-3.58 * sinA, 1.52, 3.58 * cosA], po, 0.012, 0.012, 3, 'Rope');
    }
    // 3. 沿弧形杆悬挂 6 组风干药材与皮制药囊（严格
    const hangStations = [
      { a: 0.46, type: 'herb' },       // 倒吊草原艾草药束
      { a: 0.60, type: 'pouch_skin' },  // 熟皮缝制药囊（束口骨珠）
      { a: 0.74, type: 'berries' },     // 干红野果串
      { a: 0.88, type: 'pouch_leath' }, // 熟褐皮革药囊（铜扣流苏）
      { a: 1.02, type: 'herb' },       // 草原艾草药束
      { a: 1.15, type: 'berries' },     // 干红野果串
    ];
    for (const st of hangStations) {
      const sinA = Math.sin(st.a), cosA = Math.cos(st.a);
      const hx = -rRail * sinA;
      const hz = rRail * cosA;

      if (st.type === 'herb') {
        // 倒吊艾草药草束
        P.addCylBetween(g, [hx, yRail, hz], [hx, 1.20, hz], 0.012, 0.012, 3, 'Rope');
        P.addCyl(g, 0.04, 0.04, 0.03, 5, 'Rope', [hx, 1.20, hz]);
        P.addCyl(g, 0.04, 0.08, 0.36, 5, 'Herb', [hx, 1.01, hz], [0.06, 0, 0.04]);
        P.addCyl(g, 0.02, 0.05, 0.26, 5, 'HerbGreen', [hx - 0.02, 0.98, hz + 0.01], [-0.08, 0, 0.08]);
      } else if (st.type === 'pouch_skin') {
        // 熟皮系绳药囊（带骨符珠饰）
        P.addCylBetween(g, [hx, yRail, hz], [hx, 1.16, hz], 0.012, 0.012, 3, 'Rope');
        P.addCyl(g, 0.045, 0.045, 0.03, 6, 'Rope', [hx, 1.16, hz]);
        P.addSphere(g, 0.025, 4, 'Bone', [hx + 0.03, 1.15, hz + 0.02]);
        P.addSphere(g, 0.09, 6, 'Skin', [hx, 1.06, hz]);
        P.addCone(g, 0.08, 0.16, 6, 'Skin', [hx, 0.95, hz], [Math.PI, 0, 0]);
        P.addBox(g, 0.04, 0.08, 0.02, 'Leather', [hx, 0.83, hz]);
      } else if (st.type === 'pouch_leath') {
        // 棕褐皮革药囊（带青铜饰珠）
        P.addCylBetween(g, [hx, yRail, hz], [hx, 1.14, hz], 0.012, 0.012, 3, 'Rope');
        P.addCyl(g, 0.045, 0.045, 0.03, 6, 'Rope', [hx, 1.14, hz]);
        P.addSphere(g, 0.025, 4, 'Bronze', [hx - 0.03, 1.13, hz + 0.02]);
        P.addSphere(g, 0.095, 6, 'Leather', [hx, 1.04, hz]);
        P.addCone(g, 0.085, 0.15, 6, 'Leather', [hx, 0.93, hz], [Math.PI, 0, 0]);
        P.addBox(g, 0.05, 0.09, 0.02, 'Skin', [hx, 0.81, hz]);
      } else if (st.type === 'berries') {
        // 风干红野果串
        P.addCylBetween(g, [hx, yRail, hz], [hx, 0.82, hz], 0.01, 0.01, 3, 'Rope');
        for (let b = 0; b < 4; b++) {
          const by = 1.16 - b * 0.10;
          const bo = (b % 2 === 0 ? 0.025 : -0.025);
          P.addSphere(g, 0.045, 5, 'BerryRed', [hx + bo, by, hz]);
        }
        P.addCyl(g, 0.02, 0.02, 0.03, 4, 'Rope', [hx, 0.81, hz]);
      }
    }

    // 4. 门楣萨满骨风铃（直接悬挂于正门横梁下方，左右
    for (const x of [-0.35, 0.0, 0.35]) {
      P.addCylBetween(g, [x, 1.55, 3.55], [x, 1.38, 3.55], 0.01, 0.01, 3, 'Rope');
      P.addCyl(g, 0.035, 0.022, 0.22, 5, 'Bone', [x, 1.27, 3.55]);
      P.addSphere(g, 0.02, 4, 'Bone', [x, 1.14, 3.55]);
    }

    // 5. 门右侧地面草药研磨角：加盖陶药瓮 + 石臼研
    P.addCyl(g, 0.36, 0.28, 0.52, 8, 'ClayPot', [3.1, 0.26, 2.7]);
    P.addCyl(g, 0.32, 0.37, 0.08, 8, 'WoodDark', [3.1, 0.54, 2.7]);
    P.addSphere(g, 0.05, 5, 'WoodPole', [3.1, 0.60, 2.7]);
    P.addCyl(g, 0.28, 0.32, 0.32, 8, 'Stone', [3.55, 0.16, 2.2]);
    P.addCyl(g, 0.06, 0.05, 0.45, 6, 'Stone', [3.55, 0.38, 2.2], [0.3, 0, -0.2]);
    P.addBox(g, 0.16, 0.12, 0.16, 'Stone', [2.5, 0.06, 3.1]);
    P.addBox(g, 0.16, 0.12, 0.16, 'Stone', [2.9, 0.06, 3.1]);
    P.addBox(g, 0.70, 0.04, 0.35, 'WoodPole', [2.7, 0.14, 3.1]);
    P.addBox(g, 0.18, 0.02, 0.12, 'Herb', [2.58, 0.17, 3.1]);
    P.addBox(g, 0.18, 0.02, 0.12, 'HerbGreen', [2.82, 0.17, 3.1]);
  },
  tent_1002_room_1_bows: (g) => {
    // 门楣横挂复合角弓与箭囊 + 弓箭木架与插箭草人靶
    P.addBox(g, 0.72, 0.14, 0.10, 'WoodDark', [0, 1.70, 3.55]);
    P.addCyl(g, 0.025, 0.025, 1.4, 5, 'WoodDark', [0, 1.82, 3.58], [0, 0, Math.PI / 2 + 0.15]);
    P.addCyl(g, 0.015, 0.015, 1.3, 4, 'Rope', [0, 1.80, 3.59], [0, 0, Math.PI / 2 - 0.15]);
    // 门侧皮制箭囊
    P.addCyl(g, 0.14, 0.12, 0.55, 8, 'Leather', [-0.92, 1.45, 3.48]);
    for (let i = 0; i < 4; i++) P.addCyl(g, 0.012, 0.012, 0.45, 4, 'WoodPole', [-1.02 + i * 0.07, 1.72, 3.48], [0.1, 0, 0.1]);
    for (const s of [-1, 1]) P.addBox(g, 0.1, 1.7, 0.1, 'WoodPole', [3.2 + s * 0.5, 0.85, 2.6]);
    P.addBox(g, 1.2, 0.1, 0.1, 'WoodPole', [3.2, 1.68, 2.6]);
    for (let i = 0; i < 3; i++) P.addCyl(g, 0.02, 0.02, 1.3, 4, 'WoodDark', [3.0 + i * 0.2, 1.1, 2.6]);
    P.addCyl(g, 0.16, 0.16, 1.3, 6, 'Grass', [-3.3, 0.65, 2.4]);
    P.addCyl(g, 0.3, 0.3, 1.3, 6, 'Grass', [-3.3, 1.1, 2.4]);
    P.addCyl(g, 0.03, 0.03, 0.8, 4, 'WoodPole', [-3.3, 1.4, 2.4], [Math.PI / 2.2, 0, 0]);
  },
  tent_1002_room_1_saddles: (g) => {
    // 置物架展示高桥红木雕花马鞍、铜马镫、套马索与皮辔头
    const rack = propRack(P, { width: 2.6, height: 1.6 });
    rack.position.set(-2.9, 0, 2.6);
    g.add(rack);
    P.addBox(g, 1.0, 0.3, 0.6, 'WoodPole', [-2.9, 1.75, 2.6]);
    P.addBox(g, 0.5, 0.24, 0.7, 'Leather', [-2.9, 1.95, 2.6]);
    P.addCyl(g, 0.1, 0.1, 0.05, 8, 'Bronze', [-3.4, 1.15, 2.75], [Math.PI / 2, 0, 0]);
    P.addCyl(g, 0.28, 0.28, 0.16, 8, 'Rope', [3.0, 0.16, 2.6]);
    P.addBox(g, 0.5, 0.14, 0.3, 'Leather', [3.4, 1.6, 2.4], [0, 0, 0.2]);
  },
  tent_1002_room_1_kumis: (g) => {
    // X 架挂熟牛皮马奶酒囊与搅棒 + 铜壶木碗陶酒坛
    for (const s of [-1, 1]) P.addCyl(g, 0.05, 0.05, 2.0, 5, 'WoodPole', [-2.9, 1.0, 2.6], [0, 0, s * 0.32]);
    P.addCyl(g, 0.42, 0.34, 0.9, 8, 'MilkWine', [-2.9, 1.5, 2.6]);
    P.addCyl(g, 0.1, 0.1, 0.3, 6, 'Skin', [-2.9, 2.05, 2.6]);
    P.addCyl(g, 0.04, 0.04, 1.3, 5, 'WoodPole', [-2.4, 1.6, 2.75], [0.2, 0, 0.3]);
    P.addCyl(g, 0.26, 0.22, 0.35, 8, 'Bronze', [3.0, 0.18, 2.7]);
    P.addCyl(g, 0.3, 0.3, 0.06, 8, 'Bronze', [3.0, 0.38, 2.7]);
    P.addCyl(g, 0.16, 0.14, 0.1, 8, 'WoodPole', [3.5, 0.05, 2.5]);
    P.addCyl(g, 0.34, 0.26, 0.6, 8, 'ClayPot', [3.5, 0.3, 2.5]);
  },
};

const SMALL_TENTS = [
  ['tent_1002_room_1_antler', '鹿角骨饰小帐', '圆形毡帐，门楣悬雄鹿角，门侧挂兽肋骨符并斜插骨尖猎矛，负向 0.3m 垦平泥土地基', 'Felt', 'tent_1002_door_1_felt'],
  ['tent_1002_room_1_totem', '苍狼立柱小帐', '圆形毡帐，门侧立高耸苍狼天鹰图腾柱带黑马鬃，门楣狼首骨符与蓝彩条带，负向 0.3m 垦平泥土地基', 'FeltDark', 'tent_1002_door_1_wood'],
  ['tent_1002_room_1_fur', '熟皮风干小帐', '圆形毡帐，外壁披挂大块斑驳兽皮，门侧立人字晾皮木架与毛皮卷，负向 0.3m 垦平泥土地基', 'Fur', 'tent_1002_door_1_felt'],
  ['tent_1002_room_1_flags', '战旗行军小帐', '圆形毡帐，门侧立双杆苏鲁锭战矛旗杆，顶部设战旗挂载点 socket_flag_mount_left / socket_flag_mount_right，负向 0.3m 垦平泥土地基', 'FeltWhite', 'tent_1002_door_1_wood'],
  ['tent_1002_room_1_herbs', '药囊草束小帐', '圆形毡帐，沿圆弧外壁搭设木架挂晾艾草束、熟皮药囊与干红野果串，门楣悬萨满骨风铃，附药瓮石臼，负向 0.3m 垦平泥土地基', 'Felt', 'tent_1002_door_1_felt'],
  ['tent_1002_room_1_bows', '骑射弓矢小帐', '圆形毡帐，门楣横挂复合角弓与箭囊，门侧置弓箭木架与插箭草人靶，负向 0.3m 垦平泥土地基', 'FeltDark', 'tent_1002_door_1_wood'],
  ['tent_1002_room_1_saddles', '鞍具马具小帐', '圆形毡帐，置物架展示高桥红木雕花马鞍、铜马镫、套马索与皮辔头，负向 0.3m 垦平泥土地基', 'Felt', 'tent_1002_door_1_felt'],
  ['tent_1002_room_1_kumis', '马奶酒囊小帐', '圆形毡帐，X 架挂充盈熟牛皮马奶酒囊与搅棒，门侧置青铜铜壶、木碗与陶酒坛，负向 0.3m 垦平泥土地基', 'FeltWhite', 'tent_1002_door_1_wood'],
];

// 三、3 种 16x16 圆形大帐（四格全屋时触发，
function buildLargeTent(kind) {
  const g = new THREE.Group();
  g.name = kind;
  // 1. 垦平泥土地基（-0.3m ~ 0m 咬合层）
  P.addBox(g, 16, 0.3, 16, 'DirtClearing', [0, -0.15, 0]);

  if (kind === 'tent_1002_room_2_khans') {
    // 汗王金顶大帐 (Khan's Golden Pav
    // 细节全方位重构：
    // 环形十六边皇家青石台基与御道三级仪仗石阶、铺展朱红
    // 十六边毡帐圆弧壁身，贴地防风裙带与三道金锦束腰环带
    // 七根外围深色原木加固立柱（配青铜柱靴与柱头），强化
    // 重檐飞檐与下挂十六边朱红金锦流苏垂幔（每面悬缀金珠
    // 双层穹顶：外覆金锦云肩顶毡（Urkh），十六道金索
    // 宏伟金日宝顶天窗（Toono）木轮金辋与八方日芒辐
    // 前出式仪仗金雕门楼：双重深色方柱、金箍柱头、雕花金
    // 四角苏鲁锭大旗架：原木十字抗风地座、石础、两节原木
    // 前方左右列置青铜三足大火鼎（带提耳、折沿、木炭余烬
    // 门侧左右设大统帅牛皮战鼓（X架）与金鞘苏鲁锭仪仗枪

    // 1. 皇家环形青石台基（16边形，半径 7.85m
    P.addCyl(g, 7.85, 7.95, 0.16, 16, 'Stone', [0, 0.08, 0]);
    P.addCyl(g, 7.95, 8.04, 0.10, 16, 'WoodDark', [0, 0.05, 0]);

    // 2. 御道三级仪仗石阶（Z: 7.2 ~ 8.6）
    P.addBox(g, 3.8, 0.08, 0.7, 'Stone', [0, 0.04, 8.4]);
    P.addBox(g, 3.6, 0.10, 0.7, 'Stone', [0, 0.11, 7.8]);
    P.addBox(g, 3.4, 0.12, 0.7, 'Stone', [0, 0.18, 7.2]);
    P.addBox(g, 1.6, 0.02, 2.2, 'ClothRed', [0, 0.20, 7.7]);
    P.addBox(g, 1.4, 0.02, 0.7, 'ClothRed', [0, 0.13, 8.4]);
    for (const s of [-1, 1]) {
      P.addBox(g, 0.35, 0.45, 0.35, 'Stone', [s * 2.0, 0.22, 7.8]);
      P.addCyl(g, 0.12, 0.18, 0.12, 6, 'Bronze', [s * 2.0, 0.50, 7.8]);
    }

    // 3. 16 边主毡墙与三道金锦束腰环带
    const wallR = 7.35;
    const wallH = 2.65;
    P.addCyl(g, wallR + 0.08, wallR + 0.12, 0.24, 16, 'CanvasTrim', [0, 0.12, 0]);
    P.addCyl(g, wallR, wallR + 0.04, wallH, 16, 'FeltRoyal', [0, wallH / 2, 0]);

    // 下带（y: 0.82）+ 鎏金圆饰扣
    P.addCyl(g, wallR + 0.05, wallR + 0.05, 0.14, 16, 'ClothRed', [0, 0.82, 0]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const cz = Math.cos(a);
      if (cz > 0.85) continue; // 避开门洞
      const sx = Math.sin(a);
      P.addCyl(g, 0.08, 0.08, 0.04, 6, 'Gold', [sx * (wallR + 0.06), 0.82, cz * (wallR + 0.06)], [Math.PI / 2, 0, -a]);
    }

    // 中带（y: 1.62）双重金边刺绣带
    P.addCyl(g, wallR + 0.06, wallR + 0.06, 0.22, 16, 'ClothRed', [0, 1.62, 0]);
    P.addCyl(g, wallR + 0.07, wallR + 0.07, 0.05, 16, 'Gold', [0, 1.70, 0]);
    P.addCyl(g, wallR + 0.07, wallR + 0.07, 0.05, 16, 'Gold', [0, 1.54, 0]);

    // 上带（y: 2.38）
    P.addCyl(g, wallR + 0.05, wallR + 0.05, 0.12, 16, 'ClothRed', [0, 2.38, 0]);

    // 7 根外圈原木加固立柱（配青铜靴与箍）
    for (let k = 1; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const cz = Math.cos(a);
      if (cz > 0.88) continue;
      const sx = Math.sin(a);
      const px = sx * (wallR + 0.04);
      const pz = cz * (wallR + 0.04);
      P.addCyl(g, 0.09, 0.11, wallH, 6, 'WoodDark', [px, wallH / 2, pz]);
      P.addCyl(g, 0.14, 0.12, 0.16, 6, 'Bronze', [px, wallH - 0.06, pz]);
      P.addCyl(g, 0.13, 0.15, 0.16, 6, 'Bronze', [px, 0.10, pz]);
    }

    // 4. 重檐出檐与 16 边飞檐垂幔（挂流苏金珠）
    const eaveR = 7.75;
    const eaveY = wallH + 0.08;
    P.addCyl(g, eaveR + 0.05, eaveR + 0.05, 0.16, 16, 'WoodDark', [0, eaveY, 0]);
    P.addCyl(g, eaveR + 0.07, eaveR + 0.07, 0.06, 16, 'Gold', [0, eaveY + 0.04, 0]);
    for (let i = 0; i < 16; i++) {
      const a1 = (i / 16) * Math.PI * 2;
      const a2 = ((i + 1) / 16) * Math.PI * 2;
      const amid = (a1 + a2) / 2;
      const cz = Math.cos(amid);
      if (cz > 0.85) continue;
      const cx = Math.sin(amid) * (eaveR - 0.02);
      const pz = Math.cos(amid) * (eaveR - 0.02);
      P.addBox(g, 1.45, 0.28, 0.04, 'ClothRed', [cx, eaveY - 0.16, pz], [0, amid, 0]);
      P.addBox(g, 1.45, 0.04, 0.05, 'Gold', [cx, eaveY - 0.28, pz], [0, amid, 0]);
      P.addSphere(g, 0.045, 5, 'Gold', [cx, eaveY - 0.33, pz]);
    }

    // 5. 穹顶与朱红金锦云肩顶毡（Urkh）及索网
    const roofH = 4.3;
    P.addCone(g, eaveR, roofH, 16, 'FeltRoyal', [0, eaveY + roofH / 2, 0]);
    const capeH = 2.1;
    const capeR = 4.2;
    const capeY = eaveY + roofH - capeH / 2;
    P.addCone(g, capeR, capeH, 16, 'ClothRed', [0, capeY, 0]);
    P.addCyl(g, capeR + 0.03, capeR + 0.03, 0.08, 16, 'Gold', [0, eaveY + roofH - capeH, 0]);

    const toonoR = 1.35;
    const toonoY = eaveY + roofH - 0.15;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const pTop = [Math.sin(a) * toonoR, toonoY, Math.cos(a) * toonoR];
      const pBot = [Math.sin(a) * (eaveR - 0.05), eaveY - 0.05, Math.cos(a) * (eaveR - 0.05)];
      P.addCylBetween(g, pTop, pBot, 0.022, 0.022, 4, 'Rope');
    }
    for (let i = 0; i < 8; i++) {
      const a1 = (i / 8) * Math.PI * 2;
      const a2 = ((i + 1) / 8) * Math.PI * 2;
      const midY = eaveY + roofH * 0.42;
      const midR = eaveR * 0.58;
      const pMid1 = [Math.sin(a1) * midR, midY, Math.cos(a1) * midR];
      const pMid2 = [Math.sin(a2) * midR, midY, Math.cos(a2) * midR];
      P.addCylBetween(g, pMid1, pMid2, 0.018, 0.018, 4, 'Leather');
    }

    // 6. 宏伟金日宝顶天窗（Toono）木轮与苏鲁锭神
    // 6.1 底层原木天窗大轮（y: toonoY ~
    P.addCyl(g, 1.48, 1.54, 0.16, 16, 'WoodDark', [0, toonoY + 0.08, 0]);
    P.addCyl(g, 1.20, 1.20, 0.08, 16, 'Charcoal', [0, toonoY + 0.10, 0]);

    // 6.2 鎏金天窗阶梯轮辋盘（y: toonoY +
    P.addCyl(g, 1.38, 1.44, 0.08, 16, 'Gold', [0, toonoY + 0.20, 0]);

    // 6.3 金顶斜折边底盘（y: toonoY + 0
    P.addCyl(g, 1.15, 1.32, 0.12, 16, 'Gold', [0, toonoY + 0.30, 0]);

    // 6.4 汗王金顶主穹体（y: toonoY + 0
    P.addCyl(g, 0.85, 1.15, 0.30, 16, 'Gold', [0, toonoY + 0.51, 0]);
    P.addCyl(g, 0.48, 0.85, 0.26, 16, 'Gold', [0, toonoY + 0.79, 0]);

    // 6.5 顶冠神矛基座与苏鲁锭神矛（y: toono
    const spireBaseY = toonoY + 0.92;
    P.addCyl(g, 0.38, 0.50, 0.20, 12, 'Bronze', [0, spireBaseY + 0.10, 0]);
    P.addCyl(g, 0.42, 0.28, 0.32, 10, 'HorseHair', [0, spireBaseY + 0.36, 0]);
    P.addCyl(g, 0.24, 0.38, 0.18, 8, 'ClothWhite', [0, spireBaseY + 0.61, 0]);
    P.addCyl(g, 0.14, 0.18, 0.40, 6, 'Bronze', [0, spireBaseY + 0.90, 0]);
    P.addCone(g, 0.16, 0.90, 6, 'Gold', [0, spireBaseY + 1.55, 0]);
    for (const s of [-1, 1]) {
      P.addCyl(g, 0.035, 0.035, 0.40, 4, 'Gold', [s * 0.20, spireBaseY + 1.18, 0], [0, 0, s * 0.45]);
      P.addCone(g, 0.07, 0.42, 5, 'Gold', [s * 0.32, spireBaseY + 1.44, 0], [0, 0, s * 0.2]);
    }
    P.addSphere(g, 0.12, 8, 'Gold', [0, spireBaseY + 2.03, 0]);

    // 7. 前出式仪仗雕花金门楼与门斗
    const doorZ = 7.35;
    for (const s of [-1, 1]) {
      const px = s * 1.45;
      P.addBox(g, 0.28, wallH + 0.25, 0.28, 'WoodDark', [px, (wallH + 0.25) / 2, doorZ]);
      P.addBox(g, 0.36, 0.35, 0.36, 'Bronze', [px, 0.18, doorZ]);
      P.addBox(g, 0.36, 0.25, 0.36, 'Gold', [px, wallH + 0.05, doorZ]);
      P.addCyl(g, 0.08, 0.08, 0.03, 6, 'Bronze', [px, 1.4, doorZ + 0.15], [Math.PI / 2, 0, 0]);
    }
    P.addBox(g, 3.25, 0.32, 0.32, 'WoodDark', [0, wallH + 0.10, doorZ]);
    P.addBox(g, 2.90, 0.12, 0.35, 'Gold', [0, wallH + 0.10, doorZ + 0.02]);
    P.addCyl(g, 0.36, 0.36, 0.08, 12, 'Gold', [0, wallH + 0.32, doorZ + 0.12], [Math.PI / 2, 0, 0]);
    P.addSphere(g, 0.15, 8, 'Bronze', [0, wallH + 0.32, doorZ + 0.17]);

    const canopyZ = doorZ + 0.35;
    const canopyY = wallH + 0.35;
    P.addBox(g, 3.4, 0.10, 0.85, 'WoodDark', [0, canopyY, canopyZ - 0.15], [0.15, 0, 0]);
    P.addBox(g, 3.45, 0.06, 0.90, 'ClothRed', [0, canopyY + 0.06, canopyZ - 0.15], [0.15, 0, 0]);
    P.addBox(g, 3.50, 0.08, 0.08, 'Gold', [0, canopyY + 0.02, canopyZ + 0.25]);
    for (const s of [-1, 1]) {
      P.addCyl(g, 0.015, 0.015, 0.35, 4, 'Rope', [s * 1.65, canopyY - 0.16, canopyZ + 0.22]);
      P.addCone(g, 0.06, 0.25, 5, 'HorseHair', [s * 1.65, canopyY - 0.42, canopyZ + 0.22]);
    }

    P.addBox(g, 2.60, 2.40, 0.12, 'WoodDark', [0, 1.20, doorZ - 0.12]);
    P.addBox(g, 2.36, 2.32, 0.06, 'FeltDark', [0, 1.16, doorZ - 0.16]);
    P.addBox(g, 2.70, 0.12, 0.28, 'Bronze', [0, 0.22, doorZ]);

    // 内嵌朱红金锦大门（单体模型饱满完整，门单元也可接管
    for (const s of [-1, 1]) {
      const dw = 1.12;
      const dx = s * (dw / 2 + 0.02);
      P.addBox(g, dw, 2.22, 0.08, 'FeltRoyal', [dx, 1.26, doorZ - 0.04]);
      P.addBox(g, dw - 0.08, 0.16, 0.09, 'ClothRed', [dx, 2.10, doorZ - 0.03]);
      P.addBox(g, dw - 0.08, 0.16, 0.09, 'ClothRed', [dx, 0.42, doorZ - 0.03]);
      P.addBox(g, dw - 0.12, 0.06, 0.10, 'Gold', [dx, 2.10, doorZ - 0.02]);
      P.addBox(g, dw - 0.12, 0.06, 0.10, 'Gold', [dx, 0.42, doorZ - 0.02]);
      P.addCyl(g, 0.10, 0.10, 0.04, 8, 'Bronze', [s * 0.28, 1.25, doorZ + 0.02], [Math.PI / 2, 0, 0]);
      P.addCyl(g, 0.07, 0.07, 0.03, 8, 'Gold', [s * 0.28, 1.16, doorZ + 0.03], [Math.PI / 2, 0, 0]);
    }
    P.addSocket(g, 'socket_door', [0, 0, doorZ + 0.08]);

    // 8. 四角重型苏鲁锭大旗架与旗帜挂载点
    const khanPoles = [
      { name: 'socket_flag_mount_nw', dx: -6.6, dz: -6.6 },
      { name: 'socket_flag_mount_ne', dx: 6.6, dz: -6.6 },
      { name: 'socket_flag_mount_sw', dx: -6.6, dz: 6.6 },
      { name: 'socket_flag_mount_se', dx: 6.6, dz: 6.6 },
    ];
    for (const p of khanPoles) {
      P.addBox(g, 1.4, 0.14, 0.22, 'WoodDark', [p.dx, 0.07, p.dz]);
      P.addBox(g, 0.22, 0.14, 1.4, 'WoodDark', [p.dx, 0.07, p.dz]);
      P.addCyl(g, 0.32, 0.36, 0.32, 8, 'Stone', [p.dx, 0.20, p.dz]);
      P.addCyl(g, 0.12, 0.16, 3.6, 6, 'WoodDark', [p.dx, 1.8, p.dz]);
      P.addCyl(g, 0.18, 0.18, 0.14, 6, 'Bronze', [p.dx, 3.6, p.dz]);
      P.addCyl(g, 0.09, 0.12, 3.2, 6, 'WoodPole', [p.dx, 5.0, p.dz]);
      for (const [ox, oz] of [[-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]]) {
        P.addCylBetween(g, [p.dx + ox, 0.06, p.dz + oz], [p.dx, 2.6, p.dz], 0.014, 0.014, 3, 'Rope');
      }
      P.addCyl(g, 0.18, 0.18, 0.10, 6, 'Bronze', [p.dx, 6.38, p.dz]);
      P.addSocket(g, p.name, [p.dx, 6.38, p.dz]);
      P.addCyl(g, 0.32, 0.22, 0.45, 6, 'Bronze', [p.dx, 6.65, p.dz]);
      P.addCyl(g, 0.28, 0.18, 0.24, 6, 'HorseHair', [p.dx, 6.90, p.dz]);
      P.addCone(g, 0.18, 0.65, 6, 'Gold', [p.dx, 7.35, p.dz]);
    }

    // 9. 门前两侧青铜三足大火鼎
    for (const s of [-1, 1]) {
      const fx = s * 4.6;
      const fz = 6.4;
      P.addCyl(g, 0.95, 1.05, 0.16, 8, 'Stone', [fx, 0.08, fz]);
      for (let b = 0; b < 3; b++) {
        const ba = (b / 3) * Math.PI * 2;
        P.addCyl(g, 0.08, 0.11, 0.55, 5, 'Bronze', [fx + Math.sin(ba) * 0.48, 0.35, fz + Math.cos(ba) * 0.48], [0.25 * Math.cos(ba), 0, -0.25 * Math.sin(ba)]);
      }
      P.addCyl(g, 0.72, 0.55, 0.42, 8, 'Bronze', [fx, 0.65, fz]);
      P.addCyl(g, 0.80, 0.72, 0.10, 8, 'Bronze', [fx, 0.86, fz]);
      for (const es of [-1, 1]) {
        P.addBox(g, 0.08, 0.26, 0.14, 'Bronze', [fx + es * 0.78, 0.92, fz]);
      }
      P.addCyl(g, 0.68, 0.68, 0.08, 8, 'Charcoal', [fx, 0.84, fz]);
      // 火焰挂载点（去除静态火苗，供挂载动态火焰粒子或火焰
      const fireSocket = s === -1 ? 'socket_fire_left' : 'socket_fire_right';
      P.addSocket(g, fireSocket, [fx, 0.92, fz]);
    }

    // 10. 左右仪仗战鼓与兵器架
    P.addBox(g, 0.10, 1.4, 0.10, 'WoodDark', [-2.8, 0.7, 7.4], [0.35, 0, 0.25]);
    P.addBox(g, 0.10, 1.4, 0.10, 'WoodDark', [-2.8, 0.7, 7.4], [-0.35, 0, -0.25]);
    P.addBox(g, 0.10, 1.4, 0.10, 'WoodDark', [-2.3, 0.7, 7.4], [0.35, 0, 0.25]);
    P.addBox(g, 0.10, 1.4, 0.10, 'WoodDark', [-2.3, 0.7, 7.4], [-0.35, 0, -0.25]);
    P.addCyl(g, 0.58, 0.58, 0.55, 10, 'WoodDark', [-2.55, 0.95, 7.4], [0, 0, Math.PI / 2]);
    P.addCyl(g, 0.54, 0.54, 0.59, 10, 'Skin', [-2.55, 0.95, 7.4], [0, 0, Math.PI / 2]);
    P.addCyl(g, 0.60, 0.60, 0.06, 10, 'Bronze', [-2.55, 0.95, 7.4], [0, 0, Math.PI / 2]);

    P.addBox(g, 0.10, 1.6, 0.10, 'WoodDark', [2.4, 0.8, 7.4]);
    P.addBox(g, 0.10, 1.6, 0.10, 'WoodDark', [3.1, 0.8, 7.4]);
    P.addBox(g, 1.0, 0.08, 0.10, 'WoodDark', [2.75, 1.45, 7.4]);
    P.addBox(g, 1.0, 0.08, 0.10, 'WoodDark', [2.75, 0.45, 7.4]);
    for (let sp = 0; sp < 3; sp++) {
      const sx = 2.55 + sp * 0.22;
      P.addCyl(g, 0.025, 0.025, 2.8, 4, 'WoodPole', [sx, 1.4, 7.4], [0.2, 0, 0]);
      P.addCone(g, 0.06, 0.35, 5, 'Gold', [sx, 2.7, 7.15], [0.2, 0, 0]);
    }

    return g;
  }

  if (kind === 'tent_1002_room_2_warrior') {
    // 勇士中军大帐 (Warrior Vanguard
    // 细节全方位重构：
    // 重原木围边加固地台与碎石阶梯
    // 16 边深色厚毡墙身（FeltDark），粗犷锻铁
    // 8 根粗大去皮原木支撑桩柱（带铁抱箍）
    // 披挂黑马鬃斗篷（HorseHair）与 16 道张
    // 霸气黑鹰战盔顶冠（IronMetal 鹰喙盔檐、折
    // 堡垒式重木门楼：圆木立柱、兽首护板、尖顶披屋、内嵌
    // 门前重木拒马防线（双排斜向穿插削尖木桩）
    // 左右并列黑铁四脚烽火鼎与列阵战盾、铁矛
    P.addCyl(g, 7.85, 7.95, 0.16, 16, 'WoodDark', [0, 0.08, 0]);
    P.addBox(g, 3.6, 0.10, 0.8, 'Stone', [0, 0.05, 8.1]);
    P.addBox(g, 3.2, 0.12, 0.8, 'WoodDark', [0, 0.15, 7.4]);

    const wallR = 7.35;
    const wallH = 2.55;
    P.addCyl(g, wallR + 0.08, wallR + 0.12, 0.24, 16, 'CanvasTrim', [0, 0.12, 0]);
    P.addCyl(g, wallR, wallR + 0.04, wallH, 16, 'FeltDark', [0, wallH / 2, 0]);

    P.addCyl(g, wallR + 0.05, wallR + 0.05, 0.16, 16, 'IronMetal', [0, 0.80, 0]);
    P.addCyl(g, wallR + 0.06, wallR + 0.06, 0.22, 16, 'Leather', [0, 1.58, 0]);
    P.addCyl(g, wallR + 0.05, wallR + 0.05, 0.12, 16, 'IronMetal', [0, 2.32, 0]);

    for (let k = 1; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const cz = Math.cos(a);
      if (cz > 0.88) continue;
      const sx = Math.sin(a);
      const px = sx * (wallR + 0.04);
      const pz = cz * (wallR + 0.04);
      P.addCyl(g, 0.11, 0.13, wallH, 6, 'WoodPole', [px, wallH / 2, pz]);
      P.addCyl(g, 0.15, 0.15, 0.14, 6, 'IronMetal', [px, wallH - 0.06, pz]);
    }

    const eaveR = 7.75;
    const eaveY = wallH + 0.08;
    P.addCyl(g, eaveR + 0.04, eaveR + 0.04, 0.16, 16, 'WoodDark', [0, eaveY, 0]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
      if (Math.cos(a) > 0.85) continue;
      const cx = Math.sin(a) * eaveR;
      const cz = Math.cos(a) * eaveR;
      P.addCone(g, 0.40, 0.50, 3, 'CanvasDark', [cx, eaveY - 0.25, cz], [Math.PI, 0, a]);
    }

    const roofH = 4.0;
    P.addCone(g, eaveR, roofH, 16, 'FeltDark', [0, eaveY + roofH / 2, 0]);
    P.addCone(g, 4.4, 2.2, 16, 'HorseHair', [0, eaveY + roofH - 1.1, 0]);

    const toonoY = eaveY + roofH - 0.15;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const pTop = [Math.sin(a) * 1.35, toonoY, Math.cos(a) * 1.35];
      const pBot = [Math.sin(a) * (eaveR - 0.05), eaveY - 0.05, Math.cos(a) * (eaveR - 0.05)];
      P.addCylBetween(g, pTop, pBot, 0.022, 0.022, 4, 'Rope');
    }

    // 黑鹰战盔顶冠（分层阶梯无重叠结构）
    P.addCyl(g, 1.35, 1.45, 0.22, 12, 'IronMetal', [0, toonoY + 0.11, 0]);
    P.addCyl(g, 0.95, 1.28, 0.36, 12, 'IronMetal', [0, toonoY + 0.40, 0]);
    P.addCyl(g, 0.45, 0.95, 0.32, 10, 'IronMetal', [0, toonoY + 0.74, 0]);
    P.addCone(g, 0.42, 0.60, 6, 'IronMetal', [0, toonoY + 0.45, 1.05], [-0.45, 0, 0]);
    for (const s of [-1, 1]) {
      P.addBox(g, 0.18, 0.55, 0.35, 'IronMetal', [s * 1.10, toonoY + 0.30, 0.1], [0, 0, s * 0.2]);
      P.addCyl(g, 0.10, 0.05, 0.75, 5, 'HorseHair', [s * 0.70, toonoY + 1.15, -0.3], [0.35, 0, s * 0.4]);
    }
    P.addCyl(g, 0.15, 0.22, 0.55, 6, 'IronMetal', [0, toonoY + 1.18, 0]);
    P.addCone(g, 0.14, 0.90, 5, 'IronMetal', [0, toonoY + 1.90, 0]);

    // 重木防守门楼与革甲大门
    const doorZ = 7.35;
    for (const s of [-1, 1]) {
      const px = s * 1.45;
      P.addBox(g, 0.30, wallH + 0.35, 0.30, 'WoodDark', [px, (wallH + 0.35) / 2, doorZ]);
      P.addBox(g, 0.38, 0.35, 0.38, 'IronMetal', [px, 0.18, doorZ]);
      P.addBox(g, 0.38, 0.35, 0.38, 'IronMetal', [px, wallH + 0.10, doorZ]);
      P.addCyl(g, 0.035, 0.035, 4.2, 5, 'WoodPole', [px, 2.1, doorZ + 0.2], [0, 0, s * 0.12]);
      P.addCone(g, 0.08, 0.45, 5, 'IronMetal', [px + s * 0.25, 4.25, doorZ + 0.2], [0, 0, s * 0.12]);
    }
    P.addBox(g, 3.3, 0.35, 0.35, 'WoodDark', [0, wallH + 0.12, doorZ]);
    P.addBox(g, 3.0, 0.14, 0.38, 'IronMetal', [0, wallH + 0.12, doorZ + 0.02]);

    P.addGable(g, 3.4, 0.85, 1.2, 'WoodDark', [0, wallH + 0.30, doorZ + 0.25]);
    P.addBox(g, 2.6, 2.4, 0.12, 'WoodDark', [0, 1.20, doorZ - 0.12]);
    P.addBox(g, 2.36, 2.32, 0.06, 'FeltDark', [0, 1.16, doorZ - 0.16]);
    P.addBox(g, 2.70, 0.14, 0.30, 'IronMetal', [0, 0.22, doorZ]);

    for (const s of [-1, 1]) {
      const dw = 1.12;
      const dx = s * (dw / 2 + 0.02);
      P.addBox(g, dw, 2.22, 0.08, 'Leather', [dx, 1.26, doorZ - 0.04]);
      P.addBox(g, dw - 0.06, 0.12, 0.10, 'IronMetal', [dx, 1.95, doorZ - 0.03]);
      P.addBox(g, dw - 0.06, 0.12, 0.10, 'IronMetal', [dx, 1.25, doorZ - 0.03]);
      P.addBox(g, dw - 0.06, 0.12, 0.10, 'IronMetal', [dx, 0.55, doorZ - 0.03]);
      P.addCyl(g, 0.08, 0.08, 0.04, 6, 'IronMetal', [s * 0.28, 1.25, doorZ + 0.02], [Math.PI / 2, 0, 0]);
    }
    P.addSocket(g, 'socket_door', [0, 0, doorZ + 0.08]);

    // 左右门前防守拒马桩
    for (const s of [-1, 1]) {
      const jx = s * 4.4;
      const jz = 6.4;
      P.addCyl(g, 0.14, 0.16, 2.4, 6, 'WoodDark', [jx, 0.7, jz], [0, 0, Math.PI / 2]);
      for (let st = 0; st < 3; st++) {
        const ox = (st - 1) * 0.7;
        P.addCyl(g, 0.06, 0.06, 2.2, 5, 'WoodPole', [jx + ox, 0.7, jz], [0.65, 0, 0]);
        P.addCyl(g, 0.06, 0.06, 2.2, 5, 'WoodPole', [jx + ox, 0.7, jz], [-0.65, 0, 0]);
      }
    }

    // 左右门前列置铁甲烽火鼎（移至门旁，设火焰挂载点，不
    for (const s of [-1, 1]) {
      const fx = s * 2.6;
      const fz = 7.6;
      P.addCyl(g, 0.65, 0.75, 0.12, 8, 'Stone', [fx, 0.06, fz]);
      P.addCyl(g, 0.55, 0.40, 0.42, 8, 'IronMetal', [fx, 0.27, fz]);
      P.addCyl(g, 0.50, 0.50, 0.06, 8, 'Charcoal', [fx, 0.46, fz]);
      const socketName = s === -1 ? 'socket_fire_left' : 'socket_fire_right';
      P.addSocket(g, socketName, [fx, 0.54, fz]);
    }

    return g;
  }

  // 萨满神圣大帐 (Sacred Shamanic P
  // 细节全方位重构：
  // 神圣卵石环绕台基与白桦木地表
  // 16 边洁白羊毛毡墙身（FeltWhite），蓝白
  // 洁白穹顶与顶覆苍天祈福肩毯
  // 贯穿天窗的通天神木圣柱（Solongo）：穿透顶圈
  // 白桦门楼：横绑雄奇白角牛头神骨、双开白毡绣金太阳曼
  // 正前方十方圣石圈（围绕常燃萨满圣火）
  // 门左侧立萨满祈天神鼓台（大皮鼓与骨鼓槌），右侧立牛
  P.addCyl(g, 7.85, 7.95, 0.16, 16, 'Stone', [0, 0.08, 0]);
  P.addBox(g, 3.6, 0.10, 0.8, 'Stone', [0, 0.05, 8.1]);
  P.addBox(g, 3.2, 0.12, 0.8, 'WoodPole', [0, 0.15, 7.4]);

  const wallR = 7.35;
  const wallH = 2.65;
  P.addCyl(g, wallR + 0.08, wallR + 0.12, 0.24, 16, 'CanvasTrim', [0, 0.12, 0]);
  P.addCyl(g, wallR, wallR + 0.04, wallH, 16, 'FeltWhite', [0, wallH / 2, 0]);

  P.addCyl(g, wallR + 0.05, wallR + 0.05, 0.14, 16, 'ClothBlue', [0, 0.82, 0]);
  P.addCyl(g, wallR + 0.06, wallR + 0.06, 0.18, 16, 'ClothWhite', [0, 1.62, 0]);
  P.addCyl(g, wallR + 0.07, wallR + 0.07, 0.04, 16, 'ClothBlue', [0, 1.62, 0]);
  P.addCyl(g, wallR + 0.05, wallR + 0.05, 0.12, 16, 'ClothBlue', [0, 2.38, 0]);

  for (let k = 1; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const cz = Math.cos(a);
    if (cz > 0.88) continue;
    const sx = Math.sin(a);
    const px = sx * (wallR + 0.04);
    const pz = cz * (wallR + 0.04);
    P.addCyl(g, 0.09, 0.11, wallH, 6, 'WoodPole', [px, wallH / 2, pz]);
    P.addCyl(g, 0.13, 0.13, 0.14, 6, 'ClothBlue', [px, wallH - 0.06, pz]);
  }

  const eaveR = 7.75;
  const eaveY = wallH + 0.08;
  P.addCyl(g, eaveR + 0.05, eaveR + 0.05, 0.16, 16, 'WoodDark', [0, eaveY, 0]);
  for (let i = 0; i < 16; i++) {
    const a1 = (i / 16) * Math.PI * 2;
    const a2 = ((i + 1) / 16) * Math.PI * 2;
    const amid = (a1 + a2) / 2;
    const cz = Math.cos(amid);
    if (cz > 0.85) continue;
    const cx = Math.sin(amid) * (eaveR - 0.02);
    const pz = Math.cos(amid) * (eaveR - 0.02);
    const mat = (i % 2 === 0) ? 'ClothBlue' : 'ClothWhite';
    P.addBox(g, 1.45, 0.28, 0.04, mat, [cx, eaveY - 0.16, pz], [0, amid, 0]);
  }

  const roofH = 4.3;
  P.addCone(g, eaveR, roofH, 16, 'FeltWhite', [0, eaveY + roofH / 2, 0]);
  P.addCone(g, 4.2, 2.1, 16, 'ClothBlue', [0, eaveY + roofH - 1.05, 0]);

  // 通天圣木神柱
  P.addCyl(g, 0.25, 0.32, 11.2, 8, 'WoodDark', [0, 5.3, 0]);
  const poleTopY = 10.0;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const mat = (i % 2 === 0) ? 'ClothWhite' : 'ClothBlue';
    P.addBox(g, 0.06, 1.4, 0.06, mat, [Math.cos(a) * 0.45, poleTopY - 0.5, Math.sin(a) * 0.45], [0.25 * Math.sin(a), a, -0.25 * Math.cos(a)]);
  }
  P.addCyl(g, 0.38, 0.22, 0.45, 8, 'ClothWhite', [0, poleTopY + 0.2, 0]);
  P.addCyl(g, 0.65, 0.65, 0.08, 12, 'Gold', [0, poleTopY + 0.6, 0]);
  P.addSphere(g, 0.22, 8, 'Bronze', [0, poleTopY + 0.9, 0]);

  // 白桦门楼与牛头神骨
  const doorZ = 7.35;
  for (const s of [-1, 1]) {
    const px = s * 1.45;
    P.addBox(g, 0.28, wallH + 0.25, 0.28, 'WoodPole', [px, (wallH + 0.25) / 2, doorZ]);
    P.addBox(g, 0.36, 0.30, 0.36, 'ClothBlue', [px, 0.15, doorZ]);
    P.addBox(g, 0.36, 0.20, 0.36, 'ClothBlue', [px, wallH + 0.05, doorZ]);
  }
  P.addBox(g, 3.25, 0.32, 0.32, 'WoodPole', [0, wallH + 0.10, doorZ]);
  P.addBox(g, 3.4, 0.10, 0.85, 'WoodDark', [0, wallH + 0.35, doorZ + 0.2], [0.15, 0, 0]);
  P.addBox(g, 3.45, 0.06, 0.90, 'ClothWhite', [0, wallH + 0.41, doorZ + 0.2], [0.15, 0, 0]);

  P.addBox(g, 0.55, 0.42, 0.28, 'Bone', [0, wallH + 0.38, doorZ + 0.25]);
  for (const s of [-1, 1]) {
    P.addCone(g, 0.10, 0.55, 5, 'Bone', [s * 0.42, wallH + 0.62, doorZ + 0.25], [0, 0, s * 0.6]);
    P.addCyl(g, 0.015, 0.015, 0.35, 4, 'Rope', [s * 1.6, wallH + 0.15, doorZ + 0.2]);
    P.addCyl(g, 0.04, 0.025, 0.22, 5, 'Bone', [s * 1.6, wallH - 0.05, doorZ + 0.2]);
  }

  P.addBox(g, 2.60, 2.40, 0.12, 'WoodPole', [0, 1.20, doorZ - 0.12]);
  P.addBox(g, 2.36, 2.32, 0.06, 'FeltDark', [0, 1.16, doorZ - 0.16]);
  P.addBox(g, 2.70, 0.12, 0.28, 'WoodDark', [0, 0.22, doorZ]);

  for (const s of [-1, 1]) {
    const dw = 1.12;
    const dx = s * (dw / 2 + 0.02);
    P.addBox(g, dw, 2.22, 0.08, 'FeltWhite', [dx, 1.26, doorZ - 0.04]);
    P.addBox(g, dw - 0.08, 0.16, 0.09, 'ClothBlue', [dx, 2.10, doorZ - 0.03]);
    P.addBox(g, dw - 0.08, 0.16, 0.09, 'ClothBlue', [dx, 0.42, doorZ - 0.03]);
    P.addCyl(g, 0.24, 0.24, 0.02, 10, 'ClothBlue', [s * 0.50, 1.26, doorZ + 0.01], [Math.PI / 2, 0, 0]);
  }
  P.addSocket(g, 'socket_door', [0, 0, doorZ + 0.08]);

  // 门侧十方圣火石圈（移至门旁，设火焰挂载点，不挡正门
  const altarX = 3.4;
  const altarZ = 6.4;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    P.addBox(g, 0.35, 0.50, 0.30, 'Stone', [altarX + Math.cos(a) * 1.3, 0.25, altarZ + Math.sin(a) * 1.3], [0, a, 0.1]);
  }
  P.addCyl(g, 0.85, 0.85, 0.08, 8, 'Charcoal', [altarX, 0.10, altarZ]);
  P.addSocket(g, 'socket_fire', [altarX, 0.25, altarZ]);

  // 左右圣鼓与神柱（移至西侧与门角，保持中央仪仗通途宽
  P.addCyl(g, 0.42, 0.44, 0.85, 12, 'Leather', [-2.6, 0.42, 7.4]);
  P.addCyl(g, 0.38, 0.38, 0.08, 12, 'Skin', [-2.6, 0.88, 7.4]);

  P.addCyl(g, 0.16, 0.18, 3.2, 6, 'WoodDark', [-3.6, 1.6, 7.0]);
  P.addBox(g, 0.7, 0.52, 0.35, 'Bone', [-3.6, 3.3, 7.0]);
  for (const s of [-1, 1]) {
    P.addCone(g, 0.13, 0.50, 5, 'Bone', [-3.6 + s * 0.42, 3.55, 7.0], [0, 0, s * 0.55]);
  }

  return g;
}

// 四、10 种院单位（无围栏，柱脚深扎地下）
const YARDS = {
  tent_1002_yard_1_campfire: { nameZh: '篝火', build: () => propCampfire(P, { spit: true, stones: 9 }), desc: '草原卵石圈篝火木炭柴堆与烤肉架、原木坐桩（设火焰挂载点 socket_fire，无静态火苗），无围栏，柱脚深扎地下' },
  tent_1002_yard_1_campfire_pot: { nameZh: '带锅的篝火', build: () => propCampfire(P, { withPot: true, stones: 9 }), desc: '石圈篝火木炭悬吊铜锅与三脚架（设火焰挂载点 socket_fire，无静态火苗），无围栏，柱脚深扎地下' },
  tent_1002_yard_1_weapon_rack: { nameZh: '兵器架', build: () => propWeaponRack(P, { weapons: 5 }), desc: '木架横列弯刀与短兵，无围栏，立柱深扎地下' },
  tent_1002_yard_1_spear_rack: { nameZh: '长兵器架', build: () => propWeaponRack(P, { weapons: 4, polearm: true, width: 3.1 }), desc: '高架斜倚长矛与套马杆，无围栏，立柱深扎地下' },
  tent_1002_yard_1_shield_rack: { nameZh: '盾牌架', build: () => propShieldRack(P, { shields: 4, width: 3.1, shieldMat: 'Leather' }), desc: '横架并列四面皮蒙圆盾，无围栏，立柱深扎地下' },
  tent_1002_yard_1_hitch_post: { nameZh: '马栓', build: () => propHitchPost(P, { span: 3.2 }), desc: '双柱长绳马栓与饮水木槽、陶罐，无围栏，立柱深扎地下' },
  tent_1002_yard_1_grain_cart: { nameZh: '装着粮食的小车', build: () => propCart(P, { content: 'grain', length: 2.8 }), desc: '双辕大轮粮车，车斗码放粮袋，车轮与车辕深扎地下' },
  tent_1002_yard_1_workbench: { nameZh: '工具台', build: () => propWorkbench(P, { width: 2.6, depth: 1.4 }), desc: '厚木工具台配铁砧、皮条与磨石，无围栏，台腿深扎地下' },
  tent_1002_yard_1_livestock_pen: { nameZh: '牲畜圈', build: () => propLivestockPen(P, { half: 2.8 }), desc: '低矮木栅牲畜圈配草料与木槽（仅环境，无动物），柱脚深扎地下' },
  tent_1002_yard_1_broken_armory: { nameZh: '一堆损坏的兵器盾牌盔甲', build: () => propBrokenArms(P, { spread: 2.6, shieldMat: 'Leather' }), desc: '折断长矛、卷刃弯刀、开裂皮盾与凹陷铁盔堆积一地' },
};

// 五、主流程
// 五、模型注册表与主流程
export function createRegistry() {
  const registry = {};
  for (const [id, nameZh, desc, felt, door] of SMALL_TENTS) {
    const g = buildRoundTent(P, THREE, { name: id, felt });
    TENT_DECOR[id](g);
    registry[id] = { mesh: g, nameZh, type: 'room', size: [8, 8], desc, door };
  }
  const largeDefs = [
    ['tent_1002_room_2_khans', '汗王金顶大帐', 'tent_1002_door_2_royal', '十六边青石御道台基、重檐金锦云肩穹顶'],
    ['tent_1002_room_2_warrior', '勇士中军大帐', 'tent_1002_door_2_leather', '重原木地台、深色厚毡黑马鬃肩顶'],
    ['tent_1002_room_2_shaman', '萨满神圣大帐', 'tent_1002_door_2_royal', '门侧十方圣石圈常燃木炭祭坛'],
  ];
  for (const [id, nameZh, door, desc] of largeDefs) {
    const g = buildLargeTent(id);
    registry[id] = { mesh: g, nameZh, type: 'room_large', size: [16, 16], desc, door };
  }
  for (const [id, def] of Object.entries(YARDS)) {
    const g = def.build();
    g.name = id;
    registry[id] = { mesh: g, nameZh: def.nameZh, type: 'yard', size: [8, 8], desc: def.desc };
  }
  const doorDefs = [
    ['tent_1002_door_1_felt', '小帐毛毡帘门', () => buildDoorSmall('tent_1002_door_1_felt'), '双开毛毡帘门'],
    ['tent_1002_door_1_wood', '小帐雕花木门', () => buildDoorSmall('tent_1002_door_1_wood'), '双扇雕花木门'],
    ['tent_1002_door_2_royal', '大帐金锦双开门', () => buildDoorLarge('tent_1002_door_2_royal'), '金锦刺绣双开门'],
    ['tent_1002_door_2_leather', '大帐厚重革甲门', () => buildDoorLarge('tent_1002_door_2_leather'), '厚革甲门'],
  ];
  for (const [id, nameZh, fn, desc] of doorDefs) {
    const g = fn();
    registry[id] = { mesh: g, nameZh, type: 'door', size: [2.36, 2.4, 0.2], desc };
  }
  return registry;
}

async function main() {
  console.log('=== 开始生成 tent_1002 古代游牧帐篷 Low Poly 模型套件 ===\n');
  const shouldExportGlb = process.argv.includes('--export-glb');
  let glbDir = null;
  if (shouldExportGlb) {
    glbDir = await ensureDir(path.resolve(TENT_DIR, 'models/glb'));
  }
  const registry = createRegistry();
  const allMeshes = [];

  // 1. 8 小帐（各自声明专属小帐门）
  for (const [id, nameZh, desc, felt, door] of SMALL_TENTS) {
    const g = buildRoundTent(P, THREE, { name: id, felt });
    TENT_DECOR[id](g);
    registry[id] = { mesh: g, nameZh, type: 'room', size: [8, 8], desc, door, stats: computeMeshStats(THREE, g) };
    allMeshes.push([id, g, nameZh]);
  }

  // 2. 3 大帐（四格全屋时触发，各自声明专属大帐门
  const largeDefs = [
    ['tent_1002_room_2_khans', '汗王金顶大帐', 'tent_1002_door_2_royal', '十六边青石御道台基、重檐金锦云肩穹顶、9.8m 鎏金苏鲁锭三叉神矛金日天窗、仪仗金雕门楼配朱红兽首大门、四角苏鲁锭大旗架与两侧青铜三足火鼎（设火焰挂载点 socket_fire_left / socket_fire_right），占满 16x16'],
    ['tent_1002_room_2_warrior', '勇士中军大帐', 'tent_1002_door_2_leather', '重原木地台、深色厚毡黑马鬃肩顶、黑鹰铁盔顶冠、堡垒重木门楼配铁木革甲大门、双排拒马防线与门旁双侧黑铁烽火鼎（设火焰挂载点 socket_fire_left / socket_fire_right，不挡正门通途），占满 16x16'],
    ['tent_1002_room_2_shaman', '萨满神圣大帐', 'tent_1002_door_2_royal', '门侧十方圣石圈常燃木炭祭坛（设火焰挂载点 socket_fire，不挡正门通途）、洁白羊毛穹顶、10.2m 通天神木圣柱飘拂哈达经幡、白桦牛头骨神门与萨满神鼓神柱，占满 16x16'],
  ];
  const largeTents = {};
  for (const [id, nameZh, door, desc] of largeDefs) {
    const g = buildLargeTent(id);
    largeTents[id] = { mesh: g, nameZh, type: 'room_large', size: [16, 16], desc, door, stats: computeMeshStats(THREE, g) };
    allMeshes.push([id, g, nameZh]);
  }

  // 3. 10 院单位
  for (const [id, def] of Object.entries(YARDS)) {
    const g = def.build();
    g.name = id;
    registry[id] = { mesh: g, nameZh: def.nameZh, type: 'yard', size: [8, 8], desc: def.desc, stats: computeMeshStats(THREE, g) };
    allMeshes.push([id, g, def.nameZh]);
  }

  // 4. 4 种门单元
  const doorDefs = [
    ['tent_1002_door_1_felt', '小帐毛毡帘门', () => buildDoorSmall('tent_1002_door_1_felt'), '双开毛毡帘门配压绳与门框，挂小帐门洞'],
    ['tent_1002_door_1_wood', '小帐雕花木门', () => buildDoorSmall('tent_1002_door_1_wood'), '双扇雕花木门配铜环，挂小帐门洞'],
    ['tent_1002_door_2_royal', '大帐金锦双开门', () => buildDoorLarge('tent_1002_door_2_royal'), '金锦刺绣双开门配铜门环与金顶柱头，挂大帐门楼'],
    ['tent_1002_door_2_leather', '大帐厚重革甲门', () => buildDoorLarge('tent_1002_door_2_leather'), '厚革甲门配铁箍横带与门闩，挂大帐门楼'],
  ];
  const doorUnits = {};
  for (const [id, nameZh, fn, desc] of doorDefs) {
    const g = fn();
    doorUnits[id] = { mesh: g, nameZh, type: 'door', size: [2.36, 2.4, 0.2], desc, stats: computeMeshStats(THREE, g) };
    allMeshes.push([id, g, nameZh]);
  }

  console.log('--- 正在导出单体单元 ---');
  for (const [id, g, nameZh] of allMeshes) {
    await exportGlb(GLTFExporter, g, path.resolve(glbDir, `${id}.glb`));
    const def = registry[id] || largeTents[id] || doorUnits[id];
    console.log(`[OK] ${id.padEnd(28)} | ${nameZh.padEnd(12)} | 三角面 ${String(def.stats.triangles).padStart(5)} | 顶点 ${String(def.stats.vertices).padStart(5)}`);
  }

  // 5. 清单（含门单元与每个屋单元的专属门声明，不含
  const manifest = makeManifest({
    category: 'tent_1002',
    name: '古代游牧帐篷 Low Poly 组合模型套件 (tent_1002)',
          }, registry, Object.keys(YARDS), [], Object.keys(doorUnits));
  for (const [id, def] of Object.entries(largeTents)) {
    manifest.units[id] = {
      id, nameZh: def.nameZh, type: def.type, size: def.size, desc: def.desc,
      door: def.door, stats: def.stats, files: { glb: `models/glb/${id}.glb` },
    };
  }
  for (const [id, def] of Object.entries(doorUnits)) {
    manifest.units[id] = {
      id, nameZh: def.nameZh, type: def.type, size: def.size, desc: def.desc,
      stats: def.stats, files: { glb: `models/glb/${id}.glb` },
    };
  }
  const mp = await writeManifest(TENT_DIR, manifest);
  console.log(`\n[OK] 清单已生成: ${path.relative(TENT_DIR, mp)}`);
  console.log('\n=== tent_1002 导出完毕 ===\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('[ERROR]', err);
    process.exit(1);
  });
}
