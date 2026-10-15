export const CATEGORY = 'tent_1002';

/* 格位 → 列行坐标（col 向东为 +1，row */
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
  south: { face: 'south', rotY: 0, normal: { dCol: 0, dRow: 1 }, priority: 0 },
  east: { face: 'east', rotY: Math.PI / 2, normal: { dCol: 1, dRow: 0 }, priority: 1 },
  west: { face: 'west', rotY: -Math.PI / 2, normal: { dCol: -1, dRow: 0 }, priority: 1 },
  north: { face: 'north', rotY: Math.PI, normal: { dCol: 0, dRow: -1 }, priority: 2 },
};

export const ALL_FACES = ['south', 'east', 'west', 'north'];

export const FACE_TRANSFORM = {
  south: { rotY: FACES.south.rotY, dir: [0, 0, 1] },
  north: { rotY: FACES.north.rotY, dir: [0, 0, -1] },
  east: { rotY: FACES.east.rotY, dir: [1, 0, 0] },
  west: { rotY: FACES.west.rotY, dir: [-1, 0, 0] },
};

export const FACE_ZH = { south: '南', north: '北', east: '东', west: '西' };

/* 1002 可选的圆形大帐 ID 列表（确定性哈希选 */
export const LARGE_TENT_IDS = [
  'tent_1002_room_2_khans',
  'tent_1002_room_2_warrior',
  'tent_1002_room_2_shaman',
];

/* tent_1002 具备独立门单元系统 */
export const HAS_DOOR = true;

/* 门单元 ID 列表 */
export const DOOR_IDS = [
  'tent_1002_door_1_felt',
  'tent_1002_door_1_wood',
  'tent_1002_door_2_royal',
  'tent_1002_door_2_leather',
];

/* 屋单元专属门映射表 */
export const ROOM_DOOR_MAP = {
  tent_1002_room_1_antler: 'tent_1002_door_1_felt',
  tent_1002_room_1_totem: 'tent_1002_door_1_wood',
  tent_1002_room_1_fur: 'tent_1002_door_1_felt',
  tent_1002_room_1_flags: 'tent_1002_door_1_wood',
  tent_1002_room_1_herbs: 'tent_1002_door_1_felt',
  tent_1002_room_1_bows: 'tent_1002_door_1_wood',
  tent_1002_room_1_saddles: 'tent_1002_door_1_felt',
  tent_1002_room_1_kumis: 'tent_1002_door_1_felt',
  tent_1002_room_2_khans: 'tent_1002_door_2_royal',
  tent_1002_room_2_warrior: 'tent_1002_door_2_leather',
  tent_1002_room_2_shaman: 'tent_1002_door_2_royal',
  // 兼容别名
  room_tent_small_antler: 'tent_1002_door_1_felt',
  room_tent_small_totem: 'tent_1002_door_1_wood',
  room_tent_small_fur: 'tent_1002_door_1_felt',
  room_tent_small_flags: 'tent_1002_door_1_wood',
  room_tent_small_herbs: 'tent_1002_door_1_felt',
  room_tent_small_bows: 'tent_1002_door_1_wood',
  room_tent_small_saddles: 'tent_1002_door_1_felt',
  room_tent_small_kumis: 'tent_1002_door_1_felt',
  room_tent_large_khans: 'tent_1002_door_2_royal',
  room_tent_large_warrior: 'tent_1002_door_2_leather',
  room_tent_large_shaman: 'tent_1002_door_2_royal',
};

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

export function areOrthoAdjacent(a, b) {
  return manhattan(a, b) === 1;
}

export function manhattan(a, b) {
  const ga = SLOT_GRID[a];
  const gb = SLOT_GRID[b];
  if (!ga || !gb) return Infinity;
  return Math.abs(ga.col - gb.col) + Math.abs(ga.row - gb.row);
}

export function fmtDeg(rad) {
  const deg = Math.round((rad * 180) / Math.PI);
  return deg === -0 ? '0' : String(deg);
}

export function isYardUnitId(id) {
  if (!id) return false;
  const s = String(id).toLowerCase();
  return s.includes('_yard_') || s.startsWith('yard_');
}

export function faceForRoom(slot, roomSlots, yardSlots) {
  const yardSet = new Set(yardSlots);
  const g = SLOT_GRID[slot];
  if (!g) return null;

  // 1) 正交相邻院：按主次方位优先级择优（南 > 东
  const orthoCandidates = Object.values(FACES)
    .map((f) => ({ ...f, target: neighborSlot(slot, f.face) }))
    .filter((c) => c.target && yardSet.has(c.target))
    .sort((a, b) => a.priority - b.priority || a.face.localeCompare(b.face));

  if (orthoCandidates.length > 0) {
    const best = orthoCandidates[0];
    return { face: best.face, rotY: best.rotY, targetYard: best.target, distance: 1 };
  }

  // 2) 退化：取曼哈顿距离最近院单元
  let bestYard = null;
  let bestDist = Infinity;
  for (const y of yardSlots) {
    const d = manhattan(slot, y);
    if (d < bestDist) { bestDist = d; bestYard = y; }
  }
  if (!bestYard) return null;

  const gy = SLOT_GRID[bestYard];
  const dCol = gy.col - g.col;
  const dRow = gy.row - g.row;
  let face;
  if (dRow !== 0) face = dRow > 0 ? 'south' : 'north';
  else if (dCol !== 0) face = dCol > 0 ? 'east' : 'west';
  else face = 'south';
  return { face, rotY: FACES[face].rotY, targetYard: bestYard, distance: bestDist };
}

export function pickLargeTentIndex(slots, roomSlots, largeTentIds = LARGE_TENT_IDS) {
  if (!largeTentIds || largeTentIds.length === 0) return 0;
  const seed = roomSlots.map((s) => (typeof slots[s] === 'object' ? slots[s].id : slots[s])).join('|');
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % largeTentIds.length;
}

export function resolveLayout(slots, options = {}) {
  const { largeTentIds = LARGE_TENT_IDS, isYard = isYardUnitId, collectRules = true } = options;

  const roomSlots = [];
  const yardSlots = [];
  for (const s of ALL_SLOTS) {
    if (!slots || !slots[s]) continue;
    const rawId = typeof slots[s] === 'object' ? slots[s].id : slots[s];
    if (isYard(rawId)) yardSlots.push(s);
    else roomSlots.push(s);
  }

  const merged = roomSlots.length === 4;
  const hasFences = false;

  const rooms = roomSlots.map((slot) => {
    const rawId = typeof slots[slot] === 'object' ? slots[slot].id : slots[slot];
    const target = merged ? null : faceForRoom(slot, roomSlots, yardSlots);
    const doorId = ROOM_DOOR_MAP[rawId] || 'tent_1002_door_1_felt';
    return {
      slot,
      unitId: rawId,
      face: target ? target.face : null,
      rotY: target ? target.rotY : 0,
      targetYard: target ? target.targetYard : null,
      hasDoor: !!target,
      doorId,
    };
  });

  const largeTentIndex = merged ? pickLargeTentIndex(slots, roomSlots, largeTentIds) : 0;
  const mergedModelId = merged ? (largeTentIds[largeTentIndex] || LARGE_TENT_IDS[0]) : null;
  const mergedLargeTent = merged
    ? {
        index: largeTentIndex,
        modelId: mergedModelId,
        doorId: ROOM_DOOR_MAP[mergedModelId] || 'tent_1002_door_2_royal',
      }
    : null;

  let mainDoor = null;
  if (merged) {
    mainDoor = {
      slot: 'MERGED',
      face: 'south',
      rotY: FACES.south.rotY,
      isOutward: true,
      targetYard: null,
      doorId: mergedLargeTent.doorId,
    };
  } else {
    const first = rooms.find((r) => r.face);
    if (first) {
      mainDoor = {
        slot: first.slot,
        face: first.face,
        rotY: first.rotY,
        isOutward: false,
        targetYard: first.targetYard,
        doorId: first.doorId,
      };
    }
  }

  const orientationRules = [];
  if (collectRules) {
    if (merged) {
      orientationRules.push('️ 游牧营地四屋合并契约生效：不生成四座独立毡帐，只生成一座占满 16x16 的圆形大帐');
      orientationRules.push(` 大帐选型：${mergedLargeTent.modelId}；专属大门：${mergedLargeTent.doorId}；唯一门户朝正南（rotationY = 0°）`);
    } else {
      for (const r of rooms) {
        orientationRules.push(
          r.face
            ? ` [${r.slot}] 毡帐门朝向 正${FACE_ZH[r.face]} 的院单元 [${r.targetYard}]（挂接门：${r.doorId}，rotationY = ${fmtDeg(r.rotY)}°）`
            : ` [${r.slot}] 毡帐无相邻院单元，未开门`,
        );
      }
    }
    if (yardSlots.length > 0) {
      orientationRules.push(` ${yardSlots.length} 个院单元完全开放无围栏，起伏地势适配`);
    }
  }

  return {
    category: CATEGORY,
    slots,
    roomSlots,
    yardSlots,
    merged,
    rooms,
    mergedLargeTent,
    largeTentIndex,
    mainDoor,
    hasFences,
    orientationRules,
  };
}

export const resolveTentLayout = resolveLayout;

export function buildPlacements(slots, options = {}) {
  const layout = resolveLayout(slots, options);
  const { largeTentIds = LARGE_TENT_IDS } = options;

  if (layout.merged) {
    const modelId = options.largeTentId || layout.mergedLargeTent?.modelId || largeTentIds[0] || null;
    const doorId = ROOM_DOOR_MAP[modelId] || 'tent_1002_door_2_royal';
    return [{
      slot: 'MERGED',
      unitId: modelId,
      kind: 'largeTent',
      position: [0, 0, 0],
      rotationY: FACES.south.rotY,
      doorFace: 'south',
      doorId,
      targetYard: null,
    }];
  }

  const out = [];
  for (const room of layout.rooms) {
    out.push({
      slot: room.slot,
      unitId: room.unitId,
      kind: 'room',
      position: [...SLOT_POSITIONS[room.slot]],
      rotationY: room.rotY,
      doorFace: room.face,
      doorId: room.doorId,
      targetYard: room.targetYard,
    });
  }
  for (const slot of layout.yardSlots) {
    const rawId = typeof slots[slot] === 'object' ? slots[slot].id : slots[slot];
    out.push({
      slot,
      unitId: rawId,
      kind: 'yard',
      position: [...SLOT_POSITIONS[slot]],
      rotationY: 0,
      doorFace: null,
      doorId: null,
      targetYard: null,
    });
  }
  return out;
}

export function verifyOrientationContracts() {
  const failures = [];
  const bit = (mask, i) => (mask & (1 << i)) !== 0;

  for (let mask = 0; mask < 16; mask++) {
    const slots = {};
    ALL_SLOTS.forEach((s, i) => {
      slots[s] = bit(mask, i) ? 'tent_1002_room_1_antler' : 'tent_1002_yard_1_campfire';
    });
    const layout = resolveLayout(slots);

    if (mask === 15) {
      if (!layout.merged) failures.push('mask=15: 四格全屋应触发 merged 圆形大帐合并');
      if (!layout.mergedLargeTent?.modelId) failures.push('mask=15: 未给出有效大帐 modelId');
      if (!layout.mergedLargeTent?.doorId) failures.push('mask=15: 未给出有效大帐专属门 doorId');
    } else {
      if (layout.merged) failures.push(`mask=${mask}: 非全屋不应触发 merged`);
      for (const r of layout.rooms) {
        if (layout.yardSlots.length > 0 && !r.face) {
          failures.push(`mask=${mask}: 屋单元 [${r.slot}] 存在院落但未朝向院单元`);
        }
        if (!r.doorId) {
          failures.push(`mask=${mask}: 屋单元 [${r.slot}] 缺失专属门定义`);
        }
      }
    }
  }

  return { passed: failures.length === 0, total: 16, failures };
}

export const verifyTentOrientationContracts = verifyOrientationContracts;
