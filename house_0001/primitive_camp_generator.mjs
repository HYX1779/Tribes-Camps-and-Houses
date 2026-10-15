export const CAMP_SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_HUT_IDS = [
  'room_hut_antler',
  'room_hut_totem',
  'room_hut_pelts',
  'room_hut_herbs',
  'room_hut_firepot',
];

export const ALL_CAMP_YARD_IDS = [
  'yard_campfire',
  'yard_woodrack',
  'yard_dryingrack',
  'yard_haystack',
  'yard_tether',
  'yard_stonework',
];

export const ALL_CAMP_DOOR_IDS = [
  'door_grass',
  'door_woodplank',
];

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
      reason: '至少有 1 格必须为茅草屋单元。',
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
    topology: '2_hut_diagonal_invalid',
    reason: `茅草屋处于对角线 [${s1}, ${s2}]，未在上下或左右正交相连。`,
  };
}

export function computeElementSlopeTransform(localPos, worldOrigin, sampler, maxTiltDeg = 15, naturalJitterDeg = 4) {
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

export function generateRandomCamp(name = '远古猎人营地', terrainSampler) {
  const validHutTopologies = [
    ['TL'], ['TR'], ['BL'], ['BR'],
    ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
    ['TL', 'TR', 'BL'], ['TL', 'TR', 'BR'], ['TL', 'BL', 'BR'], ['TR', 'BL', 'BR'],
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const pickedHuts = validHutTopologies[Math.floor(Math.random() * validHutTopologies.length)];
  const hutSet = new Set(pickedHuts);

  const units = {};
  const allSlots = ['TL', 'TR', 'BL', 'BR'];

  for (const slot of allSlots) {
    const coord = CAMP_SLOT_COORDINATES[slot];
    if (hutSet.has(slot)) {
      const modelId = ALL_HUT_IDS[Math.floor(Math.random() * ALL_HUT_IDS.length)];
      units[slot] = {
        slot,
        type: 'hut',
        modelId,
        rotationY: 0,
        slopeTransform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          burialDepth: 0.3,
          isSlopeAdapted: false,
        },
      };
    } else {
      const modelId = ALL_CAMP_YARD_IDS[Math.floor(Math.random() * ALL_CAMP_YARD_IDS.length)];
      const slopeTransform = computeElementSlopeTransform(
        [0, 0, 0],
        [coord.offsetX, 0, coord.offsetZ],
        terrainSampler,
        12,
        3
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
    TL: { isHut: hutSet.has('TL') },
    TR: { isHut: hutSet.has('TR') },
    BL: { isHut: hutSet.has('BL') },
    BR: { isHut: hutSet.has('BR') },
  });

  const doorId = Math.random() > 0.5 ? 'door_grass' : 'door_woodplank';
  let doorPosition = [-4, 0, -0.9];
  let doorRotationY = 0;

  if (validation.yardCount > 0) {
    const doorPriorities = [
      { hut: 'TL', yard: 'BL', pos: [-4, 0, -0.9], rot: 0 },
      { hut: 'TR', yard: 'BR', pos: [4, 0, -0.9], rot: 0 },
      { hut: 'TL', yard: 'TR', pos: [-0.9, 0, -4], rot: Math.PI / 2 },
      { hut: 'TR', yard: 'TL', pos: [0.9, 0, -4], rot: -Math.PI / 2 },
      { hut: 'BL', yard: 'BR', pos: [-0.9, 0, 4], rot: Math.PI / 2 },
      { hut: 'BR', yard: 'BL', pos: [0.9, 0, 4], rot: -Math.PI / 2 },
      { hut: 'BL', yard: 'TL', pos: [-4, 0, 0.9], rot: Math.PI },
      { hut: 'BR', yard: 'TR', pos: [4, 0, 0.9], rot: Math.PI },
    ];
    for (const p of doorPriorities) {
      if (hutSet.has(p.hut) && !hutSet.has(p.yard)) {
        doorPosition = p.pos;
        doorRotationY = p.rot;
        break;
      }
    }
  } else {
    doorPosition = [-4, 0, 7.1];
  }

  return {
    name,
    category: 'house_0001',
    topology: validation.topology,
    hasFences: false,
    hutClearingDepth: 0.3,
    units,
    door: {
      modelId: doorId,
      position: doorPosition,
      rotationY: doorRotationY,
    },
  };
}

// CLI 演示
if (process.argv[1]?.endsWith('primitive_camp_generator.mjs')) {
  console.log('=== 随机生成原始人营地 (house_0001) 配置演示 ===\n');
  const camp = generateRandomCamp('赤石山谷部落营地', {
    // 模拟 5 度微坡起伏地形
    getHeightAt: (x, z) => Math.sin(x * 0.1) * 0.4 + Math.cos(z * 0.1) * 0.3,
    getNormalAt: (x, z) => [0.08, 0.98, -0.1],
  });
  console.log(JSON.stringify(camp, null, 2));
}
