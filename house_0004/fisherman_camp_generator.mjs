export const CAMP_SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_TENT_IDS = [
  'house_0004_room_1_tent_fishnet',
  'house_0004_room_1_tent_driedfish',
  'house_0004_room_1_tent_driftwood',
];

export const ALL_ELEVATED_HUT_IDS = [
  'house_0004_room_1_hut_harpoon',
  'house_0004_room_1_hut_oar',
  'house_0004_room_1_hut_creel',
  'house_0004_room_1_hut_thatch',
];

export const ALL_ROOM_IDS = [
  ...ALL_TENT_IDS,
  ...ALL_ELEVATED_HUT_IDS,
];

export const ALL_YARD_IDS = [
  'house_0004_yard_1_campfire',
  'house_0004_yard_1_stone_stove',
  'house_0004_yard_1_woodrack',
  'house_0004_yard_1_dryingrack',
  'house_0004_yard_1_net_rack',
  'house_0004_yard_1_stump_axe_spear',
  'house_0004_yard_1_fishing_bench',
  'house_0004_yard_1_water_vat',
  'house_0004_yard_1_coconut_bench',
];

export const ALL_DOOR_IDS = [
  'house_0004_door_1_woodplank',
  'house_0004_door_1_net',
  'house_0004_door_1_leaf',
];

export function isElevatedHut(modelId) {
  return modelId.includes('_hut_');
}

export function isTent(modelId) {
  return modelId.includes('_tent_');
}

export function hasDoorSocket(modelId) {
  return isElevatedHut(modelId);
}

export function validateCampLayout(slots) {
  const roomSlots = [];
  const yardSlots = [];

  for (const id of ['TL', 'TR', 'BL', 'BR']) {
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
      reason: '至少有 1 格必须为屋单位（帐篷或架空小木屋，不可全为空旷院落）。',
    };
  }

  if (roomCount === 1) {
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_room_3_yard_${roomSlots[0].toLowerCase()}`,
    };
  }

  if (roomCount === 4) {
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      topology: '4_room_compound',
    };
  }

  if (roomCount === 3) {
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_room_1_yard_L_shape_empty_${yardSlots[0].toLowerCase()}`,
    };
  }

  const [s1, s2] = roomSlots;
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
      roomCount: 2,
      yardCount: 2,
      topology: `2_room_2_yard_ortho_${orientation}`,
    };
  }

  return {
    valid: false,
    roomCount: 2,
    yardCount: 2,
    topology: '2_room_diagonal_invalid',
    reason: `屋单位处于对角线 [${s1}, ${s2}]，未在上下或左右正交连通，不符合渔人聚落紧凑依附契约。`,
  };
}

export function computeElementSlopeTransform(
  localPos,
  worldOrigin,
  modelId,
  sampler,
  options = {}
) {
  const wx = worldOrigin[0] + localPos[0];
  const wz = worldOrigin[2] + localPos[2];

  const elevated = isElevatedHut(modelId);
  const tent = isTent(modelId);

  if (!sampler) {
    return {
      position: [localPos[0], elevated ? 0.0 : localPos[1], localPos[2]],
      rotation: [0, options.baseRotationY ?? 0, 0],
      burialDepth: 0.3,
      isSlopeAdapted: false,
    };
  }

  const sampleRadius = elevated ? 3.0 : 1.5;
  const hC = sampler.getHeightAt ? sampler.getHeightAt(wx, wz) : worldOrigin[1];
  const hN = sampler.getHeightAt ? sampler.getHeightAt(wx, wz - sampleRadius) : hC;
  const hS = sampler.getHeightAt ? sampler.getHeightAt(wx, wz + sampleRadius) : hC;
  const hW = sampler.getHeightAt ? sampler.getHeightAt(wx - sampleRadius, wz) : hC;
  const hE = sampler.getHeightAt ? sampler.getHeightAt(wx + sampleRadius, wz) : hC;

  const minH = Math.min(hC, hN, hS, hW, hE);
  const maxH = Math.max(hC, hN, hS, hW, hE);
  const slopeGradient = (maxH - minH) / (sampleRadius * 2);

  let nx = -(hE - hW) / (sampleRadius * 2);
  let nz = -(hS - hN) / (sampleRadius * 2);
  let ny = 1.0;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;

  if (sampler.getNormalAt) {
    const directN = sampler.getNormalAt(wx, wz);
    if (directN && directN.length === 3) {
      nx = directN[0]; ny = directN[1]; nz = directN[2];
    }
  }

  let tiltX = Math.atan2(nz, ny);
  let tiltZ = -Math.atan2(nx, ny);

  if (elevated) {
    const maxHutTilt = ((options.maxTiltDeg ?? 4) * Math.PI) / 180;
    tiltX = Math.max(-maxHutTilt, Math.min(maxHutTilt, tiltX * 0.2));
    tiltZ = Math.max(-maxHutTilt, Math.min(maxHutTilt, tiltZ * 0.2));
    const placementY = Math.max(hC, minH + 0.3) - worldOrigin[1];

    return {
      position: [localPos[0], placementY, localPos[2]],
      rotation: [tiltX, options.baseRotationY ?? 0, tiltZ],
      burialDepth: 0.3,
      isSlopeAdapted: true,
      terrainInfo: { centerHeight: hC, minHeight: minH, maxHeight: maxH, slopeGradient },
    };
  }

  const maxTilt = (((tent ? 14 : 18) || (options.maxTiltDeg ?? 16)) * Math.PI) / 180;
  tiltX = Math.max(-maxTilt, Math.min(maxTilt, tiltX));
  tiltZ = Math.max(-maxTilt, Math.min(maxTilt, tiltZ));

  const jitterDeg = options.naturalJitterDeg ?? 3;
  if (jitterDeg > 0) {
    const jitterRad = (jitterDeg * Math.PI) / 180;
    tiltX += (Math.random() * 2 - 1) * jitterRad;
    tiltZ += (Math.random() * 2 - 1) * jitterRad;
  }

  const placementY = hC - worldOrigin[1];

  return {
    position: [localPos[0], placementY, localPos[2]],
    rotation: [tiltX, options.baseRotationY ?? 0, tiltZ],
    burialDepth: 0.3,
    isSlopeAdapted: true,
    terrainInfo: { centerHeight: hC, minHeight: minH, maxHeight: maxH, slopeGradient },
  };
}

export function generateRandomCamp(name = '海潮渔人部落', terrainSampler) {
  const validRoomTopologies = [
    ['TL'], ['TR'], ['BL'], ['BR'],
    ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
    ['TL', 'TR', 'BL'], ['TL', 'TR', 'BR'], ['TL', 'BL', 'BR'], ['TR', 'BL', 'BR'],
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const pickedRooms = validRoomTopologies[Math.floor(Math.random() * validRoomTopologies.length)];
  const roomSet = new Set(pickedRooms);

  const units = {};
  const allSlots = ['TL', 'TR', 'BL', 'BR'];

  for (const slot of allSlots) {
    const coord = CAMP_SLOT_COORDINATES[slot];
    if (roomSet.has(slot)) {
      const modelId = ALL_ROOM_IDS[Math.floor(Math.random() * ALL_ROOM_IDS.length)];
      const slopeTransform = computeElementSlopeTransform(
        [0, 0, 0],
        [coord.offsetX, 0, coord.offsetZ],
        modelId,
        terrainSampler
      );

      let doorAssignment = undefined;
      if (hasDoorSocket(modelId)) {
        const doorModelId = ALL_DOOR_IDS[Math.floor(Math.random() * ALL_DOOR_IDS.length)];
        doorAssignment = {
          modelId: doorModelId,
          socketAttached: true,
        };
      }

      units[slot] = {
        slot,
        type: 'room',
        modelId,
        rotationY: 0,
        slopeTransform,
        door: doorAssignment,
      };
    } else {
      const modelId = ALL_YARD_IDS[Math.floor(Math.random() * ALL_YARD_IDS.length)];
      const slopeTransform = computeElementSlopeTransform(
        [0, 0, 0],
        [coord.offsetX, 0, coord.offsetZ],
        modelId,
        terrainSampler
      );

      units[slot] = {
        slot,
        type: 'yard',
        modelId,
        rotationY: (Math.floor(Math.random() * 4) * Math.PI) / 2,
        slopeTransform,
      };
    }
  }

  const validation = validateCampLayout({
    TL: { isRoom: roomSet.has('TL') },
    TR: { isRoom: roomSet.has('TR') },
    BL: { isRoom: roomSet.has('BL') },
    BR: { isRoom: roomSet.has('BR') },
  });

  return {
    name,
    category: 'house_0004',
    topology: validation.topology,
    hasFences: false,
    stiltElevation: 0.5,
    stiltPilingDepth: 0.3,
    units,
  };
}

// 命令行直接运行自检与演示
if (process.argv[1] && process.argv[1].endsWith('fisherman_camp_generator.mjs')) {
  console.log('=== house_0004 渔人部落营地生成器自检演示 ===\n');

  // 模拟起伏沙滩地形采样器（带坡度）
  const mockSlopeSampler = {
    getHeightAt(x, z) {
      // 模拟沿 X 方向的 10% 斜坡，伴随微小波浪起伏
      return x * 0.12 + Math.sin(z * 0.4) * 0.25;
    },
    getNormalAt(x, z) {
      const slopeX = 0.12;
      const slopeZ = Math.cos(z * 0.4) * 0.10;
      const len = Math.hypot(-slopeX, 1.0, -slopeZ);
      return [-slopeX / len, 1.0 / len, -slopeZ / len];
    },
  };

  const camp = generateRandomCamp('红树湾渔人营地', mockSlopeSampler);
  console.log(`聚落名称: ${camp.name}`);
  console.log(`类别: ${camp.category}`);
  console.log(`拓扑构型: ${camp.topology}`);
  console.log(`围栏设置: ${camp.hasFences ? '有' : '完全无围栏 (符合规范)'}`);
  console.log(`架空小木屋标高: +${camp.stiltElevation}m，脚架下延深度: -${camp.stiltPilingDepth}m\n`);

  console.log('--- 4 个 8x8 单元槽位配置与斜坡适配结果 ---');
  for (const [slot, u] of Object.entries(camp.units)) {
    const rotDeg = u.slopeTransform.rotation.map(r => (r * 180 / Math.PI).toFixed(1) + '°');
    console.log(`[${slot}] 类型: ${u.type.padEnd(4)} | 模型: ${u.modelId.padEnd(35)} | 摆放高度 Y: ${u.slopeTransform.position[1].toFixed(2)}m | 倾斜角: [${rotDeg.join(', ')}] | 门: ${u.door ? u.door.modelId : '无门挂点'}`);
  }

  console.log('\n[自检完成] 渔人部落组合生成器运行成功！');
}
