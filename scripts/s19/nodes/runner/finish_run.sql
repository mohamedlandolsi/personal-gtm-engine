-- Close the run: status, balances after, ledger totals and both reconciliations (plan section 11 checks 1 and 2).
-- Apify: unrounded; apify_unattributed = meter delta minus logged run charges (per lane it must stay within $0.001).
-- A resumed run (summary.resumes, see Insert Run) reconciles its last segment: balances from that resume's opening
-- readings, logged = calls made since that resume (by called_at, so Update Cost re-pricing earlier Apify runs does not
-- move the segment); the *_total keys keep the whole run. resume_gap_final recomputes the crash gap with those final
-- earlier prices. calls, calls_failed and the no-cache figure skip superseded calls (a query the resume called again);
-- superseded_* keeps what they cost. A resumed round 1 run records round2_due_at = 72 h after this finish, next to the
-- original started_at.
with seg as (
  select run_id, (summary ? 'resumes') as resumed,
         coalesce(summary->'resumes'->-1->>'tapline_before', summary->>'tapline_before')::numeric as tap0,
         coalesce(summary->'resumes'->-1->>'apify_before', summary->>'apify_before')::numeric as apf0,
         coalesce((summary->'resumes'->-1->>'resumed_at')::timestamptz, '-infinity'::timestamptz) as t0
  from bk_runs where run_id = $1
)
update bk_runs r set
  finished_at = now(),
  status = case when $2 = '' then 'done' when $2 like '%bk_guard%' then 'stopped_budget' else 'failed' end,
  summary = r.summary || jsonb_build_object(
    'stop_reason', nullif($2, ''),
    -- L3 soft post-filter (ADR-149), second view only: kept top-3 articles per arm with filter_pass = false
    'noise_dropped', (select coalesce(jsonb_object_agg(arm, n), '{}'::jsonb) from (
                        select arm, count(*) filter (where fields->>'filter_pass' = 'false') as n from bk_items
                        where run_id = r.run_id and lane = 'L3' and fields ? 'filter_pass' group by arm) f),
    -- provider use between runs (e.g. the scheduled digest): this run's opening balance against the last run's closing one.
    -- Recorded, never a blocker; only an in-run reconciliation mismatch fails a run.
    'outside_spend_since_last', (select jsonb_build_object('since_run', p.run_id,
                                   'tapline', (p.summary->>'tapline_after')::numeric - (r.summary->>'tapline_before')::numeric,
                                   'apify', (r.summary->>'apify_before')::numeric - (p.summary->>'apify_after')::numeric)
                                 from bk_runs p
                                 where p.run_id <> r.run_id and p.finished_at < r.started_at and p.summary ? 'tapline_after'
                                 order by p.finished_at desc limit 1),
    'tapline_after', nullif($3, '')::numeric,
    'apify_after', nullif($4, '')::numeric,
    'tapline_logged', (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id and called_at >= seg.t0),
    'apify_logged', (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id and called_at >= seg.t0),
    'tapline_delta', seg.tap0 - nullif($3, '')::numeric,
    'apify_delta', nullif($4, '')::numeric - seg.apf0,
    'apify_unattributed', (nullif($4, '')::numeric - seg.apf0)
                          - (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id and called_at >= seg.t0),
    -- round 2 reuses earlier company pages: each reused look-up would have cost 1 credit; scoring uses the no-cache figure
    'tapline_reused_lookups', (select count(distinct company_li) from bk_items
                               where run_id = r.run_id and fields->>'company_cached' = 'true'),
    'tapline_credits_nocache_equiv', (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id and not superseded)
                                     + (select count(distinct company_li) from bk_items
                                        where run_id = r.run_id and fields->>'company_cached' = 'true'),
    'calls', (select count(*) from bk_calls where run_id = r.run_id and not superseded),
    'calls_failed', (select count(*) from bk_calls where run_id = r.run_id and not ok and not superseded),
    'items', (select count(*) from bk_items where run_id = r.run_id))
    || case when seg.resumed then jsonb_build_object(
         'tapline_logged_total', (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id),
         'apify_logged_total', (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id),
         'superseded_calls', (select count(*) from bk_calls where run_id = r.run_id and superseded),
         'superseded_credits', (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id and superseded),
         'superseded_usd', (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id and superseded),
         'resume_gap_final', jsonb_build_object(
           'tapline', (r.summary->>'tapline_before')::numeric - seg.tap0
                      - (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id and called_at < seg.t0),
           'apify', seg.apf0 - (r.summary->>'apify_before')::numeric
                    - (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id and called_at < seg.t0)),
         'first_started_at', r.started_at,
         'resume_finished_at', now(),
         'round2_due_at', case when r.round = 1 then now() + interval '72 hours' end) else '{}'::jsonb end
from seg
where r.run_id = seg.run_id
returning r.run_id, r.status, r.summary