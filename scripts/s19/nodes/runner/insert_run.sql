-- Open the run row. A resume (Run Settings resume_run = this run_id) reopens an unfinished run of the same lane, round
-- and kind instead: the original opening balances stay, and a resumes[] entry records this segment's opening balances,
-- what was already logged, and the balance change since the run started that no logged call explains (crash gap:
-- unlogged calls plus outside use). Always one row: run_id is null when nothing was opened (the run_id exists and is
-- not a valid resume), and Release Specs then stops the run. done = arm|query_id pairs that already have a stage-one
-- call in the run (follow-ups and superseded calls excluded: L1 company look-ups, L4 profile calls); Release Specs
-- skips them, so a superseded query is called again on every arm.
with opened as (
  insert into bk_runs as b (run_id, lane, round, arms, kind, summary)
  values ($1, $2, $3::int, string_to_array($4, ','), $5, $6::jsonb)
  on conflict (run_id) do update set
    status = 'running',
    finished_at = null,
    summary = b.summary || jsonb_build_object('resumes', coalesce(b.summary->'resumes', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'resumed_at', now(),
      'prior_status', b.status,
      'specs', excluded.summary->'specs',
      'tapline_before', excluded.summary->'tapline_before',
      'apify_before', excluded.summary->'apify_before',
      'tapline_logged_before', (select coalesce(sum(credits), 0) from bk_calls where run_id = b.run_id),
      'apify_logged_before', (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = b.run_id),
      'tapline_gap', (b.summary->>'tapline_before')::numeric - (excluded.summary->>'tapline_before')::numeric
                     - (select coalesce(sum(credits), 0) from bk_calls where run_id = b.run_id),
      'apify_gap', (excluded.summary->>'apify_before')::numeric - (b.summary->>'apify_before')::numeric
                   - (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = b.run_id))))
  where excluded.summary->'settings'->>'resume_run' = b.run_id
    and b.status in ('running', 'failed') and b.lane = excluded.lane and b.round = excluded.round and b.kind = excluded.kind
  returning b.run_id
)
select (select run_id from opened) as run_id,
       (select coalesce(jsonb_agg(distinct c.arm || '|' || coalesce(c.query_id, '')), '[]'::jsonb)
        from bk_calls c where c.run_id = $1 and not c.superseded
          and not ((c.target = '/v1/linkedin/company' and $2 = 'L1') or (c.target = '/v1/linkedin/profile' and $2 = 'L4'))) as done