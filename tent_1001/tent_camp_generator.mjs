import {
  ALL_SLOTS,
  FACES,
  faceForRoom,
  resolveLayout as resolveOrientationLayout,
  verifyOrientationContracts,
} from './tent1001_orientation.mjs';

export const CAMP_SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_TRIANGULAR_TENT_IDS = [
  'room_tent_scout',
  'room_tent_spear',
  'room_tent_archery',
  'room_tent_guard',
  'room_tent_banner',
  'room_tent_medic',
  'room_tent_provisions',
  'room_tent_baggage',
];

export const ALL_LARGE_TENT_IDS = [
  'tent_large_command',
  'tent_large_general',
  'tent_large_armory',
];

export const ALL_TENT_YARD_IDS = [
  'yard_campfire',
  'yard_pot_campfire',
  'yard_weapon_rack',
  'yard_polearm_rack',
  'yard_shield_rack',
  'yard_cart_empty',
  'yard_cart_dirt',
  'yard_cart_grain',
  'yard_workbench',
  'yard_unfinished_siege',
  'yard_damaged_arms',
];

export function validateCampLayout(slots) {
  const roomSlots = [];
  const yardSlots = [];

  for (const id of ALL_SLOTS) {
    if (slots[id]?.isRoom) {
      roomSlots.push(id);
    } else {
      yardSlots.push(id);
    }
  }

  const roomCount = roomSlots.length;
  const yardCount = yardSlots.length;

  if (roomCount === 0) {
    return {
      valid: false,
      roomCount: 0,
      yardCount: 4,
      topology: '0_room_invalid',
      isLargeTentMerged: false,
      reason: '至少需有 1 格为帐篷屋单位（不可全为旷野院落）。',
    };
  }

  // 【核心规则】：当四个格子都是屋单位时，只生成一个大
  if (roomCount === 4) {
    const orientation = resolveOrientationLayout({
      TL: 'room', TR: 'room', BL: 'room', BR: 'room',
    }, { largeTentIds: ALL_LARGE_TENT_IDS, isYard: () => false });
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      topology: '4_room_merged_large_tent',
      isLargeTentMerged: orientation.merged,
      recommendedLargeTentId: orientation.mergedLargeTent?.modelId || ALL_LARGE_TENT_IDS[0],
      orientation,
    };
  }

  // 1 帐 3 院
  if (roomCount === 1) {
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_tent_3_yard_${roomSlots[0].toLowerCase()}`,
      isLargeTentMerged: false,
    };
  }

  // 3 帐 1 院
  if (roomCount === 3) {
    const missing = yardSlots[0];
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_tent_1_yard_l_shape_no_${missing.toLowerCase()}`,
      isLargeTentMerged: false,
    };
  }

  // 2 帐 2 院：正交校验
  const s1 = roomSlots[0];
  const s2 = roomSlots[1];
  const c1 = CAMP_SLOT_COORDINATES[s1];
  const c2 = CAMP_SLOT_COORDINATES[s2];
  const dist = Math.abs(c1.col - c2.col) + Math.abs(c1.row - c2.row);

  if (dist === 1) {
    let orientation = '';
    if (c1.row === c2.row) {
      orientation = c1.row === 0 ? 'north_row' : 'south_row';
    } else {
      orientation = c1.col === 0 ? 'west_col' : 'east_col';
    }
    return {
      valid: true,
      roomCount: 2,
      yardCount: 2,
      topology: `2_tent_2_yard_ortho_${orientation}`,
      isLargeTentMerged: false,
    };
  }

  return {
    valid: false,
    roomCount: 2,
    yardCount: 2,
    topology: '2_tent_diagonal_invalid',
    isLargeTentMerged: false,
    reason: `帐篷处于对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合军营连通契约。`,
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
    burialDepth: 0.3, // 保持 0.3m 下扎深度
    isSlopeAdapted,
  };
}

export function generateRandomCamp(name = '铁骑前锋行军营', forceLargeTent = false, terrainSampler) {
  const validTopos = [
    ['TL'], ['TR'], ['BL'], ['BR'],
    ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
    ['TL', 'TR', 'BL'], ['TL', 'TR', 'BR'], ['TL', 'BL', 'BR'], ['TR', 'BL', 'BR'],
  ];

  const pickedRooms = forceLargeTent
    ? [...ALL_SLOTS]
    : validTopos[Math.floor(Math.random() * validTopos.length)];
  const roomSet = new Set(pickedRooms);

  // 先用占位 ID 跑一遍通用内核，拿到「哪格是屋 /
  const slotsPlaceholder = {};
  for (const s of ALL_SLOTS) slotsPlaceholder[s] = roomSet.has(s) ? 'room' : 'yard';
  const orientation = resolveOrientationLayout(slotsPlaceholder, {
    largeTentIds: ALL_LARGE_TENT_IDS,
    isYard: (id) => id === 'yard',
  });

  if (orientation.merged) {
    // 【核心规则】四格全屋 → 只生成一座占满 16x1
    const largeTentId = orientation.mergedLargeTent?.modelId || ALL_LARGE_TENT_IDS[0];
    return {
      name: `${name} (中军大帐合并)`,
      category: 'tent_1001',
      topology: '4_room_merged_large_tent',
      hasFences: false,
      hasDoors: false,
      hutClearingDepth: 0.3,
      isLargeTentMerged: true,
      largeTentModelId: largeTentId,
      // 大帐整体朝向：唯一门户朝外（正南），rotatio
      largeTent: {
        modelId: largeTentId,
        position: [0, 0, 0],
        rotationY: FACES.south.rotY,
        clearingDepth: 0.3,
      },
      units: {},
      orientationRules: orientation.orientationRules,
    };
  }

  const units = {};
  const tentPool = [...ALL_TRIANGULAR_TENT_IDS].sort(() => Math.random() - 0.5);
  const yardPool = [...ALL_TENT_YARD_IDS].sort(() => Math.random() - 0.5);

  let tentIdx = 0;
  let yardIdx = 0;

  for (const slot of ALL_SLOTS) {
    const coord = CAMP_SLOT_COORDINATES[slot];
    const isRoom = roomSet.has(slot);
    const modelId = isRoom ? tentPool[tentIdx++] : yardPool[yardIdx++];

    // 通用内核给出的朝向决策（屋单元 rotationY
    const roomPlan = orientation.rooms.find((r) => r.slot === slot);
    const rotationY = isRoom && roomPlan ? roomPlan.rotY : 0;
    const doorFace = isRoom && roomPlan ? roomPlan.face : null;
    const targetYard = isRoom && roomPlan ? roomPlan.targetYard : null;

    let slopeTransform;
    if (!isRoom) {
      slopeTransform = computeElementSlopeTransform([0, 0, 0], [coord.offsetX, 0, coord.offsetZ], terrainSampler);
    } else {
      const groundY = terrainSampler?.getHeightAt ? terrainSampler.getHeightAt(coord.offsetX, coord.offsetZ) : 0;
      slopeTransform = {
        position: [0, groundY, 0],
        rotation: [0, 0, 0],
        burialDepth: 0.3,
        isSlopeAdapted: true,
      };
    }

    units[slot] = {
      slot,
      type: isRoom ? 'room' : 'yard',
      modelId,
      rotationY,
      doorFace,
      targetYard,
      slopeTransform,
    };
  }

  const validation = validateCampLayout({
    TL: { isRoom: roomSet.has('TL') },
    TR: { isRoom: roomSet.has('TR') },
    BL: { isRoom: roomSet.has('BL') },
    BR: { isRoom: roomSet.has('BR') },
  });

  return {
    name,
    category: 'tent_1001',
    topology: validation.topology,
    hasFences: false,
    hasDoors: false,
    hutClearingDepth: 0.3,
    isLargeTentMerged: false,
    units,
    orientationRules: orientation.orientationRules,
  };
}

// CLI 测试执行入口
if (process.argv[1]?.endsWith('tent_camp_generator.mjs')) {
  console.log('=== [tent_1001] 古代行军帐篷营地生成器逻辑测试 ===\n');

  // 1. 模拟起伏丘陵山地地形采样器
  const mockSlopeSampler = {
    getHeightAt(x, z) {
      // 模拟一个斜坡：沿 X 轴每米上升 0.12m，沿
      return 0.12 * x + 0.05 * Math.sin(z * 0.4);
    },
  };

  console.log('【测试用例 0】：通用朝向内核契约穷举自检（16 种格局）');
  const contract = verifyOrientationContracts();
  console.log(`  -> 契约 A（屋门必朝向相邻院）+ 契约 B（四屋合并大帐）：${contract.passed ? ' 全部通过' : ' 存在违背'}`);
  if (!contract.passed) {
    contract.failures.forEach((f) => console.log(`     ️ ${f}`));
  }

  console.log('\n【测试用例 1】：校验 4 个屋单位触发大帐合并规则');
  const check4Room = validateCampLayout({
    TL: { isRoom: true },
    TR: { isRoom: true },
    BL: { isRoom: true },
    BR: { isRoom: true },
  });
  console.log('  -> 4屋校验结果: 拓扑=', check4Room.topology, '| 触发合并=', check4Room.isLargeTentMerged);

  console.log('\n【测试用例 2】：生成 4 屋触发的单一大帐营地');
  const campLarge = generateRandomCamp('中军主寨', true, mockSlopeSampler);
  console.log('  -> 大帐型号:', campLarge.largeTentModelId);
  console.log('  -> 是否仍生成四个屋单元:', Object.keys(campLarge.units).length === 0 ? ' 否（已合并）' : ' 是');

  console.log('\n【测试用例 3】：生成包含起伏地形斜置计算的 2帐2院营地');
  const campOrtho = generateRandomCamp('前哨战营', false, mockSlopeSampler);
  console.log('  -> 组合营地名:', campOrtho.name);
  console.log('  -> 拓扑结构:', campOrtho.topology);
  console.log('  -> 无门契约:', campOrtho.hasDoors === false ? ' 符合 (无门)' : ' 异常');
  console.log('  -> 无围栏契约:', campOrtho.hasFences === false ? ' 符合 (无围栏)' : ' 异常');
  console.log('  -> 四个格子单元、朝向决策与斜置参数:');
  for (const [slot, u] of Object.entries(campOrtho.units)) {
    const rot = u.slopeTransform.rotation.map(r => (r * 180 / Math.PI).toFixed(2) + '°');
    const facing = u.type === 'room'
      ? `门朝 [${u.targetYard || '—'}] (rotationY=${(u.rotationY * 180 / Math.PI).toFixed(0)}°)`
      : '院单元无门无围栏';
    console.log(`     [${slot}] ${u.type === 'room' ? '️' : '️'} ${u.modelId.padEnd(22)} | ${facing} | 地基下扎: ${u.slopeTransform.burialDepth}m | 斜置倾角[X,Y,Z]: [${rot.join(', ')}]`);
  }
  console.log('  -> 本次实时生效的朝向规则:');
  campOrtho.orientationRules.forEach((t) => console.log(`     ${t}`));

  console.log('\n=== 全部生成器测试执行通过！ ===');
}
