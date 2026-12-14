// Sprint 19 bake-off page: what the label queue may send to the browser.
// The labels are blind (ADR-149), so this file, the queue component and the save action never name a provider
// or an arm: client code ends up in the browser bundle. Provider names live only in the server components of
// the Scorecard and Calls tabs.

export const LANES = [
  { key: "L1", title: "Hiring signals" },
  { key: "L2", title: "Firmographics" },
  { key: "L3", title: "Triggers" },
  { key: "L4", title: "Find decision maker" },
  { key: "L5", title: "Verify a contact" },
] as const;

export function laneTitle(lane: string): string {
  const t = LANES.find((l) => l.key === lane)?.title;
  return t ? `${lane} ${t}` : lane;
}

// Lanes whose score uses blind labels (v_bk_quality). Their results stay hidden until every item has a label, from the
// user or from Claude. A later spot check still moves them, so the label queue says to do those first.
export const LABEL_SCORED_LANES = ["L1", "L3", "L4"];

export const NOTE_MAX = 500;

export type Verdict = {
  correct: boolean | null;
  relevant: number | null;
  stale: boolean;
  masked: boolean;
};

// The only shape the browser receives for one queue item.
export type LabelItem = Verdict & {
  code: string;
  lane: string;
  company: string | null;
  website: string | null;
  size: number | null;
  country: string | null;
  location: string | null;
  title: string | null;
  posted: string | null;
  publisher: string | null;
  person: string | null;
  headline: string | null;
  check: string | null;
  description: string | null;
  link: string | null;
  note: string;
  confirmed: boolean;
  hint: (Verdict & { note: string | null }) | null;
};

// v_bk_label_queue as the page selects it.
export type QueueRow = {
  blind_code: string;
  lane: string;
  company_name: string | null;
  company_domain: string | null;
  employee_count: number | null;
  country: string | null;
  title: string | null;
  posted_at: string | null;
  source_url: string | null;
  facts: Record<string, unknown> | null;
  correct: boolean | null;
  relevant: number | null;
  stale: boolean | null;
  masked: boolean | null;
  note: string | null;
  labeled_by: string | null;
  prelabel: Record<string, unknown> | null;
};

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const grade = (v: unknown): number | null => (v === 0 || v === 1 || v === 2 ? v : null);

// Sources write the same LinkedIn page in different ways (regional host, tracking parameters, title in the path),
// and that alone would tell the arms apart. Every LinkedIn job or company link is rebuilt in one form.
export function neutralLink(lane: string, value: string | null): string | null {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (/(^|\.)linkedin\.com$/i.test(url.hostname)) {
    const job = url.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/);
    if (job) return `https://www.linkedin.com/jobs/view/${job[1]}/`;
    return `https://www.linkedin.com${url.pathname.replace(/\/+$/, "")}/`;
  }
  // Other sites: the query string can be part of the address of an article, so it stays outside the job lane.
  if (lane === "L1") return `${url.origin}${url.pathname}`;
  return url.toString();
}

export function toLabelItem(r: QueueRow): LabelItem {
  const facts = r.facts ?? {};
  const confirmed = r.labeled_by === "mohamed" && r.correct !== null;
  const own: Verdict = { correct: r.correct, relevant: r.relevant, stale: r.stale ?? false, masked: r.masked ?? false };

  // An unconfirmed pre-label sits in the label columns; once confirmed, the database keeps it in prelabel.
  const p = r.prelabel;
  const hint =
    r.labeled_by === "claude_prelabel"
      ? { ...own, note: text(r.note) }
      : p
        ? {
            correct: bool(p.correct),
            relevant: grade(p.relevant),
            stale: p.stale === true,
            masked: p.masked === true,
            note: text(p.note),
          }
        : null;

  return {
    ...own,
    code: r.blind_code,
    lane: r.lane,
    company: text(r.company_name),
    website: text(r.company_domain),
    size: r.employee_count,
    country: text(r.country),
    location: text(facts.location),
    title: text(r.title),
    posted: text(r.posted_at),
    publisher: text(facts.publisher)?.replace(/^www\./i, "") ?? null,
    person: text(facts.person_name),
    headline: text(facts.headline),
    check: text(facts.check),
    // L3: the kind of text (none, a repeat of the title, a summary) differs per source, so it is left out.
    description: r.lane === "L3" ? null : text(facts.description),
    link: neutralLink(r.lane, r.source_url),
    note: confirmed ? (r.note ?? "") : "",
    confirmed,
    hint,
  };
}
