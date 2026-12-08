-- Raw items of this run, plus (L3 only) the L2 company payloads of the same kind for the tapline_posts arm,
-- plus (L1 round 2 and later) the company pages of earlier rounds that this run reuses (cached = true).
-- Superseded calls (a resumed run re-called that query) are skipped.
select c.call_id, c.provider, c.arm, c.target, c.query_id, c.ok, c.request, r.raw_id, r.item, false as cached
from bk_calls c join bk_raw r on r.call_id = c.call_id
where c.run_id = $1 and not c.superseded
union all
select c.call_id, c.provider, 'tapline_posts', c.target, c.query_id, c.ok, c.request, r.raw_id, r.item, false
from bk_calls c
join bk_raw r on r.call_id = c.call_id
join bk_runs rr on rr.run_id = c.run_id
where $2 = 'L3' and c.lane = 'L2' and c.arm = 'tapline_company' and c.ok and not c.superseded and rr.kind = $3
  and c.query_id in (select jsonb_array_elements_text(summary->'inputs') from bk_runs where run_id = $1)
union all
select c.call_id, c.provider, c.arm, c.target, c.query_id, c.ok, c.request, r.raw_id, r.item, true
from bk_calls c
join bk_raw r on r.call_id = c.call_id
join bk_runs rr on rr.run_id = c.run_id
where $2 = 'L1' and $4::int >= 2 and c.lane = 'L1' and c.target = '/v1/linkedin/company' and c.ok and not c.superseded
  and rr.kind = $3 and rr.round < $4::int and c.run_id <> $1
order by 1, 8