import {
  resolveHouse2001Layout,
  validateHouse2001Layout,
  buildYardWallSegments,
  verifyHouse2001Contracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
  isRoomUnitId,
  isRoom2UnitId,
  SLOT_GRID,
  SLOT_POSITIONS,
} from './house2001_orientation.mjs';

export {
  buildYardWallSegments,
  verifyHouse2001Contracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
  isRoomUnitId,
  isRoom2UnitId,
  SLOT_GRID,
  SLOT_POSITIONS,
};

export type SlotId = 'TL' | 'TR' | 'BL' | 'BR';

export type Room1ModelId =
  | 'house_2001_room_1_main'
  | 'house_2001_room_1_wing'
  | 'house_2001_room_1_kitchen'
  | 'house_2001_room_1_storage'
  | 'house_2001_room_1_workshop';

export type Room2ModelId =
  | 'house_2001_room_2_loft'
  | 'house_2001_room_2_granary'
  | 'house_2001_room_2_study';

export type RoomModelId = Room1ModelId | Room2ModelId;

export type YardModelId =
  | 'house_2001_yard_1_wild'
  | 'house_2001_yard_1_poultry'
  | 'house_2001_yard_1_pigsty'
  | 'house_2001_yard_1_cattleshed'
  | 'house_2001_yard_1_veggie'
  | 'house_2001_yard_1_herb'
  | 'house_2001_yard_1_garden'
  | 'house_2001_yard_1_doghouse';

export type DoorModelId =
  | 'house_2001_door_1_carved'
  | 'house_2001_door_1_lattice'
  | 'house_2001_door_1_red'
  | 'house_2001_door_1_riveted'
  | 'house_2001_door_1_handle'
  | 'house_2001_door_1_lantern';

export interface SlotCoordinate {
  col: number;
  row: number;
  offsetX: number;
  offsetZ: number;
}

export const SLOT_COORDINATES: Record<SlotId, SlotCoordinate> = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_ROOM_1_IDS: readonly Room1ModelId[] = [
  'house_2001_room_1_main',
  'house_2001_room_1_wing',
  'house_2001_room_1_kitchen',
  'house_2001_room_1_storage',
  'house_2001_room_1_workshop',
] as const;

export const ALL_ROOM_2_IDS: readonly Room2ModelId[] = [
  'house_2001_room_2_loft',
  'house_2001_room_2_granary',
  'house_2001_room_2_study',
] as const;

export const ALL_ROOM_IDS: readonly RoomModelId[] = [...ALL_ROOM_1_IDS, ...ALL_ROOM_2_IDS] as const;

export const ALL_YARD_IDS: readonly YardModelId[] = [
  'house_2001_yard_1_wild',
  'house_2001_yard_1_poultry',
  'house_2001_yard_1_pigsty',
  'house_2001_yard_1_cattleshed',
  'house_2001_yard_1_veggie',
  'house_2001_yard_1_herb',
  'house_2001_yard_1_garden',
  'house_2001_yard_1_doghouse',
] as const;

export const ALL_DOOR_IDS: readonly DoorModelId[] = [
  'house_2001_door_1_carved',
  'house_2001_door_1_lattice',
  'house_2001_door_1_red',
  'house_2001_door_1_riveted',
  'house_2001_door_1_handle',
  'house_2001_door_1_lantern',
] as const;

export const SOCKET_DEFINITIONS = {
  socket_door: { desc: '标准门套挂接点 (2.20宽 × 2.16高)' },
  socket_light_house_1: { desc: '较弱光源挂点 (二层挑廊长明灯、回廊壁灯)' },
  socket_light_house_2: { desc: '较强光源挂点 (门口挑梁大红灯笼)' },
};

export function validateUpgradedFarmhouseLayout(slots: Record<SlotId, string>) {
  return validateHouse2001Layout(slots);
}

export function planUpgradedFarmhouseDoors(slots: Record<SlotId, string>, preferredDoor: DoorModelId = 'house_2001_door_1_carved') {
  const layout = resolveHouse2001Layout(slots);
  return layout.doors.map((d: any) => ({
    modelId: preferredDoor,
    ...d,
  }));
}

export function planUpgradedFarmhouseCompound(slots: Record<SlotId, string>, preferredDoor: DoorModelId = 'house_2001_door_1_carved') {
  const val = validateHouse2001Layout(slots);
  if (!val.valid) {
    throw new Error(`非法布局配置: ${val.reason}`);
  }

  const layout = resolveHouse2001Layout(slots);
  const plannedDoors = planUpgradedFarmhouseDoors(slots, preferredDoor);

  return {
    valid: true,
    topology: val.topology,
    roomCount: val.roomCount,
    yardCount: val.yardCount,
    room2Count: val.room2Count,
    doors: plannedDoors,
    door: plannedDoors[0] || null,
    units: layout.units,
    roofType: layout.roofType,
    mainDoor: layout.mainDoor,
    courtyardDoor: layout.courtyardDoor,
    yardDoorSlot: layout.yardDoorSlot,
    yardWallGaps: layout.yardWallGaps,
    mergedPairs: layout.mergedPairs,
    rooms: layout.rooms,
    orientationRules: layout.orientationRules,
    topologyRules: layout.topologyRules,
  };
}
