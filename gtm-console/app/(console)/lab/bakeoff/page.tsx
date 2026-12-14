import Link from "next/link";
import { LABEL_SCORED_LANES, LANES, laneTitle, toLabelItem, type QueueRow } from "@/lib/bakeoff";
import { sql } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { BakeoffCalls, type BudgetRow, type CallRow } from "@/components/bakeoff-calls";
import { BakeoffScorecard, type ScoreRow } from "@/components/bakeoff-scorecard";
import { LabelQueue } from "@/components/label-queue";

// Per-request private data: the layout's `instant = false` does not cover pages below it.
export const instant = false;

// Sprint 19 (plan 9 and 9.5). Only one tab is read and sent per request, and no link here preloads another tab,
// so the blind label queue never shares a response with the provider names of the other two.
const TABS = [
  { key: "scorecard", label: "Scorecard" },
  { key: "labels", label: "Label queue" },
  { key: "calls", label: "Calls" },
] as const;
type Tab = (typeof TABS)[number]["key"];

// done: confirmed by the user. counted: every label with a verdict, Claude's included. seen: any label, checked or not.
type LaneCount = { lane: string; total: number; done: number; counted: number; seen: number };

function TabLinks({ label, items }: { label: string; items: { href: string; label: string; count?: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="grid grid-cols-3 gap-1 rounded-md bg-secondary p-1 sm:flex sm:w-fit">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          prefetch={false}
          aria-current={it.active ? "page" : undefined}
          className={cn(
            "flex h-11 min-w-0 items-center justify-center gap-1.5 rounded border border-transparent px-2.5 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground sm:h-8",
            it.active && "border-border bg-card text-foreground",
          )}
        >
          {it.label}
          {it.count ? <span className="tabular text-ink-3">{it.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

async function Labels({ lanes, wanted }: { lanes: LaneCount[]; wanted: string | undefined }) {
  if (lanes.length === 0) {
    return <p className="rounded-lg border bg-card px-4 py-8 text-center">No items are waiting for a label.</p>;
  }
  const lane = (lanes.find((l) => l.lane === wanted) ?? lanes.find((l) => l.done < l.total) ?? lanes[0]).lane;
  const rows = (await sql`
    select blind_code, lane, company_name, company_domain, employee_count, country, title,
           posted_at::text as posted_at, source_url, facts, correct, relevant, stale, masked, note, labeled_by, prelabel
    from v_bk_label_queue
    where lane = ${lane}
    order by blind_code`) as QueueRow[];
  return (
    <div className="space-y-4">
      <TabLinks
        label="Lane"
        items={lanes.map((l) => ({
          href: `/lab/bakeoff?tab=labels&lane=${l.lane}`,
          label: l.lane,
          count: `${l.done}/${l.total}`,
          active: l.lane === lane,
        }))}
      />
      <h2 className="sr-only">{laneTitle(lane)}</h2>
      <p className="max-w-[70ch] text-[0.8125rem] text-muted-foreground">
        Your label replaces Claude&apos;s. Do your spot checks before you open the Scorecard: the scores move with each label,
        and that can show where an item came from.
      </p>
      <LabelQueue key={lane} items={rows.map(toLabelItem)} />
    </div>
  );
}

async function Scorecard({ lanes }: { lanes: LaneCount[] }) {
  const hidden = lanes.filter((l) => LABEL_SCORED_LANES.includes(l.lane) && l.seen < l.total);
  const open = LANES.map((l) => l.key as string).filter((k) => !hidden.some((h) => h.lane === k));
  const rows = (await sql`
    select lane, bracket, arm, total::float8 as total, s_quality::float8 as s_quality, s_yield::float8 as s_yield,
           s_cost::float8 as s_cost, s_fill::float8 as s_fill, s_rel::float8 as s_rel, useful::float8 as useful,
           usd_list::float8 as usd_list, cost_per_useful::float8 as cost_per_useful,
           coalesce(n_labels, 0)::int as n_labels, coalesce(n_claude_labels, 0)::int as n_claude_labels, coalesce(n_golden, 0)::int as n_golden,
           precision::float8 as "precision", eligible, indicative, is_winner, tie
    from v_bk_scorecard
    where lane = any(${open}::text[])
    order by lane, bracket desc, total desc nulls last, arm`) as ScoreRow[];
  return <BakeoffScorecard rows={rows} hidden={hidden} />;
}

async function Calls() {
  const [rows, budget] = await Promise.all([
    sql`
      select lane, arm, provider, calls::int as calls, ok_pct::float8 as ok_pct, coalesce(items, 0)::int as items,
             credits::float8 as credits, usd_apify::float8 as usd_apify, usd_tapline_list::float8 as usd_tapline_list,
             usd_tapline_payg::float8 as usd_tapline_payg, p50_ms::float8 as p50_ms, p95_ms::float8 as p95_ms,
             empty_pct::float8 as empty_pct
      from v_bk_arm_stats
      order by lane, provider, arm` as unknown as Promise<CallRow[]>,
    sql`
      select provider, cap::float8 as cap, unit, spent::float8 as spent, remaining::float8 as remaining
      from v_bk_budget
      order by provider` as unknown as Promise<BudgetRow[]>,
  ]);
  return <BakeoffCalls rows={rows} budget={budget} />;
}

export default async function BakeoffPage({ searchParams }: PageProps<"/lab/bakeoff">) {
  await requireSession();
  const sp = await searchParams;

  const lanes = (await sql`
    select lane, count(*)::int as total,
           count(*) filter (where labeled_by = 'mohamed' and correct is not null)::int as done,
           count(*) filter (where labeled_by is not null and correct is not null)::int as counted,
           count(*) filter (where labeled_by is not null)::int as seen
    from v_bk_label_queue
    group by lane
    order by lane`) as LaneCount[];
  const total = lanes.reduce((n, l) => n + l.total, 0);
  const done = lanes.reduce((n, l) => n + l.done, 0);
  const counted = lanes.reduce((n, l) => n + l.counted, 0);
  const unchecked = lanes.reduce((n, l) => n + l.seen, 0) - counted;

  // Labels come first while any are left; after that the result does.
  const tab: Tab = TABS.find((t) => t.key === sp.tab)?.key ?? (done < total ? "labels" : "scorecard");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl leading-tight font-semibold">Source bake-off</h1>
      <p className="tabular text-[0.9375rem]">
        <strong>{counted}</strong> of <strong>{total}</strong> labels have a verdict: {done} confirmed by you, {counted - done} by
        Claude and not checked by a person.{unchecked > 0 ? ` ${unchecked} could not be checked and do not count.` : null}
      </p>
      <TabLinks
        label="Bake-off view"
        items={TABS.map((t) => ({ href: `/lab/bakeoff?tab=${t.key}`, label: t.label, active: t.key === tab }))}
      />
      {tab === "labels" ? <Labels lanes={lanes} wanted={typeof sp.lane === "string" ? sp.lane : undefined} /> : null}
      {tab === "scorecard" ? <Scorecard lanes={lanes} /> : null}
      {tab === "calls" ? <Calls /> : null}
    </div>
  );
}
