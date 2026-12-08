-- Stage-one raw of this run (L1 and L4). Round 2 and later: also the company pages fetched in earlier L1 rounds
-- of the same kind (cached = true), so those companies are not looked up again. Superseded calls (a resumed run
-- re-called that query) are skipped.
select c.call_id, c.arm, c.target, c.query_id, c.ok, r.raw_id, r.item, false as cached
from bk_calls c join bk_raw r on r.call_id = c.call_id
where c.run_id = $1 and c.lane in ('L1', 'L4') and not c.superseded
union all
select c.call_id, c.arm, c.target, c.query_id, c.ok, r.raw_id, r.item, true
from bk_calls c
join bk_raw r on r.call_id = c.call_id
join bk_runs rr on rr.run_id = c.run_id
where $2::int >= 2 and c.lane = 'L1' and c.target = '/v1/linkedin/company' and c.ok and not c.superseded
  and rr.kind = $3 and rr.round < $2::int and c.run_id <> $1
order by 1, 6