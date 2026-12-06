-- =====================================================================
-- Sprint 19: golden sets for the bake-off (plan section 4.5). Needs db/s19_source_bakeoff.sql.
-- Run ONCE per database, in one transaction (setseed only holds inside the session). The production run is
-- the official set; a branch run is only for tests. The rows stay in Neon and never enter the repo (ADR-151).
-- on conflict do nothing: a second run adds nothing to a lane that is already filled.
-- =====================================================================
begin;

select setseed(0.19);  -- reproducible sample

-- L2: 30 accounts with a LinkedIn company URL and a known domain, stratified by source
insert into bk_golden (lane, key, truth, source)
select 'L2', lower(regexp_replace(linkedin_url, '^.*linkedin\.com/company/([^/?#]+).*$', '\1')),
       jsonb_build_object('domain', domain, 'country', country, 'employee_count', employee_count,
                          'company_name', company_name, 'account_source', source, 'account_id', account_id),
       'accounts'
from (select a.*, row_number() over (partition by source order by random()) rn
      from accounts a
      where linkedin_url ~* 'linkedin\.com/company/' and domain is not null) a
where (source = 'yc_directory' and rn <= 14) or (source = 'claude_digest' and rn <= 10)
   or (source = 'hn_hiring' and rn <= 3) or (source = 'clay_experts' and rn <= 3)
on conflict do nothing;

-- L4: 25 accounts whose contact was hand-checked and used in outreach
insert into bk_golden (lane, key, truth, source)
select 'L4', lower(regexp_replace(a.linkedin_url, '^.*linkedin\.com/company/([^/?#]+).*$', '\1')),
       jsonb_build_object('account_id', a.account_id, 'people', jsonb_agg(jsonb_build_object(
         'slug', lower(regexp_replace(c.linkedin_url, '^.*linkedin\.com/in/([^/?#]+).*$', '\1')),
         'title', c.title, 'status', c.status, 'full_name', c.full_name))),
       'contacts'
from accounts a join contacts c on c.account_id = a.account_id
where a.linkedin_url ~* 'linkedin\.com/company/' and c.linkedin_url ~* 'linkedin\.com/in/'
group by a.account_id, a.linkedin_url
having bool_or(c.status = 'used_in_outreach')
order by random() limit 25
on conflict do nothing;

-- L5: 30 used_in_outreach contacts plus every left_company contact
insert into bk_golden (lane, key, truth, source)
select 'L5', lower(regexp_replace(c.linkedin_url, '^.*linkedin\.com/in/([^/?#]+).*$', '\1')),
       jsonb_build_object('contact_id', c.contact_id, 'title', c.title, 'company_name', c.company_name,
                          'domain', c.domain, 'status', c.status),
       'contacts'
from contacts c
where c.linkedin_url ~* 'linkedin\.com/in/'
  and (c.status = 'left_company'
       or c.contact_id in (select contact_id from contacts
                           where status = 'used_in_outreach' and linkedin_url ~* 'linkedin\.com/in/'
                           order by random() limit 30))
on conflict do nothing;

-- L3 (added in Phase A): the dated signal the Claude digest found for its accounts, the "known triggers"
-- of plan section 4.1. v_bk_quality counts only those of L3 input companies inside the run's 90-day window.
insert into bk_golden (lane, key, truth, source)
select 'L3', lower(regexp_replace(a.linkedin_url, '^.*linkedin\.com/company/([^/?#]+).*$', '\1')),
       jsonb_build_object('account_id', a.account_id, 'signal', left(m->>'signal', 300),
                          'signal_url', m->>'signal_url', 'signal_date', m->>'signal_date'),
       'accounts.source_meta'
from accounts a
cross join lateral (select case when a.source_meta ~ '^\s*\{' then a.source_meta::jsonb end as m) x
where a.source = 'claude_digest' and a.linkedin_url ~* 'linkedin\.com/company/'
  and coalesce(x.m->>'signal_date', '') ~ '^\d{4}-\d{2}-\d{2}'
on conflict do nothing;

commit;

-- Counts only (never print names): select lane, count(*) from bk_golden group by lane order by lane;
