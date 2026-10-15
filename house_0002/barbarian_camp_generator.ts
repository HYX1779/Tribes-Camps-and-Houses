export type CampSlotId = 'TL' | 'TR' | 'BL' | 'BR';

export type BarbarianHutModelId =
  | 'room_hut_tusks'
  | 'room_hut_warspears'
  | 'room_hut_patchfur'
  | 'room_hut_barricade'
  | 'room_hut_shrine';

export type BarbarianYardModelId =
  | 'yard_campfire'
  | 'yard_woodrack'
  | 'yard_dryingrack'
  | 'yard_woodtotem'
  | 'yard_weaponposts'
  | 'yard_stonework';

export type BarbarianDoorModelId =
  | 'door_woodplank'
  | 'door_boneplank'
  | 'door_leafplank';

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

export const ALL_BARBARIAN_HUT_IDS: readonly BarbarianHutModelId[] = [
  'room_hut_tusks',
  'room_hut_warspears',
  'room_hut_patchfur',
  'room_hut_barricade',
  'room_hut_shrine',
] as const;

export const ALL_BARBARIAN_YARD_IDS: readonly BarbarianYardModelId[] = [
  'yard_campfire',
  'yard_woodrack',
  'yard_dryingrack',
  'yard_woodtotem',
  'yard_weaponposts',
  'yard_stonework',
] as const;

export const ALL_BARBARIAN_DOOR_IDS: readonly BarbarianDoorModelId[] = [
  'door_woodplank',
  'door_boneplank',
  'door_leafplank',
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
      reason: '至少有 1 格必须为野蛮人茅草屋单元（不可全为旷野院落）。',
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

  // 4 屋 0 院：全部为屋，蛮族宿营要塞
  if (hutCount === 4) {
    return {
      valid: true,
      hutCount: 4,
      yardCount: 0,
      topology: '4_hut_quad_fortress',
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

  // 2. 限制最大斜置坡度（避免过于陡峭的翻转）
  const maxRad = (maxTiltDeg * Math.PI) / 180;
  tiltX = Math.max(-maxRad, Math.min(maxRad, tiltX));
  tiltZ = Math.max(-maxRad, Math.min(maxRad, tiltZ));

  // 3. 叠加野蛮人粗犷营地的天然歪斜随机感（粗狂凶猛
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
  modelId: BarbarianHutModelId | BarbarianYardModelId;
  rotationY?: number;
  
  slopeTransform?: SlopePlacementTransform;
}

export interface CampDoorAssignment {
  modelId: BarbarianDoorModelId;
  position: [number, number, number];
  rotationY?: number;
}

export interface BarbarianCampConfig {
  name: string;
  category: 'house_0002';
  topology: string;
  hasFences: false;
  hutClearingDepth: 0.3; // 屋单位 0.3m 深灰褐色垦平地面
  units: Record<CampSlotId, CampUnitAssignment>;
  door: CampDoorAssignment;
}

export function generateRandomCamp(name = '黑石血盟蛮族营地', terrainSampler?: TerrainSampler): BarbarianCampConfig {
  const validHutTopologies: CampSlotId[][] = [
    // 1 屋 (4种)
    ['TL'], ['TR'], ['BL'], ['BR'],
    // 2 屋正交 (4种)
    ['TL', 'TR'], // 北排并联
    ['BL', 'BR'], // 南排并联
    ['TL', 'BL'], // 西列并联
    ['TR', 'BR'], // 东列并联
    // 3 屋 L型 (4种)
    ['TL', 'TR', 'BL'],
    ['TL', 'TR', 'BR'],
    ['TL', 'BL', 'BR'],
    ['TR', 'BL', 'BR'],
    // 4 屋合营 (1种)
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const chosenHutSlots = validHutTopologies[Math.floor(Math.random() * validHutTopologies.length)];
  const hutSet = new Set(chosenHutSlots);

  const availableHuts = [...ALL_BARBARIAN_HUT_IDS].sort(() => Math.random() - 0.5);
  const availableYards = [...ALL_BARBARIAN_YARD_IDS].sort(() => Math.random() - 0.5);
  const doors = [...ALL_BARBARIAN_DOOR_IDS];
  const chosenDoor = doors[Math.floor(Math.random() * doors.length)];

  const units: Partial<Record<CampSlotId, CampUnitAssignment>> = {};
  let hutIdx = 0;
  let yardIdx = 0;

  for (const slotId of ['TL', 'TR', 'BL', 'BR'] as const) {
    const isHut = hutSet.has(slotId);
    const coord = CAMP_SLOT_COORDINATES[slotId];
    const worldOrigin: [number, number, number] = [coord.offsetX, 0, coord.offsetZ];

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
          isSlopeAdapted: false, // 屋单位自带 0.3m 垦平地基咬合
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

  // 门安装在主茅草屋朝向院落一侧
  const primaryHutSlot = chosenHutSlots[0];
  const hutCoord = CAMP_SLOT_COORDINATES[primaryHutSlot];
  const doorPos: [number, number, number] = [hutCoord.offsetX, 0, hutCoord.offsetZ + 3.1];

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
    units: units as Record<CampSlotId, CampUnitAssignment>,
    door: {
      modelId: chosenDoor,
      position: doorPos,
      rotationY: 0,
    },
  };
}
