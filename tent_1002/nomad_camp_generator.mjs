import {
  ALL_SLOTS,
  FACES,
  resolveLayout as resolveOrientationLayout,
  verifyOrientationContracts,
} from './tent1002_orientation.mjs';

export const CAMP_SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_SMALL_TENT_IDS = [
  'room_tent_small_antler',
  'room_tent_small_totem',
  'room_tent_small_fur',
  'room_tent_small_flags',
  'room_tent_small_herbs',
  'room_tent_small_bows',
  'room_tent_small_saddles',
  'room_tent_small_kumis',
];

export const ALL_LARGE_TENT_IDS = [
  'room_tent_large_khans',
  'room_tent_large_warrior',
  'room_tent_large_shaman',
];

export const ALL_YARD_IDS = [
  'yard_campfire',
  'yard_campfire_pot',
  'yard_weapon_rack',
  'yard_spear_rack',
  'yard_shield_rack',
  'yard_hitch_post',
  'yard_grain_cart',
  'yard_workbench',
  'yard_livestock_pen',
  'yard_broken_armory',
];

export const ALL_SMALL_DOOR_IDS = [
  'door_small_tent_felt',
  'door_small_tent_wood',
];

export const ALL_LARGE_DOOR_IDS = [
  'door_large_tent_royal',
  'door_large_tent_leather',
];

export function validateNomadCampLayout(slots) {
  const hutSlots = [];
  const yardSlots = [];

  for (const id of ALL_SLOTS) {
    if (slots[id]?.isHut) {
      hutSlots.push(id);
    } else {
      yardSlots.push(id);
    }
  }

  const hutCount = hutSlots.length;
  const yardCount = yardSlots.length;

  if (hutCount === 0) {
    return {
      valid: false,
      hutCount: 0,
      yardCount: 4,
      isQuadRoom: false,
      topology: '0_tent_invalid',
      reason: '至少有 1 格必须为帐篷屋单位。',
    };
  }

  if (hutCount === 1) {
    return {
      valid: true,
      hutCount: 1,
      yardCount: 3,
      isQuadRoom: false,
      topology: `1_tent_3_yard_${hutSlots[0].toLowerCase()}`,
    };
  }

  if (hutCount === 4) {
    // 委托通用内核确认合并决策与大帐选型
    const orientation = resolveOrientationLayout(
      { TL: 'hut', TR: 'hut', BL: 'hut', BR: 'hut' },
      { largeTentIds: ALL_LARGE_TENT_IDS, isYard: () => false },
    );
    return {
      valid: true,
      hutCount: 4,
      yardCount: 0,
      isQuadRoom: orientation.merged,
      topology: '4_tent_large_circular_pavilion',
      largeTentCandidate: orientation.mergedLargeTent?.modelId || ALL_LARGE_TENT_IDS[0],
      orientation,
    };
  }

  if (hutCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      hutCount: 3,
      yardCount: 1,
      isQuadRoom: false,
      topology: `3_tent_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
    };
  }

  const s1 = hutSlots[0];
  const s2 = hutSlots[1];
  const c1 = CAMP_SLOT_COORDINATES[s1];
  const c2 = CAMP_SLOT_COORDINATES[s2];
  const manhattanDist = Math.abs(c1.col - c2.col) + Math.abs(c1.row - c2.row);

  if (manhattanDist === 1) {
    let orientation = '';
    if (c1.row === c2.row) {
      orientation = c1.row === 0 ? 'north_row' : 'south_row';
    } else {
      orientation = c1.col === 0 ? 'west_col' : 'east_col';
    }
    return {
      valid: true,
      hutCount: 2,
      yardCount: 2,
      isQuadRoom: false,
      topology: `2_tent_2_yard_ortho_${orientation}`,
    };
  }

  return {
    valid: false,
    hutCount: 2,
    yardCount: 2,
    isQuadRoom: false,
    topology: '2_tent_diagonal_invalid',
    reason: `小帐处于纯对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合聚落布局契约。`,
  };
}

export function computeElementSlopeTransform(
  localPos,
  worldOrigin,
  sampler,
  maxTiltDeg = 15,
  naturalJitterDeg = 3.5
) {
  const wx = worldOrigin[0] + localPos[0];
  const wz = worldOrigin[2] + localPos[2];

  let groundY = worldOrigin[1] + localPos[1];
  let tiltX = 0;
  let tiltZ = 0;
  let isSlopeAdapted = false;

  if (sampler?.getNormalAt) {
    const [nx, ny, nz] = sampler.getNormalAt(wx, wz);
    tiltX = Math.atan2(nz, ny);
    tiltZ = -Math.atan2(nx, ny);
    isSlopeAdapted = true;
  } else if (sampler?.getHeightAt) {
    groundY = sampler.getHeightAt(wx, wz);
    const eps = 0.5;
    const hR = sampler.getHeightAt(wx + eps, wz);
    const hL = sampler.getHeightAt(wx - eps, wz);
    const hD = sampler.getHeightAt(wx, wz + eps);
    const hU = sampler.getHeightAt(wx, wz - eps);
    tiltZ = -Math.atan2(hR - hL, eps * 2);
    tiltX = Math.atan2(hD - hU, eps * 2);
    isSlopeAdapted = true;
  }

  const maxRad = (maxTiltDeg * Math.PI) / 180;
  tiltX = Math.max(-maxRad, Math.min(maxRad, tiltX));
  tiltZ = Math.max(-maxRad, Math.min(maxRad, tiltZ));

  if (naturalJitterDeg > 0) {
    const jitterRad = (naturalJitterDeg * Math.PI) / 180;
    tiltX += (Math.random() * 2 - 1) * jitterRad;
    tiltZ += (Math.random() * 2 - 1) * jitterRad;
  }

  return {
    position: [localPos[0], groundY - worldOrigin[1], localPos[2]],
    rotation: [tiltX, 0, tiltZ],
    burialDepth: 0.3,
    isSlopeAdapted,
  };
}

export function generateRandomNomadCamp(options = {}) {
  let layout = {
    TL: { isHut: true },
    TR: { isHut: false },
    BL: { isHut: false },
    BR: { isHut: false },
  };

  if (options.forceQuadLargeTent) {
    layout = {
      TL: { isHut: true },
      TR: { isHut: true },
      BL: { isHut: true },
      BR: { isHut: true },
    };
  } else {
    const roll = Math.random();
    if (roll < 0.25) {
      layout = { TL: { isHut: true }, TR: { isHut: true }, BL: { isHut: true }, BR: { isHut: true } };
    } else if (roll < 0.55) {
      const pairs = [
        ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
      ];
      const p = pairs[Math.floor(Math.random() * pairs.length)];
      layout = {
        TL: { isHut: p.includes('TL') },
        TR: { isHut: p.includes('TR') },
        BL: { isHut: p.includes('BL') },
        BR: { isHut: p.includes('BR') },
      };
    } else if (roll < 0.80) {
      const chosen = ALL_SLOTS[Math.floor(Math.random() * ALL_SLOTS.length)];
      layout = {
        TL: { isHut: chosen === 'TL' },
        TR: { isHut: chosen === 'TR' },
        BL: { isHut: chosen === 'BL' },
        BR: { isHut: chosen === 'BR' },
      };
    } else {
      const miss = ALL_SLOTS[Math.floor(Math.random() * ALL_SLOTS.length)];
      layout = {
        TL: { isHut: miss !== 'TL' },
        TR: { isHut: miss !== 'TR' },
        BL: { isHut: miss !== 'BL' },
        BR: { isHut: miss !== 'BR' },
      };
    }
  }

  const val = validateNomadCampLayout(layout);

  // 通用内核：拿下「哪格是帐 / 朝向哪面 / 是否合
  const slotsPlaceholder = {};
  for (const s of ALL_SLOTS) slotsPlaceholder[s] = layout[s].isHut ? 'hut' : 'yard';
  const orientation = resolveOrientationLayout(slotsPlaceholder, {
    largeTentIds: ALL_LARGE_TENT_IDS,
    isYard: (id) => id === 'yard',
  });

  if (orientation.merged) {
    // 4 屋合营：只生成一个圆形大帐！
    const largeTentId = options.preferredLargeTent || orientation.mergedLargeTent?.modelId || ALL_LARGE_TENT_IDS[0];
    const doorId = ALL_LARGE_DOOR_IDS[Math.floor(Math.random() * ALL_LARGE_DOOR_IDS.length)];

    return {
      name: '敕勒川金帐汗庭大营',
      category: 'tent_1002',
      topology: val.topology,
      isQuadRoom: true,
      hasFences: false,
      tentClearingDepth: 0.3,
      units: {},
      largeTent: {
        modelId: largeTentId,
        position: [0, 0, 0],
        // 大帐唯一门户朝外（正南），rotationY =
        rotationY: FACES.south.rotY,
        clearingDepth: 0.3,
      },
      door: {
        modelId: doorId,
        position: [0, 0, 5.40],
        rotationY: FACES.south.rotY,
        face: 'south',
      },
      orientationRules: orientation.orientationRules,
    };
  }

  const availableHuts = [...ALL_SMALL_TENT_IDS].sort(() => Math.random() - 0.5);
  const availableYards = [...ALL_YARD_IDS].sort(() => Math.random() - 0.5);
  const units = {};
  let hutIdx = 0;
  let yardIdx = 0;

  for (const slotId of ALL_SLOTS) {
    const isHut = layout[slotId].isHut;
    const coord = CAMP_SLOT_COORDINATES[slotId];
    const worldOrigin = [coord.offsetX, 0, coord.offsetZ];

    // 通用内核给出的朝向决策（帐篷 rotationY
    const hutPlan = orientation.rooms.find((r) => r.slot === slotId);

    if (isHut) {
      const modelId = availableHuts[hutIdx++ % availableHuts.length];
      units[slotId] = {
        slot: slotId,
        type: 'hut',
        modelId,
        // 关键：朝向由通用内核决策，不再固定为 0
        rotationY: hutPlan ? hutPlan.rotY : 0,
        doorFace: hutPlan ? hutPlan.face : null,
        targetYard: hutPlan ? hutPlan.targetYard : null,
        slopeTransform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          burialDepth: 0.3,
          isSlopeAdapted: false,
        },
      };
    } else {
      const modelId = availableYards[yardIdx++ % availableYards.length];
      const slopeTransform = computeElementSlopeTransform([0, 0, 0], worldOrigin, options.sampler);
      units[slotId] = {
        slot: slotId,
        type: 'yard',
        modelId,
        rotationY: (Math.floor(Math.random() * 4) * Math.PI) / 2,
        doorFace: null,
        targetYard: null,
        slopeTransform,
      };
    }
  }

  // 门单位挂接在「首座开门的小帐」的门挂点上，随该小帐
  const doorId = ALL_SMALL_DOOR_IDS[Math.floor(Math.random() * ALL_SMALL_DOOR_IDS.length)];
  const hostHut = orientation.mainDoor && orientation.mainDoor.slot !== 'MERGED'
    ? orientation.mainDoor
    : orientation.rooms[0];
  const hostSlot = hostHut ? hostHut.slot : 'TL';
  const hostFace = hostHut && hostHut.face ? hostHut.face : 'south';
  const hostCoord = CAMP_SLOT_COORDINATES[hostSlot];
  const hostRotY = hostHut ? hostHut.rotY : 0;
  const faceNormal = FACES[hostFace].normal;

  return {
    name: '狼山朔漠游牧营地',
    category: 'tent_1002',
    topology: val.topology,
    isQuadRoom: false,
    hasFences: false,
    tentClearingDepth: 0.3,
    units,
    door: {
      modelId: doorId,
      // 门相对宿主小帐中心的局部偏移（沿其门朝向推出 2.
      position: [
        hostCoord.offsetX + faceNormal.dCol * 2.65,
        0,
        hostCoord.offsetZ + faceNormal.dRow * 2.65,
      ],
      rotationY: hostRotY,
      face: hostFace,
      hostSlot,
    },
    orientationRules: orientation.orientationRules,
  };
}

// CLI 测试与示例输出
if (process.argv[1] && process.argv[1].endsWith('nomad_camp_generator.mjs')) {
  console.log('=== 0. 通用朝向内核契约穷举自检（16 种格局，tent_1001 共用同一内核）===\n');
  const contract = verifyOrientationContracts();
  console.log(`契约 A（屋门必朝向相邻院）+ 契约 B（四屋合并大帐）：${contract.passed ? ' 全部通过' : ' 存在违背'}`);
  if (!contract.passed) contract.failures.forEach((f) => console.log(`   ️ ${f}`));

  console.log('\n=== 1. 随机生成游牧帐篷营地 (tent_1002) ===\n');
  const dummyHillSampler = {
    getHeightAt: (x, z) => Math.sin(x * 0.1) * 0.6 + Math.cos(z * 0.1) * 0.4,
    getNormalAt: (x, z) => {
      const nx = -0.06 * Math.cos(x * 0.1);
      const nz = 0.04 * Math.sin(z * 0.1);
      return [nx, 1.0, nz];
    },
  };

  // 固定用 2帐2院 便于观察朝向（小帐门必朝向相邻院
  const camp1 = generateRandomNomadCamp({ sampler: dummyHillSampler });
  console.log(`营地：${camp1.name} | 拓扑：${camp1.topology}`);
  if (camp1.isQuadRoom) {
    console.log(`  【四屋合营契约触发】只生成一座圆形大帐：${camp1.largeTent.modelId}`);
    console.log(`  大帐门单位：${camp1.door.modelId}，门朝 ${camp1.door.face}，rotationY=${(camp1.door.rotationY * 180 / Math.PI).toFixed(0)}°`);
  } else {
    for (const [slot, u] of Object.entries(camp1.units)) {
      const facing = u.type === 'hut'
        ? `门朝 [${u.targetYard || '—'}] (rotationY=${(u.rotationY * 180 / Math.PI).toFixed(0)}°)`
        : '院单元无门无围栏';
      console.log(`  [${slot}] ${u.type === 'hut' ? '' : '️'} ${String(u.modelId).padEnd(24)} | ${facing}`);
    }
    console.log(`  门单位：${camp1.door.modelId} → 挂接于 [${camp1.door.hostSlot}]，门朝 ${camp1.door.face}，rotationY=${(camp1.door.rotationY * 180 / Math.PI).toFixed(0)}°`);
  }
  console.log('  本次实时生效的朝向规则:');
  camp1.orientationRules.forEach((t) => console.log(`     ${t}`));

  console.log('\n=== 1b. 单帐 3 院：逐格核验小帐门必朝向院单元 ===\n');
  for (const slot of ['TL', 'TR', 'BL', 'BR']) {
    const plan = { TL: {}, TR: {}, BL: {}, BR: {} };
    for (const s of ['TL', 'TR', 'BL', 'BR']) plan[s] = { isHut: s === slot };
    const o = resolveOrientationLayout(
      Object.fromEntries(['TL', 'TR', 'BL', 'BR'].map((s) => [s, s === slot ? 'hut' : 'yard'])),
      { largeTentIds: ALL_LARGE_TENT_IDS, isYard: (id) => id === 'yard' },
    );
    const room = o.rooms[0];
    console.log(`  小帐位于 [${slot}] → 门朝 ${room.face} 的院单元 [${room.targetYard}] (rotationY=${(room.rotY * 180 / Math.PI).toFixed(0)}°)`);
  }

  console.log('\n=== 2. 强制触发【四屋合营专属契约】：生成单一圆形大帐 ===\n');
  const camp2 = generateRandomNomadCamp({
    forceQuadLargeTent: true,
    preferredLargeTent: 'room_tent_large_khans',
  });
  console.log(`  大帐型号：${camp2.largeTent.modelId} | 大帐 rotationY=${(camp2.largeTent.rotationY * 180 / Math.PI).toFixed(0)}°`);
  console.log(`  是否仍生成四个小帐单元：${Object.keys(camp2.units).length === 0 ? ' 否（已合并为单一大帐）' : ' 是'}`);
  console.log(`  大帐门单位：${camp2.door.modelId}，门朝 ${camp2.door.face}`);
  console.log('  本次实时生效的朝向规则:');
  camp2.orientationRules.forEach((t) => console.log(`     ${t}`));
}
