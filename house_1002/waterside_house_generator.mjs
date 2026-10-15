import {
  resolveHouseLayout,
  validateHouseLayout as validateLayoutByKernel,
  buildYardWallSegments,
  verifyHouseOrientationContracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
} from '../house_orientation.mjs';

export { buildYardWallSegments, verifyHouseOrientationContracts, FACE_ZH, fmtDeg };

export const SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_ROOM_IDS = [
  'house_1002_room_1_main',
  'house_1002_room_1_study',
  'house_1002_room_1_kitchen',
  'house_1002_room_1_chamber',
  'house_1002_room_1_storage',
];

export const ALL_YARD_IDS = [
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
];

export const ALL_DOOR_IDS = [
  'house_1002_door_1_wooden',
  'house_1002_door_1_carved',
  'house_1002_door_1_plants',
  'house_1002_door_1_curtained',
];

export function validateWatersideHouseLayout(slots) {
  const unitSlots = {};
  for (const id of ['TL', 'TR', 'BL', 'BR']) {
    unitSlots[id] = slots[id]?.isRoom ? 'house_1002_room_1_main' : 'house_1002_yard_1_woodrack';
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

export function planWatersideDoors(roomSlots, yardSlots, preferredDoor = 'house_1002_door_1_wooden') {
  const roomSet = new Set(roomSlots);
  const slots = {};
  for (const id of ['TL', 'TR', 'BL', 'BR']) {
    slots[id] = roomSet.has(id) ? 'house_1002_room_1_main' : 'house_1002_yard_1_woodrack';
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

export function planWatersideHouseCompound(slots, preferredDoor = 'house_1002_door_1_wooden') {
  const val = validateWatersideHouseLayout(slots);
  if (!val.valid) {
    throw new Error(`非法布局配置: ${val.reason}`);
  }

  const roomSlots = [];
  const yardSlots = [];

  for (const id of ['TL', 'TR', 'BL', 'BR']) {
    if (slots[id]?.isRoom) roomSlots.push(id);
    else yardSlots.push(id);
  }

  const plannedDoors = planWatersideDoors(roomSlots, yardSlots, preferredDoor);

  // 内核完整决策（含合并墙、院墙缺口、规则日志）
  const unitSlots = {};
  for (const id of ['TL', 'TR', 'BL', 'BR']) {
    unitSlots[id] = slots[id]?.isRoom ? 'house_1002_room_1_main' : 'house_1002_yard_1_woodrack';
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

  const units = {};
  for (const id of ['TL', 'TR', 'BL', 'BR']) {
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
    // 内核决策直通（供检视器 / 主游戏读取，无需复算）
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
