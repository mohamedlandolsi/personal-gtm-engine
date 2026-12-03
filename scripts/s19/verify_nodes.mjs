// Sprint 19 preflight: the live Lab workflows must match scripts/s19/nodes/ byte for byte (CLAUDE.md, Lab runner exception).
// Usage: node scripts/s19/verify_nodes.mjs <workflow.json> [...]
//   Each file is an n8n get_workflow_details result ({ workflow: { id, nodes } }).
// Exit 0 = every manifest entry of the given workflows matches. Exit 1 = drift (the run must not start).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'nodes');
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const live = {};
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const w = d.workflow || d;
  live[w.id] = { name: w.name, nodes: Object.fromEntries(w.nodes.map(n => [n.name, n])) };
}
if (!Object.keys(live).length) { console.error('give at least one workflow JSON file'); process.exit(2); }
const get = (o, p) => p.split('.').reduce((v, k) => (v == null ? v : v[k]), o);
let drift = 0, checked = 0;
for (const e of manifest) {
  const w = live[e.workflow];
  if (!w) continue;
  checked++;
  const node = w.nodes[e.node];
  const got = node ? get(node.parameters, e.param) : undefined;
  const want = e.file ? fs.readFileSync(path.join(dir, e.file), 'utf8') : e.value;
  const ok = e.json ? JSON.stringify(got) === JSON.stringify(JSON.parse(want)) : got === want;
  const disabled = node && node.disabled;
  console.log(`${ok && !disabled ? 'MATCH' : 'DRIFT'}  ${w.name} > ${e.node} > ${e.param}${disabled ? '  (node disabled)' : ''}`);
  if (!ok || disabled) drift++;
}
console.log(drift ? `${drift} of ${checked} entries drifted: do not run` : `All ${checked} entries match`);
process.exit(drift ? 1 : 0);
