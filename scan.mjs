// 模型文件扫描与分组（服务端）
import { promises as fsp } from 'node:fs';
import { existsSync } from 'node:fs';
import path from 'node:path';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const MAX_FILES = 8000;

/* 各模型系列自行维护的组合规则文件名（解耦在系列文件 */
export const COMPOSITION_RULES_FILE = 'composition.rules.json';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* 智能解析扫描根目录（仅项目工程内） */
export function resolveRoots(cfg, scriptDir) {
  return (cfg.roots ?? [{ id: 'models', path: '.', label: '模型素材库' }]).map((r, i) => {
    const abs = path.resolve(scriptDir, r.path);
    return {
      id: r.id || `root_${i}`,
      label: r.label || r.path,
      abs,
      optional: !!r.optional,
    };
  });
}

/* 命名规则编译 */
export function compileRules(cfg) {
  const mk = (list) => (list?.length
    ? new RegExp(`^(?:${list.map(esc).join('|')})(?:[_\\-\\s.:]+|$)`, 'i')
    : null);
  return {
    iface: mk(cfg.interfacePrefixes),
    state: mk(cfg.statePrefixes),
    detach: mk(cfg.detachablePrefixes),
    stateWords: new Set((cfg.stateWords ?? []).map((s) => s.toLowerCase())),
    formatDirs: new Set((cfg.formatDirs ?? []).map((s) => s.toLowerCase())),
    exts: new Set((cfg.modelExts ?? []).map((s) => s.toLowerCase())),
    excludeDirs: new Set(cfg.excludeDirs ?? []),
    excludePaths: (cfg.excludePaths ?? []).map((p) => p.replace(/\\/g, '/').replace(/\/$/, '')),
  };
}

/* 节点名/extras → 接口类别 */
export function classifyNode(name, extras, rules) {
  if (extras && typeof extras === 'object') {
    if (extras.interface || extras.socket) return 'interface';
    if (extras.state) return 'state';
    if (extras.detachable) return 'detachable';
  }
  if (!name) return null;
  if (rules.state?.test(name)) return 'state';
  if (rules.detach?.test(name)) return 'detachable';
  if (rules.iface?.test(name)) return 'interface';
  return null;
}

async function walk(absDir, relDir, ctx) {
  let entries;
  try {
    entries = await fsp.readdir(absDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (ctx.files.length >= MAX_FILES) return;
    const rel = relDir ? `${relDir}/${e.name}` : e.name;
    const abs = path.join(absDir, e.name);
    if (e.isDirectory()) {
      if (ctx.rules.excludeDirs.has(e.name)) continue;
      if (ctx.rules.excludePaths.includes(rel)) continue;
      await walk(abs, rel, ctx);
    } else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase();
      if (ctx.rules.exts.has(ext)) ctx.files.push({ abs, rel, ext });
      else if (e.name === 'manifest.json') ctx.manifests.add(relDir);
      else if (e.name === COMPOSITION_RULES_FILE) ctx.rulesFiles.add(relDir);
      else if (/^readme\.md$/i.test(e.name)) ctx.readmes.set(relDir, rel);
    }
  }
}

async function readGltfJson(abs, ext) {
  if (ext === '.gltf') return JSON.parse(await fsp.readFile(abs, 'utf8'));
  const fh = await fsp.open(abs, 'r');
  try {
    const head = Buffer.alloc(20);
    await fh.read(head, 0, 20, 0);
    if (head.readUInt32LE(0) !== GLB_MAGIC) throw new Error('不是有效的 GLB 文件');
    const len = head.readUInt32LE(12);
    if (head.readUInt32LE(16) !== CHUNK_JSON) throw new Error('GLB 缺少 JSON 块');
    const buf = Buffer.alloc(len);
    await fh.read(buf, 0, len, 20);
    return JSON.parse(buf.toString('utf8'));
  } finally {
    await fh.close();
  }
}

function summarizeGltf(j, rules) {
  const nodes = j.nodes ?? [];
  const meshes = j.meshes ?? [];
  const acc = j.accessors ?? [];
  const meshTris = meshes.map((m) => (m.primitives ?? []).reduce((s, p) => {
    if ((p.mode ?? 4) !== 4) return s;
    const a = p.indices != null ? acc[p.indices] : acc[p.attributes?.POSITION];
    return s + Math.floor((a?.count ?? 0) / 3);
  }, 0));
  let triangles = 0;
  const seen = new Set();
  const visit = (i) => {
    const n = nodes[i];
    if (!n || seen.has(i)) return;
    seen.add(i);
    if (n.mesh != null) triangles += meshTris[n.mesh] ?? 0;
    (n.children ?? []).forEach(visit);
  };
  const scene = j.scenes?.[j.scene ?? 0];
  (scene?.nodes ?? nodes.map((_, i) => i)).forEach(visit);

  const counts = { interface: 0, state: 0, detachable: 0, empty: 0 };
  const names = [];
  const interfaces = [];
  for (const n of nodes) {
    if (!n.name) continue;
    names.push(n.name);
    const kind = classifyNode(n.name, n.extras, rules);
    if (kind) {
      counts[kind]++;
      interfaces.push({
        name: n.name,
        type: kind,
        translation: n.translation || [0, 0, 0],
        rotation: n.rotation || [0, 0, 0, 1],
        scale: n.scale || [1, 1, 1],
        hasMesh: n.mesh != null,
      });
    } else if (n.mesh == null && !(n.children?.length) && n.camera == null && !n.extensions) {
      counts.empty++;
      interfaces.push({
        name: n.name,
        type: 'empty',
        translation: n.translation || [0, 0, 0],
        rotation: n.rotation || [0, 0, 0, 1],
        scale: n.scale || [1, 1, 1],
        hasMesh: false,
      });
    }
  }
  const morph = new Set();
  meshes.forEach((m) => (m.extras?.targetNames ?? []).forEach((t) => morph.add(t)));
  return {
    generator: j.asset?.generator ?? '',
    nodes: nodes.length,
    meshes: meshes.length,
    materials: (j.materials ?? []).map((m, i) => m.name || `材质${i}`),
    animations: (j.animations ?? []).map((a, i) => a.name || `动画${i}`),
    variants: (j.extensions?.KHR_materials_variants?.variants ?? []).map((v, i) => v.name || `变体${i}`),
    morphTargets: [...morph],
    extensions: j.extensionsUsed ?? [],
    triangles,
    counts,
    interfaces,
    names,
  };
}

/* 拆出“基名 + 状态后缀” */
function splitState(name, rules) {
  const at = name.lastIndexOf('@');
  const us = name.lastIndexOf('__');
  if (at > 0 && at > us) return { base: name.slice(0, at), state: name.slice(at + 1) };
  if (us > 0) return { base: name.slice(0, us), state: name.slice(us + 2) };
  if (rules.stateWords.has(name.toLowerCase())) return { base: '', state: name };
  return { base: name, state: '' };
}

function packDirOf(relDir, rules) {
  const parts = relDir ? relDir.split('/') : [];
  if (parts.length && rules.formatDirs.has(parts[parts.length - 1].toLowerCase())) parts.pop();
  return parts.join('/');
}

function parentDir(rel) {
  const i = rel.lastIndexOf('/');
  return i < 0 ? '' : rel.slice(0, i);
}

/* 读取套件 manifest */
async function loadManifest(rootAbs, dir) {
  const file = path.join(rootAbs, dir, 'manifest.json');
  let j;
  try {
    j = JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch {
    return null;
  }
  const items = new Map();
  for (const key of ['units', 'samples', 'models', 'items', 'assets']) {
    const v = j[key];
    if (!v || typeof v !== 'object') continue;
    const list = Array.isArray(v) ? v : Object.entries(v).map(([id, it]) => ({ id, ...it }));
    for (const it of list) {
      if (!it || typeof it !== 'object' || !it.id) continue;
      items.set(String(it.id), {
        name: it.nameZh ?? it.name ?? it.label ?? '',
        desc: it.desc ?? it.description ?? '',
        type: it.type ?? it.category ?? (key === 'samples' ? 'sample' : ''),
        slots: it.slots ?? null,
        yard2Id: it.yard2Id ?? null,
        door: it.door ?? null,
        stats: it.stats ?? null,
      });
    }
  }
  return {
    rel: dir ? `${dir}/manifest.json` : 'manifest.json',
    name: j.meta?.name ?? j.name ?? '',
    items,
  };
}

/* 读取系列自带的组合规则文件（各系列文件夹内的 co */
async function loadCompositionRules(rootAbs, dir) {
  const file = path.join(rootAbs, dir, COMPOSITION_RULES_FILE);
  try {
    const data = JSON.parse(await fsp.readFile(file, 'utf8'));
    return {
      rel: dir ? `${dir}/${COMPOSITION_RULES_FILE}` : COMPOSITION_RULES_FILE,
      series: data.series || dir.split('/').pop() || '',
      data,
    };
  } catch {
    return null;
  }
}

/* 扫描全部根目录 */
export async function scanModels(roots, rules) {
  const t0 = Date.now();
  const outRoots = [];
  const packs = new Map();
  const groups = new Map();
  let fileCount = 0;

  for (const root of roots) {
    const ctx = { rules, files: [], manifests: new Set(), rulesFiles: new Set(), readmes: new Map() };
    let missing = false;
    try {
      const st = await fsp.stat(root.abs);
      if (!st.isDirectory()) missing = true;
    } catch {
      missing = true;
    }
    outRoots.push({ id: root.id, label: root.label, path: root.abs, missing });
    if (missing) continue;
    await walk(root.abs, '', ctx);
    fileCount += ctx.files.length;

    const manifestCache = new Map();
    const manifestFor = async (pack) => {
      let dir = pack;
      for (let i = 0; i < 3; i++) {
        if (ctx.manifests.has(dir)) {
          if (!manifestCache.has(dir)) manifestCache.set(dir, await loadManifest(root.abs, dir));
          const m = manifestCache.get(dir);
          if (m) return m;
        }
        if (!dir) break;
        dir = parentDir(dir);
      }
      return null;
    };
    const readmeFor = (pack) => {
      let dir = pack;
      for (let i = 0; i < 3; i++) {
        if (ctx.readmes.has(dir)) return ctx.readmes.get(dir);
        if (!dir) break;
        dir = parentDir(dir);
      }
      return null;
    };

    // 系列组合规则：从资产包目录向上回溯（house_3
    const compositionCache = new Map();
    const compositionFor = async (pack) => {
      let dir = pack;
      for (let i = 0; i < 3; i++) {
        if (ctx.rulesFiles.has(dir)) {
          if (!compositionCache.has(dir)) compositionCache.set(dir, await loadCompositionRules(root.abs, dir));
          const r = compositionCache.get(dir);
          if (r) return r;
        }
        if (!dir) break;
        dir = parentDir(dir);
      }
      return null;
    };

    for (const f of ctx.files) {
      const relDir = parentDir(f.rel);
      const pack = packDirOf(relDir, rules);
      const fileName = path.basename(f.rel, path.extname(f.rel));
      const { base, state } = splitState(fileName, rules);
      const dirName = pack.split('/').pop() || root.label;
      const baseKey = base || `[${dirName}]`;
      const packKey = `${root.id}:${pack}`;
      const groupKey = `${packKey}/${baseKey}`;

      let st;
      try {
        st = await fsp.stat(f.abs);
      } catch {
        continue;
      }
      let summary = null;
      let error = null;
      try {
        if (f.ext === '.glb' || f.ext === '.gltf') summary = summarizeGltf(await readGltfJson(f.abs, f.ext), rules);
      } catch (e) {
        error = String(e?.message ?? e);
      }

      if (!packs.has(packKey)) {
        const manifest = await manifestFor(pack);
        const composition = await compositionFor(pack);
        packs.set(packKey, {
          key: packKey,
          rootId: root.id,
          rootLabel: root.label,
          dir: pack,
          category: pack.split('/')[0] || '',
          label: manifest?.name || pack || '(根目录)',
          manifest: manifest?.rel ?? null,
          readme: readmeFor(pack),
          // 系列自带的组合规则（格位数 / 合法性约束 / 合
          composition: composition
            ? { rel: composition.rel, series: composition.series, data: composition.data }
            : null,
          groupKeys: [],
          _manifest: manifest,
        });
      }
      const packRec = packs.get(packKey);
      if (!groups.has(groupKey)) {
        const meta = packRec._manifest?.items.get(base) ?? null;
        groups.set(groupKey, {
          key: groupKey,
          rootId: root.id,
          pack: packKey,
          base: baseKey,
          name: meta?.name || '',
          desc: meta?.desc || '',
          type: meta?.type || '',
          composition: meta?.slots ? { slots: meta.slots, door: meta.door, doors: meta.doors, yard2Id: meta.yard2Id } : null,
          variants: [],
          refs: [],
        });
        packRec.groupKeys.push(groupKey);
      }
      const g = groups.get(groupKey);
      let v = g.variants.find((x) => x.state === state);
      if (!v) {
        v = { state, files: [] };
        g.variants.push(v);
      }
      v.files.push({
        ext: f.ext.slice(1),
        rel: f.rel,
        size: st.size,
        mtime: st.mtimeMs,
        summary,
        error,
      });
    }

    // 过程化模型直引：当磁盘静态 GLB 归档后，直接从
    for (const dir of ctx.manifests) {
      const pack = dir;
      const packKey = `${root.id}:${pack}`;
      if (!packs.has(packKey)) {
        const manifest = await manifestFor(pack);
        const composition = await compositionFor(pack);
        packs.set(packKey, {
          key: packKey,
          rootId: root.id,
          rootLabel: root.label,
          dir: pack,
          category: pack.split('/')[0] || '',
          label: manifest?.name || pack || '(根目录)',
          manifest: manifest?.rel ?? null,
          readme: readmeFor(pack),
          composition: composition
            ? { rel: composition.rel, series: composition.series, data: composition.data }
            : null,
          groupKeys: [],
          _manifest: manifest,
        });
      }
      const packRec = packs.get(packKey);
      if (packRec._manifest?.items) {
        for (const [id, meta] of packRec._manifest.items.entries()) {
          const groupKey = `${packKey}/${id}`;
          if (!groups.has(groupKey)) {
            const tris = meta.stats?.triangles ?? 0;
            const verts = meta.stats?.vertices ?? 0;
            groups.set(groupKey, {
              key: groupKey,
              rootId: root.id,
              pack: packKey,
              base: id,
              name: meta.name || id,
              desc: meta.desc || '',
              type: meta.type || '',
              composition: meta.slots ? { slots: meta.slots, door: meta.door, doors: meta.doors, yard2Id: meta.yard2Id } : null,
              variants: [{
                state: '',
                files: [{
                  ext: 'glb',
                  rel: `${pack}/models/glb/${id}.glb`,
                  size: 0,
                  mtime: Date.now(),
                  summary: {
                    triangles: tris,
                    counts: { interface: 0 },
                    interfaces: [],
                    materials: ['Low Poly PBR'],
                  },
                  error: null,
                }],
              }],
              refs: [],
              badges: {
                variants: 1,
                interfaces: 0,
                animations: 0,
                materialVariants: 0,
                stateNodes: 0,
                triangles: tris,
                refs: 0,
              },
            });
            packRec.groupKeys.push(groupKey);
          }
        }
      }
    }
  }

  // 组合引用：manifest 拓扑插槽 + 节点名匹
  for (const pack of packs.values()) {
    const bases = new Map(pack.groupKeys.map((k) => [groups.get(k).base, k]));
    for (const k of pack.groupKeys) {
      const g = groups.get(k);
      const refs = new Set();
      if (g.composition?.slots) {
        for (const unitId of Object.values(g.composition.slots)) {
          const rk = bases.get(unitId);
          if (rk && rk !== k) refs.add(rk);
        }
      }
      if (g.composition?.yard2Id) {
        const rk = bases.get(g.composition.yard2Id);
        if (rk && rk !== k) refs.add(rk);
      }
      if (g.composition?.door) {
        const doorId = typeof g.composition.door === 'string' ? g.composition.door : g.composition.door.modelId;
        const rk = bases.get(doorId);
        if (rk && rk !== k) refs.add(rk);
      }
      if (g.composition?.doors) {
        for (const doorVal of Object.values(g.composition.doors)) {
          const doorId = typeof doorVal === 'string' ? doorVal : doorVal?.modelId;
          const rk = bases.get(doorId);
          if (rk && rk !== k) refs.add(rk);
        }
      }
      for (const v of g.variants) {
        for (const f of v.files) {
          for (const n of f.summary?.names ?? []) {
            for (const [baseName, rk] of bases.entries()) {
              if (rk !== k && (n === baseName || n.includes(baseName))) {
                refs.add(rk);
              }
            }
          }
        }
      }
      g.refs = [...refs];
    }
  }

  const groupList = [];
  for (const g of groups.values()) {
    g.variants.sort((a, b) => (a.state === '' ? -1 : b.state === '' ? 1 : a.state.localeCompare(b.state)));
    let ifaces = 0;
    let anims = 0;
    let tris = 0;
    let matVariants = 0;
    let stateNodes = 0;
    const allInterfaces = new Map();
    for (const v of g.variants) {
      for (const f of v.files) {
        const s = f.summary;
        if (!s) continue;
        ifaces = Math.max(ifaces, (s.counts?.interface ?? 0) + (s.counts?.detachable ?? 0) + (s.counts?.empty ?? 0));
        anims = Math.max(anims, s.animations?.length ?? 0);
        matVariants = Math.max(matVariants, s.variants?.length ?? 0);
        stateNodes = Math.max(stateNodes, s.counts?.state ?? 0);
        tris = Math.max(tris, s.triangles ?? 0);
        if (s.interfaces) {
          for (const it of s.interfaces) {
            if (!allInterfaces.has(it.name)) allInterfaces.set(it.name, it);
          }
        }
        delete s.names;
      }
    }
    g.interfaces = [...allInterfaces.values()];
    g.badges = {
      variants: g.variants.length,
      interfaces: ifaces,
      animations: anims,
      materialVariants: matVariants,
      stateNodes,
      triangles: tris,
      refs: g.refs.length,
    };
    groupList.push(g);
  }
  const packList = [...packs.values()].map(({ _manifest, ...p }) => p);
  packList.sort((a, b) => a.key.localeCompare(b.key));
  return {
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - t0,
    fileCount,
    roots: outRoots,
    packs: packList,
    groups: groupList,
  };
}
