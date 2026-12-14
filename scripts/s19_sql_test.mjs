// Sprint 19: test of db/s19_source_bakeoff.sql and db/s19_golden.sql. Exit code 0 = all checks passed.
// Two targets, same checks:
//   offline (default): schema.sql + the migration (twice) in an in-memory Postgres (PGlite). Nothing touches Neon.
//     PowerShell: $env:PGLITE_DIR="C:\temp\pgl"; node scripts/s19_sql_test.mjs
//   neon branch s19-test only: applies the migration twice, then runs every check inside one transaction
//   that is ROLLED BACK, so the branch keeps the migration but none of the test rows.
//     PowerShell: $env:S19_TEST_DATABASE_URL="<s19-test URL>"; node scripts/s19_sql_test.mjs --neon
//   The URL is never stored in the repo. The script refuses any host other than the s19-test endpoint.
// Test rows carry the t19 marker (check_public_hygiene.mjs relies on it).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const S19_TEST_ENDPOINT = 'ep-curly-thunder-b9dv4r5g';   // branch s19-test (br-quiet-fog-b96tlb0t)
const neon = process.argv.includes('--neon');
const migration = fs.readFileSync('db/s19_source_bakeoff.sql', 'utf8');
const freeze = fs.readFileSync('db/s19_freeze_round1.sql', 'utf8').replace(/^\s*(begin|commit);\s*$/gim, '');
const shortlistFix = fs.readFileSync('db/s19_shortlist_industry_fix.sql', 'utf8').replace(/^\s*(begin|commit);\s*$/gim, '');
const golden = fs.readFileSync('db/s19_golden.sql', 'utf8').replace(/^\s*(begin|commit);\s*$/gim, '');

let run, close;
if (neon) {
  const url = process.env.S19_TEST_DATABASE_URL || '';
  if (!url) { console.error('S19_TEST_DATABASE_URL is not set'); process.exit(2); }
  const host = new URL(url).hostname;
  if (!host.startsWith(S19_TEST_ENDPOINT)) { console.error('Refusing: host is not the s19-test endpoint: ' + host); process.exit(2); }
  const req = createRequire(path.resolve('gtm-console', 'package.json'));
  const mod = await import(pathToFileURL(req.resolve('@neondatabase/serverless')).href);
  const { Client, neonConfig } = mod.Client ? mod : mod.default;
  if (typeof WebSocket !== 'undefined') neonConfig.webSocketConstructor = WebSocket;
  const client = new Client({ connectionString: url });
  await client.connect();
  run = async (s, p) => (await client.query(s, p)).rows;
  close = () => client.end();
  console.log('target: neon ' + host);
} else {
  const dir = path.resolve(process.env.PGLITE_DIR || process.cwd());
  const entry = createRequire(path.join(dir, 'package.json')).resolve('@electric-sql/pglite');
  const { PGlite } = await import(pathToFileURL(entry).href);
  const db = new PGlite();
  await db.exec(fs.readFileSync('db/schema.sql', 'utf8'));
  run = async (s, p) => (p ? (await db.query(s, p)).rows : ((await db.exec(s)).at(-1)?.rows ?? []));
  close = () => db.close();
  console.log('target: pglite (schema.sql)');
}

const q = (s, p) => run(s, p);
let failed = 0;
const check = (name, ok, got) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  got: ' + JSON.stringify(got)}`); if (!ok) failed++; };
// An expected error must not abort the test transaction: wrap it in a savepoint.
const err = async (sql, p) => {
  await q('savepoint t');
  try { await q(sql, p); await q('release savepoint t'); return ''; }
  catch (e) { await q('rollback to savepoint t'); return String(e.message || e); }
};
const one = async (s, p) => (await q(s, p))[0];
const num = (v) => (v === null || v === undefined ? null : Number(v));
const near = (a, b, eps = 0.001) => a !== null && Math.abs(Number(a) - b) < eps;

// ---------- migration, twice ----------------------------------------------------------
const objs = async () => one(`select
    (select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'bk\\_%' and table_type = 'BASE TABLE')::int as tables,
    (select count(*) from information_schema.views where table_schema = 'public' and table_name like 'v\\_bk\\_%')::int as views,
    (select count(*) from pg_proc where proname like 'bk\\_%')::int as fns,
    (select count(*) from bk_queries)::int as queries,
    (select count(*) from bk_country_tz)::int as places,
    (select count(*) from bk_budget)::int as caps`);
await q(migration);
const before = await objs();
await q(migration);
const after = await objs();
check('migration runs twice; second run is a no-op (12 tables, 10 views, 20 functions, 10 queries, 2 caps)',
  JSON.stringify(before) === JSON.stringify(after) && after.tables === 12 && after.views === 10 && after.fns === 20 &&
  after.queries === 10 && after.caps === 2 && after.places > 150, { before, after });
const qs = await q(`select query_id, params->>'keywords' as k, params->>'location' as l, (params->>'depth')::int as d,
  params->>'posted_within' as w from bk_queries order by query_id`);
check('bk_queries holds the 10 frozen L1 queries (Q04 SDR Germany, Q10 Lead Generation Sweden, depth 50, past_week)',
  qs.length === 10 && qs[3].k === 'Sales Development Representative' && qs[3].l === 'Germany' &&
  qs[9].k === 'Lead Generation' && qs[9].l === 'Sweden' && qs.every(r => r.d === 50 && r.w === 'past_week'), qs);
const lqCols = (await q(`select column_name from information_schema.columns where table_name = 'v_bk_label_queue' order by ordinal_position`)).map(r => r.column_name);
check('v_bk_label_queue exposes no provider, arm or item_id column',
  lqCols.length > 5 && lqCols.includes('blind_code') && !lqCols.some(c => ['provider', 'arm', 'item_id', 'call_id', 'run_id'].includes(c)), lqCols);

await q('begin');
try {
  // A clean slate inside the transaction (the branch may already hold golden rows; all of it is rolled back).
  await q(`delete from bk_labels; delete from bk_items; delete from bk_raw; delete from bk_calls; delete from bk_runs;
           delete from bk_golden; delete from bk_promoted; delete from bk_shortlist`);

  // ---------- helpers ------------------------------------------------------------------
  const pl = await q(`select t, (bk_place(t)).utc_offset as o, (bk_place(t)).far as f, bk_country_norm(t) as c
    from unnest(array['Germany','DE','Berlin, Germany','San Francisco, United States','Remote','Dubai','Lisbon, Portugal','UK','London','Paris, France']) t`);
  const P = Object.fromEntries(pl.map(r => [r.t, r]));
  check('bk_place: Germany, DE and Berlin are +1; Dubai +4; Lisbon 0; US is far; Remote is unknown',
    num(P['Germany'].o) === 1 && num(P['DE'].o) === 1 && num(P['Berlin, Germany'].o) === 1 && num(P['Dubai'].o) === 4 &&
    num(P['Lisbon, Portugal'].o) === 0 && P['San Francisco, United States'].f === true && P['Remote'].o === null && P['Remote'].f === null, pl);
  check("bk_country_norm: 'UK', 'London' -> united kingdom; 'DE', 'Berlin, Germany' -> germany",
    P['UK'].c === 'united kingdom' && P['London'].c === 'united kingdom' && P['DE'].c === 'germany' && P['Berlin, Germany'].c === 'germany', pl);
  const h = await one(`select bk_norm_domain('https://www.Example-T19.com/path?x=1') as d, bk_norm_domain('') as e,
    bk_norm_url('HTTPS://www.news.test/a/?utm=1') as u, bk_size_band(30) as b1, bk_size_band(300) as b2, bk_size_band(9913) as b3, bk_size_band(1) as b4, bk_size_band(2) as b5,
    bk_norm_name('Acme GmbH') = bk_norm_name('ACME') as n1, bk_title_strength('Senior GTM Engineer', 'GTM Engineer') as s2,
    bk_title_strength('GTM Lead', 'GTM Engineer') as s1, bk_title_strength('Accountant', 'GTM Engineer') as s0,
    bk_same_company('Acme', null, 'Acme GmbH', 'acme.test') as sc1, bk_same_company('NewCo Ltd', null, 'OldCo', null) as sc0,
    bk_same_company(null, null, 'OldCo', null) as scn`);
  check('helpers: domain, url, LinkedIn size bands (1, 2-10, 11-50, 201-500, 5001+), name, title strength 2/1/0, same company true/false/null',
    h.d === 'example-t19.com' && h.e === null && h.u === 'news.test/a' && h.b1 === '11-50' && h.b2 === '201-500' && h.b3 === '5001+' && h.b4 === '1' && h.b5 === '2-10' && h.n1 === true &&
    h.s2 === 2 && h.s1 === 1 && h.s0 === 0 && h.sc1 === true && h.sc0 === false && h.scn === null, h);

  const pk = await one(`select bk_person_key('José María López-García, MBA') as k1, bk_person_key('Dr. Zoë  Gööd (She/Her)') as k2,
    bk_person_key('Søren Æbelø') as k3, bk_person_key('Madonna') as k4, bk_person_key('Jean-Pierre Dupont Jr.') as k5, bk_person_key(null) as k6,
    bk_person_ambiguous('j smith', 'john smith') as a1, bk_person_ambiguous('jane smith', 'john smith') as a2,
    bk_person_ambiguous('john s', 'john smith') as a3, bk_person_ambiguous('john smith', 'john smith') as a4,
    bk_person_ambiguous('john smith', null) as a5, bk_person_ambiguous('john smith', 'jane doe') as a6`);
  check('bk_person_key: accents folded, middle names, credentials, honorifics and brackets dropped, one token -> null; ambiguity: initial, other first name, last initial',
    pk.k1 === 'jose garcia' && pk.k2 === 'zoe good' && pk.k3 === 'soren aebelo' && pk.k4 === null && pk.k5 === 'jean dupont' && pk.k6 === null &&
    pk.a1 === true && pk.a2 === true && pk.a3 === true && pk.a4 === false && pk.a5 === false && pk.a6 === false, pk);

  // ---------- golden SQL on fixture accounts -------------------------------------------
  await q(`insert into accounts (account_id, company_name, domain, status, source, linkedin_url, country, employee_count, source_meta) values
    ('t19_y1', 'T19 Y1', 't19y1.test', 'contact_found', 'yc_directory',  'https://www.linkedin.com/company/t19-y1/', 'Germany', 20, null),
    ('t19_y2', 'T19 Y2', 't19y2.test', 'contact_found', 'yc_directory',  'https://linkedin.com/company/t19-y2',      'France', 40, null),
    ('t19_d1', 'T19 D1', 't19d1.test', 'contact_found', 'claude_digest', 'https://www.linkedin.com/company/T19-D1?x=1', 'Spain', 12,
       '{"signal":"t19 raised a seed round","signal_url":"https://news.test/t19","signal_date":"2026-11-20"}'),
    ('t19_h1', 'T19 H1', null,         'contact_found', 'hn_hiring',     'https://www.linkedin.com/company/t19-h1',  'Sweden', 9, null)`);
  await q(`insert into contacts (contact_id, account_id, full_name, title, status, linkedin_url, company_name, domain) values
    ('t19_c1', 't19_y1', 'T19 Person1', 'CEO',        'used_in_outreach', 'https://www.linkedin.com/in/t19-p1/', 'T19 Y1', 't19y1.test'),
    ('t19_c2', 't19_y1', 'T19 Person2', 'CTO',        'rejected',         'https://www.linkedin.com/in/t19-p2',  'T19 Y1', 't19y1.test'),
    ('t19_c3', 't19_y2', 'T19 Person3', 'Founder',    'new',              'https://www.linkedin.com/in/t19-p3',  'T19 Y2', 't19y2.test'),
    ('t19_c4', 't19_d1', 'T19 Person4', 'Head of Ops','left_company',     'https://www.linkedin.com/in/t19-p4',  'T19 D1', 't19d1.test')`);
  await q(golden);
  const gc = Object.fromEntries((await q(`select lane, count(*)::int as n from bk_golden group by lane`)).map(r => [r.lane, r.n]));
  const t19g = await one(`select (select truth->>'domain' from bk_golden where lane = 'L2' and key = 't19-y1') as l2dom,
    (select jsonb_array_length(truth->'people') from bk_golden where lane = 'L4' and key = 't19-y1') as l4people,
    (select truth->>'status' from bk_golden where lane = 'L5' and key = 't19-p4') as l5left,
    (select truth->>'signal_date' from bk_golden where lane = 'L3' and key = 't19-d1') as l3date,
    (select count(*) from bk_golden where key = 't19-h1')::int as nodomain`);
  if (neon) {
    check('golden SQL on branch data: every lane filled, sizes inside the plan (L2 <= 30, L4 <= 25, L5 <= 31 + fixtures)',
      gc.L2 > 0 && gc.L2 <= 30 && gc.L4 > 0 && gc.L4 <= 25 && gc.L5 > 0 && gc.L5 <= 33 && gc.L3 > 0, gc);
  } else {
    check('golden SQL on fixtures: L2 3 (no domain left out), L4 1 with 2 people, L5 2 (used + left), L3 1 dated signal',
      gc.L2 === 3 && gc.L4 === 1 && gc.L5 === 2 && gc.L3 === 1 && t19g.l2dom === 't19y1.test' && t19g.l4people === 2 &&
      t19g.l5left === 'left_company' && t19g.l3date === '2026-11-20' && t19g.nodomain === 0, { gc, t19g });
  }
  await q(`delete from bk_golden`);
  await q(`delete from contacts where contact_id like 't19\\_%'; delete from accounts where account_id like 't19\\_%'`);

  // ---------- config, runs ---------------------------------------------------------------
  const cfg = { rev: 't19', company: { employee_min: 2, employee_max: 150, must_have_domain: true,
    industries_exclude: ['recruiting', 'staffing'], industries_include: ['software'] },
    timezone: { allowed_utc_offsets: [0, 1, 2, 3, 4], allow_unknown_timezone: true } };
  await q(`insert into config_versions (rev, payload_text, created_by) values ('t19', $1, 't19')`, [JSON.stringify(cfg)]);
  await q(`insert into bk_runs (run_id, lane, round, arms, kind, summary) values
    ('t19-pilot', 'L1', 1, '{tapline_basic}', 'pilot', '{}'),
    ('t19-L1', 'L1', 1, '{tapline_basic,tapline_details,apify_valig,apify_curious}', 'main', '{}'),
    ('t19-L2', 'L2', 1, '{tapline_company,apify_company}', 'main', '{"inputs":["t19-g1","t19-g2"]}'),
    ('t19-L3', 'L3', 1, '{tapline_news,tapline_posts,apify_news}', 'main', '{"inputs":["t19-co3"]}'),
    ('t19-L4', 'L4', 1, '{tapline_people,apify_people}', 'main', '{"inputs":["t19-acc","t19-acc2"]}'),
    ('t19-L5', 'L5', 1, '{tapline_profile,apify_profile}', 'main', '{"inputs":["t19-ca","t19-cleft"]}')`);
  const call = async (o) => (await one(`insert into bk_calls (run_id, query_id, lane, provider, arm, target, request, ok, http_status,
      latency_ms, items_returned, credits, usd_actual) values ($1, $2, $3, $4, $5, $6, '{"t19":true}', $7, $8, $9, $10, $11, $12) returning call_id`,
    [o.run, o.qid ?? null, o.lane, o.provider, o.arm, o.target ?? 't19', o.ok ?? true, o.http ?? 200, o.ms ?? 1000, o.items ?? 1,
     o.credits ?? 0, o.usd ?? 0])).call_id;
  const item = (cid, o) => q(`insert into bk_items (call_id, run_id, lane, provider, arm, query_id, entity_key, company_name, company_li,
      company_domain, employee_count, country, industry, title, person_name, posted_at, source_url, fields, fill_score, company_match)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
    [cid, o.run, o.lane, o.provider, o.arm, o.qid ?? null, o.key, o.name ?? null, o.li ?? null, o.domain ?? null, o.emp ?? null,
     o.country ?? null, o.industry ?? null, o.title ?? null, o.person ?? null, o.posted ?? null, o.url ?? null,
     JSON.stringify(o.fields ?? { t19: true }), o.fill ?? null, o.cm ?? null]);

  // ---------- bk_guard and v_bk_budget ----------------------------------------------------
  const cPilot = await call({ run: 't19-pilot', lane: 'L1', provider: 'tapline', arm: 'tapline_basic', credits: 2480, items: 10 });
  await item(cPilot, { run: 't19-pilot', lane: 'L1', provider: 'tapline', arm: 'tapline_basic', qid: 'L1-Q01', key: 'job:t19-pilot', li: 't19-pilot' });
  const cBasic1 = await call({ run: 't19-L1', qid: 'L1-Q01', lane: 'L1', provider: 'tapline', arm: 'tapline_basic', credits: 5, items: 10, ms: 1000 });
  const cBasic2 = await call({ run: 't19-L1', qid: 'L1-Q02', lane: 'L1', provider: 'tapline', arm: 'tapline_basic', credits: 5, items: 10, ms: 3000 });
  const g0 = await one(`select bk_guard('tapline', 10) as r`);
  check('bk_guard returns the remainder under the cap (2490 spent incl. pilot, planned 10, cap 2500 -> 0)', num(g0.r) === 0, g0);
  const gOver = await err(`select bk_guard('tapline', 11)`);
  check('bk_guard raises past the cap', /over budget/.test(gOver), gOver);
  const gApify = await one(`select bk_guard('apify', 0.5) as r`);
  check('bk_guard apify: nothing spent, planned 0.50, cap 3.00 -> 2.50', num(gApify.r) === 2.5, gApify);
  const gNone = await err(`select bk_guard('nope', 1)`);
  check('bk_guard raises for a provider without a cap', /no cap/.test(gNone), gNone);
  const bud = Object.fromEntries((await q(`select provider, spent, remaining from v_bk_budget`)).map(r => [r.provider, r]));
  check('v_bk_budget counts every run, pilot included (tapline spent 2490, remaining 10)',
    num(bud.tapline.spent) === 2490 && num(bud.tapline.remaining) === 10 && num(bud.apify.spent) === 0, bud);
  await q(`delete from bk_items where call_id = $1`, [cPilot]);
  await q(`delete from bk_calls where call_id = $1`, [cPilot]);
  // the pilot run keeps one item so the "pilot is left out" checks below mean something
  const cPilot2 = await call({ run: 't19-pilot', lane: 'L1', provider: 'apify', arm: 'apify_curious', usd: 0.01, items: 1 });
  await item(cPilot2, { run: 't19-pilot', lane: 'L1', provider: 'apify', arm: 'apify_curious', qid: 'L1-Q01', key: 'job:t19-pilot2',
    li: 't19-pilot', domain: 't19-pilot.test', emp: 20, country: 'Germany', industry: 'Software', title: 'GTM Engineer' });

  // ---------- v_bk_arm_stats ------------------------------------------------------------
  const st = await one(`select * from v_bk_arm_stats where lane = 'L1' and arm = 'tapline_basic'`);
  check('v_bk_arm_stats prices 10 Tapline credits at 0.0039 USD list and 0.0180 USD PAYG',
    num(st.credits) === 10 && num(st.usd_tapline_list) === 0.0039 && num(st.usd_tapline_payg) === 0.018, st);
  check('v_bk_arm_stats: 2 calls, ok 100, p50 2000 ms, 200 ms per item (pilot left out)',
    Number(st.calls) === 2 && num(st.ok_pct) === 100 && num(st.p50_ms) === 2000 && num(st.ms_per_item) === 200, st);
  const stPilot = await one(`select count(*)::int as n from v_bk_arm_stats where arm = 'apify_curious'`);
  check('v_bk_arm_stats leaves pilot runs out', stPilot.n === 0, stPilot);

  // ---------- bk_items unique key ----------------------------------------------------------
  await item(cBasic1, { run: 't19-L1', lane: 'L1', provider: 'tapline', arm: 'tapline_basic', qid: 'L1-Q01', key: 'job:t19-dup', li: 't19-a' });
  const dup = await err(`insert into bk_items (call_id, run_id, lane, provider, arm, entity_key) values ($1, 't19-L1', 'L1', 'tapline', 'tapline_basic', 'job:t19-dup')`, [cBasic1]);
  check('bk_items unique (run_id, arm, entity_key) rejects a duplicate', /duplicate key|unique/i.test(dup), dup);
  await q(`delete from bk_items where entity_key = 'job:t19-dup'`);

  // ---------- v_bk_overlap ----------------------------------------------------------------
  const cValig = await call({ run: 't19-L1', qid: 'L1-Q01', lane: 'L1', provider: 'apify', arm: 'apify_valig', usd: 0.02, items: 7, ms: 20000 });
  const L1 = { run: 't19-L1', lane: 'L1' };
  for (const [qid, tap, apf] of [['L1-Q01', ['a', 'b', 'c'], ['a', 'b', 'c']], ['L1-Q02', ['d', 'e'], ['f']], ['L1-Q03', ['a', 'b'], ['b', 'c']]]) {
    for (const s of tap) await item(cBasic2, { ...L1, provider: 'tapline', arm: 'tapline_basic', qid, key: `job:t19-${qid}-t-${s}`, li: `t19-${s}` });
    for (const s of apf) await item(cValig, { ...L1, provider: 'apify', arm: 'apify_valig', qid, key: `job:t19-${qid}-a-${s}`, li: `t19-${s}` });
  }
  const ov = Object.fromEntries((await q(`select * from v_bk_overlap where lane = 'L1'`)).map(r => [r.query_id, r]));
  check('v_bk_overlap: identical company sets -> jaccard 1.00', num(ov['L1-Q01'].jaccard) === 1 && Number(ov['L1-Q01'].both_n) === 3, ov['L1-Q01']);
  check('v_bk_overlap: disjoint sets -> jaccard 0.00 (2 Tapline only, 1 Apify only)',
    num(ov['L1-Q02'].jaccard) === 0 && Number(ov['L1-Q02'].tapline_only) === 2 && Number(ov['L1-Q02'].apify_only) === 1, ov['L1-Q02']);
  check('v_bk_overlap: {a,b} vs {b,c} -> jaccard 0.33', num(ov['L1-Q03'].jaccard) === 0.33, ov['L1-Q03']);

  // ---------- bk_purge_person_raw ----------------------------------------------------------
  const strip = await one(`select bk_strip_person($1::jsonb) as s`, [JSON.stringify({ t19: 1, name: 'T19 Co', employees: [{ name: 't19 p' }],
    jobPosterName: 't19 p', jobPosterProfileUrl: 'x', recruiterName: 't19 r', recruiterUrl: 'x', details: { description: 'd', jobPoster: { name: 't19 p' } } })]);
  check('bk_strip_person removes employees, jobPoster*, recruiter* and details.jobPoster, keeps everything else',
    JSON.stringify(strip.s) === JSON.stringify({ t19: 1, name: 'T19 Co', details: { description: 'd' } }), strip.s);
  await q(`insert into bk_raw (call_id, item, is_person) values ($1, '{"t19":1}', true), ($1, '{"t19":2}', true),
    ($1, '{"t19":3}', false), ($1, '{"t19":4,"recruiterName":"t19 r"}', false), ($1, '{"t19":5}', false)`, [cBasic1]);
  const purged = await one(`select bk_purge_person_raw() as n`);
  const left = await one(`select count(*) filter (where is_person)::int as p, count(*) filter (where not is_person)::int as np,
    count(*) filter (where item ? 'recruiterName')::int as rec from bk_raw`);
  check('bk_purge_person_raw deletes is_person rows (2) and strips person keys from the rest (1); 3 rows kept',
    purged.n === 3 && left.p === 0 && left.np === 3 && left.rec === 0, { purged, left });

  // ---------- v_bk_pregate ---------------------------------------------------------------
  const cDet = await call({ run: 't19-L1', qid: 'L1-Q01', lane: 'L1', provider: 'tapline', arm: 'tapline_details', credits: 4, items: 10 });
  const cCur = await call({ run: 't19-L1', qid: 'L1-Q01', lane: 'L1', provider: 'apify', arm: 'apify_curious', usd: 0.02, items: 10 });
  const today = new Date().toISOString().slice(0, 10);
  const rich = (cid, arm, provider, k, o) => item(cid, { ...L1, provider, arm, qid: 'L1-Q01', key: `job:t19-${arm}-${k}`, posted: today, fill: 0.8, ...o });
  await q(`insert into accounts (account_id, company_name, domain, status) values ('t19_old', 'T19 Old', 'old-t19.test', 'contact_found')`);
  await rich(cCur, 'apify_curious', 'apify', 'acme1', { li: 't19-acme', name: 'T19 Acme', domain: 'www.acme-t19.test', emp: 30, country: 'Germany', industry: 'Software Development', title: 'Senior GTM Engineer' });
  await rich(cCur, 'apify_curious', 'apify', 'acme2', { li: 't19-acme', name: 'T19 Acme', domain: 'acme-t19.test', emp: 30, country: 'Germany', industry: 'Software Development', title: 'Sales Lead' });
  await rich(cDet, 'tapline_details', 'tapline', 'acme', { li: 't19-acme', name: 'T19 Acme', domain: 'acme-t19.test', emp: 30, country: 'DE', industry: 'Software Development', title: 'GTM Engineer', fields: { t19: true, enriched_by: 'tapline_company', description: 'x' } });
  await rich(cDet, 'tapline_details', 'tapline', 'far', { li: 't19-far', domain: 'far-t19.test', emp: 40, country: 'United States', industry: 'Software' });
  await rich(cDet, 'tapline_details', 'tapline', 'big', { li: 't19-big', domain: 'big-t19.test', emp: 900, country: 'France', industry: 'Software' });
  await rich(cCur, 'apify_curious', 'apify', 'staff', { li: 't19-staff', domain: 'staff-t19.test', emp: 20, country: 'Spain', industry: 'Staffing and Recruiting' });
  await rich(cCur, 'apify_curious', 'apify', 'nodom', { li: 't19-nodom', emp: 20, country: 'Spain', industry: 'Software' });
  await rich(cCur, 'apify_curious', 'apify', 'old', { li: 't19-old', domain: 'old-t19.test', emp: 20, country: 'Spain', industry: 'Software' });
  await rich(cCur, 'apify_curious', 'apify', 'unk', { li: 't19-unk', domain: 'unk-t19.test', emp: 15, industry: 'Software' });
  const pg = Object.fromEntries((await q(`select * from v_bk_pregate where company_li like 't19-%' and company_li not in ('t19-a','t19-b','t19-c','t19-d','t19-e','t19-f')`))
    .map(r => [r.arm + '/' + r.company_li, r]));
  const ac = pg['apify_curious/t19-acme'];
  check('v_bk_pregate: a German 30-person software company with a domain is qualified_new (2 jobs, title match 2, size gap 0)',
    ac && ac.qualified_new === true && Number(ac.jobs) === 2 && ac.title_match === 2 && ac.company_domain === 'acme-t19.test' &&
    ac.best_title === 'Senior GTM Engineer' && Number(ac.size_gap) === 0, ac);
  check('v_bk_pregate: the same company found by Tapline (country DE) is qualified too', pg['tapline_details/t19-acme']?.qualified_new === true, pg['tapline_details/t19-acme']);
  check('v_bk_pregate rejects: US (tz), 900 people (size), staffing (industry), no domain, already in accounts',
    pg['tapline_details/t19-far'].tz_ok === false && pg['tapline_details/t19-far'].qualified_new === false &&
    pg['tapline_details/t19-big'].size_ok === false && pg['apify_curious/t19-staff'].industry_ok === false &&
    pg['apify_curious/t19-nodom'].has_domain === false && pg['apify_curious/t19-old'].is_new === false &&
    !['t19-far', 't19-big', 't19-staff', 't19-nodom', 't19-old'].some(k => Object.values(pg).find(r => r.company_li === k && r.qualified_new)), pg);
  check('v_bk_pregate: unknown country passes when allow_unknown_timezone is true', pg['apify_curious/t19-unk']?.tz_ok === true && pg['apify_curious/t19-unk']?.qualified_new === true, pg['apify_curious/t19-unk']);
  check('v_bk_pregate leaves pilot runs out', !Object.values(pg).some(r => r.company_li === 't19-pilot'), Object.keys(pg));
  // the company page industry (Tapline look-up) decides for every arm; rolled back so later counts stay as they were
  await q('savepoint ind');
  const pageF = { t19: true, industry_source: 'company_page' };
  for (const [k, job, page] of [['rec', 'Software Development', 'Staffing and Recruiting'], ['fin', 'Staffing and Recruiting and Financial Services', 'Financial Services']]) {
    await rich(cCur, 'apify_curious', 'apify', k, { li: 't19-' + k, domain: k + '-t19.test', emp: 20, country: 'Spain', industry: job });
    await rich(cDet, 'tapline_details', 'tapline', k, { li: 't19-' + k, domain: k + '-t19.test', emp: 20, country: 'Spain', industry: page, fields: pageF });
  }
  const pi = Object.fromEntries((await q(`select * from v_bk_pregate where company_li in ('t19-rec', 't19-fin', 't19-unk', 't19-staff')`)).map(r => [r.arm + '/' + r.company_li, r]));
  check('v_bk_pregate: a recruiter posting under a client industry is rejected for both arms once its page is known',
    ['apify_curious', 'tapline_details'].every(a => pi[a + '/t19-rec'].industry_ok === false && pi[a + '/t19-rec'].qualified_new === false && pi[a + '/t19-rec'].industry === 'Staffing and Recruiting'), pi);
  check('v_bk_pregate: the page industry also clears a company whose job post names an excluded industry',
    ['apify_curious', 'tapline_details'].every(a => pi[a + '/t19-fin'].qualified_new === true), pi);
  check('v_bk_pregate: without a page the job industry still decides, and industry_from_page says so',
    pi['apify_curious/t19-unk'].qualified_new === true && pi['apify_curious/t19-unk'].industry_from_page === false &&
    pi['apify_curious/t19-staff'].industry_ok === false && pi['apify_curious/t19-rec'].industry_from_page === true, pi);
  await q('rollback to savepoint ind');

  // ---------- blind label queue: the same job reads the same from every source -------------------------
  await q('savepoint neu');
  const qi = async (code, cid, arm, provider, o) => {
    await item(cid, { ...L1, provider, arm, qid: 'L1-Q01', key: 'job:t19-neu', li: 't19-neu', title: 'GTM Engineer', posted: today, ...o });
    await q(`insert into bk_labels (item_id, blind_code) select max(item_id), $1 from bk_items`, [code]);
  };
  await qi('t19neu01', cCur, 'apify_curious', 'apify', { url: 'https://nl.linkedin.com/jobs/view/gtm-engineer-2-at-t19-4498517224?position=35&refId=x%3D',
    fields: { t19: true, description: '- Sales &amp; Ops\n\n\nYou will: \n- call people\n- A&nbsp;B' } });
  await qi('t19neu02', cDet, 'tapline_details', 'tapline', { url: 'https://www.linkedin.com/jobs/view/gtm-engineer-2-at-t19-4498517224',
    fields: { t19: true, description: 'Sales & Ops\n\nYou will:\ncall people\nA B' } });
  await qi('t19neu03', cCur, 'apify_news', 'apify', { lane: 'L3', key: 'art:t19-neu', url: 'https://news-t19.test/a?id=7', fields: { t19: true, publisher: 'news-t19.test', description: 'GTM Engineer' } });
  const nq = Object.fromEntries((await q(`select * from v_bk_label_queue where blind_code like 't19neu%'`)).map(r => [r.blind_code, r]));
  const face = r => JSON.stringify([r.title, r.source_url, r.facts]);
  check('v_bk_label_queue: one job from two vendors shows the same link and text',
    face(nq.t19neu01) === face(nq.t19neu02) && nq.t19neu01.source_url === 'https://www.linkedin.com/jobs/view/4498517224/' &&
    nq.t19neu01.facts.description === 'Sales & Ops You will: call people A B', [nq.t19neu01, nq.t19neu02]);
  check('v_bk_label_queue: L3 shows no description, keeps the publisher and the full article link',
    !('description' in nq.t19neu03.facts) && nq.t19neu03.facts.publisher === 'news-t19.test' && nq.t19neu03.source_url === 'https://news-t19.test/a?id=7', nq.t19neu03);
  const nu = await one(`select bk_neutral_url('https://www.linkedin.com/posts/t19_x-activity-12-Ab?utm=1') as post, bk_neutral_url('https://de.linkedin.com/company/t19/') as co,
    bk_neutral_url('https://linkedin.com.t19.test/jobs/view/1') as fake, bk_neutral_url(null) as none, bk_neutral_text('  ') as blank, bk_neutral_text('a - b') as dash`);
  check('bk_neutral_url and bk_neutral_text: posts and company pages keep their path, look-alike hosts and nulls are left alone',
    nu.post === 'https://www.linkedin.com/posts/t19_x-activity-12-Ab/' && nu.co === 'https://www.linkedin.com/company/t19/' &&
    nu.fake === 'https://linkedin.com.t19.test/jobs/view/1' && nu.none === null && nu.blank === null && nu.dash === 'a - b', nu);
  await q('rollback to savepoint neu');

  // ---------- v_bk_fill -----------------------------------------------------------------
  const fill = await one(`select * from v_bk_fill where lane = 'L1' and arm = 'tapline_details'`);
  const cR2 = await call({ run: 't19-L1', qid: 'L1-Q02', lane: 'L1', provider: 'tapline', arm: 'tapline_details', credits: 4, items: 2 });
  await rich(cR2, 'tapline_details', 'tapline', 'r2a', { qid: 'L1-Q02', li: 't19-acme', domain: 'acme-t19.test', emp: 30, country: 'DE', fields: { t19: true, enriched_by: 'tapline_company', company_cached: true } });
  await rich(cR2, 'tapline_details', 'tapline', 'r2b', { qid: 'L1-Q02', li: 't19-acme', domain: 'acme-t19.test', emp: 30, country: 'DE', fields: { t19: true, enriched_by: 'tapline_company', company_cached: true } });
  const stD = await one(`select credits, reused_lookups, credits_nocache from v_bk_arm_stats where lane = 'L1' and arm = 'tapline_details'`);
  check('v_bk_arm_stats: a reused company page counts once per run and company (8 credits spent, 1 reused, 9 no-cache)',
    num(stD.credits) === 8 && Number(stD.reused_lookups) === 1 && num(stD.credits_nocache) === 9, stD);
  const scD = await one(`select usd_list from v_bk_scorecard where lane = 'L1' and arm = 'tapline_details'`);
  check('v_bk_scorecard prices tapline_details at the no-cache credits (9 x 0.00039 = 0.00351)', num(scD.usd_list) === 0.00351, scD);
  // a superseded call (a resumed run called that query again) is left out of cost and call stats, kept in the budget
  const bud0 = await one(`select spent from v_bk_budget where provider = 'tapline'`);
  const cSup = await call({ run: 't19-L1', qid: 'L1-Q03', lane: 'L1', provider: 'tapline', arm: 'tapline_details', credits: 50, items: 2 });
  await q(`update bk_calls set superseded = true where call_id = $1`, [cSup]);
  const stS = await one(`select calls, credits, credits_nocache from v_bk_arm_stats where lane = 'L1' and arm = 'tapline_details'`);
  const scS = await one(`select usd_list from v_bk_scorecard where lane = 'L1' and arm = 'tapline_details'`);
  const bud1 = await one(`select spent from v_bk_budget where provider = 'tapline'`);
  check('superseded calls: v_bk_arm_stats and v_bk_scorecard ignore them (8 credits, 9 no-cache), v_bk_budget still counts them (+50)',
    num(stS.credits) === 8 && num(stS.credits_nocache) === 9 && num(scS.usd_list) === 0.00351 && num(bud1.spent) - num(bud0.spent) === 50,
    { stS, scS, bud0, bud1 });
  await q(`delete from bk_calls where call_id = $1`, [cSup]);
  await q(`delete from bk_items where call_id = $1`, [cR2]);
  await q(`delete from bk_calls where call_id = $1`, [cR2]);
  check('v_bk_fill: tapline_details 3 rows, domain 100%, description 33.3%, follow-up 33.3%, avg fill 0.8',
    Number(fill.rows) === 3 && num(fill.domain_pct) === 100 && num(fill.description_pct) === 33.3 && num(fill.followup_pct) === 33.3 &&
    num(fill.fill_score_avg) === 0.8, fill);

  // ---------- labels: sample, blind queue, save ---------------------------------------------
  const ns = await one(`select bk_sample_for_labels('L1', 1) as n`);
  const lab = await q(`select l.blind_code, i.arm from bk_labels l join bk_items i using (item_id)`);
  check('bk_sample_for_labels(L1, 1): one item per rich arm, cheap arms and pilot left out',
    ns.n === 2 && lab.map(r => r.arm).sort().join() === 'apify_curious,tapline_details', { ns, lab });
  const ns2 = await one(`select bk_sample_for_labels('L1', 1) as n`);
  check('bk_sample_for_labels never re-samples a labeled item', ns2.n === 2 && (await one(`select count(*)::int as n from bk_labels`)).n === 4, ns2);
  const lq = await q(`select * from v_bk_label_queue`);
  check('v_bk_label_queue lists the 4 sampled items with 8-char blind codes', lq.length === 4 && lq.every(r => /^[0-9a-f]{8}$/.test(r.blind_code)), lq.length);
  const codeOf = async (arm) => (await q(`select l.blind_code from bk_labels l join bk_items i using (item_id) where i.arm = $1 order by l.blind_code`, [arm])).map(r => r.blind_code);
  const tapCodes = await codeOf('tapline_details'), apfCodes = await codeOf('apify_curious');
  const save = async (p) => (await one(`select bk_save_label($1::jsonb) as n`, [JSON.stringify(p)])).n;
  const s1 = await save({ blind_code: tapCodes[0], correct: false, relevant: 0, stale: false, masked: false, note: 't19 prelabel', labeled_by: 'claude_prelabel' });
  const s2 = await save({ blind_code: tapCodes[0], correct: true, relevant: 2, stale: false, masked: false, note: 't19 human' });
  const s3 = await save({ blind_code: tapCodes[0], correct: false, labeled_by: 'claude_prelabel' });
  const l1 = await one(`select * from bk_labels where blind_code = $1`, [tapCodes[0]]);
  check('bk_save_label: the human label replaces the pre-label, keeps it in prelabel, and a later pre-label is refused',
    s1 === 1 && s2 === 1 && s3 === 0 && l1.labeled_by === 'mohamed' && l1.correct === true && l1.relevant === 2 &&
    l1.prelabel && l1.prelabel.correct === false && l1.prelabel.note === 't19 prelabel' && l1.labeled_at !== null, { s1, s2, s3, l1 });
  const badBy = await err(`select bk_save_label('{"blind_code":"t19","labeled_by":"someone"}'::jsonb)`);
  check('bk_save_label refuses an unknown labeled_by', /bad labeled_by/.test(badBy), badBy);
  await save({ blind_code: tapCodes[1], correct: true, relevant: 1, stale: false });
  for (const c of apfCodes) await save({ blind_code: c, correct: false, relevant: 0 });

  // ---------- L2 golden quality --------------------------------------------------------------
  await q(`insert into bk_golden (lane, key, truth, source) values
    ('L2', 't19-g1', '{"domain":"d1-t19.test","employee_count":25,"country":"Germany"}', 't19'),
    ('L2', 't19-g2', '{"domain":"d2-t19.test","employee_count":300,"country":"France"}', 't19')`);
  const L2 = { run: 't19-L2', lane: 'L2' };
  const cT2 = await call({ ...L2, provider: 'tapline', arm: 'tapline_company', credits: 2, items: 2, ms: 2000 });
  const cA2 = await call({ ...L2, provider: 'apify', arm: 'apify_company', usd: 0.004, items: 1, ms: 30000 });
  await item(cT2, { ...L2, provider: 'tapline', arm: 'tapline_company', qid: 't19-g1', key: 'co:t19-g1', li: 't19-g1', domain: 'https://www.d1-t19.test', emp: 30, country: 'DE', fill: 1 });
  await item(cT2, { ...L2, provider: 'tapline', arm: 'tapline_company', qid: 't19-g2', key: 'co:t19-g2', li: 't19-g2', domain: 'wrong-t19.test', emp: 300, country: 'France', fill: 1 });
  await item(cA2, { ...L2, provider: 'apify', arm: 'apify_company', qid: 't19-g1', key: 'co:t19-g1', li: 't19-g1', domain: 'd1-t19.test', emp: 60, country: 'Germany', fill: 0.9 });
  const qa = Object.fromEntries((await q(`select * from v_bk_quality`)).map(r => [r.lane + '/' + r.arm, r]));
  const t2 = qa['L2/tapline_company'], a2 = qa['L2/apify_company'];
  check('v_bk_quality L2: Tapline domain 0.5, size band 1, country 1 (DE = Germany); Apify domain 0.5, size 0, country 0.5 (missing = miss)',
    num(t2.domain_exact) === 0.5 && num(t2.size_band_match) === 1 && num(t2.country_match) === 1 && Number(t2.n_golden) === 2 &&
    num(a2.domain_exact) === 0.5 && num(a2.size_band_match) === 0 && num(a2.country_match) === 0.5, { t2, a2 });
  const qd = await one(`select bk_queue_golden_disagreements('L2', 15) as n`);
  const qd2 = await one(`select bk_queue_golden_disagreements('L2', 15) as n`);
  const qdItem = await one(`select i.arm, i.entity_key from bk_labels l join bk_items i using (item_id) where i.lane = 'L2'`);
  check('golden size disagreements go to the label queue once: only Apify g1 (60 = 51-200 vs golden 25 = 11-50)',
    qd.n === 1 && qd2.n === 0 && qdItem.arm === 'apify_company' && qdItem.entity_key === 'co:t19-g1', { qd, qd2, qdItem });
  await q(`delete from bk_labels where item_id in (select item_id from bk_items where lane = 'L2')`);
  const t1q = qa['L1/tapline_details'], a1q = qa['L1/apify_curious'];
  check('v_bk_quality L1: labels from the user count (Tapline precision 1.0 from 2, Apify 0.0 from 2, relevance 0.75 / 0)',
    num(t1q.precision) === 1 && Number(t1q.n_labels) === 2 && num(t1q.relevance) === 0.75 && num(a1q.precision) === 0 && Number(a1q.n_labels) === 2 && num(a1q.relevance) === 0, { t1q, a1q });

  // ---------- which labels count: the user's and Claude's checked ones, never an unchecked one ----------
  await q('savepoint cnt');
  const ql = async (arm) => one(`select n_labels::int, n_claude_labels::int, n_prelabels::int, precision::float8 as p, relevance::float8 as r, masked_rate::float8 as m from v_bk_quality where lane = 'L1' and arm = $1`, [arm]);
  await q(`update bk_labels set correct = null, relevant = null, stale = null, masked = null, note = null, labeled_by = null, prelabel = null where blind_code = any($1)`, [tapCodes]);
  const c0 = await ql('tapline_details');
  await save({ blind_code: tapCodes[0], correct: true, relevant: 2, stale: false, masked: false, labeled_by: 'claude_prelabel' });
  await save({ blind_code: tapCodes[1], correct: null, relevant: 0, stale: null, masked: true, note: 'Not checked', labeled_by: 'claude_prelabel' });
  const c1 = await ql('tapline_details');
  check('a label by Claude counts and is shown as Claude\'s; an unchecked item (correct empty) changes nothing, not even relevance',
    c0.n_labels === 0 && c0.p === null && c1.n_labels === 1 && c1.n_claude_labels === 1 && c1.n_prelabels === 2 && c1.p === 1 && c1.r === 1 && c1.m === 0, { c0, c1 });
  await save({ blind_code: tapCodes[0], correct: false, relevant: 0, stale: false, masked: false });
  const c2 = await ql('tapline_details'), cs = await one(`select n_labels::int, n_claude_labels::int from v_bk_scorecard where arm = 'tapline_details' and lane = 'L1'`);
  check('a user label replaces Claude\'s: counted once, no longer Claude\'s, and the scorecard shows the same split',
    c2.n_labels === 1 && c2.n_claude_labels === 0 && c2.p === 0 && cs.n_labels === 1 && cs.n_claude_labels === 0, { c2, cs });
  const bc = await one(`select bk_label_counts('mohamed', true) as a, bk_label_counts('claude_prelabel', false) as b, bk_label_counts('claude_prelabel', null) as c, bk_label_counts(null, true) as d, bk_label_counts('someone', true) as e`);
  check('bk_label_counts: needs a known labeler and a verdict; wrong is a verdict', bc.a && bc.b && bc.c === false && bc.d === false && bc.e === false, bc);
  await q('rollback to savepoint cnt');

  // ---------- L4 golden quality --------------------------------------------------------------
  // Matching is on the person key of full_name (ADR-149 L4 note), never on the profile slug: the Apify arm
  // returns opaque profile ids, so its "good" row has a different slug and still hits.
  await q(`insert into bk_golden (lane, key, truth, source) values
    ('L4', 't19-acc',  '{"people":[{"slug":"t19-good","full_name":"Zoë Gööd","status":"used_in_outreach"},{"slug":"t19-rej","full_name":"Rex Reject","status":"rejected"}]}', 't19'),
    ('L4', 't19-acc2', '{"people":[{"slug":"t19-good2","full_name":"Gil Second","status":"used_in_outreach"}]}', 't19')`);
  const L4 = { run: 't19-L4', lane: 'L4' };
  const cT4 = await call({ ...L4, provider: 'tapline', arm: 'tapline_people', credits: 11, items: 2 });
  const cA4 = await call({ ...L4, provider: 'apify', arm: 'apify_people', usd: 0.03, items: 3 });
  const p4 = { ...L4, qid: 't19-acc', li: 't19-acc', cm: 'T19 Acc' };
  await item(cT4, { ...p4, provider: 'tapline', arm: 'tapline_people', key: 'in:t19-rej',  person: 'Rex Reject (He/Him)', fields: { t19: 1, rank: 1 } });
  await item(cT4, { ...p4, provider: 'tapline', arm: 'tapline_people', key: 'in:t19-good', person: 'Dr. Zoe Anne Good, PhD', fields: { t19: 1, rank: 2 } });
  await item(cA4, { ...p4, provider: 'apify', arm: 'apify_people', li: '9912345', key: 'in:t19-other', person: 'Other Person', fields: { t19: 1, rank: 2 } });
  await item(cA4, { ...p4, provider: 'apify', arm: 'apify_people', li: '9912345', key: 'in:acwaat19good', person: 'ZOE GOOD', fields: { t19: 1, rank: 1 } });
  await item(cA4, { ...L4, provider: 'apify', arm: 'apify_people', qid: 't19-acc2', li: 't19-acc2', cm: 'T19 Acc2', key: 'in:acwaat19g2', person: 'G. Second', fields: { t19: 1, rank: 1 } });
  const qa4 = Object.fromEntries((await q(`select * from v_bk_quality where lane = 'L4'`)).map(r => [r.arm, r]));
  check('v_bk_quality L4 on names: rejected ranked first loses hit@1 (Tapline 0 / 0.5 / rej 0.5), Apify 0.5 / 0.5 / 0 (an unlabeled initial does not count)',
    num(qa4.tapline_people.hit_at_1) === 0 && num(qa4.tapline_people.hit_at_3) === 0.5 && num(qa4.tapline_people.rejected_first) === 0.5 &&
    num(qa4.apify_people.hit_at_1) === 0.5 && num(qa4.apify_people.hit_at_3) === 0.5 && num(qa4.apify_people.rejected_first) === 0, qa4);
  const ov4 = await one(`select * from v_bk_overlap where lane = 'L4' and query_id = 't19-acc'`);
  check('v_bk_overlap L4 compares company_match + person key (different slugs and company ids): 1 shared of 3 -> 0.33',
    num(ov4.jaccard) === 0.33 && Number(ov4.both_n) === 1, ov4);
  const qn = await one(`select bk_queue_name_ambiguous() as n`), qn2 = await one(`select bk_queue_name_ambiguous() as n`);
  const lq4 = await one(`select v.blind_code, v.facts from v_bk_label_queue v where v.lane = 'L4'`);
  check('ambiguous L4 names go to the label queue once (only the initial), with the person name and a check against the golden contact',
    qn.n === 1 && qn2.n === 0 && lq4?.facts?.person_name === 'G. Second' && /golden contact Gil Second/.test(lq4?.facts?.check || ''), { qn, qn2, lq4 });
  await save({ blind_code: lq4.blind_code, correct: true, stale: false });
  const qa4b = Object.fromEntries((await q(`select * from v_bk_quality where lane = 'L4'`)).map(r => [r.arm, r]));
  check('a human label that confirms the ambiguous name turns it into a hit (Apify hit@1 1.0)',
    num(qa4b.apify_people.hit_at_1) === 1 && num(qa4b.apify_people.hit_at_3) === 1 && num(qa4b.tapline_people.hit_at_1) === 0, qa4b);
  await q(`delete from bk_labels where item_id in (select item_id from bk_items where lane = 'L4')`);

  // ---------- L5 golden quality --------------------------------------------------------------
  await q(`insert into bk_golden (lane, key, truth, source) values
    ('L5', 't19-ca',    '{"title":"Head of Sales","company_name":"T19 Acme GmbH","domain":"acme-t19.test","status":"used_in_outreach"}', 't19'),
    ('L5', 't19-cleft', '{"title":"CEO","company_name":"T19 OldCo","domain":"oldco-t19.test","status":"left_company"}', 't19')`);
  const L5 = { run: 't19-L5', lane: 'L5' };
  const cT5 = await call({ ...L5, provider: 'tapline', arm: 'tapline_profile', credits: 4, items: 2 });
  const cA5 = await call({ ...L5, provider: 'apify', arm: 'apify_profile', usd: 0.008, items: 2 });
  await item(cT5, { ...L5, provider: 'tapline', arm: 'tapline_profile', qid: 't19-ca',    key: 'in:t19-ca',    title: 'Head of Sales', name: 'T19 Acme' });
  await item(cT5, { ...L5, provider: 'tapline', arm: 'tapline_profile', qid: 't19-cleft', key: 'in:t19-cleft', title: 'Founder', name: 'T19 NewCo Ltd' });
  await item(cA5, { ...L5, provider: 'apify', arm: 'apify_profile', qid: 't19-ca',    key: 'in:t19-ca',    title: null, name: 'T19 Acme GmbH' });
  await item(cA5, { ...L5, provider: 'apify', arm: 'apify_profile', qid: 't19-cleft', key: 'in:t19-cleft', title: 'CEO', name: 'T19 OldCo' });
  const qa5 = Object.fromEntries((await q(`select * from v_bk_quality where lane = 'L5'`)).map(r => [r.arm, r]));
  check('v_bk_quality L5: Tapline title 1, employer 1, left_company detected; Apify title masked (0), employer 1, left missed',
    num(qa5.tapline_profile.title_match) === 1 && num(qa5.tapline_profile.employer_match) === 1 && num(qa5.tapline_profile.left_detected) === 1 &&
    num(qa5.apify_profile.title_match) === 0 && num(qa5.apify_profile.title_masked) === 1 && num(qa5.apify_profile.employer_match) === 1 &&
    num(qa5.apify_profile.left_detected) === 0 && num(qa5.apify_profile.false_left) === 0, qa5);

  // ---------- L3 known-trigger recall ---------------------------------------------------------
  const d = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
  const d2 = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10);
  const dOld = new Date(Date.now() - 200 * 864e5).toISOString().slice(0, 10);
  await q(`insert into bk_golden (lane, key, truth, source) values
    ('L3', 't19-co3', $1::jsonb, 't19'), ('L3', 't19-co9', $2::jsonb, 't19')`,
    [JSON.stringify({ signal_url: 'https://news.test/t19-a', signal_date: d }), JSON.stringify({ signal_url: 'https://news.test/t19-z', signal_date: d })]);
  await q(`insert into bk_golden (lane, key, truth, source) values ('L3', 't19-co4', $1::jsonb, 't19')`, [JSON.stringify({ signal_url: 'x', signal_date: dOld })]);
  await q(`update bk_runs set summary = '{"inputs":["t19-co3","t19-co4"]}' where run_id = 't19-L3'`);
  const L3 = { run: 't19-L3', lane: 'L3' };
  const cTn = await call({ ...L3, provider: 'tapline', arm: 'tapline_news', credits: 5, items: 1 });
  const cAn = await call({ ...L3, provider: 'apify', arm: 'apify_news', usd: 0.0069, items: 1 });
  await item(cAn, { ...L3, provider: 'apify', arm: 'apify_news', qid: 't19-co3', li: 't19-co3', key: 'url:t19-1', url: 'http://www.news.test/t19-a/', posted: d });
  await item(cTn, { ...L3, provider: 'tapline', arm: 'tapline_news', qid: 't19-co3', li: 't19-co3', key: 'url:t19-2', url: 'https://other.test/t19', posted: d2,
    fields: { t19: true, date_approx: true, date_raw: '8 days ago' } });
  await item(cTn, { ...L3, provider: 'tapline', arm: 'tapline_posts', qid: 't19-co3', li: 't19-co3', key: 'url:t19-3', url: 'https://www.linkedin.com/posts/t19', posted: today });
  const qa3 = Object.fromEntries((await q(`select * from v_bk_quality where lane = 'L3'`)).map(r => [r.arm, r]));
  check('v_bk_quality L3: 1 known in-window trigger of an input company; same URL is a hit; an approximate date is not (yet)',
    Number(qa3.apify_news.n_known_triggers) === 1 && num(qa3.apify_news.trigger_recall) === 1 && num(qa3.tapline_news.trigger_recall) === 0 &&
    num(qa3.tapline_posts.trigger_recall) === 0 && Number(qa3.tapline_news.approx_dates_unconfirmed) === 1, qa3);
  let sc3 = Object.fromEntries((await q(`select * from v_bk_scorecard where lane = 'L3'`)).map(r => [r.arm, r]));
  check('scorecard L3: an unconfirmed approximate date is not in-window (0 useful); Tapline cost is the full 5 credits per Brave call',
    num(sc3.tapline_news.useful) === 0 && num(sc3.tapline_news.usd_list) === 0.00195 && sc3.tapline_news.cost_per_useful === null, sc3.tapline_news);
  const apxItem = (await one(`select item_id from bk_items where entity_key = 'url:t19-2'`)).item_id;
  await q(`insert into bk_labels (item_id, blind_code, correct, relevant, stale, labeled_by, labeled_at) values ($1, 't19lab01', true, 2, false, 'mohamed', now())`, [apxItem]);
  const qa3b = Object.fromEntries((await q(`select * from v_bk_quality where lane = 'L3'`)).map(r => [r.arm, r]));
  sc3 = Object.fromEntries((await q(`select * from v_bk_scorecard where lane = 'L3'`)).map(r => [r.arm, r]));
  await q(`update bk_labels set labeled_by = 'claude_prelabel' where blind_code = 't19lab01'`);
  const claudeOk = await one(`select approx_dates_unconfirmed::int as n, trigger_recall::float8 as r from v_bk_quality where lane = 'L3' and arm = 'tapline_news'`);
  await q(`update bk_labels set correct = null where blind_code = 't19lab01'`);
  const claudeOpen = await one(`select approx_dates_unconfirmed::int as n, trigger_recall::float8 as r from v_bk_quality where lane = 'L3' and arm = 'tapline_news'`);
  await q(`update bk_labels set correct = true, labeled_by = 'mohamed' where blind_code = 't19lab01'`);
  check('an approximate date is confirmed by a checked label from Claude, not by an unchecked one', claudeOk.n === 0 && claudeOk.r === 1 && claudeOpen.n === 1 && claudeOpen.r === 0, { claudeOk, claudeOpen });
  check('after a confirming human label the approximate date counts: recall 1, 1 useful article at 5 credits (0.00195 USD each)',
    num(qa3b.tapline_news.trigger_recall) === 1 && Number(qa3b.tapline_news.approx_dates_unconfirmed) === 0 &&
    num(sc3.tapline_news.useful) === 1 && num(sc3.tapline_news.cost_per_useful) === 0.00195, { q: qa3b.tapline_news, s: sc3.tapline_news });
  await q(`update bk_items set fields = fields || '{"filter_pass": false}'::jsonb where entity_key = 'url:t19-2'`);
  await q(`update bk_items set fields = fields || '{"filter_pass": true}'::jsonb where entity_key = 'url:t19-1'`);
  const qa3c = Object.fromEntries((await q(`select * from v_bk_quality where lane = 'L3'`)).map(r => [r.arm, r]));
  check('soft post-filter is a second view: unfiltered precision stays 1.0, precision_filtered empty, pass rate 0 (Tapline) and 1 (Apify)',
    num(qa3c.tapline_news.precision) === 1 && qa3c.tapline_news.precision_filtered === null && num(qa3c.tapline_news.filter_pass_rate) === 0 &&
    num(qa3c.apify_news.filter_pass_rate) === 1 && qa3c.tapline_posts.filter_pass_rate === null, { t: qa3c.tapline_news, a: qa3c.apify_news });
  await q(`update bk_items set fields = fields - 'filter_pass' where entity_key in ('url:t19-1', 'url:t19-2')`);
  await q(`delete from bk_labels where blind_code = 't19lab01'`);

  // ---------- scorecard ------------------------------------------------------------------------
  let sc = await q(`select * from v_bk_scorecard`);
  const S = () => Object.fromEntries(sc.map(r => [r.lane + '/' + r.arm, r]));
  let s = S();
  check('v_bk_scorecard: one row per arm (L1 4, L2 2, L3 3, L4 2, L5 2), totals 0 to 100',
    sc.length === 13 && sc.every(r => r.total === null || (num(r.total) >= 0 && num(r.total) <= 100.0001)), sc.map(r => [r.lane, r.arm, r.total]));
  check('v_bk_scorecard: L1 brackets cheap (basic, valig) and rich (details, curious); pilot spend left out',
    s['L1/tapline_basic'].bracket === 'cheap' && s['L1/apify_valig'].bracket === 'cheap' && s['L1/tapline_details'].bracket === 'rich' &&
    s['L1/apify_curious'].bracket === 'rich' && num(s['L1/apify_curious'].usd_list) === 0.02, s['L1/apify_curious']);
  check('v_bk_scorecard: precision under 70% cannot win (apify_curious 0.0 -> not eligible; tapline_details wins rich)',
    s['L1/apify_curious'].eligible === false && s['L1/apify_curious'].is_winner === false && s['L1/tapline_details'].is_winner === true, [s['L1/apify_curious'], s['L1/tapline_details']]);
  check('v_bk_scorecard: fewer than 20 labels is indicative; L1 yield basis is the pre-gate before promotion',
    s['L1/tapline_details'].indicative === true && s['L1/tapline_details'].yield_basis === 'pregate' && num(s['L1/tapline_details'].yield) === 1, s['L1/tapline_details']);
  check('v_bk_scorecard: tapline_posts costs the L2 company call per L3 input (2 inputs x 1 credit = 0.00078 USD list)',
    num(s['L3/tapline_posts'].usd_list) === 0.00078 && s['L3/tapline_posts'].ok_pct !== null, s['L3/tapline_posts']);
  const winners = await q(`select lane, bracket, count(*) filter (where is_winner)::int as w, bool_or(eligible) as any_ok from v_bk_scorecard group by 1, 2`);
  check('v_bk_scorecard: exactly one winner per lane and bracket', winners.every(r => r.w === (r.any_ok ? 1 : 0)), winners);

  // ---------- freeze of round 1 (db/s19_freeze_round1.sql) ----------------------------------------
  const nd = await one(`select bk_norm_domain('https://bit.ly/3abc') as a, bk_norm_domain('linktr.ee/x') as b, bk_norm_domain('http://wa.me/1') as c,
    bk_norm_domain('habit.ly') as d, bk_norm_domain('https://www.bit.ly.t19.test/x') as e`);
  check('bk_norm_domain: link shorteners are not a domain, look-alike hosts still are',
    nd.a === null && nd.b === null && nd.c === null && nd.d === 'habit.ly' && nd.e === 'bit.ly.t19.test', nd);
  await rich(cCur, 'apify_curious', 'apify', 'short', { li: 't19-short', domain: 'https://bit.ly/t19', emp: 20, country: 'Spain', industry: 'Software' });
  const ps = await one(`select has_domain, qualified_new from v_bk_pregate where company_li = 't19-short'`);
  check('v_bk_pregate: a company whose website is a link shortener has no domain and is not qualified', ps.has_domain === false && ps.qualified_new === false, ps);
  // a third contact whose profile URL changed: asked for t19-moved, the actor answered with t19-moved-new
  await q(`insert into bk_golden (lane, key, truth, source) values ('L5', 't19-moved', '{"title":"CEO","company_name":"T19 Moved","status":"used_in_outreach"}', 't19')`);
  await item(cA5, { ...L5, provider: 'apify', arm: 'apify_profile', qid: 't19-moved-new', key: 'in:t19-moved-new', title: 'CEO', name: 'T19 Moved' });
  await q(`insert into bk_raw (call_id, item, is_person) values ($1, '{"t19":1,"publicIdentifier":"T19-moved-new","originalQuery":{"url":"https://www.linkedin.com/in/t19-moved/"}}', true)`, [cA5]);
  await q(`delete from bk_labels where item_id in (select item_id from bk_items where lane = 'L3')`);
  const frOpen = await err(freeze);
  check('freeze refuses while a run is open', /still open/.test(frOpen), frOpen);
  await q(`update bk_runs set status = 'done'`);
  await q(`update bk_runs set round = 2 where run_id = 't19-L1'`);
  const frR2 = await err(freeze);
  check('freeze refuses once round 2 exists', /round 2/.test(frR2), frR2);
  await q(`update bk_runs set round = 1 where run_id = 't19-L1'`);
  const scPre = await one(`select useful, cost_per_useful from v_bk_scorecard where lane = 'L1' and arm = 'tapline_details'`);
  const l1Before = (await one(`select count(*)::int as n from bk_labels l join bk_items i using (item_id) where i.lane = 'L1'`)).n;
  await q(freeze);
  const snap = async () => JSON.stringify([await q(`select * from bk_shortlist order by rank_no`), await q(`select item_id, blind_code from bk_labels order by 1`),
    await q(`select item_id, entity_key from bk_items order by 1`)]);
  const snap1 = await snap();
  const sl = await q(`select * from bk_shortlist order by rank_no`);
  check('freeze: shortlist holds acme first (title match 2, both providers) then unk; no far, big, old, no-domain or shortener row',
    sl.map(r => r.company_domain).join() === 'acme-t19.test,unk-t19.test' && sl[0].rank_no === 1 && sl[0].title_match === 2 &&
    sl[0].providers.join() === 'apify,tapline' && sl[0].qualified_arms.join() === 'apify_curious,tapline_details' && sl[1].providers.join() === 'apify', sl);
  const lf = Object.fromEntries((await q(`select i.lane, count(*)::int as n from bk_labels l join bk_items i using (item_id) group by 1`)).map(r => [r.lane, r.n]));
  const l3n = await one(`select sum(least(n, 20))::int as n from (select count(*) as n from bk_items where lane = 'L3' group by arm) x`);
  check('freeze: L3 gets its sample, L2 its size disagreement, L1 already had labels and gets no second sample',
    lf.L3 === l3n.n && lf.L2 === 1 && lf.L1 === l1Before, { lf, l3n, l1Before });
  const mv = await one(`select count(*) filter (where entity_key = 'in:t19-moved')::int as a, count(*) filter (where entity_key = 'in:t19-moved-new')::int as b from bk_items where lane = 'L5'`);
  check('freeze: the L5 row with a changed profile URL is matched to the contact asked for', mv.a === 1 && mv.b === 0, mv);
  await q(freeze);
  check('freeze: a second run changes nothing', (await snap()) === snap1);

  // ---------- shortlist correction (db/s19_shortlist_industry_fix.sql) ----------------------------
  await q(shortlistFix);
  check('shortlist fix: without a company page nothing changes', (await snap()) === snap1);
  await q('savepoint slf');
  await rich(cDet, 'tapline_details', 'tapline', 'acmepg', { li: 't19-acme', name: 'T19 Acme', domain: 'acme-t19.test', emp: 30, country: 'DE', industry: 'IT Services', title: 'GTM Engineer', fields: pageF });
  await rich(cDet, 'tapline_details', 'tapline', 'unkpg', { li: 't19-unk', domain: 'unk-t19.test', emp: 15, industry: 'Staffing and Recruiting', fields: pageF });
  await q(`update bk_shortlist set qualified_arms = '{tapline_details}' where company_domain = 'acme-t19.test'`);
  await q(shortlistFix);
  const sf = await q(`select * from bk_shortlist order by rank_no`);
  check('shortlist fix: the recruiter is marked, not deleted; ranks stay; an arm that now passes is added',
    sf.length === 2 && sf[0].company_domain === 'acme-t19.test' && sf[0].excluded === null && sf[0].industry === 'IT Services' &&
    sf[0].qualified_arms.join() === 'apify_curious,tapline_details' && sf[1].company_domain === 'unk-t19.test' && sf[1].rank_no === 2 &&
    sf[1].excluded === 'page_industry' && sf[1].industry === 'Staffing and Recruiting', sf);
  const sfSnap = await snap();
  await q(shortlistFix);
  check('shortlist fix: a second run changes nothing', (await snap()) === sfSnap);
  await q('rollback to savepoint slf');

  // downstream: promote acme (found by both rich arms), then the engine writes it at 70
  await q(`insert into bk_promoted (company_domain, company_li, providers, arms) values ('acme-t19.test', 't19-acme', '{apify,tapline}', '{apify_curious,tapline_details}')`);
  await q(`insert into accounts (account_id, company_name, domain, status, final_score, source) values ('t19_acme', 'T19 Acme', 'acme-t19.test', 'new', 70, 'bakeoff_s19')`);
  const dn = await q(`select * from v_bk_downstream`);
  check('v_bk_downstream: provider set apify+tapline, 1 promoted, written at 60+ and 65+',
    dn.length === 1 && dn[0].provider_set === 'apify+tapline' && Number(dn[0].promoted) === 1 && Number(dn[0].written_60) === 1 && Number(dn[0].written_65) === 1, dn);
  sc = await q(`select * from v_bk_scorecard`); s = S();
  check('v_bk_scorecard: after promotion the L1 yield is accounts written at 65+ per arm',
    s['L1/tapline_details'].yield_basis === 'downstream_65' && num(s['L1/tapline_details'].yield) === 1 && num(s['L1/apify_curious'].yield) === 1, [s['L1/tapline_details'], s['L1/apify_curious']]);

  const pnew = Object.fromEntries((await q(`select distinct company_li, is_new from v_bk_pregate where company_li in ('t19-acme', 't19-old')`)).map(r => [r.company_li, r.is_new]));
  const tdAfter = s['L1/tapline_details'];
  check('promotion does not change the pre-gate or the L1 cost per useful result (acme stays new, old stays known)',
    pnew['t19-acme'] === true && pnew['t19-old'] === false && Number(tdAfter.useful) === Number(scPre.useful) && num(tdAfter.cost_per_useful) === num(scPre.cost_per_useful), { pnew, scPre, tdAfter });
  const frPro = await err(freeze);
  check('freeze refuses after promotion', /already promoted/.test(frPro), frPro);
  const sfPro = await err(shortlistFix);
  check('shortlist fix refuses after promotion', /already promoted/.test(sfPro), sfPro);

  // tie rule: L2 rebuilt so Tapline scores a little higher but costs 10% more per useful result -> Apify wins
  await q(`delete from bk_items where lane = 'L2'; delete from bk_calls where lane = 'L2'; delete from bk_golden where lane = 'L2'`);
  await q(`insert into bk_golden (lane, key, truth, source) values ('L2', 't19-tie', '{"domain":"tie-t19.test","employee_count":20,"country":"Germany"}', 't19')`);
  const cT2b = await call({ ...L2, provider: 'tapline', arm: 'tapline_company', credits: 11, items: 1, ms: 1000 });
  const cA2b = await call({ ...L2, provider: 'apify', arm: 'apify_company', usd: 0.0039, items: 1, ms: 1000 });
  await item(cT2b, { ...L2, provider: 'tapline', arm: 'tapline_company', qid: 't19-tie', key: 'co:t19-tie', li: 't19-tie', domain: 'tie-t19.test', emp: 20, country: 'Germany', fill: 1.0 });
  await item(cA2b, { ...L2, provider: 'apify', arm: 'apify_company', qid: 't19-tie', key: 'co:t19-tie', li: 't19-tie', domain: 'tie-t19.test', emp: 20, country: 'Germany', fill: 0.9 });
  sc = await q(`select * from v_bk_scorecard where lane = 'L2'`); s = S();
  const tT = s['L2/tapline_company'], tA = s['L2/apify_company'];
  check('v_bk_scorecard tie rule: Tapline 98.2 vs Apify 98.0 is within 5 points, so the cheaper Apify arm wins',
    near(tT.total, 98.2, 0.051) && near(tA.total, 98.0, 0.051) && tA.is_winner === true && tT.is_winner === false && tA.tie === true, [tT, tA]);
} catch (e) {
  failed++;
  console.log('ERROR ' + (e.message || e) + (e.query ? '  in: ' + String(e.query).slice(0, 300) : ''));
} finally {
  await q('rollback');
  console.log('test rows rolled back');
}

console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
await close();
process.exit(failed ? 1 : 0);
