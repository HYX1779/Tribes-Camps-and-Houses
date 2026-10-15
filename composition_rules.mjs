export const RULES_FILE_NAME = 'composition.rules.json';

/* 依据相对方位推导中文标签（惯例先东西后南北：西北/ */
export function directionLabel(col, row, cols, rows) {
  const midCol = (cols - 1) / 2;
  const midRow = (rows - 1) / 2;
  const dCol = col < midCol - 1e-6 ? '西' : col > midCol + 1e-6 ? '东' : '';
  const dRow = row < midRow - 1e-6 ? '北' : row > midRow + 1e-6 ? '南' : '';
  if (!dCol && !dRow) return '正中';
  if (!dCol) return `正${dRow}`;
  if (!dRow) return `正${dCol}`;
  return `${dCol}${dRow}`;
}

/* 未声明 slots 时按行列自动生成格位（推荐各系 */
export function defaultSlots(cols, rows) {
  const out = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      out.push({
        id: `R${row}C${col}`,
        col,
        row,
        label: directionLabel(col, row, cols, rows),
      });
    }
  }
  return out;
}

/* 文本模板填充：{name} → vars.name */
export function fillTemplate(text, vars) {
  if (typeof text !== 'string' || !text) return text ?? '';
  return text.replace(/\{(\w+)\}/g, (m, key) => {
    const v = vars?.[key];
    return v === undefined || v === null ? m : String(v);
  });
}

function num(v, dflt) {
  const n = Number(v);
  return Number.isFinite(n) ? n : dflt;
}

export function normalizeRules(raw = {}) {
  const cols = Math.max(1, Math.trunc(num(raw.plot?.cols, 2)));
  const rows = Math.max(1, Math.trunc(num(raw.plot?.rows, 2)));
  const cell = num(raw.plot?.cell, 8);

  const rawSlots = Array.isArray(raw.slots) && raw.slots.length ? raw.slots : defaultSlots(cols, rows);
  const slots = rawSlots.map((s, i) => {
    const col = Math.trunc(num(s.col, i % cols));
    const row = Math.trunc(num(s.row, Math.floor(i / cols)));
    return {
      id: String(s.id ?? `R${row}C${col}`),
      col,
      row,
      label: s.label || directionLabel(col, row, cols, rows),
      summary: s.summary || '',
    };
  });

  const positions = {};
  const index = {};
  const slotIds = [];
  const labelOf = {};
  const gridOf = {};
  slots.forEach((s, i) => {
    positions[s.id] = [
      (s.col - (cols - 1) / 2) * cell,
      0,
      (s.row - (rows - 1) / 2) * cell,
    ];
    index[s.id] = i;
    slotIds.push(s.id);
    labelOf[s.id] = s.label;
    gridOf[s.id] = { col: s.col, row: s.row };
  });

  const unitKinds = raw.unitKinds ?? {};
  const kindList = Object.entries(unitKinds).map(([id, def], i) => ({
    id,
    base: def.base ?? (id.startsWith('yard') ? 'yard' : id.startsWith('door') ? 'door' : 'room'),
    match: def.match ? new RegExp(def.match, 'i') : null,
    priority: num(def.priority, 10 + i),
    badge: def.badge ?? '',
    selectable: def.selectable !== false,
  }));
  kindList.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));

  const defaultKindOfBase = {};
  for (const k of kindList) if (!defaultKindOfBase[k.base]) defaultKindOfBase[k.base] = k.id;

  return {
    series: raw.series ?? '',
    label: raw.label ?? raw.series ?? '模型系列',
    family: raw.family ?? 'generic',
    cols,
    rows,
    cell,
    unit: raw.plot?.unit ?? `${cell}×${cell}`,
    slots,
    slotIds,
    positions,
    gridOf,
    labelOf,
    index,
    typeAliases: raw.typeAliases ?? {},
    kindList,
    kinds: unitKinds,
    defaultKindOfBase,
    constraints: raw.constraints ?? [],
    merges: raw.merges ?? [],
    fullRoomMerge: raw.fullRoomMerge ?? null,
    descs: raw.descs ?? {},
    defaults: raw.defaults ?? {},
    hints: raw.hints ?? {},
  };
}

/* 依据命名规范推导子类型（无清单信息时的回退） */
export function kindOf(rules, unitId) {
  if (!unitId) return null;
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  for (const k of rules.kindList) {
    if (k.match && k.match.test(str)) return k;
  }
  return null;
}

export function classifyUnit(rules, unitId, typeOf) {
  const str = typeof unitId === 'object' ? (unitId.id || unitId.modelId || '') : String(unitId);
  if (!str) return { id: '', base: '', kind: null };

  let base = null;
  if (typeof typeOf === 'function') {
    const t = typeOf(str);
    if (t) base = rules.typeAliases[t] ?? t;
  }
  if (!base) {
    const k = kindOf(rules, str);
    base = k ? k.base : 'room';
  }

  // 同基础类型中优先级最高的子类型（子类型必须先于通用
  let kind = null;
  for (const k of rules.kindList) {
    if (k.base !== base) continue;
    if (!k.match || k.match.test(str)) { kind = k; break; }
  }
  if (!kind) kind = { id: base, base, badge: '', selectable: true };
  return { id: str, base, kind };
}

// 几何推导：正交相邻 / 连通性 / 区块枚举 /

export function manhattan(rules, a, b) {
  const ga = rules.gridOf[a];
  const gb = rules.gridOf[b];
  if (!ga || !gb) return Infinity;
  return Math.abs(ga.col - gb.col) + Math.abs(ga.row - gb.row);
}

export function areOrthoAdjacent(rules, a, b) {
  return manhattan(rules, a, b) === 1;
}

export function orthoPairs(rules, slotList) {
  const pairs = [];
  for (let i = 0; i < slotList.length; i++) {
    for (let j = i + 1; j < slotList.length; j++) {
      if (areOrthoAdjacent(rules, slotList[i], slotList[j])) pairs.push([slotList[i], slotList[j]]);
    }
  }
  return pairs;
}

/* 全部屋单元是否四连通成一片 */
export function isConnected(rules, slotList) {
  if (slotList.length <= 1) return true;
  const set = new Set(slotList);
  const seen = new Set([slotList[0]]);
  const queue = [slotList[0]];
  while (queue.length) {
    const cur = queue.shift();
    for (const other of set) {
      if (seen.has(other)) continue;
      if (areOrthoAdjacent(rules, cur, other)) {
        seen.add(other);
        queue.push(other);
      }
    }
  }
  return seen.size === set.size;
}

/* 格位所处的外轮廓墙（行 0 = 北边界，列 0 = */
export function edgeWallsOf(rules, slot) {
  const g = rules.gridOf[slot];
  if (!g) return [];
  const walls = [];
  if (g.row === 0) walls.push('wall_north');
  if (g.row === rules.rows - 1) walls.push('wall_south');
  if (g.col === 0) walls.push('wall_west');
  if (g.col === rules.cols - 1) walls.push('wall_east');
  return walls;
}

export function enumerateBlocks(rules, bw, bh) {
  const blocks = [];
  for (let row = 0; row + bh <= rules.rows; row++) {
    for (let col = 0; col + bw <= rules.cols; col++) {
      const slotList = rules.slots
        .filter((s) => s.col >= col && s.col < col + bw && s.row >= row && s.row < row + bh)
        .map((s) => s.id);
      blocks.push({
        id: `${col},${row}`,
        col,
        row,
        cols: bw,
        rows: bh,
        slots: slotList,
        center: [
          ((col + (bw - 1) / 2) - (rules.cols - 1) / 2) * rules.cell,
          0,
          ((row + (bh - 1) / 2) - (rules.rows - 1) / 2) * rules.cell,
        ],
        sizeText: `${bw * rules.cell}×${bh * rules.cell}`,
      });
    }
  }
  // 区块中文方位：取区块中心的相对方位（3×3 的 2
  for (const b of blocks) {
    b.label = directionLabel(
      b.col + (b.cols - 1) / 2,
      b.row + (b.rows - 1) / 2,
      rules.cols,
      rules.rows,
    );
  }
  return blocks;
}

export function buildEdgeWallSegments(rules, yardSlots, gaps = []) {
  const gapSet = new Set(gaps);
  const segments = [];
  const offX = (rules.cols * rules.cell) / 2 - 0.15;
  const offZ = (rules.rows * rules.cell) / 2 - 0.15;
  const lenX = rules.cell - 0.2;
  const lenZ = rules.cell - 0.2;

  for (const slot of yardSlots) {
    const pos = rules.positions[slot];
    if (!pos) continue;
    for (const wall of edgeWallsOf(rules, slot)) {
      if (gapSet.has(wall)) continue;
      const isNS = wall === 'wall_north' || wall === 'wall_south';
      const p = isNS
        ? [pos[0], 0, wall === 'wall_north' ? -offZ : offZ]
        : [wall === 'wall_west' ? -offX : offX, 0, pos[2]];
      const s = isNS ? [lenX, 0.28] : [0.28, lenZ];
      segments.push({ p, s, wall, slot });
    }
  }
  return segments;
}

// 格局分析

function whenMatches(when, ctx) {
  if (!when) return true;
  const rc = ctx.roomSlots.length;
  if (when.roomCount != null && rc !== when.roomCount) return false;
  if (when.roomCountMin != null && rc < when.roomCountMin) return false;
  if (when.roomCountMax != null && rc > when.roomCountMax) return false;
  if (when.kindMin) {
    for (const [kind, min] of Object.entries(when.kindMin)) {
      if ((ctx.kindSlots[kind]?.length ?? 0) < min) return false;
    }
  }
  return true;
}

/* 由 slotBase 约束推导「格位 → 允许的基 */
export function slotAllowMap(rules) {
  const map = {};
  for (const c of rules.constraints ?? []) {
    if (c.type !== 'slotBase' || !c.slot) continue;
    const entry = (map[c.slot] = map[c.slot] ?? { allow: [], reason: c.reason ?? '' });
    if (!entry.allow.includes(c.base)) entry.allow.push(c.base);
  }
  return map;
}

export function analyzeLayout(rules, slotVals, options = {}) {
  const typeOf = options.typeOf;
  const bases = {};
  const kinds = {};
  const slotsOfKind = {};
  const roomSlots = [];
  const yardSlots = [];
  const emptySlots = [];

  for (const slot of rules.slotIds) {
    const raw = slotVals?.[slot];
    const id = typeof raw === 'object' && raw ? (raw.id ?? raw.modelId ?? '') : (raw ?? '');
    if (!id) {
      emptySlots.push(slot);
      continue;
    }
    const info = classifyUnit(rules, id, typeOf);
    bases[slot] = info.base;
    kinds[slot] = info.kind.id;
    (slotsOfKind[info.kind.id] = slotsOfKind[info.kind.id] || []).push(slot);
    if (info.base === 'yard') yardSlots.push(slot);
    else if (info.base === 'door') { /* 门单元不占格位 */ }
    else roomSlots.push(slot);
  }

  return {
    slotVals: slotVals ?? {},
    bases,
    kinds,
    kindSlots: slotsOfKind,
    roomSlots,
    yardSlots,
    emptySlots,
    roomCount: roomSlots.length,
    yardCount: yardSlots.length,
  };
}

/* 约束求值：返回 null 表示通过，否则返回失败文 */
function checkConstraint(rules, c, ctx) {
  if (!whenMatches(c.when, ctx)) return null;
  const kindOfCount = (kind) => (ctx.kindSlots[kind]?.length ?? 0);

  switch (c.type) {
    case 'roomCountRange': {
      const n = ctx.roomCount;
      const min = c.min ?? 0;
      const max = c.max ?? Infinity;
      if (n < min || n > max) return c.reason ?? `屋单元数量 ${n} 超出允许区间 [${min}, ${max}]`;
      return null;
    }
    case 'yardCountRange': {
      const n = ctx.yardCount;
      const min = c.min ?? 0;
      const max = c.max ?? Infinity;
      if (n < min || n > max) return c.reason ?? `院单元数量 ${n} 超出允许区间 [${min}, ${max}]`;
      return null;
    }
    case 'slotBase': {
      if (ctx.bases[c.slot] !== c.base) return c.reason ?? `格位 [${c.slot}] 必须为 ${c.base}`;
      return null;
    }
    case 'minAdjacentRoomPairs': {
      if (ctx.roomCount < 2) return null;
      const pairs = orthoPairs(rules, ctx.roomSlots).length;
      if (pairs < (c.value ?? 1)) return c.reason ?? '屋单元之间必须至少有一对正交相邻';
      return null;
    }
    case 'connectedRooms': {
      if (ctx.roomCount === 0) return null;
      if (!isConnected(rules, ctx.roomSlots)) return c.reason ?? '屋单元必须四连通成一片';
      return null;
    }
    case 'kindCount': {
      const n = kindOfCount(c.kind);
      if (c.min != null && n < c.min) return c.reason ?? `${c.kind} 数量不足`;
      if (c.max != null && n > c.max) return c.reason ?? `${c.kind} 数量过多`;
      return null;
    }
    case 'kindAdjacent': {
      const list = ctx.kindSlots[c.kind] ?? [];
      if (list.length < (c.minCount ?? 2)) return null;
      if (c.require === false) return null;
      if (orthoPairs(rules, list).length < 1) return c.reason ?? `${c.kind} 单元必须彼此相邻`;
      return null;
    }
    default:
      return null;
  }
}

function templateVars(rules, ctx, extra = {}) {
  const join = (list) => list.join('、');
  const vars = {
    series: rules.series,
    cols: rules.cols,
    rows: rules.rows,
    cell: rules.cell,
    plotSize: `${rules.cols * rules.cell}×${rules.rows * rules.cell}`,
    roomCount: ctx.roomCount,
    yardCount: ctx.yardCount,
    megatileCount: ctx.emptySlots.length,
    roomSlots: join(ctx.roomSlots),
    yardSlots: join(ctx.yardSlots),
    roomSlotsArrow: ctx.roomSlots.join('↔'),
    slots: join(rules.slotIds.filter((s) => ctx.bases[s] || ctx.emptySlots.includes(s))),
    slotCount: rules.slotIds.length,
  };
  // 子类型统计（room2 / room3 / yar
  // 绝不能写成 roomCount / yardCou
  const BASE_KIND_IDS = new Set(['room', 'yard', 'door']);
  for (const k of rules.kindList) {
    const list = ctx.kindSlots[k.id] ?? [];
    if (BASE_KIND_IDS.has(k.id)) {
      vars[`kind_${k.id}Count`] = list.length;
      vars[`kind_${k.id}Slots`] = join(list);
    } else {
      vars[`${k.id}Count`] = list.length;
      vars[`${k.id}Slots`] = join(list);
    }
  }
  return { ...vars, ...extra };
}

/* 合法格局说明文案：fullRoomMerge → */
function descFor(rules, ctx, plan) {
  if (plan.fullRoomMerge?.active && plan.fullRoomMerge.desc) return plan.fullRoomMerge.desc;
  const descs = rules.descs ?? {};
  for (const k of rules.kindList) {
    const key = `${ctx.roomCount}#${k.id}=${ctx.kindSlots[k.id]?.length ?? 0}`;
    if (descs[key]) return descs[key];
  }
  if (descs[String(ctx.roomCount)]) return descs[String(ctx.roomCount)];
  return descs.default ?? `合法格局（${ctx.roomCount} 屋 / ${ctx.yardCount} 院）。`;
}

// 合并规划

function planBlockMerges(rules, ctx, options) {
  const merges = [];
  const selections = options.mergeSelections ?? {};
  for (const rule of rules.merges ?? []) {
    if (!rule || rule.kind !== 'blockAllKind') continue;
    const bw = Math.max(1, Math.trunc(num(rule.block?.cols, 2)));
    const bh = Math.max(1, Math.trunc(num(rule.block?.rows, 2)));
    const matchBase = rule.match ?? 'yard';
    const max = rule.max == null ? 1 : Math.max(0, Math.trunc(num(rule.max, 1)));
    let taken = 0;
    for (const block of enumerateBlocks(rules, bw, bh)) {
      if (taken >= max) break;
      const all = block.slots.length === bw * bh
        && block.slots.every((s) => ctx.bases[s] && (matchBase === '*' || ctx.bases[s] === matchBase));
      if (!all) continue;
      taken++;
      const chosen = selections[rule.id] || rule.produce?.default || null;
      const unitName = chosen && typeof options.resolveUnitName === 'function'
        ? options.resolveUnitName(chosen)
        : null;
      const vars = templateVars(rules, ctx, {
        blockId: block.id,
        blockLabel: block.label,
        blockSlots: block.slots.join('、'),
        size: block.sizeText,
        unitId: chosen ?? '',
        unitName: unitName || chosen || '合并大单元',
      });
      merges.push({
        ruleId: rule.id,
        id: block.id,
        label: block.label,
        block,
        slots: block.slots,
        center: block.center,
        sizeText: block.sizeText,
        produceKind: rule.produce?.kind ?? 'merged',
        unitId: chosen,
        unitName: vars.unitName,
        log: fillTemplate(rule.log ?? '', vars),
        desc: fillTemplate(rule.desc ?? '', vars),
      });
    }
  }
  return merges;
}

function planFullRoomMerge(rules, ctx) {
  const fm = rules.fullRoomMerge;
  if (!fm) return null;
  const total = rules.slotIds.length;
  if (ctx.roomCount !== total || ctx.yardCount !== 0) return null;
  const seed = ctx.roomSlots.map((s) => ctx.slotVals[s]).join('|');
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const candidates = fm.candidates ?? [];
  const unitId = candidates.length ? candidates[h % candidates.length] : null;
  return {
    active: true,
    mode: fm.mode ?? 'replace',
    label: fm.label ?? '整片合并单元',
    sourceSlot: fm.sourceSlot ?? rules.slotIds[0],
    scale: num(fm.scale, 2),
    rotation: num(fm.rotation, 0),
    candidates,
    index: candidates.length ? h % candidates.length : 0,
    unitId,
    desc: fm.desc ?? '',
    log: fm.log ?? '',
  };
}

// 对外主入口

export function validateComposition(rules, slotVals, options = {}) {
  const ctx = analyzeLayout(rules, slotVals, options);

  for (const c of rules.constraints ?? []) {
    const reason = checkConstraint(rules, c, ctx);
    if (reason) {
      const vars = templateVars(rules, ctx, {
        value: c.value,
        min: c.min,
        max: c.max,
        kind: c.kind,
        kindName: rules.kinds?.[c.kind]?.label ?? c.kind,
        slot: c.slot,
        slotLabel: c.slot ? (rules.labelOf[c.slot] ?? c.slot) : '',
      });
      return {
        valid: false,
        reason: fillTemplate(reason, vars),
        topology: `${c.type}_invalid`,
        ctx,
      };
    }
  }
  return { valid: true, reason: null, topology: `${ctx.roomCount}_room_${ctx.yardCount}_yard`, ctx };
}

export function planComposition(rules, slotVals, options = {}) {
  const val = validateComposition(rules, slotVals, options);
  const ctx = val.ctx;
  const merges = val.valid ? planBlockMerges(rules, ctx, options) : [];
  let fullRoomMerge = val.valid ? planFullRoomMerge(rules, ctx) : null;
  if (fullRoomMerge) {
    const unitName = fullRoomMerge.unitId && typeof options.resolveUnitName === 'function'
      ? options.resolveUnitName(fullRoomMerge.unitId)
      : null;
    const fmVars = templateVars(rules, ctx, {
      unitId: fullRoomMerge.unitId ?? '',
      unitName: unitName || fullRoomMerge.unitId || '合并大单元',
      scale: fullRoomMerge.scale,
      sourceSlot: fullRoomMerge.sourceSlot,
    });
    fullRoomMerge = {
      ...fullRoomMerge,
      unitName: fmVars.unitName,
      desc: fillTemplate(fullRoomMerge.desc, fmVars),
      log: fillTemplate(fullRoomMerge.log, fmVars),
    };
  }

  const dropSlots = new Set();
  const extraUnits = [];
  for (const m of merges) {
    for (const s of m.slots) dropSlots.add(s);
    if (m.unitId) {
      extraUnits.push({
        id: m.unitId,
        slot: m.block.id,
        mergeId: m.ruleId,
        pos: m.center,
        rotY: 0,
        kind: m.produceKind,
        mergedSlots: m.slots,
      });
    }
  }

  const vars = templateVars(rules, ctx, {
    mergeDesc: merges.map((m) => m.desc).join(''),
    mergeCount: merges.length,
    mergedSlotCount: dropSlots.size,
  });
  const logs = [];
  for (const m of merges) if (m.log) logs.push(m.log);
  if (fullRoomMerge?.log) logs.push(fullRoomMerge.log);

  const desc = fillTemplate(descFor(rules, ctx, { fullRoomMerge }), vars);

  const mergeTag = merges.length ? `merged_${merges.map((m) => m.id.replace(',', '')).join('_')}` : 'regular';

  return {
    valid: val.valid,
    reason: val.reason,
    rules,
    slots: slotVals,
    slotValidity: { valid: val.valid, reason: val.reason },
    roomSlots: ctx.roomSlots,
    yardSlots: ctx.yardSlots,
    emptySlots: ctx.emptySlots,
    kindSlots: ctx.kindSlots,
    bases: ctx.bases,
    kinds: ctx.kinds,
    roomCount: ctx.roomCount,
    yardCount: ctx.yardCount,
    merges,
    dropSlots,
    extraUnits,
    fullRoomMerge,
    merged: !!fullRoomMerge?.active || merges.length > 0,
    topology: val.valid ? `${val.topology}_${mergeTag}` : val.topology,
    desc: val.valid ? desc : '',
    logs,
    vars,
  };
}

export function defaultSelection(rules, pools = {}) {
  const out = {};
  const rooms = pools.rooms ?? [];
  const yards = pools.yards ?? [];
  const preset = rules.defaults?.slots ?? {};
  const allowMap = slotAllowMap(rules);
  rules.slotIds.forEach((slot, i) => {
    if (preset[slot]) { out[slot] = preset[slot]; return; }
    const allow = allowMap[slot]?.allow;
    const wantYard = allow ? allow.includes('yard') && !allow.includes('room') : i % 2 === 1;
    const pool = wantYard ? (yards.length ? yards : rooms) : (rooms.length ? rooms : yards);
    out[slot] = pool.length ? pool[i % pool.length] : '';
  });
  return out;
}

/* 规则自检：结构性错误（缺格位、区块越界、引用不存在 */
export function verifyRules(rules, knownUnitIds = null) {
  const failures = [];
  if (!rules.series) failures.push('缺少 series 字段');
  if (!rules.slotIds.length) failures.push('未定义任何格位');
  if (rules.slotIds.length !== rules.cols * rules.rows) {
    failures.push(`格位数量 ${rules.slotIds.length} 与用地 ${rules.cols}×${rules.rows} 不匹配`);
  }
  const seen = new Set();
  for (const s of rules.slots) {
    if (seen.has(s.id)) failures.push(`格位 ID 重复: ${s.id}`);
    seen.add(s.id);
    if (s.col < 0 || s.col >= rules.cols || s.row < 0 || s.row >= rules.rows) {
      failures.push(`格位 ${s.id} 坐标越界 (${s.col},${s.row})`);
    }
  }
  for (const c of rules.constraints ?? []) {
    if (!c.type) failures.push(`约束缺少 type: ${JSON.stringify(c).slice(0, 60)}`);
    if (!c.reason) failures.push(`约束 ${c.type} 缺少 reason 文案`);
    if (c.type === 'slotBase' && !seen.has(c.slot)) {
      failures.push(`slotBase 约束引用了不存在的格位: ${c.slot}`);
    }
  }
  for (const m of rules.merges ?? []) {
    const bw = num(m.block?.cols, 2);
    const bh = num(m.block?.rows, 2);
    if (bw > rules.cols || bh > rules.rows) failures.push(`合并契约 ${m.id} 的区块 ${bw}×${bh} 超出用地范围`);
    if (!m.id) failures.push('合并契约缺少 id');
  }
  const fm = rules.fullRoomMerge;
  if (fm) {
    if (fm.mode === 'replace' && !(fm.candidates ?? []).length) failures.push('fullRoomMerge(replace) 未声明 candidates');
    if (fm.mode === 'scale' && !seen.has(fm.sourceSlot)) failures.push(`fullRoomMerge(scale) 的 sourceSlot ${fm.sourceSlot} 不存在`);
  }
  if (knownUnitIds) {
    const check = (id, where) => {
      if (id && !knownUnitIds.has(id)) failures.push(`${where} 引用了不存在的单元: ${id}`);
    };
    for (const [slot, id] of Object.entries(rules.defaults?.slots ?? {})) check(id, `defaults.slots[${slot}]`);
    check(rules.defaults?.door, 'defaults.door');
    check(rules.defaults?.merge, 'defaults.merge');
    for (const m of rules.merges ?? []) check(m.produce?.default, `merges[${m.id}].produce.default`);
    for (const id of rules.fullRoomMerge?.candidates ?? []) check(id, 'fullRoomMerge.candidates');
  }
  return { passed: failures.length === 0, failures };
}

export default {
  RULES_FILE_NAME,
  normalizeRules,
  classifyUnit,
  analyzeLayout,
  slotAllowMap,
  validateComposition,
  planComposition,
  defaultSelection,
  enumerateBlocks,
  buildEdgeWallSegments,
  edgeWallsOf,
  orthoPairs,
  isConnected,
  manhattan,
  areOrthoAdjacent,
  verifyRules,
  fillTemplate,
  defaultSlots,
};
