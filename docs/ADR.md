# Architecture Decision Records: Personal GTM Engine

Consolidated from every ADR in the project docs (SPEC, Roadmap, Sprint 1 to 7 guides and patches, Clay Operator guide, project review, run guide, explainer), as of 2026-11-22. `ADR-PGT-NNN` from the sprint guides is written as `ADR-NNN`. When a number was already taken, the later ADR got the next free number after ADR-049 and says what it was originally numbered. If the same decision appears in several docs, it is listed once with all its sources.

## Table of contents

| ADR | Title | Status |
|---|---|---|
| ADR-001 | Separate from Job Radar | Accepted |
| ADR-002 | n8n is the control plane | Accepted |
| ADR-003 | Google Sheets as state layer | Accepted |
| ADR-004 | Deterministic gates before LLM and paid calls | Accepted |
| ADR-005 | HITL before outreach | Accepted |
| ADR-006 | Domain as account identity | Accepted |
| ADR-013 | Enrichment as a post-write update pass with a two-output Code node | Accepted |
| ADR-014 | Deterministic HTML signatures before LLM or paid enrichment | Accepted |
| ADR-015 | Clay v1 is a human-bridged table loop, not API | Accepted |
| ADR-016 | Clay merge is evidence-only, no final re-score yet | Accepted |
| ADR-017 | Pilot-before-batch credit discipline | Accepted |
| ADR-021 | Feasibility enters the account score as max contact_score | Accepted |
| ADR-022 | Guessed is not verified | Accepted |
| ADR-023 | Wrong contacts are rejected, not deleted | Accepted |
| ADR-024 | Deterministic product-term guard before and after the LLM | Accepted |
| ADR-025 | Person discovery degrades to HITL sourcing when providers are plan-gated | Superseded by ADR-066 |
| ADR-026 | Size-aware wording | Accepted |
| ADR-033 | Outreach stage inside the main spine | Accepted |
| ADR-034 | LLM router as one Code node, config-driven chain | Accepted |
| ADR-035 | Template fallback always writes a row | Accepted |
| ADR-036 | autoMap allowed on single-writer outreach_queue | Accepted |
| ADR-037 | Code assembles greeting, CTA and sign-off | Accepted |
| ADR-038 | Channel follows email verification | Accepted |
| ADR-039 | Validator plus tool whitelist before accepting any draft | Accepted |
| ADR-040 | Supersede, do not delete | Accepted |
| ADR-041 | Router stays a Code node | Accepted |
| ADR-042 | One repair retry before provider fallthrough | Accepted |
| ADR-043 | Claim guards in the validator | Accepted |
| ADR-044 | A separate digest workflow | Accepted |
| ADR-045 | digest_log Data Table keyed outreach_id:status | Accepted |
| ADR-046 | HTTP Request, not the Discord node | Accepted |
| ADR-047 | No emails in Discord | Accepted |
| ADR-048 | Approval happens in Sheets, not Discord buttons | Accepted |
| ADR-049 | Main engine stays manual | Accepted |
| ADR-050 | Apollo as a Code node with internal fetch | Accepted |
| ADR-051 | Pluggable source contract | Accepted |
| ADR-052 | Deterministic country-to-UTC map instead of LLM geo inference | Accepted |
| ADR-053 | Waterfall over single provider for email finding | Accepted |
| ADR-054 | $env read in Code nodes | Accepted |
| ADR-055 | Digest posts first, then logs | Accepted |
| ADR-056 | Outreach queue ledger is the source of truth | Accepted |
| ADR-057 | Remove the source-side cap, let gates and the write cap control volume | Accepted |
| ADR-058 | Allow unknown timezone and a score floor of 60, keep spending gates at 65 | Accepted |
| ADR-059 | No job-board APIs | Accepted |
| ADR-060 | Apollo off until proven | Accepted |
| ADR-061 | YC directory as the primary free source | Accepted |
| ADR-062 | Do not retune scoring in the discovery patch | Accepted |
| ADR-063 | HN keeps running behind a strong-keyword gate | Accepted |
| ADR-064 | Apollo labels come from the query, not Apollo's industry field | Accepted |
| ADR-065 | Sources stay as Code nodes | Accepted |
| ADR-066 | Contacts come from a search API with human review, not a people database | Accepted |
| ADR-067 | The contact finder is a separate workflow | Accepted |
| ADR-068 | Manual run order, not one chained workflow | Accepted |
| ADR-069 | Clay is optional for a run | Accepted |
| ADR-070 | Tavily contacts are LinkedIn-only | Accepted |
| ADR-071 | Fix pacing before adding providers | Accepted |
| ADR-072 | Three Groq models on one key instead of a third provider | Accepted |
| ADR-073 | Keep the template as the last resort | Accepted |
| ADR-074 | Homepage facts are fetched inside the Code node | Accepted |
| ADR-075 | One contact per company | Accepted |
| ADR-076 | YC directory before search for founder lookup | Accepted |
| ADR-077 | Deterministic location gate, flag instead of drop on unknown | Accepted |
| ADR-078 | Competitors are filtered at the account stage, not the draft stage | Accepted |
| ADR-079 | Public repo with sanitized exports | Accepted |
| ADR-080 | Recorded walkthrough instead of a hosted demo | Accepted |
| ADR-081 | Sending stays manual during dogfooding | Accepted |
| ADR-082 | Retire the Discord digest; the console is the only review surface | Accepted |
| ADR-083 | Neon is the permanent system of record for outreach | Accepted |
| ADR-084 | Archive before delete | Accepted |
| ADR-085 | Hide Sheet columns, never delete them | Accepted |
| ADR-086 | Keep Sheets as the engine's working store, bridged to Neon | Accepted |
| ADR-087 | Workflow boundaries follow human steps and credit gates | Accepted |
| ADR-088 | Keep the `config` mirror tab and its push | Accepted |
| ADR-089 | Clay on the Free plan: two tables, unused columns removed, auto-run off | Accepted |
| ADR-090 | HubSpot holds only human-approved accounts; Neon stays the system of record | Accepted |
| ADR-091 | Service Key for HubSpot auth | Accepted |
| ADR-092 | HTTP Request on date-versioned HubSpot endpoints, not the native node | Accepted |
| ADR-093 | Transactional outbox in Neon, n8n as transport | Accepted |
| ADR-094 | HubSpot idempotency: link table, natural-key search, unique account key | Accepted |
| ADR-095 | Ownership split between the engine and HubSpot | Accepted |
| ADR-096 | Poll HubSpot every 30 minutes | Accepted |
| ADR-097 | Four custom HubSpot properties, built-in LinkedIn field | Accepted |
| ADR-098 | Single writer for engine data in HubSpot | Accepted |
| ADR-099 | Reply tracking by moving the deal stage | Accepted |
| ADR-100 | Quarantine a HubSpot row after 3 failures | Accepted |
| ADR-101 | The Claude HubSpot connector is the operator layer | Accepted |
| ADR-102 | Send a GDPR legal basis on every HubSpot contact | Accepted |
| ADR-103 | A rejected draft blocks its whole account by default | Accepted |
| ADR-104 | Derive new facts at draft time and store them on outreach_queue | Accepted |
| ADR-105 | GTM Run chains the sync, engine and Contact Finder | Accepted |
| ADR-106 | Product overlap is a fixed-rule gate with a visible row | Accepted |
| ADR-107 | Code picks the angle, the LLM only writes | Accepted |
| ADR-108 | Template and invalid drafts go to needs_redraft | Accepted |
| ADR-109 | Region is a sort preference, not part of final_score | Accepted |
| ADR-110 | Defer employee_count_date, country source and LinkedIn verification | Accepted |
| ADR-111 | Small teams without a valid trigger get no draft | Accepted |
| ADR-112 | Clay email enrichment stays a manual step between two GTM Runs | Accepted |
| ADR-113 | Lead tracks instead of a second project | Accepted |
| ADR-114 | Gig posts live in Neon, not Sheets | Accepted |
| ADR-115 | GTM Gig Finder is a separate workflow | Accepted |
| ADR-116 | Deterministic intent gate before any LLM call | Accepted |
| ADR-117 | A directory listing is the agency trigger; no product-overlap gate on the agency track | Accepted |
| ADR-118 | No Clay research credits on the agency track | Accepted |
| ADR-119 | Every new source passes a go/no-go check on robots.txt and terms | Accepted |
| ADR-120 | Triggers come from a cached Tavily news search | Accepted |
| ADR-121 | Sprint 16 does not depend on Clay | Accepted |
| ADR-122 | An smb_direct ICP gate on stage, headcount and round size | Accepted |
| ADR-123 | Founder role from YC bios and the team page; a buying founder beats email | Accepted |
| ADR-124 | Motion v2 weights the hero and ignores a trial behind a demo | Accepted |
| ADR-125 | A detected tool reaches the copy only for its workflow role | Accepted |
| ADR-126 | Validator v4 | Accepted |
| ADR-127 | Footer and article fixes are added by code after validation | Accepted |
| ADR-128 | Clay people search counts current GTM people | Accepted |
| ADR-129 | Consent countries get LinkedIn only | Accepted |
| ADR-130 | No draft without a fresh Clay check that the contact is current | Accepted |
| ADR-131 | A Clay Free plan budget | Accepted |
| ADR-132 | Clay headcount is stored and flagged, not used by the size gate | Accepted |
| ADR-133 | The Claude lead digest is a source of the engine, with one write path | Accepted |
| ADR-134 | Agent-owned rows live in Neon only | Accepted |
| ADR-135 | Deterministic gates in the database, after the LLM | Accepted |
| ADR-136 | No automated reads of forums, LinkedIn or Reddit by the agent | Accepted |
| ADR-137 | A pipeline-build lane with a sample-list offer | Accepted |
| ADR-138 | Lane A gates in the database | Accepted |
| ADR-139 | The engine's product-overlap gate also runs on agent leads | Accepted |
| ADR-140 | Sample rows are company-level and rendered by the database | Superseded in part by ADR-144 |
| ADR-141 | Jobs are routed, not pitched | Accepted |
| ADR-142 | Attribution and fresh-funding validators | Accepted |
| ADR-143 | Lane A need score counts sales people, not "no sales hire" | Accepted |
| ADR-144 | Sample rows may name the buyer when the trigger article does | Accepted |
| ADR-145 | Lane E routes a job only after a seniority gate and an open-posting check | Accepted |
| ADR-146 | The source bake-off runs in Lab workflows and `bk_` tables; the engine is untouched | Accepted |
| ADR-147 | One logging path per provider | Accepted |
| ADR-148 | Hard caps and reconciliation against the vendor meters | Accepted |
| ADR-149 | Fairness protocol, pre-registered weights, and the rule changes made after the runs | Accepted |
| ADR-150 | Cost is compared at list price, with a pay-as-you-go sensitivity | Accepted |
| ADR-151 | Person data in the bake-off is minimal and purged | Accepted |
| ADR-152 | Logged-out LinkedIn data through third-party APIs, read-only and time-boxed | Accepted |
| ADR-153 | Lane winners of the source bake-off, and no new engine source yet | Accepted |

---

## ADR-001: Separate from Job Radar
**Status:** Accepted
**Context:** Job Radar ranks job postings. The Personal GTM Engine works on companies, contacts and outreach plans, which is a different object model and a different goal.
**Decision:** The Personal GTM Engine is a standalone workflow and does not need Job Radar as an input.
**Trade-offs / consequences:** Cleaner portfolio and lower coupling. It needs its own discovery sources and config.
**Source:** SPEC.md

## ADR-002: n8n is the control plane
**Status:** Accepted
**Context:** The project has to show GTM engineering skill and keep control deterministic.
**Decision:** n8n owns orchestration, filtering, scoring, fallback routing and output. Clay is only used for enrichment.
**Trade-offs / consequences:** More build work in n8n, with control, logic and fallbacks in one place.
**Source:** SPEC.md. Also in Roadmap.md (as ADR-001) and claude/Project Explainer for NotebookLM.md (unnumbered table).

## ADR-003: Google Sheets as state layer
**Status:** Accepted
**Context:** v1 needs state that is free, easy to inspect and easy to review by hand.
**Decision:** Google Sheets holds config, output, dedupe and ops telemetry.
**Trade-offs / consequences:** Needs Execute Once and batch writes to stay inside quota. Note: the `seen_accounts` and `seen_contacts` ledgers later moved to n8n Data Tables (the R2 refactor, cited in Sprint 6 - Guide.md). No ADR in the project records that move.
**Source:** SPEC.md. Also in claude/Project Explainer for NotebookLM.md (unnumbered table).

## ADR-004: Deterministic gates before LLM and paid calls
**Status:** Accepted
**Context:** The project must cost $0 (NFR-01).
**Decision:** Hard filters (industry, timezone, headcount and the others) run before any enrichment, LLM call, Apollo credit or Clay credit. The project review restates the order for outreach: score, caps, channel rule, validator, then Groq, then Gemini, then the template.
**Trade-offs / consequences:** Some companies that look interesting but have incomplete data get dropped. More code, but spend stays at a predictable $0. The alternative was LLM-first.
**Source:** SPEC.md. Also in Roadmap.md (as ADR-002), Project_Review_and_Fixes_Guide.md (unnumbered table, with an identical copy in claude/) and claude/Project Explainer for NotebookLM.md.

## ADR-005: HITL before outreach
**Status:** Accepted
**Context:** Protect reputation and avoid email and platform risk. Reputation protection is a non-negotiable NFR.
**Decision:** The workflow drafts outreach but never sends it.
**Trade-offs / consequences:** Mohamed reviews the outreach queue by hand, a few minutes a day.
**Source:** SPEC.md. Also in Roadmap.md (as ADR-004) and claude/Project Explainer for NotebookLM.md.

## ADR-006: Domain as account identity
**Status:** Accepted
**Context:** Company names are inconsistent across sources.
**Decision:** The normalized domain is the primary account key.
**Trade-offs / consequences:** Companies without a domain are rejected or marked for manual research.
**Source:** SPEC.md. Also in claude/Project Explainer for NotebookLM.md.

## ADR-013: Enrichment as a post-write update pass with a two-output Code node
**Status:** Accepted
**Context:** Sprint 3 adds website enrichment without touching the proven gate and scoring core. In n8n, a branch with zero items stops the nodes after it.
**Decision:** Enrich rows that are already in `accounts` through an update-in-place pass. The Code node has a second output that always carries the stats package to Run Stats and Append Ops. The alternative was splitting Process Accounts into separate filter and score nodes.
**Trade-offs / consequences:** The core stays untouched and the ledger stays append-only. Note: later docs show the Enrich Companies node was deleted and `Fetch Website` became an HTTP Request node in R2 (Sprint 6 - Guide.md, project review F8). No ADR in the project records that change.
**Source:** Sprint 3 - Guide.md (originally ADR-PGT-013)

## ADR-014: Deterministic HTML signatures before LLM or paid enrichment
**Status:** Accepted
**Context:** Tech-stack and hiring signals were needed at $0.
**Decision:** Regex signatures on the raw website HTML detect CRM, automation, analytics and CMS tools. LLM website summaries are deferred to Sprint 6, per SPEC section 28.
**Trade-offs / consequences:** Costs $0, is explainable and can be cached.
**Source:** Sprint 3 - Guide.md (originally ADR-PGT-014)

## ADR-015: Clay v1 is a human-bridged table loop, not API
**Status:** Accepted
**Context:** On the free tier, Clay API access depends on the plan. The UI loop (tables, waterfalls, Claygent, credit economics) is also what interviews ask about.
**Decision:** Export from Sheets to a Clay table, then export back to Sheets (SPEC section 14, v1 usage). No API push or pull.
**Trade-offs / consequences:** One manual step per batch and zero spend. API automation was deferred to a Sprint 4 extension once credits are verified. The project review and the explainer repeat this decision as "Manual Clay hand-off".
**Source:** Sprint 4 - Guide.md (originally ADR-PGT-015). Also in Project_Review_and_Fixes_Guide.md and claude/Project Explainer for NotebookLM.md.

## ADR-016: Clay merge is evidence-only, no final re-score yet
**Status:** Accepted
**Context:** The 5-component scoring formula in SPEC section 21 needs `contact_feasibility`, which arrives in Sprint 5.
**Decision:** The Clay merge writes evidence only: blank-fill, a tech-stack union, and a funding upgrade from `unknown`. It does not re-score the account.
**Trade-offs / consequences:** Re-scoring twice would break score explainability between sprints. The final re-score comes with ADR-021.
**Source:** Sprint 4 - Guide.md (originally ADR-PGT-016)

## ADR-017: Pilot-before-batch credit discipline
**Status:** Accepted
**Context:** Claygent cost is non-linear and cannot be seen before a run. The free tier is a hard limit (NFR-01).
**Decision:** No enrichment column runs on more than 2 rows until its per-row cost has been measured against the monthly free allowance.
**Trade-offs / consequences:** One extra manual step per batch, which is fine at v1 volumes (10 rows or fewer per run).
**Source:** Clay Operator - Guide.md (originally ADR-PGT-017)

## ADR-021: Feasibility enters the account score as max contact_score
**Status:** Accepted
**Context:** Contact feasibility is the fifth component of the SPEC section 21 formula. Explainability (FR-11) has to survive weight changes between sprints.
**Decision:** `contact_feasibility_score` is the highest contact score for the account. Each account is re-scored once per batch, and `score_breakdown` is extended, never replaced.
**Trade-offs / consequences:** Scores stay explainable across sprints.
**Source:** Sprint 5 - Guide.md (originally ADR-PGT-021)

## ADR-022: Guessed is not verified
**Status:** Accepted
**Context:** SPEC section 25 compliance and protecting deliverability.
**Decision:** Emails that are pattern-based or not verified by the provider are capped at `guessed` (30 points). Only a waterfall verification flag grants `verified`.
**Trade-offs / consequences:** Email confidence stays low until verified emails exist. ADR-038 builds on this rule.
**Source:** Sprint 5 - Guide.md (originally ADR-PGT-022)

## ADR-023: Wrong contacts are rejected, not deleted
**Status:** Accepted
**Context:** The Contact Finder attached the wrong people to companies whose names are common words.
**Decision:** Wrong people stay in `contacts` with status `rejected`. Their `contact_results` rows are removed so the domain gets looked up again.
**Trade-offs / consequences:** A few dead rows in `contacts`, in exchange for a permanent guard against drafting to them again.
**Source:** claude/Sprint 7 Patch 4 - Contact Precision Guide.md

## ADR-024: Deterministic product-term guard before and after the LLM
**Status:** Accepted
**Context:** With only a homepage title and meta description to go on, the model mixed up what a company sells with what it struggles with. Drafts pitched PaletteHQ commission automation and pitched Twenty a CRM.
**Decision:** Fixed rules extract product terms: words the company repeats in its own description, minus filler and the sender's own vocabulary. The terms are passed to the model as `PRODUCT_TERMS`. Any draft that uses them outside `first_line` and `trigger` is rejected.
**Trade-offs / consequences:** A product described only once is missed, so human review stays the last gate. Lead-gen and enrichment vendors are not caught; that belongs to account filtering (ADR-078). Expect more first-attempt rejections and LLM calls. A second LLM call to judge relevance was rejected as costly and non-deterministic.
**Source:** claude/Sprint 7 Patch 5 - Pitch Relevance Guide.md

## ADR-025: Person discovery degrades to HITL sourcing when providers are plan-gated
**Status:** Superseded by ADR-066
**Context:** The Apollo and Datagma people providers in Clay both failed hard on the free tier (two refunded failures logged).
**Decision:** Machines verify, humans discover. Decision-makers are sourced by hand into a manual Clay table, then scored and deduplicated by n8n.
**Trade-offs / consequences:** Costs about 0 to 12 credits, but takes manual effort per company. Superseded when contact discovery moved to the Tavily search finder (ADR-066). Manual entry (`hitl_manual`) remains only as the fallback for `NO_RESULT` accounts.
**Source:** Sprint 5 People - Guide.md (originally ADR-PGT-025)

## ADR-026: Size-aware wording
**Status:** Accepted
**Context:** Drafts said "your ops team" to companies of 11 and 14 people.
**Decision:** At 20 people or fewer, the validator rejects "ops team". Employee count is the only signal used.
**Trade-offs / consequences:** HN accounts default to 15 employees, so the rule applies to them even when the real team is bigger. The cost is slightly more personal wording, which is harmless.
**Source:** claude/Sprint 7 Patch 5 - Pitch Relevance Guide.md

## ADR-033: Outreach stage inside the main spine
**Status:** Accepted
**Context:** Sprint 6 adds outreach drafting to the engine.
**Decision:** Drafting runs as a stage inside the main workflow spine. The alternative was a separate workflow.
**Trade-offs / consequences:** Still one `ops` row per run, the stats-item pattern is reused and there is no cross-workflow state. Each main run gets about 5 to 25 s of LLM latency.
**Source:** Sprint 6 - Guide.md (originally ADR-PGT-033)

## ADR-034: LLM router as one Code node, config-driven chain
**Status:** Accepted
**Context:** Copy the quota-aware fallback from the wavess-core LLM router.
**Decision:** One Code node routes drafts through the provider chain and records failures per provider. The chain is set in config (`outreach.llm.chain`).
**Trade-offs / consequences:** Provider endpoints live in code. Models and chain order live in config.
**Source:** Sprint 6 - Guide.md (originally ADR-PGT-034)

## ADR-035: Template fallback always writes a row
**Status:** Accepted
**Context:** The HITL queue must never be empty without a visible reason.
**Decision:** When every LLM provider fails, a deterministic template draft is written with `llm_provider = template`.
**Trade-offs / consequences:** Template rows need a harder human review, and `risk_notes` flags them. ADR-073 reaffirms this decision.
**Source:** Sprint 6 - Guide.md (originally ADR-PGT-035)

## ADR-036: autoMap allowed on single-writer outreach_queue
**Status:** Accepted
**Context:** `outreach_queue` has exactly one writer, and its headers match the router output exactly.
**Decision:** `Append Outreach Queue` uses Map Automatically.
**Trade-offs / consequences:** Adding columns to the tab later means switching to manual mapping.
**Source:** Sprint 6 - Guide.md (originally ADR-PGT-036)

## ADR-037: Code assembles greeting, CTA and sign-off
**Status:** Accepted
**Context:** One draft had no greeting and another ended with `[Your Name]`. These are structural defects, so they need a structural fix.
**Decision:** The model writes only `first_line` and `body_rest`. Code adds the greeting, the exact CTA from config and the sign-off. The alternative was letting the model write the whole email.
**Trade-offs / consequences:** Every email shares the same skeleton.
**Source:** Sprint 6 Fixes - Guide.md (identical copy in claude/)

## ADR-038: Channel follows email verification
**Status:** Accepted
**Context:** All 4 drafts went to the `email` channel even though every email was only guessed. Guessed addresses bounce and hurt sender reputation.
**Decision:** The channel is `email` only when `email_status` is verified or valid. Otherwise it is `linkedin_manual` if a LinkedIn URL exists, and otherwise the contact is skipped. The alternative was to email whenever an address exists.
**Trade-offs / consequences:** Few email drafts until verified emails exist.
**Source:** Sprint 6 Fixes - Guide.md (identical copy in claude/)

## ADR-039: Validator plus tool whitelist before accepting any draft
**Status:** Accepted
**Context:** Prompts reduce hallucination but do not stop it. Drafts named tools that were not in the data (HubSpot for PostHog, invented Stripe details).
**Decision:** A deterministic validator checks every draft: word counts, placeholders, numbers that are not in the facts, and company tools, which may only come from `tech_stack`, `clay_summary` or the chosen proof point. A failed draft falls through to the next provider. The alternative was trusting the prompt.
**Trade-offs / consequences:** More fallthroughs between providers. The template is the safety net.
**Source:** Sprint 6 Fixes - Guide.md (identical copy in claude/)

## ADR-040: Supersede, do not delete
**Status:** Accepted
**Context:** Re-drafting needs an audit trail and should not require manual row surgery.
**Decision:** Replaced drafts are set to `approval_status = superseded` instead of being deleted.
**Trade-offs / consequences:** The queue keeps growing, so filter on `approval_status`.
**Source:** Sprint 6 Fixes - Guide.md (identical copy in claude/)

## ADR-041: Router stays a Code node
**Status:** Accepted
**Context:** n8n's Basic LLM Chain has no fallback model (only the AI Agent node v2.1+ does), and the router needs custom validation between providers.
**Decision:** The router stays a Code node instead of a native LLM node with a fallback model. This corrects an earlier statement in the project.
**Trade-offs / consequences:** Provider URLs live in code.
**Source:** Sprint 6 Fixes - Guide.md (identical copy in claude/)

## ADR-042: One repair retry before provider fallthrough
**Status:** Accepted
**Context:** The validator rejected 3 of 4 drafts on trivial rules that the model could fix (`first_line_no_company`, `li_words`).
**Decision:** A rejected answer is retried once on the same provider, with the rejection reason added to the prompt. The alternative was to fall through to the next provider immediately.
**Trade-offs / consequences:** Up to 2 calls per contact per provider, so tokens per minute matter. The 2.5 s pause between contacts stays.
**Source:** Sprint 6 Patch 2 - Guide.md (identical copy in claude/)

## ADR-043: Claim guards in the validator
**Status:** Accepted
**Context:** Drafts described the sender's engine as the prospect's, claimed work that was never built, and invented quantified results.
**Decision:** The validator rejects `wrong_perspective`, `overclaims_built` and `quantified_claim`. The alternative was relying on human review alone.
**Trade-offs / consequences:** Regex rules are blunt and can reject a good draft, which then goes through repair or falls to the template.
**Source:** Sprint_6_Patch_3_Guide.md (identical copy as claude/Sprint 6 Patch 3 - Guide.md)

## ADR-044: A separate digest workflow
**Status:** Accepted
**Context:** The digest runs on a different cadence (daily versus on demand), and a Discord outage must not affect discovery or drafting.
**Decision:** Personal GTM Digest is its own workflow. The alternative was appending the digest to the main engine.
**Trade-offs / consequences:** The Sheets reads are duplicated.
**Source:** Sprint 7 - Guide.md (identical copy in claude/)

## ADR-045: digest_log Data Table keyed outreach_id:status
**Status:** Accepted
**Context:** Discord is not a database. Without a ledger, every run would post every pending row again.
**Decision:** A `digest_log` Data Table keyed on `outreach_id:status` records what has been announced. The alternative was a `digested` column in `outreach_queue`.
**Trade-offs / consequences:** Avoids a second writer on the queue and lets a row be announced again once approved. One more table to maintain.
**Source:** Sprint 7 - Guide.md (identical copy in claude/)

## ADR-046: HTTP Request, not the Discord node
**Status:** Accepted
**Context:** The digest needs full control of embeds, size limits and `allowed_mentions`, plus retries and an error output.
**Decision:** Post to the Discord webhook with an HTTP Request node. The alternative was the native Discord node.
**Trade-offs / consequences:** The payload shape is ours to maintain.
**Source:** Sprint 7 - Guide.md (identical copy in claude/)

## ADR-047: No emails in Discord
**Status:** Accepted
**Context:** Guessed emails are low quality, and Discord is a third-party store of personal data.
**Decision:** Digest cards show only the contact's name, title and LinkedIn URL.
**Trade-offs / consequences:** Open the sheet to see the email. Note: the Digest v2 `Build Digest` code (claude/Digest v2 - Full Review Card.md) prints the contact's email and email status in the Contact field when they exist. That contradicts this decision, and no ADR records the change.
**Source:** Sprint 7 - Guide.md (identical copy in claude/)

## ADR-048: Approval happens in Sheets, not Discord buttons
**Status:** Accepted
**Context:** Discord buttons need a public endpoint and a bot application, which breaks the $0, no-exposure constraint.
**Decision:** Approval status is set in the `outreach_queue` sheet. The alternative was Discord interactions.
**Trade-offs / consequences:** One extra click. Digest v2 confirms that approval still happens in the sheet.
**Source:** Sprint 7 - Guide.md (identical copy in claude/)

## ADR-049: Main engine stays manual
**Status:** Accepted
**Context:** Apollo's free tier returns 0 results, the Clay hand-off is a human step, and self-hosted schedules only run while the host is up.
**Decision:** The main engine has no schedule and is run by hand. The alternative was scheduling it like the digest.
**Trade-offs / consequences:** Someone has to click Execute. ADR-068 applies the same idea to the order of the three workflows.
**Source:** Sprint 7 - Guide.md (identical copy in claude/)

## ADR-050: Apollo as a Code node with internal fetch
**Status:** Accepted
**Context:** A pluggable source must not break the Merge or the telemetry when Apollo fails.
**Decision:** Apollo is called from a Code node with `this.helpers.httpRequest` inside try/catch, the same pattern as the Job Radar connectors. The node always returns either data or a typed error marker. The alternative was an HTTP Request node with a separate error branch.
**Trade-offs / consequences:** The node always runs, so Merge and telemetry never break. ADR-065 keeps this pattern for all sources.
**Source:** Sprint 2 - Guide.md (originally numbered ADR-PGT-002 in Sprint 2 - Guide.md)

## ADR-051: Pluggable source contract
**Status:** Accepted
**Context:** Sprint 2 adds Apollo next to the seed list, and more sources are planned. This mirrors the Wavess/Oceanss connector interface.
**Decision:** A pluggable source is a normalized account schema, a config kill-switch and per-source telemetry. A new source only needs a mapper that outputs the normalized schema.
**Trade-offs / consequences:** Gates, scoring, the ledger and outputs stay untouched when sources are added.
**Source:** Sprint 2 - Guide.md (originally numbered ADR-PGT-003 in Sprint 2 - Guide.md)

## ADR-052: Deterministic country-to-UTC map instead of LLM geo inference
**Status:** Accepted
**Context:** The timezone gate needs an offset for each Apollo company at no cost.
**Decision:** A static country-to-UTC table maps the country to an offset.
**Trade-offs / consequences:** Costs nothing, is explainable and needs no cache. Countries not in the table fall through to the existing timezone gate.
**Source:** Sprint 2 - Guide.md (originally numbered ADR-PGT-004 in Sprint 2 - Guide.md)

## ADR-053: Waterfall over single provider for email finding
**Status:** Accepted
**Context:** Find as many emails as possible while keeping the cost per verified email low.
**Decision:** Email finding uses a cascade: Apollo, then Hunter, then an AI guess.
**Trade-offs / consequences:** In practice the Apollo API is blocked on the Free plan (ADR-060) and Tavily contacts are LinkedIn-only (ADR-070). The email waterfall now survives only as an optional Clay Work Email step.
**Source:** Roadmap.md (originally numbered ADR-003 in Roadmap.md)

## ADR-054: $env read in Code nodes
**Status:** Accepted
**Context:** API keys and the webhook URL must stay out of workflow JSON, so Code and expression nodes read them through `$env`.
**Decision:** Set `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`. The alternative was a credential per node.
**Trade-offs / consequences:** Any Code node can read every environment variable, which is acceptable for single-user self-hosting. Since n8n 2.0 the default is `true` (Run Guide), so the setting must be checked after an upgrade or a container rebuild.
**Source:** Project_Review_and_Fixes_Guide.md (unnumbered in its ADR table, identical copy in claude/)

## ADR-055: Digest posts first, then logs
**Status:** Accepted
**Context:** A failed Discord post must never mark rows as announced.
**Decision:** `digest_log` keys are written only after a successful post. The alternative was logging first.
**Trade-offs / consequences:** A crash between the post and the log can repeat one digest. That was chosen over silently losing one.
**Source:** Project_Review_and_Fixes_Guide.md (unnumbered in its ADR table, identical copy in claude/). The order is also described in Sprint 7 - Guide.md, section 5.7.

## ADR-056: Outreach queue ledger is the source of truth
**Status:** Accepted
**Context:** `contacts.status` can drift away from the queue (project review finding F7).
**Decision:** `doneSet`, built from the non-superseded rows of `outreach_queue`, decides whether a contact can be drafted. The alternative was a status flag on the contact.
**Trade-offs / consequences:** The status column can drift without breaking dedupe.
**Source:** Project_Review_and_Fixes_Guide.md (unnumbered in its ADR table, identical copy in claude/)

## ADR-057: Remove the source-side cap, let gates and the write cap control volume
**Status:** Accepted
**Context:** The HN source stopped at 15 posts before checking the ledger, so every run read the same 15 posts again.
**Decision:** The HN cap comes from config (400) and covers 2 monthly threads. Volume is controlled by the gates and the `max_companies_per_run` write cap. The alternative was keeping 15 and rotating through the thread with a saved cursor.
**Trade-offs / consequences:** Stateless and easy to explain. Process Accounts re-checks rejected posts on every run, which costs CPU only. A "rejected" ledger can be added later if this gets slow.
**Source:** claude/Sprint 7 Patch - Discovery Yield Guide.md (originally numbered ADR-1 in that doc)

## ADR-058: Allow unknown timezone and a score floor of 60, keep spending gates at 65
**Status:** Accepted
**Context:** Most HN posts state no timezone, and HN accounts cluster at scores of 58 to 64.
**Decision:** Set `allow_unknown_timezone = true` and `min_account_score = 60`. The contact, Clay and outreach gates stay at 65. The alternative was parsing timezones harder from HN text.
**Trade-offs / consequences:** More low-confidence rows in `accounts`. They cost nothing unless enrichment lifts them to 65 or more.
**Source:** claude/Sprint 7 Patch - Discovery Yield Guide.md (originally numbered ADR-2 in that doc)

## ADR-059: No job-board APIs
**Status:** Accepted
**Context:** The pipeline needs a company domain. Arbeitnow's feed has no company website, and Remotive's free feed is a small, delayed sample with strict call limits.
**Decision:** Do not add job-board APIs (Remotive, Arbeitnow) in this patch. The alternative was adding a domain-resolution step, which needs its own refactor sprint.
**Trade-offs / consequences:** Discovery stays on HN and seeds, and later the YC directory (ADR-061).
**Source:** claude/Sprint 7 Patch - Discovery Yield Guide.md (originally numbered ADR-3 in that doc)

## ADR-060: Apollo off until proven
**Status:** Accepted
**Context:** The Apollo request parameters did not match the docs, and the free credit allowance is small. Later, Apollo answered `API_INACCESSIBLE` on the Free plan (Sprint 7 Patch 2, section 6D).
**Decision:** Keep `sources.apollo.enabled = false` until a 1-credit pilot passes.
**Trade-offs / consequences:** HN and seeds carry discovery in the meantime. The fixed Apollo code stays in the workflow, switched off, for a future paid plan.
**Source:** claude/Sprint 7 Patch - Discovery Yield Guide.md (originally numbered ADR-4 in that doc)

## ADR-061: YC directory as the primary free source
**Status:** Accepted
**Context:** HN gives no headcount or funding and only a weak GTM signal, so the automated accounts it produced were weak.
**Decision:** Add a `YC Directory Source` node that reads the free, keyless yc-oss JSON feed, which includes real headcount, location and topic tags. Alternatives considered: job-board APIs, paid data, more HN threads.
**Trade-offs / consequences:** It is an unofficial community feed that can break or lag. The pool is finite (about 6,270 companies, mostly US), and every company is YC-backed, which is a bias. The node fails soft with an error marker.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-1 in that doc)

## ADR-062: Do not retune scoring in the discovery patch
**Status:** Accepted
**Context:** The scorer counts generic keywords, so curated sources score high across the board and the score stops ranking them well.
**Decision:** Leave scoring as it is. Remove generic YC tags from the description text and add a keyword gate at the source for HN.
**Trade-offs / consequences:** `priority` will be true for most YC accounts. A scoring recalibration needs its own sprint with before and after evidence.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-2 in that doc)

## ADR-063: HN keeps running behind a strong-keyword gate
**Status:** Accepted
**Context:** HN is free and occasionally surfaces a real RevOps or GTM hiring signal, but most matches came from one generic keyword.
**Decision:** Keep the HN source, but require at least one `strong_keywords` term as a whole word. The alternative was switching HN off.
**Trade-offs / consequences:** HN volume drops to a handful of accounts a month.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-3 in that doc)

## ADR-064: Apollo labels come from the query, not Apollo's industry field
**Status:** Accepted
**Context:** Apollo's industry names never match `industries_include`, so even a correct search would be rejected at the gate.
**Decision:** `industry` and `company_type` come from the query's own labels. The raw Apollo industry is kept after a `|` for audit.
**Trade-offs / consequences:** `industry` is our label, not a measured fact.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-4 in that doc)

## ADR-065: Sources stay as Code nodes
**Status:** Accepted
**Context:** Three sources already share one marker and telemetry pattern, and changing that mid-patch adds risk without improving yield.
**Decision:** The discovery sources stay as Code nodes. The alternative was native HTTP Request plus Loop nodes.
**Trade-offs / consequences:** More code to maintain. It belongs in the planned sub-workflow refactor.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-5 in that doc)

## ADR-066: Contacts come from a search API with human review, not a people database
**Status:** Accepted
**Context:** The Clay people finder is gated on the Free plan, Apollo People Search is blocked on Free, and Apify LinkedIn scrapers break LinkedIn's terms. The other option was a fully manual lookup.
**Decision:** Tavily search, restricted to linkedin.com and parsed with fixed rules, writes into the same `contact_results` tab the manual path uses. A human reviews the rows.
**Trade-offs / consequences:** Free and recurring (1,000 credits a month, no card), 1 credit per account, and no change to the main workflow. Coverage depends on the search index, titles can be stale, and small firms often return nothing; the `NO_RESULT` marker plus a manual row is the fallback. No emails. Supersedes ADR-025. ADR-076 and ADR-077 amend it.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-6 in that doc)

## ADR-067: The contact finder is a separate workflow
**Status:** Accepted
**Context:** The hand-off tab (`contact_results`) already exists, and the main workflow is a tested 59-node spine.
**Decision:** GTM Contact Finder is its own workflow. The alternative was adding its nodes to the main workflow.
**Trade-offs / consequences:** Zero risk to the spine, and the finder can be re-run alone. There are now two workflows to run in order. Chaining them with an Execute Workflow node belongs in the sub-workflow refactor.
**Source:** Sprint 7 Patch 2 - Automated Discovery Guide.md (identical copy in claude/, originally numbered ADR-7 in that doc)

## ADR-068: Manual run order, not one chained workflow
**Status:** Accepted
**Context:** A human must review the finder's `contact_results` before the engine uses them.
**Decision:** Run the finder, the engine and the digest by hand, in that order. The alternative was an Execute Workflow node that chains them.
**Trade-offs / consequences:** Three clicks per cycle, and nothing happens while you are away.
**Source:** claude/Run Guide - Sheets, Clay, n8n, Discord.md (originally numbered ADR-1 in that doc)

## ADR-069: Clay is optional for a run
**Status:** Accepted
**Context:** The Clay Free plan covers about 20 to 30 rows a month, and discovery already produces more than that.
**Decision:** Contacts and drafts do not wait for Clay enrichment.
**Trade-offs / consequences:** Drafts for accounts without a Clay summary rely on the tech stack only and read more generic. Clay rows go first to the accounts getting contacts that day.
**Source:** claude/Run Guide - Sheets, Clay, n8n, Discord.md (originally numbered ADR-2 in that doc)

## ADR-070: Tavily contacts are LinkedIn-only
**Status:** Accepted
**Context:** The Tavily finder returns LinkedIn profile URLs, not emails.
**Decision:** Contacts found by the finder carry no email, so every new draft is `linkedin_manual`.
**Trade-offs / consequences:** An honest gap that keeps guessed emails out of the queue.
**Source:** claude/Run Guide - Sheets, Clay, n8n, Discord.md (originally numbered ADR-3 in that doc)

## ADR-071: Fix pacing before adding providers
**Status:** Accepted
**Context:** 8 of 12 LLM calls failed. The cause was Groq's tokens-per-minute limit, and the circuit breaker turned one 429 into an outage that lasted the whole run.
**Decision:** First add pacing, retry-after handling, a cooldown that lets a provider come back, and lower reasoning effort. Extra model buckets are only the safety margin.
**Trade-offs / consequences:** Adding providers without pacing would only move the 429 around. Drafting gets slower (6 s between drafts, waits of up to 20 s within a 4-minute run budget).
**Source:** claude/Sprint 7 Patch 3 - Draft Quality and LLM Fallback Guide.md (originally numbered ADR-1 in that doc)

## ADR-072: Three Groq models on one key instead of a third provider
**Status:** Accepted
**Context:** Mistral and Cerebras now need a card for API access, OpenRouter's free models allow only 50 requests a day, and Groq's limits are per model.
**Decision:** The chain is groq (gpt-oss-120b), groq:qwen/qwen3.8-27b, groq:openai/gpt-oss-20b, gemini:gemini-3.5-flash-lite, then the template.
**Trade-offs / consequences:** Triples capacity at no cost. One provider carries 3 of the 4 buckets, so a Groq outage leaves only Gemini before the template. The Qwen model is a preview and can be withdrawn; that shows up as a logged 404.
**Source:** claude/Sprint 7 Patch 3 - Draft Quality and LLM Fallback Guide.md (originally numbered ADR-2 in that doc)

## ADR-073: Keep the template as the last resort
**Status:** Accepted
**Context:** When every LLM fails, the engine still has to produce a visible result.
**Decision:** Keep the deterministic template at the end of the chain. The alternative was skipping the contact. This reaffirms ADR-035.
**Trade-offs / consequences:** Every contact gets a row, and the failure is visible in telemetry. A template row marks the contact as used, so it has to be superseded to retry. The run budget handles slow providers without using up contacts.
**Source:** claude/Sprint 7 Patch 3 - Draft Quality and LLM Fallback Guide.md (originally numbered ADR-3 in that doc)

## ADR-074: Homepage facts are fetched inside the Code node
**Status:** Accepted
**Context:** Without a Clay summary, the LLM invented details. One free GET of the homepage title and meta description gives it real facts.
**Decision:** The homepage fetch runs inside the `Draft Outreach` Code node, which goes against the "native nodes first" rule.
**Trade-offs / consequences:** No new nodes or wires in the 59-node workflow. More code in one node. It belongs in the sub-workflow refactor.
**Source:** claude/Sprint 7 Patch 3 - Draft Quality and LLM Fallback Guide.md (originally numbered ADR-4 in that doc)

## ADR-075: One contact per company
**Status:** Accepted
**Context:** One run produced 3 drafts for Telli and 2 for Throxy. Several near-identical messages to a 15-person team on the same day look automated.
**Decision:** `outreach.max_contacts_per_account = 1`: only one live draft per company at a time.
**Trade-offs / consequences:** Fewer drafts per run. Rejecting a draft makes the next person at that company eligible.
**Source:** claude/Sprint 7 Patch 3 - Draft Quality and LLM Fallback Guide.md (originally numbered ADR-5 in that doc)

## ADR-076: YC directory before search for founder lookup
**Status:** Accepted
**Context:** A semantic search on a company name cannot tell two companies with the same name apart. The finder picked the wrong people for Twenty, Windmill, Nomi, PaletteHQ and Topo.
**Decision:** Read the public YC company page first, and accept it only when the website it lists equals the account domain. Rejected: Apollo or Clay people search (they cost credits) and LLM verification of each profile (cost, non-deterministic).
**Trade-offs / consequences:** Only covers YC companies, and it depends on YC's page markup. The `yc_lookup` config switch turns it off, and anything unresolved falls through to Tavily.
**Source:** claude/Sprint 7 Patch 4 - Contact Precision Guide.md (originally numbered ADR-021 in that doc)

## ADR-077: Deterministic location gate, flag instead of drop on unknown
**Status:** Accepted
**Context:** Tavily name matches attached people from other companies and countries.
**Decision:** Reject a profile on a clear country mismatch, keep it on a match, and keep it as `tavily_unverified` when neither side states a location.
**Trade-offs / consequences:** Dropping unknowns would cut volume hard, since many snippets carry no location. Flagging keeps volume and moves the decision to HITL review.
**Source:** claude/Sprint 7 Patch 4 - Contact Precision Guide.md (originally numbered ADR-022 in that doc)

## ADR-078: Competitors are filtered at the account stage, not the draft stage
**Status:** Accepted
**Context:** Windmill, a workflow engine that competes with n8n, scored 91 because its site mentions n8n.
**Decision:** Reject competitor accounts by setting their status, and exclude future ones with `keywords_exclude` ("workflow engine", "n8n alternative", "zapier alternative").
**Trade-offs / consequences:** The keyword list is short and maintained by hand. A competitor that describes itself differently still reaches HITL review.
**Source:** claude/Sprint 7 Patch 5 - Pitch Relevance Guide.md (originally numbered ADR-025 in that doc)

## ADR-079: Public repo with sanitized exports
**Status:** Accepted
**Context:** The workflows are the portfolio evidence, but raw n8n exports carry the sheet ID, Data Table IDs, credential IDs, the instance ID and a personal email.
**Decision:** Commit only exports passed through `scripts/sanitize_workflows.py`, which replaces identifiers with placeholders and refuses to write if it finds a key, bearer token or Discord webhook URL. Raw exports live in an ignored `exports/` folder.
**Trade-offs / consequences:** A reader must reconnect the sheet, tables and credentials after import (documented in SETUP.md). Live data (accounts, contacts, drafts) is never committed.
**Source:** claude/Sprint 8 - Portfolio Packaging Guide.md

## ADR-080: Recorded walkthrough instead of a hosted demo
**Status:** Accepted
**Context:** The engine runs on a laptop and touches real API keys and real people's public data. Hosting a live demo would need an always-on server and a sandboxed data set.
**Decision:** Show the system in a short Loom recording plus README screenshots, with contact details kept out of frame.
**Trade-offs / consequences:** A reviewer cannot click through the live system. The repo plus SETUP.md lets anyone reproduce it at $0.
**Source:** claude/Sprint 8 - Portfolio Packaging Guide.md

## ADR-081: Sending stays manual during dogfooding
**Status:** Accepted
**Context:** Free LinkedIn accounts allow only a few personalized connection notes per month, and automated LinkedIn activity breaks LinkedIn's terms (SPEC non-goal).
**Decision:** Send approved drafts by hand, record `send_status`, `sent_at` and `reply_received` in the sheet, and measure reply rate weekly.
**Trade-offs / consequences:** Volume stays low (about 10 to 20 touches a week). Each touch is reviewed and personal, which is the point of the engine. Superseded in part by ADR-083: sent status is recorded in the console with **Mark sent**.
**Source:** claude/Sprint 8 - Portfolio Packaging Guide.md

## ADR-082: Retire the Discord digest; the console is the only review surface
**Status:** Accepted
**Context:** The digest ran 7 times, all by hand; its 08:00 schedule never fired because n8n is off at that hour. Since the console went live it has handled every review, and its draft view shows every field of the Discord card.
**Decision:** Archive `Personal GTM Digest`, delete its `digest_log` Data Table and `digest_ops` tab, and remove the Digest tab and switch from the console. Keep Discord only for `GTM Engine: Error Alerts`.
**Trade-offs / consequences:** No push ping when new drafts land. Engine runs are started by hand, so the person running them already knows when to open the console. Neon keeps the frozen `digest_ops` table because `gtm_sync_pull()` declares a variable of its row type.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-1 in that doc)

## ADR-083: Neon is the permanent system of record for outreach
**Status:** Accepted
**Context:** Since Phase 4b (`outreach_sor = neon`) drafts are written to Neon. The Sheet `outreach_queue` tab was 14 drafts behind, and the sync read it only to throw the data away.
**Decision:** Delete the Sheet `outreach_queue` tab and its sync reads. Neon `outreach_queue` is the only copy; approvals, edits and **Mark sent** happen in the console.
**Trade-offs / consequences:** Rolling back to `outreach_sor = sheets` now needs the tab restored from the archive copy of the Sheet.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-2 in that doc)

## ADR-084: Archive before delete
**Status:** Accepted
**Context:** The clean-up removed tabs, workflows, a Data Table and Clay columns from a system in daily use.
**Decision:** Before any removal: a full copy of the Sheet, a Neon branch (`pre-s12`), JSON exports of every workflow, n8n archive instead of delete, and Clay CSV exports.
**Trade-offs / consequences:** About 10 minutes of backups. Every step can be undone.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-3 in that doc)

## ADR-085: Hide Sheet columns, never delete them
**Status:** Accepted
**Context:** Some Sheet columns look unused, but every append node uses Map Automatically, whose default re-creates a missing column on the next run. `Pack Sync Payload` also maps every `accounts` and `contacts` column into Neon, and the console shows them.
**Decision:** Delete no columns. Hide them if a tab is too wide; the Sheets API still returns hidden columns to n8n.
**Trade-offs / consequences:** Tabs stay wide. The gain from deleting would be close to zero at 6 to 67 rows per tab.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-4 in that doc)

## ADR-086: Keep Sheets as the engine's working store, bridged to Neon
**Status:** Accepted
**Context:** Two stores (Sheets for the engine, Neon for the console) is the strangler pattern from Sprint 10, half finished. Finishing it means swapping about 20 Sheets nodes in 6 workflows, and Clay reads its two queues from Sheets.
**Decision:** Keep `GTM Neon Sync` (every 15 minutes) and migrate accounts and contacts once, to the final target, after the CRM decision (HubSpot may become the system of record for companies and contacts).
**Trade-offs / consequences:** Two stores, and up to a 15-minute lag on account and contact data in the console.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-5 in that doc)

## ADR-087: Workflow boundaries follow human steps and credit gates
**Status:** Accepted
**Context:** Eleven workflows looked like too many. Most sit on a real boundary: a human step (Contact Finder results, Clay runs, CSV exports), a paid-credit gate (Tavily, Clay) or an external tool.
**Decision:** Merge only workflows with the same trigger and the same input: `Clay Trigger Import` went into `GTM Clay Bridge` (both read `clay_export_accounts`). Keep the Clay email queue and import apart (a Clay run happens between them) and keep the Contact Finder apart from the Engine (manual Tavily spend gate). Group workflows in n8n folders.
**Trade-offs / consequences:** 8 workflows instead of 5 or 6. Each one is a place to inspect results and stop spend.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-6 in that doc)

## ADR-088: Keep the `config` mirror tab and its push
**Status:** Accepted
**Context:** Config is owned by the console in Neon (`config_versions`). The Sheet `config` tab is a mirror.
**Decision:** Keep the tab and the sync's config push.
**Trade-offs / consequences:** One extra tab. Dropping it would leave `v_sync_health.pending_push` uncleared without a schema change.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-7 in that doc)

## ADR-089: Clay on the Free plan: two tables, unused columns removed, auto-run off
**Status:** Accepted
**Context:** After the trial, the Clay Free plan allows 100 Data Credits and 500 Actions a month and 200 rows per table. A source refresh with auto-run on could run enrichments on new rows by itself.
**Decision:** Keep only `Accounts v2` and `Contacts Email`, delete the unused columns (`people_fallback`, `Find people at company`, `signal_ok`) and working views, switch auto-run off on both tables, and run enrichments by selection with `Clay Meter` before and after.
**Trade-offs / consequences:** Every Clay run is a deliberate click. None otherwise.
**Source:** claude/Sprint 12 - Clean-up and Packaging Guide.md (originally numbered ADR-S12-8 in that doc)

## ADR-090: HubSpot holds only human-approved accounts; Neon stays the system of record
**Status:** Accepted
**Context:** HubSpot Free has caps (1,000 contacts, search limits) and no queue or score semantics; a CRM should hold worked pipeline, not raw prospects. Alternative considered: HubSpot as the store for every account and contact.
**Decision:** HubSpot holds only human-approved accounts. Neon stays the system of record for engine data, and the planned Sheets migration (ADR-086) targets Neon, not HubSpot.
**Trade-offs / consequences:** Company data exists in two places. HubSpot lags Neon by up to 30 minutes, and only while n8n runs on the laptop.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-1 in that doc)

## ADR-091: Service Key for HubSpot auth
**Status:** Accepted
**Context:** Legacy private apps can no longer be created on this account, and an OAuth app needs a public backend. Service Keys are HubSpot's official replacement: scoped, account-level, rotatable with a 7-day grace period. Alternatives considered: a legacy private app, an OAuth app.
**Decision:** Authenticate with a Service Key, stored once in the n8n credential "HubSpot Service Key".
**Trade-offs / consequences:** Service Keys are in public beta and cannot receive webhooks.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-2 in that doc)

## ADR-092: HTTP Request on date-versioned HubSpot endpoints, not the native node
**Status:** Accepted
**Context:** The native HubSpot node v2.2 still returns the v1 `vid` on contact upsert, creates engagements through the v1 engagements API and gives no control over association type ids. Date-versioned endpoints carry an 18-month support promise. Alternative considered: the native HubSpot node.
**Decision:** Use the HTTP Request node with the HubSpot credential on the `2026-09` endpoints.
**Trade-offs / consequences:** Request bodies are written by hand as expressions. A version bump must be planned before March 2028.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-3 in that doc)

## ADR-093: Transactional outbox in Neon, n8n as transport
**Status:** Accepted
**Context:** The mapping and dedupe logic has to be testable and visible in the console. Alternative considered: mapping and dedupe logic in n8n Code nodes.
**Decision:** Neon views build the HubSpot payloads (`v_hubspot_outbox`), n8n carries them, and Neon functions record the results (`gtm_hubspot_record`, `gtm_hubspot_pull_stages`). Zero Code nodes.
**Trade-offs / consequences:** Testable offline (29 checks), the console shows the same state, and n8n stays a dumb transport. The outbox view is the most complex piece, and mapping changes are SQL migrations.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-4 in that doc)

## ADR-094: HubSpot idempotency: link table, natural-key search, unique account key
**Status:** Accepted
**Context:** Search alone is unsafe because HubSpot's search index lags writes. A unique company property costs nothing (1 of 10 unique-value properties). Alternative considered: a unique property with batch upsert as the main mechanism.
**Decision:** The Neon link table (`hubspot_links`) comes first, natural-key search second (domain, verified email, deal name), plus a HubSpot-enforced unique `gtm_account_key` on companies, so HubSpot rejects a duplicate company instead of storing it.
**Trade-offs / consequences:** A rejected duplicate shows as one `failed` event and is adopted on the next run. Contacts and deals still rely on the link table and search.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-5 in that doc)

## ADR-095: Ownership split between the engine and HubSpot
**Status:** Accepted
**Context:** The engine knows scores and triggers; the human knows the deal. Alternatives considered: one-way full overwrite, or HubSpot owns everything.
**Decision:** The engine owns the company and contact fields it sends and overwrites them on change. HubSpot owns the deal after creation. The sync never deletes.
**Trade-offs / consequences:** Manual edits to engine-owned fields in HubSpot are overwritten on the next change.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-6 in that doc)

## ADR-096: Poll HubSpot every 30 minutes
**Status:** Accepted
**Context:** n8n runs on the laptop, so Vercel cannot call it, and Service Keys cannot receive webhooks. Alternatives considered: HubSpot webhooks, the console calling n8n.
**Decision:** `GTM HubSpot Sync` runs every 30 minutes, plus manual runs.
**Trade-offs / consequences:** Up to 30 minutes of lag, and only while the laptop is on. Schedule slots missed while n8n is off are skipped; the next run catches up because the outbox is state, not events.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-7 in that doc)

## ADR-097: Four custom HubSpot properties, built-in LinkedIn field
**Status:** Accepted
**Context:** The trigger is what a rep needs when the deal opens. Built-ins first; fewer synced fields means fewer things to drift. The account limit is 1,000 custom properties per object. Alternatives considered: 0 properties, a custom LinkedIn property, or also score breakdown and tech stack.
**Decision:** 4 custom properties (`gtm_account_key`, `gtm_score`, `gtm_trigger`, `gtm_email_status`; 1 of 10 unique-value properties). `clay_trigger` maps to `gtm_trigger`. LinkedIn uses the built-in `hs_linkedin_url`.
**Trade-offs / consequences:** Score breakdown and tech stack stay in the console.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-8 in that doc)

## ADR-098: Single writer for engine data in HubSpot
**Status:** Accepted
**Context:** One writer means every engine write has a row in `hubspot_events` and a link in `hubspot_links`. Alternative considered: let Claude write records too.
**Decision:** Only n8n creates or updates companies, contacts, deals, notes and tasks.
**Trade-offs / consequences:** Fixes to engine data go through Neon or the engine, not chat.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-9 in that doc)

## ADR-099: Reply tracking by moving the deal stage
**Status:** Accepted
**Context:** Replies arrive by LinkedIn and email alike, and no inbox access should be granted. Alternatives considered: connecting the inbox to HubSpot, email tracking.
**Decision:** You move the deal to a reply stage in HubSpot by hand (or ask Claude, ADR-101). The stage pull marks the account's sent drafts as replied and logs a `crm_reply` row in `console_events`.
**Trade-offs / consequences:** Depends on your discipline, and arrives up to 30 minutes late.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-10 in that doc)

## ADR-100: Quarantine a HubSpot row after 3 failures
**Status:** Accepted
**Context:** A bad row must not burn calls every 30 minutes or block the others. Alternatives considered: retry forever, or stop the run.
**Decision:** A row that failed 3 times since its last success leaves the outbox and appears in `v_hubspot_quarantine`.
**Trade-offs / consequences:** Quarantined rows need a manual reset after the fix.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-11 in that doc)

## ADR-101: The Claude HubSpot connector is the operator layer
**Status:** Accepted
**Context:** The deal stage is HubSpot-owned and a human decision, so a chat request is the same act as a drag, and the pull logs it. A chat-driven sync would be unscheduled, unrepeatable and unlogged. Alternatives considered: read only, or Claude as the sync engine.
**Decision:** The Claude HubSpot connector reads (including SQL through `query_crm_data`), reviews, audits and drafts, can create the setup properties once, and may change one deal stage on explicit request.
**Trade-offs / consequences:** The connector shows a confirmation table before every write, but which writes are allowed is a prompt rule (tested by T13). A stage change reaches Neon only on the next pull.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-12 in that doc)

## ADR-102: Send a GDPR legal basis on every HubSpot contact
**Status:** Accepted
**Context:** The portal is on the EU data center with GDPR features on, so HubSpot rejects every contact create without `hs_legal_basis`. Cold B2B prospecting in the EU rests on legitimate interest. Alternative considered: turn off HubSpot's legal-basis requirement.
**Decision:** The outbox view sends `hs_legal_basis` on every contact, from config key `hubspot.contact_legal_basis`, default "Legitimate interest – prospect/lead" (patch 1, `db/s13_patch1_legal_basis.sql`).
**Trade-offs / consequences:** Every contact claims the same basis. A contact who objects must be handled in HubSpot and suppressed in the engine.
**Source:** claude/Sprint 13 - HubSpot Integration Guide.md (originally numbered ADR-S13-13 in that doc)

## ADR-103: A rejected draft blocks its whole account by default
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: block only the rejected contact (the behavior that produced the 8 Nov 3 drafts).
**Decision:** A rejected draft blocks its whole account by default; old rejections with no scope count as `account`.
**Trade-offs / consequences:** Accounts rejected for a contact-only reason (Finbar and klassif.ai: no verified email) stay blocked until you reopen and reject with scope `contact`.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-104: Derive new facts at draft time and store them on outreach_queue
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: add `tech_detected`, `integrates_with`, `product_category`, `trigger_url`, `employee_count_date` to the accounts tab.
**Decision:** Derive new facts at draft time and store them on `outreach_queue` in Neon; no new Sheet columns.
**Trade-offs / consequences:** One homepage GET per draft (at most 8 per run, free); the accounts list can't filter by category until accounts move to Neon.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-105: GTM Run chains the sync, engine and Contact Finder
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: merge the Contact Finder into the engine.
**Decision:** `GTM Run` chains Neon Sync, Engine, Contact Finder, Engine, Neon Sync.
**Trade-offs / consequences:** Two engine passes per run, about 3 extra minutes; keeps "queue and rescore never touch the same account in one run" and every workflow testable alone.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-106: Product overlap is a fixed-rule gate with a visible row
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: auto-veto silently, or draft with a warning.
**Decision:** Product overlap is a fixed-rule gate that writes a visible `rejected` row (`gate:*`), overridable per account.
**Trade-offs / consequences:** Loses some fair targets that sell GTM tooling (Mailwarm would be gated today); spends 0 LLM calls on them.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-107: Code picks the angle, the LLM only writes
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: let the LLM pick the angle (Oct 7 to Nov 3 behavior: about 30 of 37 drafts got the same pitch).
**Decision:** Code picks 1 of 6 angles from the business model; the LLM only writes.
**Trade-offs / consequences:** Less variety; no matching angle means no draft (scope `pitch`, reopened by a newer dated trigger).
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-108: Template and invalid drafts go to needs_redraft
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: keep them `pending` with a `template_review_hard` flag.
**Decision:** Template and invalid drafts go to `needs_redraft`, outside Review.
**Trade-offs / consequences:** One more tab; such a draft needs an edit before it can be approved.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-109: Region is a sort preference, not part of final_score
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: add +5 to `final_score`, as the review proposed.
**Decision:** Region is a sort preference (+5 in the contact and draft queues), not part of `final_score`.
**Trade-offs / consequences:** Scores stay a pure fit measure and the 65 threshold keeps its meaning; region can't lift a weak account over it.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-110: Defer employee_count_date, country source and LinkedIn verification
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: build them now.
**Decision:** Defer `employee_count_date`, country source and LinkedIn verification.
**Trade-offs / consequences:** Low impact today (3.5); revisit when accounts move to Neon.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-111: Small teams without a valid trigger get no draft
**Status:** Accepted
**Context:** Draft Review of 2026-11-03 (Sprint 14). Alternative considered: draft anyway and let review filter.
**Decision:** Under 10 people without a valid trigger: no draft, re-checked every run.
**Trade-offs / consequences:** Moby-type accounts (4 people, demo-led, approved on Oct 29) are skipped until a trigger appears; 11 of the 25 Nov 3 accounts are under 10 people.
**Source:** Sprints/Sprint 14 - Engine Fixes Guide.md (ADR table)

## ADR-112: Clay email enrichment stays a manual step between two GTM Runs
**Status:** Accepted
**Context:** 7.3 acceptance runs of 2026-11-12 and 2026-11-13 (Sprint 14 patch). Alternative considered: chain Clay into GTM Run. Rejected: the Clay Free plan has no API or webhook run for the table, rows are pulled by a source re-submit and results come back through a CSV export.
**Decision:** Keep `Clay Email Queue`, the Clay waterfall and `Clay Email Import` outside `GTM Run`. One cycle is GTM Run (finds contacts) -> Clay email chain -> GTM Run (drafts). A contact without a verified email waits `outreach.await_email_days` (default 3) before it can become a LinkedIn draft, so fresh contacts wait for their email.
**Trade-offs / consequences:** Two GTM Runs and about 10 minutes of Clay clicks per batch. Drafts arrive one run later, with verified emails (9 of 9 on 2026-11-13).
**Source:** Sprints/Sprint 14 Patch - Engine Fixes.md (ADR-112)

## ADR-113: Lead tracks instead of a second project
**Status:** Accepted
**Context:** Sprint 15 adds work an entry-level builder can win: gig posts and boutique GTM agencies, next to the SMB track. Alternative considered: a second project with its own workflows, tables and console.
**Decision:** One `lead_track` column (`smb_direct`, `agency_partner`, `gig_post`) on `accounts` (default `smb_direct`, normalized by `gtm_track()` in `gtm_sync_pull()`) and on `outreach_queue` (default `smb_direct`, checked). Code nodes switch on it; the console filters on it; HubSpot gets it as `gtm_lead_track` (single-line text, not a dropdown, per SETUP 11.2).
**Trade-offs / consequences:** Dedupe, gates, the LLM chain, the console and HubSpot are reused. Cost: track checks in Process Accounts, Score Enriched, Rescore Accounts, Select Clay Batch, Select Contact Batch, Select Outreach Pairs and Draft Outreach. SMB output is unchanged (regression-tested against the S14 bodies).
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-113); db/s15_lead_tracks.sql

## ADR-114: Gig posts live in Neon, not Sheets
**Status:** Accepted
**Context:** A gig post is not a domain-keyed account, it goes stale within days, and ADR-090 already points data to Neon. Alternative considered: rows in the `accounts` tab.
**Decision:** Table `gig_posts` keyed by `post_key` (`n8n:<topic_id>`, `make:<topic_id>`, `hn:<comment_id>`, `manual:<hash>`), written only through `gtm_gig_upsert()` (never downgrades `drafted`, `sent`, `replied`, `won`, `lost`, `expired`), `gtm_gig_expire()`, `gtm_gig_add()` and `gtm_gig_status()`. One `gig_ops` row per run. Gig drafts use the synthetic ids `gig:<post_key>` for `account_id` and `contact_id`; inserting one moves its post to `drafted`, Mark sent moves it to `sent`, Re-draft moves it back to `new`.
**Trade-offs / consequences:** No Sheet round trip and no Neon Sync lag for gigs. Gig drafts have no accounts row, so account views and HubSpot ignore them by construction, and `v_hubspot_scope` excludes them explicitly.
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-114); db/s15_lead_tracks.sql

## ADR-115: GTM Gig Finder is a separate workflow
**Status:** Accepted
**Context:** Gigs need an hourly cadence, no Sheets and no Clay. Alternative considered: more nodes in the 70-node engine.
**Decision:** New workflow `GTM Gig Finder` (rQ8R3zlIpw6U1bcD, folder 1 Core), called first by `GTM Run` (continue on error) and on its own every 3 hours once published. `Draft Gig Reply` carries a verbatim copy of the Draft Outreach LLM router (settings to callStep), built by `scripts/s15/gig/build.mjs`, plus the gig prompt and the gig validator.
**Trade-offs / consequences:** Zero risk to the tested engine spine. The router exists twice: rebuild `Draft Gig Reply` with build.mjs whenever the Draft Outreach router changes, until an LLM Router sub-workflow replaces both.
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-115); scripts/s15/gig/

## ADR-116: Deterministic intent gate before any LLM call
**Status:** Accepted
**Context:** Most posts in community job boards are people offering services, not hiring.
**Decision:** `Gig Gates` runs fixed rules in this order before scoring: seen, intent (`[FOR HIRE]`, "available for hire", "seeking work" and similar are dropped; a `[hiring]` tag wins), freshness (`gig.max_age_hours`), crowding (`gig.max_replies`), veto words, stack match, hourly rate floor. Every drop is counted in `gig_ops`. Gated posts are still upserted (`gated_out`, with `gate_reason`) for dedupe and telemetry, and are gated again on the next run, so a config change can reopen them.
**Trade-offs / consequences:** No LLM credits on offers of service. A post with no clear intent is kept as `unclear` and scores lower (intent 40 instead of 100).
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-116); scripts/s15/gig/Gig Gates.js

## ADR-117: A directory listing is the agency trigger; no product-overlap gate on the agency track
**Status:** Accepted
**Context:** Agencies are small, so the S14 small-team gate (ADR-111) would skip all of them, and they sell GTM services, so the product-overlap gate (ADR-106) would reject all of them.
**Decision:** For `agency_partner`, the listing in the Clay or n8n experts directory is a valid dated trigger (`clay_trigger_source = directory`, date = fetch date), the small-team gate is skipped (`skip_small_team_gate`) and the product-overlap gate is skipped (`skip_product_overlap_gate`). Angles: `white_label_overflow`, `stack_specific_help` (their listed services include n8n, Clay or HubSpot) and `hire_bridge` (careers page found). The no-partnership rule still holds; the angle text says "take scoped tasks under your brand". Validator v3 adds: name one of their services outside my own proof sentence, offer one small first task, no seniority claims. The portfolio link is appended by code after validation (D3).
**Trade-offs / consequences:** A directory listing is a weaker "why now" than a hire or a round; the pitch leans on capacity and white-label overflow instead.
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-117); scripts/s15/engine/patch_engine.mjs

## ADR-118: No Clay research credits on the agency track
**Status:** Accepted
**Context:** The directory profile already gives services, tier, languages, location and pricing band.
**Decision:** `Select Clay Batch` skips `agency_partner` rows while `lead_tracks.agency_partner.clay_research = false`. Clay is used only for the email waterfall on top agency contacts (ADR-112 cycle, unchanged).
**Trade-offs / consequences:** Zero Clay research credits for agencies; agency drafts rely on the profile and the homepage instead of a Claygent summary.
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-118)

## ADR-119: Every new source passes a go/no-go check on robots.txt and terms
**Status:** Accepted (amended by the Phase 0 spike, 2026-11-15)
**Context:** The plan applied this check to directories only. The spike (scripts/s15/SPIKE.md) found that robots.txt allows both Discourse forums, but their terms forbid automated access ("You may not automate access to the forum, or monitor the forum, such as with a web crawler"). The Make site answers non-browser clients with a Cloudflare challenge. HN allows API access but had 0 hiring posts in four monthly freelancer threads.
**Decision:** Clay experts and n8n experts: go (robots.txt allows the listing and profile paths, no website terms against it), low volume, 1.5 s politeness, each profile fetched once (`seen_directory_profiles` Data Table). Forums: no automated fetch. Posts arrive as the forum's own notification emails (Jobs category set to Watching First Post, labelled `gtm-gigs` by a Gmail filter, read by the `Read Forum Mail` node), or are pasted on the console Gigs page. Make: no-go, manual Cowork sweep if D2 is ever turned on. HN freelancer: coded, off by config.
**Trade-offs / consequences:** The gig lane depends on a Gmail OAuth2 credential (not created by the build) and on the forum's email settings. Reply counts are unknown for mailed posts, so crowding is judged by age only.
**Amendment (2026-11-16):** the first production `GTM Run` got HTTP 403 from the n8n experts listing on both engine passes (it answered 200 on 2026-11-15). A 403 counts as a refusal of automated access, so `sources.partner_directories.n8n.enabled` is now `false` (config rev `console-20261116-1102`) and no attempt is made to get around it. The Clay experts directory stays on. Turn n8n back on only after a single manual check shows the listing answers 200 again.
**Source:** Sprints/Sprint 15 - Freelance and Agency Leads Plan.md (ADR-119); scripts/s15/SPIKE.md

## ADR-120: Triggers come from a cached Tavily news search
**Status:** Accepted
**Context:** Clay results only arrive through `GTM Clay Bridge`, which has a Manual Trigger only. On 2026-11-16, 49 accounts were `queued`, the last `clay_enriched_at` was 2026-10-23, and `clay_merged = 0` on all 6 runs since Nov 12, so drafts had no trigger fact.
**Decision:** Triggers come from a Tavily news search, cached in the Neon table `trigger_checks` and parsed by fixed rules (no LLM) into `TRIGGER_FACT`.
**Alternatives:** Wait for Clay; search at draft time without a cache.
**Trade-offs / consequences:** Up to 10 Tavily credits per run out of 1,000 a month, shared with the Contact Finder. A news search misses hiring posts that never make the news.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-121: Sprint 16 does not depend on Clay
**Status:** Accepted
**Context:** The Clay Bridge had not run since late October, and running it is a manual step.
**Decision:** Sprint 16 does not depend on Clay. Clay stays a manual, optional enrichment.
**Alternatives:** Automate the Clay Bridge now.
**Trade-offs / consequences:** 49 queued accounts keep `clay_status = queued`. Clay signals return only when you run the table and the bridge.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (step 1.3)

## ADR-122: An smb_direct ICP gate on stage, headcount and round size
**Status:** Accepted
**Context:** YC size and stage are stale. `funding_stage = growth` already existed on Payflow, Oneleet and Humaans (S14 Fix 9), but nothing read it for `smb_direct`; Upflow was `seed` with 50 staff.
**Decision:** The `smb_direct` ICP gate drops accounts in the `growth` stage, with more than 40 staff, or with a round of 15M or more.
**Alternatives:** Lower the score of large accounts.
**Trade-offs / consequences:** Clear and testable; loses the rare large company with a real small task. Override with `lead_tracks.smb_direct.employee_max`.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-123: Founder role from YC bios and the team page; a buying founder beats email
**Status:** Accepted
**Context:** `YC Founders` (Contact Finder) writes `title = f.title or 'Founder'` and YC's title is always "Founder" (72 of 105 contacts at YC accounts), so `buyerScore()` was 70 for all and `contact_score` picked whoever had a verified email.
**Decision:** The founder's role is read from text YC or the company already publishes (YC bios and one team-page GET). In `Select Outreach Pairs`, a buying founder without email beats a technical founder with one.
**Alternatives:** A Tavily title search per founder; keep the email-first tie-break.
**Trade-offs / consequences:** More LinkedIn-only drafts (the Pedro type), which you send by hand; 1 extra GET per account.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs, Phase 4); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-124: Motion v2 weights the hero and ignores a trial behind a demo
**Status:** Accepted
**Context:** `pickAngle()` checked `site.demo` before `site.selfserve`, so any page with both was demo-led, and `motionOf()` ran regexes on raw HTML, where tags can split "Book a Demo".
**Decision:** Motion v2 reads text, not HTML, counts the hero double, and does not treat a trial offered behind a demo as self-serve.
**Alternatives:** Ask the LLM which motion the page has.
**Trade-offs / consequences:** A regex can still misread a page; the Phase 1 fixtures catch regressions.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs, Phase 5); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-125: A detected tool reaches the copy only for its workflow role
**Status:** Accepted
**Context:** Detection was right (Noloco loads Segment, Payflow the Apollo website tracker, Humaans the LinkedIn Insight Tag, Upflow WordPress), but `companyTools()` allowed every detected tool in copy, whatever it does.
**Decision:** A detected tool appears in copy only for its workflow role. Analytics, tracking and website tools never do.
**Alternatives:** Trust detection alone (Sprint 14).
**Trade-offs / consequences:** Drafts lose some specificity (Segment, Webflow) to stay correct.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs, Phase 5); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-126: Validator v4
**Status:** Accepted
**Context:** The overclaim rule only matched the verb "built", and since the S14 patch a "built" sentence passed when it shared 2 words with any configured proof (the Noloco note passed).
**Decision:** Validator v4 rejects any first-person build verb, client work, a tool in my claims unless it is my stack, a CTA opener and a company vocative, and keeps the brief to the team.
**Alternatives:** Fix it in the prompt only.
**Trade-offs / consequences:** More first-attempt failures, mitigated by `hints()` and measured as `v4_*` counters.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs, Phase 5); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-127: Footer and article fixes are added by code after validation
**Status:** Accepted
**Context:** The opt-out line, name and site, and article fixes, were added by hand at send time.
**Decision:** Code adds the footer (opt-out line, name, site) and the article fixes after validation, never the LLM, for every email on every track.
**Alternatives:** Keep adding them by hand at send time.
**Trade-offs / consequences:** One more string in config. The validator never sees the footer, so it cannot trip the link rule.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs, Phase 5)

## ADR-128: Clay people search counts current GTM people
**Status:** Accepted
**Context:** A team that already has GTM people will not buy a small GTM build from an entry-level freelancer (Zeit AI, Trackingplan, Noloco). Clay people search lists current employees with titles at 0 credits; a Tavily people search found 0 GTM profiles.
**Decision:** Clay people search counts current non-founder GTM people: 2 or more means a visible gate row (scope `account`), exactly 1 means score minus 15.
**Alternatives:** Tavily people search (tested: 0 GTM profiles at Trackingplan and Noloco); scraping LinkedIn (against its terms); YC headcount.
**Trade-offs / consequences:** Up to 2 Clay results per account. "Growth" titles are fuzzy, so a marketing generalist can count; B16 spot-checks.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (investigation of 2026-11-16, section 3.4)

## ADR-129: Consent countries get LinkedIn only
**Status:** Accepted
**Context:** German B2B cold email needs prior consent (UWG §7(2) No. 2). Zeit AI is in Munich, and nothing in the engine knew the country rule.
**Decision:** Countries where B2B cold email needs prior consent (`outreach.email_consent_countries`, default Germany and Austria) get LinkedIn only.
**Alternatives:** Email everyone with legitimate interest and an opt-out.
**Trade-offs / consequences:** Fewer emails in DACH, slower sends by hand. Not legal advice; the list is config.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (live check of 2026-11-16)

## ADR-130: No draft without a fresh Clay check that the contact is current
**Status:** Accepted
**Context:** YC still listed Pedro Trujillano as a Trackingplan founder after he left in April 2025. A contact was found once and never re-checked.
**Decision:** No draft without a Clay check from the last 14 days that lists the contact as current. YC founders are leads; leavers become `left_company`; current leaders Clay finds are added.
**Alternatives:** Trust YC plus a one-time lookup (the Pedro case).
**Trade-offs / consequences:** Up to 3 Clay results per account. When the leader list is full (3), a missing contact is unknown and the account waits a run.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs, contact freshness rules); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (investigation of 2026-11-16)

## ADR-131: A Clay Free plan budget
**Status:** Accepted
**Context:** Clay's Public API is open on the Free plan, but it returns at most 100 results per rolling 30 days (HTTP 402 when exceeded), and one account check costs up to 5 results.
**Decision:** Only pairs about to be drafted are checked: 4 accounts per run, a 30-day cache, 90 of the 100 results per rolling 30 days, stop on HTTP 402. Unverified pairs are skipped.
**Alternatives:** A Clay trial or a paid plan; another people-data API (Apollo was not tested here).
**Trade-offs / consequences:** About 18 verified accounts a month, so fewer `smb_direct` drafts. If Phase 1 shows Clay connector searches do not count toward the 100, a Cowork review-prep check covers overflow.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (investigation of 2026-11-16, section 3.4)

## ADR-132: Clay headcount is stored and flagged, not used by the size gate
**Status:** Accepted
**Context:** Clay's headcount disagreed with the engine's on all 5 tested accounts, with Alguna the outlier (83 vs 10).
**Decision:** Clay headcount is stored next to the engine's. A gap over 3x is flagged, and the size gate does not use it yet.
**Alternatives:** Replace YC headcount with Clay's now.
**Trade-offs / consequences:** Alguna shows the risk: a LinkedIn page can count people who only list the company.
**Source:** Sprints/Sprint 16 - Draft Accuracy Fixes Guide (Part 2).md (ADRs and trade-offs); Sprints/Sprint 16 - Draft Accuracy Fixes Guide.md (investigation of 2026-11-16)

## ADR-133: The Claude lead digest is a source of the engine, with one write path
**Status:** Accepted
**Context:** The scheduled task wrote to Notion, outside the engine. It skipped Neon dedupe, the console, and the HubSpot sync.
**Decision:** The agent writes only through `gtm_ingest_agent_lead(jsonb)`, which gates, dedupes, validates and inserts into `accounts`, `contacts`, `outreach_queue` (or `gig_posts`) and logs every call to `agent_ingest_log`. A read-only `gtm_agent_check()` runs before any enrichment.
**Alternatives:** Keep Notion (two queues, no dedupe); a separate console tab (fixes the review place only); an n8n webhook (n8n runs on the laptop, not 24/7).
**Trade-offs / consequences:** The Neon connector has owner rights, so "only call these two functions" is a prompt rule, not a database permission. The function and the log make any deviation visible, and a restricted role is not possible through this connector today.
**Source:** Sprints/Sprint 17 - Claude Digest into the Console Guide.md (section 12); db/s17_agent_ingest.sql

## ADR-134: Agent-owned rows live in Neon only
**Status:** Accepted
**Context:** Accounts and contacts are mirrored from Google Sheets; the push path runs Sheets Update Row by key.
**Decision:** Rows with `source = 'claude_digest'` are Neon-owned. `gtm_sync_push_rows()` and `v_sync_health` skip them. IDs use the engine's format, so if the engine later sources the same domain, the Sheet row takes over the account and the existing agent draft still blocks a second draft.
**Trade-offs / consequences:** The engine's own dedupe ledger (`seen_accounts`, an n8n Data Table) does not see agent domains, so the engine could still screen and enrich one. `v_agent_domains` exists for a later engine read if that ever costs credits.
**Source:** Sprints/Sprint 17 - Claude Digest into the Console Guide.md (section 12); db/s17_agent_ingest.sql

## ADR-135: Deterministic gates in the database, after the LLM
**Status:** Accepted
**Context:** The agent is an LLM; its arithmetic and formatting are not guaranteed.
**Decision:** The database recomputes the score from five capped parts, enforces score >= 55, <= 200 people, a real domain and a named contact, and dedupes on domain, LinkedIn and email. Style problems (dashes, placeholders, lengths) park the draft as `needs_redraft` instead of dropping the lead. Scores are stored next to the engine's but come from a different rubric, so the console marks the source (a "Claude" chip and a Source filter on the queue).
**Trade-offs / consequences:** Agent and engine scores are not directly comparable. Review both for two weeks before ranking them together.
**Source:** Sprints/Sprint 17 - Claude Digest into the Console Guide.md (section 12); db/s17_agent_ingest.sql

## ADR-136: No automated reads of forums, LinkedIn or Reddit by the agent
**Status:** Accepted
**Context:** ADR-119 found that the n8n and Make forum terms forbid automated access, and LinkedIn and Reddit have not passed the ADR-119 check.
**Decision:** The agent uses search-result snippets for these sites and never opens their pages. Forum gigs keep arriving through the engine's Gmail lane. HN (Algolia API) and yc-oss stay allowed.
**Trade-offs / consequences:** Fewer gig leads from LinkedIn and Reddit, and less context per lead from those places.
**Source:** Sprints/Sprint 17 - Claude Digest into the Console Guide.md (section 12)

## ADR-137: A pipeline-build lane with a sample-list offer
**Status:** Accepted
**Context:** The engine's YC lane pitches generic lead-routing automation (94 drafts, 10 approved). The agent's hiring lane finds few targets and some are jobs, not clients.
**Decision:** Lane A targets B2B startups with a product and no outbound engine, and every first message carries 3 to 5 real accounts that fit the prospect's buyer, with a dated trigger each. `lead_track` stays `smb_direct`; the lane is the angle `sample_list` plus `source_meta.lane`.
**Alternatives:** A new `lead_track` value (HubSpot would accept it, its property is single-line text, but the engine reads `lead_track` back through `n8n_outreach_queue_sheet` and per-track config, so a new value is a risk); changing the engine's angle library first (n8n Code work; do it later if lane A wins).
**Trade-offs / consequences:** More agent work and Tavily calls per lead, so fewer leads per run.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (section 12); db/s18_pipeline_lane.sql

## ADR-138: Lane A gates in the database
**Status:** Accepted
**Context:** A lane A pitch only works when the prospect has a budget, no sales team, a buyer that can be found and real sample rows. The agent is an LLM, so these rules belong in the database (ADR-135).
**Decision:** `buyer_pool >= 20`, a round in the last 12 months or a revenue signal, fewer than 3 sales people, and at least 3 valid sample rows (dated within 120 days, with a source URL).
**Trade-offs / consequences:** `buyer_pool` and `gtm_people` are numbers the agent reads from Clay search; the database cannot verify them. They are stored in `source_meta` for audit, and the Phase B hand test checked them by hand.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (section 12); db/s18_pipeline_lane.sql

## ADR-139: The engine's product-overlap gate also runs on agent leads
**Status:** Accepted
**Context:** Evaboot sells lead export and email finding, and the agent pitched it lead lists: the agent path lacked the engine's overlap gate (ADR-106).
**Decision:** The Sprint 14 categories (ADR-106) are ported to `gtm_overlap_category()` and applied to lanes A and B on company name, homepage tagline, what they sell and industry. The enrichment rule adds email finders, lead lists and Sales Navigator tools.
**Trade-offs / consequences:** Same misses as the engine (vertical "workflow automation" tools get rejected), and the result depends on the agent copying the tagline verbatim.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (sections 2 and 12); db/s18_pipeline_lane.sql

## ADR-140: Sample rows are company-level and rendered by the database
**Status:** Superseded in part by ADR-144 (an optional buyer name is now allowed; the rest stands)
**Context:** The lane A offer is proof: real accounts that fit the prospect's buyer, in a cold email to a stranger.
**Decision:** Each row is company, domain, trigger, date, buyer title and source URL. No names or emails of people at the sample companies. The database formats the list (5 rows by email, 3 on LinkedIn) and appends the signature.
**Trade-offs / consequences:** Less striking than named contacts, but no third-party personal data in a cold email to a stranger, and the format is identical across leads. Superseded in part by ADR-144: a row may now carry the buyer's name when the trigger article names that person. Emails, phones and LinkedIn links stay out.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (section 12); db/s18_pipeline_lane.sql

## ADR-141: Jobs are routed, not pitched
**Status:** Accepted
**Context:** Evaboot's HN post (item 50341833) was a job Mohamed could apply to, and the agent had no "job" outcome, so it pitched it.
**Decision:** A full-time or part-time role he could get (remote or relocation, about 2 years or less, matching skills) becomes `job_opening`: logged, deduped by URL, listed in `v_agent_job_openings`, never drafted.
**Trade-offs / consequences:** No interim-contract pitch to those companies. Lane B still pitches interim builds when the role is not one he could take.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (sections 2 and 12); db/s18_pipeline_lane.sql

## ADR-142: Attribution and fresh-funding validators
**Status:** Accepted
**Context:** In the review of 2026-11-18, 2 of 3 agent drafts credited an HN post to the wrong co-founder (Evaboot, Perry), and Perry's $2.2M seed, announced that day, was not used.
**Decision:** "Your post" phrasing is allowed only when `signal_author` is the contact; a round dated within 30 days must be mentioned. Both park the draft in Re-draft.
**Trade-offs / consequences:** Regex rules miss some phrasings and can flag harmless ones; a false flag costs one edit.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (sections 2 and 12); db/s18_pipeline_lane.sql

## ADR-143: Lane A need score counts sales people, not "no sales hire"
**Status:** Accepted
**Context:** In the hand test the original rule ("round in the last 60 days and no sales hire 30") failed all three startups, including a 9-day-old $25M seed with two commercial people. The database gate already rejects 3 or more sales people.
**Decision:** Round in the last 60 days and `gtm_people` 2 or fewer: 30. New tier: round 61 to 180 days ago and `gtm_people` 2 or fewer: 22. Prompt-only change; the database still recomputes from the parts and rejects under 55.
**Trade-offs / consequences:** Startups with one or two fresh commercial hires now pass; those hires may already own pipeline. The sample list is still the test: a lead without 3 verified rows never reaches the console.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (sections 7 and 12)

## ADR-144: Sample rows may name the buyer when the trigger article does
**Status:** Accepted (2026-11-22)
**Context:** A manual review of 10 agent leads on 2026-11-22 found sample buyer titles the agent had invented (a finance title at a logistics group that no source showed, an assumed CFO, an assumed COO). Title-only rows also undersell the offer, which promises "the buyer found". The corrected drafts named people from the trigger articles (for example a regional managing director named in a logistics company's press release), which read as stronger proof.
**Decision:** Each sample row may carry an optional `buyer_name`. The agent fills it only when the `trigger_url` article itself names that person in `buyer_title`, and that person's function is the one the startup sells to; it never looks a name up elsewhere, never uses a page older than the trigger, and never enriches the person. `gtm_ingest_agent_lead` keeps the name only if it is 3 to 80 characters with at least two words and no digits, @, slashes, colons or brackets, then renders "Contact: Name, Title"; otherwise it renders "Buyer: Title" as before. `buyer_title` must also be a title a source shows; with no source the agent writes a plain function ("Finance lead"). Emails, phone numbers and LinkedIn links of people at sample companies stay out.
**Trade-offs / consequences:** Names from public press releases about a business role are low-risk, but they can go stale or point at the wrong function (a law firm's managing partner named in one article is a corporate M&A lawyer, not the practice the startup sells to); the same-article rule and the function rule limit both. The format is no longer identical across rows. The database check only catches malformed names, not wrong ones; the prompt's self-check and HITL review do that.
**Source:** Draft review of 2026-11-22 (Claude chat); live `gtm_ingest_agent_lead` in Neon (project delicate-king-10844221); GTM lead digest prompt (scheduled task, updated 2026-11-22)

## ADR-145: Lane E routes a job only after a seniority gate and an open-posting check
**Status:** Accepted (2026-11-22)
**Context:** The first two routed jobs (2026-11-19) were both closed to applications, and one of them was senior. The prompt only said "about 2 years of experience or less" and never opened the posting; `posted_at` was the agent's text.
**Decision:** E1 skips senior titles, team-lead roles and 3+ years required. E2 opens the posting once (never LinkedIn) and routes it only if it accepts applications and shows a posted date 21 days old or less, copied into `posted_at`. Skipped jobs are listed in the run summary, not logged. Prompt-only change; no migration.
**Alternatives:** An `agent_job_decisions` table and a dismiss button on the "Jobs to apply to" card. Deferred: with 2 jobs so far it is not worth a migration; revisit if dead jobs still reach the card.
**Trade-offs / consequences:** LinkedIn-only postings and pages without a visible date are now skipped, so some real openings are lost. A stricter 3-year cutoff also drops "2 to 3 years" stretch roles. Fewer, live jobs beat a card of dead links.
**Source:** Sprints/Sprint 18 - Pipeline Lane and Agent Fixes Guide.md (section 9 case 27, section 12, where it is labelled ADR-144); GTM lead digest prompt v4 (scheduled task, 2026-11-22)

## ADR-146: The source bake-off runs in Lab workflows and `bk_` tables; the engine is untouched
**Status:** Accepted (2026-12-01)
**Context:** Sprint 19 compares Tapline and Apify as data sources. The engine is a 93-node manual workflow with live Sheets, Neon and HubSpot syncs, so test rows inside it would pollute `accounts` and `ops`.
**Decision:** Three workflows in the n8n folder "5 Lab" (`BK Tapline Call`, `BK Apify Run`, `GTM Source Bake-off`), never published, and `bk_` tables in Neon (`db/s19_source_bakeoff.sql`). The only bridge into the engine is a promotion through `seed_accounts` with `source = bakeoff_s19`.
**Alternatives:** New source nodes inside the engine; a Node script in the repo (faster to change, but not the n8n stack); Claude calling the two vendor connectors directly (no repeatable timing or cost ledger).
**Trade-offs / consequences:** Three more workflows to maintain, and a winning source still needs wiring into the engine later.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13)

## ADR-147: One logging path per provider
**Status:** Accepted (2026-12-01)
**Context:** A fair cost comparison needs every request counted the same way.
**Decision:** Every Tapline request and every Apify run goes through its sub-workflow, which checks the budget (`bk_guard`), writes `bk_calls` and stores the raw items. Same idea as the agent's single write path (ADR-133).
**Trade-offs / consequences:** The Execute Workflow overhead adds to the measured latency of both providers equally, so latency is compared inside the lab only, never against vendor claims.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13)

## ADR-148: Hard caps and reconciliation against the vendor meters
**Status:** Accepted (2026-12-01)
**Context:** Apify ran on the $5 free plan, shared with the job-search actors; Tapline credits were prepaid.
**Decision:** Caps of $3.00 for Apify and 2,500 credits for Tapline, `maxTotalChargeUsd` on every Apify start. Balances are read before and after each run and must match the ledger; spend between runs (the scheduled Claude digest) is recorded as outside spend, and only an in-run mismatch fails a run.
**Trade-offs / consequences:** L4 people search was sized small (25 accounts) and round 2 covered L1 only. Final spend: Apify $2.6471, Tapline 1,344 credits. Tapline matched its meter exactly in 7 of 8 main runs; the L4 run shows 17 credits more on the meter than in the ledger, unexplained.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13); Sprints/Sprint 19 - Bake-off Report.md (section 9)

## ADR-149: Fairness protocol, pre-registered weights, and the rule changes made after the runs
**Status:** Accepted (2026-12-01), amended 2026-12-04 to 2026-12-15
**Context:** A vendor comparison is only credible if the inputs, scoring and decision rules are fixed before the results are seen, and if every later change is written down.
**Decision:** Frozen queries, same window and depth, alternating order, identical enrichment inputs, one normalizer, blind labels, and weights and decision rules fixed before the first run (plan section 9). Changes after that point, each written before anyone read a label-based score:
- L3 and L4 query templates and the L5 rule for masked titles were set after the pilots and frozen before round 1.
- Link shorteners no longer count as company domains, and L1 labels became 30 per rich arm (round 1 freeze).
- L1 round 2 ran about 8 days after round 1, at depth 20 so Tapline's 10-job pages could not return more jobs than Apify.
- The company page industry decides the L1 pre-gate for every arm. Apify's job industry was often a recruiter's client. This change favors Tapline, whose page data it uses, so the report shows both versions; the winner is the same under both.
- The blind label queue hides vendor fingerprints (`bk_neutral_url`, `bk_neutral_text`) and shows no description for L3.
- Labels: Claude's blind labels with a verdict count (`bk_label_counts`). A person's label replaces Claude's, and labels Claude saves are never recorded as a person's.
**Alternatives:** Tuning that would help one vendor (for example Apify's city split) was left out on purpose.
**Trade-offs / consequences:** Labels are Claude's (two blind passes, accepted by the owner without an item-by-item check, 1 confirmed by him), and L3 is only partly blind because LinkedIn post links are recognizable. The report discloses both.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13, ADR-149 notes)

## ADR-150: Cost is compared at list price, with a pay-as-you-go sensitivity
**Status:** Accepted (2026-12-01)
**Context:** Tapline credits are prepaid and renew monthly; Apify spend is actual USD on the free tier.
**Decision:** Tapline credits valued at $0.39 per 1,000 (Starter) in the scorecard, with $1.80 per 1,000 (pay as you go) reported next to it. Apify at its own usage figure. Free-tier Apify prices are higher than paid tiers and the report says so.
**Trade-offs / consequences:** The cheaper answer depends on the plan: in L1 Tapline is about 4x cheaper per job at list price and about 13% dearer at pay as you go.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13)

## ADR-151: Person data in the bake-off is minimal and purged
**Status:** Accepted (2026-12-01), purge done 2026-12-15
**Context:** L4 and L5 look up people at accounts already in the CRM.
**Decision:** `bk_items` keeps only name, title, employer, profile slug and match flags. Raw person payloads are deleted by `bk_purge_person_raw()` at close-out. No `bk_` data in the repo.
**Trade-offs / consequences:** No re-analysis of raw person data after the sprint.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13)

## ADR-152: Logged-out LinkedIn data through third-party APIs, read-only and time-boxed
**Status:** Accepted (2026-12-01)
**Context:** The Sprint 7 contact finder avoided LinkedIn scrapers because of LinkedIn's terms; job search lanes already read LinkedIn's public guest job search.
**Decision:** Allowed for this evaluation only: no login, no cookies, read-only, public pages. Production use needs its own ADR per data type (jobs and company pages are lower risk than people).
**Trade-offs / consequences:** Vendor or platform changes can break a lane without notice, and some clients will not accept LinkedIn-derived data. The report shows the non-LinkedIn arms (news) separately.
**Source:** Sprints/Sprint 19 - Tapline vs Apify Bake-off Plan.md (section 13)

## ADR-153: Lane winners of the source bake-off, and no new engine source yet
**Status:** Accepted (2026-12-15)
**Context:** Sprint 19 scored both providers in five lanes and promoted the top 30 companies of the hiring-signal lane into the engine. Rule 9.3.4 of the plan requires at least 5 of those 30 to become accounts at 65 or more before a lane goes to production.
**Decision:** Lane winners:
- L1 hiring signals: Tapline (98.0 vs 77.1 rich, 92.7 vs 44.2 cheap). Same accuracy, about 4x cheaper per useful company at list price.
- L2 company facts: Tapline (96.4 vs 81.1). Same accuracy, about 10x cheaper.
- L3 triggers: Tapline LinkedIn company posts (95.2). Both news searches were under the 70% precision floor.
- L4 decision maker: Apify (91.3 vs 62.5). Hit@3 0.80 vs 0.48.
- L5 contact check: Apify (100 vs 50.7). Logged-out Tapline profiles carry no title.

The promotion wrote 4 of 30 companies as accounts, all at 61 and none at 65 or more. 22 were rejected by the engine's industry include list and 4 by its keyword list. So no new company source is wired in Sprint 20; the Claude digest stays the main lane. Candidates for later, each needing its own ADR under ADR-152: Tapline company data and posts for enrichment of existing accounts, and Apify people search and profile checks for contacts. The Lab workflows stay unpublished for re-tests.
**Alternatives:** Wire the L1 winner anyway (rejected: it fails the pre-registered gate); widen the engine's industry and keyword match first and rerun the promotion (possible later, but it changes the ICP, not the vendor).
**Trade-offs / consequences:** L1 overlap between the providers was 0.94, so the job lane is a price choice, not a coverage choice. Samples are small (20 to 30 labels per arm) and the labels are Claude's. The cost edge holds only on a Tapline plan.
**Source:** Sprints/Sprint 19 - Bake-off Report.md; Neon views `v_bk_scorecard`, `v_bk_quality`, `v_bk_downstream` (2026-12-15)

---

## Notes

- ADR-PGT-018 is cited in Sprint 5 People - Guide.md (config-screen checks for the Clay email waterfall column), but no doc defines it, so it is not listed here.
- Nothing in the source docs uses numbers 007 to 012, 018 to 020 or 027 to 032. To avoid confusion, renumbered ADRs start at 050 instead of filling those gaps.
- The ADR summaries in Roadmap.md, claude/Project Explainer for NotebookLM.md and Project_Review_and_Fixes_Guide.md were merged into the original ADRs where the decision is the same. Only their new decisions got new numbers (ADR-053 to ADR-056).
