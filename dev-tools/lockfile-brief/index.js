// SPDX-License-Identifier: Apache-2.0
import { parseDocument } from 'yaml';
import { isDeepStrictEqual } from 'node:util';

const plain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const sorted = (items) => [...items].sort();
const packageName = /^(?:@[a-z0-9._~-]+\/)?[a-z0-9][a-z0-9._~-]*$/i;
const versionNumber = /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?(?:\+[A-Za-z0-9.-]+)?$/;
const nameOkay = (s) => typeof s === 'string' && s.length <= 214 && packageName.test(s);
const version = (s) => typeof s === 'string' && s.length <= 120 && versionNumber.test(s) ? s : null;
const visiblePath = (p) => /^(?:node_modules\/(?:@[a-z0-9._~-]+\/)?[a-z0-9][a-z0-9._~-]*\/)*node_modules\/(?:@[a-z0-9._~-]+\/)?[a-z0-9][a-z0-9._~-]*$/i.test(p);
const codeError = (message) => new TypeError(message);

function depMap(source, keys) {
  const out = new Map();
  for (const field of keys) {
    if (!plain(source[field])) continue;
    for (const [name, spec] of Object.entries(source[field])) {
      if (!nameOkay(name)) continue;
      out.set(name, {field, spec});
    }
  }
  return out;
}
const rootFields = ['devDependencies', 'dependencies', 'optionalDependencies'];
const edgeFields = ['dependencies', 'optionalDependencies'];

function npmFind(nodes, start, name) {
  for (let current = start;;) {
    const lookup = current ? current + '/node_modules/' + name : 'node_modules/' + name;
    if (nodes.has(lookup)) return lookup;
    if (!current) return null;
    const cut = current.lastIndexOf('/node_modules/');
    current = cut < 0 ? '' : current.slice(0, cut);
  }
}

function npmModel(data) {
  if (![2, 3].includes(data.lockfileVersion) || !plain(data.packages) || !plain(data.packages[''])) {
    throw codeError('Expected npm package-lock version 2 or 3 with a root packages entry.');
  }
  const nodes = new Map();
  let omitted = 0;
  for (const [path, row] of Object.entries(data.packages)) {
    if (!path) continue;
    if (!plain(row) || !visiblePath(path)) { omitted++; continue; }
    const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    nodes.set(path, {
      id: path, name, version: version(row.version), rawVersion: row.version,
      resolved: row.resolved, integrity: row.integrity, link: row.link === true,
      declarations: depMap(row, edgeFields), peers: Object.keys(row.peerDependencies ?? {}).length > 0,
    });
  }
  const root = depMap(data.packages[''], rootFields);
  return {family: 'npm', nodes, root, omitted, graphLimited: omitted > 0,
    resolve(start, name) { return npmFind(nodes, start, name); }};
}

function pnpmId(raw) {
  if (typeof raw !== 'string') return null;
  const split = raw.lastIndexOf('@');
  if (split <= 0) return null;
  const name = raw.slice(0, split);
  const v = version(raw.slice(split + 1));
  return nameOkay(name) && v ? {name, version: v} : null;
}

function pnpmModel(data) {
  if (![9, '9', '9.0'].includes(data.lockfileVersion) || !plain(data.importers) ||
      !plain(data.importers['.']) || (data.snapshots !== undefined && !plain(data.snapshots))) {
    throw codeError('Expected pnpm lockfile version 9 with a root importer.');
  }
  const nodes = new Map();
  let omitted = 0;
  for (const [id, row] of Object.entries(data.snapshots ?? {})) {
    const parsed = pnpmId(id);
    if (!parsed || !plain(row)) { omitted++; continue; }
    const meta = plain(data.packages?.[id]) ? data.packages[id] : {};
    const resolution = plain(meta.resolution) ? meta.resolution : {};
    nodes.set(id, {
      id, name: parsed.name, version: parsed.version, rawVersion: parsed.version,
      resolved: resolution.tarball, integrity: resolution.integrity, link: false,
      declarations: depMap(row, edgeFields), peers: Object.keys(meta.peerDependencies ?? {}).length > 0,
    });
  }
  const root = depMap(data.importers['.'], rootFields);
  const graphLimited = Object.keys(data.importers).length !== 1;
  return {family: 'pnpm', nodes, root, omitted, graphLimited,
    resolve(start, name, entry) {
      const ref = start ? entry?.spec : entry?.spec?.version;
      if (!version(ref)) return null;
      const id = name + '@' + ref;
      return nodes.has(id) ? id : null;
    }};
}

function parseLockfile(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 8 * 1024 * 1024) {
    throw codeError('Lockfile must be text, at most 8 MiB.');
  }
  const input = source.replace(/^\uFEFF/, '');
  if (input.trimStart().startsWith('{')) {
    let data;
    try { data = JSON.parse(input); } catch { throw codeError('Invalid npm lockfile JSON.'); }
    if (!plain(data)) throw codeError('Expected an npm lockfile object.');
    return npmModel(data);
  }
  let data;
  try {
    const doc = parseDocument(input, {strict: true, uniqueKeys: true, merge: false, schema: 'core'});
    if (doc.errors.length || doc.warnings.length) throw new Error();
    data = doc.toJS({maxAliasCount: 20});
  } catch { throw codeError('Invalid or unsupported pnpm lockfile YAML.'); }
  if (!plain(data)) throw codeError('Expected a pnpm lockfile object.');
  return pnpmModel(data);
}

function trace(model, targets) {
  const direct = new Set(), reachable = new Set();
  const queue = [];
  let limited = model.graphLimited || model.omitted > 0;
  for (const name of targets) {
    if (!model.root.has(name)) continue;
    const id = model.resolve('', name, model.root.get(name));
    if (id) { direct.add(id); queue.push(id); } else limited = true;
  }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = model.nodes.get(id);
    if (node.link || node.peers) { limited = true; continue; }
    for (const [name, declaration] of node.declarations) {
      const child = model.resolve(id, name, declaration);
      if (!child || model.nodes.get(child).link || model.nodes.get(child).peers) limited = true;
      else if (!reachable.has(child)) queue.push(child);
    }
  }
  return {direct, reachable, limited};
}

function safeNode(row) {
  return row ? {version: row.version} : null;
}
function safeLabel(name) {
  if (!nameOkay(name)) throw codeError('Requested selections must be npm package names.');
  return name;
}

function compareLockfiles(before, after, {requested = []} = {}) {
  if (before.family !== after.family) throw codeError('Compare two lockfiles from the same package manager.');
  if (!Array.isArray(requested)) throw codeError('Requested selections must be an array.');
  const targets = new Set(requested.map(safeLabel));
  const older = trace(before, targets);
  const newer = trace(after, targets);
  const rootChanges = [];
  const view = (entry) => before.family === 'pnpm' ? entry?.spec?.specifier : entry?.spec;
  for (const name of sorted(new Set([...before.root.keys(), ...after.root.keys()]))) {
    const a = before.root.get(name), b = after.root.get(name);
    const specChanged = !isDeepStrictEqual(view(a), view(b));
    if (a?.field === b?.field && !specChanged) continue;
    rootChanges.push({name, requested: targets.has(name), beforeSection: a?.field ?? null,
      afterSection: b?.field ?? null, specChanged});
  }
  const changes = [];
  for (const id of sorted(new Set([...before.nodes.keys(), ...after.nodes.keys()]))) {
    const a = before.nodes.get(id), b = after.nodes.get(id);
    let fields = [];
    if (a && b) {
      if (!isDeepStrictEqual(a.rawVersion, b.rawVersion)) fields.push('version');
      for (const field of ['resolved', 'integrity', 'link', 'peers', 'declarations']) {
        if (!isDeepStrictEqual(a[field], b[field])) fields.push(field);
      }
      if (!fields.length) continue;
    }
    const row = b ?? a;
    const requestedDirect = older.direct.has(id) || newer.direct.has(id);
    const modelAllowsReachability = !before.graphLimited && !after.graphLimited && !a?.link && !a?.peers && !b?.link && !b?.peers;
    const classification = requestedDirect ? 'requested-direct'
      : modelAllowsReachability && (older.reachable.has(id) || newer.reachable.has(id))
        ? 'observed-downstream' : 'unexplained';
    changes.push({name: row.name, location: id, change: !a ? 'added' : !b ? 'removed' : 'updated',
      classification, before: safeNode(a), after: safeNode(b), fields});
  }
  return {
    format: before.family, requested: sorted(targets), rootChanges, changes,
    coverage: {graphLimited: older.limited || newer.limited, omittedBefore: before.omitted,
      omittedAfter: after.omitted},
  };
}

/** Compare raw npm or pnpm lockfiles without writing, executing, or resolving anything. */
export function briefLockfiles(beforeText, afterText, options) {
  return compareLockfiles(parseLockfile(beforeText), parseLockfile(afterText), options);
}
