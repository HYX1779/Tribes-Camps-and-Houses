export type CampSlotId = 'TL' | 'TR' | 'BL' | 'BR';

export type HutModelId =
  | 'room_hut_antler'
  | 'room_hut_totem'
  | 'room_hut_pelts'
  | 'room_hut_herbs'
  | 'room_hut_firepot';

export type CampYardModelId =
  | 'yard_campfire'
  | 'yard_woodrack'
  | 'yard_dryingrack'
  | 'yard_haystack'
  | 'yard_tether'
  | 'yard_stonework';

export type CampDoorModelId =
  | 'door_grass'
  | 'door_woodplank';

export interface CampSlotCoordinate {
  col: number; // 0 或 1
  row: number; // 0 或 1
  offsetX: number;
  offsetZ: number;
}

export const CAMP_SLOT_COORDINATES: Record<CampSlotId, CampSlotCoordinate> = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_HUT_IDS: readonly HutModelId[] = [
  'room_hut_antler',
  'room_hut_totem',
  'room_hut_pelts',
  'room_hut_herbs',
  'room_hut_firepot',
] as const;

export const ALL_CAMP_YARD_IDS: readonly CampYardModelId[] = [
  'yard_campfire',
  'yard_woodrack',
  'yard_dryingrack',
  'yard_haystack',
  'yard_tether',
  'yard_stonework',
] as const;

export const ALL_CAMP_DOOR_IDS: readonly CampDoorModelId[] = [
  'door_grass',
  'door_woodplank',
] as const;

export interface CampValidationResult {
  valid: boolean;
  hutCount: number;
  yardCount: number;
  topology: string;
  reason?: string;
}

export function validateCampLayout(slots: Record<CampSlotId, { isHut: boolean }>): CampValidationResult {
  const hutSlots: CampSlotId[] = [];
  const yardSlots: CampSlotId[] = [];

  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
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
      reason: '至少有 1 格必须为茅草屋单元（不可全为旷野院落）。',
    };
  }

  // 1 屋 3 院：任意单格合法
  if (hutCount === 1) {
    return {
      valid: true,
      hutCount: 1,
      yardCount: 3,
      topology: `1_hut_3_yard_${hutSlots[0].toLowerCase()}`,
    };
  }

  // 4 屋 0 院：全部为屋，紧密合营
  if (hutCount === 4) {
    return {
      valid: true,
      hutCount: 4,
      yardCount: 0,
      topology: '4_hut_quad_camp',
    };
  }

  // 3 屋 1 院：L型正交连通环抱
  if (hutCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      hutCount: 3,
      yardCount: 1,
      topology: `3_hut_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
    };
  }

  // 2 屋 2 院：正交相连校验（禁止对角线）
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

  // 对角线非法
  return {
    valid: false,
    hutCount: 2,
    yardCount: 2,
    topology: '2_hut_diagonal_invalid',
    reason: `茅草屋处于对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合聚落布局契约。`,
  };
}

export interface TerrainSampler {
  /* 获取世界坐标 (x, z) 处的高程 Y */
  getHeightAt?: (x: number, z: number) => number;
  /* 获取世界坐标 (x, z) 处的地面法线向量 [n */
  getNormalAt?: (x: number, z: number) => [number, number, number];
}

export interface SlopePlacementTransform {
  position: [number, number, number];
  rotation: [number, number, number]; // [tiltX, rotY, tiltZ]
  burialDepth: number; // 深入地下深度 (m)，默认 0.3m
  isSlopeAdapted: boolean; // 是否已进行起伏地势适配
}

export function computeElementSlopeTransform(
  localPos: [number, number, number],
  worldOrigin: [number, number, number],
  sampler?: TerrainSampler,
  maxTiltDeg = 15,
  naturalJitterDeg = 4
): SlopePlacementTransform {
  const wx = worldOrigin[0] + localPos[0];
  const wz = worldOrigin[2] + localPos[2];

  let groundY = worldOrigin[1] + localPos[1];
  let tiltX = 0;
  let tiltZ = 0;
  let isSlopeAdapted = false;

  // 1. 若提供了地形法线采样
  if (sampler?.getNormalAt) {
    const [nx, ny, nz] = sampler.getNormalAt(wx, wz);
    // 根据法线倾斜角度计算俯仰与侧倾
    tiltX = Math.atan2(nz, ny);
    tiltZ = -Math.atan2(nx, ny);
    isSlopeAdapted = true;
  } else if (sampler?.getHeightAt) {
    // 通过高程差有限元差分估算法线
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

  // 2. 限制最大斜置坡度（避免过于极端的倒立）
  const maxRad = (maxTiltDeg * Math.PI) / 180;
  tiltX = Math.max(-maxRad, Math.min(maxRad, tiltX));
  tiltZ = Math.max(-maxRad, Math.min(maxRad, tiltZ));

  // 3. 叠加远古原始营地的天然歪斜随机感（不僵硬、充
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

export interface CampUnitAssignment {
  slot: CampSlotId;
  type: 'hut' | 'yard';
  modelId: HutModelId | CampYardModelId;
  rotationY?: number;
  
  slopeTransform?: SlopePlacementTransform;
}

export interface CampDoorAssignment {
  modelId: CampDoorModelId;
  position: [number, number, number];
  rotationY?: number;
}

export interface CampConfig {
  name: string;
  category: 'house_0001';
  topology: string;
  hasFences: false;
  hutClearingDepth: 0.3; // 屋单位 0.3m 深灰褐色垦平地面
  units: Record<CampSlotId, CampUnitAssignment>;
  door: CampDoorAssignment;
}

export function generateRandomCamp(name = '远古猎人营地', terrainSampler?: TerrainSampler): CampConfig {
  const validHutTopologies: CampSlotId[][] = [
    // 1 屋 (4种)
    ['TL'], ['TR'], ['BL'], ['BR'],
    // 2 屋正交 (4种)
    ['TL', 'TR'], // 北排并联
    ['BL', 'BR'], // 南排并联
    ['TL', 'BL'], // 西列并联
    ['TR', 'BR'], // 东列并联
    // 3 屋L型 (4种)
    ['TL', 'TR', 'BL'],
    ['TL', 'TR', 'BR'],
    ['TL', 'BL', 'BR'],
    ['TR', 'BL', 'BR'],
    // 4 屋合营 (1种)
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const pickedHuts = validHutTopologies[Math.floor(Math.random() * validHutTopologies.length)];
  const hutSet = new Set(pickedHuts);

  const units: Record<CampSlotId, CampUnitAssignment> = {} as any;
  const allSlots: CampSlotId[] = ['TL', 'TR', 'BL', 'BR'];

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
      // 计算院落斜置适配变换（不写死在水平面上）
      const slopeTransform = computeElementSlopeTransform(
        [0, 0, 0],
        [coord.offsetX, 0, coord.offsetZ],
        terrainSampler,
        12, // 最大 12 度坡
        3   // ±3 度自然歪斜
      );
      units[slot] = {
        slot,
        type: 'yard',
        modelId,
        rotationY: (Math.floor(Math.random() * 4) * Math.PI) / 2, // 随机 90 度旋转朝向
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

  // 门设置：草门或木板门通往内院
  const doorId: CampDoorModelId = Math.random() > 0.5 ? 'door_grass' : 'door_woodplank';
  let doorPosition: [number, number, number] = [-4, 0, -0.9];
  let doorRotationY = 0;

  if (validation.yardCount > 0) {
    const doorPriorities = [
      { hut: 'TL' as CampSlotId, yard: 'BL' as CampSlotId, pos: [-4, 0, -0.9] as [number, number, number], rot: 0 },
      { hut: 'TR' as CampSlotId, yard: 'BR' as CampSlotId, pos: [4, 0, -0.9] as [number, number, number], rot: 0 },
      { hut: 'TL' as CampSlotId, yard: 'TR' as CampSlotId, pos: [-0.9, 0, -4] as [number, number, number], rot: Math.PI / 2 },
      { hut: 'TR' as CampSlotId, yard: 'TL' as CampSlotId, pos: [0.9, 0, -4] as [number, number, number], rot: -Math.PI / 2 },
      { hut: 'BL' as CampSlotId, yard: 'BR' as CampSlotId, pos: [-0.9, 0, 4] as [number, number, number], rot: Math.PI / 2 },
      { hut: 'BR' as CampSlotId, yard: 'BL' as CampSlotId, pos: [0.9, 0, 4] as [number, number, number], rot: -Math.PI / 2 },
      { hut: 'BL' as CampSlotId, yard: 'TL' as CampSlotId, pos: [-4, 0, 0.9] as [number, number, number], rot: Math.PI },
      { hut: 'BR' as CampSlotId, yard: 'TR' as CampSlotId, pos: [4, 0, 0.9] as [number, number, number], rot: Math.PI },
    ];
    for (const p of doorPriorities) {
      if (hutSet.has(p.hut) && !hutSet.has(p.yard)) {
        doorPosition = p.pos;
        doorRotationY = p.rot;
        break;
      }
    }
  } else {
    doorPosition = [-4, 0, 7.1]; // 4屋合营正南主门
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
