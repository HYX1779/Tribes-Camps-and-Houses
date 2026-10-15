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

export const SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_ROOM_1_IDS = [
  'house_2001_room_1_main',
  'house_2001_room_1_wing',
  'house_2001_room_1_kitchen',
  'house_2001_room_1_storage',
  'house_2001_room_1_workshop',
];

export const ALL_ROOM_2_IDS = [
  'house_2001_room_2_loft',
  'house_2001_room_2_granary',
  'house_2001_room_2_study',
];

export const ALL_ROOM_IDS = [...ALL_ROOM_1_IDS, ...ALL_ROOM_2_IDS];

export const ALL_YARD_IDS = [
  'house_2001_yard_1_wild',
  'house_2001_yard_1_poultry',
  'house_2001_yard_1_pigsty',
  'house_2001_yard_1_cattleshed',
  'house_2001_yard_1_veggie',
  'house_2001_yard_1_herb',
  'house_2001_yard_1_garden',
  'house_2001_yard_1_doghouse',
];

export const ALL_DOOR_IDS = [
  'house_2001_door_1_carved',
  'house_2001_door_1_lattice',
  'house_2001_door_1_red',
  'house_2001_door_1_riveted',
  'house_2001_door_1_handle',
  'house_2001_door_1_lantern',
];

export const SOCKET_DEFINITIONS = {
  socket_door: { desc: '标准门套挂接点 (2.20宽 × 2.16高)' },
  socket_light_house_1: { desc: '较弱光源挂点 (二层挑廊长明灯、回廊壁灯)' },
  socket_light_house_2: { desc: '较强光源挂点 (门口挑梁大红灯笼)' },
};

export function validateUpgradedFarmhouseLayout(slots) {
  return validateHouse2001Layout(slots);
}

export function planUpgradedFarmhouseDoors(slots, preferredDoor = 'house_2001_door_1_carved') {
  const layout = resolveHouse2001Layout(slots);
  return layout.doors.map((d) => ({
    modelId: preferredDoor,
    ...d,
  }));
}

export function planUpgradedFarmhouseCompound(slots, preferredDoor = 'house_2001_door_1_carved') {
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

export function generateRandomUpgradedFarmhouse(name = '随机升级版古代农舍') {
  const validTopologies = [
    // 2 房 2 院 (正交)
    ['TL', 'TR'],
    ['BL', 'BR'],
    ['TL', 'BL'],
    ['TR', 'BR'],
    // 3 房 1 院 (L型)
    ['TL', 'TR', 'BL'],
    ['TL', 'TR', 'BR'],
    ['TL', 'BL', 'BR'],
    ['TR', 'BL', 'BR'],
    // 4 房合宅
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const pickedRooms = validTopologies[Math.floor(Math.random() * validTopologies.length)];
  const roomSet = new Set(pickedRooms);
  const slots = {};

  if (pickedRooms.length === 4) {
    // 4 房必须包含 1 或 2 个双层屋，且若 2 个
    const loftCount = Math.random() < 0.5 ? 1 : 2;
    if (loftCount === 1) {
      const loftSlot = pickedRooms[Math.floor(Math.random() * 4)];
      for (const s of ['TL', 'TR', 'BL', 'BR']) {
        if (s === loftSlot) {
          slots[s] = ALL_ROOM_2_IDS[Math.floor(Math.random() * ALL_ROOM_2_IDS.length)];
        } else {
          slots[s] = ALL_ROOM_1_IDS[Math.floor(Math.random() * ALL_ROOM_1_IDS.length)];
        }
      }
    } else {
      // 2 个并列双层屋
      const parallelPairs = [
        ['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'],
      ];
      const pair = parallelPairs[Math.floor(Math.random() * parallelPairs.length)];
      const pairSet = new Set(pair);
      for (const s of ['TL', 'TR', 'BL', 'BR']) {
        if (pairSet.has(s)) {
          slots[s] = ALL_ROOM_2_IDS[Math.floor(Math.random() * ALL_ROOM_2_IDS.length)];
        } else {
          slots[s] = ALL_ROOM_1_IDS[Math.floor(Math.random() * ALL_ROOM_1_IDS.length)];
        }
      }
    }
  } else {
    // 2 房或 3 房
    for (const s of ['TL', 'TR', 'BL', 'BR']) {
      if (roomSet.has(s)) {
        // 允许随机包含双层屋或单层屋
        const isLoft = Math.random() < 0.35;
        const list = isLoft ? ALL_ROOM_2_IDS : ALL_ROOM_1_IDS;
        slots[s] = list[Math.floor(Math.random() * list.length)];
      } else {
        slots[s] = ALL_YARD_IDS[Math.floor(Math.random() * ALL_YARD_IDS.length)];
      }
    }
  }

  const door = ALL_DOOR_IDS[Math.floor(Math.random() * ALL_DOOR_IDS.length)];
  const compound = planUpgradedFarmhouseCompound(slots, door);

  return {
    name,
    compound,
  };
}
