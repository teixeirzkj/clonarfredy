// Empacota a pasta templates/ num módulo JS para o Worker da Cloudflare,
// que não tem sistema de arquivos. Roda antes de cada deploy (npm run cf:deploy).
// Gera cloudflare/templates.gen.mjs (fora do git).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = {};

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files[relative(root, full).split(sep).join('/')] = readFileSync(full, 'utf8');
  }
}
walk(join(root, 'templates'));

writeFileSync(
  join(root, 'cloudflare', 'templates.gen.mjs'),
  `// Gerado por cloudflare/build-templates.mjs. Não editar.\nexport default ${JSON.stringify(files)};\n`,
);
console.log(`templates empacotados: ${Object.keys(files).length} arquivos`);
