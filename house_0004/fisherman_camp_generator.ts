export type CampSlotId = 'TL' | 'TR' | 'BL' | 'BR';

// 屋单位：3 种帐篷 (无门挂点)
export type FishermanTentId =
  | 'house_0004_room_1_tent_fishnet'
  | 'house_0004_room_1_tent_driedfish'
  | 'house_0004_room_1_tent_driftwood';

// 屋单位：4 种架空 0.5m 小木屋 (脚架延到
export type FishermanElevatedHutId =
  | 'house_0004_room_1_hut_harpoon'
  | 'house_0004_room_1_hut_oar'
  | 'house_0004_room_1_hut_creel'
  | 'house_0004_room_1_hut_thatch';

export type FishermanRoomModelId = FishermanTentId | FishermanElevatedHutId;

// 院单位：9 种设施 (完全无围栏)
export type FishermanYardModelId =
  | 'house_0004_yard_1_campfire'
  | 'house_0004_yard_1_stone_stove'
  | 'house_0004_yard_1_woodrack'
  | 'house_0004_yard_1_dryingrack'
  | 'house_0004_yard_1_net_rack'
  | 'house_0004_yard_1_stump_axe_spear'
  | 'house_0004_yard_1_fishing_bench'
  | 'house_0004_yard_1_water_vat'
  | 'house_0004_yard_1_coconut_bench';

// 门单位：3 种门扇 (2.2 x 2.2，支持挂接
export type FishermanDoorModelId =
  | 'house_0004_door_1_woodplank'
  | 'house_0004_door_1_net'
  | 'house_0004_door_1_leaf';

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

export const ALL_TENT_IDS: readonly FishermanTentId[] = [
  'house_0004_room_1_tent_fishnet',
  'house_0004_room_1_tent_driedfish',
  'house_0004_room_1_tent_driftwood',
] as const;

export const ALL_ELEVATED_HUT_IDS: readonly FishermanElevatedHutId[] = [
  'house_0004_room_1_hut_harpoon',
  'house_0004_room_1_hut_oar',
  'house_0004_room_1_hut_creel',
  'house_0004_room_1_hut_thatch',
] as const;

export const ALL_ROOM_IDS: readonly FishermanRoomModelId[] = [
  ...ALL_TENT_IDS,
  ...ALL_ELEVATED_HUT_IDS,
] as const;

export const ALL_YARD_IDS: readonly FishermanYardModelId[] = [
  'house_0004_yard_1_campfire',
  'house_0004_yard_1_stone_stove',
  'house_0004_yard_1_woodrack',
  'house_0004_yard_1_dryingrack',
  'house_0004_yard_1_net_rack',
  'house_0004_yard_1_stump_axe_spear',
  'house_0004_yard_1_fishing_bench',
  'house_0004_yard_1_water_vat',
  'house_0004_yard_1_coconut_bench',
] as const;

export const ALL_DOOR_IDS: readonly FishermanDoorModelId[] = [
  'house_0004_door_1_woodplank',
  'house_0004_door_1_net',
  'house_0004_door_1_leaf',
] as const;

/* 判断是否为架空 0.5m 木屋 */
export function isElevatedHut(modelId: string): modelId is FishermanElevatedHutId {
  return modelId.includes('_hut_');
}

/* 判断是否为无门挂点帐篷 */
export function isTent(modelId: string): modelId is FishermanTentId {
  return modelId.includes('_tent_');
}

/* 判断该模型是否有门挂载点 socket_door */
export function hasDoorSocket(modelId: string): boolean {
  return isElevatedHut(modelId);
}

export interface CampValidationResult {
  valid: boolean;
  roomCount: number;
  yardCount: number;
  topology: string;
  reason?: string;
}

export function validateCampLayout(slots: Record<CampSlotId, { isRoom: boolean }>): CampValidationResult {
  const roomSlots: CampSlotId[] = [];
  const yardSlots: CampSlotId[] = [];

  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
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

  // 1 屋 3 院：任意单格合法
  if (roomCount === 1) {
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_room_3_yard_${roomSlots[0].toLowerCase()}`,
    };
  }

  // 4 屋合营：全满合法
  if (roomCount === 4) {
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      topology: '4_room_compound',
    };
  }

  // 3 屋 1 院：L型自然正交连通
  if (roomCount === 3) {
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_room_1_yard_L_shape_empty_${yardSlots[0].toLowerCase()}`,
    };
  }

  // 2 屋 2 院：必须正交相邻，不可处于纯对角线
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

  // 对角线非法
  return {
    valid: false,
    roomCount: 2,
    yardCount: 2,
    topology: '2_room_diagonal_invalid',
    reason: `屋单位处于对角线 [${s1}, ${s2}]，未在上下或左右正交连通，不符合渔人聚落紧凑依附契约。`,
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
  terrainInfo?: {
    centerHeight: number;
    minHeight: number;
    maxHeight: number;
    slopeGradient: number;
  };
}

export function computeElementSlopeTransform(
  localPos: [number, number, number],
  worldOrigin: [number, number, number],
  modelId: string,
  sampler?: TerrainSampler,
  options: {
    maxTiltDeg?: number;
    naturalJitterDeg?: number;
    baseRotationY?: number;
  } = {}
): SlopePlacementTransform {
  const wx = worldOrigin[0] + localPos[0];
  const wz = worldOrigin[2] + localPos[2];

  const elevated = isElevatedHut(modelId);
  const tent = isTent(modelId);

  // 1. 无采样器时，退化为默认地平，但架空木屋保持脚
  if (!sampler) {
    return {
      position: [localPos[0], elevated ? 0.0 : localPos[1], localPos[2]],
      rotation: [0, options.baseRotationY ?? 0, 0],
      burialDepth: 0.3,
      isSlopeAdapted: false,
    };
  }

  // 2. 采样高程
  const sampleRadius = elevated ? 3.0 : 1.5;
  const hC = sampler.getHeightAt ? sampler.getHeightAt(wx, wz) : worldOrigin[1];
  const hN = sampler.getHeightAt ? sampler.getHeightAt(wx, wz - sampleRadius) : hC;
  const hS = sampler.getHeightAt ? sampler.getHeightAt(wx, wz + sampleRadius) : hC;
  const hW = sampler.getHeightAt ? sampler.getHeightAt(wx - sampleRadius, wz) : hC;
  const hE = sampler.getHeightAt ? sampler.getHeightAt(wx + sampleRadius, wz) : hC;

  const minH = Math.min(hC, hN, hS, hW, hE);
  const maxH = Math.max(hC, hN, hS, hW, hE);
  const slopeGradient = (maxH - minH) / (sampleRadius * 2);

  // 3. 计算法线与倾斜角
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

  // 4. 分类别差异化地势适配策略：
  if (elevated) {
    // 【架空 0.5m 小木屋】：依靠 -0.3m 下延
    const maxHutTilt = ((options.maxTiltDeg ?? 4) * Math.PI) / 180;
    tiltX = Math.max(-maxHutTilt, Math.min(maxHutTilt, tiltX * 0.2));
    tiltZ = Math.max(-maxHutTilt, Math.min(maxHutTilt, tiltZ * 0.2));

    // 台面放置基准高度：使最低处的桩基刚好咬入地下，台面
    const placementY = Math.max(hC, minH + 0.3) - worldOrigin[1];

    return {
      position: [localPos[0], placementY, localPos[2]],
      rotation: [tiltX, options.baseRotationY ?? 0, tiltZ],
      burialDepth: 0.3,
      isSlopeAdapted: true,
      terrainInfo: { centerHeight: hC, minHeight: minH, maxHeight: maxH, slopeGradient },
    };
  }

  // 【帐篷与院落设施】：直接依随地形斜置！
  const maxTilt = (((tent ? 14 : 18) || (options.maxTiltDeg ?? 16)) * Math.PI) / 180;
  tiltX = Math.max(-maxTilt, Math.min(maxTilt, tiltX));
  tiltZ = Math.max(-maxTilt, Math.min(maxTilt, tiltZ));

  // 叠加滨海原始部落的天然有机歪斜晃动（粗砺野性）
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

export interface CampUnitAssignment {
  slot: CampSlotId;
  type: 'room' | 'yard';
  modelId: FishermanRoomModelId | FishermanYardModelId;
  rotationY?: number;
  slopeTransform?: SlopePlacementTransform;
  door?: {
    modelId: FishermanDoorModelId;
    socketAttached: boolean;
  };
}

export interface CampConfig {
  name: string;
  category: 'house_0004';
  topology: string;
  hasFences: false;
  stiltElevation: 0.5; // 架空小木屋 0.5m 抬升
  stiltPilingDepth: 0.3; // 木屋脚架向下延伸至 -0.3m
  units: Record<CampSlotId, CampUnitAssignment>;
}

export function generateRandomCamp(name = '海潮渔人部落', terrainSampler?: TerrainSampler): CampConfig {
  const validRoomTopologies: CampSlotId[][] = [
    // 1 屋 (4种)
    ['TL'], ['TR'], ['BL'], ['BR'],
    // 2 屋正交 (4种)
    ['TL', 'TR'],
    ['BL', 'BR'],
    ['TL', 'BL'],
    ['TR', 'BR'],
    // 3 屋L型 (4种)
    ['TL', 'TR', 'BL'],
    ['TL', 'TR', 'BR'],
    ['TL', 'BL', 'BR'],
    ['TR', 'BL', 'BR'],
    // 4 屋合营 (1种)
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const pickedRooms = validRoomTopologies[Math.floor(Math.random() * validRoomTopologies.length)];
  const roomSet = new Set(pickedRooms);

  const units: Record<CampSlotId, CampUnitAssignment> = {} as any;
  const allSlots: CampSlotId[] = ['TL', 'TR', 'BL', 'BR'];

  for (const slot of allSlots) {
    const coord = CAMP_SLOT_COORDINATES[slot];
    if (roomSet.has(slot)) {
      // 随机分配帐篷或架空小木屋
      const modelId = ALL_ROOM_IDS[Math.floor(Math.random() * ALL_ROOM_IDS.length)];
      const slopeTransform = computeElementSlopeTransform(
        [0, 0, 0],
        [coord.offsetX, 0, coord.offsetZ],
        modelId,
        terrainSampler
      );

      // 若为架空木屋，且有门挂点需求，可分配门单元
      let doorAssignment: CampUnitAssignment['door'] | undefined;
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
