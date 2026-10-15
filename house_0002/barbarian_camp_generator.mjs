import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CAMP_SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_BARBARIAN_HUT_IDS = [
  'room_hut_tusks',
  'room_hut_warspears',
  'room_hut_patchfur',
  'room_hut_barricade',
  'room_hut_shrine',
];

export const ALL_BARBARIAN_YARD_IDS = [
  'yard_campfire',
  'yard_woodrack',
  'yard_dryingrack',
  'yard_woodtotem',
  'yard_weaponposts',
  'yard_stonework',
];

export const ALL_BARBARIAN_DOOR_IDS = [
  'door_woodplank',
  'door_boneplank',
  'door_leafplank',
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
      topology: '4_hut_quad_fortress',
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

  // 2 屋 2 院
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
    reason: `茅草屋处于对角线 [${s1}, ${s2}]，未在正交方向相连。`,
  };
}

export function computeElementSlopeTransform(
  localPos,
  worldOrigin,
  sampler,
  maxTiltDeg = 15,
  naturalJitterDeg = 4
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
    rotation: [
      parseFloat(tiltX.toFixed(4)),
      0,
      parseFloat(tiltZ.toFixed(4)),
    ],
    burialDepth: 0.3,
    isSlopeAdapted,
  };
}

export function generateRandomCamp(name = '黑石血盟蛮族营地', terrainSampler) {
  const validHutTopologies = [
    ['TL'], ['TR'], ['BL'], ['BR'],
    ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
    ['TL', 'TR', 'BL'], ['TL', 'TR', 'BR'], ['TL', 'BL', 'BR'], ['TR', 'BL', 'BR'],
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const chosenHutSlots = validHutTopologies[Math.floor(Math.random() * validHutTopologies.length)];
  const hutSet = new Set(chosenHutSlots);

  const availableHuts = [...ALL_BARBARIAN_HUT_IDS].sort(() => Math.random() - 0.5);
  const availableYards = [...ALL_BARBARIAN_YARD_IDS].sort(() => Math.random() - 0.5);
  const doors = [...ALL_BARBARIAN_DOOR_IDS];
  const chosenDoor = doors[Math.floor(Math.random() * doors.length)];

  const units = {};
  let hutIdx = 0;
  let yardIdx = 0;

  for (const slotId of ['TL', 'TR', 'BL', 'BR']) {
    const isHut = hutSet.has(slotId);
    const coord = CAMP_SLOT_COORDINATES[slotId];
    const worldOrigin = [coord.offsetX, 0, coord.offsetZ];

    if (isHut) {
      const modelId = availableHuts[hutIdx % availableHuts.length];
      hutIdx++;
      units[slotId] = {
        slot: slotId,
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
      const modelId = availableYards[yardIdx % availableYards.length];
      yardIdx++;
      const slopeTransform = computeElementSlopeTransform([0, 0, 0], worldOrigin, terrainSampler);
      units[slotId] = {
        slot: slotId,
        type: 'yard',
        modelId,
        rotationY: Math.floor(Math.random() * 4) * (Math.PI / 2),
        slopeTransform,
      };
    }
  }

  const primaryHutSlot = chosenHutSlots[0];
  const hutCoord = CAMP_SLOT_COORDINATES[primaryHutSlot];
  const doorPos = [hutCoord.offsetX, 0, hutCoord.offsetZ + 3.1];

  const validation = validateCampLayout({
    TL: { isHut: hutSet.has('TL') },
    TR: { isHut: hutSet.has('TR') },
    BL: { isHut: hutSet.has('BL') },
    BR: { isHut: hutSet.has('BR') },
  });

  return {
    name,
    category: 'house_0002',
    topology: validation.topology,
    hasFences: false,
    hutClearingDepth: 0.3,
    units,
    door: {
      modelId: chosenDoor,
      position: doorPos,
      rotationY: 0,
    },
  };
}

// 命令行直接测试执行
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('=== [house_0002] 野蛮人营地生成器自测 ===');

  // 模拟起伏山坡地形 (8% 坡度，北高南低)
  const mockHillSlopeSampler = {
    getHeightAt: (x, z) => 2.5 - z * 0.08 + Math.sin(x * 0.3) * 0.2,
    getNormalAt: (x, z) => {
      const slopeZ = -0.08;
      const slopeX = Math.cos(x * 0.3) * 0.06;
      const len = Math.hypot(slopeX, 1.0, slopeZ);
      return [-slopeX / len, 1.0 / len, -slopeZ / len];
    },
  };

  const camp = generateRandomCamp('赤石山谷野蛮人聚落', mockHillSlopeSampler);
  console.log(`营地名称: ${camp.name}`);
  console.log(`营地类别: ${camp.category}`);
  console.log(`拓扑构型: ${camp.topology}`);
  console.log(`无围栏契约: hasFences = ${camp.hasFences}`);
  console.log(`垦平地基深度: hutClearingDepth = ${camp.hutClearingDepth}m`);
  console.log(`安装门: ${camp.door.modelId} at [${camp.door.position}]`);
  console.log('\n各单元配置及斜置姿态:');
  for (const [slot, unit] of Object.entries(camp.units)) {
    console.log(`  [${slot}] ${unit.type.toUpperCase()}: ${unit.modelId} | 倾斜角 [X,Z]: [${unit.slopeTransform.rotation[0]} rad, ${unit.slopeTransform.rotation[2]} rad] | 下扎: ${unit.slopeTransform.burialDepth}m`);
  }
}
