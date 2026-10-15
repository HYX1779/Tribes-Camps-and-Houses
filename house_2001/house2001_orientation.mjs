export const SLOT_GRID = {
  TL: { col: 0, row: 0 },
  TR: { col: 1, row: 0 },
  BL: { col: 0, row: 1 },
  BR: { col: 1, row: 1 },
};

export const ALL_SLOTS = ['TL', 'TR', 'BL', 'BR'];

export const SLOT_POSITIONS = {
  TL: [-4, 0, -4],
  TR: [4, 0, -4],
  BL: [-4, 0, 4],
  BR: [4, 0, 4],
};

export const FACES = {
  south: { face: 'south', rotY: 0, normal: { dCol: 0, dRow: 1 }, priority: 0, wall: 'wall_south' },
  east: { face: 'east', rotY: Math.PI / 2, normal: { dCol: 1, dRow: 0 }, priority: 1, wall: 'wall_east' },
  west: { face: 'west', rotY: -Math.PI / 2, normal: { dCol: -1, dRow: 0 }, priority: 1, wall: 'wall_west' },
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
  if (g.row === 1) walls.push('wall_south');
  if (g.col === 0) walls.push('wall_west');
  if (g.col === 1) walls.push('wall_east');
  return walls;
}

// 三、格局校验（含 house_20 系列专属双房保

export function validateHouse2001Layout(slots, options = {}) {
  const isYard = options.isYard || isYardUnitId;
  const roomSlots = [];
  const yardSlots = [];
  const room2Slots = [];

  for (const id of ALL_SLOTS) {
    if (!slots || !slots[id]) continue;
    const unitVal = slots[id];
    if (isYard(unitVal)) {
      yardSlots.push(id);
    } else {
      roomSlots.push(id);
      if (isRoom2UnitId(unitVal)) {
        room2Slots.push(id);
      }
    }
  }

  const roomCount = roomSlots.length;
  const yardCount = yardSlots.length;
  const room2Count = room2Slots.length;

  if (roomCount === 0) {
    return {
      valid: false,
      roomCount: 0,
      yardCount,
      room2Count: 0,
      topology: '0_room_invalid',
      roomSlots,
      yardSlots,
      room2Slots,
      reason: 'house_20系列农舍至少需有 2 格为屋单元（不可全为庭院）。',
    };
  }

  if (roomCount === 1) {
    return {
      valid: false,
      roomCount: 1,
      yardCount,
      room2Count,
      topology: `1_room_invalid_${roomSlots[0].toLowerCase()}`,
      roomSlots,
      yardSlots,
      room2Slots,
      reason: `house_20系列农舍必须至少有 2 个屋单元，单屋格局 [${roomSlots[0]}] 不符合殷实农家聚落规制。`,
    };
  }

  // 2 房 2 院：正交相连校验，禁止对角孤立
  if (roomCount === 2) {
    const [s1, s2] = roomSlots;
    if (manhattan(s1, s2) === 1) {
      const c1 = SLOT_GRID[s1];
      const c2 = SLOT_GRID[s2];
      const orientation = c1.row === c2.row
        ? (c1.row === 0 ? 'north_row' : 'south_row')
        : (c1.col === 0 ? 'west_col' : 'east_col');
      return {
        valid: true,
        roomCount: 2,
        yardCount: 2,
        room2Count,
        topology: `2_room_2_yard_ortho_${orientation}`,
        roomSlots,
        yardSlots,
        room2Slots,
        desc: `2房2院正交相连（[${s1}↔${s2}]并排，含${room2Count}栋双层屋），上下左右自然连通。`,
      };
    }
    return {
      valid: false,
      roomCount: 2,
      yardCount: 2,
      room2Count,
      topology: '2_room_diagonal_invalid',
      roomSlots,
      yardSlots,
      room2Slots,
      reason: `️ 规则违背：房单元处于对角线 [${s1} ↔ ${s2}]，未在上下或左右相连，无法自然合抱庭院！`,
    };
  }

  // 3 房 1 院：L 型相抱，天然正交
  if (roomCount === 3) {
    const missingSlot = yardSlots[0];
    return {
      valid: true,
      roomCount: 3,
      yardCount: 1,
      room2Count,
      topology: `3_room_1_yard_l_shape_no_${missingSlot.toLowerCase()}`,
      roomSlots,
      yardSlots,
      room2Slots,
      desc: `3房1院L型三合院（含${room2Count}栋双层屋），环绕[${missingSlot}]功能庭院。`,
    };
  }

  if (roomCount === 4) {
    if (room2Count < 1 || room2Count > 2) {
      return {
        valid: false,
        roomCount: 4,
        yardCount: 0,
        room2Count,
        topology: '4_room_loft_count_invalid',
        roomSlots,
        yardSlots,
        room2Slots,
        reason: `️ 规则违背：四个格子皆为屋单元时，只允许 1 个或 2 个双层屋（当前为 ${room2Count} 个）！`,
      };
    }

    if (room2Count === 2) {
      const [l1, l2] = room2Slots;
      if (manhattan(l1, l2) !== 1) {
        return {
          valid: false,
          roomCount: 4,
          yardCount: 0,
          room2Count: 2,
          topology: '4_room_loft_diagonal_invalid',
          roomSlots,
          yardSlots,
          room2Slots,
          reason: `️ 规则违背：2个双层屋处于对角线 [${l1} ↔ ${l2}]！双层屋不可对角线摆放，必须并列摆放（上下或左右相邻）。`,
        };
      }
      return {
        valid: true,
        roomCount: 4,
        yardCount: 0,
        room2Count: 2,
        topology: '4_room_quad_connected_2loft_parallel',
        roomSlots,
        yardSlots,
        room2Slots,
        desc: `4房大宅（含 2 栋并列双层阁楼 [${room2Slots[0]}↔${room2Slots[1]}]），错落有致，气派规整。`,
      };
    }

    // room2Count === 1
    return {
      valid: true,
      roomCount: 4,
      yardCount: 0,
      room2Count: 1,
      topology: `4_room_quad_connected_1loft_${room2Slots[0].toLowerCase()}`,
      roomSlots,
      yardSlots,
      room2Slots,
      desc: `4房大宅（含 1 栋高耸双层阁楼 [${room2Slots[0]}]），高低呼应，主次分明。`,
    };
  }

  return {
    valid: false,
    roomCount,
    yardCount,
    room2Count,
    topology: 'unknown_invalid',
    roomSlots,
    yardSlots,
    room2Slots,
    reason: '未知格局组合。',
  };
}

export const validateHouseLayout = validateHouse2001Layout;

export function faceForRoom(slot, roomSlots, yardSlots) {
  const yardSet = new Set(yardSlots);
  const roomSet = new Set(roomSlots);
  const g = SLOT_GRID[slot];
  if (!g) return null;

  // 1) 正交相邻院：按 正南 > 东西 > 正北 择
  const orthoCandidates = ALL_FACES
    .map((face) => ({ ...FACES[face], face, target: neighborSlot(slot, face) }))
    .filter((c) => c.target && yardSet.has(c.target))
    .sort((a, b) => a.priority - b.priority || ALL_FACES.indexOf(a.face) - ALL_FACES.indexOf(b.face));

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

  // 3) 无院（4房合宅）：朝向相邻屋单元（该墙合并打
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

  // 优先南排（row 最大），同排优先西侧（col 最
  const ordered = [...roomSlots].sort((a, b) => {
    const ga = SLOT_GRID[a];
    const gb = SLOT_GRID[b];
    return gb.row - ga.row || ga.col - gb.col || ALL_SLOTS.indexOf(a) - ALL_SLOTS.indexOf(b);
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

// 五、完整解算入口 resolveHouse2001

export function resolveHouse2001Layout(slots, options = {}) {
  const { isYard = isYardUnitId, collectRules = true } = options;

  const val = validateHouse2001Layout(slots, { isYard });
  const roomSlots = val.roomSlots;
  const yardSlots = val.yardSlots;
  const roomSet = new Set(roomSlots);

  // 朝外大门全场唯一
  const outward = pickOutwardDoor(roomSlots, yardSlots);

  // 通院门：从非朝外屋中择优选出 1 间通院
  let yardDoorSlot = null;
  if (yardSlots.length > 0) {
    const contenders = roomSlots
      .filter((s) => !outward || outward.slot !== s)
      .map((slot) => ({ slot, toward: faceForRoom(slot, roomSlots, yardSlots) }))
      .filter((c) => c.toward && c.toward.kind === 'yard')
      .sort((a, b) => a.toward.distance - b.toward.distance
        || FACES[a.toward.face].priority - FACES[b.toward.face].priority
        || ALL_SLOTS.indexOf(a.slot) - ALL_SLOTS.indexOf(b.slot));
    yardDoorSlot = contenders.length > 0 ? contenders[0].slot : null;
  }

  // 逐屋解算
  const rooms = roomSlots.map((slot) => {
    const isMain = outward && outward.slot === slot;
    const isYardDoorRoom = yardDoorSlot === slot;
    const toward = faceForRoom(slot, roomSlots, yardSlots);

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

    if (isYardDoorRoom && toward && toward.kind === 'yard') {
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

    // 其余屋单元：内部合并连通，不另开外门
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

  // 屋顶类型推导
  let roofType = 'none';
  if (roomSlots.length === 2) {
    if (roomSet.has('TL') && roomSet.has('TR')) roofType = 'continuous_north';
    else if (roomSet.has('BL') && roomSet.has('BR')) roofType = 'continuous_south';
    else if (roomSet.has('TL') && roomSet.has('BL')) roofType = 'continuous_west';
    else if (roomSet.has('TR') && roomSet.has('BR')) roofType = 'continuous_east';
  } else if (roomSlots.length === 3) {
    roofType = 'l_shaped';
  } else if (roomSlots.length === 4) {
    roofType = 'quad_connected';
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
          ? `${r.slot} 单元${FACE_ZH[d.face]}墙（朝外主门）`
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

  const courtyardDoor = rooms.flatMap((r) => r.doorFaces).find((d) => d.type === 'yard') || null;

  const orientationRules = [];
  const topologyRules = [];

  if (collectRules) {
    topologyRules.push(` 格局拓扑：${val.topology}（屋单元 ${roomSlots.length} 间 / 院单元 ${yardSlots.length} 块 / 双层屋 ${val.room2Count} 栋）`);
    if (mainDoor) {
      topologyRules.push(` 唯一朝外大门：[${mainDoor.slot}] 单元${FACE_ZH[mainDoor.face]}墙朝向外界（rotationY = ${fmtDeg(mainDoor.rotY)}°），位于 16×16 外轮廓`);
    }
    for (const r of rooms) {
      const outDoor = r.doorFaces.find((d) => d.type === 'outward');
      const yardDoor = r.doorFaces.find((d) => d.type === 'yard');
      if (outDoor) {
        orientationRules.push(` [${r.slot}] 单元开朝外大门（${FACE_ZH[outDoor.face]}墙 ${outDoor.wall}，rotationY = ${fmtDeg(FACES[outDoor.face].rotY)}°），配门前台阶与照明挂点`);
      } else if (yardDoor) {
        orientationRules.push(` [${r.slot}] 单元门朝向 正${FACE_ZH[yardDoor.face]} 的院落 [${yardDoor.target}]（rotationY = ${fmtDeg(FACES[yardDoor.face].rotY)}°）`);
      } else {
        const m = r.mergedFaces[0];
        orientationRules.push(m
          ? ` [${r.slot}] 单元与相邻房 [${m.target}] 连通（${m.wall} 面合并打通，室内穿斗贯通，不设外门）`
          : ` [${r.slot}] 单元四周均为合并墙，室内连通`);
      }
    }
    if (mergedPairs.length > 0) {
      topologyRules.push(` 相邻房内墙合并打通 ${mergedPairs.length} 面：${mergedPairs.map((p) => `${p.a}↔${p.b}(${p.wall.replace('wall_', '')})`).join('、')}`);
    }
    if (yardSlots.length > 0) {
      topologyRules.push(` 庭院无界合围：摘除 ${yardSlots.length} 块院自带矮篱笆，改由 16×16 外轮廓统一合围（院↔院完全打通无围墙，出入畅通）`);
    }
  }

  return {
    valid: val.valid,
    reason: val.reason,
    slots,
    roomSlots,
    yardSlots,
    room2Slots: val.room2Slots,
    roomCount: roomSlots.length,
    yardCount: yardSlots.length,
    room2Count: val.room2Count,
    topology: val.topology,
    units,
    rooms,
    doors,
    door: doors[0] || null,
    mergedPairs,
    mainDoor,
    courtyardDoor,
    yardDoorSlot,
    yardWallGaps: [], // house_20系列为殷实大院，且保底双房，外轮廓
    hasPerimeterWall: yardSlots.length > 0,
    roofType,
    orientationRules,
    topologyRules,
  };
}

export const resolveHouseLayout = resolveHouse2001Layout;

// 六、外围院墙段推导（相邻院子之间没有围墙，仅外边缘

export function buildYardWallSegments(yardSlots, gaps = []) {
  const gapSet = new Set(gaps);
  const segments = [];

  const EDGE_GEOMETRY = {
    wall_north: (col) => ({ p: [col === 0 ? -4 : 4, 0, -7.85], s: [7.8, 0.28] }),
    wall_south: (col) => ({ p: [col === 0 ? -4 : 4, 0, 7.85], s: [7.8, 0.28] }),
    wall_west: (row) => ({ p: [-7.85, 0, row === 0 ? -4 : 4], s: [0.28, 7.8] }),
    wall_east: (row) => ({ p: [7.85, 0, row === 0 ? -4 : 4], s: [0.28, 7.8] }),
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

export function verifyHouse2001Contracts() {
  const failures = [];
  let total = 0;

  // 1. 测试双房保底：0 房或 1 房必须返回 fa
  total++;
  const v0 = validateHouse2001Layout({ TL: 'yard_1', TR: 'yard_1', BL: 'yard_1', BR: 'yard_1' });
  if (v0.valid) failures.push('0 房格局未能拦截');

  total++;
  const v1 = validateHouse2001Layout({ TL: 'room_1', TR: 'yard_1', BL: 'yard_1', BR: 'yard_1' });
  if (v1.valid) failures.push('1 房格局未能拦截');

  // 2. 测试 2 房正交与对角
  total++;
  const v2Ortho = validateHouse2001Layout({ TL: 'room_1', TR: 'room_1', BL: 'yard_1', BR: 'yard_1' });
  if (!v2Ortho.valid) failures.push('2 房正交并排应合法却被误判');

  total++;
  const v2Diag = validateHouse2001Layout({ TL: 'room_1', TR: 'yard_1', BL: 'yard_1', BR: 'room_1' });
  if (v2Diag.valid) failures.push('2 房对角线孤立未能拦截');

  // 3. 测试 4 房双层屋限额 (只允许 1 或 2
  total++;
  const v4NoLoft = validateHouse2001Layout({
    TL: 'house_2001_room_1_main',
    TR: 'house_2001_room_1_wing',
    BL: 'house_2001_room_1_kitchen',
    BR: 'house_2001_room_1_storage',
  });
  if (v4NoLoft.valid) failures.push('4 房 0 双层屋未能拦截（必须含 1 或 2 个双层屋）');

  total++;
  const v4ThreeLoft = validateHouse2001Layout({
    TL: 'house_2001_room_2_loft',
    TR: 'house_2001_room_2_granary',
    BL: 'house_2001_room_2_study',
    BR: 'house_2001_room_1_main',
  });
  if (v4ThreeLoft.valid) failures.push('4 房 3 双层屋未能拦截（最多允许 2 个双层屋）');

  // 4. 测试 4 房 2 双层屋对角与并列
  total++;
  const v4LoftDiag = validateHouse2001Layout({
    TL: 'house_2001_room_2_loft',
    TR: 'house_2001_room_1_wing',
    BL: 'house_2001_room_1_kitchen',
    BR: 'house_2001_room_2_study',
  });
  if (v4LoftDiag.valid) failures.push('4 房 2 双层屋对角线摆放未能拦截（必须并列）');

  total++;
  const v4LoftParallel = validateHouse2001Layout({
    TL: 'house_2001_room_2_loft',
    TR: 'house_2001_room_2_study',
    BL: 'house_2001_room_1_kitchen',
    BR: 'house_2001_room_1_storage',
  });
  if (!v4LoftParallel.valid) failures.push('4 房 2 双层屋并列摆放应合法却被误判');

  return {
    passed: failures.length === 0,
    total,
    failures,
  };
}
