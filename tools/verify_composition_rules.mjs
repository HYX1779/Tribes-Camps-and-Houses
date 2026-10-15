import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  normalizeRules,
  verifyRules,
  planComposition,
  buildEdgeWallSegments,
  classifyUnit,
  slotAllowMap,
  enumerateBlocks,
} from '../composition_rules.mjs';

/* 与检视器一致：优先用清单类型，回退到命名规范 */
const classifyForPlan = (rules, id, typeOf) => classifyUnit(rules, id, typeOf);

import * as house3001 from '../house_3001/house3001_orientation.mjs';
import * as house2002 from '../house_2002/house2002_orientation.mjs';
import * as house2001 from '../house_2001/house2001_orientation.mjs';
import * as house1001 from '../house_1001/house1001_orientation.mjs';
import * as house0001 from '../house_0001/house0001_orientation.mjs';
import * as tent1001 from '../tent_1001/tent1001_orientation.mjs';
import * as tent1002 from '../tent_1002/tent1002_orientation.mjs';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SERIES = [
  'house_0001', 'house_0002', 'house_0003', 'house_0004',
  'house_1001', 'house_1002', 'house_1003', 'house_1004', 'house_1005',
  'house_2001', 'house_2002', 'house_3001', 'tent_1001', 'tent_1002',
];

const failures = [];
const notes = [];
let checks = 0;

function fail(msg) {
  failures.push(msg);
}

async function readManifestTypes(cat) {
  const file = path.join(DIR, cat, 'manifest.json');
  const j = JSON.parse(await fsp.readFile(file, 'utf8'));
  const map = new Map();
  for (const [id, u] of Object.entries(j.units ?? {})) map.set(id, u.type ?? '');
  for (const id of Object.keys(j.samples ?? {})) map.set(id, 'sample');
  return map;
}

// 重构前检视器内联的 2×2 合法性判定（作为回归基
function legacyViewerValidate2x2(slotVals, isRoom) {
  const slots = ['TL', 'TR', 'BL', 'BR'];
  const roomSlots = [];
  for (const s of slots) if (isRoom(slotVals[s])) roomSlots.push(s);
  if (roomSlots.length === 0) return { valid: false };
  if (roomSlots.length === 1) return { valid: true };
  if (roomSlots.length >= 3) return { valid: true };
  const coords = { TL: [0, 0], TR: [1, 0], BL: [0, 1], BR: [1, 1] };
  const [a, b] = roomSlots;
  const dist = Math.abs(coords[a][0] - coords[b][0]) + Math.abs(coords[a][1] - coords[b][1]);
  return { valid: dist === 1 };
}

const isYardByName = (id) => String(id ?? '').includes('_yard_') || String(id ?? '').startsWith('yard');

function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function* productSlots(rules, choices) {
  const ids = rules.slotIds;
  const n = ids.length;
  const idx = new Array(n).fill(0);
  while (true) {
    const out = {};
    for (let i = 0; i < n; i++) out[ids[i]] = choices[idx[i]];
    yield out;
    let i = n - 1;
    while (i >= 0 && ++idx[i] === choices.length) { idx[i] = 0; i--; }
    if (i < 0) return;
  }
}

async function main() {
  // 1. 规则结构 + 默认选配自检 --------
  const rulesByCat = new Map();
  const typesByCat = new Map();

  for (const cat of SERIES) {
    const file = path.join(DIR, cat, 'composition.rules.json');
    let raw;
    try {
      raw = JSON.parse(await fsp.readFile(file, 'utf8'));
    } catch (e) {
      fail(`${cat}: 组合规则文件缺失或不是合法 JSON (${e.message})`);
      continue;
    }
    const types = await readManifestTypes(cat);
    typesByCat.set(cat, types);
    const rules = normalizeRules(raw);
    rulesByCat.set(cat, rules);

    const known = new Set(types.keys());
    const res = verifyRules(rules, known);
    checks++;
    if (!res.passed) fail(`${cat}: 规则自检未通过 → ${res.failures.join('; ')}`);
    if (rules.series !== cat) fail(`${cat}: series 字段 (${rules.series}) 与文件夹名不一致`);

    // 默认选配必须直接是合法格局（工坊一切换系列就立于合
    const defaults = rules.defaults?.slots ?? {};
    const slotVals = {};
    for (const s of rules.slotIds) slotVals[s] = defaults[s] ?? '';
    const typeOf = (id) => types.get(id) ?? null;
    const plan = planComposition(rules, slotVals, { typeOf });
    checks++;
    if (!plan.valid) fail(`${cat}: 默认选配不合法 → ${plan.reason}`);
    // 文案模板变量回归：{roomCount}/{yar
    // 不能被同名的基础类型子类型统计（room / ya
    const descCountsOk = plan.desc.includes(`{roomCount}`)
      || (plan.desc.includes(`${plan.roomCount} 房`) || plan.desc.includes(`[${plan.roomCount}`) || !plan.desc.includes(' 房'));
    checks++;
    if (!descCountsOk) {
      fail(`${cat}: 格局说明的房数文案与统计不一致 (roomCount=${plan.roomCount}) → ${plan.desc}`);
    }
    if (plan.desc.includes('{')) fail(`${cat}: 格局说明存在未替换的模板变量 → ${plan.desc}`);
    if (plan.desc.includes('/ 院') && !plan.desc.includes(`${plan.yardCount} 院`)) {
      fail(`${cat}: 格局说明的院数文案与统计不一致 (yardCount=${plan.yardCount}) → ${plan.desc}`);
    }
    notes.push(`  ${cat.padEnd(11)} 用地 ${rules.cols}×${rules.rows} (${rules.cols * rules.cell}×${rules.rows * rules.cell}m) · 格位 ${rules.slotIds.length} · 默认格局 ${plan.valid ? plan.topology : '非法'} · 合并 ${plan.merges.length}${plan.fullRoomMerge ? ' + 整片合并' : ''}`);
  }

  // 2. 与旧内核逐例比对 --------
  const compare = (cat, layouts, legacyFn) => {
    const rules = rulesByCat.get(cat);
    const types = typesByCat.get(cat);
    const typeOf = (id) => types.get(id) ?? null;
    let n = 0;
    let mismatch = 0;
    let firstMismatch = null;
    for (const slotVals of layouts) {
      n++;
      const legacy = legacyFn(slotVals);
      const plan = planComposition(rules, slotVals, { typeOf });
      const legacyValid = !!legacy?.valid;
      if (legacyValid !== plan.valid) {
        mismatch++;
        if (!firstMismatch) {
          firstMismatch = { slotVals, legacyValid, planValid: plan.valid, reason: plan.reason };
        }
        continue;
      }
      if (legacyValid && typeof legacy.merged === 'boolean') {
        const engineMerged = !!plan.fullRoomMerge?.active;
        if (legacy.merged !== engineMerged) {
          mismatch++;
          if (!firstMismatch) {
            firstMismatch = { slotVals, legacyMerged: legacy.merged, engineMerged };
          }
        }
      }
      if (legacyValid && legacy.mergedQuadrant) {
        const engineMerged = plan.merges[0];
        const sameSlots = engineMerged
          && engineMerged.slots.length === legacy.mergedQuadrant.slots.length
          && legacy.mergedQuadrant.slots.every((s) => engineMerged.slots.includes(s));
        if (!sameSlots) {
          mismatch++;
          if (!firstMismatch) {
            firstMismatch = { slotVals, legacyQuad: legacy.mergedQuadrant.id, engineSlots: engineMerged?.slots };
          }
        }
      } else if (legacyValid && legacy.mergedQuadrant === null && plan.merges.length > 0) {
        mismatch++;
        if (!firstMismatch) firstMismatch = { slotVals, legacyQuad: null, engineSlots: plan.merges[0].slots };
      }
    }
    checks++;
    if (mismatch) {
      fail(`${cat}: ${mismatch}/${n} 例判定与旧内核不一致；首例 ${JSON.stringify(firstMismatch)}`);
    } else {
      notes.push(`  ${cat.padEnd(11)} 逐例一致  (${n} 例)`);
    }
  };

  const slotsOf = (cat) => {
    const rules = rulesByCat.get(cat);
    return rules ? rules.slotIds : ['TL', 'TR', 'BL', 'BR'];
  };
  const asLegacySlots = (rules, slotVals) => {
    const out = {};
    for (const s of rules.slotIds) out[s] = slotVals[s];
    return out;
  };

  // house_3001：穷举 [room_1, ro
  {
    const cat = 'house_3001';
    const rules = rulesByCat.get(cat);
    const slots = slotsOf(cat);
    const ys = (v) => house3001.isYardUnitId(v);
    const legacy = (sv) => house3001.validateHouse3001Layout(asLegacySlots(rules, sv));
    for (const roomPick of ['house_3001_room_1_main', 'house_3001_room_2_loft']) {
      const choices = [roomPick, 'house_3001_room_3_tower', 'house_3001_yard_1_garden'];
      compare(cat, productSlots(rules, choices), legacy);
    }
    const rand = makeRandom(20261008);
    const bigChoices = ['house_3001_room_1_main', 'house_3001_room_2_loft', 'house_3001_room_3_tower', 'house_3001_yard_1_garden', 'house_3001_yard_2_pond_garden'];
    const samples = [];
    for (let i = 0; i < 30000; i++) {
      const sv = {};
      for (const s of slots) sv[s] = bigChoices[Math.floor(rand() * bigChoices.length)];
      samples.push(sv);
    }
    compare(cat, samples, legacy);
  }

  // house_2001：穷举 [room_1, ro
  {
    const cat = 'house_2001';
    const rules = rulesByCat.get(cat);
    const slots = slotsOf(cat);
    const legacy = (sv) => house2001.validateHouse2001Layout(asLegacySlots(rules, sv));
    const choices = ['house_2001_room_1_main', 'house_2001_room_2_loft', 'house_2001_yard_1_pigsty'];
    compare(cat, productSlots(rules, choices), legacy);
  }

  // house_2002：穷举 [room_1, ro
  {
    const cat = 'house_2002';
    const rules = rulesByCat.get(cat);
    const slots = slotsOf(cat);
    const legacy = (sv) => house2002.validateHouse2002Layout(asLegacySlots(rules, sv));
    const choices = ['house_2002_room_1_main', 'house_2002_room_2_loft', 'house_2002_yard_1_woodrack'];
    compare(cat, productSlots(rules, choices), legacy);
  }

  // 其余 2×2 系列：穷举 [room, yard]
  for (const cat of SERIES) {
    const rules = rulesByCat.get(cat);
    if (!rules || rules.slotIds.length !== 4) continue;
    if (cat === 'house_2001' || cat === 'house_2002') continue;
    const types = typesByCat.get(cat);
    const roomId = [...types.entries()].find(([, t]) => t === 'room')?.[0];
    const yardId = [...types.entries()].find(([, t]) => t === 'yard')?.[0];
    if (!roomId || !yardId) { fail(`${cat}: 清单缺少 room/yard 单元，无法比对`); continue; }
    const legacy = (sv) => legacyViewerValidate2x2(sv, (id) => !isYardByName(id));
    compare(cat, productSlots(rules, [roomId, yardId]), legacy);
  }

  // tent / camp：整片合并（四屋合一）判定必
  for (const [cat, mod] of [['tent_1001', tent1001], ['tent_1002', tent1002], ['house_0001', house0001]]) {
    const rules = rulesByCat.get(cat);
    if (!rules) continue;
    const types = typesByCat.get(cat);
    const roomId = [...types.entries()].find(([, t]) => t === 'room')?.[0];
    const largeId = [...types.entries()].find(([, t]) => t === 'room_large')?.[0];
    const yardId = [...types.entries()].find(([, t]) => t === 'yard')?.[0];
    const choices = [roomId, yardId];
    if (largeId) choices.push(largeId);
    const legacyResolve = mod.resolveLayout || mod.resolveCampLayout;
    // 旧版判定 = 检视器内联 2×2 合法性 + 该系
    const legacy = (sv) => ({
      valid: legacyViewerValidate2x2(sv, (id) => !isYardByName(id)).valid,
      merged: !!legacyResolve(sv, { isYard: isYardByName })?.merged,
    });
    compare(cat, productSlots(rules, choices), legacy);

    // 四屋合一时的选型必须与旧内核一致（确定性哈希）
    if (largeId) {
      const fourRooms = {};
      for (const s of rules.slotIds) fourRooms[s] = roomId;
      const legacyLayout = legacyResolve(fourRooms, { isYard: isYardByName });
      const plan = planComposition(rules, fourRooms, { typeOf: (id) => types.get(id) ?? null });
      checks++;
      if (legacyLayout?.mergedLargeTent?.modelId !== plan.fullRoomMerge?.unitId) {
        fail(`${cat}: 四屋合一选型不一致 → 旧 ${legacyLayout?.mergedLargeTent?.modelId} / 新 ${plan.fullRoomMerge?.unitId}`);
      }
    }
  }

  // 3. 几何推导与旧内核一致 --------
  {
    const cat = 'house_3001';
    const rules = rulesByCat.get(cat);
    checks++;
    for (const s of rules.slotIds) {
      const a = rules.positions[s];
      const b = house3001.SLOT_POSITIONS[s];
      if (!b || a[0] !== b[0] || a[2] !== b[2]) {
        fail(`${cat}: 格位 ${s} 坐标推导不一致 → 新 ${JSON.stringify(a)} / 旧 ${JSON.stringify(b)}`);
      }
    }
    // 外围墙段
    const yardSets = [
      ['TL', 'TC', 'ML', 'C'],
      ['C', 'MR', 'BC', 'BR'],
      ['TL', 'TR', 'BL', 'BR'],
      rules.slotIds.filter((s) => s !== 'C'),
    ];
    for (const ys of yardSets) {
      const a = buildEdgeWallSegments(rules, ys).map((x) => `${x.wall}@${x.p[0]},${x.p[2]}`).sort();
      const b = house3001.buildYardWallSegments(ys).map((x) => `${x.wall}@${x.p[0]},${x.p[2]}`).sort();
      checks++;
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        fail(`house_3001: 外围墙段与旧内核不一致 (${ys.join(',')}) → 新 ${a.length} 段 / 旧 ${b.length} 段`);
      }
    }
  }
  for (const cat of ['house_1001', 'house_0001', 'tent_1001']) {
    const rules = rulesByCat.get(cat);
    const mod = cat === 'house_1001' ? house1001 : cat === 'house_0001' ? house0001 : tent1001;
    checks++;
    for (const s of rules.slotIds) {
      const a = rules.positions[s];
      const b = mod.SLOT_POSITIONS[s];
      if (!b || a[0] !== b[0] || a[2] !== b[2]) {
        fail(`${cat}: 格位 ${s} 坐标推导不一致 → 新 ${JSON.stringify(a)} / 旧 ${JSON.stringify(b)}`);
      }
    }
  }

  // 4. 检视器接入自检（下拉池 / 合并候选 / 随
  for (const cat of SERIES) {
    const rules = rulesByCat.get(cat);
    if (!rules) continue;
    const types = typesByCat.get(cat);
    const typeOf = (id) => types.get(id) ?? null;
    const units = [...types.keys()];
    const kindIdOf = (id) => planComposition(rules, {}).rules && null; // 占位，下方直接用引擎分类
    const classify = (id) => classifyForPlan(rules, id, typeOf);
    const rooms = units.filter((id) => classify(id).base === 'room' && types.get(id) === 'room');
    const mergeKinds = new Set((rules.merges ?? []).map((m) => m.produce?.kind).filter(Boolean));
    const yards = units.filter((id) => types.get(id) === 'yard' && !mergeKinds.has(classify(id).kind.id));
    const doors = units.filter((id) => types.get(id) === 'door');
    const allowMap = slotAllowMap(rules);

    // 4.1 每个格位都能选到单元（允许类型对应的池非空
    for (const slot of rules.slotIds) {
      const allow = allowMap[slot]?.allow;
      const canRoom = !allow || allow.includes('room');
      const canYard = !allow || allow.includes('yard');
      const poolSize = (canRoom ? rooms.length : 0) + (canYard ? yards.length : 0);
      checks++;
      if (poolSize === 0) fail(`${cat}: 格位 ${slot} 的可选单元池为空（允许类型 ${(allow || ['room', 'yard']).join('/')}）`);
    }

    // 4.2 合并大单元候选池与默认值
    for (const m of rules.merges ?? []) {
      if (!m.produce?.selectable) continue;
      const cands = units.filter((id) => classify(id).kind.id === m.produce.kind);
      checks++;
      if (!cands.length) fail(`${cat}: 合并契约 ${m.id} 的候选池为空 (kind=${m.produce.kind})`);
      if (m.produce.default && !cands.includes(m.produce.default)) {
        fail(`${cat}: 合并契约 ${m.id} 的默认单元 ${m.produce.default} 不在候选池内`);
      }
    }

    // 4.3 随机选配算法（与检视器 randomize
    const minRooms = Math.max(1, ...(rules.constraints ?? [])
      .filter((c) => c.type === 'roomCountRange' && c.min != null)
      .map((c) => c.min));
    const yardOnly = rules.slotIds.filter((s) => {
      const allow = allowMap[s]?.allow;
      return Array.isArray(allow) && allow.length === 1 && allow[0] === 'yard';
    });
    const freeSlots = rules.slotIds.filter((s) => !yardOnly.includes(s));
    const attemptRandom = () => {
      const nRooms = Math.min(freeSlots.length, Math.max(minRooms, 1 + Math.floor(Math.random() * freeSlots.length)));
      const shuffled = [...freeSlots].sort(() => Math.random() - 0.5);
      const roomSet = new Set(shuffled.slice(0, nRooms));
      const cand = {};
      for (const s of rules.slotIds) {
        if (yardOnly.includes(s)) cand[s] = yards[Math.floor(Math.random() * Math.max(1, yards.length))] || rooms[0];
        else if (roomSet.has(s) && rooms.length) cand[s] = rooms[Math.floor(Math.random() * rooms.length)];
        else cand[s] = yards[Math.floor(Math.random() * Math.max(1, yards.length))] || rooms[0];
      }
      return cand;
    };
    let exhausted = 0;
    let attemptTotal = 0;
    for (let run = 0; run < 120; run++) {
      let accepted = false;
      for (let attempt = 0; attempt < 200 && !accepted; attempt++) {
        attemptTotal++;
        if (planComposition(rules, attemptRandom(), { typeOf }).valid) accepted = true;
      }
      if (!accepted) exhausted++;
    }
    checks++;
    if (exhausted) fail(`${cat}: 随机选配 120 轮中有 ${exhausted} 轮 200 次重抽仍无合法格局`);
    else notes.push(`  ${cat.padEnd(11)} 随机选配 120 轮全部命中合法格局（平均 ${(attemptTotal / 120).toFixed(1)} 次重抽）`);

    // 4.4 4 格全屋（或更大用地全屋）必须触发 fu
    if (rules.fullRoomMerge) {
      const allRooms = {};
      for (const s of rules.slotIds) allRooms[s] = rooms[0];
      const p = planComposition(rules, allRooms, { typeOf });
      checks++;
      if (!p.fullRoomMerge?.active) fail(`${cat}: 整片全屋格局未触发 fullRoomMerge`);
      const ids = rules.fullRoomMerge.candidates ?? [];
      if (p.fullRoomMerge?.unitId && ids.length && !ids.includes(p.fullRoomMerge.unitId)) {
        fail(`${cat}: fullRoomMerge 选型 ${p.fullRoomMerge.unitId} 不在规则候选内`);
      }
    }
  }

  // 4.5 house_3001：2×2 象限四院合并
  {
    const cat = 'house_3001';
    const rules = rulesByCat.get(cat);
    const types = typesByCat.get(cat);
    const typeOf = (id) => types.get(id) ?? null;
    const mergeRule = (rules.merges ?? []).find((m) => m.produce?.selectable);
    const yard2 = [...types.keys()].find((id) => classifyForPlan(rules, id, typeOf).kind.id === 'yard2');
    const slots = {
      TL: 'house_3001_yard_1_pigsty', TC: 'house_3001_yard_1_garden',
      TR: 'house_3001_room_1_main', ML: 'house_3001_yard_1_poultry',
      C: 'house_3001_yard_1_wild', MR: 'house_3001_room_1_wing',
      BL: 'house_3001_room_1_kitchen', BC: 'house_3001_room_1_storage',
      BR: 'house_3001_room_2_loft',
    };
    const p = planComposition(rules, slots, {
      typeOf,
      mergeSelections: { [mergeRule.id]: yard2 },
      resolveUnitName: (id) => id,
    });
    checks++;
    if (!p.valid) fail(`house_3001: 西北象限四院合成格局被判非法 → ${p.reason}`);
    if (p.merges.length !== 1) fail(`house_3001: 四院合并应命中 1 处，实际 ${p.merges.length}`);
    if (p.dropSlots.size !== 4) fail(`house_3001: 合并应覆盖 4 格，实际 ${p.dropSlots.size}`);
    if (p.extraUnits[0]?.id !== yard2) fail(`house_3001: 合并大单元应为选配的 ${yard2}，实际 ${p.extraUnits[0]?.id}`);
    if (!p.merges[0]?.slots.includes('C')) fail('house_3001: 象限合并未包含中心格位 C');
    if (!p.desc.includes(yard2)) fail('house_3001: 格局说明未带上合并大单元名称');
    checks++;
    if (!p.desc.includes(`${p.roomCount} 房`) || !p.desc.includes(`${p.yardCount} 院`)) {
      fail(`house_3001: 西北象限格局说明的房/院数与统计不符 (${p.roomCount}房/${p.yardCount}院) → ${p.desc}`);
    }
    checks++;
    if (!p.merges[0]?.label.includes('西') || p.merges[0]?.label.includes('北西')) {
      fail(`house_3001: 区块中文方位标签不符惯例（应为"西北"）→ ${p.merges[0]?.label}`);
    }
    checks++;
    if (p.merges[0]?.label !== '西北') {
      fail(`house_3001: 西北象限合并区块标签应为"西北"，实际 "${p.merges[0]?.label}"`);
    }
  }

  // 5. 更大用地扩展性验证（4×4 = 32×32m
  {
    const bigRaw = {
      series: 'demo_4001',
      label: '演示用 4×4 大用地',
      family: 'generic',
      plot: { cols: 4, rows: 4, cell: 8 },
      // 不声明 slots，验证内核能自动推导 16 个格
      typeAliases: { room_large: 'room' },
      unitKinds: {
        room: { base: 'room', match: '(^|_)room_', priority: 10 },
        yard: { base: 'yard', match: '(^|_)yard_|^yard', priority: 10 },
      },
      constraints: [
        { type: 'roomCountRange', min: 4, reason: '至少 4 房' },
        { type: 'connectedRooms', reason: '屋单元必须四连通' },
      ],
      merges: [
        {
          id: 'yard_block_2x2',
          kind: 'blockAllKind',
          match: 'yard',
          block: { cols: 2, rows: 2 },
          max: 4,
          produce: { kind: 'yard', selectable: false, default: 'demo_yard_2' },
          desc: '（{blockLabel} [{blockSlots}] 合为 {size}m 大院）',
          log: '合院 {blockLabel} {size}',
        },
      ],
      descs: { default: '演示大用地：{roomCount} 房 / {yardCount} 院（{cols}×{rows} 格）' },
      defaults: {},
      hints: {},
    };
    const big = normalizeRules(bigRaw);
    checks++;
    if (big.slotIds.length !== 16) fail(`4×4 用地应推导出 16 个格位，实际 ${big.slotIds.length}`);
    checks++;
    const pos = big.positions[big.slotIds[0]];
    if (pos[0] !== -12 || pos[2] !== -12) fail(`4×4 用地格位坐标推导错误 → ${JSON.stringify(pos)}`);
    checks++;
    if (big.labelOf[big.slotIds[0]] !== '西北' || big.labelOf[big.slotIds[15]] !== '东南') {
      fail(`4×4 用地方位标签推导错误 → ${big.labelOf[big.slotIds[0]]}/${big.labelOf[big.slotIds[15]]}`);
    }
    // 2×2 区块合并：9 个非重叠区块应各自独立
    checks++;
    if (enumerateBlocks(big, 2, 2).length !== 9) {
      fail(`4×4 用地的 2×2 区块应为 9 个，实际 ${enumerateBlocks(big, 2, 2).length}`);
    }
    // 外轮廓墙段：16 格全为院子时，最外圈共 16 段
    checks++;
    const segs = buildEdgeWallSegments(big, big.slotIds).filter((s) => {
      const p = s.p;
      return Math.abs(p[0]) > 15.5 || Math.abs(p[2]) > 15.5;
    });
    if (segs.length !== 16) fail(`4×4 用地最外圈墙段应为 16 段，实际 ${segs.length}`);

    // 典型合法格局：中心 2×2 为院落（命中 1 处合
    const slotVals = {};
    const centerSlots = ['R1C1', 'R1C2', 'R2C1', 'R2C2'];
    for (const s of big.slotIds) slotVals[s] = centerSlots.includes(s) ? 'demo_yard_1' : 'demo_room_1';
    const p = planComposition(big, slotVals, { typeOf: () => null, resolveUnitName: (id) => id });
    checks++;
    if (!p.valid) fail(`4×4 演示格局应合法 → ${p.reason}`);
    checks++;
    if (p.merges.length !== 1 || p.dropSlots.size !== 4) {
      fail(`4×4 中心 2×2 合院应命中 1 处/覆盖 4 格，实际 ${p.merges.length}/${p.dropSlots.size}`);
    }
    checks++;
    if (p.merges[0]?.label !== '正中') fail(`4×4 中心区块标签应为"正中"，实际 "${p.merges[0]?.label}"`);
    checks++;
    if (p.roomCount !== 12 || !p.desc.includes('12 房')) fail(`4×4 房数统计/文案错误 → ${p.desc}`);
    notes.push('  demo_4001   4×4 (32×32m) 大用地：格位/坐标/方位/合院/外围墙段全部由数据推导 ');
  }

  // 汇总 --------
  console.log('组合规则解耦自检');
  console.log('='.repeat(70));
  for (const n of notes) console.log(n);
  console.log('-'.repeat(70));
  console.log(`共 ${checks} 项检查，失败 ${failures.length} 项`);
  if (failures.length) {
    for (const f of failures) console.log(`   ${f}`);
    process.exit(1);
  }
  console.log(' 全部通过：各系列组合条件已解耦到系列文件夹，通用内核与旧专属内核判定逐例一致。');
}

await main();
