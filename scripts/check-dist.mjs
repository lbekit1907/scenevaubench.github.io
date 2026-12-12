import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve('dist');
const found = [];
function visit(directory) {
  for (const entry of readdirSync(directory)) {
    const file = path.join(directory, entry);
    if (statSync(file).isDirectory()) visit(file);
    else found.push(path.relative(root, file));
  }
}
visit(root);
const allowed = new Set([
  'index.html', '404.html', 'robots.txt', 'sitemap.xml',
  ...['leaderboard', 'analytics', 'datasets', 'docs', 'submit'].map(name => `${name}/index.html`),
  'assets/site.css', 'assets/site.js', 'assets/leaderboard-core.mjs', 'assets/favicon.svg', 'figures/motivation.png',
  ...['release', 'datasets', 'methods', 'metrics', 'results-primary'].map(name => `data/${name}.json`)
]);
for (const file of found) {
  if (!allowed.has(file)) throw new Error(`Unexpected deployment artifact: ${file}`);
}
for (const file of allowed) if (!found.includes(file)) throw new Error(`Missing deployment artifact: ${file}`);
for (const file of found.filter(file => file.endsWith('.html'))) {
  const html = readFileSync(path.join(root, file), 'utf8');
  if (!html.includes('<main id="main">') || !html.includes('primary-nav')) throw new Error(`Broken page shell: ${file}`);
  for (const match of html.matchAll(/(?:href|src)="(\/[^"]+)"/g)) {
    const resource = match[1].split(/[?#]/)[0];
    if (!resource || resource === '/') continue;
    const target = resource.endsWith('/') ? path.join(root, resource.slice(1), 'index.html') : path.join(root, resource.slice(1));
    if (!statSyncSafe(target)) throw new Error(`Broken local link in ${file}: ${resource}`);
  }
}
const bytes = found.reduce((sum, file) => sum + statSync(path.join(root, file)).size, 0);
if (bytes > 20 * 1024 * 1024) throw new Error(`Website exceeds 20 MiB initial budget: ${bytes}`);
console.log(`Deployment allowlist and ${found.length} artifacts verified (${(bytes / 1024 / 1024).toFixed(2)} MiB).`);
function statSyncSafe(file) { try { return statSync(file); } catch { return null; } }
