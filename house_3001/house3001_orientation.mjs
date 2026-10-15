// 一、3×3 格网坐标与方位定义

export const SLOT_GRID = {
  TL: { col: 0, row: 0, pos: [-8, 0, -8], nameZh: '西北' },
  TC: { col: 1, row: 0, pos: [ 0, 0, -8], nameZh: '正北' },
  TR: { col: 2, row: 0, pos: [ 8, 0, -8], nameZh: '东北' },
  ML: { col: 0, row: 1, pos: [-8, 0,  0], nameZh: '正西' },
  C:  { col: 1, row: 1, pos: [ 0, 0,  0], nameZh: '正中' },
  MR: { col: 2, row: 1, pos: [ 8, 0,  0], nameZh: '正东' },
  BL: { col: 0, row: 2, pos: [-8, 0,  8], nameZh: '西南' },
  BC: { col: 1, row: 2, pos: [ 0, 0,  8], nameZh: '正南' },
  BR: { col: 2, row: 2, pos: [ 8, 0,  8], nameZh: '东南' },
};

export const ALL_SLOTS = ['TL', 'TC', 'TR', 'ML', 'C', 'MR', 'BL', 'BC', 'BR'];

export const SLOT_POSITIONS = {
  TL: [-8, 0, -8], TC: [ 0, 0, -8], TR: [ 8, 0, -8],
  ML: [-8, 0,  0],  C: [ 0, 0,  0], MR: [ 8, 0,  0],
  BL: [-8, 0,  8], BC: [ 0, 0,  8], BR: [ 8, 0,  8],
};

/* 四大 2×2 象限（任意 2×2 均必含中心格位 */
export const QUADRANTS = {
  NW: { id: 'NW', nameZh: '西北', slots: ['TL', 'TC', 'ML', 'C'], center: [-4, 0, -4] },
  NE: { id: 'NE', nameZh: '东北', slots: ['TC', 'TR', 'C', 'MR'], center: [ 4, 0, -4] },
  SW: { id: 'SW', nameZh: '西南', slots: ['ML', 'C', 'BL', 'BC'], center: [-4, 0,  4] },
  SE: { id: 'SE', nameZh: '东南', slots: ['C', 'MR', 'BC', 'BR'], center: [ 4, 0,  4] },
};

export const ALL_QUADRANTS = ['NW', 'NE', 'SW', 'SE'];

export const FACES = {
  south: { face: 'south', rotY: 0, normal: { dCol: 0, dRow: 1 }, priority: 0, wall: 'wall_south' },
  east:  { face: 'east',  rotY: Math.PI / 2, normal: { dCol: 1, dRow: 0 }, priority: 1, wall: 'wall_east' },
  west:  { face: 'west',  rotY: -Math.PI / 2, normal: { dCol: -1, dRow: 0 }, priority: 1, wall: 'wall_west' },
  north: { face: 'north', rotY: Math.PI, normal: { dCol: 0, dRow: -1 }, priority: 2, wall: 'wall_north' },
};

export const ALL_FACES = ['south', 'east', 'west', 'north'];
export const FACE_ZH = { south: '南', north: '北', east: '东', west: '西' };

export const WALL_TO_FACE = {
  wall_south: 'south', wall_north: 'north', wall_east: 'east', wall_west: 'west',
};
export const FACE_TO_WALL = {
  south: 'wall_south', north: 'wall_north', east: 'wall_east', west: 'wall_west',
};
export const ALL_WALLS = ['wall_south', 'wall_north', 'wall_east', 'wall_west'];

// 二、类型判定与几何工具

export function isYardUnitId(unitId) {
  if (!unitId) return false;
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  return str.includes('_yard_') || str.startsWith('yard_') || str.startsWith('yard');
}

export function isYard2UnitId(unitId) {
  if (!unitId) return false;
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  return str.includes('_yard_2_') || str.startsWith('yard_2_');
}

export function isRoomUnitId(unitId) {
  if (!unitId) return false;
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  return str.includes('_room_') || str.startsWith('room_') || (!isYardUnitId(unitId) && !str.includes('_door_') && !str.includes('_sample_'));
}

export function isRoom2UnitId(unitId) {
  if (!unitId) return false;
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  return str.includes('_room_2_') || str.startsWith('room_2_');
}

export function isRoom3UnitId(unitId) {
  if (!unitId) return false;
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  return str.includes('_room_3_') || str.startsWith('room_3_');
}

export function neighborSlot(slot, face) {
  const g = SLOT_GRID[slot];
  const f = FACES[face];
  if (!g || !f) return null;
  const col = g.col + f.normal.dCol;
  const row = g.row + f.normal.dRow;
  for (const s of ALL_SLOTS) {
    if (SLOT_GRID[s].col === col && SLOT_GRID[s].row === row) return s;
  }
  return null;
}

export function manhattan(a, b) {
  const ga = SLOT_GRID[a];
  const gb = SLOT_GRID[b];
  if (!ga || !gb) return Infinity;
  return Math.abs(ga.col - gb.col) + Math.abs(ga.row - gb.row);
}

export function areOrthoAdjacent(a, b) {
  return manhattan(a, b) === 1;
}

export function fmtDeg(rad) {
  return ((rad * 180) / Math.PI).toFixed(0);
}

export function slotEdgeWalls(slot) {
  const g = SLOT_GRID[slot];
  if (!g) return [];
  const walls = [];
  if (g.row === 0) walls.push('wall_north');
  if (g.row === 2) walls.push('wall_south');
  if (g.col === 0) walls.push('wall_west');
  if (g.col === 2) walls.push('wall_east');
  return walls;
}

// 三、格局校验（house_30 系列专属：≥3房、

export function validateHouse3001Layout(slots, options = {}) {
  const isYard = options.isYard || isYardUnitId;
  const roomSlots = [];
  const yardSlots = [];
  const room2Slots = [];
  const room3Slots = [];

  for (const id of ALL_SLOTS) {
    if (!slots || !slots[id]) continue;
    const unitVal = slots[id];
    if (isYard(unitVal)) {
      yardSlots.push(id);
    } else {
      roomSlots.push(id);
      if (isRoom2UnitId(unitVal)) room2Slots.push(id);
      if (isRoom3UnitId(unitVal)) room3Slots.push(id);
    }
  }

  const roomCount = roomSlots.length;
  const yardCount = yardSlots.length;

  if (roomCount < 3) {
    return {
      valid: false,
      roomCount,
      yardCount,
      room2Count: room2Slots.length,
      room3Count: room3Slots.length,
      topology: `${roomCount}_room_invalid_too_few`,
      roomSlots,
      yardSlots,
      room2Slots,
      room3Slots,
      mergedQuadrant: null,
      reason: `️ 规则违背：house_30 系列宏大庄园至少需要 3 个屋单元（当前仅 ${roomCount} 间），不合大型庄院规制！`,
    };
  }

  const centerVal = slots ? slots['C'] : null;
  if (!centerVal || !isYard(centerVal)) {
    return {
      valid: false,
      roomCount,
      yardCount,
      room2Count: room2Slots.length,
      room3Count: room3Slots.length,
      topology: 'center_must_be_yard_invalid',
      roomSlots,
      yardSlots,
      room2Slots,
      room3Slots,
      mergedQuadrant: null,
      reason: '️ 规则违背：九宫格正中心格位 [C] 必须为庭院（yard_1），不可摆放居室！中心庭院为全庄通气合抱核心。',
    };
  }

  let hasAdjacentRooms = false;
  for (let i = 0; i < roomSlots.length; i++) {
    for (let j = i + 1; j < roomSlots.length; j++) {
      if (manhattan(roomSlots[i], roomSlots[j]) === 1) {
        hasAdjacentRooms = true;
        break;
      }
    }
    if (hasAdjacentRooms) break;
  }

  if (!hasAdjacentRooms) {
    return {
      valid: false,
      roomCount,
      yardCount,
      room2Count: room2Slots.length,
      room3Count: room3Slots.length,
      topology: 'isolated_rooms_invalid',
      roomSlots,
      yardSlots,
      room2Slots,
      room3Slots,
      mergedQuadrant: null,
      reason: '️ 规则违背：所有屋单元均孤立分散，必须至少有 2 个屋单元在上下或左右正交相连，形成合抱房翼！',
    };
  }

  const yardSet = new Set(yardSlots);
  let mergedQuadrant = null;
  for (const qKey of ALL_QUADRANTS) {
    const quad = QUADRANTS[qKey];
    if (quad.slots.every((s) => yardSet.has(s))) {
      mergedQuadrant = quad;
      break;
    }
  }

  const quadDesc = mergedQuadrant
    ? `（${mergedQuadrant.nameZh}象限 [${mergedQuadrant.slots.join('、')}] 4 格皆院，合成为 16×16 大庭院 yard_2）`
    : '';

  return {
    valid: true,
    roomCount,
    yardCount,
    room2Count: room2Slots.length,
    room3Count: room3Slots.length,
    topology: `${roomCount}_room_${yardCount}_yard_${mergedQuadrant ? `merged_${mergedQuadrant.id.toLowerCase()}` : 'regular'}`,
    roomSlots,
    yardSlots,
    room2Slots,
    room3Slots,
    mergedQuadrant,
    desc: `合法大型古代农庄格局（${roomCount} 房 / ${yardCount} 院，含 ${room2Slots.length} 栋双层阁、${room3Slots.length} 栋三层观月楼）${quadDesc}。`,
  };
}

export const validateHouseLayout = validateHouse3001Layout;

// 四、朝向规划与门选型算法（唯一朝外迎宾大门 + 通

export function faceForRoom(slot, roomSlots, yardSlots) {
  const yardSet = new Set(yardSlots);
  const roomSet = new Set(roomSlots);
  const g = SLOT_GRID[slot];
  if (!g) return null;

  // 1) 正交相邻院：按 正南 > 东西 > 正北 择
  const orthoCandidates = ALL_FACES
    .map((face) => ({ ...FACES[face], face, target: neighborSlot(slot, face) }))
    .filter((c) => c.target && yardSet.has(c.target))
    .sort((a, b) => {
      if (a.target === 'C' && b.target !== 'C') return -1;
      if (b.target === 'C' && a.target !== 'C') return 1;
      return a.priority - b.priority || ALL_FACES.indexOf(a.face) - ALL_FACES.indexOf(b.face);
    });

  if (orthoCandidates.length > 0) {
    const best = orthoCandidates[0];
    return { face: best.face, rotY: best.rotY, wall: best.wall, kind: 'yard', target: best.target, distance: 1 };
  }

  // 2) 距离最近院落
  if (yardSlots.length > 0) {
    let bestYard = null;
    let bestDist = Infinity;
    for (const y of yardSlots) {
      const d = manhattan(slot, y);
      if (d < bestDist || (d === bestDist && ALL_SLOTS.indexOf(y) < ALL_SLOTS.indexOf(bestYard))) {
        bestDist = d;
        bestYard = y;
      }
    }
    const gy = SLOT_GRID[bestYard];
    const dCol = gy.col - g.col;
    const dRow = gy.row - g.row;
    let face;
    if (dRow !== 0) face = dRow > 0 ? 'south' : 'north';
    else if (dCol !== 0) face = dCol > 0 ? 'east' : 'west';
    else face = 'south';
    return { face, rotY: FACES[face].rotY, wall: FACES[face].wall, kind: 'yard', target: bestYard, distance: bestDist };
  }

  // 3) 邻房
  const roomCandidates = ALL_FACES
    .map((face) => ({ ...FACES[face], face, target: neighborSlot(slot, face) }))
    .filter((c) => c.target && roomSet.has(c.target))
    .sort((a, b) => a.priority - b.priority || ALL_FACES.indexOf(a.face) - ALL_FACES.indexOf(b.face));

  if (roomCandidates.length > 0) {
    const best = roomCandidates[0];
    return { face: best.face, rotY: best.rotY, wall: best.wall, kind: 'room', target: best.target, distance: 1 };
  }

  return null;
}

export function pickOutwardDoor(roomSlots, yardSlots = []) {
  if (!roomSlots || roomSlots.length === 0) return null;
  const roomSet = new Set(roomSlots);

  // 优先南排（row 最大），同排优先居中或偏西（co
  const ordered = [...roomSlots].sort((a, b) => {
    const ga = SLOT_GRID[a];
    const gb = SLOT_GRID[b];
    return gb.row - ga.row || Math.abs(ga.col - 1) - Math.abs(gb.col - 1) || ga.col - gb.col;
  });

  const outerFacesOf = (slot) => ALL_FACES
    .filter((face) => {
      const n = neighborSlot(slot, face);
      const isOuter = n === null || !roomSet.has(n);
      return isOuter && slotEdgeWalls(slot).includes(FACES[face].wall);
    })
    .sort((a, b) => FACES[a].priority - FACES[b].priority || ALL_FACES.indexOf(a.face) - ALL_FACES.indexOf(b));

  const candidates = [];
  for (const slot of ordered) {
    const toward = faceForRoom(slot, roomSlots, yardSlots);
    const yardWall = (toward && toward.kind === 'yard') ? toward.wall : null;
    for (const face of outerFacesOf(slot)) {
      candidates.push({ slot, face, yardWall, conflicts: FACES[face].wall === yardWall });
    }
  }

  const pick = candidates.find((c) => !c.conflicts) || candidates[0];
  if (pick) {
    return { slot: pick.slot, face: pick.face, rotY: FACES[pick.face].rotY, wall: FACES[pick.face].wall };
  }

  const slot = ordered[0];
  return { slot, face: 'south', rotY: FACES.south.rotY, wall: FACES.south.wall };
}

// 五、完整解算入口 resolveHouse3001

export function resolveHouse3001Layout(slots, options = {}) {
  const { isYard = isYardUnitId, collectRules = true } = options;

  const val = validateHouse3001Layout(slots, { isYard });
  const roomSlots = val.roomSlots;
  const yardSlots = val.yardSlots;
  const roomSet = new Set(roomSlots);

  // 唯一朝外大门（带迎宾大灯笼与强光源）
  const outward = pickOutwardDoor(roomSlots, yardSlots);

  // 通院门：从非朝外屋中，选出邻接庭院的房屋开通院门
  const yardDoorSlots = new Set();
  if (yardSlots.length > 0) {
    const contenders = roomSlots
      .filter((s) => !outward || outward.slot !== s)
      .map((slot) => ({ slot, toward: faceForRoom(slot, roomSlots, yardSlots) }))
      .filter((c) => c.toward && c.toward.kind === 'yard')
      .sort((a, b) => a.toward.distance - b.toward.distance
        || FACES[a.toward.face].priority - FACES[b.toward.face].priority
        || ALL_SLOTS.indexOf(a.slot) - ALL_SLOTS.indexOf(b.slot));

    // 为保证大庄园通达，最多选出 2 间通院门
    for (let i = 0; i < Math.min(2, contenders.length); i++) {
      yardDoorSlots.add(contenders[i].slot);
    }
  }

  // 逐屋解算
  const rooms = roomSlots.map((slot) => {
    const isMain = outward && outward.slot === slot;
    const isYardDoor = yardDoorSlots.has(slot);
    const toward = faceForRoom(slot, roomSlots, yardSlots);

    // 合并墙：与邻房相接的一律打通拆除
    const mergedFaces = [];
    for (const face of ALL_FACES) {
      const n = neighborSlot(slot, face);
      if (n && roomSet.has(n)) {
        mergedFaces.push({ face, wall: FACES[face].wall, target: n });
      }
    }
    const mergedWalls = new Set(mergedFaces.map((m) => m.wall));

    const doorFaces = [];
    const pushDoor = (face, wall, type, target) => {
      if (mergedWalls.has(wall)) return;
      if (doorFaces.some((d) => d.face === face)) return;
      doorFaces.push({ face, wall, type, target });
    };

    if (isMain) {
      pushDoor(outward.face, outward.wall, 'outward', null);
      return {
        slot,
        unitId: slots[slot]?.id || slots[slot],
        face: outward.face,
        rotY: FACES[outward.face].rotY,
        wall: outward.wall,
        target: null,
        targetYard: null,
        doorType: 'outward',
        hasDoor: true,
        isOutward: true,
        doorFaces,
        mergedFaces,
        activeWalls: [outward.wall],
        mergedWalls: [...mergedWalls],
        sealedWalls: ALL_WALLS.filter((w) => w !== outward.wall && !mergedWalls.has(w)),
      };
    }

    if (isYardDoor && toward && toward.kind === 'yard') {
      pushDoor(toward.face, toward.wall, 'yard', toward.target);
      return {
        slot,
        unitId: slots[slot]?.id || slots[slot],
        face: toward.face,
        rotY: FACES[toward.face].rotY,
        wall: toward.wall,
        target: toward.target,
        targetYard: toward.target,
        doorType: 'yard',
        hasDoor: true,
        isOutward: false,
        doorFaces,
        mergedFaces,
        activeWalls: [toward.wall],
        mergedWalls: [...mergedWalls],
        sealedWalls: ALL_WALLS.filter((w) => w !== toward.wall && !mergedWalls.has(w)),
      };
    }

    // 其余屋单元：内部合并连通
    return {
      slot,
      unitId: slots[slot]?.id || slots[slot],
      face: toward ? toward.face : 'south',
      rotY: toward ? FACES[toward.face].rotY : 0,
      wall: null,
      target: toward ? toward.target : null,
      targetYard: null,
      doorType: null,
      hasDoor: false,
      isOutward: false,
      doorFaces,
      mergedFaces,
      activeWalls: [],
      mergedWalls: [...mergedWalls],
      sealedWalls: ALL_WALLS.filter((w) => !mergedWalls.has(w)),
    };
  });

  const roomBySlot = new Map(rooms.map((r) => [r.slot, r]));

  // 汇总所有被合并打通的内墙对
  const mergedPairs = [];
  const seenPair = new Set();
  for (const r of rooms) {
    for (const m of r.mergedFaces) {
      const key = [r.slot, m.target].sort().join('-') + '|' + m.wall;
      if (seenPair.has(key)) continue;
      seenPair.add(key);
      mergedPairs.push({ a: r.slot, b: m.target, wall: m.wall, face: m.face });
    }
  }

  const units = {};
  for (const slot of ALL_SLOTS) {
    if (!slots || !slots[slot]) continue;
    const r = roomBySlot.get(slot);
    const unitVal = slots[slot]?.id || slots[slot];
    if (r) {
      units[slot] = {
        slot,
        type: 'room',
        modelId: unitVal,
        face: r.face,
        rotY: r.rotY,
        wall: r.wall,
        target: r.target,
        hasDoor: r.hasDoor,
        isRoom2: isRoom2UnitId(unitVal),
        isRoom3: isRoom3UnitId(unitVal),
      };
    } else {
      units[slot] = {
        slot,
        type: 'yard',
        modelId: unitVal,
        face: null,
        rotY: 0,
        wall: null,
        target: null,
        hasDoor: false,
        isRoom2: false,
        isRoom3: false,
      };
    }
  }

  const doors = [];
  for (const r of rooms) {
    for (const d of r.doorFaces) {
      doors.push({
        slot: r.slot,
        wall: d.wall,
        face: d.face,
        type: d.type,
        target: d.target,
        desc: d.type === 'outward'
          ? `${r.slot} 单元${FACE_ZH[d.face]}墙（朝外迎宾大门，配灯笼强光源）`
          : `${r.slot} 单元${FACE_ZH[d.face]}墙（通向 ${d.target} 院门）`,
      });
    }
  }

  const mainDoor = outward
    ? {
      slot: outward.slot,
      wall: outward.wall,
      face: outward.face,
      rotY: outward.rotY,
      isOutward: true,
    }
    : null;

  const orientationRules = [];
  const topologyRules = [];

  if (collectRules) {
    topologyRules.push(` 3×3 大型庄院格局（24×24m）：${val.topology}（屋单元 ${roomSlots.length} 间 / 院单元 ${yardSlots.length} 块 / 双层楼 ${val.room2Count} 栋 / 三层望月楼 ${val.room3Count} 栋）`);
    if (val.mergedQuadrant) {
      topologyRules.push(` 四格院落合并契约生效：${val.mergedQuadrant.nameZh}象限 [${val.mergedQuadrant.slots.join('、')}] 4 格全部为庭院，已自动合并为 16×16m 豪华大庭院（yard_2）！`);
    }
    if (mainDoor) {
      topologyRules.push(` 唯一迎宾正门：[${mainDoor.slot}] 单元${FACE_ZH[mainDoor.face]}墙朝向外界（rotationY = ${fmtDeg(mainDoor.rotY)}°），带门楣雕花与照明挂点`);
    }
    for (const r of rooms) {
      const outDoor = r.doorFaces.find((d) => d.type === 'outward');
      const yardDoor = r.doorFaces.find((d) => d.type === 'yard');
      if (outDoor) {
        orientationRules.push(` [${r.slot}] 单元开朝外迎宾大门（${FACE_ZH[outDoor.face]}墙 ${outDoor.wall}，rotationY = ${fmtDeg(FACES[outDoor.face].rotY)}°），配门楣红灯笼与强光源挂点`);
      } else if (yardDoor) {
        orientationRules.push(` [${r.slot}] 单元门朝向 正${FACE_ZH[yardDoor.face]} 的庭院 [${yardDoor.target}]（rotationY = ${fmtDeg(FACES[yardDoor.face].rotY)}°）`);
      } else {
        const m = r.mergedFaces[0];
        orientationRules.push(m
          ? ` [${r.slot}] 单元与邻房 [${m.target}] 连通（${m.wall} 面合并打通，室内穿斗贯通，不设外门）`
          : ` [${r.slot}] 单元四周均为合并墙，室内贯通`);
      }
    }
    if (mergedPairs.length > 0) {
      topologyRules.push(` 相邻房内墙合并打通 ${mergedPairs.length} 面：${mergedPairs.map((p) => `${p.a}↔${p.b}(${p.wall.replace('wall_', '')})`).join('、')}`);
    }
    if (yardSlots.length > 0) {
      topologyRules.push(` 庭院无界合围：相邻院落之间彻底消除分隔篱笆，改由 24×24 外轮廓统一合围，出入通透畅通！`);
    }
  }

  return {
    valid: val.valid,
    reason: val.reason,
    slots,
    roomSlots,
    yardSlots,
    room2Slots: val.room2Slots,
    room3Slots: val.room3Slots,
    roomCount: roomSlots.length,
    yardCount: yardSlots.length,
    room2Count: val.room2Count,
    room3Count: val.room3Count,
    topology: val.topology,
    mergedQuadrant: val.mergedQuadrant,
    units,
    rooms,
    doors,
    door: doors[0] || null,
    mergedPairs,
    mainDoor,
    yardWallGaps: [],
    hasPerimeterWall: yardSlots.length > 0,
    orientationRules,
    topologyRules,
  };
}

export const resolveHouseLayout = resolveHouse3001Layout;

// 六、外围院墙段推导（24×24 外轮廓，相邻院子之

export function buildYardWallSegments(yardSlots, gaps = []) {
  const gapSet = new Set(gaps);
  const segments = [];

  const EDGE_GEOMETRY = {
    wall_north: (col) => ({ p: [col === 0 ? -8 : col === 1 ? 0 : 8, 0, -11.85], s: [7.8, 0.28] }),
    wall_south: (col) => ({ p: [col === 0 ? -8 : col === 1 ? 0 : 8, 0,  11.85], s: [7.8, 0.28] }),
    wall_west:  (row) => ({ p: [-11.85, 0, row === 0 ? -8 : row === 1 ? 0 : 8], s: [0.28, 7.8] }),
    wall_east:  (row) => ({ p: [ 11.85, 0, row === 0 ? -8 : row === 1 ? 0 : 8], s: [0.28, 7.8] }),
  };

  for (const slot of yardSlots) {
    const g = SLOT_GRID[slot];
    if (!g) continue;
    for (const wall of slotEdgeWalls(slot)) {
      if (gapSet.has(wall)) continue;
      const geom = EDGE_GEOMETRY[wall](wall === 'wall_north' || wall === 'wall_south' ? g.col : g.row);
      segments.push({ ...geom, wall, slot });
    }
  }

  return segments;
}

export function verifyHouse3001Contracts() {
  const failures = [];
  let total = 0;

  // 1. 测试保底 3 房：少于 3 房必须被拦截
  total++;
  const v0 = validateHouse3001Layout({ TL: 'yard', TC: 'yard', TR: 'yard', ML: 'yard', C: 'yard', MR: 'yard', BL: 'yard', BC: 'yard', BR: 'yard' });
  if (v0.valid) failures.push('0 房格局未能拦截');

  total++;
  const v2 = validateHouse3001Layout({ TL: 'room', TC: 'room', TR: 'yard', ML: 'yard', C: 'yard', MR: 'yard', BL: 'yard', BC: 'yard', BR: 'yard' });
  if (v2.valid) failures.push('2 房格局未能拦截（至少需 3 房）');

  // 2. 测试中心必须为庭院：中心为 room 必须被
  total++;
  const vCenterRoom = validateHouse3001Layout({ TL: 'room', TC: 'room', TR: 'room', ML: 'yard', C: 'room', MR: 'yard', BL: 'yard', BC: 'yard', BR: 'yard' });
  if (vCenterRoom.valid) failures.push('中心格位 C 为居室未能拦截（中心必须为 yard_1）');

  // 3. 测试至少两房相连：所有房互不相邻必须被拦截
  total++;
  const vIsolated = validateHouse3001Layout({ TL: 'room', TC: 'yard', TR: 'room', ML: 'yard', C: 'yard', MR: 'yard', BL: 'room', BC: 'yard', BR: 'yard' });
  if (vIsolated.valid) failures.push('所有居室孤立互不相连未能拦截（至少需两房正交相连）');

  // 4. 测试合法格局：3房相连、中心为院落 -> 必
  total++;
  const v3Valid = validateHouse3001Layout({
    TL: 'house_3001_room_1_main',
    TC: 'house_3001_room_1_wing',
    TR: 'house_3001_room_1_kitchen',
    ML: 'house_3001_yard_1_pigsty',
    C:  'house_3001_yard_1_garden',
    MR: 'house_3001_yard_1_poultry',
    BL: 'house_3001_yard_1_veggie',
    BC: 'house_3001_yard_1_herb',
    BR: 'house_3001_yard_1_wild',
  });
  if (!v3Valid.valid) failures.push(`合法 3 房并排格局应通过却被拦截: ${v3Valid.reason}`);

  // 5. 测试 4 象限 2x2 yard 合并检测
  total++;
  const vQuadMerge = validateHouse3001Layout({
    TL: 'house_3001_yard_1_pigsty',
    TC: 'house_3001_yard_1_garden',
    TR: 'house_3001_room_1_main',
    ML: 'house_3001_yard_1_poultry',
    C:  'house_3001_yard_1_wild',  // NW 象限 TL, TC, ML, C 均为 ya
    MR: 'house_3001_room_1_wing',
    BL: 'house_3001_room_1_kitchen',
    BC: 'house_3001_room_1_storage',
    BR: 'house_3001_room_2_loft',
  });
  if (!vQuadMerge.valid || !vQuadMerge.mergedQuadrant || vQuadMerge.mergedQuadrant.id !== 'NW') {
    failures.push('西北象限 4 院合并未能正确识别检测为 NW');
  }

  // 6. 测试含双层屋与三层屋合法格局
  total++;
  const vTower = validateHouse3001Layout({
    TL: 'house_3001_room_3_tower',
    TC: 'house_3001_room_2_loft',
    TR: 'house_3001_room_1_main',
    ML: 'house_3001_yard_1_pigsty',
    C:  'house_3001_yard_1_garden',
    MR: 'house_3001_yard_1_poultry',
    BL: 'house_3001_yard_1_veggie',
    BC: 'house_3001_yard_1_herb',
    BR: 'house_3001_yard_1_wild',
  });
  if (!vTower.valid || vTower.room3Count !== 1 || vTower.room2Count !== 1) {
    failures.push('含三层望月楼与双层阁楼的合法格局未能正确统计');
  }

  return {
    passed: failures.length === 0,
    total,
    failures,
  };
}
