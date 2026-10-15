import {
  resolveHouseLayout,
  validateHouseLayout as validateLayoutByKernel,
  buildYardWallSegments,
  verifyHouseOrientationContracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
  type ResolvedHouseLayout,
} from '../house_orientation.mjs';

export { buildYardWallSegments, verifyHouseOrientationContracts, FACE_ZH, fmtDeg };

export type SlotId = 'TL' | 'TR' | 'BL' | 'BR';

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

export const ALL_ROOM_IDS = [
  'house_1005_room_1_main',
  'house_1005_room_1_granary',
  'house_1005_room_1_kitchen',
  'house_1005_room_1_workshop',
  'house_1005_room_1_chamber',
] as const;

export const ALL_YARD_IDS = [
  'house_1005_yard_1_woodrack',
  'house_1005_yard_1_dryingrack',
  'house_1005_yard_1_livestock_cattle',
  'house_1005_yard_1_livestock_sheep',
  'house_1005_yard_1_livestock_pig',
  'house_1005_yard_1_veggie_cabbage',
  'house_1005_yard_1_veggie_trellis',
  'house_1005_yard_1_veggie_garlic',
  'house_1005_yard_1_flower_peony',
  'house_1005_yard_1_flower_wild',
  'house_1005_yard_1_dyevat',
  'house_1005_yard_1_mill',
  'house_1005_yard_1_grainstack',
] as const;

export const ALL_DOOR_IDS = [
  'house_1005_door_1_wooden',
  'house_1005_door_1_shield',
  'house_1005_door_1_plants',
] as const;

export type RoomModelId = typeof ALL_ROOM_IDS[number];
export type YardModelId = typeof ALL_YARD_IDS[number];
export type DoorModelId = typeof ALL_DOOR_IDS[number];

export interface SlotInput {
  isRoom: boolean;
  modelId?: string;
}

export function validateRammedEarthHouseLayout(slots: Record<SlotId, SlotInput>) {
  const unitSlots: Record<string, string> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    unitSlots[id] = slots[id]?.isRoom ? 'house_1005_room_1_main' : 'house_1005_yard_1_woodrack';
  }
  const val = validateLayoutByKernel(unitSlots, isYardUnitId);
  return {
    valid: val.valid,
    roomCount: val.roomCount,
    yardCount: val.yardCount,
    topology: val.topology,
    reason: val.reason,
  };
}

export function planRammedEarthDoors(
  roomSlots: SlotId[],
  yardSlots: SlotId[],
  preferredDoor: string = 'house_1005_door_1_wooden'
) {
  const roomSet = new Set(roomSlots);
  const slots: Record<string, string> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    slots[id] = roomSet.has(id) ? 'house_1005_room_1_main' : 'house_1005_yard_1_woodrack';
  }
  const layout = resolveHouseLayout(slots, { isYard: isYardUnitId });
  return layout.rooms.flatMap((r) => r.doorFaces.map((d) => ({
    modelId: preferredDoor,
    targetSlot: r.slot,
    slot: r.slot,
    wall: d.wall,
    type: d.type,
    face: d.face,
    target: d.target,
    desc: d.type === 'outward'
      ? `${r.slot} 单元${FACE_ZH[d.face]}墙（朝外大门）`
      : `${r.slot} 单元${FACE_ZH[d.face]}墙（通向 ${d.target} 院）`,
  })));
}

export function planRammedEarthHouseCompound(
  slots: Record<SlotId, SlotInput>,
  preferredDoor: string = 'house_1005_door_1_wooden'
) {
  const val = validateRammedEarthHouseLayout(slots);
  if (!val.valid) {
    throw new Error(`非法布局配置: ${val.reason}`);
  }

  const roomSlots: SlotId[] = [];
  const yardSlots: SlotId[] = [];

  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    if (slots[id]?.isRoom) roomSlots.push(id);
    else yardSlots.push(id);
  }

  const plannedDoors = planRammedEarthDoors(roomSlots, yardSlots, preferredDoor);

  const unitSlots: Record<string, string> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    unitSlots[id] = slots[id]?.isRoom ? 'house_1005_room_1_main' : 'house_1005_yard_1_woodrack';
  }
  const layout = resolveHouseLayout(unitSlots, { isYard: isYardUnitId });

  let roofType = 'single';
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

  const units: Record<string, { slot: SlotId; type: 'room' | 'yard'; modelId: string }> = {};
  for (const id of ['TL', 'TR', 'BL', 'BR'] as SlotId[]) {
    const isRoom = slots[id].isRoom;
    const defaultModel = isRoom ? ALL_ROOM_IDS[0] : ALL_YARD_IDS[0];
    units[id] = {
      slot: id,
      type: isRoom ? 'room' : 'yard',
      modelId: slots[id].modelId || defaultModel,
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
