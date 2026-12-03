with j as (select $1::jsonb as j),
c as (
  insert into bk_calls (run_id, query_id, lane, provider, arm, target, request, page, http_status, ok, error,
                        latency_ms, items_returned, credits, usd_actual, apify_run_id)
  select j->>'run_id', nullif(j->>'query_id', ''), j->>'lane', j->>'provider', j->>'arm', j->>'target',
         coalesce(j->'request', '{}'::jsonb), coalesce((j->>'page')::int, 1), (j->>'http_status')::int,
         coalesce((j->>'ok')::boolean, false), nullif(j->>'error', ''), (j->>'latency_ms')::int,
         coalesce((j->>'items_returned')::int, 0), coalesce((j->>'credits')::numeric, 0),
         coalesce((j->>'usd_actual')::numeric, 0), nullif(j->>'apify_run_id', '')
  from j
  returning call_id
),
r as (
  -- L1 to L3: person keys (employees, jobPoster*, recruiter*) are stripped before storage (ADR-151); L4/L5 keep is_person payloads
  insert into bk_raw (call_id, item, is_person)
  select c.call_id,
         case when j.j->>'lane' in ('L1', 'L2', 'L3') then bk_strip_person(x) else x end,
         coalesce((j.j->>'is_person')::boolean, false)
  from c cross join j cross join lateral jsonb_array_elements(coalesce(j.j->'raw', '[]'::jsonb)) as x
  returning 1
)
select c.call_id, (select count(*) from r)::int as raw_rows from c