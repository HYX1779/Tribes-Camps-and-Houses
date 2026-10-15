export const SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_ROOM_IDS = [
  'house_1004_room_1_living',
  'house_1004_room_1_granary',
  'house_1004_room_1_terrace',
  'house_1004_room_1_workshop',
  'house_1004_room_1_bakery',
  'house_1004_room_1_dome',
];

export const ALL_YARD_IDS = [
  'house_1004_yard_1_woodrack',
  'house_1004_yard_1_dryingrack',
  'house_1004_yard_1_pen_stone',
  'house_1004_yard_1_pen_wood',
  'house_1004_yard_1_pen_shade',
  'house_1004_yard_1_seafood',
  'house_1004_yard_1_stove',
  'house_1004_yard_1_dyevat',
  'house_1004_yard_1_forge',
];

export const ALL_DOOR_IDS = [
  'house_1004_door_1_wooden',
  'house_1004_door_1_shield',
  'house_1004_door_1_plants',
];

export function validateCoastalHouseLayout(slots) {
  const roomSlots = [];
  const yardSlots = [];

  for (const id of ['TL', 'TR', 'BL', 'BR']) {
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

  if (roomCount === 1) {
    const slot = roomSlots[0];
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_room_3_yard_${slot.toLowerCase()}`,
    };
  }

  if (roomCount === 2) {
    const [r1, r2] = roomSlots.sort();
    if (r1 === 'TL' && r2 === 'TR') return { valid: true, roomCount: 2, yardCount: 2, topology: '2_room_2_yard_ortho_north_row' };
    if (r1 === 'BL' && r2 === 'BR') return { valid: true, roomCount: 2, yardCount: 2, topology: '2_room_2_yard_ortho_south_row' };
    if (r1 === 'TL' && r2 === 'BL') return { valid: true, roomCount: 2, yardCount: 2, topology: '2_room_2_yard_ortho_west_col' };
    if (r1 === 'TR' && r2 === 'BR') return { valid: true, roomCount: 2, yardCount: 2, topology: '2_room_2_yard_ortho_east_col' };

    return {
      valid: false,
      roomCount: 2,
      yardCount: 2,
      topology: '2_room_diagonal_invalid',
      reason: `房格子处于对角线 [${r1}, ${r2}]，未在上下或左右正交相连，无法构成合规白垩平顶民居。`,
    };
  }

  if (roomCount === 3) {
    const yard = yardSlots[0];
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_room_1_yard_l_shape_no_${yard.toLowerCase()}`,
    };
  }

  if (roomCount === 4) {
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      topology: '4_room_quad_connected',
    };
  }

  return {
    valid: false,
    roomCount,
    yardCount,
    topology: 'unknown',
    reason: '未知布局状态。',
  };
}

export function generateRandomCoastalHouse(options = {}) {
  const topologies = [
    { TL: true, TR: false, BL: false, BR: false },
    { TL: false, TR: true, BL: false, BR: false },
    { TL: false, TR: false, BL: true, BR: false },
    { TL: false, TR: false, BL: false, BR: true },
    { TL: true, TR: true, BL: false, BR: false },
    { TL: false, TR: false, BL: true, BR: true },
    { TL: true, TR: false, BL: true, BR: false },
    { TL: false, TR: true, BL: false, BR: true },
    { TL: true, TR: true, BL: true, BR: false },
    { TL: true, TR: true, BL: false, BR: true },
    { TL: true, TR: false, BL: true, BR: true },
    { TL: false, TR: true, BL: true, BR: true },
    { TL: true, TR: true, BL: true, BR: true },
  ];

  let filtered = topologies;
  if (options.preferTopology === '1_room') filtered = topologies.slice(0, 4);
  else if (options.preferTopology === '2_room') filtered = topologies.slice(4, 8);
  else if (options.preferTopology === '3_room') filtered = topologies.slice(8, 12);
  else if (options.preferTopology === '4_room') filtered = topologies.slice(12, 13);

  const choice = filtered[Math.floor(Math.random() * filtered.length)];
  const slotsConfig = {
    TL: { isRoom: choice.TL },
    TR: { isRoom: choice.TR },
    BL: { isRoom: choice.BL },
    BR: { isRoom: choice.BR },
  };

  const validation = validateCoastalHouseLayout(slotsConfig);
  const units = [];

  for (const slot of ['TL', 'TR', 'BL', 'BR']) {
    const isRoom = slotsConfig[slot].isRoom;
    const coord = SLOT_COORDINATES[slot];
    const modelId = isRoom
      ? ALL_ROOM_IDS[Math.floor(Math.random() * ALL_ROOM_IDS.length)]
      : ALL_YARD_IDS[Math.floor(Math.random() * ALL_YARD_IDS.length)];

    units.push({
      slot,
      modelId,
      type: isRoom ? 'room' : 'yard',
      position: [coord.offsetX, 0, coord.offsetZ],
    });
  }

  const doorId = options.doorId || ALL_DOOR_IDS[Math.floor(Math.random() * ALL_DOOR_IDS.length)];
  const roomUnits = units.filter((u) => u.type === 'room');
  const targetRoom = roomUnits[0] || units[0];

  return {
    valid: validation.valid,
    topology: validation.topology,
    units,
    door: {
      modelId: doorId,
      targetSlot: targetRoom.slot,
    },
  };
}
