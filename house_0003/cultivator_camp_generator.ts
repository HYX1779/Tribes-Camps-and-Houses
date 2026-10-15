export type CampSlotId = 'TL' | 'TR' | 'BL' | 'BR';

/* 5 种外侧装饰不同的粗木构木屋 */
export type CultivatorHutModelId =
  | 'room_hut_grain'      // 谷穗悬挂木屋
  | 'room_hut_tools'      // 农具木架木屋
  | 'room_hut_gourds'     // 葫芦陶罐木屋
  | 'room_hut_woven'      // 编织草席木屋
  | 'room_hut_firewood';   // 柴火堆垛木屋

/* 8 种院单位 (生活设施 4 款 + 菜圃 4 款 */
export type CultivatorYardModelId =
  | 'yard_campfire'        // 篝火堆
  | 'yard_woodrack'        // 木材架
  | 'yard_dryingrack'      // 晾晒架
  | 'yard_stonework'       // 石制工具台
  | 'yard_garden_empty'    // 空菜圃
  | 'yard_garden_simple_1' // 简易菜圃1(幼苗)
  | 'yard_garden_simple_2' // 简易菜圃2(阔叶菜)
  | 'yard_garden_simple_3';// 简易菜圃3(搭架瓜豆)

/* 3 种门单位 */
export type CultivatorDoorModelId =
  | 'door_woodplank'        // 木板门
  | 'door_woodplank_fabric' // 织物装饰的木板门
  | 'door_woodplank_leaves';// 叶片装饰的木板门 (统一植物叶片单位)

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

export const ALL_HUT_IDS: readonly CultivatorHutModelId[] = [
  'room_hut_grain',
  'room_hut_tools',
  'room_hut_gourds',
  'room_hut_woven',
  'room_hut_firewood',
] as const;

export const ALL_YARD_IDS: readonly CultivatorYardModelId[] = [
  'yard_campfire',
  'yard_woodrack',
  'yard_dryingrack',
  'yard_stonework',
  'yard_garden_empty',
  'yard_garden_simple_1',
  'yard_garden_simple_2',
  'yard_garden_simple_3',
] as const;

export const ALL_GARDEN_IDS: readonly CultivatorYardModelId[] = [
  'yard_garden_empty',
  'yard_garden_simple_1',
  'yard_garden_simple_2',
  'yard_garden_simple_3',
] as const;

export const ALL_DOOR_IDS: readonly CultivatorDoorModelId[] = [
  'door_woodplank',
  'door_woodplank_fabric',
  'door_woodplank_leaves',
] as const;

/* 单元是否属于自带 0.3m 深灰褐色垦平底基的构件 */
export function hasClearingFoundation(modelId: string): boolean {
  return modelId.startsWith('room_hut_') || modelId.startsWith('yard_garden_');
}

// 起伏地势与斜置摆放自适应算法 (不写死在平面上)

export interface TerrainSampler {
  /* 获取指定世界坐标的高程 Y (米) */
  getHeightAt(x: number, z: number): number;
  /* 获取指定世界坐标的地面法线向量 [nx, ny, */
  getNormalAt?(x: number, z: number): [number, number, number];
}

export interface SlopeTransformOptions {
  /* 随坡倾斜适应度 (0.0=完全水平, 1.0=完全 */
  slopeConformity?: number;
  /* 最大允许倾角 (弧度，默认 0.32 约 18 度 */
  maxTiltAngle?: number;
  /* 随机自然偏角微扰 (弧度，默认 0.08) */
  jitterTilt?: number;
  /* 随机偏航角微扰 (弧度，默认 0.15) */
  jitterYaw?: number;
  /* 基础旋转角 (弧度) */
  baseRotationY?: number;
}

export interface ElementSlopeTransform {
  /* 世界坐标位置 [x, y, z] */
  position: [number, number, number];
  /* 欧拉旋转角 [rotX (tiltX), rotY */
  rotation: [number, number, number];
  /* 地下扎入埋深 (米) */
  burialDepth: number;
  /* 是否自带 0.3m 垦平底座 */
  hasFoundation: boolean;
  /* 四角采样地形高差信息 */
  terrainInfo: {
    centerHeight: number;
    minHeight: number;
    maxHeight: number;
    slopeGradient: number;
  };
}

export function computeElementSlopeTransform(
  centerX: number,
  centerZ: number,
  modelId: string,
  sampler?: TerrainSampler,
  options: SlopeTransformOptions = {}
): ElementSlopeTransform {
  const isFoundation = hasClearingFoundation(modelId);
  const sampleRadius = isFoundation ? 3.5 : 1.8;

  // 1. 若无地形采样器，回退到平地标准变换
  if (!sampler) {
    return {
      position: [centerX, 0, centerZ],
      rotation: [0, options.baseRotationY || 0, 0],
      burialDepth: isFoundation ? 0.3 : 0.28,
      hasFoundation: isFoundation,
      terrainInfo: { centerHeight: 0, minHeight: 0, maxHeight: 0, slopeGradient: 0 },
    };
  }

  // 2. 采样中心及四角高程
  const hC = sampler.getHeightAt(centerX, centerZ);
  const hN = sampler.getHeightAt(centerX, centerZ - sampleRadius);
  const hS = sampler.getHeightAt(centerX, centerZ + sampleRadius);
  const hW = sampler.getHeightAt(centerX - sampleRadius, centerZ);
  const hE = sampler.getHeightAt(centerX + sampleRadius, centerZ);

  const minH = Math.min(hC, hN, hS, hW, hE);
  const maxH = Math.max(hC, hN, hS, hW, hE);
  const slopeGradient = (maxH - minH) / (sampleRadius * 2);

  // 3. 计算坡度法线与倾斜角 (有限差分法)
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

  // 4. 屋单位与菜圃：自带 0.3m 深灰褐色垦平底
  if (isFoundation) {
    // 房屋基准面通常以中心高程或半开挖均值咬合坡体
    const baseY = (hC + minH) * 0.5;
    return {
      position: [centerX, baseY, centerZ],
      rotation: [0, options.baseRotationY || 0, 0],
      burialDepth: 0.3,
      hasFoundation: true,
      terrainInfo: { centerHeight: hC, minHeight: minH, maxHeight: maxH, slopeGradient },
    };
  }

  // 5. 其它院落设施（篝火、木材架、晾晒架、石器台）
  // 由法线计算俯仰角 (tiltX) 与侧倾角 (ti
  let rawTiltX = Math.atan2(nz, ny) * conformity;
  let rawTiltZ = -Math.atan2(nx, ny) * conformity;

  // 限制在合理坡度阈值内
  rawTiltX = Math.max(-maxTilt, Math.min(maxTilt, rawTiltX));
  rawTiltZ = Math.max(-maxTilt, Math.min(maxTilt, rawTiltZ));

  // 注入轻微自然野性微扰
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

// 营地拓扑与连通性校验规则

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

  // 2屋2院：必须正交相邻，禁止对角线孤立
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

// 营地程序化生成器

export interface CampUnitInstance {
  slot: CampSlotId;
  modelId: CultivatorHutModelId | CultivatorYardModelId;
  isHut: boolean;
  nameZh: string;
  slopeTransform: ElementSlopeTransform;
}

export interface CampDoorInstance {
  slot: CampSlotId;
  modelId: CultivatorDoorModelId;
  socketName: string;
  position: [number, number, number];
  rotationY: number;
}

export interface GeneratedCultivatorCamp {
  id: string;
  name: string;
  category: 'house_0003';
  topology: string;
  units: Record<CampSlotId, CampUnitInstance>;
  doors: Partial<Record<CampSlotId, CampDoorInstance>>;
  door: CampDoorInstance;
  manifest: {
    hutCount: number;
    yardCount: number;
    hasGarden: boolean;
    fenceless: true;
  };
}

export function generateRandomCamp(
  campName = '原始耕作者自给农营',
  sampler?: TerrainSampler,
  options: { preferredHutCount?: number; preferredDoorId?: CultivatorDoorModelId } = {}
): GeneratedCultivatorCamp {
  const hutCount = options.preferredHutCount ?? (1 + Math.floor(Math.random() * 3)); // 1, 2, 3
  const slots: Record<CampSlotId, { isHut: boolean }> = {
    TL: { isHut: false },
    TR: { isHut: false },
    BL: { isHut: false },
    BR: { isHut: false },
  };

  if (hutCount === 1) {
    slots.TL.isHut = true;
  } else if (hutCount === 2) {
    // 随机选择正交相邻的两格
    const pairs: [CampSlotId, CampSlotId][] = [
      ['TL', 'TR'],
      ['BL', 'BR'],
      ['TL', 'BL'],
      ['TR', 'BR'],
    ];
    const pair = pairs[Math.floor(Math.random() * pairs.length)];
    slots[pair[0]].isHut = true;
    slots[pair[1]].isHut = true;
  } else if (hutCount === 3) {
    const yardCandidates: CampSlotId[] = ['BR', 'BL', 'TR'];
    const chosenYard = yardCandidates[Math.floor(Math.random() * yardCandidates.length)];
    for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
      slots[id].isHut = id !== chosenYard;
    }
  } else {
    for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
      slots[id].isHut = true;
    }
  }

  const validation = validateCampLayout(slots);
  const hutPool = [...ALL_HUT_IDS].sort(() => Math.random() - 0.5);
  const yardPool = [...ALL_YARD_IDS].sort(() => Math.random() - 0.5);

  const units: Partial<Record<CampSlotId, CampUnitInstance>> = {};
  let hutIdx = 0;
  let yardIdx = 0;
  let hasGarden = false;

  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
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
  const doors: Partial<Record<CampSlotId, CampDoorInstance>> = {};
  for (const [id, unit] of Object.entries(units) as [CampSlotId, CampUnitInstance][]) {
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
    slot: 'TL' as CampSlotId,
    modelId: options.preferredDoorId ?? ALL_DOOR_IDS[0],
    socketName: 'socket_door',
    position: [-4, 0, -1.72] as [number, number, number],
    rotationY: 0,
  };

  return {
    id: `camp_${Date.now()}`,
    name: campName,
    category: 'house_0003',
    topology: validation.topology,
    units: units as Record<CampSlotId, CampUnitInstance>,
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
