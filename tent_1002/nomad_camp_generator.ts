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

/* 方位中文名，用于规则面板与日志 */
export const FACE_ZH: Record<CardinalFace, string> = { south: '南', north: '北', east: '东', west: '西' };

export interface HutOrientationPlan {
  slot: CampSlotId;
  unitId: string;
  /* 门脸朝向的方位；无相邻院时为 null */
  face: CardinalFace | null;
  /* 该小帐的 Y 轴旋转角（弧度） */
  rotY: number;
  
  targetYard: CampSlotId | null;
  hasDoor: boolean;
}

/* 一套 2x2 配置的完整排布决策 */
export interface OrientationLayout {
  roomSlots: CampSlotId[];
  yardSlots: CampSlotId[];
  
  merged: boolean;
  rooms: HutOrientationPlan[];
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

/* 弧度转角度文本 */
export function fmtDeg(rad: number): string {
  return ((rad * 180) / Math.PI).toFixed(0);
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
  // 先对齐列向（南北），再对齐行向（东西），与聚落主次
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

  const rooms: HutOrientationPlan[] = roomSlots.map((slot) => {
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

  // 大帐选型：按格内小帐组合做确定性哈希，同一套输入必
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
export type SmallTentModelId =
  | 'room_tent_small_antler'
  | 'room_tent_small_totem'
  | 'room_tent_small_fur'
  | 'room_tent_small_flags'
  | 'room_tent_small_herbs'
  | 'room_tent_small_bows'
  | 'room_tent_small_saddles'
  | 'room_tent_small_kumis';

/* 3 种圆形大帐 (4屋合营时触发生成) */
export type LargeTentModelId =
  | 'room_tent_large_khans'
  | 'room_tent_large_warrior'
  | 'room_tent_large_shaman';

/* 10 种院单位 (生活与军事设施，无围栏) */
export type NomadYardModelId =
  | 'yard_campfire'
  | 'yard_campfire_pot'
  | 'yard_weapon_rack'
  | 'yard_spear_rack'
  | 'yard_shield_rack'
  | 'yard_hitch_post'
  | 'yard_grain_cart'
  | 'yard_workbench'
  | 'yard_livestock_pen'
  | 'yard_broken_armory';

/* 2 种小帐门 */
export type SmallTentDoorId =
  | 'door_small_tent_felt'
  | 'door_small_tent_wood';

/* 2 种大帐门 */
export type LargeTentDoorId =
  | 'door_large_tent_royal'
  | 'door_large_tent_leather';

export type NomadDoorModelId = SmallTentDoorId | LargeTentDoorId;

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

export const ALL_SMALL_TENT_IDS: readonly SmallTentModelId[] = [
  'room_tent_small_antler',
  'room_tent_small_totem',
  'room_tent_small_fur',
  'room_tent_small_flags',
  'room_tent_small_herbs',
  'room_tent_small_bows',
  'room_tent_small_saddles',
  'room_tent_small_kumis',
] as const;

export const ALL_LARGE_TENT_IDS: readonly LargeTentModelId[] = [
  'room_tent_large_khans',
  'room_tent_large_warrior',
  'room_tent_large_shaman',
] as const;

export const ALL_YARD_IDS: readonly NomadYardModelId[] = [
  'yard_campfire',
  'yard_campfire_pot',
  'yard_weapon_rack',
  'yard_spear_rack',
  'yard_shield_rack',
  'yard_hitch_post',
  'yard_grain_cart',
  'yard_workbench',
  'yard_livestock_pen',
  'yard_broken_armory',
] as const;

export const ALL_SMALL_DOOR_IDS: readonly SmallTentDoorId[] = [
  'door_small_tent_felt',
  'door_small_tent_wood',
] as const;

export const ALL_LARGE_DOOR_IDS: readonly LargeTentDoorId[] = [
  'door_large_tent_royal',
  'door_large_tent_leather',
] as const;

export interface CampValidationResult {
  valid: boolean;
  hutCount: number;
  yardCount: number;
  topology: string;
  isQuadRoom: boolean;
  largeTentCandidate?: LargeTentModelId;
  reason?: string;
  /* 通用内核给出的完整朝向决策（合法时可用） */
  orientation?: OrientationLayout;
}

export function validateNomadCampLayout(slots: Record<CampSlotId, { isHut: boolean }>): CampValidationResult {
  const hutSlots: CampSlotId[] = [];
  const yardSlots: CampSlotId[] = [];

  for (const id of ALL_SLOTS) {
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
      topology: '0_tent_invalid',
      isQuadRoom: false,
      reason: '至少有 1 格必须为帐篷屋单位（不可全为旷野院落设施）。',
    };
  }

  // 1 屋 3 院：任意单格合法
  if (hutCount === 1) {
    return {
      valid: true,
      hutCount: 1,
      yardCount: 3,
      isQuadRoom: false,
      topology: `1_tent_3_yard_${hutSlots[0].toLowerCase()}`,
    };
  }

  if (hutCount === 4) {
    const orientation = resolveLayout(
      { TL: 'hut', TR: 'hut', BL: 'hut', BR: 'hut' },
      ALL_LARGE_TENT_IDS,
    );
    return {
      valid: true,
      hutCount: 4,
      yardCount: 0,
      isQuadRoom: orientation.merged,
      topology: '4_tent_large_circular_pavilion',
      largeTentCandidate: (orientation.mergedLargeTent?.modelId as LargeTentModelId) || ALL_LARGE_TENT_IDS[0],
      orientation,
    };
  }

  // 3 屋 1 院：L型正交连通环抱
  if (hutCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      hutCount: 3,
      yardCount: 1,
      isQuadRoom: false,
      topology: `3_tent_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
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
      isQuadRoom: false,
      topology: `2_tent_2_yard_ortho_${orientation}`,
    };
  }

  // 对角线非法
  return {
    valid: false,
    hutCount: 2,
    yardCount: 2,
    isQuadRoom: false,
    topology: '2_tent_diagonal_invalid',
    reason: `小帐处于纯对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合聚落布局契约。`,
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
  burialDepth: number; // 深入地下深度 (m)，规范要求 0.3m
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

  // 3. 叠加旷野粗放营建的自然歪斜随机感（不僵硬、富
  if (naturalJitterDeg > 0) {
    const jitterRad = (naturalJitterDeg * Math.PI) / 180;
    tiltX += (Math.random() * 2 - 1) * jitterRad;
    tiltZ += (Math.random() * 2 - 1) * jitterRad;
  }

  return {
    position: [localPos[0], groundY - worldOrigin[1], localPos[2]],
    rotation: [tiltX, 0, tiltZ],
    burialDepth: 0.3, // 规范指定：立柱深入土层 0.3m
    isSlopeAdapted,
  };
}

export interface GeneratedNomadCamp {
  name: string;
  category: 'tent_1002';
  topology: string;
  isQuadRoom: boolean;
  hasFences: boolean; // 永远为 false
  tentClearingDepth: number; // 0.3m
  units: Partial<Record<CampSlotId, {
    slot: CampSlotId;
    type: 'hut' | 'yard';
    modelId: string;
    /* 小帐门脸朝向的 Y 轴旋转角（弧度）；由通用朝向内 */
    rotationY: number;
    /* 门脸朝向的方位（院单位恒为 null） */
    doorFace?: CardinalFace | null;
    
    targetYard?: CampSlotId | null;
    slopeTransform?: SlopePlacementTransform;
  }>>;
  /* 若为 4 屋合营，生成整座营地单一的圆形大帐 */
  largeTent?: {
    modelId: LargeTentModelId;
    position: [number, number, number];
    rotationY: number;
    clearingDepth: number;
  };
  door: {
    modelId: NomadDoorModelId;
    position: [number, number, number];
    rotationY: number;
    /* 门脸朝向的方位，与其宿主小帐一致 */
    face?: CardinalFace;
    /* 门所挂接的宿主小帐格位 */
    hostSlot?: CampSlotId;
  };
  /* 本次实时生效的朝向规则日志（供检视器直接渲染） */
  orientationRules?: string[];
}

export function generateRandomNomadCamp(options: {
  sampler?: TerrainSampler;
  forceQuadLargeTent?: boolean;
  preferredLargeTent?: LargeTentModelId;
} = {}): GeneratedNomadCamp {
  let layout: Record<CampSlotId, { isHut: boolean }> = {
    TL: { isHut: true },
    TR: { isHut: false },
    BL: { isHut: false },
    BR: { isHut: false },
  };

  if (options.forceQuadLargeTent) {
    layout = {
      TL: { isHut: true },
      TR: { isHut: true },
      BL: { isHut: true },
      BR: { isHut: true },
    };
  } else {
    // 随机选择 1屋、2屋、3屋 或 4屋
    const roll = Math.random();
    if (roll < 0.25) {
      // 4屋大帐
      layout = { TL: { isHut: true }, TR: { isHut: true }, BL: { isHut: true }, BR: { isHut: true } };
    } else if (roll < 0.55) {
      // 2屋正交
      const pairs: [CampSlotId, CampSlotId][] = [
        ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
      ];
      const p = pairs[Math.floor(Math.random() * pairs.length)];
      layout = {
        TL: { isHut: p.includes('TL') },
        TR: { isHut: p.includes('TR') },
        BL: { isHut: p.includes('BL') },
        BR: { isHut: p.includes('BR') },
      };
    } else if (roll < 0.80) {
      // 1屋3院
      const chosen = ALL_SLOTS[Math.floor(Math.random() * ALL_SLOTS.length)];
      layout = {
        TL: { isHut: chosen === 'TL' },
        TR: { isHut: chosen === 'TR' },
        BL: { isHut: chosen === 'BL' },
        BR: { isHut: chosen === 'BR' },
      };
    } else {
      // 3屋1院
      const miss = ALL_SLOTS[Math.floor(Math.random() * ALL_SLOTS.length)];
      layout = {
        TL: { isHut: miss !== 'TL' },
        TR: { isHut: miss !== 'TR' },
        BL: { isHut: miss !== 'BL' },
        BR: { isHut: miss !== 'BR' },
      };
    }
  }

  const val = validateNomadCampLayout(layout);

  // 通用内核：拿下「哪格是帐 / 朝向哪面 / 是否合
  const slotsPlaceholder = {} as Record<CampSlotId, string>;
  for (const s of ALL_SLOTS) slotsPlaceholder[s] = layout[s].isHut ? 'hut' : 'yard';
  const orientation = resolveLayout(slotsPlaceholder, ALL_LARGE_TENT_IDS);

  if (orientation.merged) {
    // 4 屋合营：只生成一个圆形大帐！
    const largeTentId = options.preferredLargeTent
      || (orientation.mergedLargeTent?.modelId as LargeTentModelId)
      || ALL_LARGE_TENT_IDS[0];
    const doorId = ALL_LARGE_DOOR_IDS[Math.floor(Math.random() * ALL_LARGE_DOOR_IDS.length)];

    return {
      name: '敕勒川金帐汗庭大营',
      category: 'tent_1002',
      topology: val.topology,
      isQuadRoom: true,
      hasFences: false,
      tentClearingDepth: 0.3,
      units: {},
      largeTent: {
        modelId: largeTentId,
        position: [0, 0, 0],
        // 大帐唯一门户朝外（正南）
        rotationY: FACES.south.rotY,
        clearingDepth: 0.3,
      },
      door: {
        modelId: doorId,
        position: [0, 0, 5.40],
        rotationY: FACES.south.rotY,
        face: 'south',
      },
      orientationRules: orientation.orientationRules,
    };
  }

  // 常规小帐组合
  const availableHuts = [...ALL_SMALL_TENT_IDS].sort(() => Math.random() - 0.5);
  const availableYards = [...ALL_YARD_IDS].sort(() => Math.random() - 0.5);
  const units: GeneratedNomadCamp['units'] = {};
  let hutIdx = 0;
  let yardIdx = 0;

  for (const slotId of ALL_SLOTS) {
    const isHut = layout[slotId].isHut;
    const coord = CAMP_SLOT_COORDINATES[slotId];
    const worldOrigin: [number, number, number] = [coord.offsetX, 0, coord.offsetZ];

    // 通用内核给出的朝向决策（小帐 rotationY
    const hutPlan = orientation.rooms.find((r) => r.slot === slotId);

    if (isHut) {
      const modelId = availableHuts[hutIdx++ % availableHuts.length];
      units[slotId] = {
        slot: slotId,
        type: 'hut',
        modelId,
        // 关键：朝向由通用内核决策，不再固定为 0
        rotationY: hutPlan ? hutPlan.rotY : 0,
        doorFace: hutPlan ? hutPlan.face : null,
        targetYard: hutPlan ? hutPlan.targetYard : null,
        slopeTransform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          burialDepth: 0.3, // 屋底 0.3m 垦平深灰褐色泥土
          isSlopeAdapted: false,
        },
      };
    } else {
      const modelId = availableYards[yardIdx++ % availableYards.length];
      const slopeTransform = computeElementSlopeTransform([0, 0, 0], worldOrigin, options.sampler);
      units[slotId] = {
        slot: slotId,
        type: 'yard',
        modelId,
        rotationY: (Math.floor(Math.random() * 4) * Math.PI) / 2,
        doorFace: null,
        targetYard: null,
        slopeTransform,
      };
    }
  }

  // 门单位挂接在「首座开门的小帐」的门挂点上，随该小帐
  const doorId = ALL_SMALL_DOOR_IDS[Math.floor(Math.random() * ALL_SMALL_DOOR_IDS.length)];
  const hostHut = orientation.mainDoor && orientation.mainDoor.slot !== 'MERGED'
    ? orientation.mainDoor
    : orientation.rooms[0];
  const hostSlot = (hostHut ? hostHut.slot : 'TL') as CampSlotId;
  const hostFace = (hostHut && hostHut.face ? hostHut.face : 'south') as CardinalFace;
  const hostCoord = CAMP_SLOT_COORDINATES[hostSlot];
  const hostRotY = hostHut ? hostHut.rotY : 0;
  const faceNormal = FACES[hostFace].normal;

  return {
    name: '狼山朔漠游牧营地',
    category: 'tent_1002',
    topology: val.topology,
    isQuadRoom: false,
    hasFences: false,
    tentClearingDepth: 0.3,
    units,
    door: {
      modelId: doorId,
      // 门相对宿主小帐中心的局部偏移（沿其门朝向推出 2.
      position: [
        hostCoord.offsetX + faceNormal.dCol * 2.65,
        0,
        hostCoord.offsetZ + faceNormal.dRow * 2.65,
      ],
      rotationY: hostRotY,
      face: hostFace,
      hostSlot,
    },
    orientationRules: orientation.orientationRules,
  };
}
