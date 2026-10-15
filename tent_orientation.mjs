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
  south: { face: 'south', rotY: 0, normal: { dCol: 0, dRow: 1 }, priority: 0 },
  east: { face: 'east', rotY: Math.PI / 2, normal: { dCol: 1, dRow: 0 }, priority: 1 },
  west: { face: 'west', rotY: -Math.PI / 2, normal: { dCol: -1, dRow: 0 }, priority: 1 },
  north: { face: 'north', rotY: Math.PI, normal: { dCol: 0, dRow: -1 }, priority: 2 },
};

/* 朝向 → [旋转角(弧度), 门的世界方向向量] */
export const FACE_TRANSFORM = {
  south: { rotY: FACES.south.rotY, dir: [0, 0, 1] },
  north: { rotY: FACES.north.rotY, dir: [0, 0, -1] },
  east: { rotY: FACES.east.rotY, dir: [1, 0, 0] },
  west: { rotY: FACES.west.rotY, dir: [-1, 0, 0] },
};

/* 方位中文名（规则面板与日志用） */
export const FACE_ZH = { south: '南', north: '北', east: '东', west: '西' };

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
  const ga = SLOT_GRID[a];
  const gb = SLOT_GRID[b];
  if (!ga || !gb) return false;
  return Math.abs(ga.col - gb.col) + Math.abs(ga.row - gb.row) === 1;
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

  // 2) 退化：最近院单元（对角相邻时由此兜底）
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
  // 先对齐列向（南北），再对齐行向（东西），与户型主次
  let face;
  if (dRow !== 0) face = dRow > 0 ? 'south' : 'north';
  else if (dCol !== 0) face = dCol > 0 ? 'east' : 'west';
  else face = 'south';
  return { face, rotY: FACES[face].rotY, targetYard: bestYard, distance: bestDist };
}

export function pickLargeTentIndex(slots, roomSlots, largeTentIds) {
  if (!largeTentIds || largeTentIds.length === 0) return 0;
  const seed = roomSlots.map((s) => slots[s]).join('|');
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % largeTentIds.length;
}

// 五、总入口：解析一套 2x2 配置

export function resolveLayout(slots, options = {}) {
  const { largeTentIds = [], isYard = isYardUnitId, collectRules = true } = options;

  const roomSlots = [];
  const yardSlots = [];
  for (const s of ALL_SLOTS) {
    if (!slots || !slots[s]) continue;
    if (isYard(slots[s])) yardSlots.push(s);
    else roomSlots.push(s);
  }

  const merged = roomSlots.length === 4;
  const hasFences = false;

  const rooms = roomSlots.map((slot) => {
    const target = merged ? null : faceForRoom(slot, roomSlots, yardSlots);
    return {
      slot,
      unitId: slots[slot],
      face: target ? target.face : null,
      rotY: target ? target.rotY : 0,
      targetYard: target ? target.targetYard : null,
      hasDoor: !!target,
    };
  });

  // 全场唯一主门户：合并模式下朝外（正南）；常规模式下
  let mainDoor = null;
  if (merged) {
    mainDoor = { slot: 'MERGED', face: 'south', rotY: FACES.south.rotY, isOutward: true, targetYard: null };
  } else {
    const first = rooms.find((r) => r.face);
    if (first) {
      mainDoor = { slot: first.slot, face: first.face, rotY: first.rotY, isOutward: false, targetYard: first.targetYard };
    }
  }

  const largeTentIndex = merged ? pickLargeTentIndex(slots, roomSlots, largeTentIds) : 0;
  const mergedLargeTent = merged
    ? { index: largeTentIndex, modelId: largeTentIds[largeTentIndex] || null }
    : null;

  // 供检视器「部件与装配规则」面板逐条展示的规则日志
  const orientationRules = [];
  if (collectRules) {
    if (merged) {
      orientationRules.push('️ 四格全为屋单元 → 不生成四个屋单元，只生成一个占满 16x16 的大帐');
      orientationRules.push(' 大帐唯一门户朝外（正南），门挂点随大帐整体旋转');
    } else {
      for (const r of rooms) {
        orientationRules.push(
          r.face
            ? ` [${r.slot}] 屋单元门朝向 正${FACE_ZH[r.face]} 的院单元 [${r.targetYard}]（rotationY = ${fmtDeg(r.rotY)}°）`
            : ` [${r.slot}] 屋单元无相邻院单元，未开门`,
        );
      }
    }
    if (yardSlots.length > 0) {
      orientationRules.push(` ${yardSlots.length} 个院单元无围栏，院↔院、院↔屋之间完全打通`);
    }
  }

  return {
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

export function buildPlacements(slots, options = {}) {
  const layout = resolveLayout(slots, options);
  const { largeTentIds = [] } = options;

  if (layout.merged) {
    const modelId = options.largeTentId || layout.mergedLargeTent?.modelId || largeTentIds[0] || null;
    return [{
      slot: 'MERGED',
      unitId: modelId,
      kind: 'largeTent',
      position: [0, 0, 0],
      rotationY: FACES.south.rotY,
      doorFace: 'south',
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
      targetYard: room.targetYard,
    });
  }
  for (const slot of layout.yardSlots) {
    out.push({
      slot,
      unitId: slots[slot],
      kind: 'yard',
      position: [...SLOT_POSITIONS[slot]],
      rotationY: 0, // 院单元不参与朝向决策，摆放角度由各类别斜置算法决定
      doorFace: null,
      targetYard: null,
    });
  }
  return out;
}

export function verifyOrientationContracts() {
  const failures = [];
  const cases = [];
  const bit = (mask, i) => (mask & (1 << i)) !== 0;

  for (let mask = 0; mask < 16; mask++) {
    const slots = {};
    ALL_SLOTS.forEach((s, i) => { slots[s] = bit(mask, i) ? `demo_room_${i}` : `demo_yard_${i}`; });
    const layout = resolveLayout(slots, { largeTentIds: ['large_a', 'large_b', 'large_c'] });
    const roomCount = layout.roomSlots.length;

    if (roomCount === 0) {

      cases.push({ mask, topology: 'all_yard', merged: false, rooms: 0 });
      continue;
    }

    if (roomCount === 4) {

      if (!layout.merged) failures.push(`mask=${mask}: 四格全屋未触发大帐合并`);
      if (!layout.mergedLargeTent || !layout.mergedLargeTent.modelId) {
        failures.push(`mask=${mask}: 四格全屋未选出大帐模型`);
      }
      if (layout.rooms.some((r) => r.hasDoor)) {
        failures.push(`mask=${mask}: 合并大帐模式下不应再为单个屋单元开门`);
      }
      cases.push({ mask, topology: '4room_merged', merged: true, largeTent: layout.mergedLargeTent?.modelId });
      continue;
    }

    for (const room of layout.rooms) {
      if (!room.hasDoor) {
        failures.push(`mask=${mask}: 屋单元 ${room.slot} 未开门（契约 A 违背）`);
        continue;
      }
      if (!layout.yardSlots.includes(room.targetYard)) {
        failures.push(`mask=${mask}: 屋单元 ${room.slot} 门朝向的不是院单元（${room.targetYard}）`);
      }
      const expectedNeighbor = neighborSlot(room.slot, room.face);
      // 有正交相邻院时，门必须正对其中一个；否则必须指向距
      const hasOrthoYard = Object.keys(FACES).some((f) => {
        const n = neighborSlot(room.slot, f);
        return n && layout.yardSlots.includes(n);
      });
      if (hasOrthoYard && expectedNeighbor !== room.targetYard) {
        failures.push(`mask=${mask}: 屋单元 ${room.slot} 存在正交相邻院却未正对开门`);
      }
      if (Math.abs(room.rotY - FACES[room.face].rotY) > 1e-9) {
        failures.push(`mask=${mask}: 屋单元 ${room.slot} 旋转角与方位不符`);
      }
      // 无正交相邻院时，门的方向必须是「朝向最近院单元」的
      if (!hasOrthoYard) {
        const nearest = Math.min(...layout.yardSlots.map((y) => manhattan(room.slot, y)));
        if (manhattan(room.slot, room.targetYard) !== nearest) {
          failures.push(`mask=${mask}: 屋单元 ${room.slot} 未朝向最近的院单元`);
        }
        // 且门所朝方位上的正交邻格若存在，其到该院的距离必须
        const toward = neighborSlot(room.slot, room.face);
        if (toward && manhattan(toward, room.targetYard) > manhattan(room.slot, room.targetYard)) {
          failures.push(`mask=${mask}: 屋单元 ${room.slot} 门朝向未缩短与院单元的距离`);
        }
      }
    }
    cases.push({
      mask,
      topology: `${roomCount}room_${4 - roomCount}yard`,
      merged: false,
      doors: layout.rooms.map((r) => `${r.slot}->${r.face}(${r.targetYard})`),
    });
  }

  return { passed: failures.length === 0, total: 16, failures, cases };
}
