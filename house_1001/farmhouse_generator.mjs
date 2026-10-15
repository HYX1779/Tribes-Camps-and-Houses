export const SLOT_COORDINATES = {
  TL: { col: 0, row: 0, offsetX: -4, offsetZ: -4 },
  TR: { col: 1, row: 0, offsetX: 4, offsetZ: -4 },
  BL: { col: 0, row: 1, offsetX: -4, offsetZ: 4 },
  BR: { col: 1, row: 1, offsetX: 4, offsetZ: 4 },
};

export const ALL_ROOM_IDS = [
  'room_main',
  'room_wing',
  'room_kitchen',
  'room_storage',
  'room_corridor',
  'room_granary',
  'room_winery',
  'room_weaver',
  'room_herbal',
  'room_workshop',
];

export const ALL_YARD_IDS = [
  'yard_wild',
  'yard_poultry',
  'yard_pigsty',
  'yard_cattleshed',
  'yard_veggie',
  'yard_herb',
  'yard_garden',
  'yard_doghouse',
];

export const ALL_DOOR_IDS = [
  'door_wicker',
  'door_wooden',
  'door_bolted',
  'door_curtained',
];

export function validateFarmhouseLayout(slots) {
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
    return {
      valid: true,
      roomCount: 1,
      yardCount: 3,
      topology: `1_room_3_yard_${roomSlots[0].toLowerCase()}`,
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

  if (roomCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      topology: `3_room_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
    };
  }

  // 2 房 2 院：核心关键校验！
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

  return {
    valid: false,
    roomCount: 2,
    yardCount: 2,
    topology: '2_room_diagonal_invalid',
    reason: `房格子处于对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合规划规则。`,
  };
}

export function generateRandomFarmhouse(name = '随机古代农舍') {
  const validRoomTopologies = [
    ['TL'], ['TR'], ['BL'], ['BR'],
    ['TL', 'TR'],
    ['BL', 'BR'],
    ['TL', 'BL'],
    ['TR', 'BR'],
    ['TL', 'TR', 'BL'],
    ['TL', 'TR', 'BR'],
    ['TL', 'BL', 'BR'],
    ['TR', 'BL', 'BR'],
    ['TL', 'TR', 'BL', 'BR'],
  ];

  const pickedRooms = validRoomTopologies[Math.floor(Math.random() * validRoomTopologies.length)];
  const roomSet = new Set(pickedRooms);

  const units = {};
  const allSlots = ['TL', 'TR', 'BL', 'BR'];

  for (const slot of allSlots) {
    if (roomSet.has(slot)) {
      const modelId = ALL_ROOM_IDS[Math.floor(Math.random() * ALL_ROOM_IDS.length)];
      units[slot] = { slot, type: 'room', modelId, rotationY: 0 };
    } else {
      const modelId = ALL_YARD_IDS[Math.floor(Math.random() * ALL_YARD_IDS.length)];
      units[slot] = { slot, type: 'yard', modelId, rotationY: 0 };
    }
  }

  const validation = validateFarmhouseLayout({
    TL: { isRoom: roomSet.has('TL') },
    TR: { isRoom: roomSet.has('TR') },
    BL: { isRoom: roomSet.has('BL') },
    BR: { isRoom: roomSet.has('BR') },
  });

  // 门设置：全院取消外围围栏外门，只在房屋通往院落交界
  const doorId = 'door_wooden';
  let doorPosition = [-4, 0, -0.6];
  let doorRotationY = 0;

  if (validation.yardCount > 0) {
    const doorPriorities = [
      { room: 'TL', yard: 'BL', pos: [-4, 0, -0.6], rot: 0 },
      { room: 'TR', yard: 'BR', pos: [4, 0, -0.6], rot: 0 },
      { room: 'TL', yard: 'TR', pos: [-0.6, 0, -4], rot: Math.PI / 2 },
      { room: 'TR', yard: 'TL', pos: [0.6, 0, -4], rot: -Math.PI / 2 },
      { room: 'BL', yard: 'BR', pos: [-0.6, 0, 4], rot: Math.PI / 2 },
      { room: 'BR', yard: 'BL', pos: [0.6, 0, 4], rot: -Math.PI / 2 },
      { room: 'BL', yard: 'TL', pos: [-4, 0, 0.6], rot: Math.PI },
      { room: 'BR', yard: 'TR', pos: [4, 0, 0.6], rot: Math.PI },
    ];
    for (const p of doorPriorities) {
      if (roomSet.has(p.room) && !roomSet.has(p.yard)) {
        doorPosition = p.pos;
        doorRotationY = p.rot;
        break;
      }
    }
  } else {
    doorPosition = [-4, 0, 7.4]; // 4房无院：正南主大门
  }

  return {
    name,
    topology: validation.topology,
    units,
    door: {
      modelId: doorId,
      position: doorPosition,
      rotationY: doorRotationY,
    },
  };
}

export function getConnectedRoofDescriptor(roomSlots) {
  const roomSet = new Set(roomSlots);
  const roofs = [];

  if (roomSlots.length === 1) {
    const coords = { TL: [-4, -4], TR: [4, -4], BL: [-4, 4], BR: [4, 4] };
    const [cx, cz] = coords[roomSlots[0]];
    roofs.push({ cx, cz, spanW: 8.4, spanD: 8.4, ridgeLen: 5.2, ridgeDir: 'X' });
  } else if (roomSlots.length === 2) {
    if (roomSet.has('TL') && roomSet.has('TR')) {
      roofs.push({ cx: 0, cz: -4, spanW: 16.4, spanD: 8.4, ridgeLen: 13.2, ridgeDir: 'X' });
    } else if (roomSet.has('BL') && roomSet.has('BR')) {
      roofs.push({ type: 'rect', cx: 0, cz: 4, spanW: 16.4, spanD: 8.4, ridgeLen: 13.2, ridgeDir: 'X' });
    } else if (roomSet.has('TL') && roomSet.has('BL')) {
      roofs.push({ type: 'rect', cx: -4, cz: 0, spanW: 8.4, spanD: 16.4, ridgeLen: 13.2, ridgeDir: 'Z' });
    } else if (roomSet.has('TR') && roomSet.has('BR')) {
      roofs.push({ type: 'rect', cx: 4, cz: 0, spanW: 8.4, spanD: 16.4, ridgeLen: 13.2, ridgeDir: 'Z' });
    }
  } else if (roomSlots.length === 3) {
    const missingSlot = ['TL', 'TR', 'BL', 'BR'].find(s => !roomSet.has(s));
    let cornerSlot;
    let cx, cz, farX, farZ;
    if (missingSlot === 'BR') {
      cornerSlot = 'TL'; cx = -4; cz = -4; farX = 4; farZ = 4;
    } else if (missingSlot === 'BL') {
      cornerSlot = 'TR'; cx = 4; cz = -4; farX = -4; farZ = 4;
    } else if (missingSlot === 'TR') {
      cornerSlot = 'BL'; cx = -4; cz = 4; farX = 4; farZ = -4;
    } else {
      cornerSlot = 'BR'; cx = 4; cz = 4; farX = -4; farZ = -4;
    }
    roofs.push({ type: 'l_shape', missingSlot, cornerSlot, cx, cz, farX, farZ });
  } else if (roomSlots.length === 4) {
    roofs.push({ type: 'rect', cx: 0, cz: -4, spanW: 16.4, spanD: 8.4, ridgeLen: 13.2, ridgeDir: 'X' });
    roofs.push({ type: 'rect', cx: 0, cz: 4, spanW: 16.4, spanD: 8.4, ridgeLen: 13.2, ridgeDir: 'X' });
    roofs.push({ type: 'rect', cx: -4, cz: 0, spanW: 8.4, spanD: 16.4, ridgeLen: 13.2, ridgeDir: 'Z' });
    roofs.push({ type: 'rect', cx: 4, cz: 0, spanW: 8.4, spanD: 16.4, ridgeLen: 13.2, ridgeDir: 'Z' });
  }

  return roofs;
}

export function getConnectedRoomBridges(roomSlots) {
  const roomSet = new Set(roomSlots);
  const bridges = [];
  const wallH = 2.16;
  const wallY = 0.20 + wallH / 2;
  const beamY = 2.46;

  // 1. TL 与 TR 连通
  if (roomSet.has('TL') && roomSet.has('TR')) {
    bridges.push({ part: 'foundation', position: [0, 0.125, -4], size: [1.0, 0.15, 7.2], material: 'WallBase' });
    bridges.push({ part: 'wall', position: [0, wallY, -7.4], size: [1.00, wallH, 0.32], material: 'WallEarth' });
    bridges.push({ part: 'beam', position: [0, beamY, -7.4], size: [1.00, 0.20, 0.24], material: 'WoodPillar' });
    if (!roomSet.has('BL') || !roomSet.has('BR')) {
      bridges.push({ part: 'wall', position: [0, wallY, -0.6], size: [1.00, wallH, 0.32], material: 'WallEarth' });
      bridges.push({ part: 'beam', position: [0, beamY, -0.6], size: [1.00, 0.20, 0.24], material: 'WoodPillar' });
    }
    bridges.push({ part: 'interior_tie_beam', position: [0, beamY, -4], size: [0.20, 0.20, 6.56], material: 'WoodPillar' });
  }

  // 2. BL 与 BR 连通
  if (roomSet.has('BL') && roomSet.has('BR')) {
    bridges.push({ part: 'foundation', position: [0, 0.125, 4], size: [1.0, 0.15, 7.2], material: 'WallBase' });
    bridges.push({ part: 'wall', position: [0, wallY, 7.4], size: [1.00, wallH, 0.32], material: 'WallEarth' });
    bridges.push({ part: 'beam', position: [0, beamY, 7.4], size: [1.00, 0.20, 0.24], material: 'WoodPillar' });
    if (!roomSet.has('TL') || !roomSet.has('TR')) {
      bridges.push({ part: 'wall', position: [0, wallY, 0.6], size: [1.00, wallH, 0.32], material: 'WallEarth' });
      bridges.push({ part: 'beam', position: [0, beamY, 0.6], size: [1.00, 0.20, 0.24], material: 'WoodPillar' });
    }
    bridges.push({ part: 'interior_tie_beam', position: [0, beamY, 4], size: [0.20, 0.20, 6.56], material: 'WoodPillar' });
  }

  // 3. TL 与 BL 连通
  if (roomSet.has('TL') && roomSet.has('BL')) {
    bridges.push({ part: 'foundation', position: [-4, 0.125, 0], size: [7.2, 0.15, 1.0], material: 'WallBase' });
    bridges.push({ part: 'wall', position: [-7.4, wallY, 0], size: [0.32, wallH, 1.44], material: 'WallEarth' });
    bridges.push({ part: 'beam', position: [-7.4, beamY, 0], size: [0.24, 0.20, 1.44], material: 'WoodPillar' });
    if (!roomSet.has('TR') || !roomSet.has('BR')) {
      bridges.push({ part: 'wall', position: [-0.6, wallY, 0], size: [0.32, wallH, 1.44], material: 'WallEarth' });
      bridges.push({ part: 'beam', position: [-0.6, beamY, 0], size: [0.24, 0.20, 1.44], material: 'WoodPillar' });
    }
    bridges.push({ part: 'interior_tie_beam', position: [-4, beamY, 0], size: [6.56, 0.20, 0.20], material: 'WoodPillar' });
  }

  // 4. TR 与 BR 连通
  if (roomSet.has('TR') && roomSet.has('BR')) {
    bridges.push({ part: 'foundation', position: [4, 0.125, 0], size: [7.2, 0.15, 1.0], material: 'WallBase' });
    bridges.push({ part: 'wall', position: [7.4, wallY, 0], size: [0.32, wallH, 1.44], material: 'WallEarth' });
    bridges.push({ part: 'beam', position: [7.4, beamY, 0], size: [0.24, 0.20, 1.44], material: 'WoodPillar' });
    if (!roomSet.has('TL') || !roomSet.has('BL')) {
      bridges.push({ part: 'wall', position: [0.6, wallY, 0], size: [0.32, wallH, 1.44], material: 'WallEarth' });
      bridges.push({ part: 'beam', position: [0.6, beamY, 0], size: [0.24, 0.20, 1.44], material: 'WoodPillar' });
    }
    bridges.push({ part: 'interior_tie_beam', position: [4, beamY, 0], size: [6.56, 0.20, 0.20], material: 'WoodPillar' });
  }

  // 5. 4房中基座平接
  if (roomSlots.length === 4) {
    bridges.push({ part: 'foundation', position: [0, 0.125, 0], size: [1.0, 0.15, 1.0], material: 'WallBase' });
  }

  return bridges;
}

export function getMergedFenceSegments(yardSlots) {
  const segments = [];
  const slotCoords = {
    TL: { col: 0, row: 0, minX: -8, maxX: 0, minZ: -8, maxZ: 0, cx: -4, cz: -4 },
    TR: { col: 1, row: 0, minX: 0, maxX: 8, minZ: -8, maxZ: 0, cx: 4, cz: -4 },
    BL: { col: 0, row: 1, minX: -8, maxX: 0, minZ: 0, maxZ: 8, cx: -4, cz: 4 },
    BR: { col: 1, row: 1, minX: 0, maxX: 8, minZ: 0, maxZ: 8, cx: 4, cz: 4 },
  };

  for (const s of yardSlots) {
    const c = slotCoords[s];
    if (c.row === 0) segments.push({ x1: c.minX, z1: -7.9, x2: c.maxX, z2: -7.9 });
    if (c.col === 0) segments.push({ x1: -7.9, z1: c.minZ, x2: -7.9, z2: c.maxZ });
    if (c.col === 1) segments.push({ x1: 7.9, z1: c.minZ, x2: 7.9, z2: c.maxZ });
    if (c.row === 1) {
      segments.push({ x1: c.minX, z1: 7.9, x2: c.maxX, z2: 7.9 });
    }
  }

  return segments;
}

// 若直接运行本脚本，执行自检演示
if (process.argv[1]?.endsWith('farmhouse_generator.mjs')) {
  console.log('=== 古代农舍组合规则自检与生成演示 ===\n');

  console.log('1. 对角线非法测试 (TL + BR 为房，TR + BL 为院)：');
  const badDiag = validateFarmhouseLayout({
    TL: { isRoom: true },
    TR: { isRoom: false },
    BL: { isRoom: false },
    BR: { isRoom: true },
  });
  console.log(badDiag);

  console.log('\n2. 正交合法测试 (TL + TR 为房，BL + BR 为院)：');
  const goodOrtho = validateFarmhouseLayout({
    TL: { isRoom: true },
    TR: { isRoom: true },
    BL: { isRoom: false },
    BR: { isRoom: false },
  });
  console.log(goodOrtho);

  console.log('\n3. 随机生成 3 套合法古代农舍案例：');
  for (let i = 1; i <= 3; i++) {
    const house = generateRandomFarmhouse(`农家小筑_${i}`);
    console.log(`\n[案例 ${i}] ${house.name} (${house.topology})`);
    console.log(`- TL: [${house.units.TL.type}] ${house.units.TL.modelId}`);
    console.log(`- TR: [${house.units.TR.type}] ${house.units.TR.modelId}`);
    console.log(`- BL: [${house.units.BL.type}] ${house.units.BL.modelId}`);
    console.log(`- BR: [${house.units.BR.type}] ${house.units.BR.modelId}`);
    console.log(`- 院门: ${house.door.modelId} @ [${house.door.position.join(', ')}]`);
  }
}
