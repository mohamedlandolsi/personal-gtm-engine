with x as (
  select * from jsonb_to_recordset($1::jsonb) as t(call_id bigint, run_id text, lane text, provider text, arm text, query_id text,
    entity_key text, company_name text, company_li text, company_domain text, employee_count int, country text, industry text,
    title text, person_name text, posted_at date, source_url text, fields jsonb, fill_score numeric, company_match text)
), ins as (
  insert into bk_items (call_id, run_id, lane, provider, arm, query_id, entity_key, company_name, company_li, company_domain,
                        employee_count, country, industry, title, person_name, posted_at, source_url, fields, fill_score, company_match)
  select call_id, run_id, lane, provider, arm, query_id, entity_key, company_name, company_li, company_domain,
         employee_count, country, industry, title, person_name, posted_at, source_url, coalesce(fields, '{}'::jsonb), fill_score, company_match
  from x
  on conflict (run_id, arm, entity_key) do nothing
  returning 1
)
select (select count(*) from ins)::int as inserted, (select count(*) from x)::int as received