-- Sprint 19 report query (read-only): L1 geo fit per run and arm.
-- Job location inside the query geo: the job's country (from fields.location) equals the query country,
-- or, for "European Union", is one of the 27 EU members. Unknown = the location names no country we can map
-- (for example "Remote"); a bare "European Union" or "Europe" counts as inside for EU queries only. HQ country (company HQ, where the arm has one) is shown next to it.
-- Default: every main L1 run. For a pilot check, change the runs CTE to the pilot run_id.
with runs as (
  select run_id from bk_runs where lane = 'L1' and kind = 'main'
), eu(country) as (values
  ('austria'), ('belgium'), ('bulgaria'), ('croatia'), ('cyprus'), ('czechia'), ('denmark'), ('estonia'), ('finland'),
  ('france'), ('germany'), ('greece'), ('hungary'), ('ireland'), ('italy'), ('latvia'), ('lithuania'), ('luxembourg'),
  ('malta'), ('netherlands'), ('poland'), ('portugal'), ('romania'), ('slovakia'), ('slovenia'), ('spain'), ('sweden')
), j as (
  select i.run_id, i.arm, i.query_id,
         q.params->>'location' as query_geo,
         i.fields->>'location' as job_location,
         (bk_place(i.fields->>'location')).country as job_country,
         bk_country_norm(i.country) as hq_country
  from bk_items i
  join runs r on r.run_id = i.run_id
  join bk_queries q on q.query_id = i.query_id
  where i.lane = 'L1'
), f as (
  select j.*,
         case when (bk_place(job_location)).country is null    -- no country in the location text
                then case when query_geo = 'European Union' and job_location ~* 'europ' then true end   -- "European Union", "Europe"
              when query_geo = 'European Union' then job_country in (select country from eu)
              else job_country = bk_country_norm(query_geo) end as job_in_geo,
         case when hq_country is null then null
              when query_geo = 'European Union' then hq_country in (select country from eu)
              else hq_country = bk_country_norm(query_geo) end as hq_in_geo
  from j
)
select run_id, arm,
       count(*) as jobs,
       count(*) filter (where job_in_geo) as job_in_geo,
       count(*) filter (where job_in_geo = false) as job_outside,
       count(*) filter (where job_in_geo is null) as job_location_unknown,
       round(100.0 * count(*) filter (where job_in_geo) / nullif(count(*) filter (where job_in_geo is not null), 0), 1) as job_in_geo_pct,
       count(*) filter (where hq_country is not null) as hq_known,
       round(100.0 * count(*) filter (where hq_in_geo) / nullif(count(*) filter (where hq_in_geo is not null), 0), 1) as hq_in_geo_pct,
       (select string_agg(c || ' ' || n, ', ' order by n desc, c)
          from (select coalesce(hq_country, 'unknown') as c, count(*) as n from f f2
                where f2.run_id = f.run_id and f2.arm = f.arm group by 1) t) as hq_countries
from f
group by run_id, arm
order by run_id, arm;
