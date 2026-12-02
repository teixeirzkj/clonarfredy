// Substitui node:fs/promises no Worker (alias no wrangler.jsonc). Ver fs-shim.mjs.
import * as realFsp from 'fs/promises';
import { listTemplates, readTemplate } from './fs-shim.mjs';

export * from 'fs/promises';

export async function readFile(path, options) {
  const out = readTemplate(path, options);
  return out === undefined ? realFsp.readFile(path, options) : out;
}

export async function readdir(path, options) {
  const out = listTemplates(path);
  return out === undefined ? realFsp.readdir(path, options) : out;
}

export default { ...realFsp, readFile, readdir };
