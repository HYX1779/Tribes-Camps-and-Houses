import {
  resolveHouse2002Layout,
  validateHouse2002Layout,
  buildYardWallSegments,
  verifyHouse2002Contracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
  isRoomUnitId,
  isRoom2UnitId,
  SLOT_GRID,
  SLOT_POSITIONS,
} from './house2002_orientation.mjs';

export {
  buildYardWallSegments,
  verifyHouse2002Contracts,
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
  | 'house_2002_room_1_main'
  | 'house_2002_room_1_study'
  | 'house_2002_room_1_kitchen'
  | 'house_2002_room_1_chamber'
  | 'house_2002_room_1_storage';

export type Room2ModelId =
  | 'house_2002_room_2_loft'
  | 'house_2002_room_2_study'
  | 'house_2002_room_2_chamber';

export type RoomModelId = Room1ModelId | Room2ModelId;

export type YardModelId =
  | 'house_2002_yard_1_woodrack'
  | 'house_2002_yard_1_dryingrack'
  | 'house_2002_yard_1_livestock_shed_a'
  | 'house_2002_yard_1_livestock_shed_b'
  | 'house_2002_yard_1_poultry'
  | 'house_2002_yard_1_veggie_greens'
  | 'house_2002_yard_1_veggie_trellis'
  | 'house_2002_yard_1_veggie_radish'
  | 'house_2002_yard_1_stonework'
  | 'house_2002_yard_1_well'
  | 'house_2002_yard_1_dyevat'
  | 'house_2002_yard_1_flowerbed';

export type DoorModelId =
  | 'house_2002_door_1_wooden'
  | 'house_2002_door_1_carved'
  | 'house_2002_door_1_lattice'
  | 'house_2002_door_1_plants'
  | 'house_2002_door_1_curtained'
  | 'house_2002_door_1_lantern';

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
  'house_2002_room_1_main',
  'house_2002_room_1_study',
  'house_2002_room_1_kitchen',
  'house_2002_room_1_chamber',
  'house_2002_room_1_storage',
] as const;

export const ALL_ROOM_2_IDS: readonly Room2ModelId[] = [
  'house_2002_room_2_loft',
  'house_2002_room_2_study',
  'house_2002_room_2_chamber',
] as const;

export const ALL_ROOM_IDS: readonly RoomModelId[] = [...ALL_ROOM_1_IDS, ...ALL_ROOM_2_IDS] as const;

export const ALL_YARD_IDS: readonly YardModelId[] = [
  'house_2002_yard_1_woodrack',
  'house_2002_yard_1_dryingrack',
  'house_2002_yard_1_livestock_shed_a',
  'house_2002_yard_1_livestock_shed_b',
  'house_2002_yard_1_poultry',
  'house_2002_yard_1_veggie_greens',
  'house_2002_yard_1_veggie_trellis',
  'house_2002_yard_1_veggie_radish',
  'house_2002_yard_1_stonework',
  'house_2002_yard_1_well',
  'house_2002_yard_1_dyevat',
  'house_2002_yard_1_flowerbed',
] as const;

export const ALL_DOOR_IDS: readonly DoorModelId[] = [
  'house_2002_door_1_wooden',
  'house_2002_door_1_carved',
  'house_2002_door_1_lattice',
  'house_2002_door_1_plants',
  'house_2002_door_1_curtained',
  'house_2002_door_1_lantern',
] as const;

export const SOCKET_DEFINITIONS = {
  socket_door: { desc: '标准门套挂接点 (2.20宽 × 2.16高)' },
  socket_light_house_1: { desc: '较弱光源挂点 (二层挑廊长明灯、走道壁灯)' },
  socket_light_house_2: { desc: '较强光源挂点 (门口挑梁大红灯笼)' },
};

export function validateUpgradedWatersideHouseLayout(slots: Record<SlotId, string>) {
  return validateHouse2002Layout(slots);
}

export function planUpgradedWatersideDoors(slots: Record<SlotId, string>, preferredDoor: DoorModelId = 'house_2002_door_1_carved') {
  const layout = resolveHouse2002Layout(slots);
  return layout.doors.map((d: any) => ({
    modelId: preferredDoor,
    ...d,
  }));
}

export function planUpgradedWatersideCompound(slots: Record<SlotId, string>, preferredDoor: DoorModelId = 'house_2002_door_1_carved') {
  const val = validateHouse2002Layout(slots);
  if (!val.valid) {
    throw new Error(`非法布局配置: ${val.reason}`);
  }

  const layout = resolveHouse2002Layout(slots);
  const plannedDoors = planUpgradedWatersideDoors(slots, preferredDoor);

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
