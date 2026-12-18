# GTM Console: rules for Claude Code

@AGENTS.md

## What this is
Private ops console for the Personal GTM Engine. One user. Next.js 16.4 App Router, Tailwind 4,
Neon Postgres through @neondatabase/serverless (HTTP). Deployed on Vercel Hobby, region fra1.
The schema lives in ../db/schema.sql. Read it before writing any query.

## Data rules (hard)
- Never create, alter or drop tables, views or functions from app code. If a feature needs schema work, stop and give me the SQL.
- Read from: v_review_queue, v_accounts, v_sync_health, ops, digest_ops, sync_ops, config_versions, console_events, contacts, v_crm_status, v_hubspot_runs, v_hubspot_quarantine, v_outreach_blocks, v_gig_posts, gig_ops (Sprint 15), v_agent_ingest_runs (Sprint 17), v_agent_job_openings (Sprint 18), v_bk_label_queue, v_bk_scorecard, v_bk_arm_stats, v_bk_budget (Sprint 19).
- Write ONLY through Server Actions that call gtm_review(), gtm_reject(), gtm_veto_account(), gtm_save_config(), gtm_gig_add(), gtm_gig_status() (Sprint 15, app/(console)/gigs/actions.ts), bk_save_label() (Sprint 19, app/(console)/lab/bakeoff/actions.ts). Never INSERT, UPDATE or DELETE directly.
- gtm_reject() is called from app/(console)/queue/reject-action.ts (Sprint 14). It is a separate file because queue/actions.ts must stay byte-identical to the Sprint 10 guide (scripts/s10_extract_console_files.mjs --check).
- The /lab/bakeoff label queue is blind (Sprint 19): it reads v_bk_label_queue only and sends the browser only what toLabelItem() in lib/bakeoff.ts returns. Never name a provider or an arm in client code or in that tab.
- Only use the sql tagged template from lib/db.ts. Never concatenate SQL strings.
- bigint and count(*) arrive as strings: cast with ::int in SQL. timestamptz arrives as Date: convert to ISO strings before passing to Client Components.
- DB access only in Server Components and Server Actions. Never import lib/db.ts from a "use client" file.

## Auth rules (hard)
- Do not edit lib/auth-token.ts, lib/session.ts, lib/db.ts, proxy.ts, app/login/*, or the existing actions.ts files unless I ask.
- Every page, layout, Server Action and route handler that touches data calls await requireSession() first. proxy.ts is not a security boundary.
- No public API routes, no analytics, no third-party scripts.

## Next.js 16.4 rules
- Cache Components is ON. app/(console)/layout.tsx exports `instant = false`; keep it. Any new page outside (console) that reads cookies, params or searchParams also needs `export const instant = false`.
- Do not add "use cache" to anything that reads prospect data.
- params and searchParams are Promises. Check node_modules/next/dist/docs before using an API you are unsure about.

## UI rules
- Mobile first: every screen must work at 390 px wide. Approvals happen on a phone.
- shadcn/ui + Tailwind, styled by DESIGN.md (Hallmark Console). Read it before any UI change; it wins over the older gtm-console-ui skill. Colours live in app/tokens.css only.
- Status colors say whose move it is: pending, edited and approved amber; sent green; needs re-draft red; rejected gray; superseded gray with strikethrough. The chip always names the state.
- Show database error strings verbatim in a toast (they are written to be readable).
- No em dashes in any UI text.

## Workflow
- Before coding, list the files you will create or change, then wait for "go".
- After every change run `npm run build` and fix all errors before saying done.
- Never print or commit secrets. .env.local stays local.
