export const CATEGORY = 'house_0001';

/* 格位 → 列行坐标（col 向东为 +1，row */
export const SLOT_GRID = {
  TL: { col: 0, row: 0 },
  TR: { col: 1, row: 0 },
  BL: { col: 0, row: 1 },
  BR: { col: 1, row: 1 },
};

/* 四个格位的规范遍历顺序 */
export const ALL_SLOTS = ['TL', 'TR', 'BL', 'BR'];

/* 2x2 格网偏移（8x8 单元中心 → 16x16 */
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

// 二、几何小工具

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

// 三、营地朝向与组合求解内核

export function resolveCampLayout(slots, options = {}) {
  const { isYard = isYardUnitId, collectRules = true } = options;

  const roomSlots = [];
  const yardSlots = [];

  for (const s of ALL_SLOTS) {
    if (!slots || !slots[s]) continue;
    const rawId = typeof slots[s] === 'object' ? slots[s].id : slots[s];
    if (isYard(rawId)) {
      yardSlots.push(s);
    } else {
      roomSlots.push(s);
    }
  }

  const yardSet = new Set(yardSlots);
  const roomSet = new Set(roomSlots);

  // 1. 判断是否 4 格全为屋单元
  const isMerged4x = roomSlots.length === 4;

  const orientationRules = [];
  const topologyRules = [];

  let topology = '0_room_invalid';
  if (roomSlots.length === 0) {
    topology = '0_room_all_yard';
  } else if (isMerged4x) {
    topology = '4_room_merged_tl';
  } else if (roomSlots.length === 1) {
    topology = `1_room_3_yard_${roomSlots[0].toLowerCase()}`;
  } else if (roomSlots.length === 2) {
    const s1 = roomSlots[0], s2 = roomSlots[1];
    if (areOrthoAdjacent(s1, s2)) {
      topology = `2_room_2_yard_ortho_${s1.toLowerCase()}_${s2.toLowerCase()}`;
    } else {
      topology = `2_room_diagonal_${s1.toLowerCase()}_${s2.toLowerCase()}`;
    }
  } else if (roomSlots.length === 3) {
    const missing = yardSlots[0] || 'none';
    topology = `3_room_1_yard_no_${missing.toLowerCase()}`;
  }

  // 2. 构造 rooms
  const rooms = [];

  if (isMerged4x) {

    const tlId = typeof slots['TL'] === 'object' ? slots['TL'].id : slots['TL'];
    rooms.push({
      slot: 'TL',
      unitId: tlId,
      position: [0, 0, 0],
      scale: [2, 2, 2],
      rotY: 0,
      face: 'south',
      isMerged4x: true,
      hasDoor: true,
      targetYard: null,
      omittedSlots: ['TR', 'BL', 'BR'],
    });

    if (collectRules) {
      topologyRules.push('️ 4格全为屋单元：不生成4座独立小屋，将TL单元放大两倍（scale: 2x）置于中心[0,0,0]占据全部4格（16×16大屋）');
      orientationRules.push(' [TL] 放大2倍大屋门朝南（rotationY = 0°），TR/BL/BR单元不独立生成');
    }
  } else {

    for (const slot of roomSlots) {
      const uId = typeof slots[slot] === 'object' ? slots[slot].id : slots[slot];

      // 寻找该屋单元正交相邻的院单元
      const orthoYardCandidates = [];
      for (const face of ALL_FACES) {
        const neighbor = neighborSlot(slot, face);
        if (neighbor && yardSet.has(neighbor)) {
          orthoYardCandidates.push({ face, slot: neighbor, priority: FACES[face].priority });
        }
      }

      // 按优先级择优：南(0) > 东西(1) > 北(2
      orthoYardCandidates.sort((a, b) => a.priority - b.priority);

      let chosenFace = 'south';
      let targetYard = null;
      let hasAdjYard = false;

      if (orthoYardCandidates.length > 0) {
        chosenFace = orthoYardCandidates[0].face;
        targetYard = orthoYardCandidates[0].slot;
        hasAdjYard = true;
      } else {
        // 无相邻院（例如对角相邻）：默认朝南
        chosenFace = 'south';
        targetYard = null;
        hasAdjYard = false;
      }

      const rotY = FACES[chosenFace].rotY;

      rooms.push({
        slot,
        unitId: uId,
        position: [...SLOT_POSITIONS[slot]],
        scale: [1, 1, 1],
        rotY,
        face: chosenFace,
        isMerged4x: false,
        hasDoor: true,
        targetYard,
        hasAdjacentYard: hasAdjYard,
      });

      if (collectRules) {
        if (hasAdjYard) {
          orientationRules.push(` [${slot}] 屋单元门朝向相邻院单元 [${targetYard}]（正${FACE_ZH[chosenFace]}，rotationY = ${fmtDeg(rotY)}°）`);
        } else {
          orientationRules.push(` [${slot}] 屋单元四周无相邻院单元，门默认朝南（rotationY = 0°）`);
        }
      }
    }

    if (collectRules) {
      topologyRules.push(`️ 营地拓扑：${topology}（屋单元 ${roomSlots.length} 座 / 院单元 ${yardSlots.length} 处）`);
    }
  }

  // 3. 构造 yardUnits
  const yardUnits = yardSlots.map((slot) => {
    const uId = typeof slots[slot] === 'object' ? slots[slot].id : slots[slot];
    return {
      slot,
      unitId: uId,
      position: [...SLOT_POSITIONS[slot]],
      scale: [1, 1, 1],
      rotationY: 0,
    };
  });

  return {
    valid: roomSlots.length > 0,
    category: CATEGORY,
    topology,
    roomSlots,
    yardSlots,
    roomCount: roomSlots.length,
    yardCount: yardSlots.length,
    merged: isMerged4x,
    mergedTL: isMerged4x,
    rooms,
    yardUnits,
    mainDoor: rooms[0] ? { slot: rooms[0].slot, face: rooms[0].face, rotY: rooms[0].rotY } : null,
    hasFences: false,
    orientationRules,
    topologyRules,
  };
}

export const resolveHouseLayout = resolveCampLayout;

export function buildCampPlacements(slots, options = {}) {
  const layout = resolveCampLayout(slots, options);
  const out = [];

  for (const r of layout.rooms) {
    out.push({
      slot: r.slot,
      unitId: r.unitId,
      kind: 'room',
      position: r.position,
      scale: r.scale,
      rotationY: r.rotY,
      face: r.face,
      targetYard: r.targetYard,
      isMerged4x: r.isMerged4x,
    });
  }

  for (const y of layout.yardUnits) {
    out.push({
      slot: y.slot,
      unitId: y.unitId,
      kind: 'yard',
      position: y.position,
      scale: y.scale,
      rotationY: y.rotationY,
      face: null,
      targetYard: null,
      isMerged4x: false,
    });
  }

  return out;
}

export const buildHousePlacements = buildCampPlacements;

export function verifyCampOrientationContracts() {
  const failures = [];
  const bit = (mask, i) => (mask & (1 << i)) !== 0;

  for (let mask = 1; mask < 16; mask++) {
    const slots = {};
    ALL_SLOTS.forEach((s, i) => {
      slots[s] = bit(mask, i) ? `${CATEGORY}_room_hut` : `${CATEGORY}_yard_camp`;
    });
    const layout = resolveCampLayout(slots);

    if (mask === 15) {
      if (!layout.merged) {
        failures.push('mask=15: 4格全为屋单元应触发 merged 放大模式');
      }
      if (layout.rooms.length !== 1 || layout.rooms[0].slot !== 'TL') {
        failures.push('mask=15: 4格全为屋单元应仅生成 TL 单元');
      }
      if (layout.rooms[0].scale[0] !== 2 || layout.rooms[0].position[0] !== 0) {
        failures.push('mask=15: TL单元未放大2倍且未居中到[0,0,0]');
      }
    } else {

      for (const r of layout.rooms) {
        const orthoYards = ALL_FACES
          .map((f) => neighborSlot(r.slot, f))
          .filter((n) => n && layout.yardSlots.includes(n));
        if (orthoYards.length > 0) {
          if (!r.targetYard || !layout.yardSlots.includes(r.targetYard)) {
            failures.push(`mask=${mask}: 屋单元 [${r.slot}] 存在相邻院单元，但门未朝向相邻院单元`);
          }
        }
      }
    }
  }

  return { passed: failures.length === 0, failures };
}
