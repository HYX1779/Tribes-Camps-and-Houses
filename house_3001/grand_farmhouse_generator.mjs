import {
  resolveHouse3001Layout,
  validateHouse3001Layout,
  buildYardWallSegments,
  verifyHouse3001Contracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
  isYard2UnitId,
  isRoomUnitId,
  isRoom2UnitId,
  isRoom3UnitId,
  SLOT_GRID,
  SLOT_POSITIONS,
  ALL_SLOTS,
  QUADRANTS,
  ALL_QUADRANTS,
} from './house3001_orientation.mjs';

export {
  resolveHouse3001Layout,
  validateHouse3001Layout,
  buildYardWallSegments,
  verifyHouse3001Contracts,
  FACE_ZH,
  fmtDeg,
  isYardUnitId,
  isYard2UnitId,
  isRoomUnitId,
  isRoom2UnitId,
  isRoom3UnitId,
  SLOT_GRID,
  SLOT_POSITIONS,
  ALL_SLOTS,
  QUADRANTS,
  ALL_QUADRANTS,
};

export const ALL_ROOM_1_IDS = [
  'house_3001_room_1_main',
  'house_3001_room_1_wing',
  'house_3001_room_1_kitchen',
  'house_3001_room_1_storage',
  'house_3001_room_1_workshop',
];

export const ALL_ROOM_2_IDS = [
  'house_3001_room_2_loft',
  'house_3001_room_2_granary',
  'house_3001_room_2_study',
];

export const ALL_ROOM_3_IDS = [
  'house_3001_room_3_tower',
];

export const ALL_ROOM_IDS = [
  ...ALL_ROOM_1_IDS,
  ...ALL_ROOM_2_IDS,
  ...ALL_ROOM_3_IDS,
];

export const ALL_YARD_1_IDS = [
  'house_3001_yard_1_wild',
  'house_3001_yard_1_poultry',
  'house_3001_yard_1_pigsty',
  'house_3001_yard_1_cattleshed',
  'house_3001_yard_1_veggie',
  'house_3001_yard_1_herb',
  'house_3001_yard_1_garden',
  'house_3001_yard_1_doghouse',
  'house_3001_yard_1_theatre',
  'house_3001_yard_1_martial',
  'house_3001_yard_1_tea_garden',
];

export const ALL_YARD_2_IDS = [
  'house_3001_yard_2_stable_martial',
  'house_3001_yard_2_pond_garden',
  'house_3001_yard_2_dyeworks',
];

export const ALL_DOOR_IDS = [
  'house_3001_door_1_carved_lantern',
  'house_3001_door_1_lattice_lantern',
  'house_3001_door_1_riveted_lantern',
  'house_3001_door_1_handle_lantern',
  'house_3001_door_1_red_lantern',
];

export function validateLayout(slots) {
  return validateHouse3001Layout(slots);
}

export function generateHouse3001Compound(slots, doorId = 'house_3001_door_1_carved_lantern', yard2Id = null) {
  const validation = validateHouse3001Layout(slots);
  if (!validation.valid) {
    throw new Error(`[house_3001] 格局校验失败: ${validation.reason}`);
  }

  const layout = resolveHouse3001Layout(slots);

  return {
    category: 'house_3001',
    gridSize: '24x24 (3x3 由9个8x8单元构成)',
    slots,
    doorId,
    yard2Id: layout.mergedQuadrant ? (yard2Id || ALL_YARD_2_IDS[0]) : null,
    validation,
    layout,
  };
}

export function generateRandomHouse3001Compound(options = {}) {
  const {
    roomCount = 4,
    preferYard2 = true,
  } = options;

  const slots = {};

  // 中心 C 强制为 yard_1
  slots.C = ALL_YARD_1_IDS[Math.floor(Math.random() * ALL_YARD_1_IDS.length)];

  if (preferYard2) {
    // 随机挑选一个 2×2 象限全部设为 yard，从而
    const qKey = ALL_QUADRANTS[Math.floor(Math.random() * ALL_QUADRANTS.length)];
    const quad = QUADRANTS[qKey];
    for (const s of quad.slots) {
      slots[s] = ALL_YARD_1_IDS[Math.floor(Math.random() * ALL_YARD_1_IDS.length)];
    }

    // 剩余格位填充 rooms (至少 3 房相连)
    const remaining = ALL_SLOTS.filter((s) => !slots[s]);
    for (let i = 0; i < remaining.length; i++) {
      const s = remaining[i];
      if (i < 3 || Math.random() > 0.4) {
        // 房
        const pool = (i === 0 && Math.random() > 0.5) ? ALL_ROOM_3_IDS : (i === 1 && Math.random() > 0.5) ? ALL_ROOM_2_IDS : ALL_ROOM_1_IDS;
        slots[s] = pool[Math.floor(Math.random() * pool.length)];
      } else {
        slots[s] = ALL_YARD_1_IDS[Math.floor(Math.random() * ALL_YARD_1_IDS.length)];
      }
    }
  } else {
    // 随机分配至少 3 房
    const outerSlots = ALL_SLOTS.filter((s) => s !== 'C');
    // 选一条边作为连通房翼
    const edges = [
      ['TL', 'TC', 'TR'],
      ['TL', 'ML', 'BL'],
      ['TR', 'MR', 'BR'],
      ['BL', 'BC', 'BR'],
    ];
    const chosenEdge = edges[Math.floor(Math.random() * edges.length)];
    for (const s of chosenEdge) {
      slots[s] = ALL_ROOM_1_IDS[Math.floor(Math.random() * ALL_ROOM_1_IDS.length)];
    }
    // 剩余格位填充
    for (const s of outerSlots) {
      if (!slots[s]) {
        slots[s] = (Math.random() > 0.6)
          ? ALL_ROOM_2_IDS[Math.floor(Math.random() * ALL_ROOM_2_IDS.length)]
          : ALL_YARD_1_IDS[Math.floor(Math.random() * ALL_YARD_1_IDS.length)];
      }
    }
  }

  const door = ALL_DOOR_IDS[Math.floor(Math.random() * ALL_DOOR_IDS.length)];
  const yard2 = ALL_YARD_2_IDS[Math.floor(Math.random() * ALL_YARD_2_IDS.length)];

  return generateHouse3001Compound(slots, door, yard2);
}
