-- Inputs for one lane ($1 lane, $2 limit, $3 kind, $4 input_override). L2 = 30 golden then L1 companies; L3 = L2 inputs, known triggers first.
-- L3 pilot only: a non-empty input_override (comma-separated company slugs) replaces the L2 inputs. Main runs ignore it.
with p as (select $1::text as lane, $2::int as lim, $3::text as kind, coalesce($4::text, '') as ov),
ov as (
  select distinct lower(trim(x)) as key from p cross join lateral regexp_split_to_table(p.ov, ',') as x(x)
  where p.lane = 'L3' and p.kind = 'pilot' and trim(x) <> ''),
l2prev as (
  select distinct x.key from bk_runs r cross join p
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.summary->'inputs') = 'array' then r.summary->'inputs' else '[]'::jsonb end) as x(key)
  where r.lane = 'L2' and r.kind = p.kind and not exists (select 1 from ov)
  union select key from ov),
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
src as (
  select 'L1' as lane, q.query_id as key, q.params->>'keywords' as name, q.params, 0 as grp, q.query_id as ord
  from bk_queries q where q.lane = 'L1' and q.active
  union all select 'L2', g.key, g.truth->>'company_name', null::jsonb, 0, g.key from bk_golden g where g.lane = 'L2'
  union all select 'L2', c.key, c.name, null::jsonb, 1, md5(c.key) from l1co c
  union all select 'L3', l.key, coalesce(n.company_name, g2.truth->>'company_name', a3.company_name), null::jsonb,
                   case when g3.key is null then 1 else 0 end, md5(l.key)
    from l2prev l left join names n on n.company_li = l.key
    left join bk_golden g2 on g2.lane = 'L2' and g2.key = l.key left join bk_golden g3 on g3.lane = 'L3' and g3.key = l.key
    left join accounts a3 on a3.account_id = g3.truth->>'account_id'
  union all select 'L4', g.key, a.company_name, null::jsonb, 0, g.key
    from bk_golden g left join accounts a on a.account_id = g.truth->>'account_id' where g.lane = 'L4'
  union all select 'L5', g.key, null, null::jsonb, 0, g.key from bk_golden g where g.lane = 'L5')
select s.key, s.name, s.params from src s cross join p
where s.lane = p.lane and (s.lane not in ('L3', 'L4') or s.name is not null)
order by s.grp, s.ord
limit (select lim from p)