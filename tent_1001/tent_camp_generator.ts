export type CampSlotId = 'TL' | 'TR' | 'BL' | 'BR';

/* 朝向方位名 */
export type CardinalFace = 'south' | 'north' | 'east' | 'west';

/* 格位 → 列行坐标（col 向东为 +1，row */
export interface SlotGridCoord {
  col: number;
  row: number;
}

export const SLOT_GRID: Record<CampSlotId, SlotGridCoord> = {
  TL: { col: 0, row: 0 },
  TR: { col: 1, row: 0 },
  BL: { col: 0, row: 1 },
  BR: { col: 1, row: 1 },
};

export const ALL_SLOTS: readonly CampSlotId[] = ['TL', 'TR', 'BL', 'BR'] as const;

export const FACES: Record<CardinalFace, { rotY: number; normal: { dCol: number; dRow: number }; priority: number }> = {
  south: { rotY: 0, normal: { dCol: 0, dRow: 1 }, priority: 0 },
  east: { rotY: Math.PI / 2, normal: { dCol: 1, dRow: 0 }, priority: 1 },
  west: { rotY: -Math.PI / 2, normal: { dCol: -1, dRow: 0 }, priority: 1 },
  north: { rotY: Math.PI, normal: { dCol: 0, dRow: -1 }, priority: 2 },
};

export interface RoomOrientationPlan {
  slot: CampSlotId;
  unitId: string;
  /* 门脸朝向的方位；无相邻院时为 null */
  face: CardinalFace | null;
  /* 该屋单元的 Y 轴旋转角（弧度） */
  rotY: number;
  
  targetYard: CampSlotId | null;
  hasDoor: boolean;
}

/* 一套 2x2 配置的完整排布决策 */
export interface OrientationLayout {
  roomSlots: CampSlotId[];
  yardSlots: CampSlotId[];
  
  merged: boolean;
  rooms: RoomOrientationPlan[];
  mergedLargeTent: { index: number; modelId: string | null } | null;
  largeTentIndex: number;
  mainDoor: {
    slot: CampSlotId | 'MERGED';
    face: CardinalFace;
    rotY: number;
    isOutward: boolean;
    targetYard: CampSlotId | null;
  } | null;
  
  hasFences: false;
  /* 中文规则日志，可直接渲染到检视器「装配规则」面板 */
  orientationRules: string[];
}

/* 8 种装饰不同的三角形行军帐篷 (屋单位) */
export type TriangularTentModelId =
  | 'room_tent_scout'
  | 'room_tent_spear'
  | 'room_tent_archery'
  | 'room_tent_guard'
  | 'room_tent_banner'
  | 'room_tent_medic'
  | 'room_tent_provisions'
  | 'room_tent_baggage';

/* 3 种 16x16 大帐模型 (当四个格子全为屋单 */
export type LargeTentModelId =
  | 'tent_large_command'
  | 'tent_large_general'
  | 'tent_large_armory';

export type TentRoomModelId = TriangularTentModelId | LargeTentModelId;

/* 11 种生活与劳作院单位 */
export type TentYardModelId =
  | 'yard_campfire'
  | 'yard_pot_campfire'
  | 'yard_weapon_rack'
  | 'yard_polearm_rack'
  | 'yard_shield_rack'
  | 'yard_cart_empty'
  | 'yard_cart_dirt'
  | 'yard_cart_grain'
  | 'yard_workbench'
  | 'yard_unfinished_siege'
  | 'yard_damaged_arms';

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

export const ALL_TRIANGULAR_TENT_IDS: readonly TriangularTentModelId[] = [
  'room_tent_scout',
  'room_tent_spear',
  'room_tent_archery',
  'room_tent_guard',
  'room_tent_banner',
  'room_tent_medic',
  'room_tent_provisions',
  'room_tent_baggage',
] as const;

export const ALL_LARGE_TENT_IDS: readonly LargeTentModelId[] = [
  'tent_large_command',
  'tent_large_general',
  'tent_large_armory',
] as const;

export const ALL_TENT_YARD_IDS: readonly TentYardModelId[] = [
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
] as const;

export interface CampValidationResult {
  valid: boolean;
  roomCount: number;
  yardCount: number;
  topology: string;
  isLargeTentMerged: boolean; // 是否触发 4 屋合并为单一大帐
  recommendedLargeTentId?: LargeTentModelId;
  reason?: string;
  /* 通用内核给出的完整朝向决策（合法时可用） */
  orientation?: OrientationLayout;
}

/* 由「格位 + 方位」推出该方位上的正交邻格（越界返 */
export function neighborSlot(slot: CampSlotId, face: CardinalFace): CampSlotId | null {
  const g = SLOT_GRID[slot];
  const f = FACES[face];
  if (!g || !f) return null;
  const col = g.col + f.normal.dCol;
  const row = g.row + f.normal.dRow;
  for (const s of ALL_SLOTS) {
    if (SLOT_GRID[s].col === col && SLOT_GRID[s].row === row) return s;
  }
  return null;
}

/* 两个格位是否正交相邻（曼哈顿距离 1） */
export function areOrthoAdjacent(a: CampSlotId, b: CampSlotId): boolean {
  const ga = SLOT_GRID[a];
  const gb = SLOT_GRID[b];
  if (!ga || !gb) return false;
  return Math.abs(ga.col - gb.col) + Math.abs(ga.row - gb.row) === 1;
}

export function faceForRoom(
  slot: CampSlotId,
  roomSlots: CampSlotId[],
  yardSlots: CampSlotId[],
): { face: CardinalFace; rotY: number; targetYard: CampSlotId; distance: number } | null {
  const yardSet = new Set(yardSlots);
  const g = SLOT_GRID[slot];
  if (!g) return null;

  // 1) 正交相邻院：按主次方位优先级择优（南 > 东
  const orthoCandidates = (Object.keys(FACES) as CardinalFace[])
    .map((face) => ({ ...FACES[face], face, target: neighborSlot(slot, face) }))
    .filter((c) => c.target && yardSet.has(c.target))
    .sort((a, b) => a.priority - b.priority || a.face.localeCompare(b.face));

  if (orthoCandidates.length > 0) {
    const best = orthoCandidates[0];
    return { face: best.face, rotY: best.rotY, targetYard: best.target as CampSlotId, distance: 1 };
  }

  // 2) 退化：最近院单元（对角相邻时由此兜底）
  let bestYard: CampSlotId | null = null;
  let bestDist = Infinity;
  for (const y of yardSlots) {
    const gy = SLOT_GRID[y];
    if (!gy) continue;
    const d = Math.abs(gy.col - g.col) + Math.abs(gy.row - g.row);
    if (d < bestDist) { bestDist = d; bestYard = y; }
  }
  if (!bestYard) return null;

  const gy = SLOT_GRID[bestYard];
  const dCol = gy.col - g.col;
  const dRow = gy.row - g.row;
  // 先对齐列向（南北），再对齐行向（东西），与户型主次
  let face: CardinalFace;
  if (dRow !== 0) face = dRow > 0 ? 'south' : 'north';
  else if (dCol !== 0) face = dCol > 0 ? 'east' : 'west';
  else face = 'south';
  return { face, rotY: FACES[face].rotY, targetYard: bestYard, distance: bestDist };
}

export function resolveLayout(
  slots: Record<CampSlotId, string>,
  largeTentIds: readonly string[] = [],
): OrientationLayout {
  const roomSlots: CampSlotId[] = [];
  const yardSlots: CampSlotId[] = [];
  for (const s of ALL_SLOTS) {
    if (!slots[s]) continue;
    // 命名规范：{类别id}_{类型}_{尺寸}_{名字
    if (String(slots[s]).includes('_yard_')) yardSlots.push(s);
    else roomSlots.push(s);
  }

  const merged = roomSlots.length === 4;
  const hasFences = false as const;

  const rooms: RoomOrientationPlan[] = roomSlots.map((slot) => {
    const target = merged ? null : faceForRoom(slot, roomSlots, yardSlots);
    return {
      slot,
      unitId: slots[slot],
      face: target ? target.face : null,
      rotY: target ? target.rotY : 0,
      targetYard: target ? target.targetYard : null,
      hasDoor: !!target,
    };
  });

  // 全场唯一主门户：合并模式下朝外（正南）；常规模式下
  let mainDoor: OrientationLayout['mainDoor'] = null;
  if (merged) {
    mainDoor = { slot: 'MERGED', face: 'south', rotY: FACES.south.rotY, isOutward: true, targetYard: null };
  } else {
    const first = rooms.find((r) => r.face);
    if (first) {
      mainDoor = {
        slot: first.slot,
        face: first.face as CardinalFace,
        rotY: first.rotY,
        isOutward: false,
        targetYard: first.targetYard,
      };
    }
  }

  // 大帐选型：按格内屋单元组合做确定性哈希，同一套输入
  let largeTentIndex = 0;
  if (merged && largeTentIds.length > 0) {
    const seed = roomSlots.map((s) => slots[s]).join('|');
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    largeTentIndex = h % largeTentIds.length;
  }

  // 供检视器「部件与装配规则」面板逐条展示的规则日志
  const orientationRules: string[] = [];
  if (merged) {
    orientationRules.push('️ 四格全为屋单元 → 不生成四个屋单元，只生成一个占满 16x16 的大帐');
    orientationRules.push(' 大帐唯一门户朝外（正南），门挂点随大帐整体旋转');
  } else {
    for (const r of rooms) {
      orientationRules.push(
        r.face
          ? ` [${r.slot}] 屋单元门朝向 正${FACE_ZH[r.face]} 的院单元 [${r.targetYard}]（rotationY = ${fmtDeg(r.rotY)}°）`
          : ` [${r.slot}] 屋单元无相邻院单元，未开门`,
      );
    }
  }
  if (yardSlots.length > 0) {
    orientationRules.push(` ${yardSlots.length} 个院单元无围栏，院↔院、院↔屋之间完全打通`);
  }

  return {
    roomSlots,
    yardSlots,
    merged,
    rooms,
    mergedLargeTent: merged
      ? { index: largeTentIndex, modelId: largeTentIds[largeTentIndex] || null }
      : null,
    largeTentIndex,
    mainDoor,
    hasFences,
    orientationRules,
  };
}

/* 方位中文名，用于规则面板与日志 */
export const FACE_ZH: Record<CardinalFace, string> = { south: '南', north: '北', east: '东', west: '西' };

/* 弧度转角度文本 */
export function fmtDeg(rad: number): string {
  return ((rad * 180) / Math.PI).toFixed(0);
}

export function validateCampLayout(slots: Record<CampSlotId, { isRoom: boolean }>): CampValidationResult {
  const roomSlots: CampSlotId[] = [];
  const yardSlots: CampSlotId[] = [];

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
      reason: '至少有 1 格必须为帐篷屋单位（不可全为旷野院落）。',
    };
  }

  // 【核心规则】：当四个格子都是屋单位时，只生成一个大
  if (roomCount === 4) {
    const orientation = resolveLayout(
      { TL: 'room', TR: 'room', BL: 'room', BR: 'room' },
      ALL_LARGE_TENT_IDS,
    );
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      topology: '4_room_merged_large_tent',
      isLargeTentMerged: orientation.merged,
      recommendedLargeTentId: orientation.mergedLargeTent?.modelId as LargeTentModelId | undefined,
      orientation,
    };
  }

  // 1 帐 3 院：任意单格合法
  if (roomCount === 1) {
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_tent_3_yard_${roomSlots[0].toLowerCase()}`,
      isLargeTentMerged: false,
    };
  }

  // 3 帐 1 院：L型正交连通环抱
  if (roomCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_tent_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
      isLargeTentMerged: false,
    };
  }

  // 2 帐 2 院：正交相连校验（禁止对角线）
  const s1 = roomSlots[0];
  const s2 = roomSlots[1];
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
      topology: `2_tent_2_yard_ortho_${orientation}`,
      isLargeTentMerged: false,
    };
  }

  // 对角线非法
  return {
    valid: false,
    roomCount: 2,
    yardCount: 2,
    topology: '2_tent_diagonal_invalid',
    isLargeTentMerged: false,
    reason: `帐篷处于纯对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合军营连通契约。`,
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
  naturalJitterDeg = 3.5
): SlopePlacementTransform {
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

export interface CampUnitAssignment {
  slot: CampSlotId;
  type: 'room' | 'yard';
  modelId: TriangularTentModelId | TentYardModelId;
  /* 屋单元门脸朝向的 Y 轴旋转角（弧度）；由通用朝向 */
  rotationY?: number;
  /* 门脸朝向的方位（院单位恒为 null） */
  doorFace?: CardinalFace | null;
  
  targetYard?: CampSlotId | null;
  slopeTransform?: SlopePlacementTransform;
}

export interface MarchingTentCampConfig {
  name: string;
  category: 'tent_1001';
  topology: string;
  hasFences: false;
  hasDoors: false;
  hutClearingDepth: 0.3;   // 屋单位 0.3m 深灰褐色垦平地面
  isLargeTentMerged: boolean; // 是否合并为单一大帐
  largeTentModelId?: LargeTentModelId; // 若为大帐合并模式，指定大帐型号
  /* 大帐合并模式下的整体实例（占满四格，唯一门户朝外） */
  largeTent?: {
    modelId: LargeTentModelId;
    position: [number, number, number];
    rotationY: number;
    clearingDepth: number;
  };
  units?: Record<CampSlotId, CampUnitAssignment>; // 普通模式下的 4 个单元
  /* 本次实时生效的朝向规则日志（供检视器直接渲染） */
  orientationRules?: string[];
}

export function generateRandomCamp(
  name = '铁骑前锋行军营',
  forceLargeTent = false,
  terrainSampler?: TerrainSampler
): MarchingTentCampConfig {
  // 普通模式：挑选合法拓扑；强制模式：四格全屋
  const validRoomTopologies: CampSlotId[][] = [
    // 1 帐 (4种)
    ['TL'], ['TR'], ['BL'], ['BR'],
    // 2 帐正交 (4种)
    ['TL', 'TR'],
    ['BL', 'BR'],
    ['TL', 'BL'],
    ['TR', 'BR'],
    // 3 帐L型 (4种)
    ['TL', 'TR', 'BL'],
    ['TL', 'TR', 'BR'],
    ['TL', 'BL', 'BR'],
    ['TR', 'BL', 'BR'],
  ];

  const pickedRooms = forceLargeTent
    ? [...ALL_SLOTS]
    : validRoomTopologies[Math.floor(Math.random() * validRoomTopologies.length)];
  const roomSet = new Set(pickedRooms);

  // 用占位 ID 跑一遍通用内核，拿到「哪格是屋 /
  const slotsPlaceholder = {} as Record<CampSlotId, string>;
  for (const s of ALL_SLOTS) slotsPlaceholder[s] = roomSet.has(s) ? 'room' : 'yard';
  const orientation = resolveLayout(slotsPlaceholder, ALL_LARGE_TENT_IDS);

  if (orientation.merged) {
    // 【核心规则】四格全屋 → 只生成一座占满 16x1
    const largeTentId = (orientation.mergedLargeTent?.modelId as LargeTentModelId)
      || ALL_LARGE_TENT_IDS[0];
    return {
      name: `${name} (中军大帐)`,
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
      units: {} as Record<CampSlotId, CampUnitAssignment>,
      orientationRules: orientation.orientationRules,
    };
  }

  const units = {} as Record<CampSlotId, CampUnitAssignment>;

  // 随机洗牌可用的模型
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

    let slopeTransform: SlopePlacementTransform;
    if (!isRoom) {
      // 院落计算斜置变换
      slopeTransform = computeElementSlopeTransform([0, 0, 0], [coord.offsetX, 0, coord.offsetZ], terrainSampler);
    } else {
      // 屋单位：水平放置，依靠 0.3m 负向轴深灰褐色垦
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
      // 关键：屋单元朝向来自通用内核，不再固定为 0
      rotationY: isRoom && roomPlan ? roomPlan.rotY : 0,
      doorFace: isRoom && roomPlan ? roomPlan.face : null,
      targetYard: isRoom && roomPlan ? roomPlan.targetYard : null,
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
