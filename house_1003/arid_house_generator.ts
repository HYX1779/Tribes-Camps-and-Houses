export type SlotId = 'TL' | 'TR' | 'BL' | 'BR';

export type RoomModelId =
  | 'house_1003_room_1_living'
  | 'house_1003_room_1_granary'
  | 'house_1003_room_1_terrace'
  | 'house_1003_room_1_workshop'
  | 'house_1003_room_1_bakery';

export type YardModelId =
  | 'house_1003_yard_1_woodrack'
  | 'house_1003_yard_1_dryingrack'
  | 'house_1003_yard_1_livestock_pen_a'
  | 'house_1003_yard_1_livestock_pen_b'
  | 'house_1003_yard_1_livestock_pen_c'
  | 'house_1003_yard_1_veggie_grid'
  | 'house_1003_yard_1_veggie_trellis'
  | 'house_1003_yard_1_veggie_oasis'
  | 'house_1003_yard_1_stonework'
  | 'house_1003_yard_1_forge';

export type DoorModelId =
  | 'house_1003_door_1_wooden'
  | 'house_1003_door_1_bone'
  | 'house_1003_door_1_leaf';

export interface SlotCoordinate {
  col: number; // 0 或 1
  row: number; // 0 或 1
  offsetX: number;
  offsetZ: number;
}

export const SLOT_COORDINATES: Record<SlotId, SlotCoordinate> = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_ROOM_IDS: readonly RoomModelId[] = [
  'house_1003_room_1_living',
  'house_1003_room_1_granary',
  'house_1003_room_1_terrace',
  'house_1003_room_1_workshop',
  'house_1003_room_1_bakery',
] as const;

export const ALL_YARD_IDS: readonly YardModelId[] = [
  'house_1003_yard_1_woodrack',
  'house_1003_yard_1_dryingrack',
  'house_1003_yard_1_livestock_pen_a',
  'house_1003_yard_1_livestock_pen_b',
  'house_1003_yard_1_livestock_pen_c',
  'house_1003_yard_1_veggie_grid',
  'house_1003_yard_1_veggie_trellis',
  'house_1003_yard_1_veggie_oasis',
  'house_1003_yard_1_stonework',
  'house_1003_yard_1_forge',
] as const;

export const ALL_DOOR_IDS: readonly DoorModelId[] = [
  'house_1003_door_1_wooden',
  'house_1003_door_1_bone',
  'house_1003_door_1_leaf',
] as const;

export interface ValidationResult {
  valid: boolean;
  roomCount: number;
  yardCount: number;
  topology: string;
  reason?: string;
}

export function validateAridHouseLayout(slots: Record<SlotId, { isRoom: boolean }>): ValidationResult {
  const roomSlots: SlotId[] = [];
  const yardSlots: SlotId[] = [];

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
      reason: '至少有 1 格必须为房单元（不可全为院落）。',
    };
  }

  // 1 房 3 院：任意单格房均合法
  if (roomCount === 1) {
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_room_3_yard_${roomSlots[0].toLowerCase()}`,
    };
  }

  // 4 房 0 院：全部为房，完全正交相连
  if (roomCount === 4) {
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      topology: '4_room_quad_connected',
    };
  }

  // 3 房 1 院：在 2x2 中，任意 3 格必然构
  if (roomCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_room_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
    };
  }

  // 2 房 2 院：核心关键校验！必须是上下或左右相连
  const s1 = roomSlots[0];
  const s2 = roomSlots[1];

  const c1 = SLOT_COORDINATES[s1];
  const c2 = SLOT_COORDINATES[s2];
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

  // 曼哈顿距离为 2，说明处于对角线 (TL+BR 或
  return {
    valid: false,
    roomCount: 2,
    yardCount: 2,
    topology: '2_room_diagonal_invalid',
    reason: `房格子处于对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合规划规则。`,
  };
}

export interface UnitAssignment {
  slot: SlotId;
  type: 'room' | 'yard';
  modelId: RoomModelId | YardModelId;
  rotationY?: number;
}

export interface DoorAssignment {
  modelId: DoorModelId;
  targetSlot: SlotId;
  wall: 'wall_south' | 'wall_north' | 'wall_east' | 'wall_west';
}

export interface AridCompoundPlan {
  valid: boolean;
  topology: string;
  roomCount: number;
  yardCount: number;
  door: DoorAssignment;
  units: Record<SlotId, UnitAssignment>;
  terraceType: 'single' | 'continuous_north' | 'continuous_south' | 'continuous_west' | 'continuous_east' | 'l_shaped' | 'quad_connected';
}

export function planAridHouseCompound(
  slots: Record<SlotId, { isRoom: boolean; modelId?: string }>,
  preferredDoor: DoorModelId = 'house_1003_door_1_wooden'
): AridCompoundPlan {
  const val = validateAridHouseLayout(slots);
  if (!val.valid) {
    throw new Error(`非法布局配置: ${val.reason}`);
  }

  const roomSlots: SlotId[] = [];
  const yardSlots: SlotId[] = [];

  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
    if (slots[id]?.isRoom) roomSlots.push(id);
    else yardSlots.push(id);
  }

  // 1. 唯一通院主门寻址 (按方位优先级)
  let doorSlot: SlotId = roomSlots[0];
  let doorWall: 'wall_south' | 'wall_north' | 'wall_east' | 'wall_west' = 'wall_south';

  if (yardSlots.length > 0) {
    const doorPriorities: { room: SlotId; yard: SlotId; wall: 'wall_south' | 'wall_north' | 'wall_east' | 'wall_west' }[] = [
      { room: 'TL', yard: 'BL', wall: 'wall_south' },
      { room: 'TR', yard: 'BR', wall: 'wall_south' },
      { room: 'TL', yard: 'TR', wall: 'wall_east' },
      { room: 'TR', yard: 'TL', wall: 'wall_west' },
      { room: 'BL', yard: 'BR', wall: 'wall_east' },
      { room: 'BR', yard: 'BL', wall: 'wall_west' },
      { room: 'BL', yard: 'TL', wall: 'wall_north' },
      { room: 'BR', yard: 'TR', wall: 'wall_north' },
    ];

    for (const p of doorPriorities) {
      if (roomSlots.includes(p.room) && yardSlots.includes(p.yard)) {
        doorSlot = p.room;
        doorWall = p.wall;
        break;
      }
    }
  } else {
    doorSlot = roomSlots.includes('BL') ? 'BL' : roomSlots[0];
    doorWall = 'wall_south';
  }

  // 2. 平顶天台连通形态判定
  let terraceType: AridCompoundPlan['terraceType'] = 'single';
  if (roomSlots.length === 2) {
    const s1 = roomSlots[0], s2 = roomSlots[1];
    if (s1 === 'TL' && s2 === 'TR') terraceType = 'continuous_north';
    else if (s1 === 'BL' && s2 === 'BR') terraceType = 'continuous_south';
    else if (s1 === 'TL' && s2 === 'BL') terraceType = 'continuous_west';
    else if (s1 === 'TR' && s2 === 'BR') terraceType = 'continuous_east';
  } else if (roomSlots.length === 3) {
    terraceType = 'l_shaped';
  } else if (roomSlots.length === 4) {
    terraceType = 'quad_connected';
  }

  // 3. 构建分配表
  const units: Partial<Record<SlotId, UnitAssignment>> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
    const isRoom = slots[id]?.isRoom;
    let modelId = slots[id]?.modelId;
    if (!modelId) {
      modelId = isRoom ? ALL_ROOM_IDS[0] : ALL_YARD_IDS[0];
    }
    units[id] = {
      slot: id,
      type: isRoom ? 'room' : 'yard',
      modelId: modelId as RoomModelId | YardModelId,
    };
  }

  return {
    valid: true,
    topology: val.topology,
    roomCount: val.roomCount,
    yardCount: val.yardCount,
    door: {
      modelId: preferredDoor,
      targetSlot: doorSlot,
      wall: doorWall,
    },
    units: units as Record<SlotId, UnitAssignment>,
    terraceType,
  };
}

export function generateRandomAridHouse(): AridCompoundPlan {
  const configs = [
    // 1房 3院 (4 种)
    { TL: true, TR: false, BL: false, BR: false },
    { TL: false, TR: true, BL: false, BR: false },
    { TL: false, TR: false, BL: true, BR: false },
    { TL: false, TR: false, BL: false, BR: true },
    // 2房 2院 正交 (4 种)
    { TL: true, TR: true, BL: false, BR: false },
    { TL: false, TR: false, BL: true, BR: true },
    { TL: true, TR: false, BL: true, BR: false },
    { TL: false, TR: true, BL: false, BR: true },
    // 3房 1院 L型 (4 种)
    { TL: true, TR: true, BL: true, BR: false },
    { TL: true, TR: true, BL: false, BR: true },
    { TL: true, TR: false, BL: true, BR: true },
    { TL: false, TR: true, BL: true, BR: true },
    // 4房 0院 (1 种)
    { TL: true, TR: true, BL: true, BR: true },
  ];

  const chosenConfig = configs[Math.floor(Math.random() * configs.length)];
  const slots: Record<SlotId, { isRoom: boolean; modelId: string }> = {
    TL: { isRoom: chosenConfig.TL, modelId: '' },
    TR: { isRoom: chosenConfig.TR, modelId: '' },
    BL: { isRoom: chosenConfig.BL, modelId: '' },
    BR: { isRoom: chosenConfig.BR, modelId: '' },
  };

  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
    if (slots[id].isRoom) {
      slots[id].modelId = ALL_ROOM_IDS[Math.floor(Math.random() * ALL_ROOM_IDS.length)];
    } else {
      slots[id].modelId = ALL_YARD_IDS[Math.floor(Math.random() * ALL_YARD_IDS.length)];
    }
  }

  const randomDoor = ALL_DOOR_IDS[Math.floor(Math.random() * ALL_DOOR_IDS.length)];
  return planAridHouseCompound(slots, randomDoor);
}
