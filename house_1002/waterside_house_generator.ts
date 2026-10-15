import {
  resolveHouseLayout as resolveHouseLayoutKernel,
  validateHouseLayout as validateHouseLayoutKernel,
  buildYardWallSegments,
  verifyHouseOrientationContracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
} from '../house_orientation.mjs';

export { buildYardWallSegments, verifyHouseOrientationContracts, FACE_ZH, fmtDeg, isYardUnitId };

export type SlotId = 'TL' | 'TR' | 'BL' | 'BR';

export type RoomModelId =
  | 'house_1002_room_1_main'
  | 'house_1002_room_1_study'
  | 'house_1002_room_1_kitchen'
  | 'house_1002_room_1_chamber'
  | 'house_1002_room_1_storage';

export type YardModelId =
  | 'house_1002_yard_1_woodrack'
  | 'house_1002_yard_1_dryingrack'
  | 'house_1002_yard_1_livestock_shed_a'
  | 'house_1002_yard_1_livestock_shed_b'
  | 'house_1002_yard_1_poultry'
  | 'house_1002_yard_1_veggie_greens'
  | 'house_1002_yard_1_veggie_trellis'
  | 'house_1002_yard_1_veggie_radish'
  | 'house_1002_yard_1_stonework'
  | 'house_1002_yard_1_well'
  | 'house_1002_yard_1_dyevat'
  | 'house_1002_yard_1_flowerbed';

export type DoorModelId =
  | 'house_1002_door_1_wooden'
  | 'house_1002_door_1_carved'
  | 'house_1002_door_1_plants'
  | 'house_1002_door_1_curtained';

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
  'house_1002_room_1_main',
  'house_1002_room_1_study',
  'house_1002_room_1_kitchen',
  'house_1002_room_1_chamber',
  'house_1002_room_1_storage',
] as const;

export const ALL_YARD_IDS: readonly YardModelId[] = [
  'house_1002_yard_1_woodrack',
  'house_1002_yard_1_dryingrack',
  'house_1002_yard_1_livestock_shed_a',
  'house_1002_yard_1_livestock_shed_b',
  'house_1002_yard_1_poultry',
  'house_1002_yard_1_veggie_greens',
  'house_1002_yard_1_veggie_trellis',
  'house_1002_yard_1_veggie_radish',
  'house_1002_yard_1_stonework',
  'house_1002_yard_1_well',
  'house_1002_yard_1_dyevat',
  'house_1002_yard_1_flowerbed',
] as const;

export const ALL_DOOR_IDS: readonly DoorModelId[] = [
  'house_1002_door_1_wooden',
  'house_1002_door_1_carved',
  'house_1002_door_1_plants',
  'house_1002_door_1_curtained',
] as const;

export interface ValidationResult {
  valid: boolean;
  roomCount: number;
  yardCount: number;
  topology: string;
  reason?: string;
}

export function validateWatersideHouseLayout(slots: Record<SlotId, { isRoom: boolean }>): ValidationResult {
  const unitSlots: Record<string, string> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    unitSlots[id] = slots[id]?.isRoom ? 'house_1002_room_1_main' : 'house_1002_yard_1_woodrack';
  }
  const val = validateHouseLayoutKernel(unitSlots, isYardUnitId);
  return {
    valid: val.valid,
    roomCount: val.roomCount,
    yardCount: val.yardCount,
    topology: val.topology,
    reason: val.reason,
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
  type: 'outward' | 'yard';
  desc?: string;
}

export interface WatersideCompoundPlan {
  valid: boolean;
  topology: string;
  roomCount: number;
  yardCount: number;
  doors: DoorAssignment[];
  door: DoorAssignment;
  units: Record<SlotId, UnitAssignment>;
  roofType: 'single' | 'continuous_north' | 'continuous_south' | 'continuous_west' | 'continuous_east' | 'l_shaped' | 'quad_connected';
  /* 通用内核直通的完整决策（供检视器 / 主游戏读取， */
  mainDoor?: Record<string, unknown> | null;
  courtyardDoor?: Record<string, unknown> | null;
  yardDoorSlot?: string | null;
  yardWallGaps?: string[];
  mergedPairs?: Array<Record<string, unknown>>;
  rooms?: Array<Record<string, unknown>>;
  orientationRules?: string[];
  topologyRules?: string[];
}

export function planWatersideDoors(
  roomSlots: SlotId[],
  yardSlots: SlotId[],
  preferredDoor: DoorModelId = 'house_1002_door_1_wooden',
): DoorAssignment[] {
  const roomSet = new Set(roomSlots);
  const unitSlots: Record<string, string> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    unitSlots[id] = roomSet.has(id) ? 'house_1002_room_1_main' : 'house_1002_yard_1_woodrack';
  }
  const layout = resolveHouseLayoutKernel(unitSlots, { isYard: isYardUnitId });
  return layout.rooms.flatMap((r: any) =>
    r.doorFaces.map((d: any) => ({
      modelId: preferredDoor,
      targetSlot: r.slot as SlotId,
      wall: d.wall,
      type: d.type as 'outward' | 'yard',
      desc: d.type === 'outward'
        ? `${r.slot} 单元${FACE_ZH[d.face]}墙（朝外大门）`
        : `${r.slot} 单元${FACE_ZH[d.face]}墙（通向 ${d.target} 院）`,
    })),
  ) as DoorAssignment[];
}

export function planWatersideHouseCompound(
  slots: Record<SlotId, { isRoom: boolean; modelId?: string }>,
  preferredDoor: DoorModelId = 'house_1002_door_1_wooden'
): WatersideCompoundPlan {
  const val = validateWatersideHouseLayout(slots);
  if (!val.valid) {
    throw new Error(`非法布局配置: ${val.reason}`);
  }

  const roomSlots: SlotId[] = [];
  const yardSlots: SlotId[] = [];

  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
    if (slots[id]?.isRoom) roomSlots.push(id);
    else yardSlots.push(id);
  }

  // 1. 门洞规划
  const plannedDoors = planWatersideDoors(roomSlots, yardSlots, preferredDoor);

  // 1b. 内核完整决策（含合并墙、院墙缺口、规则日志
  const unitSlots: Record<string, string> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
    unitSlots[id] = slots[id]?.isRoom ? 'house_1002_room_1_main' : 'house_1002_yard_1_woodrack';
  }
  const layout = resolveHouseLayoutKernel(unitSlots, { isYard: isYardUnitId });

  // 2. 屋顶类型判定
  let roofType: WatersideCompoundPlan['roofType'] = 'single';
  if (roomSlots.length === 2) {
    const s = new Set(roomSlots);
    if (s.has('TL') && s.has('TR')) roofType = 'continuous_north';
    else if (s.has('BL') && s.has('BR')) roofType = 'continuous_south';
    else if (s.has('TL') && s.has('BL')) roofType = 'continuous_west';
    else if (s.has('TR') && s.has('BR')) roofType = 'continuous_east';
  } else if (roomSlots.length === 3) {
    roofType = 'l_shaped';
  } else if (roomSlots.length === 4) {
    roofType = 'quad_connected';
  }

  const units: Record<SlotId, UnitAssignment> = {} as any;
  for (const id of ['TL', 'TR', 'BL', 'BR'] as const) {
    const isRoom = slots[id].isRoom;
    const defaultModel = isRoom ? ALL_ROOM_IDS[0] : ALL_YARD_IDS[0];
    units[id] = {
      slot: id,
      type: isRoom ? 'room' : 'yard',
      modelId: (slots[id].modelId as any) || defaultModel,
    };
  }

  return {
    valid: true,
    topology: val.topology,
    roomCount: val.roomCount,
    yardCount: val.yardCount,
    doors: plannedDoors,
    door: plannedDoors[0],
    units,
    roofType,
    mainDoor: layout.mainDoor as any,
    courtyardDoor: layout.courtyardDoor as any,
    yardDoorSlot: layout.yardDoorSlot,
    yardWallGaps: layout.yardWallGaps,
    mergedPairs: layout.mergedPairs as any,
    rooms: layout.rooms as any,
    orientationRules: layout.orientationRules,
    topologyRules: layout.topologyRules,
  };
}
