export const CAMP_SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_HUT_IDS = [
  'room_hut_grain',
  'room_hut_tools',
  'room_hut_gourds',
  'room_hut_woven',
  'room_hut_firewood',
];

export const ALL_YARD_IDS = [
  'yard_campfire',
  'yard_woodrack',
  'yard_dryingrack',
  'yard_stonework',
  'yard_garden_empty',
  'yard_garden_simple_1',
  'yard_garden_simple_2',
  'yard_garden_simple_3',
];

export const ALL_GARDEN_IDS = [
  'yard_garden_empty',
  'yard_garden_simple_1',
  'yard_garden_simple_2',
  'yard_garden_simple_3',
];

export const ALL_DOOR_IDS = [
  'door_woodplank',
  'door_woodplank_fabric',
  'door_woodplank_leaves',
];

export function hasClearingFoundation(modelId) {
  return modelId.startsWith('room_hut_') || modelId.startsWith('yard_garden_');
}

export function computeElementSlopeTransform(centerX, centerZ, modelId, sampler, options = {}) {
  const isFoundation = hasClearingFoundation(modelId);
  const sampleRadius = isFoundation ? 3.5 : 1.8;

  if (!sampler) {
    return {
      position: [centerX, 0, centerZ],
      rotation: [0, options.baseRotationY || 0, 0],
      burialDepth: isFoundation ? 0.3 : 0.28,
      hasFoundation: isFoundation,
      terrainInfo: { centerHeight: 0, minHeight: 0, maxHeight: 0, slopeGradient: 0 },
    };
  }

  const hC = sampler.getHeightAt(centerX, centerZ);
  const hN = sampler.getHeightAt(centerX, centerZ - sampleRadius);
  const hS = sampler.getHeightAt(centerX, centerZ + sampleRadius);
  const hW = sampler.getHeightAt(centerX - sampleRadius, centerZ);
  const hE = sampler.getHeightAt(centerX + sampleRadius, centerZ);

  const minH = Math.min(hC, hN, hS, hW, hE);
  const maxH = Math.max(hC, hN, hS, hW, hE);
  const slopeGradient = (maxH - minH) / (sampleRadius * 2);

  let nx = -(hE - hW) / (sampleRadius * 2);
  let nz = -(hS - hN) / (sampleRadius * 2);
  let ny = 1.0;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;

  if (sampler.getNormalAt) {
    const directN = sampler.getNormalAt(centerX, centerZ);
    if (directN && directN.length === 3) {
      nx = directN[0]; ny = directN[1]; nz = directN[2];
    }
  }

  const conformity = options.slopeConformity ?? (isFoundation ? 0.0 : 0.85);
  const maxTilt = options.maxTiltAngle ?? 0.32;
  const jitterTilt = options.jitterTilt ?? 0.05;
  const jitterYaw = options.jitterYaw ?? 0.12;

  if (isFoundation) {
    const baseY = (hC + minH) * 0.5;
    return {
      position: [centerX, baseY, centerZ],
      rotation: [0, options.baseRotationY || 0, 0],
      burialDepth: 0.3,
      hasFoundation: true,
      terrainInfo: { centerHeight: hC, minHeight: minH, maxHeight: maxH, slopeGradient },
    };
  }

  let rawTiltX = Math.atan2(nz, ny) * conformity;
  let rawTiltZ = -Math.atan2(nx, ny) * conformity;

  rawTiltX = Math.max(-maxTilt, Math.min(maxTilt, rawTiltX));
  rawTiltZ = Math.max(-maxTilt, Math.min(maxTilt, rawTiltZ));

  const pseudoRand = Math.sin(centerX * 12.9898 + centerZ * 78.233);
  const tiltX = rawTiltX + (pseudoRand * 2 - 1) * jitterTilt;
  const tiltZ = rawTiltZ + ((pseudoRand * 3) % 2 - 1) * jitterTilt;
  const yaw = (options.baseRotationY || 0) + pseudoRand * jitterYaw;

  return {
    position: [centerX, hC, centerZ],
    rotation: [tiltX, yaw, tiltZ],
    burialDepth: 0.3,
    hasFoundation: false,
    terrainInfo: { centerHeight: hC, minHeight: minH, maxHeight: maxH, slopeGradient },
  };
}

export function validateCampLayout(slots) {
  const hutSlots = [];
  const yardSlots = [];

  for (const id of ['TL', 'TR', 'BL', 'BR']) {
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
      topology: '0_hut_invalid',
      reason: '至少有 1 格必须为木屋单元。',
    };
  }

  if (hutCount === 1) {
    return {
      valid: true,
      hutCount: 1,
      yardCount: 3,
      topology: `1_hut_3_yard_${hutSlots[0].toLowerCase()}`,
    };
  }

  if (hutCount === 4) {
    return {
      valid: true,
      hutCount: 4,
      yardCount: 0,
      topology: '4_hut_quad_camp',
    };
  }

  if (hutCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      hutCount: 3,
      yardCount: 1,
      topology: `3_hut_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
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
      topology: `2_hut_2_yard_ortho_${orientation}`,
    };
  }

  return {
    valid: false,
    hutCount: 2,
    yardCount: 2,
    topology: '2_hut_2_yard_diagonal_disconnected',
    reason: `两座木屋处于对角孤立位置 (${s1} 与 ${s2})，破坏了正交连通性。`,
  };
}

export function generateRandomCamp(campName = '原始耕作者自给农营', sampler, options = {}) {
  const hutCount = options.preferredHutCount ?? (1 + Math.floor(Math.random() * 3));
  const slots = {
    TL: { isHut: false },
    TR: { isHut: false },
    BL: { isHut: false },
    BR: { isHut: false },
  };

  if (hutCount === 1) {
    slots.TL.isHut = true;
  } else if (hutCount === 2) {
    const pairs = [
      ['TL', 'TR'],
      ['BL', 'BR'],
      ['TL', 'BL'],
      ['TR', 'BR'],
    ];
    const pair = pairs[Math.floor(Math.random() * pairs.length)];
    slots[pair[0]].isHut = true;
    slots[pair[1]].isHut = true;
  } else if (hutCount === 3) {
    const yardCandidates = ['BR', 'BL', 'TR'];
    const chosenYard = yardCandidates[Math.floor(Math.random() * yardCandidates.length)];
    for (const id of ['TL', 'TR', 'BL', 'BR']) {
      slots[id].isHut = id !== chosenYard;
    }
  } else {
    for (const id of ['TL', 'TR', 'BL', 'BR']) {
      slots[id].isHut = true;
    }
  }

  const validation = validateCampLayout(slots);
  const hutPool = [...ALL_HUT_IDS].sort(() => Math.random() - 0.5);
  const yardPool = [...ALL_YARD_IDS].sort(() => Math.random() - 0.5);

  const units = {};
  let hutIdx = 0;
  let yardIdx = 0;
  let hasGarden = false;

  for (const id of ['TL', 'TR', 'BL', 'BR']) {
    const isHut = slots[id].isHut;
    const modelId = isHut ? hutPool[hutIdx++ % hutPool.length] : yardPool[yardIdx++ % yardPool.length];
    if (modelId.startsWith('yard_garden_')) hasGarden = true;

    const coord = CAMP_SLOT_COORDINATES[id];
    const slopeTransform = computeElementSlopeTransform(coord.offsetX, coord.offsetZ, modelId, sampler);

    units[id] = {
      slot: id,
      modelId,
      isHut,
      nameZh: modelId,
      slopeTransform,
    };
  }

  // 门放置逻辑：为每座木屋生成独属门扇，严格对齐其 s
  const doors = {};
  for (const [id, unit] of Object.entries(units)) {
    if (unit.isHut) {
      const coord = CAMP_SLOT_COORDINATES[id];
      const hutDoorId = options.preferredDoorId ?? ALL_DOOR_IDS[Math.floor(Math.random() * ALL_DOOR_IDS.length)];
      doors[id] = {
        slot: id,
        modelId: hutDoorId,
        socketName: 'socket_door',
        position: [coord.offsetX, 0, coord.offsetZ + 2.28],
        rotationY: 0,
      };
    }
  }

  const primaryDoor = Object.values(doors)[0] ?? {
    slot: 'TL',
    modelId: options.preferredDoorId ?? ALL_DOOR_IDS[0],
    socketName: 'socket_door',
    position: [-4, 0, -1.72],
    rotationY: 0,
  };

  return {
    id: `camp_${Date.now()}`,
    name: campName,
    category: 'house_0003',
    topology: validation.topology,
    units,
    doors,
    door: primaryDoor,
    manifest: {
      hutCount: validation.hutCount,
      yardCount: validation.yardCount,
      hasGarden,
      fenceless: true,
    },
  };
}

// CLI 运行测试演示 (斜坡采样与自适应计算)
if (process.argv[1]?.endsWith('cultivator_camp_generator.mjs')) {
  console.log('=== 测试 house_0003 原始耕作者营地生成器 (起伏地势斜置适配) ===\n');

  // 模拟起伏山坡地形 (西高东低，微起伏山麓)
  const mockTerrain = {
    getHeightAt(x, z) {
      return -x * 0.08 + Math.sin(z * 0.2) * 0.35 + 1.2;
    },
  };

  const camp = generateRandomCamp('青禾山麓原始拓荒营', mockTerrain, { preferredHutCount: 2 });
  console.log(`[营地生成成功]`);
  console.log(`名称: ${camp.name}`);
  console.log(`拓扑模式: ${camp.topology}`);
  console.log(`围栏状态: ${camp.manifest.fenceless ? '完全无围栏 (开阔田园)' : '有围栏'}`);
  console.log(`门样式: ${camp.door.modelId}`);
  console.log('\n--- 各槽位单元斜置与地基采样结果 ---');
  for (const [slot, unit] of Object.entries(camp.units)) {
    const t = unit.slopeTransform;
    console.log(
      `[${slot}] ${unit.modelId.padEnd(20)} | 自带0.3m垦平基座: ${String(t.hasFoundation).padEnd(5)} | ` +
      `高度 Y: ${t.position[1].toFixed(2)}m | ` +
      `倾斜角 [X:${t.rotation[0].toFixed(3)}, Z:${t.rotation[2].toFixed(3)}]`
    );
  }
}
