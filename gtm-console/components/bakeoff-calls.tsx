import { LANES } from "@/lib/bakeoff";

// Server component: names the providers, so it must never be imported by client code (the label queue is blind).

export type CallRow = {
  lane: string;
  arm: string;
  provider: string;
  calls: number;
  ok_pct: number | null;
  items: number;
  credits: number | null;
  usd_apify: number | null;
  usd_tapline_list: number | null;
  usd_tapline_payg: number | null;
  p50_ms: number | null;
  p95_ms: number | null;
  empty_pct: number | null;
};

export type BudgetRow = { provider: string; cap: number; unit: string; spent: number; remaining: number };

const PROVIDERS: Record<string, string> = { tapline: "Tapline", apify: "Apify" };

const count = (v: number) => v.toLocaleString("en-US");
const pct = (v: number | null) => (v === null ? "" : `${v}%`);
const secs = (ms: number | null) => (ms === null ? "" : `${(ms / 1000).toFixed(1)} s`);
const usd = (v: number | null) => `$${(v ?? 0).toFixed(v !== null && v < 0.1 ? 4 : 2)}`;
const amount = (v: number, unit: string) => (unit === "usd" ? `$${v.toFixed(2)}` : `${count(v)} ${unit}`);

function cost(r: CallRow): { main: string; more: string | null } {
  if (r.provider !== "tapline") return { main: usd(r.usd_apify), more: null };
  return { main: usd(r.usd_tapline_list), more: `${count(r.credits ?? 0)} credits, ${usd(r.usd_tapline_payg)} pay as you go` };
}

export function BakeoffCalls({ rows, budget }: { rows: CallRow[]; budget: BudgetRow[] }) {
  return (
    <div className="space-y-6">
      <ul className="tabular space-y-1 text-[0.9375rem]">
        {budget.map((b) => (
          <li key={b.provider}>
            {PROVIDERS[b.provider] ?? b.provider}: <strong>{amount(b.spent, b.unit)}</strong> spent of {amount(b.cap, b.unit)},{" "}
            <strong>{amount(b.remaining, b.unit)}</strong> left.
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="rounded-lg border bg-card px-4 py-8 text-center">No provider calls recorded yet.</p> : null}
      {LANES.map((lane) => {
        const mine = rows.filter((r) => r.lane === lane.key);
        if (mine.length === 0) return null;
        return (
          <section key={lane.key} className="space-y-2">
            <h2 className="text-[1.0625rem] leading-snug font-semibold">
              {lane.key} {lane.title}
            </h2>
            <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
              <table className="w-full table-fixed text-[0.9375rem]">
                <thead className="border-b text-[0.8125rem] text-muted-foreground">
                  <tr>
                    <th className="w-[24%] px-3 py-2.5 text-left font-medium">Arm</th>
                    <th className="px-3 py-2.5 text-right font-medium">Calls</th>
                    <th className="px-3 py-2.5 text-right font-medium">Worked</th>
                    <th className="px-3 py-2.5 text-right font-medium">Empty</th>
                    <th className="px-3 py-2.5 text-right font-medium">Items</th>
                    <th className="w-[22%] px-3 py-2.5 text-right font-medium">Cost at list price</th>
                    <th className="px-3 py-2.5 text-right font-medium">Typical time</th>
                    <th className="px-3 py-2.5 text-right font-medium">Slow time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {mine.map((r) => {
                    const c = cost(r);
                    return (
                      <tr key={r.arm} className="align-top">
                        <td className="px-3 py-2.5 font-medium wrap-anywhere">{r.arm.replace(/_/g, " ")}</td>
                        <td className="tabular px-3 py-2.5 text-right">{count(r.calls)}</td>
                        <td className="tabular px-3 py-2.5 text-right">{pct(r.ok_pct)}</td>
                        <td className="tabular px-3 py-2.5 text-right">{pct(r.empty_pct)}</td>
                        <td className="tabular px-3 py-2.5 text-right">{count(r.items)}</td>
                        <td className="tabular px-3 py-2.5 text-right">
                          {c.main}
                          {c.more ? <span className="block text-[0.8125rem] text-ink-3">{c.more}</span> : null}
                        </td>
                        <td className="tabular px-3 py-2.5 text-right">{secs(r.p50_ms)}</td>
                        <td className="tabular px-3 py-2.5 text-right">{secs(r.p95_ms)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-border rounded-lg border bg-card md:hidden">
              {mine.map((r) => {
                const c = cost(r);
                return (
                  <li key={r.arm} className="tabular space-y-1 px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold wrap-anywhere">{r.arm.replace(/_/g, " ")}</span>
                      <span className="font-medium">{c.main}</span>
                    </div>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      {count(r.calls)} calls, {pct(r.ok_pct)} worked, {pct(r.empty_pct)} empty, {count(r.items)} items
                    </p>
                    <p className="text-[0.8125rem] text-ink-3">
                      Typical {secs(r.p50_ms)}, slow {secs(r.p95_ms)}
                      {c.more ? `, ${c.more}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="max-w-[70ch] text-[0.8125rem] text-muted-foreground">
        Typical time is the median call, slow time the 95th percentile. The budget also counts test runs and calls that were
        redone, so it can be higher than the sum of the lanes.
      </p>
    </div>
  );
}
