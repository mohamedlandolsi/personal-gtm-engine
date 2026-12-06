-- Close the run: status, balances after, ledger totals and both reconciliations (plan section 11 checks 1 and 2).
-- Apify: unrounded; apify_unattributed = meter delta minus logged run charges (per lane it must stay within $0.001).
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
    'tapline_logged', (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id),
    'apify_logged', (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id),
    'tapline_delta', (r.summary->>'tapline_before')::numeric - nullif($3, '')::numeric,
    'apify_delta', nullif($4, '')::numeric - (r.summary->>'apify_before')::numeric,
    'apify_unattributed', (nullif($4, '')::numeric - (r.summary->>'apify_before')::numeric)
                          - (select coalesce(sum(usd_actual), 0) from bk_calls where run_id = r.run_id),
    -- round 2 reuses earlier company pages: each reused look-up would have cost 1 credit; scoring uses the no-cache figure
    'tapline_reused_lookups', (select count(distinct company_li) from bk_items
                               where run_id = r.run_id and fields->>'company_cached' = 'true'),
    'tapline_credits_nocache_equiv', (select coalesce(sum(credits), 0) from bk_calls where run_id = r.run_id)
                                     + (select count(distinct company_li) from bk_items
                                        where run_id = r.run_id and fields->>'company_cached' = 'true'),
    'calls', (select count(*) from bk_calls where run_id = r.run_id),
    'calls_failed', (select count(*) from bk_calls where run_id = r.run_id and not ok),
    'items', (select count(*) from bk_items where run_id = r.run_id))
where r.run_id = $1
returning r.run_id, r.status, r.summary