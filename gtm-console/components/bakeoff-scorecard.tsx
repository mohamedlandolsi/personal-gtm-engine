import { LANES } from "@/lib/bakeoff";

// Server component: names the arms, so it must never be imported by client code (the label queue is blind).

export type ScoreRow = {
  lane: string;
  bracket: string;
  arm: string;
  total: number | null;
  s_quality: number | null;
  s_yield: number | null;
  s_cost: number | null;
  s_fill: number | null;
  s_rel: number | null;
  useful: number | null;
  usd_list: number | null;
  cost_per_useful: number | null;
  n_labels: number;
  n_claude_labels: number;
  n_golden: number;
  precision: number | null;
  eligible: boolean;
  indicative: boolean;
  is_winner: boolean;
  tie: boolean;
};

// Plan 9.2, fixed before the first run. Same numbers as v_bk_scorecard.
const WEIGHTS: Record<string, { quality: number; yield: number; cost: number; fill: number; rel: number }> = {
  L1: { quality: 35, yield: 25, cost: 20, fill: 10, rel: 10 },
  L2: { quality: 50, yield: 0, cost: 20, fill: 20, rel: 10 },
  L3: { quality: 50, yield: 20, cost: 20, fill: 0, rel: 10 },
  L4: { quality: 50, yield: 20, cost: 20, fill: 0, rel: 10 },
  L5: { quality: 50, yield: 20, cost: 20, fill: 0, rel: 10 },
};
const BRACKETS: Record<string, string> = { rich: "With company details", cheap: "Job posts only, scored without labels", all: "" };
const USEFUL: Record<string, string> = {
  L1: "Useful companies",
  L2: "Companies with a website",
  L3: "Useful news items",
  L4: "Right people found",
  L5: "Profiles with a title",
};

const score = (v: number | null) => (v === null ? "no data" : v.toFixed(1));
// Small costs need more digits: $0.00042 and $1.25 both read well.
const usd = (v: number | null) => (v === null ? "unknown" : `$${v >= 1 ? v.toFixed(2) : v.toPrecision(2)}`);

function Badge({ strong = false, children }: { strong?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={
        strong
          ? "inline-flex h-6 items-center rounded bg-primary px-2 text-[0.8125rem] font-medium text-primary-foreground"
          : "inline-flex h-6 items-center rounded border px-2 text-[0.8125rem] font-medium text-muted-foreground"
      }
    >
      {children}
    </span>
  );
}

function Arm({ r }: { r: ScoreRow }) {
  // L1 and L3 are judged on labels, the other lanes on accounts and contacts whose answer is known.
  const base =
    r.lane === "L1" && r.bracket === "cheap" ? null : r.lane === "L1" || r.lane === "L3" ? `labels: ${r.n_labels} (${r.n_claude_labels} by Claude)` : `known answers: ${r.n_golden}`;
  const parts = WEIGHTS[r.lane];
  const cells = [
    { label: "Quality", value: r.s_quality, weight: parts?.quality },
    { label: "Yield", value: r.s_yield, weight: parts?.yield },
    { label: "Cost", value: r.s_cost, weight: parts?.cost },
    { label: "Coverage", value: r.s_fill, weight: parts?.fill },
    { label: "Reliability", value: r.s_rel, weight: parts?.rel },
  ].filter((c) => c.weight);
  return (
    <li className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-semibold wrap-anywhere">{r.arm.replace(/_/g, " ")}</span>
        {r.is_winner ? <Badge strong>{r.tie ? "Winner, tie won on cost" : "Winner"}</Badge> : null}
        {r.indicative ? <Badge>Indicative</Badge> : null}
        {r.eligible ? null : <Badge>Cannot win, precision under 70%</Badge>}
        <span className="tabular ml-auto">
          <strong className="text-[1.0625rem]">{score(r.total)}</strong>
          <span className="text-[0.8125rem] text-ink-3"> of 100</span>
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[0.8125rem] sm:grid-cols-5">
        {cells.map((c) => (
          <div key={c.label} className="flex items-baseline justify-between gap-2 sm:block">
            <dt className="text-muted-foreground">
              {c.label} <span className="tabular text-ink-3">({c.weight}%)</span>
            </dt>
            <dd className="tabular font-medium">{score(c.value)}</dd>
          </div>
        ))}
      </dl>
      <p className="tabular text-[0.8125rem] text-muted-foreground">
        {[
          `${USEFUL[r.lane] ?? "Useful results"}: ${r.useful ?? 0}`,
          `total cost ${usd(r.usd_list)}`,
          r.cost_per_useful === null ? null : `${usd(r.cost_per_useful)} each`,
          base,
          r.precision === null ? null : `precision ${Math.round(r.precision * 100)}%`,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
    </li>
  );
}

export function BakeoffScorecard({ rows, hidden }: { rows: ScoreRow[]; hidden: { lane: string; seen: number; total: number }[] }) {
  return (
    <div className="space-y-6">
      <p className="max-w-[70ch] text-[0.9375rem] text-muted-foreground">
        Each part is scored against the best arm in its group, then weighted. Within 5 points is a tie and the cheaper arm
        wins. Indicative means fewer than 20 labels or known answers. Labels by Claude were made blind and not checked by a person.
        Costs use list prices.
      </p>
      {LANES.map((lane) => {
        const lock = hidden.find((h) => h.lane === lane.key);
        const mine = rows.filter((r) => r.lane === lane.key);
        const brackets = [...new Set(mine.map((r) => r.bracket))];
        return (
          <section key={lane.key} className="space-y-2">
            <h2 className="text-[1.0625rem] leading-snug font-semibold">
              {lane.key} {lane.title}
            </h2>
            {lock ? (
              <p className="tabular rounded-lg border bg-card px-4 py-3">
                Hidden until every item in this lane has a label, so the results cannot give a source away. {lock.seen} of{" "}
                {lock.total} labeled.
              </p>
            ) : mine.length === 0 ? (
              <p className="rounded-lg border bg-card px-4 py-3">No results for this lane yet.</p>
            ) : (
              brackets.map((b) => (
                <div key={b} className="space-y-1.5">
                  {BRACKETS[b] ? <h3 className="text-[0.8125rem] font-medium text-muted-foreground">{BRACKETS[b]}</h3> : null}
                  <ul className="divide-y divide-border rounded-lg border bg-card">
                    {mine.filter((r) => r.bracket === b).map((r) => <Arm key={r.arm} r={r} />)}
                  </ul>
                </div>
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
