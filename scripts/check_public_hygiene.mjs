// Public repo hygiene: fails if a tracked text file contains an API key, a database URL with a password,
// an email address outside the placeholder domains, or Sprint 19 bake-off row data (bk_ tables hold prospect
// companies and people, ADR-151). Screenshots and lockfiles are skipped.
// Run from the repo root: node scripts/check_public_hygiene.mjs [file ...]   (no files = every tracked file)
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const SKIP = [/^screenshots\//, /package-lock\.json$/, /\.(png|jpe?g|gif|ico|svg|webp|pdf)$/i];
const SECRETS = [
  ['OpenAI-style key', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['Groq key', /\bgsk_[A-Za-z0-9]{20,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{30,}/],
  ['HubSpot private app token', /\bpat-(?:na|eu)\d-[0-9a-f-]{30,}/],
  ['Tavily key', /\btvly-[A-Za-z0-9-]{20,}/],
  ['Discord webhook', /discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]{20,}/],
  // a real password, not a placeholder such as PASSWORD, <password> or ****
  ['Postgres URL with password', /postgres(?:ql)?:\/\/[^\s'"`:/@]+:(?!PASSWORD@|password@|<[^>]*>@|\*+@|x+@)[^\s'"`@]{6,}@/],
];
// Emails are allowed only on reserved or placeholder domains (RFC 2606 / 6761).
// The top-level domain must be letters, so package@1.2 versions do not count. A match right after ':' is URL credentials.
const EMAIL = /(?<![:A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})\b/g;
const OK_DOMAIN = /(^|\.)(example\.(com|org|net)|example|test|invalid|localhost)$|^(vetoed\.io)$/i;

// Sprint 19: bk_ row data. The schema, the seeds (bk_budget, bk_prices, bk_queries, bk_country_tz) and test rows
// are fine; test rows carry the t19 marker (scripts/s19_sql_test.mjs).
const BK_INSERT = /insert\s+into\s+(?:public\.)?bk_(?:runs|calls|raw|items|golden|labels|promoted|shortlist)\b[^;`]{0,400}?\bvalues\b([^;`]{0,3000})/gi;
// Only the (...) rows after VALUES count: an ON CONFLICT or RETURNING clause behind them is code. Quotes are respected,
// so a bracket inside a text value does not end the row.
const valueRows = (t) => {
  let i = 0, depth = 0, quoted = false;
  for (; i < t.length; i++) {
    const ch = t[i];
    if (ch === "'") quoted = !quoted;
    else if (quoted) continue;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (depth === 0 && !/[\s,]/.test(ch)) break;
  }
  return t.slice(0, i);
};
const BK_COPY = /\bcopy\s+(?:public\.)?bk_(?:runs|calls|raw|items|golden|labels|promoted|shortlist)\b[^;]*\bfrom\s+stdin/i;
const BK_JSON = [
  ['bk_ blind code', /"blind_code"\s*:\s*"[0-9a-f]{8}"/],
  ['bk_ entity key', /"entity_key"\s*:\s*"(?:job|co|url|in):(?!t19)[^"]+"/],
  ['bk_ Apify run id', /"apify_run_id"\s*:\s*"[A-Za-z0-9]{10,}"/],
];
// A header row of an exported bk_ table (CSV, TSV, JSON lines): 3 or more bk_ column names on one line.
const BK_COLS = ['call_id', 'item_id', 'run_id', 'entity_key', 'blind_code', 'apify_run_id', 'usd_actual', 'items_returned', 'company_li', 'fill_score', 'is_person'];
const TABULAR = /\.(csv|tsv|json|jsonl|ndjson|txt)$/i;
// An n8n export puts a whole Code or SQL node on one JSON line ("jsCode": "...", "query": "..."): that is code, not a header.
const N8N_CODE = /^\s*"(?:jsCode|pythonCode|code|query)"\s*:\s*"/;
const bkHeader = (line) => !N8N_CODE.test(line) && BK_COLS.filter(c => new RegExp(`(^|[,\\t;"'\\s])${c}($|[,\\t;"'\\s:])`).test(line)).length >= 3;

const args = process.argv.slice(2);
const files = (args.length ? args : execSync('git ls-files', { encoding: 'utf8' }).split('\n'))
  .filter(f => f && !SKIP.some(r => r.test(f)));
const hits = [];
for (const f of files) {
  let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
  if (text.includes('\u0000')) continue;   // binary
  const lineAt = (idx) => text.slice(0, idx).split('\n').length;
  for (const m of text.matchAll(BK_INSERT)) {
    // ($1, $2::int, ...) placeholders and separators such as ',' are code, not data
    const vals = valueRows(m[1]).replace(/\$\d+/g, '').replace(/'[^\p{L}\p{N}']*'/gu, ' ');
    if (!/t19/.test(vals) && /['"\d]/.test(vals)) hits.push(`${f}:${lineAt(m.index)}  bk_ row data (insert)`);
  }
  const cp = text.match(BK_COPY);
  if (cp) hits.push(`${f}:${lineAt(cp.index)}  bk_ row data (copy from stdin)`);
  const tabular = TABULAR.test(f);
  text.split('\n').forEach((line, i) => {
    for (const [name, re] of SECRETS) if (re.test(line)) hits.push(`${f}:${i + 1}  ${name}`);
    for (const m of line.matchAll(EMAIL)) if (!OK_DOMAIN.test(m[1])) hits.push(`${f}:${i + 1}  email ${m[0]}`);
    for (const [name, re] of BK_JSON) if (re.test(line)) hits.push(`${f}:${i + 1}  ${name}`);
    if (tabular && bkHeader(line)) hits.push(`${f}:${i + 1}  bk_ table export header`);
  });
}
for (const h of hits) console.log('FAIL  ' + h);
console.log(hits.length ? `${hits.length} finding(s) in ${files.length} files` : `Clean: ${files.length} files checked`);
process.exit(hits.length ? 1 : 0);
