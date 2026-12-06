-- Inputs for one lane ($1 lane, $2 limit, $3 kind, $4 input_override). L2 = 30 golden then L1 companies; L3 = L2 inputs, known triggers first.
-- L3 params (ADR-149): news_query = '"<name>" <first L2 specialty>', or the bare quoted name when the L2 page has none (never the
-- industry); identical for both news arms. specialties (all, L2 page), industry (L2, else account) and domain (L2, else account)
-- feed the soft post-filter in Normalize.
-- L3 and L5 pilots only: a non-empty input_override (comma-separated slugs) picks the inputs: company slugs replace the L2 inputs
-- for L3, golden profile slugs filter the L5 golden set. Main runs ignore it.
with p as (select $1::text as lane, $2::int as lim, $3::text as kind, coalesce($4::text, '') as ov),
ov as (
  select distinct lower(trim(x)) as key from p cross join lateral regexp_split_to_table(p.ov, ',') as x(x)
  where p.lane in ('L3', 'L5') and p.kind = 'pilot' and trim(x) <> ''),
l2prev as (
  select distinct x.key from bk_runs r cross join p
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.summary->'inputs') = 'array' then r.summary->'inputs' else '[]'::jsonb end) as x(key)
  where r.lane = 'L2' and r.kind = p.kind and not exists (select 1 from ov)
  union select ov.key from ov cross join p where p.lane = 'L3'),
names as (
  select distinct on (i.company_li) i.company_li, i.company_name
  from bk_items i join bk_runs r on r.run_id = i.run_id cross join p
  where r.kind = p.kind and i.company_li is not null and i.company_name is not null
  order by i.company_li, (i.lane = 'L2') desc, i.item_id desc),
l1co as (
  select i.company_li as key, max(i.company_name) as name
  from bk_items i join bk_runs r on r.run_id = i.run_id cross join p
  where i.lane = 'L1' and r.kind = p.kind and i.company_li is not null
    and i.company_li not in (select key from bk_golden where lane = 'L2')
  group by i.company_li),
l3x as (
  select l.key, coalesce(n.company_name, g2.truth->>'company_name', a3.company_name) as name,
         (select coalesce(jsonb_agg(lower(trim(sp.v)) order by sp.o) filter (where nullif(trim(sp.v), '') is not null), '[]'::jsonb)
          from (select r.item->'specialties' as arr from bk_calls c join bk_raw r on r.call_id = c.call_id join bk_runs rr on rr.run_id = c.run_id cross join p
                where c.lane = 'L2' and c.ok and rr.kind = p.kind and c.query_id = l.key and jsonb_typeof(r.item->'specialties') = 'array'
                order by (c.arm = 'tapline_company') desc, c.call_id desc limit 1) s
          cross join lateral jsonb_array_elements_text(s.arr) with ordinality as sp(v, o)) as specs,
         lower(coalesce(
           (select i.industry from bk_items i join bk_runs rr on rr.run_id = i.run_id cross join p
            where i.lane = 'L2' and rr.kind = p.kind and i.company_li = l.key and i.industry is not null
            order by (i.arm = 'tapline_company') desc, i.item_id desc limit 1),
           a3.industry)) as ind,
         lower(coalesce(
           (select i.company_domain from bk_items i join bk_runs rr on rr.run_id = i.run_id cross join p
            where i.lane = 'L2' and rr.kind = p.kind and i.company_li = l.key and i.company_domain is not null
            order by (i.arm = 'tapline_company') desc, i.item_id desc limit 1),
           a3.domain)) as dom,
         case when g3.key is null then 1 else 0 end as grp, md5(l.key) as ord
  from l2prev l left join names n on n.company_li = l.key
  left join bk_golden g2 on g2.lane = 'L2' and g2.key = l.key left join bk_golden g3 on g3.lane = 'L3' and g3.key = l.key
  left join accounts a3 on a3.account_id = g3.truth->>'account_id'),
src as (
  select 'L1' as lane, q.query_id as key, q.params->>'keywords' as name, q.params, 0 as grp, q.query_id as ord
  from bk_queries q where q.lane = 'L1' and q.active
  union all select 'L2', g.key, g.truth->>'company_name', null::jsonb, 0, g.key from bk_golden g where g.lane = 'L2'
  union all select 'L2', c.key, c.name, null::jsonb, 1, md5(c.key) from l1co c
  union all select 'L3', x.key, x.name,
                   jsonb_build_object('news_query', '"' || x.name || '"' || coalesce(' ' || (x.specs->>0), ''), 'disambiguator', x.specs->>0,
                                      'specialties', coalesce(x.specs, '[]'::jsonb), 'industry', x.ind, 'domain', x.dom),
                   x.grp, x.ord
    from l3x x
  -- L4 (ADR-149, set after the pilot): match_name = account name with a bare domain cut to its root and a legal suffix dropped;
  -- the Brave query is the quoted match_name only (role words made Brave ignore the name), roles rank inside the gated results.
  union all select 'L4', g.key, a.company_name,
                   jsonb_build_object('match_name', m.mn, 'domain', lower(a.domain),
                                      'people_query', 'site:www.linkedin.com/in "' || m.mn || '"'), 0, g.key
    from bk_golden g left join accounts a on a.account_id = g.truth->>'account_id'
    cross join lateral (select trim(regexp_replace(
                          regexp_replace(trim(a.company_name), '^(https?://)?(www\.)?([a-z0-9-]+)\.[a-z]{2,}(\.[a-z]{2,})?/?$', '\3', 'i'),
                          '[[:space:],]+(ab|gmbh|ag|inc|llc|ltd|limited|plc|sl|sa|sas|srl|bv|oy|as|aps|kg|corp)\.?$', '', 'i')) as mn) m
    where g.lane = 'L4'
  union all select 'L5', g.key, null, null::jsonb, 0, g.key from bk_golden g
    where g.lane = 'L5' and (not exists (select 1 from ov) or g.key in (select key from ov)))
select s.key, s.name, s.params from src s cross join p
where s.lane = p.lane and (s.lane not in ('L3', 'L4') or s.name is not null)
order by s.grp, s.ord
limit (select lim from p)