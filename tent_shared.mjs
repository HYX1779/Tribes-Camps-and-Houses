import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// 一、Three.js 载入（复用工程内 node_
export async function loadThree(baseDir) {
  // GLTFExporter 在 Node 下需要 F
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
  const THREE_PATH = pathToFileURL(path.resolve(baseDir, 'node_modules/three/build/three.module.js')).href;
  const GLTF_EXP_PATH = pathToFileURL(path.resolve(baseDir, 'node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;
  const THREE = await import(THREE_PATH);
  const { GLTFExporter } = await import(GLTF_EXP_PATH);
  return { THREE, GLTFExporter };
}

// 二、通用色板
export const BASE_MAT_DEFS = {
  DirtClearing: { color: 0x4A3B2C, roughness: 0.98, metalness: 0.02, desc: '0.3m 深灰褐色垦平泥土地基' },
  DirtMud: { color: 0x3D2E20, roughness: 0.9, metalness: 0.05, desc: '踩踏泥泞土' },
  CanvasLight: { color: 0xD8C9A4, roughness: 0.95, metalness: 0.0, desc: '浅色军用帆布' },
  CanvasDark: { color: 0xA8946E, roughness: 0.95, metalness: 0.0, desc: '深色军用帆布' },
  CanvasTrim: { color: 0x7C4A3A, roughness: 0.92, metalness: 0.0, desc: '营帐镶边布' },
  Felt: { color: 0xBBA77E, roughness: 0.97, metalness: 0.0, desc: '毛毡帐布' },
  FeltDark: { color: 0x8E7A55, roughness: 0.97, metalness: 0.0, desc: '深色毛毡' },
  Fur: { color: 0x8A6B4A, roughness: 0.95, metalness: 0.0, desc: '兽皮毛毡' },
  WoodPole: { color: 0x8A6A45, roughness: 0.85, metalness: 0.05, desc: '帐杆/立柱原木' },
  WoodDark: { color: 0x5A4229, roughness: 0.88, metalness: 0.08, desc: '深色木构件' },
  Rope: { color: 0xC7B58C, roughness: 0.95, metalness: 0.0, desc: '麻绳/系索' },
  IronMetal: { color: 0x2E2E2E, roughness: 0.45, metalness: 0.55, desc: '铁件/兵器刃口' },
  Bronze: { color: 0x9C7A3C, roughness: 0.5, metalness: 0.5, desc: '青铜器/铜饰' },
  Gold: { color: 0xC9A227, roughness: 0.35, metalness: 0.7, desc: '金顶/金锦刺绣' },
  Stone: { color: 0x7E827A, roughness: 0.9, metalness: 0.05, desc: '青石' },
  Charcoal: { color: 0x2A2622, roughness: 0.95, metalness: 0.0, desc: '木炭余烬' },
  Fire: { color: 0xE2703A, roughness: 0.6, metalness: 0.0, desc: '明火' },
  Ration: { color: 0xB99A5E, roughness: 0.92, metalness: 0.0, desc: '粮袋/干粮' },
  Leather: { color: 0x7A5230, roughness: 0.85, metalness: 0.05, desc: '皮革' },
  ClothRed: { color: 0x9E3B2E, roughness: 0.9, metalness: 0.0, desc: '朱红军旗布' },
  ClothBlue: { color: 0x2F4A6E, roughness: 0.9, metalness: 0.0, desc: '青蓝营帐布' },
  ClothWhite: { color: 0xE8E2D2, roughness: 0.9, metalness: 0.0, desc: '白麻布/医幡' },
  Bone: { color: 0xE0D8C4, roughness: 0.8, metalness: 0.02, desc: '骨饰/兽骨' },
  Grass: { color: 0x5C8A3E, roughness: 0.9, metalness: 0.0, desc: '草束/植被' },
  HerbGreen: { color: 0x2F7A4D, roughness: 0.85, metalness: 0.0, desc: '草药' },
  ClayPot: { color: 0xA25838, roughness: 0.87, metalness: 0.05, desc: '陶罐' },
};

export function buildMaterials(THREE, extraDefs = {}) {
  const defs = { ...BASE_MAT_DEFS, ...extraDefs };
  const MATERIALS = {};
  for (const [name, def] of Object.entries(defs)) {
    const mat = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: def.roughness ?? 0.9,
      metalness: def.metalness ?? 0.05,
      flatShading: true,
    });
    mat.name = name;
    MATERIALS[name] = mat;
  }
  return { MATERIALS, MAT_DEFS: defs };
}

// 三、几何原语
export function makePrimitives(THREE, MATERIALS) {
  const place = (mesh, pos, rot) => {
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    return mesh;
  };
  const addBox = (group, w, h, d, matName, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MATERIALS[matName]);
    group.add(place(m, pos, rot));
    return m;
  };
  const addCyl = (group, rt, rb, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0], openEnded = false) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs, 1, openEnded), MATERIALS[matName]);
    group.add(place(m, pos, rot));
    return m;
  };
  const addRingCyl = (group, rInTop, rInBot, rOutTop, rOutBot, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const halfH = h / 2;
    const positions = [];
    const indices = [];
    const addQuad = (v0, v1, v2, v3) => {
      const baseIdx = positions.length / 3;
      positions.push(...v0, ...v1, ...v2, ...v3);
      indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
    };
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const inTop0 = [rInTop * c0, halfH, rInTop * s0];
      const inTop1 = [rInTop * c1, halfH, rInTop * s1];
      const outTop0 = [rOutTop * c0, halfH, rOutTop * s0];
      const outTop1 = [rOutTop * c1, halfH, rOutTop * s1];
      const inBot0 = [rInBot * c0, -halfH, rInBot * s0];
      const inBot1 = [rInBot * c1, -halfH, rInBot * s1];
      const outBot0 = [rOutBot * c0, -halfH, rOutBot * s0];
      const outBot1 = [rOutBot * c1, -halfH, rOutBot * s1];
      addQuad(inTop0, outTop0, outTop1, inTop1);
      addQuad(outBot0, outTop0, outTop1, outBot1);
      addQuad(inBot0, inBot1, inTop1, inTop0);
      addQuad(inBot0, outBot0, outBot1, inBot1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, MATERIALS[matName]);
    group.add(place(m, pos, rot));
    return m;
  };
  const addCone = (group, r, h, segs, matName, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), MATERIALS[matName]);
    group.add(place(m, pos, rot));
    return m;
  };
  const addSphere = (group, r, segs, matName, pos = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, segs, Math.max(3, segs - 2)), MATERIALS[matName]);
    group.add(place(m, pos, [0, 0, 0]));
    return m;
  };
  /* 单面薄片（旗面/帐帘/挡板），双面渲染 */
  const addSlab = (group, w, h, matName, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), MATERIALS[matName].clone());
    mesh.material.side = THREE.DoubleSide;
    mesh.material.name = matName;
    group.add(place(mesh, pos, rot));
    return mesh;
  };
  /* 人字三棱柱（帐面/棚顶） */
  const addGable = (group, w, h, d, matName, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const hw = w / 2, hd = d / 2;
    const verts = [-hw, 0, hd, hw, 0, hd, 0, h, hd, -hw, 0, -hd, hw, 0, -hd, 0, h, -hd];
    const idx = [0, 1, 2, 5, 4, 3, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2, 0, 3, 4, 0, 4, 1];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, MATERIALS[matName]);
    group.add(place(m, pos, rot));
    return m;
  };
  const addCylBetween = (group, p1, p2, rt, rb, segs, matName) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const len = dir.length();
    if (len < 0.0001) return null;
    const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
    const geo = new THREE.CylinderGeometry(rt, rb, len, segs);
    const m = new THREE.Mesh(geo, MATERIALS[matName]);
    m.position.copy(mid);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(m);
    return m;
  };
  const addSocket = (group, name, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const s = new THREE.Group();
    s.name = name;
    s.position.set(...pos);
    s.rotation.set(...rot);
    group.add(s);
    return s;
  };
  const group = (name) => {
    const g = new THREE.Group();
    if (name) g.name = name;
    return g;
  };
  return { addBox, addCyl, addRingCyl, addCone, addSphere, addSlab, addGable, addCylBetween, addSocket, group };
}

// 四、共用构件

/* 屋单位专属：0.3m 深灰褐色垦平泥土地基（Y: */
export function addClearingBase(P, group, half = 3.9) {
  P.addBox(group, half * 2, 0.3, half * 2, 'DirtClearing', [0, -0.15, 0]);
}

export function buildTriangleTent(P, THREE, opts = {}) {
  const { name = 'tent', canvas = 'CanvasLight', trim = 'CanvasTrim', depth = 6.4, width = 7.6 } = opts;
  const g = new THREE.Group();
  g.name = name;
  addClearingBase(P, g);

  const ridgeH = 2.55, hw = width / 2, hd = depth / 2;
  // 两坡帐面（外扩出檐）
  const slopeLen = Math.hypot(hw, ridgeH) + 0.18;
  const ang = Math.atan2(ridgeH, hw);
  for (const side of [-1, 1]) {
    P.addSlab(g, slopeLen, depth + 0.34, canvas,
      [side * hw / 2, ridgeH / 2 + 0.03, 0],
      [Math.PI / 2, 0, side === 1 ? -ang : ang]);
  }
  // 山墙三角挡布（前后）
  P.addGable(g, width, ridgeH, depth, canvas, [0, 0, 0]);
  // 脊杆 + 前后立杆
  P.addCyl(g, 0.05, 0.05, width + 0.8, 6, 'WoodPole', [0, ridgeH + 0.07, 0], [0, 0, Math.PI / 2]);
  for (const z of [-hd - 0.12, hd + 0.12]) {
    P.addCyl(g, 0.06, 0.075, ridgeH + 0.14, 5, 'WoodPole', [0, (ridgeH + 0.14) / 2, z]);
    P.addCyl(g, 0.05, 0.05, width + 1.0, 6, 'WoodPole', [0, ridgeH + 0.07, z], [0, 0, Math.PI / 2]);
  }
  // 两侧拉绳与地钉
  for (const side of [-1, 1]) {
    for (const z of [-hd * 0.72, 0, hd * 0.72]) {
      P.addCyl(g, 0.022, 0.022, 2.2, 4, 'Rope', [side * (hw + 0.6), 0.44, z], [0, 0, side * 0.95]);
      P.addCyl(g, 0.045, 0.03, 0.34, 5, 'WoodDark', [side * (hw + 1.06), 0.03, z]);
    }
  }
  // 门槛压边与帐前门洞立柱
  P.addBox(g, width + 0.24, 0.14, 0.14, trim, [0, 0.07, hd + 0.05]);
  const socket = new THREE.Group();
  socket.name = 'socket_door';
  socket.position.set(0, 0, hd + 0.08);
  g.add(socket);
  return g;
}

export function buildRoundTent(P, THREE, opts = {}) {
  const { name = 'tent', felt = 'Felt', radius = 3.6, wallH = 1.35, roofH = 1.65 } = opts;
  const g = new THREE.Group();
  g.name = name;

  // 1. 垦平泥土地基（-0.3m ~ 0m）
  addClearingBase(P, g, radius + 0.12);

  // 2. 底部防风压边裙带（贴地固风，低多边形过渡）
  P.addCyl(g, radius + 0.02, radius + 0.025, 0.14, 12, 'CanvasTrim', [0, 0.07, 0]);

  // 3. 12 边主毡墙
  P.addCyl(g, radius, radius, wallH, 12, felt, [0, wallH / 2, 0]);

  // 4. 出檐过渡压边带（屋檐立体折口）
  P.addCyl(g, radius + 0.05, radius + 0.05, 0.09, 12, 'CanvasTrim', [0, wallH, 0]);

  // 5. 三道水平外围张紧绳带（Büs 毡围绳）与门柱
  for (const y of [0.42, 0.82, 1.22]) {
    P.addCyl(g, radius + 0.025, radius + 0.025, 0.035, 12, 'Rope', [0, y, 0]);
    P.addBox(g, 0.08, 0.06, 0.07, 'Leather', [-0.68, y, radius - 0.01]);
    P.addBox(g, 0.08, 0.06, 0.07, 'Leather', [0.68, y, radius - 0.01]);
  }

  // 6. 12 边锥形毡帐穹顶（截锥圆台，顶口留空，o
  const toonoY = wallH + roofH;
  const toonoROut = 0.48;
  const toonoRIn = 0.36;
  const toonoH = 0.08;
  const roofTopY = toonoY - 0.02;
  const roofFrustumH = roofTopY - wallH;

  // 毡顶锥坡：底半径 radius + 0.07，顶截
  P.addCyl(g, toonoROut - 0.02, radius + 0.07, roofFrustumH, 12, felt, [0, wallH + roofFrustumH / 2, 0], [0, 0, 0], true);

  // 7. 穹顶顶圈天窗（Toono）与顶尖木矛
  // 7.1 空心外木轮（环状多边棱柱，内径 0.36，
  P.addRingCyl(g, toonoRIn, toonoRIn, toonoROut, toonoROut + 0.02, toonoH, 12, 'WoodDark', [0, toonoY + 0.01, 0]);

  // 7.2 内陷暗色排烟天窗孔洞（位于木轮内腔下部，深
  P.addCyl(g, toonoRIn - 0.01, toonoRIn - 0.01, 0.04, 12, 'Charcoal', [0, toonoY - 0.02, 0]);

  // 7.3 水平辐条十字与对角交叉架（严格在水平 X-
  // 主十字辐条（沿 X 轴与 Z 轴，y: toono
  P.addCyl(g, 0.022, 0.022, toonoROut * 2 - 0.02, 4, 'WoodPole', [0, toonoY + 0.025, 0], [0, 0, Math.PI / 2]);
  P.addCyl(g, 0.022, 0.022, toonoROut * 2 - 0.02, 4, 'WoodPole', [0, toonoY + 0.025, 0], [0, Math.PI / 2, Math.PI / 2]);
  // 斜交叉搭接辐条（沿对角线 ±45°，y: toon
  P.addCyl(g, 0.018, 0.018, toonoROut * 2 - 0.04, 4, 'WoodPole', [0, toonoY + 0.035, 0], [0, Math.PI / 4, Math.PI / 2]);
  P.addCyl(g, 0.018, 0.018, toonoROut * 2 - 0.04, 4, 'WoodPole', [0, toonoY + 0.035, 0], [0, -Math.PI / 4, Math.PI / 2]);

  // 7.4 天窗中心铜套管与顶尖木矛
  P.addCyl(g, 0.05, 0.06, 0.12, 6, 'Bronze', [0, toonoY + 0.07, 0]);
  P.addCone(g, 0.035, 0.20, 5, 'WoodPole', [0, toonoY + 0.22, 0]);

  // 8. 6 道沿屋顶斜坡辐射而下的顶盖张拉系绳
  for (let k = 0; k < 6; k++) {
    const a = k * (Math.PI / 3) + Math.PI / 12;
    const pTop = [0.47 * Math.cos(a), toonoY - 0.01, 0.47 * Math.sin(a)];
    const pBot = [(radius + 0.08) * Math.cos(a), wallH + 0.02, (radius + 0.08) * Math.sin(a)];
    P.addCylBetween(g, pTop, pBot, 0.016, 0.016, 4, 'Rope');
  }

  // 9. 外圈斜插地钉与拉扯出檐的抗风地绳（避开正门区
  const stakeAngles = [-0.15 * Math.PI, -0.45 * Math.PI, -0.75 * Math.PI, -1.05 * Math.PI, 0.15 * Math.PI, 0.85 * Math.PI];
  const rStake = radius + 0.32;
  for (const a of stakeAngles) {
    const xs = rStake * Math.cos(a);
    const zs = rStake * Math.sin(a);
    const xe = (radius + 0.05) * Math.cos(a);
    const ze = (radius + 0.05) * Math.sin(a);
    // 斜插地桩（朝外倾斜）
    P.addCyl(g, 0.04, 0.03, 0.34, 5, 'WoodDark', [xs, 0.12, zs], [-Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25]);
    // 檐口拉向地桩的抗风绳
    P.addCylBetween(g, [xe, wallH, ze], [xs, 0.22, zs], 0.018, 0.018, 4, 'Rope');
  }

  // 10. 完整木构门框（门柱、门楣横梁、地表门槛、转
  P.addBox(g, 0.13, 1.55, 0.13, 'WoodPole', [-0.68, 0.78, radius - 0.05]);
  P.addBox(g, 0.13, 1.55, 0.13, 'WoodPole', [0.68, 0.78, radius - 0.05]);
  P.addBox(g, 1.56, 0.13, 0.14, 'WoodPole', [0, 1.55, radius - 0.05]);
  P.addBox(g, 1.56, 0.10, 0.14, 'WoodDark', [0, 0.05, radius - 0.05]);
  P.addBox(g, 0.15, 0.15, 0.16, 'Rope', [-0.68, 1.55, radius - 0.05]);
  P.addBox(g, 0.15, 0.15, 0.16, 'Rope', [0.68, 1.55, radius - 0.05]);
  P.addBox(g, 1.20, 1.42, 0.04, 'FeltDark', [0, 0.76, radius - 0.08]);

  // 11. 门单元挂点（朝 +Z）
  const socket = new THREE.Group();
  socket.name = 'socket_door';
  socket.position.set(0, 0, radius + 0.02);
  g.add(socket);

  return g;
}

/* 院单位的踩踏土芯（薄薄一层，不算整平） */
export function addTroddenGround(P, group, half = 3.4) {
  P.addCyl(group, half, half, 0.08, 10, 'DirtMud', [0, -0.04, 0]);
}

// 五、院落道具工厂（两类别共用，靠参数区分风格）

export function propCampfire(P, o = {}) {
  const g = P.group();
  const r = o.radius ?? 0.85;
  const stones = o.stones ?? 8;
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * Math.PI * 2;
    P.addBox(g, 0.3, 0.22, 0.26, 'Stone', [Math.cos(a) * r, 0.11, Math.sin(a) * r], [0, a, 0]);
  }
  P.addCyl(g, r * 0.62, r * 0.7, 0.1, 8, 'Charcoal', [0, 0.05, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    P.addCyl(g, 0.07, 0.07, 1.0, 5, 'WoodDark', [Math.cos(a) * 0.22, 0.5, Math.sin(a) * 0.22], [0.42, 0, 0.42]);
  }
  // 火焰挂载点（去除静态火苗，供挂载火焰粒子或光源）
  P.addSocket(g, o.socketName || 'socket_fire', [0, 0.42, 0]);
  if (o.withPot) {
    P.addCyl(g, 0.38, 0.3, 0.44, 8, 'IronMetal', [0, 1.15, 0]);
    P.addCyl(g, 0.42, 0.42, 0.07, 8, 'IronMetal', [0, 1.4, 0]);
    for (const s of [-1, 1]) {
      P.addCyl(g, 0.05, 0.05, 1.5, 5, 'WoodPole', [s * 0.5, 0.75, 0], [0, 0, s * 0.32]);
    }
  }
  if (o.spit) {
    P.addCyl(g, 0.045, 0.045, 2.2, 5, 'WoodPole', [0, 1.05, 0], [0, 0, Math.PI / 2]);
    for (const s of [-0.7, 0, 0.7]) {
      P.addBox(g, 0.24, 0.16, 0.34, 'Leather', [s, 1.0, 0]);
    }
  }
  return g;
}

export function propWeaponRack(P, o = {}) {
  const g = P.group();
  const w = o.width ?? 2.8;
  for (const s of [-1, 1]) {
    P.addBox(g, 0.16, 1.9, 0.16, 'WoodPole', [s * w / 2, 0.95, 0]);
  }
  P.addBox(g, w, 0.14, 0.14, 'WoodPole', [0, 1.8, 0]);
  P.addBox(g, w, 0.12, 0.12, 'WoodPole', [0, 0.85, 0]);
  const n = o.weapons ?? 5;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.3 + (w - 0.6) * (n === 1 ? 0.5 : i / (n - 1));
    if (o.polearm) {
      P.addCyl(g, 0.035, 0.035, 2.6, 5, 'WoodPole', [x, 1.4, 0.06], [0.06, 0, 0.08]);
      P.addBox(g, 0.09, 0.45, 0.05, 'IronMetal', [x + 0.1, 2.6, 0.06]);
    } else {
      P.addBox(g, 0.1, 1.35, 0.045, 'IronMetal', [x, 1.5, 0.05], [0, 0, 0.05]);
      P.addBox(g, 0.34, 0.09, 0.07, 'WoodDark', [x, 0.86, 0.05]);
    }
  }
  return g;
}

export function propShieldRack(P, o = {}) {
  const g = P.group();
  const w = o.width ?? 3.1;
  for (const s of [-1, 1]) P.addBox(g, 0.15, 1.35, 0.15, 'WoodPole', [s * w / 2, 0.68, 0]);
  P.addBox(g, w, 0.13, 0.13, 'WoodPole', [0, 1.3, 0]);
  P.addBox(g, w, 0.11, 0.11, 'WoodPole', [0, 0.62, 0]);
  const n = o.shields ?? 4;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.45 + (w - 0.9) * (n === 1 ? 0.5 : i / (n - 1));
    P.addCyl(g, 0.46, 0.46, 0.08, 8, o.shieldMat || 'WoodDark', [x, 0.95, 0.12], [Math.PI / 2, 0, 0]);
    P.addCyl(g, 0.14, 0.14, 0.1, 8, 'IronMetal', [x, 0.95, 0.2], [Math.PI / 2, 0, 0]);
  }
  return g;
}

export function propCart(P, o = {}) {
  const g = P.group();
  const L = o.length ?? 2.4, W = o.width ?? 1.3;
  P.addBox(g, W, 0.12, L, 'WoodDark', [0, 0.62, 0]);
  for (const s of [-1, 1]) {
    P.addBox(g, 0.1, 0.42, L, 'WoodPole', [s * W / 2, 0.85, 0]);
  }
  P.addBox(g, W, 0.4, 0.1, 'WoodPole', [0, 0.85, L / 2]);
  // 车斗内容
  if (o.content === 'dirt') {
    P.addBox(g, W - 0.16, 0.34, L - 0.2, 'DirtMud', [0, 0.86, 0]);
    P.addSphere(g, 0.26, 6, 'DirtMud', [0.2, 1.05, 0.4]);
    P.addSphere(g, 0.22, 6, 'DirtMud', [-0.24, 1.02, -0.3]);
  } else if (o.content === 'grain') {
    for (const [x, z] of [[-0.26, -0.6], [0.24, -0.2], [-0.2, 0.3], [0.26, 0.62]]) {
      P.addBox(g, 0.42, 0.38, 0.42, 'Ration', [x, 0.88, z], [0, 0.2, 0]);
    }
  }
  // 两轮（16 棱）
  for (const s of [-1, 1]) {
    P.addCyl(g, 0.62, 0.62, 0.1, 16, 'WoodPole', [s * (W / 2 + 0.09), 0.62, -0.1], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      P.addBox(g, 0.07, 1.18, 0.07, 'WoodDark', [s * (W / 2 + 0.09), 0.62, -0.1], [a, 0, 0]);
    }
  }
  // 车辕
  for (const s of [-1, 1]) {
    P.addCyl(g, 0.05, 0.05, 1.5, 5, 'WoodPole', [s * 0.3, 0.72, L / 2 + 0.6], [1.22, 0, 0]);
  }
  return g;
}

export function propWorkbench(P, o = {}) {
  const g = P.group();
  const W = o.width ?? 2.5, D = o.depth ?? 1.35;
  P.addBox(g, W, 0.16, D, 'WoodPole', [0, 0.86, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    P.addBox(g, 0.14, 0.86, 0.14, 'WoodDark', [sx * (W / 2 - 0.14), 0.43, sz * (D / 2 - 0.14)]);
  }
  P.addBox(g, 0.5, 0.1, 0.34, 'IronMetal', [0.7, 0.96, 0]);
  P.addCyl(g, 0.05, 0.05, 0.5, 5, 'WoodDark', [-0.7, 1.05, 0.2], [0, 0, 0.6]);
  P.addBox(g, 0.36, 0.16, 0.24, 'Stone', [-0.2, 1.0, -0.3]);
  P.addBox(g, 0.26, 0.2, 0.26, 'WoodDark', [0.35, 1.04, 0.32]);
  return g;
}

export function propSiegeWip(P, o = {}) {
  const g = P.group();
  P.addBox(g, 2.6, 0.22, 0.24, 'WoodPole', [0, 0.4, -1.2]);
  P.addBox(g, 2.6, 0.22, 0.24, 'WoodPole', [0, 0.4, 1.2]);
  for (const s of [-1, 1]) {
    P.addCyl(g, 0.14, 0.14, 1.9, 6, 'WoodPole', [s * 1.2, 1.3, 0], [0.3, 0, 0]);
    P.addCyl(g, 0.12, 0.12, 1.7, 6, 'WoodDark', [s * 0.7, 1.5, 0.5], [-0.34, 0, 0]);
  }
  P.addBox(g, 2.2, 0.2, 1.6, 'WoodPole', [0, 2.1, -0.1], [0.12, 0, 0]);
  P.addCyl(g, 0.5, 0.5, 0.12, 12, 'WoodDark', [0, 0.6, -1.5], [0, 0, Math.PI / 2]);
  return g;
}

export function propBrokenArms(P, o = {}) {
  const g = P.group();
  const spread = o.spread ?? 2.3;
  const items = [
    ['spear', -1.2, 0.3], ['sword', 0.6, -0.8], ['shield', 1.4, 0.9],
    ['helmet', -0.5, -1.3], ['sword', 1.7, -0.2], ['shield', -1.6, 1.2],
  ];
  for (const [kind, x, z] of items) {
    if (kind === 'spear') {
      P.addCyl(g, 0.035, 0.035, 2.4, 5, 'WoodPole', [x * spread / 2, 0.12, z * spread / 2], [Math.PI / 2 - 0.1, 0.4, 0]);
      P.addBox(g, 0.08, 0.3, 0.04, 'IronMetal', [x * spread / 2 + 0.5, 0.24, z * spread / 2 + 0.4]);
    } else if (kind === 'sword') {
      P.addBox(g, 0.09, 1.1, 0.04, 'IronMetal', [x * spread / 2, 0.1, z * spread / 2], [Math.PI / 2 - 0.06, 1.1, 0]);
      P.addBox(g, 0.3, 0.08, 0.07, 'WoodDark', [x * spread / 2 - 0.3, 0.14, z * spread / 2 + 0.3]);
    } else if (kind === 'shield') {
      P.addCyl(g, 0.44, 0.44, 0.07, 8, o.shieldMat || 'WoodDark', [x * spread / 2, 0.06, z * spread / 2], [Math.PI / 2, 0, 0.4]);
      P.addCyl(g, 0.12, 0.12, 0.09, 8, 'IronMetal', [x * spread / 2, 0.12, z * spread / 2]);
    } else {
      P.addSphere(g, 0.26, 6, 'IronMetal', [x * spread / 2, 0.2, z * spread / 2]);
    }
  }
  P.addBox(g, 1.4, 0.14, 0.7, 'Charcoal', [0, 0.06, 0.2], [0, 0.5, 0]);
  return g;
}

export function propRack(P, o = {}) {
  // 通用置物架（鞍具/盾牌/兵器共用骨架）
  const g = P.group();
  const W = o.width ?? 3.2, H = o.height ?? 1.8;
  for (const s of [-1, 1]) P.addBox(g, 0.15, H, 0.15, 'WoodPole', [s * W / 2, H / 2, 0]);
  for (const y of [H * 0.35, H * 0.7, H]) P.addBox(g, W, 0.12, 0.12, 'WoodPole', [0, y, 0]);
  return g;
}

export function propLivestockPen(P, o = {}) {
  const g = P.group();
  const s = o.half ?? 2.9;

  for (const [x1, z1, x2, z2] of [
    [-s, -s, s, -s], [s, -s, s, s], [s, s, -s, s], [-s, s, -s, -s],
  ]) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const isZ = Math.abs(x1 - x2) < 0.01;
    if (isZ) {
      P.addBox(g, 0.08, 0.08, len, 'WoodPole', [mx, 0.62, mz]);
      P.addBox(g, 0.08, 0.08, len, 'WoodPole', [mx, 0.3, mz]);
    } else {
      P.addBox(g, len, 0.08, 0.08, 'WoodPole', [mx, 0.62, mz]);
      P.addBox(g, len, 0.08, 0.08, 'WoodPole', [mx, 0.3, mz]);
    }
    const n = Math.max(2, Math.round(len / 1.1));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      P.addCyl(g, 0.055, 0.055, 0.9, 5, 'WoodDark', [x1 + (x2 - x1) * t, 0.45, z1 + (z2 - z1) * t]);
    }
  }
  P.addBox(g, 0.7, 0.3, 0.5, 'Grass', [-1.0, 0.15, 0.8]);
  P.addBox(g, 0.9, 0.2, 0.5, 'WoodDark', [0.9, 0.1, -1.0]);
  return g;
}

export function propHitchPost(P, o = {}) {
  const g = P.group();
  const span = o.span ?? 3.2;
  for (const s of [-1, 1]) {
    P.addCyl(g, 0.09, 0.11, 1.7, 6, 'WoodPole', [s * span / 2, 0.85, 0]);
    P.addBox(g, 0.5, 0.1, 0.5, 'DirtMud', [s * span / 2, 0.05, 0]);
  }
  P.addCyl(g, 0.06, 0.06, span, 5, 'Rope', [0, 1.35, 0], [0, 0, Math.PI / 2]);
  P.addBox(g, 0.9, 0.2, 0.34, 'WoodDark', [0, 0.1, 0.5]);
  P.addCyl(g, 0.34, 0.3, 0.36, 8, 'ClayPot', [span / 2 - 0.1, 0.18, 0.6]);
  return g;
}

// 六、统计与导出
export function computeMeshStats(THREE, object3d) {
  let triangles = 0, vertices = 0;
  const bbox = new THREE.Box3().setFromObject(object3d);
  object3d.traverse((child) => {
    if (child.isMesh && child.geometry) {
      const geom = child.geometry;
      if (geom.index) triangles += geom.index.count / 3;
      else if (geom.attributes.position) triangles += geom.attributes.position.count / 3;
      if (geom.attributes.position) vertices += geom.attributes.position.count;
    }
  });
  const size = new THREE.Vector3();
  bbox.getSize(size);
  const r2 = (v) => parseFloat(v.toFixed(2));
  return {
    vertices: Math.round(vertices),
    triangles: Math.round(triangles),
    bounds: {
      min: [r2(bbox.min.x), r2(bbox.min.y), r2(bbox.min.z)],
      max: [r2(bbox.max.x), r2(bbox.max.y), r2(bbox.max.z)],
      size: [r2(size.x), r2(size.y), r2(size.z)],
    },
  };
}

export async function exportGlb(GLTFExporter, object3d, outFilePath) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      object3d,
      (gltf) => {
        writeFile(outFilePath, Buffer.from(gltf)).then(resolve).catch(reject);
      },
      (error) => reject(error),
      { binary: true, embedImages: true },
    );
  });
}

// 七、16x16 组装管线（两类别共用规则）

export const SLOT_POSITIONS = {
  TL: [-4, 0, -4], TR: [4, 0, -4], BL: [-4, 0, 4], BR: [4, 0, 4],
};

// 

// A. 屋单元与院单元正交相邻 → 该屋单元的门必然
// B. 四格全为屋单元 → 不生成四个屋单元，只生成
// C. 门朝向按 正南 > 正东/西 > 正北 的军
// 
// 内核已抽到同目录 `tent_orientatio
// 此处仅做再导出并叠加依赖 THREE 的组装管线，

export {
  SLOT_GRID,
  ALL_SLOTS,
  FACES,
  FACE_TRANSFORM,
  FACE_ZH,
  neighborSlot,
  areOrthoAdjacent,
  manhattan,
  fmtDeg,
  isYardUnitId,
  faceForRoom,
  pickLargeTentIndex,
  resolveLayout,
  buildPlacements,
  verifyOrientationContracts,
} from './tent_orientation.mjs';

import {
  ALL_SLOTS as _ALL_SLOTS,
  FACES as _FACES,
  SLOT_POSITIONS as _SLOT_POSITIONS,
  resolveLayout as _resolveLayout,
} from './tent_orientation.mjs';

export function assembleCamp(THREE, config, registry, largeTents = {}) {
  const compound = new THREE.Group();
  compound.name = config.id;

  const largeIds = Object.keys(largeTents);
  const layout = _resolveLayout(config.slots, { largeTentIds: largeIds });

  if (layout.merged) {
    // 指定大帐优先（范例各自演示一种），否则按格内屋单元
    const requested = config.largeTentId && largeTents[config.largeTentId] ? config.largeTentId : null;
    const largeId = requested || largeIds[layout.largeTentIndex] || largeIds[0];
    if (largeId) {
      const mesh = largeTents[largeId].mesh.clone(true);
      mesh.name = largeId;
      mesh.position.set(0, 0, 0);
      compound.add(mesh);
    }
    return { compound, layout, largeTentId: largeId || null, doorFaces: [], orientationRules: layout.orientationRules };
  }

  const doorFaces = [];
  for (const room of layout.rooms) {
    const def = registry[room.unitId];
    if (!def) continue;
    const clone = def.mesh.clone(true);
    clone.name = room.unitId;
    clone.position.set(..._SLOT_POSITIONS[room.slot]);
    // 屋单元朝向：房门必朝向相邻院单元（旋转后 sock
    clone.rotation.y = room.rotY;
    compound.add(clone);
    if (room.face) {
      doorFaces.push({
        slot: room.slot,
        unitId: room.unitId,
        face: room.face,
        rotY: room.rotY,
        targetYard: room.targetYard,
        hasDoor: true,
      });
    }
  }
  // 院单元：无围栏，不参与朝向决策（摆放角度由各类别斜
  for (const slot of layout.yardSlots) {
    const unitId = config.slots[slot];
    const def = registry[unitId];
    if (!def) continue;
    const clone = def.mesh.clone(true);
    clone.name = unitId;
    clone.position.set(..._SLOT_POSITIONS[slot]);
    compound.add(clone);
  }
  return { compound, layout, largeTentId: null, doorFaces, orientationRules: layout.orientationRules };
}

/* 门单元在某个格位/朝向下的世界位姿（挂点缺失时的回 */
export function doorPlacement(slot, face, offset = 3.3) {
  const base = _SLOT_POSITIONS[slot] || [0, 0, 0];
  const t = FACE_TRANSFORM[face] || FACE_TRANSFORM.south;
  return {
    position: [base[0] + t.dir[0] * offset, 0, base[2] + t.dir[2] * offset],
    rotationY: t.rotY,
  };
}

// 八、清单与落盘
export function makeManifest(meta, registry, yardIds, samples, doorIds = []) {
  const manifest = {
    meta: {
      category: meta.category,
      name: meta.name,
      gridSize: '16x16 (由四个 8x8 单元构成)',
      style: meta.style,
      features: meta.features,
      generatedAt: new Date().toISOString(),
      formats: ['glb'],
    },
    units: {},
  };
  for (const [id, def] of Object.entries(registry)) {
    const entry = {
      id,
      nameZh: def.nameZh,
      type: def.type,
      size: def.size,
      desc: def.desc,
      stats: def.stats,
      files: { glb: `models/glb/${id}.glb` },
    };
    if (def.door) entry.door = def.door; // 该屋单元的专属门单元（供检视器/运行时挂接）
    manifest.units[id] = entry;
  }
  if (samples && samples.length > 0) {
    manifest.samples = {};
    for (const s of samples) {
      const entry = {
        id: s.id,
        nameZh: s.nameZh,
        desc: s.desc,
        stats: s.stats,
        files: { glb: `models/glb/${s.id}.glb` },
      };
      if (s.slots) entry.slots = s.slots;
      if (s.door) entry.door = s.door;
      manifest.samples[s.id] = entry;
    }
  }
  return manifest;
}

export async function writeManifest(dir, manifest) {
  const p = path.resolve(dir, 'manifest.json');
  await writeFile(p, JSON.stringify(manifest, null, 2), 'utf8');
  return p;
}

export async function ensureDir(p) {
  await mkdir(p, { recursive: true });
  return p;
}

