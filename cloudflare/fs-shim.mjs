// Substitui node:fs no Worker (alias no wrangler.jsonc): os arquivos de templates/
// vêm do módulo gerado no build. O resto cai no node:fs da Cloudflare.
import * as realFs from 'fs';
import files from './templates.gen.mjs';

export * from 'fs';

const enoent = (path) => Object.assign(new Error(`ENOENT: no such file or directory, open '${path}'`), { code: 'ENOENT', errno: -2, path });

/** Caminho absoluto ou relativo → chave "templates/..." (ou null se não for de templates). */
export function toKey(path) {
  let p = String(path).replace(/\\/g, '/');
  const cwd = String(globalThis.process?.cwd?.() ?? '/').replace(/\\/g, '/').replace(/\/+$/, '');
  if (cwd && p.startsWith(`${cwd}/`)) p = p.slice(cwd.length + 1);
  p = p.replace(/^\.?\/+/, '');
  if (!p.startsWith('templates/') && p !== 'templates') {
    const i = p.indexOf('/templates/');
    if (i === -1) return null;
    p = p.slice(i + 1);
  }
  return p.replace(/\/+$/, '');
}

const isDir = (key) => Object.keys(files).some((f) => f.startsWith(`${key}/`));

export function hasFile(path) {
  const key = toKey(path);
  return key !== null && Object.hasOwn(files, key);
}

export function readTemplate(path, options) {
  const key = toKey(path);
  if (key === null) return undefined;
  if (!Object.hasOwn(files, key)) throw enoent(path);
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? files[key] : Buffer.from(files[key], 'utf8');
}

export function listTemplates(path) {
  const key = toKey(path);
  if (key === null) return undefined;
  if (!isDir(key)) throw enoent(path);
  const names = new Set();
  for (const f of Object.keys(files)) if (f.startsWith(`${key}/`)) names.add(f.slice(key.length + 1).split('/')[0]);
  return [...names].sort();
}

export function existsSync(path) {
  const key = toKey(path);
  if (key !== null) return Object.hasOwn(files, key) || isDir(key);
  try { return realFs.existsSync(path); } catch { return false; }
}

export function readFileSync(path, options) {
  const out = readTemplate(path, options);
  return out === undefined ? realFs.readFileSync(path, options) : out;
}

export function readdirSync(path, options) {
  const out = listTemplates(path);
  return out === undefined ? realFs.readdirSync(path, options) : out;
}

export default { ...realFs, existsSync, readFileSync, readdirSync };
