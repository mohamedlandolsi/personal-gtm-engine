// Pure formatting helpers. Safe to import from Server and Client Components.

// 42 -> "just now", 300 -> "5 min ago", 7200 -> "2 h ago", 172800 -> "2 d ago"
export function formatAge(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function timeAgo(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "unknown";
  return formatAge((Date.now() - t) / 1000);
}

// "icp=80; budget=95; timezone=100" -> [{ key: "icp", value: 80 }, ...]. Malformed parts are skipped.
export function parseBreakdown(text: string | null): { key: string; value: number }[] {
  if (!text) return [];
  return text
    .split(";")
    .map((part) => part.split("="))
    .filter((kv) => kv.length === 2 && kv[0].trim() !== "" && Number.isFinite(Number(kv[1].trim())))
    .map(([k, v]) => ({ key: k.trim(), value: Number(v.trim()) }));
}

// Human labels for score_breakdown keys; unknown keys show as-is.
export const FACTOR_LABELS: Record<string, string> = {
  icp: "ICP fit",
  budget: "Budget signal",
  automation: "Automation need",
  timezone: "Timezone",
  feasibility: "Reachability",
  // Sprint 15: agency_partner score (plan 4.4)
  stack: "Stack fit",
  capacity: "Capacity need",
  size: "Size fit",
  tz_lang: "Time zone and language",
  // Sprint 17: Claude lead digest score parts (reach is stored as feasibility)
  need: "Need signal",
  timing: "Timing",
  practical: "Practical fit",
};

// Sprint 15 (ADR-113): lead tracks, worded as the filter chips show them.
export const TRACKS = [
  { key: "all", label: "All" },
  { key: "smb_direct", label: "SMB" },
  { key: "agency_partner", label: "Agency" },
  { key: "gig_post", label: "Gig" },
] as const;
export type TrackKey = (typeof TRACKS)[number]["key"];

export function trackParam(v: string | string[] | undefined): TrackKey {
  const s = Array.isArray(v) ? v[0] : v;
  return TRACKS.some((t) => t.key === s) ? (s as TrackKey) : "all";
}

export const TRACK_LABELS: Record<string, string> = { smb_direct: "SMB", agency_partner: "Agency", gig_post: "Gig" };

// gig_posts.platform in words
export const PLATFORM_LABELS: Record<string, string> = {
  n8n_forum: "n8n community",
  make_forum: "Make community",
  hn_freelancer: "Hacker News",
  manual: "Added by hand",
  agent_web: "Web (Claude agent)", // Sprint 17
};

// Sprint 17 (ADR-133): rows written by the Claude lead digest. Fits outreach_queue.llm_provider
// and accounts.source, which both carry "claude_digest".
export function isAgent(provider: string | null | undefined): boolean {
  return provider === "claude_digest";
}

// Sprint 18 (ADR-137): outreach_queue.angle in words where idWords() is not enough.
export const ANGLE_LABELS: Record<string, string> = {
  sample_list: "Sample list",
};

// Sprint 18: source_meta.lane of a Claude lead digest row.
export const LANE_LABELS: Record<string, string> = {
  pipeline_build: "Pipeline build",
  hiring_signal: "Hiring signal",
  agency_partner: "Agency partner",
  seeking_freelancer: "Seeking freelancer",
};

// Sprint 18 (ADR-140): one sample account, validated and stored by gtm_ingest_agent_lead().
export type SampleRow = {
  company?: string;
  domain?: string;
  trigger?: string;
  trigger_date?: string;
  trigger_url?: string;
  buyer_title?: string;
};

export type Funding = {
  stage?: string;
  amount_musd?: number;
  date?: string;
  lead_investor?: string;
  url?: string;
};

// source_meta written by gtm_ingest_agent_lead() for Claude lead digest rows (Sprint 17, extended in
// Sprint 18). Every key can be missing: the database strips nulls.
export type AgentMeta = {
  agent?: string;
  run_id?: string;
  lane?: string;
  signal?: string;
  signal_date?: string;
  signal_url?: string;
  signal_author?: { name?: string; role?: string };
  sources?: string[];
  source_urls?: string[];
  what_they_sell?: string;
  site_tagline?: string;
  sells_to?: string;
  funding?: Funding;
  revenue_signal?: string;
  gtm_people?: number;
  buyer_pool?: number;
  sample?: SampleRow[];
  sample_dropped?: number;
  score_in?: number;
  score_parts?: Record<string, number>;
  best_channel?: string;
};

// 2.2 -> "$2.2M", 25 -> "$25M", 0.5 -> "$500K"
export function formatMusd(v: number | null | undefined): string | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  if (v < 1) return `$${Math.round(v * 1000)}K`;
  return `$${Number(v.toFixed(1))}M`;
}

// Sprint 17: lead source filter on the queue.
export const SOURCES = [
  { key: "all", label: "All" },
  { key: "engine", label: "Engine" },
  { key: "agent", label: "Claude" },
] as const;
export type SourceKey = (typeof SOURCES)[number]["key"];

export function sourceParam(v: string | string[] | undefined): SourceKey {
  const s = Array.isArray(v) ? v[0] : v;
  return SOURCES.some((t) => t.key === s) ? (s as SourceKey) : "all";
}

// Only render links that are plain web URLs (data comes from scrapers and Sheets).
export function httpUrl(value: string | null): string | null {
  return value && /^https?:\/\//i.test(value) ? value : null;
}

// One display state per draft: a send outcome wins over approval. Bounced shows as rejected-gray.
// needs_redraft (Sprint 14): a template or invalid draft, parked outside the review tab.
export type DisplayState = "pending" | "edited" | "approved" | "rejected" | "sent" | "superseded" | "needs_redraft";

export function displayState(approval_status: string, send_status: string): DisplayState {
  if (send_status === "sent") return "sent";
  if (send_status === "bounced") return "rejected";
  switch (approval_status) {
    case "pending":
    case "edited":
    case "approved":
    case "rejected":
    case "superseded":
    case "needs_redraft":
      return approval_status;
    default:
      return "pending";
  }
}

// Text + tint classes for a draft's state (StatusChip). Colour says whose move it is (DESIGN.md):
// amber, waiting on you (pending, edited, approved but not sent); green, it worked; red, check this; grey, closed.
// The chip always names the state too, so colour is never the only signal.
const WAITING = "text-signal bg-signal-soft";
export const STATE_CLASSES: Record<DisplayState, string> = {
  pending: WAITING,
  edited: WAITING,
  approved: WAITING,
  rejected: "text-ink-3 bg-paper-3",
  sent: "text-ok bg-ok-soft",
  superseded: "text-ink-3 line-through",
  needs_redraft: "text-bad bg-bad-soft",
};

// Left state rule for rows and the message sheet.
export const STATE_RULE: Record<DisplayState, string> = {
  pending: "border-l-signal",
  edited: "border-l-signal",
  approved: "border-l-signal",
  rejected: "border-l-rule-2",
  sent: "border-l-ok",
  superseded: "border-l-rule-2",
  needs_redraft: "border-l-bad",
};

// Sprint 14: machine labels in words ("demo_brief" -> "demo brief"). Free text is left alone.
export function idWords(value: string | null): string | null {
  if (!value) return null;
  return /^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(value) ? value.replace(/_/g, " ") : value;
}

// Reject scopes (gtm_reject) as the reject dialog words them.
export const REJECT_SCOPE_LABELS: Record<string, string> = {
  contact: "Wrong person",
  pitch: "Weak email, company OK",
  account: "Bad company",
};

// v_accounts.block_reason (v_outreach_blocks) in words.
export const BLOCK_REASON_LABELS: Record<string, string> = {
  account_vetoed: "vetoed",
  draft_rejected_account: "draft rejected (account)",
  draft_rejected_pitch: "waiting for a new trigger",
};

export function blockLabel(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return `Blocked: ${BLOCK_REASON_LABELS[reason] ?? reason.replace(/_/g, " ")}`;
}

// Gate rows (Sprint 14) are written by the engine without an LLM call: llm_provider = "gate:<name>".
export function gateName(llm_provider: string | null | undefined): string | null {
  return llm_provider && llm_provider.startsWith("gate:") ? llm_provider.slice(5).replace(/_/g, " ") : null;
}

export function statusTone(approval_status: string, send_status: string): string {
  return STATE_CLASSES[displayState(approval_status, send_status)];
}
