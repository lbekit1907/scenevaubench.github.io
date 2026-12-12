import { mkdirSync, rmSync, writeFileSync, copyFileSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pages } from '../src/site.mjs';

const root = process.cwd();
const dist = path.join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const [relative, render] of pages) {
  const target = path.join(dist, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, render());
}
const files = [
  ['src/site.css', 'assets/site.css'], ['src/site.js', 'assets/site.js'], ['src/leaderboard-core.mjs', 'assets/leaderboard-core.mjs'],
  ['src/favicon.svg', 'assets/favicon.svg'],
  ['public/figures/motivation.png', 'figures/motivation.png'],
  ...['release', 'datasets', 'methods', 'metrics', 'results-primary'].map(name => [`data/${name}.json`, `data/${name}.json`])
];
for (const [source, relative] of files) {
  const target = path.join(dist, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(path.join(root, source), target);
}
writeFileSync(path.join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://scenevaubench.github.io/sitemap.xml\n');
const routes = ['/', '/leaderboard/', '/analytics/', '/datasets/', '/docs/', '/submit/'];
writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map(route => `<url><loc>https://scenevaubench.github.io${route}</loc></url>`).join('')}</urlset>\n`);
writeFileSync(path.join(dist, '404.html'), readFileSync(path.join(dist, 'index.html'), 'utf8').replace(/<main id="main">[\s\S]*?<\/main>/, '<main id="main"><div class="container" style="padding:5rem 0"><h1>Page not found.</h1><p><a href="/">Return to the overview →</a></p></div></main>'));
const bytes = files.reduce((sum, [, relative]) => sum + statSync(path.join(dist, relative)).size, 0);
console.log(`Built ${pages.length} routes and ${files.length} public assets (${(bytes / 1024 / 1024).toFixed(2)} MiB).`);
