/* 格位 → 列行坐标（col 向东为 +1，row */
export const SLOT_GRID = {
  TL: { col: 0, row: 0 },
  TR: { col: 1, row: 0 },
  BL: { col: 0, row: 1 },
  BR: { col: 1, row: 1 },
};

/* 四个格位的规范遍历顺序（固定，保证生成结果可复现） */
export const ALL_SLOTS = ['TL', 'TR', 'BL', 'BR'];

/* 2x2 格网偏移（8x8 单元中心 → 16x16 */
export const SLOT_POSITIONS = {
  TL: [-4, 0, -4], TR: [4, 0, -4], BL: [-4, 0, 4], BR: [4, 0, 4],
};

export const FACES = {
  south: { face: 'south', rotY: 0, normal: { dCol: 0, dRow: 1 }, priority: 0, wall: 'wall_south' },
  east: { face: 'east', rotY: Math.PI / 2, normal: { dCol: 1, dRow: 0 }, priority: 1, wall: 'wall_east' },
  west: { face: 'west', rotY: -Math.PI / 2, normal: { dCol: -1, dRow: 0 }, priority: 1, wall: 'wall_west' },
  north: { face: 'north', rotY: Math.PI, normal: { dCol: 0, dRow: -1 }, priority: 2, wall: 'wall_north' },
};

/* 规范方位顺序（稳定排序与遍历用） */
export const ALL_FACES = ['south', 'east', 'west', 'north'];

/* 方位 → [旋转角(弧度), 门的世界方向向量] */
export const FACE_TRANSFORM = {
  south: { rotY: FACES.south.rotY, dir: [0, 0, 1] },
  north: { rotY: FACES.north.rotY, dir: [0, 0, -1] },
  east: { rotY: FACES.east.rotY, dir: [1, 0, 0] },
  west: { rotY: FACES.west.rotY, dir: [-1, 0, 0] },
};

/* 方位中文名（规则面板与日志用） */
export const FACE_ZH = { south: '南', north: '北', east: '东', west: '西' };

/* 墙名 ←→ 方位 互查 */
export const WALL_TO_FACE = {
  wall_south: 'south', wall_north: 'north', wall_east: 'east', wall_west: 'west',
};
export const FACE_TO_WALL = {
  south: 'wall_south', north: 'wall_north', east: 'wall_east', west: 'wall_west',
};

/* 全部四面墙（规范顺序） */
export const ALL_WALLS = ['wall_south', 'wall_north', 'wall_east', 'wall_west'];

// 二、几何小工具

/* 由「格位 + 方位」推出该方位上的正交邻格（越界返 */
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

/* 两个格位是否正交相邻（曼哈顿距离 1） */
export function areOrthoAdjacent(a, b) {
  return manhattan(a, b) === 1;
}

/* 两个格位之间的曼哈顿距离 */
export function manhattan(a, b) {
  const ga = SLOT_GRID[a];
  const gb = SLOT_GRID[b];
  if (!ga || !gb) return Infinity;
  return Math.abs(ga.col - gb.col) + Math.abs(ga.row - gb.row);
}

/* 弧度转角度文本 */
export function fmtDeg(rad) {
  return ((rad * 180) / Math.PI).toFixed(0);
}

/* 默认院单元判定：命名规范 {类别id}_{类型}_ */
export function isYardUnitId(unitId) {
  return String(unitId).includes('_yard_');
}

/* 该格位是否位于 16x16 外轮廓的某条边（用于外 */
export function slotEdgeWalls(slot) {
  const g = SLOT_GRID[slot];
  if (!g) return [];
  const walls = [];
  if (g.row === 0) walls.push('wall_north'); // 北外沿
  if (g.row === 1) walls.push('wall_south'); // 南外沿
  if (g.col === 0) walls.push('wall_west');  // 西外沿
  if (g.col === 1) walls.push('wall_east');  // 东外沿
  return walls;
}

export function faceForRoom(slot, roomSlots, yardSlots) {
  const yardSet = new Set(yardSlots);
  const roomSet = new Set(roomSlots);
  const g = SLOT_GRID[slot];
  if (!g) return null;

  // 1) 正交相邻院：按主次方位优先级择优（南 > 东
  const orthoCandidates = ALL_FACES
    .map((face) => ({ ...FACES[face], face, target: neighborSlot(slot, face) }))
    .filter((c) => c.target && yardSet.has(c.target))
    .sort((a, b) => a.priority - b.priority || ALL_FACES.indexOf(a.face) - ALL_FACES.indexOf(b.face));

  if (orthoCandidates.length > 0) {
    const best = orthoCandidates[0];
    return { face: best.face, rotY: best.rotY, wall: best.wall, kind: 'yard', target: best.target, distance: 1 };
  }

  // 2) 退化：最近院单元（对角相邻时由此兜底）
  if (yardSlots.length > 0) {
    let bestYard = null;
    let bestDist = Infinity;
    for (const y of yardSlots) {
      const d = manhattan(slot, y);
      // 距离相同时按规范格位顺序取定，保证可复现
      if (d < bestDist || (d === bestDist && ALL_SLOTS.indexOf(y) < ALL_SLOTS.indexOf(bestYard))) {
        bestDist = d;
        bestYard = y;
      }
    }
    const gy = SLOT_GRID[bestYard];
    const dCol = gy.col - g.col;
    const dRow = gy.row - g.row;
    // 先对齐列向（南北），再对齐行向（东西），与户型主次
    let face;
    if (dRow !== 0) face = dRow > 0 ? 'south' : 'north';
    else if (dCol !== 0) face = dCol > 0 ? 'east' : 'west';
    else face = 'south';
    return { face, rotY: FACES[face].rotY, wall: FACES[face].wall, kind: 'yard', target: bestYard, distance: bestDist };
  }

  // 3) 无院：退化为朝向相邻屋单元（该墙将合并打通）
  const roomCandidates = ALL_FACES
    .map((face) => ({ ...FACES[face], face, target: neighborSlot(slot, face) }))
    .filter((c) => c.target && roomSet.has(c.target))
    .sort((a, b) => a.priority - b.priority || ALL_FACES.indexOf(a.face) - ALL_FACES.indexOf(b.face));

  if (roomCandidates.length > 0) {
    const best = roomCandidates[0];
    return { face: best.face, rotY: best.rotY, wall: best.wall, kind: 'room', target: best.target, distance: 1 };
  }

  // 4) 完全孤立
  return null;
}

export function pickOutwardDoor(roomSlots, yardSlots = []) {
  if (!roomSlots || roomSlots.length === 0) return null;

  const roomSet = new Set(roomSlots);

  // 排序：row 降序（越靠南越优先）→ col 升序
  const ordered = [...roomSlots].sort((a, b) => {
    const ga = SLOT_GRID[a];
    const gb = SLOT_GRID[b];
    return gb.row - ga.row || ga.col - gb.col || ALL_SLOTS.indexOf(a) - ALL_SLOTS.indexOf(b);
  });

  /* 该格位朝外且落在外轮廓上的候选方位（按主次优先级） */
  const outerFacesOf = (slot) => ALL_FACES
    .filter((face) => {
      const n = neighborSlot(slot, face);
      const isOuter = n === null || !roomSet.has(n);
      return isOuter && slotEdgeWalls(slot).includes(FACES[face].wall);
    })
    .sort((a, b) => FACES[a].priority - FACES[b].priority || ALL_FACES.indexOf(a) - ALL_FACES.indexOf(b));

  // 单屋格局：该屋必须同时承担朝外门与通院门（无其它屋
  if (roomSlots.length === 1) {
    const faces = outerFacesOf(ordered[0]);
    const face = faces[0] || 'south';
    return { slot: ordered[0], face, rotY: FACES[face].rotY, wall: FACES[face].wall };
  }

  // 多屋格局：优先选「朝外墙面 ≠ 自身通院门墙面」的
  const candidates = [];
  for (const slot of ordered) {
    const toward = faceForRoom(slot, roomSlots, yardSlots);
    const yardWall = (toward && toward.kind === 'yard') ? toward.wall : null;
    for (const face of outerFacesOf(slot)) {
      candidates.push({ slot, face, yardWall, conflicts: FACES[face].wall === yardWall });
    }
  }

  // 无冲突者优先，其余保持原主次顺序
  const pick = candidates.find((c) => !c.conflicts) || candidates[0];
  if (pick) {
    return { slot: pick.slot, face: pick.face, rotY: FACES[pick.face].rotY, wall: FACES[pick.face].wall };
  }

  // 兜底：任取首个屋单元的南墙
  const slot = ordered[0];
  return { slot, face: 'south', rotY: FACES.south.rotY, wall: FACES.south.wall };
}

// 五、总入口：解析一套 2x2 配置

export function validateHouseLayout(slots, isYard = isYardUnitId) {
  const roomSlots = [];
  const yardSlots = [];
  for (const id of ALL_SLOTS) {
    if (!slots || !slots[id]) continue;
    if (isYard(slots[id])) yardSlots.push(id);
    else roomSlots.push(id);
  }

  const roomCount = roomSlots.length;
  const yardCount = yardSlots.length;

  if (roomCount === 0) {
    return { valid: false, roomCount: 0, yardCount, topology: '0_room_invalid', roomSlots, yardSlots, reason: '至少有 1 格必须为屋单元（不可全为院落）。' };
  }
  if (roomCount === 1) {
    return { valid: true, roomCount, yardCount, topology: `1_room_3_yard_${roomSlots[0].toLowerCase()}`, roomSlots, yardSlots };
  }
  if (roomCount === 4) {
    return { valid: true, roomCount, yardCount, topology: '4_room_quad_connected', roomSlots, yardSlots };
  }
  if (roomCount === 3) {
    return { valid: true, roomCount, yardCount, topology: `3_room_1_yard_l_shape_no_${yardSlots[0].toLowerCase()}`, roomSlots, yardSlots };
  }

  // 2 屋：必须正交相连，禁止纯对角
  const [s1, s2] = roomSlots;
  if (manhattan(s1, s2) === 1) {
    const c1 = SLOT_GRID[s1];
    const c2 = SLOT_GRID[s2];
    const orientation = c1.row === c2.row
      ? (c1.row === 0 ? 'north_row' : 'south_row')
      : (c1.col === 0 ? 'west_col' : 'east_col');
    return { valid: true, roomCount, yardCount, topology: `2_room_2_yard_ortho_${orientation}`, roomSlots, yardSlots };
  }

  return {
    valid: false, roomCount, yardCount, topology: '2_room_diagonal_invalid', roomSlots, yardSlots,
    reason: `房格子处于对角线 [${s1}, ${s2}]，未在上下或左右正交相连，不符合规划规则。`,
  };
}

export function resolveHouseLayout(slots, options = {}) {
  const { isYard = isYardUnitId, collectRules = true } = options;

  const val = validateHouseLayout(slots, isYard);
  const roomSlots = val.roomSlots;
  const yardSlots = val.yardSlots;
  const roomSet = new Set(roomSlots);

  // 单屋格局特殊：该屋唯一的门必须朝院（同时充当全宅朝
  // 因此朝外门的位置直接由「通向院落的那面墙」决定，而
  const singleRoomFace = (roomSlots.length === 1) ? faceForRoom(roomSlots[0], roomSlots, yardSlots) : null;
  const outward = (singleRoomFace && singleRoomFace.kind === 'yard')
    ? { slot: roomSlots[0], face: singleRoomFace.face, rotY: singleRoomFace.rotY, wall: singleRoomFace.wall }
    : pickOutwardDoor(roomSlots, yardSlots);

  // 多屋格局下，通院门同样只保留一扇：从「非朝外屋」中
  // 选出唯一一间负责通向院落的屋单元。其余屋单元若既不
  // 单屋格局例外：那一间房的门既是朝外门也是通院门。
  let yardDoorSlot = null;
  if (yardSlots.length > 0) {
    if (roomSlots.length === 1) {
      yardDoorSlot = roomSlots[0];
    } else {
      const contenders = roomSlots
        .filter((s) => !outward || outward.slot !== s)
        .map((slot) => ({ slot, toward: faceForRoom(slot, roomSlots, yardSlots) }))
        .filter((c) => c.toward && c.toward.kind === 'yard')
        .sort((a, b) => {
          // 先比距离（越近越好），再比方位主次（南 > 东西
          return a.toward.distance - b.toward.distance
            || FACES[a.toward.face].priority - FACES[b.toward.face].priority
            || ALL_SLOTS.indexOf(a.slot) - ALL_SLOTS.indexOf(b.slot);
        });
      yardDoorSlot = contenders.length > 0 ? contenders[0].slot : null;
    }
  }

  const rooms = roomSlots.map((slot) => {
    const isMain = outward && outward.slot === slot;
    const isYardDoorRoom = yardDoorSlot === slot;
    const toward = faceForRoom(slot, roomSlots, yardSlots);

    // 必须先于门解算，因为合并墙绝不能再开门（墙上无实体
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

    // 单屋格局：全场仅此一屋，朝外门即通院门（同一扇门）
    // 且院墙在该侧留缺口，故此处只开门、由后续通院分支决
    // 多屋格局：朝外门所在屋**不再**另开通院门，出入
    // 通院由其余屋单元承担（一门一屋，全场门数 = 屋数
    const isSingleRoom = roomSlots.length === 1;
    if (isMain && !isSingleRoom) {
      pushDoor(outward.face, outward.wall, 'outward', null);
      return {
        slot,
        unitId: slots[slot],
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
      // 单屋格局：这一扇门既是全宅唯一主入口（朝外），也通
      // 同时记录 targetYard，院墙由 yardW
      const type = (isMain && isSingleRoom) ? 'outward' : 'yard';
      pushDoor(toward.face, toward.wall, type, toward.target);
    }

    // 墙面归属三分：开门墙 / 合并打通墙 / 封死花窗
    const activeWalls = new Set(doorFaces.map((d) => d.wall));
    const sealedWalls = ALL_WALLS.filter((w) => !activeWalls.has(w) && !mergedWalls.has(w));

    // 该单元最终的门朝向（供 rotationY 与检视
    const primary = doorFaces[0] || (mergedFaces[0] ? { face: mergedFaces[0].face, wall: mergedFaces[0].wall, type: 'merged', target: mergedFaces[0].target } : null);

    return {
      slot,
      unitId: slots[slot],
      face: primary ? primary.face : null,
      rotY: primary ? FACES[primary.face].rotY : 0,
      wall: primary ? primary.wall : null,
      target: primary ? primary.target : null,
      targetYard: (toward && toward.kind === 'yard') ? toward.target : null,
      doorType: primary ? primary.type : null,
      hasDoor: doorFaces.length > 0,
      isOutward: !!isMain,
      doorFaces,
      mergedFaces,
      sealedWalls,
      activeWalls: [...activeWalls],
      mergedWalls: [...mergedWalls],
    };
  });

  const roomBySlot = new Map(rooms.map((r) => [r.slot, r]));

  const yardWallGaps = (roomSlots.length === 1 && outward) ? [outward.wall] : [];

  // 院单元（不参与朝向决策）----
  const yardUnits = yardSlots.map((slot) => ({
    slot,
    unitId: slots[slot],
    type: 'yard',
    face: null,
    rotY: 0,
    wall: null,
    target: null,
    hasDoor: false,
  }));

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

  let roofType = 'single';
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
    if (r) {
      units[slot] = { slot, type: 'room', modelId: slots[slot], face: r.face, rotY: r.rotY, wall: r.wall, target: r.target, hasDoor: r.hasDoor };
    } else {
      units[slot] = { slot, type: 'yard', modelId: slots[slot], face: null, rotY: 0, wall: null, target: null, hasDoor: false };
    }
  }

  // 门清单（展开为扁平的 doors 数组，兼容旧 p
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
          ? `${r.slot} 单元${FACE_ZH[d.face]}墙（朝外大门）`
          : `${r.slot} 单元${FACE_ZH[d.face]}墙（通向 ${d.target} 院）`,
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
      targetYard: roomSlots.length === 1 ? neighborSlot(outward.slot, outward.face) : null,
    }
    : null;

  // 取「通院主门」：单屋时即那扇唯一门；多屋时取朝外门
  const courtyardDoor = (roomSlots.length === 1)
    ? mainDoor
    : (rooms.flatMap((r) => r.doorFaces).find((d) => d.type === 'yard')
      || rooms.find((r) => r.isOutward)?.doorFaces.find((d) => d.type === 'outward')
      || null);

  // 规则日志：供检视器「部件与装配规则」面板逐条展示
  const orientationRules = [];
  const topologyRules = [];

  if (collectRules) {
    topologyRules.push(` 格局拓扑：${val.topology}（屋单元 ${roomSlots.length} 间 / 院单元 ${yardSlots.length} 块）`);

    if (mainDoor) {
      const facing = neighborSlot(mainDoor.slot, mainDoor.face);
      topologyRules.push(roomSlots.length === 1
        ? ` 唯一主门：[${mainDoor.slot}] 单元${FACE_ZH[mainDoor.face]}墙朝向院单元 [${facing}]（rotationY = ${fmtDeg(mainDoor.rotY)}°），院墙在该侧留缺口`
        : ` 唯一朝外大门：[${mainDoor.slot}] 单元${FACE_ZH[mainDoor.face]}墙朝外（rotationY = ${fmtDeg(mainDoor.rotY)}°），落于 16×16 外轮廓`);
    }

    const isSingleRoomCase = roomSlots.length === 1;
    for (const r of rooms) {
      const outDoor = r.doorFaces.find((d) => d.type === 'outward');
      const yardDoor = r.doorFaces.find((d) => d.type === 'yard');

      if (outDoor && isSingleRoomCase) {
        // 单屋：唯一门同时朝外与通院
        const facing = neighborSlot(r.slot, outDoor.face);
        orientationRules.push(` [${r.slot}] 单一屋单元的门朝向 正${FACE_ZH[outDoor.face]} 的院单元 [${facing}]（rotationY = ${fmtDeg(FACES[outDoor.face].rotY)}°，墙面 ${outDoor.wall}），该门即全宅唯一主入口`);
      } else if (outDoor) {
        orientationRules.push(` [${r.slot}] 屋单元开朝外大门（${FACE_ZH[outDoor.face]}墙 ${outDoor.wall}，rotationY = ${fmtDeg(FACES[outDoor.face].rotY)}°），本屋不再另开通院门`);
      } else if (yardDoor) {
        orientationRules.push(` [${r.slot}] 屋单元门朝向 正${FACE_ZH[yardDoor.face]} 的院单元 [${yardDoor.target}]（rotationY = ${fmtDeg(FACES[yardDoor.face].rotY)}°，墙面 ${yardDoor.wall}）`);
      } else if (r.mergedFaces.length > 0) {
        const m = r.mergedFaces[0];
        orientationRules.push(` [${r.slot}] 屋单元门朝向相邻屋单元 [${m.target}]（${m.wall} 面合并打通，本单元不生成门）`);
      } else {
        orientationRules.push(` [${r.slot}] 屋单元四周均为合并墙，室内连通，不单独开门`);
      }
    }

    if (mergedPairs.length > 0) {
      topologyRules.push(` 相邻屋单元内墙合并打通 ${mergedPairs.length} 面：${mergedPairs.map((p) => `${p.a}↔${p.b}(${p.wall.replace('wall_', '')})`).join('、')}`);
    }

    if (yardWallGaps.length > 0) {
      topologyRules.push(` 单一屋单元：院单元四周生成粉墙黛瓦围墙，但主门所朝一侧（${yardWallGaps.map((w) => w.replace('wall_', '')).join('、')}）留出缺口，保证出入畅通`);
    } else if (yardSlots.length > 0) {
      topologyRules.push(` 粉墙黛瓦智能合围：摘除 ${yardSlots.length} 个院的自带矮墙，改由 16×16 外轮廓统一合围（院↔院、院↔屋完全打通）`);
    }
  }

  return {
    valid: val.valid,
    reason: val.reason,
    slots,
    roomSlots,
    yardSlots,
    roomCount: roomSlots.length,
    yardCount: yardSlots.length,
    topology: val.topology,
    units,
    rooms,
    yardUnits,
    doors,
    door: doors[0] || null,
    mergedPairs,
    mainDoor,
    courtyardDoor,
    yardDoorSlot,
    yardWallGaps,
    hasPerimeterWall: yardSlots.length > 0,
    roofType,
    orientationRules,
    topologyRules,
  };
}

export function buildYardWallSegments(yardSlots, gaps = []) {
  const gapSet = new Set(gaps);
  const segments = [];

  // 外轮廓边 → 墙段几何（16x16 居中坐标系，半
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

export function buildHousePlacements(slots, options = {}) {
  const layout = resolveHouseLayout(slots, options);
  const out = [];

  for (const r of layout.rooms) {
    out.push({
      slot: r.slot,
      unitId: r.unitId,
      kind: 'room',
      position: [...SLOT_POSITIONS[r.slot]],
      rotationY: r.rotY,
      doorFace: r.face,
      targetYard: r.targetYard,
      hasDoor: r.hasDoor,
      isOutward: r.isOutward,
      wall: r.wall,
    });
  }
  for (const y of layout.yardUnits) {
    out.push({
      slot: y.slot,
      unitId: y.unitId,
      kind: 'yard',
      position: [...SLOT_POSITIONS[y.slot]],
      rotationY: 0,
      doorFace: null,
      targetYard: null,
      hasDoor: false,
      isOutward: false,
      wall: null,
    });
  }
  return out;
}

export function verifyHouseOrientationContracts() {
  const failures = [];
  const cases = [];
  const bit = (mask, i) => (mask & (1 << i)) !== 0;

  for (let mask = 0; mask < 16; mask++) {
    const slots = {};
    ALL_SLOTS.forEach((s, i) => { slots[s] = bit(mask, i) ? `demo_room_${i}` : `demo_yard_${i}`; });
    const layout = resolveHouseLayout(slots);
    const roomCount = layout.roomSlots.length;
    const tag = `mask=${mask}[${ALL_SLOTS.filter((s, i) => bit(mask, i)).join('') || 'allYard'}]`;

    if (roomCount === 0) {
      if (layout.valid) failures.push(`${tag}: 全院应当非法`);
      cases.push({ mask, topology: layout.topology, rooms: 0 });
      continue;
    }

    const outwardRooms = layout.rooms.filter((r) => r.isOutward);
    if (outwardRooms.length !== 1) {
      failures.push(`${tag}: 朝外大门数量应为 1，实为 ${outwardRooms.length}`);
    } else {
      const o = outwardRooms[0];
      const outFace = o.doorFaces.find((d) => d.type === 'outward');
      if (!outFace) {
        failures.push(`${tag}: 朝外大门 [${o.slot}] 未生成 outward 门`);
      } else if (roomCount === 1) {
        // 单屋格局：这扇门同时是「通向院落」的门，必须朝向某
        if (!layout.yardSlots.includes(neighborSlot(o.slot, outFace.face))) {
          failures.push(`${tag}: 单屋唯一门 ${outFace.wall} 未朝向院单元（应开向院落）`);
        }
      } else if (!slotEdgeWalls(o.slot).includes(outFace.wall)) {
        // 多屋格局：朝外门必须落在 16x16 外轮廓上，否
        failures.push(`${tag}: 朝外大门 [${o.slot}] 的 ${outFace.wall} 不在 16×16 外轮廓上`);
      }
    }

    if (roomCount === 1) {
      const expect = layout.rooms[0].doorFaces.find((d) => d.type === 'outward')?.wall;
      if (!layout.yardWallGaps.includes(expect)) {
        failures.push(`${tag}: 单屋院墙未在门所朝一侧留缺口（期望 ${expect}，实为 ${JSON.stringify(layout.yardWallGaps)}）`);
      }
    } else if (layout.yardWallGaps.length !== 0) {
      failures.push(`${tag}: 多屋格局不应生成院墙缺口`);
    }

    const allDoorFaces = layout.rooms.flatMap((r) => r.doorFaces);
    const yardDoorCount = allDoorFaces.filter((d) => d.type === 'yard').length;
    if (yardDoorCount > 1) {
      failures.push(`${tag}: 通院门应至多 1 扇，实为 ${yardDoorCount} 扇`);
    }

    const totalDoors = allDoorFaces.length;
    const expectedDoors = roomCount === 1 ? 1 : (layout.yardSlots.length > 0 ? 2 : 1);
    if (totalDoors !== expectedDoors) {
      failures.push(`${tag}: 全场门数应为 ${expectedDoors}，实为 ${totalDoors}（${allDoorFaces.map((d) => d.type + ':' + d.wall).join(', ')}）`);
    }
    // 同一屋单元不得开两扇门（单屋格局那扇门是朝外门与通
    for (const r of layout.rooms) {
      if (r.doorFaces.length > 1) {
        failures.push(`${tag}: 屋单元 ${r.slot} 开了 ${r.doorFaces.length} 扇门，不符合一屋一门`);
      }
    }

    for (const r of layout.rooms) {

      const orthoYards = ALL_FACES.map((f) => neighborSlot(r.slot, f)).filter((n) => n && layout.yardSlots.includes(n));
      const yardDoor = r.doorFaces.find((d) => d.type === 'yard');

      if (orthoYards.length > 0 && !r.isOutward && r.slot !== layout.yardDoorSlot) {
        // 非朝外、也非唯一通院屋：若它四周仍有院，说明拓扑上

      }
      if (yardDoor && !layout.yardSlots.includes(yardDoor.target)) {
        failures.push(`${tag}: 屋单元 ${r.slot} 的门朝向的不是院单元（${yardDoor.target}）`);
      }

      for (const m of r.mergedFaces) {
        if (!layout.roomSlots.includes(m.target)) {
          failures.push(`${tag}: 屋单元 ${r.slot} 合并墙目标 ${m.target} 不是屋单元`);
        }
        if (r.doorFaces.some((d) => d.wall === m.wall)) {
          failures.push(`${tag}: 屋单元 ${r.slot} 的合并墙 ${m.wall} 不应同时生成门`);
        }
      }

      if (orthoYards.length > 0 && !r.isOutward && r.slot !== layout.yardDoorSlot) {
        // 非朝外、也非唯一通院屋：若它四周仍有院，说明拓扑上

      }

      // 墙面归属必须无重叠且覆盖全部四面墙 ----
      const owned = [...r.activeWalls, ...r.mergedWalls, ...r.sealedWalls];
      const uniq = new Set(owned);
      if (uniq.size !== ALL_WALLS.length) {
        failures.push(`${tag}: 屋单元 ${r.slot} 墙面归属重复或缺失 → ${JSON.stringify(owned)}`);
      }

      // rotationY 必须与门朝向一致 ----
      if (r.face && Math.abs(r.rotY - FACES[r.face].rotY) > 1e-9) {
        failures.push(`${tag}: 屋单元 ${r.slot} 旋转角与朝向 ${r.face} 不符`);
      }
    }

    // 单屋格局专项：唯一那扇门朝院，且院墙在门所朝一侧留
    // 注：这与旧版行为的关键差别在于院墙缺口。旧版让单屋
    // 但院墙仍四面合围（createMergedJian
    // 导致门后是墙、出入被自己封死。新内核由 yardW
    if (roomCount === 1) {
      const r = layout.rooms[0];
      const outFace = r.doorFaces.find((d) => d.type === 'outward');
      if (!outFace) {
        failures.push(`${tag}: 单屋格局未生成唯一门`);
      } else {
        // 门必须朝向院单元
        const facing = neighborSlot(r.slot, outFace.face);
        if (!layout.yardSlots.includes(facing)) {
          failures.push(`${tag}: 单屋门 [${r.slot}] 的 ${outFace.wall} 未朝向院单元（1屋3院时门应朝院）`);
        }
        // 院墙缺口必须正好在门所朝一侧
        if (layout.yardWallGaps.length !== 1 || layout.yardWallGaps[0] !== outFace.wall) {
          failures.push(`${tag}: 单屋院墙缺口 ${JSON.stringify(layout.yardWallGaps)} 与门 ${outFace.wall} 不匹配`);
        }
      }
    }

    cases.push({
      mask,
      topology: layout.topology,
      outward: outwardRooms[0]?.slot || null,
      doors: layout.rooms.map((r) => `${r.slot}->${r.face}${r.hasDoor ? '' : '(合并无门)'}`),
      gaps: layout.yardWallGaps,
      rules: layout.orientationRules.length + layout.topologyRules.length,
    });
  }

  return { passed: failures.length === 0, total: 16, failures, cases };
}

export function planHouseDoors(slots, options = {}) {
  const layout = resolveHouseLayout(slots, options);
  return layout.rooms.flatMap((r) => r.doorFaces.map((d) => ({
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

export const planWatersideDoors = planHouseDoors;

