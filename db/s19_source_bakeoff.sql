-- =====================================================================
-- Personal GTM Engine: Sprint 19 source bake-off, Tapline vs Apify (ADR-146 to ADR-152)
-- Lab tables only: nothing here is read by the engine, the Sheet sync or HubSpot.
-- Additive, one transaction, safe to re-run. Run on branch s19-test first, then production.
-- What it adds:
--   bk_queries (seeded with the 10 frozen L1 queries), bk_runs, bk_calls, bk_raw, bk_items,
--   bk_golden, bk_labels, bk_promoted, bk_shortlist, bk_budget, bk_prices, bk_country_tz
--   bk_guard(), bk_sample_for_labels(), bk_queue_golden_disagreements(), bk_save_label(), bk_strip_person(),
--   bk_purge_person_raw()
--   bk_queue_name_ambiguous()
--   helpers bk_norm_domain(), bk_norm_name(), bk_norm_url(), bk_size_band(), bk_place(),
--     bk_country_norm(), bk_title_strength(), bk_same_company(), bk_person_key(), bk_person_ambiguous(),
--     bk_neutral_url(), bk_neutral_text(), bk_label_counts()
--   views v_bk_budget, v_bk_inputs, v_bk_arm_stats, v_bk_overlap, v_bk_fill, v_bk_pregate,
--     v_bk_quality, v_bk_downstream, v_bk_scorecard, v_bk_label_queue
-- Golden sets are filled by db/s19_golden.sql (code only; the rows never enter the repo).
--
-- Conventions the n8n workflows follow (Phase B and C):
--   bk_runs.kind      'pilot' runs count against the budget but are left out of every evaluation view.
--   bk_runs.summary   'inputs' = array of input keys for the lane (company slugs for L2 to L4, profile slugs for L5).
--   bk_items.query_id L1: bk_queries id. L2 to L4: the input company slug. L5: the input profile slug.
--   bk_items.country  company HQ country (not the job location, which goes to fields.location).
--   bk_items.fields   provider-neutral keys: description, location, publisher, rank (L4 position, 1 = first),
--                     enriched_by ('tapline_company' when the L1 rich follow-up filled the firmographics),
--                     company_cached (round 2 reused an earlier round's company page: scored at 1 credit, not spent),
--                     date_approx + date_raw (posted_at derived from a relative age such as "3 days ago").
--   Approximate dates count in no freshness metric until a human label (correct, not stale) confirms the item.
-- =====================================================================
begin;

-- 1. Tables -------------------------------------------------------------
create table if not exists bk_queries (
  query_id   text primary key,                 -- 'L1-Q01'
  lane       text not null check (lane in ('L1','L2','L3','L4','L5')),
  label      text not null,
  params     jsonb not null,                   -- provider-neutral: {keywords, location, posted_within, depth}
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists bk_runs (
  run_id      text primary key,                -- 'bk-20261203-L1-r1'
  lane        text not null,
  round       int not null default 1,
  arms        text[] not null,
  kind        text not null default 'main' check (kind in ('main','pilot')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running','done','failed','stopped_budget')),
  summary     jsonb not null default '{}'::jsonb   -- inputs, balances before/after, reconciliation deltas
);

create table if not exists bk_calls (
  call_id        bigserial primary key,
  run_id         text not null references bk_runs(run_id),
  query_id       text,
  lane           text not null,
  provider       text not null check (provider in ('tapline','apify')),
  arm            text not null,
  target         text not null,                -- endpoint path or actor id
  request        jsonb not null,               -- exact params / actor input sent
  page           int not null default 1,
  http_status    int,
  ok             boolean not null default false,
  error          text,
  latency_ms     int,
  items_returned int not null default 0,
  credits        numeric not null default 0,   -- Tapline credits charged (0 on failure or 404)
  usd_actual     numeric not null default 0,   -- Apify usageTotalUsd
  apify_run_id   text,
  called_at      timestamptz not null default now()
);
create index if not exists bk_calls_run_idx on bk_calls (run_id, arm);

create table if not exists bk_raw (
  raw_id    bigserial primary key,
  call_id   bigint not null references bk_calls(call_id) on delete cascade,
  item      jsonb not null,
  is_person boolean not null default false     -- L4/L5 payloads, purged at close-out (ADR-151)
);
create index if not exists bk_raw_call_idx on bk_raw (call_id);

create table if not exists bk_items (
  item_id        bigserial primary key,
  call_id        bigint not null references bk_calls(call_id) on delete cascade,
  run_id         text not null,
  lane           text not null,
  provider       text not null,
  arm            text not null,
  query_id       text,
  entity_key     text not null,                -- L1 job:<id>, L2 co:<slug>, L3 url:<url>, L4/L5 in:<slug>
  company_name   text,
  company_li     text,                         -- LinkedIn company slug, lowercase
  company_domain text,
  employee_count int,
  country        text,
  industry       text,
  title          text,                         -- job title, article title or person title
  person_name    text,
  posted_at      date,
  source_url     text,
  fields         jsonb not null default '{}'::jsonb,
  fill_score     numeric,                      -- share of the lane's canonical fields present
  created_at     timestamptz not null default now(),
  unique (run_id, arm, entity_key)
);
create index if not exists bk_items_company_idx on bk_items (lane, company_li);
-- L4: the cleaned company name the people search used (match_name). Overlap keys on it, not on the
-- provider's company id, which differs between arms (slug on one, numeric id on the other).
alter table bk_items add column if not exists company_match text;
-- A resumed run re-calls a query whose first calls were cut off by a crash; the old calls are marked superseded.
-- Evaluation views and the runner skip them; the budget guard and v_bk_budget still count them (the spend was real).
alter table bk_calls add column if not exists superseded boolean not null default false;

create table if not exists bk_golden (
  lane   text not null,
  key    text not null,
  truth  jsonb not null,
  source text not null,
  primary key (lane, key)
);

create table if not exists bk_labels (
  item_id    bigint primary key references bk_items(item_id) on delete cascade,
  blind_code text not null unique,
  correct    boolean,                          -- facts match the source page
  relevant   smallint check (relevant between 0 and 2),  -- ICP fit: 0 none, 1 maybe, 2 strong
  stale      boolean,                          -- closed posting, out-of-window news, left company
  masked     boolean,                          -- source hid the field (logged-out LinkedIn)
  note       text,
  labeled_by text check (labeled_by in ('mohamed','claude_prelabel')),
  labeled_at timestamptz,
  prelabel   jsonb                             -- Claude's proposal, kept when the human label replaces it
);

-- Companies appended to the seed_accounts tab by the promotion step (section 9.4)
create table if not exists bk_promoted (
  company_domain text primary key,             -- bk_norm_domain() form
  company_li     text,
  providers      text[] not null,              -- sorted: every provider whose L1 rows returned the company
  arms           text[] not null,
  promoted_at    timestamptz not null default now()
);

-- Round 1 companies that passed the pre-gates, frozen by db/s19_freeze_round1.sql before promotion. Promotion takes
-- the top of it. Kept apart from bk_promoted, because any row there switches the L1 yield to downstream results.
create table if not exists bk_shortlist (
  company_domain text primary key,             -- bk_norm_domain() form
  rank_no        int not null unique,          -- title match, then size closeness to 10 to 50 people (plan 9.4)
  company_li     text,
  company_name   text,
  providers      text[] not null,              -- sorted: every provider whose L1 rows returned the company
  arms           text[] not null,              -- every L1 arm that returned it
  qualified_arms text[] not null,              -- rich arms whose own row passed the pre-gates
  employee_count int,
  country        text,
  industry       text,
  best_title     text,
  best_posted    date,
  title_match    int,
  size_gap       int,
  excluded       text,                         -- why a frozen company must not be promoted; null = still eligible
  frozen_at      timestamptz not null default now()
);
alter table bk_shortlist add column if not exists excluded text;

create table if not exists bk_budget (
  provider text primary key,
  cap      numeric not null,
  unit     text not null
);
-- The file is the source of truth for the caps: raising one means editing this line plus an ADR note.
insert into bk_budget values ('tapline', 2500, 'credits'), ('apify', 3.00, 'usd')
on conflict (provider) do update set cap = excluded.cap;

create table if not exists bk_prices (
  key text primary key, usd numeric not null, note text not null
);
insert into bk_prices values
  ('tapline_credit_list', 0.00039, 'Starter $39 / 100,000 credits, tapline.sh/pricing 2026-12-01'),
  ('tapline_credit_payg', 0.0018,  'Pay as you go $9 / 5,000 credits, tapline.sh/pricing 2026-12-01')
on conflict (key) do update set usd = excluded.usd, note = excluded.note;

-- Frozen L1 query set (plan section 4.2). Pre-registered: change only with an ADR note.
insert into bk_queries (query_id, lane, label, params) values
  ('L1-Q01', 'L1', 'GTM Engineer, European Union',                       '{"keywords":"GTM Engineer","location":"European Union","posted_within":"past_week","depth":50}'),
  ('L1-Q02', 'L1', 'Revenue Operations, European Union',                 '{"keywords":"Revenue Operations","location":"European Union","posted_within":"past_week","depth":50}'),
  ('L1-Q03', 'L1', 'Founding Account Executive, European Union',         '{"keywords":"Founding Account Executive","location":"European Union","posted_within":"past_week","depth":50}'),
  ('L1-Q04', 'L1', 'Sales Development Representative, Germany',          '{"keywords":"Sales Development Representative","location":"Germany","posted_within":"past_week","depth":50}'),
  ('L1-Q05', 'L1', 'Business Development Representative, Netherlands',   '{"keywords":"Business Development Representative","location":"Netherlands","posted_within":"past_week","depth":50}'),
  ('L1-Q06', 'L1', 'Marketing Operations, United Kingdom',               '{"keywords":"Marketing Operations","location":"United Kingdom","posted_within":"past_week","depth":50}'),
  ('L1-Q07', 'L1', 'Growth Marketing Manager, France',                   '{"keywords":"Growth Marketing Manager","location":"France","posted_within":"past_week","depth":50}'),
  ('L1-Q08', 'L1', 'Head of Sales, Spain',                               '{"keywords":"Head of Sales","location":"Spain","posted_within":"past_week","depth":50}'),
  ('L1-Q09', 'L1', 'HubSpot Specialist, European Union',                 '{"keywords":"HubSpot Specialist","location":"European Union","posted_within":"past_week","depth":50}'),
  ('L1-Q10', 'L1', 'Lead Generation, Sweden',                            '{"keywords":"Lead Generation","location":"Sweden","posted_within":"past_week","depth":50}')
on conflict (query_id) do update set lane = excluded.lane, label = excluded.label, params = excluded.params;

-- Country / place to UTC offset. SQL copy of the engine's deterministic table (ADR-052): the PLACES and FAR
-- lists of the YC Directory Source node, plus ISO-2 codes (exact match) because provider payloads use them.
-- A name row matches as a substring (like the engine), an exact row only as the whole trimmed value.
-- far = known but outside the window; no row = unknown (allowed when timezone.allow_unknown_timezone).
create table if not exists bk_country_tz (
  place      text primary key,                 -- lowercase
  country    text,                             -- canonical country name, null for regions ('europe')
  utc_offset numeric,                          -- null when far
  far        boolean not null default false,
  exact      boolean not null default false
);
insert into bk_country_tz (place, country, utc_offset, far, exact)
select p, coalesce(c, case when p = 'europe' then null else p end), o, f, e
from (values
  -- UTC+0
  ('united kingdom', null, 0, false, false), ('england', 'united kingdom', 0, false, false),
  ('scotland', 'united kingdom', 0, false, false), ('wales', 'united kingdom', 0, false, false),
  ('ireland', null, 0, false, false), ('portugal', null, 0, false, false), ('iceland', null, 0, false, false),
  ('london', 'united kingdom', 0, false, false), ('dublin', 'ireland', 0, false, false),
  ('lisbon', 'portugal', 0, false, false), ('ghana', null, 0, false, false), ('senegal', null, 0, false, false),
  -- UTC+1
  ('germany', null, 1, false, false), ('france', null, 1, false, false), ('spain', null, 1, false, false),
  ('italy', null, 1, false, false), ('netherlands', null, 1, false, false), ('belgium', null, 1, false, false),
  ('austria', null, 1, false, false), ('switzerland', null, 1, false, false), ('czech', 'czechia', 1, false, false),
  ('poland', null, 1, false, false), ('hungary', null, 1, false, false), ('slovakia', null, 1, false, false),
  ('slovenia', null, 1, false, false), ('croatia', null, 1, false, false), ('serbia', null, 1, false, false),
  ('malta', null, 1, false, false), ('tunisia', null, 1, false, false), ('morocco', null, 1, false, false),
  ('algeria', null, 1, false, false), ('denmark', null, 1, false, false), ('norway', null, 1, false, false),
  ('sweden', null, 1, false, false), ('luxembourg', null, 1, false, false), ('nigeria', null, 1, false, false),
  ('berlin', 'germany', 1, false, false), ('paris', 'france', 1, false, false), ('madrid', 'spain', 1, false, false),
  ('amsterdam', 'netherlands', 1, false, false), ('stockholm', 'sweden', 1, false, false),
  ('copenhagen', 'denmark', 1, false, false), ('zurich', 'switzerland', 1, false, false), ('europe', null, 1, false, false),
  -- UTC+2
  ('greece', null, 2, false, false), ('romania', null, 2, false, false), ('bulgaria', null, 2, false, false),
  ('finland', null, 2, false, false), ('estonia', null, 2, false, false), ('latvia', null, 2, false, false),
  ('lithuania', null, 2, false, false), ('ukraine', null, 2, false, false), ('cyprus', null, 2, false, false),
  ('israel', null, 2, false, false), ('lebanon', null, 2, false, false), ('egypt', null, 2, false, false),
  ('south africa', null, 2, false, false), ('tel aviv', 'israel', 2, false, false),
  ('helsinki', 'finland', 2, false, false), ('tallinn', 'estonia', 2, false, false),
  -- UTC+3
  ('turkey', null, 3, false, false), ('saudi arabia', null, 3, false, false), ('qatar', null, 3, false, false),
  ('kuwait', null, 3, false, false), ('bahrain', null, 3, false, false), ('iraq', null, 3, false, false),
  ('jordan', null, 3, false, false), ('kenya', null, 3, false, false), ('istanbul', 'turkey', 3, false, false),
  ('nairobi', 'kenya', 3, false, false),
  -- UTC+4
  ('united arab emirates', null, 4, false, false), ('dubai', 'united arab emirates', 4, false, false),
  ('abu dhabi', 'united arab emirates', 4, false, false), ('armenia', null, 4, false, false),
  ('azerbaijan', null, 4, false, false),
  -- far (known, outside the window)
  ('usa', 'united states', null, true, false), ('united states', null, null, true, false),
  ('canada', null, null, true, false), ('mexico', null, null, true, false), ('brazil', null, null, true, false),
  ('argentina', null, null, true, false), ('colombia', null, null, true, false), ('chile', null, null, true, false),
  ('peru', null, null, true, false), ('india', null, null, true, false), ('singapore', null, null, true, false),
  ('indonesia', null, null, true, false), ('china', null, null, true, false), ('japan', null, null, true, false),
  ('south korea', null, null, true, false), ('australia', null, null, true, false),
  ('new zealand', null, null, true, false), ('pakistan', null, null, true, false),
  ('bangladesh', null, null, true, false), ('vietnam', null, null, true, false),
  ('philippines', null, null, true, false), ('thailand', null, null, true, false),
  ('malaysia', null, null, true, false), ('taiwan', null, null, true, false), ('hong kong', null, null, true, false),
  -- ISO-2 codes and short forms (exact)
  ('gb', 'united kingdom', 0, false, true), ('uk', 'united kingdom', 0, false, true), ('ie', 'ireland', 0, false, true),
  ('pt', 'portugal', 0, false, true), ('is', 'iceland', 0, false, true), ('gh', 'ghana', 0, false, true),
  ('sn', 'senegal', 0, false, true),
  ('de', 'germany', 1, false, true), ('fr', 'france', 1, false, true), ('es', 'spain', 1, false, true),
  ('it', 'italy', 1, false, true), ('nl', 'netherlands', 1, false, true), ('be', 'belgium', 1, false, true),
  ('at', 'austria', 1, false, true), ('ch', 'switzerland', 1, false, true), ('cz', 'czechia', 1, false, true),
  ('pl', 'poland', 1, false, true), ('hu', 'hungary', 1, false, true), ('sk', 'slovakia', 1, false, true),
  ('si', 'slovenia', 1, false, true), ('hr', 'croatia', 1, false, true), ('rs', 'serbia', 1, false, true),
  ('mt', 'malta', 1, false, true), ('tn', 'tunisia', 1, false, true), ('ma', 'morocco', 1, false, true),
  ('dz', 'algeria', 1, false, true), ('dk', 'denmark', 1, false, true), ('no', 'norway', 1, false, true),
  ('se', 'sweden', 1, false, true), ('lu', 'luxembourg', 1, false, true), ('ng', 'nigeria', 1, false, true),
  ('gr', 'greece', 2, false, true), ('ro', 'romania', 2, false, true), ('bg', 'bulgaria', 2, false, true),
  ('fi', 'finland', 2, false, true), ('ee', 'estonia', 2, false, true), ('lv', 'latvia', 2, false, true),
  ('lt', 'lithuania', 2, false, true), ('ua', 'ukraine', 2, false, true), ('cy', 'cyprus', 2, false, true),
  ('il', 'israel', 2, false, true), ('lb', 'lebanon', 2, false, true), ('eg', 'egypt', 2, false, true),
  ('za', 'south africa', 2, false, true),
  ('tr', 'turkey', 3, false, true), ('sa', 'saudi arabia', 3, false, true), ('qa', 'qatar', 3, false, true),
  ('kw', 'kuwait', 3, false, true), ('bh', 'bahrain', 3, false, true), ('iq', 'iraq', 3, false, true),
  ('jo', 'jordan', 3, false, true), ('ke', 'kenya', 3, false, true),
  ('ae', 'united arab emirates', 4, false, true), ('uae', 'united arab emirates', 4, false, true),
  ('am', 'armenia', 4, false, true), ('az', 'azerbaijan', 4, false, true),
  ('us', 'united states', null, true, true), ('ca', 'canada', null, true, true), ('mx', 'mexico', null, true, true),
  ('br', 'brazil', null, true, true), ('ar', 'argentina', null, true, true), ('co', 'colombia', null, true, true),
  ('cl', 'chile', null, true, true), ('pe', 'peru', null, true, true), ('in', 'india', null, true, true),
  ('sg', 'singapore', null, true, true), ('id', 'indonesia', null, true, true), ('cn', 'china', null, true, true),
  ('jp', 'japan', null, true, true), ('kr', 'south korea', null, true, true), ('au', 'australia', null, true, true),
  ('nz', 'new zealand', null, true, true), ('pk', 'pakistan', null, true, true), ('bd', 'bangladesh', null, true, true),
  ('vn', 'vietnam', null, true, true), ('ph', 'philippines', null, true, true), ('th', 'thailand', null, true, true),
  ('my', 'malaysia', null, true, true), ('tw', 'taiwan', null, true, true), ('hk', 'hong kong', null, true, true)
) as v(p, c, o, f, e)
on conflict (place) do update set country = excluded.country, utc_offset = excluded.utc_offset,
  far = excluded.far, exact = excluded.exact;

-- 2. Helpers --------------------------------------------------------------
-- Host without scheme, www. or path, lowercase. '' becomes null, and so does a link shortener or link-in-bio host:
-- some LinkedIn pages list one as their website, and unrelated companies would then share a "domain".
create or replace function bk_norm_domain(t text) returns text
language sql immutable as $$
  select nullif(regexp_replace(split_part(split_part(split_part(regexp_replace(regexp_replace(lower(trim(coalesce(t, ''))),
    '^[a-z]+://', ''), '^www\.', ''), '/', 1), '?', 1), '#', 1),
    '^(bit\.ly|linktr\.ee|tinyurl\.com|wa\.me|lnkd\.in|goo\.gl|cutt\.ly|rebrand\.ly|bio\.link|beacons\.ai)$', ''), '')
$$;

-- Company or title text for comparison: lowercase letters and digits only, legal suffixes dropped.
create or replace function bk_norm_name(t text) returns text
language sql immutable as $$
  select nullif(replace(trim(regexp_replace(regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', ' ', 'g'),
    '\m(inc|ltd|llc|gmbh|ag|bv|nv|sas|sarl|sa|ab|as|aps|oy|srl|spa|plc|corp|co|limited|group|hq|and|the)\M', ' ', 'g')), ' ', ''), '')
$$;

-- Person name for matching (L4): text before the first comma, bracketed parts dropped, lowercase, accents
-- folded, honorifics and credentials dropped; first token + last token, so middle names do not count.
-- Null when fewer than two tokens remain.
create or replace function bk_person_key(t text) returns text
language sql immutable as $$
  with w as (
    select x, n from unnest(regexp_split_to_array(
      replace(replace(replace(translate(lower(split_part(regexp_replace(coalesce(t, ''), '\([^)]*\)', ' ', 'g'), ',', 1)),
        'àáâãäåāăąçćčďđèéêëēėęěìíîïīįıłñńňòóôõöøōőŕřśšşșťţțùúûüūůűųýÿźżž',
        'aaaaaaaaacccddeeeeeeeeiiiiiiilnnnoooooooorrsssstttuuuuuuuuyyzzz'),
        'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'),
      '[^a-z]+')) with ordinality u(x, n)
    where x <> '' and x not in ('jr','sr','ii','iii','iv','phd','mba','md','dr','mr','mrs','ms','prof','cpa','msc','bsc')
  )
  select case when count(*) >= 2 then (array_agg(x order by n))[1] || ' ' || (array_agg(x order by n desc))[1] end from w
$$;

-- Two person keys that are not equal but could be the same person (L4 label queue): same last name with a
-- different first name or an initial, or same first name with a last-name initial.
create or replace function bk_person_ambiguous(a text, b text) returns boolean
language sql immutable as $$
  select coalesce(a <> b and (
    split_part(a, ' ', 2) = split_part(b, ' ', 2)
    or (split_part(a, ' ', 1) = split_part(b, ' ', 1)
        and least(length(split_part(a, ' ', 2)), length(split_part(b, ' ', 2))) = 1
        and left(split_part(a, ' ', 2), 1) = left(split_part(b, ' ', 2), 1))), false)
$$;

-- URL for comparison: no scheme, www., query, fragment or trailing slash.
create or replace function bk_norm_url(t text) returns text
language sql immutable as $$
  select nullif(rtrim(split_part(split_part(regexp_replace(regexp_replace(lower(trim(coalesce(t, ''))),
    '^[a-z]+://', ''), '^www\.', ''), '?', 1), '#', 1), '/'), '')
$$;

-- Blind labels (ADR-149): the vendors write the same LinkedIn page and the same job text in their own way, which
-- alone gives the arm away. These two put every source in one form; v_bk_label_queue is the only user.
-- Link: one host, no tracking, a job as /jobs/view/<id>/. A link to any other site is left as it is.
create or replace function bk_neutral_url(t text) returns text
language sql immutable as $$
  select case
    when t !~* '^https?://([a-z0-9-]+\.)*linkedin\.com(/|\?|#|$)' then t
    when t ~* '/jobs/view/([^/?#]*-)?[0-9]+([/?#]|$)'
      then 'https://www.linkedin.com/jobs/view/' || substring(t from '/jobs/view/(?:[^/?#]*-)?([0-9]+)(?:[/?#]|$)') || '/'
    else 'https://www.linkedin.com' || rtrim(regexp_replace(t, '^https?://[^/?#]+([^?#]*).*$', '\1', 'i'), '/') || '/' end
$$;

-- Text: HTML codes decoded, list bullets dropped, every run of blanks and line breaks is one space.
create or replace function bk_neutral_text(t text) returns text
language sql immutable as $$
  select nullif(btrim(regexp_replace(translate(regexp_replace(
    replace(replace(replace(replace(replace(replace(t, '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&'),
    '(^|\n)\s*[-*\u2022\u00b7]\s+', E'\n', 'g'), chr(160), ' '), '\s+', ' ', 'g')), '')
$$;

-- LinkedIn size bands; L2 size is scored on the band, never on the exact count.
create or replace function bk_size_band(n int) returns text
language sql immutable as $$
  select case when n is null or n < 0 then null when n <= 1 then '1' when n <= 10 then '2-10'
              when n <= 50 then '11-50' when n <= 200 then '51-200' when n <= 500 then '201-500'
              when n <= 1000 then '501-1000' when n <= 5000 then '1001-5000' else '5001+' end
$$;

-- Best bk_country_tz row for a place text: exact code first, then the window in offset order (like the engine), far last.
create or replace function bk_place(t text) returns bk_country_tz
language sql stable as $$
  select c.* from bk_country_tz c
  where coalesce(trim(t), '') <> ''
    and case when c.exact then lower(trim(t)) = c.place else position(c.place in lower(t)) > 0 end
  order by c.exact desc, c.far, c.utc_offset, length(c.place) desc
  limit 1
$$;

create or replace function bk_country_norm(t text) returns text
language sql stable as $$
  select coalesce((bk_place(t)).country, nullif(lower(trim(coalesce(t, ''))), ''))
$$;

-- How well a job title matches the query keywords: 2 = whole phrase, 1 = a keyword of 3+ letters, 0 = none.
create or replace function bk_title_strength(title text, keywords text) returns int
language sql immutable as $$
  select case
    when coalesce(title, '') = '' or coalesce(keywords, '') = '' then 0
    when position(lower(keywords) in lower(title)) > 0 then 2
    when exists (select 1 from regexp_split_to_table(lower(keywords), '[^a-z0-9]+') w
                 where length(w) >= 3 and lower(title) ~ ('\m' || w || '\M')) then 1
    else 0 end
$$;

-- Same employer: same domain, or one normalized name contains the other (4+ characters). Null when the item has neither.
create or replace function bk_same_company(n1 text, d1 text, n2 text, d2 text) returns boolean
language sql immutable as $$
  select case
    when bk_norm_name(n1) is null and bk_norm_domain(d1) is null then null
    when bk_norm_domain(d1) is not null and bk_norm_domain(d1) = bk_norm_domain(d2) then true
    when length(bk_norm_name(n1)) >= 4 and length(bk_norm_name(n2)) >= 4
         and (position(bk_norm_name(n1) in bk_norm_name(n2)) > 0 or position(bk_norm_name(n2) in bk_norm_name(n1)) > 0) then true
    else false end
$$;

-- 3. Budget guard ----------------------------------------------------------
-- Called before every provider request with the planned (worst-case) spend. Pilot runs count.
create or replace function bk_guard(p_provider text, p_planned numeric) returns numeric
language plpgsql as $$
declare v_cap numeric; v_spent numeric;
begin
  select cap into v_cap from bk_budget where provider = p_provider;
  if v_cap is null then raise exception 'bk_guard: no cap for %', p_provider; end if;
  select coalesce(sum(case when p_provider = 'tapline' then credits else usd_actual end), 0)
    into v_spent from bk_calls where provider = p_provider;
  if v_spent + p_planned > v_cap then
    raise exception 'bk_guard: % over budget (spent %, planned %, cap %)', p_provider, v_spent, p_planned, v_cap;
  end if;
  return v_cap - v_spent - p_planned;
end $$;

create or replace view v_bk_budget as
select b.provider, b.cap, b.unit,
       coalesce(sum(case when b.provider = 'tapline' then c.credits else c.usd_actual end), 0) as spent,
       b.cap - coalesce(sum(case when b.provider = 'tapline' then c.credits else c.usd_actual end), 0) as remaining
from bk_budget b left join bk_calls c on c.provider = b.provider
group by b.provider, b.cap, b.unit;

-- 4. Evaluation views (main runs only) -------------------------------------
-- Input keys per lane, from bk_runs.summary.inputs.
create or replace view v_bk_inputs as
select distinct r.lane, x.key
from bk_runs r
cross join lateral jsonb_array_elements_text(
  case when jsonb_typeof(r.summary->'inputs') = 'array' then r.summary->'inputs' else '[]'::jsonb end) as x(key)
where r.kind = 'main';

create or replace view v_bk_arm_stats as
with c as (
  select c.* from bk_calls c join bk_runs r on r.run_id = c.run_id where r.kind = 'main' and not c.superseded
), u as (
  select i.lane, i.arm, count(distinct i.entity_key) as uniq_entities,
         -- round 2 reuses round 1 company pages: each reused look-up is a credit not spent (fields.company_cached)
         count(distinct (i.run_id, i.company_li)) filter (where i.fields->>'company_cached' = 'true') as reused_lookups
  from bk_items i join bk_runs r on r.run_id = i.run_id where r.kind = 'main'
  group by i.lane, i.arm
)
select c.lane, c.arm, c.provider,
       count(*) as calls,
       round(100.0 * avg(c.ok::int), 1) as ok_pct,
       sum(c.items_returned) as items,
       coalesce(max(u.uniq_entities), 0) as uniq_entities,
       sum(c.credits) as credits,
       round(sum(c.usd_actual), 4) as usd_apify,
       round(sum(c.credits) * (select usd from bk_prices where key = 'tapline_credit_list'), 4) as usd_tapline_list,
       round(sum(c.credits) * (select usd from bk_prices where key = 'tapline_credit_payg'), 4) as usd_tapline_payg,
       percentile_cont(0.5)  within group (order by c.latency_ms) as p50_ms,
       percentile_cont(0.95) within group (order by c.latency_ms) as p95_ms,
       round(sum(c.latency_ms)::numeric / nullif(sum(c.items_returned), 0), 1) as ms_per_item,
       round(100.0 * avg((c.ok and c.items_returned = 0)::int), 1) as empty_pct,
       coalesce(max(u.reused_lookups), 0) as reused_lookups,
       sum(c.credits) + coalesce(max(u.reused_lookups), 0) as credits_nocache   -- what scoring uses
from c left join u on u.lane = c.lane and u.arm = c.arm
group by c.lane, c.arm, c.provider;

-- Overlap per lane and query (H2): L1 on companies, L4 on people (company_match + person key, so both arms
-- compare the same thing whatever profile id they return). Provider level (both arms of a provider together).
create or replace view v_bk_overlap as
with s as (
  select distinct i.lane, i.query_id, i.provider,
         case when i.lane = 'L4' then coalesce(lower(i.company_match), i.query_id) || '|' || coalesce(bk_person_key(i.person_name), i.entity_key)
              else coalesce(i.company_li, i.entity_key) end as k
  from bk_items i join bk_runs r on r.run_id = i.run_id
  where r.kind = 'main' and i.lane in ('L1','L4')
), t as (select * from s where provider = 'tapline'),
   p as (select * from s where provider = 'apify')
select coalesce(t.lane, p.lane) as lane, coalesce(t.query_id, p.query_id) as query_id,
       count(*) filter (where t.k is not null and p.k is not null) as both_n,
       count(*) filter (where p.k is null) as tapline_only,
       count(*) filter (where t.k is null) as apify_only,
       round(count(*) filter (where t.k is not null and p.k is not null)::numeric / nullif(count(*), 0), 2) as jaccard
from t full outer join p on t.lane = p.lane and t.query_id = p.query_id and t.k = p.k
group by 1, 2;

-- Fill rate per lane and arm (H3), in percent of rows.
create or replace view v_bk_fill as
select i.lane, i.provider, i.arm, count(*) as rows,
       round(100.0 * avg((i.company_domain is not null)::int), 1)                        as domain_pct,
       round(100.0 * avg((i.employee_count is not null)::int), 1)                        as employee_count_pct,
       round(100.0 * avg((coalesce(i.country, '') <> '')::int), 1)                       as country_pct,
       round(100.0 * avg((i.posted_at is not null)::int), 1)                             as posted_at_pct,
       round(100.0 * avg((coalesce(i.fields->>'description', '') <> '')::int), 1)        as description_pct,
       round(100.0 * avg((coalesce(i.title, '') <> '')::int), 1)                         as title_pct,
       round(100.0 * avg((coalesce(i.person_name, '') <> '')::int), 1)                   as person_name_pct,
       round(100.0 * avg((i.fields->>'enriched_by' is not null)::int), 1)               as followup_pct,
       round(avg(i.fill_score), 3)                                                       as fill_score_avg
from bk_items i join bk_runs r on r.run_id = i.run_id
where r.kind = 'main'
group by i.lane, i.provider, i.arm;

-- Engine pre-gates on the companies each L1 arm found (rows of tapline_details already carry the rich
-- follow-up). Reads the active config (latest config_versions row). One row per provider, arm and company.
create or replace view v_bk_pregate as
with cfg as (
  select payload from config_versions order by id desc limit 1
), page as (    -- industry on the company's own LinkedIn page, from the Tapline company look-ups
  select i.company_li, max(nullif(i.industry, '')) as industry
  from bk_items i
  join bk_runs r on r.run_id = i.run_id and r.kind = 'main'
  where i.lane = 'L1' and i.fields->>'industry_source' = 'company_page' and coalesce(i.company_li, '') <> ''
  group by i.company_li
), co as (
  -- The company page industry, when known, replaces the row's own for every arm. Apify rows only carry the industry
  -- of the job post, which for a recruiter is often the client's, so recruiters passed the exclude list.
  select i.provider, i.arm, i.company_li,
         max(i.company_name) as company_name,
         max(bk_norm_domain(i.company_domain)) as company_domain,
         max(i.employee_count) as employee_count,
         max(nullif(i.country, '')) as country,
         coalesce(max(page.industry), max(nullif(i.industry, ''))) as industry,
         coalesce(max(page.industry), '') <> '' as page_known,
         count(*) as jobs,
         min(i.posted_at) as first_posted,
         max(i.posted_at) as last_posted,
         array_agg(distinct i.query_id) as query_ids,
         max(bk_title_strength(i.title, q.params->>'keywords')) as title_match,
         (array_agg(i.title order by bk_title_strength(i.title, q.params->>'keywords') desc, i.posted_at desc nulls last))[1] as best_title,
         (array_agg(i.posted_at order by bk_title_strength(i.title, q.params->>'keywords') desc, i.posted_at desc nulls last))[1] as best_posted
  from bk_items i
  join bk_runs r on r.run_id = i.run_id and r.kind = 'main'
  left join bk_queries q on q.query_id = i.query_id
  left join page on page.company_li = i.company_li
  where i.lane = 'L1' and coalesce(i.company_li, '') <> ''
  group by i.provider, i.arm, i.company_li
), g as (
  select co.provider, co.arm, co.company_li, co.company_name, co.company_domain, co.employee_count, co.country, co.industry,
         co.jobs, co.first_posted, co.last_posted, co.query_ids, co.title_match, co.best_title, co.best_posted,
         pl.utc_offset, pl.far, pl.place is not null as tz_known,
         co.company_domain is not null as has_domain,
         coalesce(co.employee_count between (cfg.payload->'company'->>'employee_min')::int
                                        and (cfg.payload->'company'->>'employee_max')::int, false) as size_ok,
         case when pl.place is null then coalesce((cfg.payload->'timezone'->>'allow_unknown_timezone')::boolean, false)
              when pl.far then false
              else pl.utc_offset in (select x::numeric from jsonb_array_elements_text(cfg.payload->'timezone'->'allowed_utc_offsets') x)
         end as tz_ok,
         not exists (select 1 from jsonb_array_elements_text(coalesce(cfg.payload->'company'->'industries_exclude', '[]'::jsonb)) x
                     where position(lower(x) in lower(coalesce(co.industry, ''))) > 0) as industry_ok,
         -- informational only (not part of qualified_new): the engine also asks for an included industry
         (jsonb_array_length(coalesce(cfg.payload->'company'->'industries_include', '[]'::jsonb)) = 0
          or exists (select 1 from jsonb_array_elements_text(cfg.payload->'company'->'industries_include') x
                     where position(lower(x) in lower(coalesce(co.industry, ''))) > 0)) as industry_include_ok,
         -- new to the engine when round 1 was frozen: a company we promoted ourselves stays new, or the
         -- promotion would lower the L1 cost score of the arms that found it
         (not exists (select 1 from accounts a where bk_norm_domain(a.domain) = co.company_domain)
          or exists (select 1 from bk_shortlist s where s.company_domain = co.company_domain)
          or exists (select 1 from bk_promoted p where p.company_domain = co.company_domain)) as is_new,
         co.page_known
  from co
  cross join cfg
  left join lateral bk_place(co.country) pl on true
)
select provider, arm, company_li, company_name, company_domain, employee_count, country, industry,
       jobs, first_posted, last_posted, query_ids, title_match, best_title, best_posted,
       utc_offset, far, tz_known, has_domain, size_ok, tz_ok, industry_ok, industry_include_ok, is_new,
       (has_domain and size_ok and tz_ok and industry_ok and is_new) as qualified_new,
       case when employee_count is null then null else greatest(10 - employee_count, employee_count - 50, 0) end as size_gap,
       page_known as industry_from_page       -- false: only the job post industry is known, a recruiter can still pass
from g;

-- Which labels count in the scores (ADR-149 note of 2026-12-14): a label with a verdict, from the user or from Claude's
-- blind labeling session. correct = null means the source could not be checked, so its other grades are a guess and
-- do not count. A user label replaces Claude's (bk_save_label). Views that score labels also show how many are Claude's.
create or replace function bk_label_counts(labeled_by text, correct boolean) returns boolean
language sql immutable as $$ select coalesce(labeled_by in ('mohamed', 'claude_prelabel'), false) and correct is not null $$;

-- Quality per lane and arm: blind labels (bk_label_counts; n_claude_labels of them are Claude's) and golden sets.
create or replace view v_bk_quality as
with mi as (
  select i.* from bk_items i join bk_runs r on r.run_id = i.run_id where r.kind = 'main'
), arms as (
  select distinct lane, provider, arm from mi
), lab as (
  select i.lane, i.arm,
         count(*) filter (where bk_label_counts(l.labeled_by, l.correct)) as n_labels,
         count(*) filter (where l.labeled_by = 'claude_prelabel') as n_prelabels,
         count(*) filter (where l.labeled_by = 'claude_prelabel' and bk_label_counts(l.labeled_by, l.correct)) as n_claude_labels,
         avg(case when l.correct then (not coalesce(l.stale, false))::int else 0 end)
           filter (where bk_label_counts(l.labeled_by, l.correct)) as precision,
         avg(l.relevant / 2.0) filter (where bk_label_counts(l.labeled_by, l.correct)) as relevance,
         avg(coalesce(l.masked, false)::int) filter (where bk_label_counts(l.labeled_by, l.correct)) as masked_rate,
         -- L3 second view (ADR-149): precision among articles that pass the soft post-filter; scoring keeps the unfiltered precision
         avg(case when l.correct then (not coalesce(l.stale, false))::int else 0 end)
           filter (where bk_label_counts(l.labeled_by, l.correct) and i.fields->>'filter_pass' = 'true') as precision_filtered
  from mi i join bk_labels l on l.item_id = i.item_id
  group by i.lane, i.arm
), fpr as (     -- share of kept L3 articles that pass the soft post-filter
  select lane, arm, avg((fields->>'filter_pass')::boolean::int) as filter_pass_rate
  from mi where fields ? 'filter_pass' group by lane, arm
), l2i as (     -- latest item per arm and company
  select distinct on (arm, entity_key) * from mi where lane = 'L2' order by arm, entity_key, item_id desc
), l2 as (
  select a.arm, count(*) as n_golden,
         avg(coalesce((bk_norm_domain(i.company_domain) = bk_norm_domain(g.truth->>'domain'))::int, 0)) as domain_exact,
         avg(coalesce((bk_size_band(i.employee_count) = bk_size_band((g.truth->>'employee_count')::int))::int, 0))
           filter (where g.truth->>'employee_count' is not null) as size_band_match,
         avg(coalesce((bk_country_norm(i.country) = bk_country_norm(g.truth->>'country'))::int, 0))
           filter (where (bk_place(g.truth->>'country')).place is not null) as country_match
  from (select distinct arm from mi where lane = 'L2') a
  cross join (select key, truth from bk_golden where lane = 'L2') g
  left join l2i i on i.arm = a.arm and i.entity_key = 'co:' || g.key
  group by a.arm
), l4p as (     -- position of each person an arm returned for an account (fields.rank, then insert order)
  select i.arm, i.item_id, coalesce(i.query_id, i.company_li) as acct, bk_person_key(i.person_name) as pk,
         row_number() over (partition by i.arm, coalesce(i.query_id, i.company_li)
                            order by case when i.fields->>'rank' ~ '^\d+$' then (i.fields->>'rank')::int end nulls last, i.item_id) as pos
  from mi i where i.lane = 'L4' and i.entity_key like 'in:%'
), l4 as (
  select a.arm, count(*) as n_golden,
         avg(coalesce(h.hit1, 0)) as hit_at_1, avg(coalesce(h.hit3, 0)) as hit_at_3, avg(coalesce(h.rej1, 0)) as rejected_first
  from (select distinct arm from mi where lane = 'L4') a
  cross join (select key, truth from bk_golden where lane = 'L4') g
  left join lateral (
    select max(case when p.pos = 1 and t.status = 'used_in_outreach' then 1 else 0 end) as hit1,
           max(case when p.pos <= 3 and t.status = 'used_in_outreach' then 1 else 0 end) as hit3,
           max(case when p.pos = 1 and t.status = 'rejected' then 1 else 0 end) as rej1
    from l4p p
    -- a hit is the same person key as a golden contact at that account; an ambiguous name counts only
    -- once a label that counts confirms it (bk_queue_name_ambiguous queues those)
    join (select bk_person_key(x->>'full_name') as gk, x->>'status' as status from jsonb_array_elements(g.truth->'people') x) t
      on p.pk = t.gk
         or (bk_person_ambiguous(p.pk, t.gk)
             and exists (select 1 from bk_labels lb where lb.item_id = p.item_id and bk_label_counts(lb.labeled_by, lb.correct) and lb.correct and not coalesce(lb.stale, false)))
    where p.arm = a.arm and p.acct = g.key
  ) h on true
  group by a.arm
), l5i as (
  select distinct on (arm, entity_key) * from mi where lane = 'L5' order by arm, entity_key, item_id desc
), l5m as (
  select a.arm, g.truth->>'status' as status, i.item_id, i.title,
         case when bk_norm_name(i.title) is null or bk_norm_name(g.truth->>'title') is null then null
              else bk_norm_name(i.title) = bk_norm_name(g.truth->>'title')
                or position(bk_norm_name(i.title) in bk_norm_name(g.truth->>'title')) > 0
                or position(bk_norm_name(g.truth->>'title') in bk_norm_name(i.title)) > 0 end as title_ok,
         bk_same_company(i.company_name, i.company_domain, g.truth->>'company_name', g.truth->>'domain') as employer_ok
  from (select distinct arm from mi where lane = 'L5') a
  cross join (select key, truth from bk_golden where lane = 'L5') g
  left join l5i i on i.arm = a.arm and i.entity_key = 'in:' || g.key
), l5 as (
  select arm, count(*) as n_golden,
         avg(coalesce(title_ok::int, 0)) filter (where status <> 'left_company') as title_match,
         avg(coalesce(employer_ok::int, 0)) filter (where status <> 'left_company') as employer_match,
         avg((item_id is not null and coalesce(title, '') = '')::int) filter (where status <> 'left_company') as title_masked,
         avg(coalesce((employer_ok = false)::int, 0)) filter (where status = 'left_company') as left_detected,
         avg(coalesce((employer_ok = false)::int, 0)) filter (where status <> 'left_company') as false_left
  from l5m group by arm
), apx as (   -- approximate dates still waiting for a confirming label
  select i.lane, i.arm, count(*) as approx_dates_unconfirmed
  from mi i
  where coalesce((i.fields->>'date_approx')::boolean, false) and not exists (select 1 from bk_labels lb where lb.item_id = i.item_id and bk_label_counts(lb.labeled_by, lb.correct) and lb.correct and not coalesce(lb.stale, false))
  group by i.lane, i.arm
), l3run as (
  select min(started_at)::date as d0 from bk_runs where lane = 'L3' and kind = 'main'
), l3g as (     -- known triggers of L3 input companies, inside the 90-day window of the L3 run
  select g.key, bk_norm_url(g.truth->>'signal_url') as url,
         case when g.truth->>'signal_date' ~ '^\d{4}-\d{2}-\d{2}' then left(g.truth->>'signal_date', 10)::date end as d
  from bk_golden g cross join l3run
  where g.lane = 'L3' and g.key in (select key from v_bk_inputs where lane = 'L3')
    and left(g.truth->>'signal_date', 10) >= to_char(coalesce(l3run.d0, current_date) - 90, 'YYYY-MM-DD')
), l3 as (
  select a.arm, count(g.key) as n_known_triggers,
         avg(case when g.key is not null then
               (exists (select 1 from mi i where i.lane = 'L3' and i.arm = a.arm and i.company_li = g.key
                          and (bk_norm_url(i.source_url) = g.url
                               or (abs(i.posted_at - g.d) <= 3
                                   and (not coalesce((i.fields->>'date_approx')::boolean, false)
                                        or exists (select 1 from bk_labels lb where lb.item_id = i.item_id and bk_label_counts(lb.labeled_by, lb.correct) and lb.correct and not coalesce(lb.stale, false)))))))::int end) as trigger_recall
  from (select distinct arm from mi where lane = 'L3') a
  left join l3g g on true
  group by a.arm
)
select a.lane, a.provider, a.arm,
       coalesce(lab.n_labels, 0) as n_labels, coalesce(lab.n_prelabels, 0) as n_prelabels,
       round(lab.precision, 3) as precision, round(lab.relevance, 3) as relevance, round(lab.masked_rate, 3) as masked_rate,
       coalesce(l2.n_golden, l4.n_golden, l5.n_golden) as n_golden,
       round(l2.domain_exact, 3) as domain_exact, round(l2.size_band_match, 3) as size_band_match,
       round(l2.country_match, 3) as country_match,
       round(l4.hit_at_1, 3) as hit_at_1, round(l4.hit_at_3, 3) as hit_at_3, round(l4.rejected_first, 3) as rejected_first,
       round(l5.title_match, 3) as title_match, round(l5.employer_match, 3) as employer_match,
       round(l5.title_masked, 3) as title_masked, round(l5.left_detected, 3) as left_detected, round(l5.false_left, 3) as false_left,
       l3.n_known_triggers, round(l3.trigger_recall, 3) as trigger_recall,
       coalesce(apx.approx_dates_unconfirmed, 0) as approx_dates_unconfirmed,
       round(lab.precision_filtered, 3) as precision_filtered, round(fpr.filter_pass_rate, 3) as filter_pass_rate,
       coalesce(lab.n_claude_labels, 0) as n_claude_labels
from arms a
left join lab on lab.lane = a.lane and lab.arm = a.arm
left join l2 on a.lane = 'L2' and l2.arm = a.arm
left join l4 on a.lane = 'L4' and l4.arm = a.arm
left join l5 on a.lane = 'L5' and l5.arm = a.arm
left join l3 on a.lane = 'L3' and l3.arm = a.arm
left join apx on apx.lane = a.lane and apx.arm = a.arm
left join fpr on fpr.lane = a.lane and fpr.arm = a.arm;

-- Promoted companies and what the engine wrote for them, per provider set (9.4 step 4).
create or replace view v_bk_downstream as
select array_to_string(p.providers, '+') as provider_set,
       count(*) as promoted,
       count(a.account_id) as written,
       count(*) filter (where a.final_score >= 60) as written_60,
       count(*) filter (where a.final_score >= 65) as written_65
from bk_promoted p
left join lateral (
  select x.account_id, x.final_score from accounts x
  where bk_norm_domain(x.domain) = p.company_domain
  order by x.final_score desc nulls last limit 1
) a on true
group by 1;

-- Scorecard (plan 9.2 and 9.3). One row per lane and arm. L1 is scored in two brackets, cheap
-- (tapline_basic, apify_valig) and rich (tapline_details, apify_curious); other lanes in one.
-- Per component, inside a bracket: higher-is-better 100 * m / max(m); cost 100 * min(cost) / cost (a free arm
-- scores 100, an arm with no useful result 0). A component with no value for any arm of the bracket is
-- dropped and the remaining weights are rescaled to 100. Reliability = half ok %, half ms per item (lower wins).
-- Useful result: L1 rich qualified_new (cheap: unique companies, they carry no firmographics), L2 companies
-- with a domain, L3 in-window items x precision (approximate dates only once a label confirms them), L4 accounts
-- with a hit in the top 3, L5 contacts with a title. Tapline L3 cost is the full 5 credits per Brave call, even though
-- only the first 3 articles per company are kept.
-- tapline_posts makes no call of its own: its cost is the L2 company call per L3 input (1 credit each) and its
-- reliability is that of the L2 tapline_company calls.
create or replace view v_bk_scorecard as
with w (lane, w_quality, w_yield, w_cost, w_fill, w_rel) as (values
  ('L1', 35, 25, 20, 10, 10), ('L2', 50, 0, 20, 20, 10), ('L3', 50, 20, 20, 0, 10),
  ('L4', 50, 20, 20, 0, 10),  ('L5', 50, 20, 20, 0, 10)
), price as (
  select (select usd from bk_prices where key = 'tapline_credit_list') as list,
         (select usd from bk_prices where key = 'tapline_credit_payg') as payg
), mi as (
  select i.* from bk_items i join bk_runs r on r.run_id = i.run_id where r.kind = 'main'
), rl as (      -- reused round 1 company pages per arm (fields.company_cached)
  select lane, arm, count(distinct (run_id, company_li)) as n from mi where fields->>'company_cached' = 'true' group by lane, arm
), cst as (     -- unrounded spend per arm; Tapline at the no-cache equivalent (each reused company page counts 1 credit)
  select c.lane, c.arm, sum(c.credits) + coalesce(max(rl.n), 0) as credits, sum(c.usd_actual) as usd_apify
  from bk_calls c join bk_runs r on r.run_id = c.run_id
  left join rl on rl.lane = c.lane and rl.arm = c.arm
  where r.kind = 'main' and not c.superseded
  group by c.lane, c.arm
), arms as (
  select distinct lane, provider, arm from mi
  union
  select lane, provider, arm from v_bk_arm_stats
), it as (
  select i.lane, i.arm, count(*) as n_items, count(distinct i.company_li) as uniq_companies,
         count(*) filter (where i.company_domain is not null) as with_domain,
         count(*) filter (where coalesce(i.title, '') <> '') as with_title,
         avg(i.fill_score) as fill
  from mi i group by i.lane, i.arm
), l3w as (
  select i.arm, count(*) as n_in_window
  from mi i join bk_runs r on r.run_id = i.run_id
  where i.lane = 'L3' and i.posted_at >= r.started_at::date - 90
    and (not coalesce((i.fields->>'date_approx')::boolean, false) or exists (select 1 from bk_labels lb where lb.item_id = i.item_id and bk_label_counts(lb.labeled_by, lb.correct) and lb.correct and not coalesce(lb.stale, false)))
  group by i.arm
), l3n as (
  select coalesce(nullif((select count(*) from v_bk_inputs where lane = 'L3'), 0),
                  (select count(distinct company_li) from mi where lane = 'L3')) as n
), pre as (
  select arm, count(*) filter (where qualified_new) as qualified_new from v_bk_pregate group by arm
), promo as (
  select exists (select 1 from bk_promoted) as done
), down as (
  select x.arm, count(*) filter (where a.final_score >= 65) as written_65
  from bk_promoted p
  cross join lateral unnest(p.arms) as x(arm)
  left join lateral (select y.final_score from accounts y where bk_norm_domain(y.domain) = p.company_domain
                     order by y.final_score desc nulls last limit 1) a on true
  group by x.arm
), m as (
  select a.lane, a.provider, a.arm,
         case when a.lane <> 'L1' then 'all' when a.arm in ('tapline_basic', 'apify_valig') then 'cheap' else 'rich' end as bracket,
         q.n_labels, q.n_claude_labels, q.n_golden, q.precision,
         case a.lane
           when 'L1' then q.precision
           when 'L3' then q.precision
           when 'L2' then (select avg(v) from unnest(array[q.domain_exact, q.size_band_match, q.country_match]) v)
           when 'L4' then q.hit_at_1
           when 'L5' then (select avg(v) from unnest(array[q.title_match, q.employer_match]) v)
         end as quality,
         case a.lane
           when 'L1' then case when promo.done then coalesce(down.written_65, 0) else coalesce(pre.qualified_new, 0) end
           when 'L3' then q.trigger_recall
           when 'L4' then q.hit_at_3
           when 'L5' then q.left_detected
         end as yield,
         case when a.lane = 'L1' then case when promo.done then 'downstream_65' else 'pregate' end end as yield_basis,
         case when a.arm = 'tapline_posts' then l3n.n * price.list
              else coalesce(cst.usd_apify, 0) + coalesce(cst.credits, 0) * price.list end as usd_list,
         case when a.arm = 'tapline_posts' then l3n.n * price.payg
              else coalesce(cst.usd_apify, 0) + coalesce(cst.credits, 0) * price.payg end as usd_payg,
         case a.lane
           when 'L1' then case when a.arm in ('tapline_basic', 'apify_valig') then it.uniq_companies else coalesce(pre.qualified_new, 0) end
           when 'L2' then it.with_domain
           when 'L3' then round(coalesce(l3w.n_in_window, 0) * coalesce(q.precision, 1))
           when 'L4' then round(coalesce(q.hit_at_3, 0) * coalesce(q.n_golden, 0))
           when 'L5' then it.with_title
         end as useful,
         it.fill,
         rs.ok_pct, rs.ms_per_item
  from arms a
  cross join price cross join promo cross join l3n
  left join v_bk_quality q on q.lane = a.lane and q.arm = a.arm
  left join cst on cst.lane = a.lane and cst.arm = a.arm
  left join v_bk_arm_stats rs on rs.lane = case when a.arm = 'tapline_posts' then 'L2' else a.lane end
                             and rs.arm = case when a.arm = 'tapline_posts' then 'tapline_company' else a.arm end
  left join it on it.lane = a.lane and it.arm = a.arm
  left join l3w on a.lane = 'L3' and l3w.arm = a.arm
  left join pre on a.lane = 'L1' and pre.arm = a.arm
  left join down on a.lane = 'L1' and down.arm = a.arm
), c as (
  select m.*, m.usd_list / nullif(m.useful, 0) as cost_per_useful from m
), n as (
  select c.*,
         max(quality) over b as mx_q, max(yield) over b as mx_y, max(fill) over b as mx_f,
         min(cost_per_useful) over b as mn_c, max(ok_pct) over b as mx_ok,
         min(ms_per_item) filter (where ms_per_item > 0) over b as mn_ms
  from c
  window b as (partition by lane, bracket)
), s as (
  select n.*, w.w_quality, w.w_yield, w.w_cost, w.w_fill, w.w_rel,
         case when mx_q > 0 then 100 * coalesce(quality, 0) / mx_q end as s_quality,
         case when w.w_yield > 0 and mx_y > 0 then 100 * coalesce(yield, 0) / mx_y end as s_yield,
         case when mn_c is null then null when cost_per_useful is null then 0 when cost_per_useful = 0 then 100
              else 100 * mn_c / cost_per_useful end as s_cost,
         case when w.w_fill > 0 and mx_f > 0 then 100 * coalesce(fill, 0) / mx_f end as s_fill,
         case when mx_ok > 0 then (100 * coalesce(ok_pct, 0) / mx_ok
              + case when ms_per_item > 0 and mn_ms > 0 then 100 * mn_ms / ms_per_item else 0 end) / 2 end as s_rel
  from n join w on w.lane = n.lane
), t as (
  select s.*,
         round((w_quality * coalesce(s_quality, 0) + w_yield * coalesce(s_yield, 0) + w_cost * coalesce(s_cost, 0)
                + w_fill * coalesce(s_fill, 0) + w_rel * coalesce(s_rel, 0))
               / nullif(w_quality * (s_quality is not null)::int + w_yield * (s_yield is not null)::int
                        + w_cost * (s_cost is not null)::int + w_fill * (s_fill is not null)::int
                        + w_rel * (s_rel is not null)::int, 0), 1) as total,
         not (lane in ('L1', 'L3') and precision is not null and precision < 0.70) as eligible,
         case when lane in ('L1', 'L3') then coalesce(n_labels, 0) < 20 else coalesce(n_golden, 0) < 20 end as indicative
  from s
), b as (
  select t.*, max(total) filter (where eligible) over (partition by lane, bracket) as best_total from t
), win as (     -- within 5 points of the best eligible arm is a tie: the cheaper arm at list price wins
  select distinct on (lane, bracket) lane, bracket, arm,
         count(*) over (partition by lane, bracket) as tied
  from b
  where eligible and total is not null and total >= best_total - 5
  order by lane, bracket, cost_per_useful nulls last, usd_list, total desc
)
select b.lane, b.bracket, b.provider, b.arm,
       round(b.quality, 3) as quality, b.yield, b.yield_basis,
       round(b.usd_list, 6) as usd_list, round(b.usd_payg, 6) as usd_payg, b.useful,
       round(b.cost_per_useful, 5) as cost_per_useful, round(b.fill, 3) as fill, b.ok_pct, b.ms_per_item,
       round(b.s_quality, 1) as s_quality, round(b.s_yield, 1) as s_yield, round(b.s_cost, 1) as s_cost,
       round(b.s_fill, 1) as s_fill, round(b.s_rel, 1) as s_rel,
       b.total, b.n_labels, b.n_golden, b.precision, b.eligible, b.indicative,
       (win.arm is not null) as is_winner, coalesce(win.tied > 1, false) as tie,
       b.n_claude_labels                      -- how many of n_labels are Claude's and not the user's
from b
left join win on win.lane = b.lane and win.bracket = b.bracket and win.arm = b.arm;

-- Blind label queue: no provider, arm or item_id (ADR-149). The console saves by blind_code.
-- Links and texts go through bk_neutral_url() and bk_neutral_text(). L3 shows no description: one news arm repeats the
-- title there and the other returns a summary. Posts stay recognizable by their link, which the labeler needs.
create or replace view v_bk_label_queue as
select l.blind_code, i.lane, i.company_name, i.company_domain, i.employee_count, i.country,
       i.title, i.posted_at, bk_neutral_url(i.source_url) as source_url,
       jsonb_strip_nulls(jsonb_build_object(
         'description', case when i.lane <> 'L3' then left(bk_neutral_text(i.fields->>'description'), 600) end,
         'location',    i.fields->>'location',
         'publisher',   i.fields->>'publisher',
         'person_name', i.person_name,
         'headline',    i.fields->>'headline',
         'check',       case when amb.golden is not null then 'Same person as golden contact ' || amb.golden
                             || ' at this account? correct = yes' end)) as facts,
       l.correct, l.relevant, l.stale, l.masked, l.note, l.labeled_by, l.labeled_at,
       l.prelabel
from bk_labels l join bk_items i on i.item_id = l.item_id
left join lateral (
  select string_agg(x->>'full_name', ' / ') as golden
  from bk_golden g cross join jsonb_array_elements(g.truth->'people') x
  where i.lane = 'L4' and g.lane = 'L4' and g.key = coalesce(i.query_id, i.company_li)
    and bk_person_ambiguous(bk_person_key(i.person_name), bk_person_key(x->>'full_name'))
) amb on true
order by l.blind_code;

-- 5. Functions ---------------------------------------------------------------
create or replace function bk_sample_for_labels(p_lane text, p_per_arm int) returns int
language sql as $$
  with picked as (
    select i.item_id, row_number() over (partition by i.arm order by random()) as rn
    from bk_items i
    join bk_runs r on r.run_id = i.run_id and r.kind = 'main'
    where i.lane = p_lane
      and i.arm not in ('tapline_basic','apify_valig')   -- cheap L1 arms are scored on overlap and fill only
      and not exists (select 1 from bk_labels l where l.item_id = i.item_id)
  ), ins as (
    insert into bk_labels (item_id, blind_code)
    select item_id, substr(md5(item_id::text || clock_timestamp()::text), 1, 8)
    from picked where rn <= p_per_arm
    returning 1
  )
  select count(*)::int from ins;
$$;

-- Save one label by blind code. p = {blind_code, correct, relevant, stale, masked, note, labeled_by}.
-- labeled_by defaults to 'mohamed'. A pre-label never overwrites a human label; a human label keeps the
-- pre-label it replaces in prelabel. Returns 1 when a row changed, else 0.
create or replace function bk_save_label(p jsonb) returns int
language plpgsql as $$
declare v_by text := coalesce(nullif(p->>'labeled_by', ''), 'mohamed'); v_n int;
begin
  if v_by not in ('mohamed', 'claude_prelabel') then raise exception 'bk_save_label: bad labeled_by %', v_by; end if;
  update bk_labels l set
    prelabel   = case when v_by = 'mohamed' and l.labeled_by = 'claude_prelabel'
                      then jsonb_build_object('correct', l.correct, 'relevant', l.relevant, 'stale', l.stale,
                                              'masked', l.masked, 'note', l.note, 'labeled_at', l.labeled_at)
                      else l.prelabel end,
    correct    = case when p ? 'correct'  then (p->>'correct')::boolean  else l.correct end,
    relevant   = case when p ? 'relevant' then (p->>'relevant')::smallint else l.relevant end,
    stale      = case when p ? 'stale'    then (p->>'stale')::boolean    else l.stale end,
    masked     = case when p ? 'masked'   then (p->>'masked')::boolean   else l.masked end,
    note       = case when p ? 'note'     then left(p->>'note', 500)     else l.note end,
    labeled_by = v_by,
    labeled_at = now()
  where l.blind_code = p->>'blind_code'
    and not (v_by = 'claude_prelabel' and coalesce(l.labeled_by, '') = 'mohamed');
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Personal data inside non-person payloads (company employee lists, job posters, recruiters, ADR-151).
-- The sub-workflows store L1 to L3 raw items through this; bk_purge_person_raw() applies it as a backstop.
create or replace function bk_strip_person(p jsonb) returns jsonb
language sql immutable as $$
  select case when jsonb_typeof(p) is distinct from 'object' then p else
    (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(p) e
     where e.key <> 'employees' and e.key !~ '^(jobPoster|recruiter)') #- '{details,jobPoster}'
  end
$$;

-- Close-out: delete person payloads (L4, L5) and strip person keys from every other raw row.
-- Returns rows deleted + rows stripped.
-- Golden disagreements to the blind label queue (plan 9.5): L2 rows whose LinkedIn size band differs from the
-- golden account's band, split evenly over the arms. Returns the number of items queued.
create or replace function bk_queue_golden_disagreements(p_lane text, p_limit int default 15) returns int
language sql as $$
  with base as (
    select i.item_id, i.arm
    from bk_items i
    join bk_runs r on r.run_id = i.run_id and r.kind = 'main'
    join bk_golden g on g.lane = i.lane and i.entity_key = 'co:' || g.key
    where p_lane = 'L2' and i.lane = 'L2'
      and bk_size_band(i.employee_count) is not null
      and bk_size_band((g.truth->>'employee_count')::int) is not null
      and bk_size_band(i.employee_count) <> bk_size_band((g.truth->>'employee_count')::int)
      and not exists (select 1 from bk_labels l where l.item_id = i.item_id)
  ), cand as (
    select item_id, row_number() over (partition by arm order by random()) as rn from base
  ), per as (
    select ceil(p_limit::numeric / greatest((select count(distinct arm) from base), 1)) as k
  ), ins as (
    insert into bk_labels (item_id, blind_code)
    select item_id, substr(md5(item_id::text || clock_timestamp()::text), 1, 8)
    from cand cross join per where rn <= per.k
    returning 1
  )
  select count(*)::int from ins;
$$;

-- L4 ambiguous names to the blind label queue: an item whose person key is not equal to any golden contact at
-- its account but is ambiguous with one (same last name, different first name or an initial). p_kind 'main'
-- for scored runs. Returns the number of items queued.
create or replace function bk_queue_name_ambiguous(p_kind text default 'main') returns int
language sql as $$
  with cand as (
    select i.item_id
    from bk_items i
    join bk_runs r on r.run_id = i.run_id and r.kind = p_kind
    join bk_golden g on g.lane = 'L4' and g.key = coalesce(i.query_id, i.company_li)
    where i.lane = 'L4'
      and not exists (select 1 from bk_labels l where l.item_id = i.item_id)
      and not exists (select 1 from jsonb_array_elements(g.truth->'people') x
                      where bk_person_key(x->>'full_name') = bk_person_key(i.person_name))
      and exists (select 1 from jsonb_array_elements(g.truth->'people') x
                  where bk_person_ambiguous(bk_person_key(i.person_name), bk_person_key(x->>'full_name')))
  ), ins as (
    insert into bk_labels (item_id, blind_code)
    select item_id, substr(md5(item_id::text || clock_timestamp()::text), 1, 8) from cand
    returning 1
  )
  select count(*)::int from ins;
$$;

create or replace function bk_purge_person_raw() returns int
language sql as $$
  with d as (delete from bk_raw where is_person returning 1),
  s as (update bk_raw set item = bk_strip_person(item)
        where not is_person and item is distinct from bk_strip_person(item) returning 1)
  select ((select count(*) from d) + (select count(*) from s))::int;
$$;

commit;
