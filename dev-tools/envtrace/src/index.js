// SPDX-License-Identifier: Apache-2.0
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseDocument } from 'yaml';

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SERVICE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const LIMIT = 2 * 1024 * 1024;
const isRecord = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const own = (x, key) => Object.hasOwn(x, key);
const shape = x => x.length ? 'set' : 'empty';
const blocks = ['COMPOSE_FILE', 'COMPOSE_ENV_FILES', 'COMPOSE_DISABLE_ENV_FILE'];
export class TraceError extends Error { }

function read(file, optional, kind) {
  try {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > LIMIT) throw new TraceError('unreadable or oversized ' + kind);
    return readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT' && optional) return null;
    throw new TraceError('unreadable or missing ' + kind);
  }
}

function parseEnv(content, source) {
  const result = new Map();
  for (const line of content?.replace(/^\uFEFF/, '').split(/\r?\n/) ?? []) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)(?:\s*=\s*(.*))?\s*$/.exec(line);
    if (!m) throw new TraceError('unsupported syntax in ' + source);
    let v = m[2]?.trim();
    if (v === undefined) {
      result.set(m[1], {state: 'unset',source});
    } else if (v.startsWith("'")) {
      const quoted = /^'([^'\\]*)'(?:\s+#.*)?$/.exec(v);
      if (!quoted) throw new TraceError('unsupported quoted syntax in ' + source);
      result.set(m[1], {state: shape(quoted[1]),source});
    } else if (v.startsWith('"')) {
      const quoted = /^"([^"\\]*)"(?:\s+#.*)?$/.exec(v);
      if (!quoted) throw new TraceError('unsupported quoted syntax in ' + source);
      result.set(m[1], {state: quoted[1].includes('$') ? 'unverified' : shape(quoted[1]),source});
    } else {
      v = v.replace(/\s+#.*$/, '');
      // A leading # may follow whitespace consumed after '='; refuse ambiguity.
      const commentOnly = v.startsWith('#') && /=\s+#/.test(line);
      result.set(m[1], {state: /[$\\]/.test(v) ? 'unverified' : shape(commentOnly ? '' : v),source});
    }
  }
  return result;
}

function stage(layers, key) {
  const candidates = layers.map(layer => layer.get(key)).filter(Boolean);
  return {state: candidates[0]?.state ?? 'missing',
    source: candidates[0]?.source ?? null, overridden: candidates.slice(1).map(c => c.source)};
}

function substituteState(value, lookup) {
  if (value === null || value === undefined) {
    return {state:'unset', source:'environment', reason:'not resolved'};
  }
  if (!['string','number','boolean'].includes(typeof value) ||
      (typeof value === 'number' && !Number.isFinite(value))) {
    return {state:'unverified', source:'environment', reason:'unsupported scalar'};
  }
  let foundText = false, unknown = false;
  const references = [];
  const s = String(value);
  let i = 0;
  while (i < s.length) {
    if (s[i] !== '$') {
      foundText = true; i++; continue;
    }
    if (s[i + 1] === '$') {
      foundText = true; i += 2; continue;
    }
    const m = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}|^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(s.slice(i));
    if (!m) {
      if (s[i + 1] === '{') return {state:'unverified', source:'environment', reason:'unsupported interpolation expression'};
      foundText = true; i++; continue;
    }
    const name = m[1] ?? m[2];
    const {state, source} = lookup(name);
    references.push({name, state, source});
    if (state === 'set') foundText = true;
    if (state === 'unverified') unknown = true;
    i += m[0].length;
  }
  return {state: unknown ? 'unverified' : foundText ? 'set' : 'empty', source:'environment',
    ...(references.length && {references})};
}

export function trace({file, service, key, envFiles = [], cwd = process.cwd(),
  host = process.env}) {
  if (!KEY.test(key ?? '') || !SERVICE.test(service ?? '')) throw new TraceError('invalid service or variable name');
  if (typeof file !== 'string' || !file || !Array.isArray(envFiles) ||
      envFiles.some(f => typeof f !== 'string' || !f)) throw new TraceError('invalid file arguments');
  if (blocks.some(k => own(host, k))) throw new TraceError('unsupported Compose environment-control flags');
  const filePath = resolve(cwd, file);
  const folder = dirname(filePath);
  if (envFiles.length === 0 && resolve(cwd) !== folder) {
    throw new TraceError('run from the Compose file directory or pass explicit --env-file inputs');
  }
  let model;
  try {
    const doc = parseDocument(read(filePath, false, 'Compose file'), {schema:'core', logLevel:'silent'});
    if (doc.errors.length || doc.warnings.length) throw new Error();
    model = doc.toJS({maxAliasCount:0});
  } catch (e) {
    if (e instanceof TraceError) throw e;
    throw new TraceError('invalid or unsupported Compose YAML');
  }
  if (!isRecord(model) || own(model, 'include') || own(model, '<<') ||
      !isRecord(model.services) || !own(model.services, service)) {
    throw new TraceError('service not found or unsupported Compose model');
  }
  const svc = model.services[service];
  if (!isRecord(svc) || own(svc,'extends') || own(svc,'<<')) {
    throw new TraceError('unsupported Compose service');
  }

  const defaults = envFiles.length
    ? envFiles.map((f, i) => parseEnv(read(resolve(cwd,f), false, 'CLI env file'), 'CLI --env-file #' + (i + 1)))
    : [parseEnv(read(resolve(cwd,'.env'), true, '.env file'), 'project .env')];
  if (defaults.some(m => blocks.some(k => m.has(k)))) {
    throw new TraceError('unsupported environment-file Compose control settings');
  }
  const shell = new Map(Object.entries(host).map(([k, v]) => [k, {state: shape(String(v)), source:'shell'}]));
  const lookup = name => stage([shell, ...[...defaults].reverse()], name);

  const svcFiles = svc.env_file == null ? [] : Array.isArray(svc.env_file) ? svc.env_file : [svc.env_file];
  const envFileLayers = svcFiles.map((item, i) => {
    const source = 'service env_file #' + (i + 1);
    const path = typeof item === 'string' ? item : isRecord(item) ? item.path : undefined;
    if (typeof path !== 'string' || !path || path.includes('$') ||
        (isRecord(item) && (Object.keys(item).some(k => !['path','required'].includes(k)) ||
          (own(item,'required') && typeof item.required !== 'boolean')))) {
      throw new TraceError('unsupported service env_file declaration');
    }
    return parseEnv(read(resolve(folder,path), item?.required === false, 'service env file'), source);
  });

  const declaration = svc.environment ?? {};
  const map = new Map();
  if (Array.isArray(declaration)) {
    for (const entry of declaration) {
      if (typeof entry !== 'string') throw new TraceError('unsupported environment list entry');
      const idx = entry.indexOf('=');
      const k = idx === -1 ? entry : entry.slice(0,idx);
      if (!KEY.test(k) || map.has(k)) throw new TraceError('invalid, dynamic or duplicate environment key');
      map.set(k, idx === -1 ? null : entry.slice(idx + 1));
    }
  } else if (isRecord(declaration)) {
    for (const [k, v] of Object.entries(declaration)) {
      if (!KEY.test(k)) throw new TraceError('invalid or unsupported environment key');
      map.set(k, v);
    }
  } else {
    throw new TraceError('unsupported environment declaration');
  }
  const containerFiles = stage([...envFileLayers].reverse(),key);
  let container = containerFiles;
  if (map.has(key)) {
    const raw = map.get(key);
    const explicit = raw === null
      ? {state:'unverified', source:'environment', reason:'bare passthrough; check rendered Compose config'}
      : substituteState(raw,lookup);
    container = {...explicit, overridden: [containerFiles.source, ...containerFiles.overridden].filter(Boolean)};
  }
  if (!container.source) {
    container = {state:'not declared', source:null, overridden:[], reason:'image ENV and run overrides not inspected'};
  }
  let suggestion = null;
  if (container.state === 'empty' && container.source === 'environment' && container.overridden.length) {
    suggestion = 'If service env_file should supply this value, remove the overriding environment entry.';
  } else if (container.state === 'not declared' && lookup(key).source) {
    suggestion = 'Interpolation inputs do not enter the container by themselves; declare environment or service env_file.';
  }
  return {service, variable:key, interpolation:lookup(key), container, suggestion};
}
