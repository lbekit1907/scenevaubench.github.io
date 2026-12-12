import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainPath = path.join(root, 'paper/latex/main_table.tex');
const supplementPath = path.join(root, 'paper/latex/X_suppl.tex');
const outputPath = path.join(root, 'data/results-primary.json');
const main = readFileSync(mainPath, 'utf8');
const supplement = readFileSync(supplementPath, 'utf8');
const metrics = ['auroc', 'ap', 'seg05', 'bertr', 'judgeq', 'judgesame', 'judgef1', 'assert', 'false'];
const globalSourceOrder = ['auroc', 'ap', 'bertr', 'judgeq', 'judgesame', 'judgef1', 'seg05', 'assert', 'false'];
const scopes = { Avenue: 'avenue', ShanghaiTech: 'shanghaitech', StreetScene: 'streetscene', ComplexVAD: 'complexvad' };
const methodIds = {
  AnomalyRuler: 'anomalyruler', 'AnomalyRuler (API)': 'anomalyruler-api',
  CoReVAD: 'corevad', 'CSI-VAD': 'csivad', EventVAD: 'eventvad',
  Flashback: 'flashback', 'Holmes-VAU': 'holmesvau', LATERN: 'latern',
  LAVAD: 'lavad', QVAD: 'qvad', VADTree: 'vadtree', VERA: 'vera',
  'ZS Gemma-4': 'zs-gemma4', 'ZS LLaVA-Video': 'zs-llava-video',
  'ZS Qwen3.5': 'zs-qwen35'
};
const sha256 = value => createHash('sha256').update(value).digest('hex');
function value(cell) {
  if (/\\na\b|--/.test(cell)) return null;
  const match = cell.match(/-?\d+\.\d+/);
  if (!match) throw new Error(`No numeric result in ${cell}`);
  return Number(match[0]);
}
function row(scope, method, cells, order, table) {
  const id = methodIds[method];
  if (!id) throw new Error(`Unknown method: ${method}`);
  if (cells.length !== 9) throw new Error(`Expected nine metrics for ${method} in ${scope}`);
  return {
    release_id: 'paper-v1-rounded', scope_id: scope, method_id: id,
    metrics: Object.fromEntries(order.map((key, index) => [key, value(cells[index])])),
    provenance: table
  };
}
const rows = [];
let scope;
for (const line of main.split('\n')) {
  const marker = line.match(/\\textbf\{(Avenue|ShanghaiTech|StreetScene|ComplexVAD)\}/);
  if (marker && line.includes('\\multirow')) scope = scopes[marker[1]];
  if (!scope || !line.includes(' & ') || !line.includes('\\\\')) continue;
  const cells = line.slice(0, line.lastIndexOf('\\\\')).split('&').map(x => x.trim());
  if (cells.length !== 11) continue;
  let method = cells[1];
  if (method.includes('w/API')) method = 'AnomalyRuler (API)';
  if (!(method in methodIds)) continue;
  rows.push(row(scope, method, cells.slice(2), metrics, 'Table 3 · tab:main_results'));
}
const globalStart = supplement.indexOf('\\label{tab:supp_global_primary}');
if (globalStart < 0) throw new Error('Global table label not found');
const globalTable = supplement.slice(globalStart, supplement.indexOf('\\bottomrule', globalStart));
for (const line of globalTable.split('\n')) {
  if (!line.includes(' & ') || !line.includes('\\\\')) continue;
  const cells = line.slice(0, line.lastIndexOf('\\\\')).split('&').map(x => x.trim());
  if (cells.length !== 10 || !(cells[0] in methodIds)) continue;
  rows.push(row('global', cells[0], cells.slice(1), globalSourceOrder, 'Table 20 · tab:supp_global_primary'));
}
const result = {
  release_id: 'paper-v1-rounded',
  source_precision: 3,
  sources: [
    { path: 'paper/latex/main_table.tex', sha256: sha256(main), table: 'Table 3 · tab:main_results' },
    { path: 'paper/latex/X_suppl.tex', sha256: sha256(supplement), table: 'Table 20 · tab:supp_global_primary' }
  ],
  rows
};
const encoded = JSON.stringify(result, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(outputPath, 'utf8') !== encoded) throw new Error('Paper results differ from the committed data artifact');
  console.log('Paper source and canonical results match.');
} else {
  writeFileSync(outputPath, encoded);
  console.log(`Imported ${rows.length} primary result rows.`);
}
