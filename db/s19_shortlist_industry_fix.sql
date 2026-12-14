-- =====================================================================
-- Sprint 19: apply the company page industry rule to the shortlist frozen on 2026-12-14 (ADR-149 note of that day).
-- Needs db/s19_source_bakeoff.sql first (bk_shortlist.excluded, v_bk_pregate.industry_from_page).
-- Nothing is deleted and no rank changes: a recruiter gets excluded = 'page_industry' and promotion skips it
-- (where excluded is null order by rank_no). An arm that returned the company and now passes is added to
-- qualified_arms. A second run changes nothing. No provider calls, no credits; only bk_shortlist is written.
-- =====================================================================
begin;

do $$
begin
  if exists (select 1 from bk_runs where status = 'running') then
    raise exception 's19 shortlist fix: a run is still open';
  end if;
  if exists (select 1 from bk_promoted) then
    raise exception 's19 shortlist fix: companies are already promoted';
  end if;
end $$;

with p as materialized (
  select company_li, arm, industry, industry_ok, qualified_new from v_bk_pregate where industry_from_page
), f as (
  select s.company_domain, max(p.industry) as industry, bool_and(p.industry_ok) as industry_ok,
         array_agg(distinct p.arm) filter (where p.qualified_new and p.arm = any(s.arms)) as now_ok
  from bk_shortlist s join p on p.company_li = s.company_li
  group by s.company_domain
), n as (
  select f.company_domain, f.industry,
         case when not f.industry_ok then 'page_industry' end as excluded,
         case when f.industry_ok
              then (select array_agg(distinct a order by a) from unnest(s.qualified_arms || coalesce(f.now_ok, '{}')) a)
              else s.qualified_arms end as qualified_arms
  from f join bk_shortlist s using (company_domain)
)
update bk_shortlist s
set industry = n.industry, excluded = n.excluded, qualified_arms = n.qualified_arms
from n
where n.company_domain = s.company_domain
  and (s.industry, s.excluded, s.qualified_arms) is distinct from (n.industry, n.excluded, n.qualified_arms);

select count(*)::int as shortlist,
       count(*) filter (where excluded is null)::int as eligible,
       count(*) filter (where excluded = 'page_industry')::int as recruiters_out
from bk_shortlist;

commit;
