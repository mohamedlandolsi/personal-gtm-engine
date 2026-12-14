-- =====================================================================
-- Sprint 19: freeze round 1 of the bake-off before L1 round 2 and before promotion (plan sections 9.4 and 9.5).
-- Needs db/s19_source_bakeoff.sql first (bk_shortlist, bk_norm_domain without link shorteners, v_bk_pregate.is_new).
-- One transaction. It refuses to run while a run is open, after round 2, or after promotion.
-- A second run changes nothing. No provider calls, no credits; only bk_ tables are written.
-- Rows stay in Neon and never enter the repo (ADR-151).
--   1. L5: an Apify row whose LinkedIn URL has changed goes back to the contact that was asked for
--   2. bk_shortlist: every qualified_new company of the two rich L1 arms, ranked by the plan 9.4 rule
--   3. bk_labels: L1 30 per rich arm, L3 20 per arm, L2 size disagreements up to 15
-- =====================================================================
begin;

do $$
begin
  if exists (select 1 from bk_runs where status = 'running') then
    raise exception 's19 freeze: a run is still open';
  end if;
  if exists (select 1 from bk_runs where kind = 'main' and round > 1) then
    raise exception 's19 freeze: round 2 has started, round 1 can no longer be frozen on its own';
  end if;
  if exists (select 1 from bk_promoted) then
    raise exception 's19 freeze: companies are already promoted';
  end if;
  if (select count(distinct lane) from bk_runs where kind = 'main' and status = 'done') < 5 then
    raise exception 's19 freeze: not every lane has a finished round 1 run';
  end if;
end $$;

select setseed(0.19);  -- fixed before the sample is drawn, so it is not picked by hand

-- 1. L5, changed profile URLs. The actor answers with the current slug, the golden set holds the one we asked for.
with moved as (
  select i.item_id, s.asked
  from bk_raw b
  join bk_calls c on c.call_id = b.call_id and c.lane = 'L5' and c.arm = 'apify_profile' and not c.superseded
  join bk_runs r on r.run_id = c.run_id and r.kind = 'main'
  cross join lateral (
    select lower(substring(b.item->'originalQuery'->>'url' from '/in/([^/?#]+)')) as asked,
           lower(b.item->>'publicIdentifier') as got) s
  join bk_items i on i.call_id = b.call_id and i.entity_key = 'in:' || s.got
  where s.asked <> s.got
    and exists (select 1 from bk_golden g where g.lane = 'L5' and g.key = s.asked)
    and not exists (select 1 from bk_golden g where g.lane = 'L5' and g.key = s.got)
    and not exists (select 1 from bk_items x where x.run_id = i.run_id and x.arm = i.arm and x.entity_key = 'in:' || s.asked)
)
update bk_items i set entity_key = 'in:' || m.asked, query_id = m.asked
from moved m where i.item_id = m.item_id;

-- 2. Shortlist, one row per domain. Rank = title match, then size closeness to 10 to 50 people (plan 9.4);
--    ties go to the newest posting, then the domain name.
--    arms = every L1 arm that returned the company (plan 9.4 step 4), qualified_arms = the arms whose row passed the gates.
with p as materialized (       -- the view is costly: read it once
  select * from v_bk_pregate
), q as (
  select * from p where qualified_new
), best as (
  select distinct on (company_domain) *
  from q
  order by company_domain, title_match desc nulls last, size_gap, best_posted desc nulls last, company_li, arm
), qa as (
  select company_domain, array_agg(distinct arm order by arm) as qualified_arms from q group by company_domain
), hit as (                   -- rows of the same company in any arm: same LinkedIn page or same domain
  select k.company_domain, p.provider, p.arm from (select distinct company_domain, company_li from q) k join p on p.company_li = k.company_li
  union
  select k.company_domain, p.provider, p.arm from (select distinct company_domain from q) k join p on p.company_domain = k.company_domain
), seen as (
  select company_domain, array_agg(distinct provider order by provider) as providers, array_agg(distinct arm order by arm) as arms
  from hit group by company_domain
)
insert into bk_shortlist (company_domain, rank_no, company_li, company_name, providers, arms, qualified_arms,
                          employee_count, country, industry, best_title, best_posted, title_match, size_gap)
select b.company_domain,
       row_number() over (order by b.title_match desc nulls last, b.size_gap, b.best_posted desc nulls last, b.company_domain),
       b.company_li, b.company_name, seen.providers, seen.arms, qa.qualified_arms,
       b.employee_count, b.country, b.industry, b.best_title, b.best_posted, b.title_match, b.size_gap
from best b join qa using (company_domain) join seen using (company_domain)
where not exists (select 1 from bk_shortlist);

-- 3. Blind labels. A lane that already has labels is skipped, so a second run never adds a second sample.
select l.lane,
       case when exists (select 1 from bk_labels b join bk_items i using (item_id) where i.lane = l.lane) then 0
            when l.lane = 'L2' then bk_queue_golden_disagreements('L2', 15)
            else bk_sample_for_labels(l.lane, l.per_arm) end as queued
from (values ('L1', 30), ('L2', 0), ('L3', 20)) as l(lane, per_arm);

-- What was frozen (counts only)
select (select count(*) from bk_shortlist)::int as shortlist,
       (select count(*) from bk_labels)::int as labels,
       (select count(*) from bk_labels b join bk_items i using (item_id) where i.lane = 'L1')::int as labels_l1,
       (select count(*) from bk_labels b join bk_items i using (item_id) where i.lane = 'L2')::int as labels_l2,
       (select count(*) from bk_labels b join bk_items i using (item_id) where i.lane = 'L3')::int as labels_l3;

commit;
