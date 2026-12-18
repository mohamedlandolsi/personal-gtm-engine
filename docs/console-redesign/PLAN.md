# GTM Console redesign plan

Status: proposed on 2026-12-14. No app code has changed yet.
Mockup: [mockup.html](mockup.html) (made-up data, five views plus `#empty`, `#loading` and `#error`; the Theme button switches dark and light).

Updated the same day after installing the Hallmark skill and running its checker. Section 6 lists what changed.

## 1. Decision: Hallmark Console

Use the **Hallmark Console** theme as the visual system. Keep the current stack: Next.js, Tailwind 4, shadcn/ui on Base UI.

| | Hallmark Console | Astryx |
|---|---|---|
| What it is | A written theme: colors, type, radius, rules | A React component library from Meta |
| Cost to adopt | Change CSS tokens and two fonts, no new packages | Replace every `components/ui` primitive; adds StyleX and its own theme provider |
| Fit | Made for records, audit trails and monitoring, which is what this app shows | General product UI. Default radii of 12 to 16 px, and no compact density setting in the docs I read |
| Maturity | MIT, version 2.0.0. We copy values, so later releases cannot break us | MIT, but still labeled beta (0.7.24) |
| Open risk | Written mainly for web pages, so we use only its app-screen rules | Docs do not mention Cache Components (on in this app), next-themes or shadcn |

Astryx would be the better pick for a new app with many form types. Here it means a rewrite for a look that fits less well.

We copy values and rules into our own files, so the app gets no new package. The Hallmark skill is installed in the user folder only, for its redesign guide and its checker. Its marketing parts (hero, photos, very large headings) are not used.

## 2. What the data says

From the live database on 2026-12-14, counts only.

| Finding | What it means for the design |
|---|---|
| You marked 49 of 51 drafts sent in the last 30 days; Claude marked the other 2 | Sending by hand is your main job here, yet it has no screen of its own |
| 45 of the 59 sent drafts went through LinkedIn | Copying the note and opening the profile should be one tap |
| Claude made 34 of 35 edits and 21 of 24 rejections in 30 days. You made 25 of 54 approvals | Approve and send come first. Edit and Reject stay, but quieter |
| Re-draft was last used on 2026-10-23 | Move it into a More menu |
| Three filter rows (13 links) sit above the queue. On a phone the first draft starts about 420 px down (worked out from the CSS) | One row of steps. The mockup starts at 128 px |
| A typical Claude draft page shows 8 or 9 panels | Show the message and four facts, fold the rest |
| 3 gig posts ever, 1 config save from the console in 30 days | Neither needs a top-level tab |

Two bugs to fix on the way:

- **Accounts shows 200 of 269.** The query stops at 200 and the page then says "200 accounts".
- **The queue's All tab shows 100 of 130** for the same reason.

One gap: replies are stored (`reply_received`), but the console never shows them.

## 3. New structure

Five sections become three. Every current URL keeps working.

| Section | Pages | Replaces |
|---|---|---|
| **Queue** | Review, Send, Done | Queue with 6 tabs, 4 track filters and 3 source filters |
| **Leads** | Accounts, Gigs, Jobs | Accounts, Gigs, and the jobs list now buried under Runs > Engine |
| **System** | Health, Settings, Activity | Runs with 5 tabs, Config, the Account menu and the phone's More sheet |

The top bar also shows one health message: "All running", or the worst current problem, linked to System.

## 4. Screens

### Queue

- **Review** holds pending, edited and needs-re-draft drafts. A draft that needs a re-draft says so and has no Approve button, as today.
- **Send** holds approved drafts that are not sent. The main button depends on the channel:
  - LinkedIn: "Copy note and open LinkedIn"
  - Email: "Copy email", with "Copy address" beside it
  - Gig: "Copy reply and open post"
- **Mark sent** sits next to it. It cannot be undone, so it still asks, but in place ("Yes, mark sent") instead of in a dialog.
- **Done** holds sent and rejected drafts, with a small filter. Replies show here as "Replied".
- Track and source move into one Filter button.
- A row has two lines: company and score, then person and age. A chip appears only when something is unusual.
- The message comes first. Beside it on a wide screen, or below it on a phone:
  - Always shown: why now (with date and source), why them, check first (red flags), contact.
  - Also shown when present: sample accounts, because you check those at the source before approving, and the reason for a rejection or re-draft.
  - Folded: score breakdown, all other details, follow-ups.
- Approve, Edit and Reject stay visible at the bottom on every screen size. Keys A, E, R, J and K stay.

### Leads

- The accounts table goes from 10 columns to 5: company, score, stage, drafts, added.
- **Stage** replaces status, enrichment, Clay, contact search and block reason with one phrase: Waiting for enrichment, Enrichment failed, Finding a contact, No contact found, Ready to draft, Draft to review, To send, Sent, Waiting for a new trigger, Company rejected, Vetoed.
- The page shows the true total and gets next and previous links.
- The account page shows score, why, contacts and drafts. The 21-field Details panel folds.
- On Gigs, "Add a post" becomes a button that opens the form.

### System

- **Health:** one panel with four cells (Engine, Claude digest, Neon sync, HubSpot sync), each with its result and last run time. Below it, one run list for all sources. Open a row for its full numbers.
- **Settings:** switches and daily cap first, then versions. The JSON editor moves under "Advanced". Theme and Sign out live here.
- **Activity:** one trail of who did what, with you in amber and machines in blue.
- **Source bake-off** (Sprint 19, `/lab/bakeoff`) keeps its own URL, linked from Health, as it is linked from Runs now. It gets the new look, but its three tabs stay separate requests with no preloading, so the blind labels stay blind.

### Loading, empty and error

Every list gets all four states. Today the console has empty messages, but no `loading.tsx` and no `error.tsx`.

| State | What it shows |
|---|---|
| Loading | Still gray bars in the shape of the list. No shimmer |
| Empty | What belongs here, and one link to the next useful place: "Nothing to review", then "Send 2 approved drafts" |
| Error | "The queue did not load", a Try again button and an error code |

In production, Next.js hides the real error text from the page and gives only a code, with the text in the Vercel logs. So a page that fails to load shows the code. Failed actions such as Approve still show the database message word for word, as now.

## 5. Visual rules

Exact values are in the `:root` blocks of the mockup. I calculated contrast for both themes: all text is at least 5:1 on its background, and input borders are at least 3:1.

**Color answers one question: whose move is it?**

| Color | Meaning | Used for |
|---|---|---|
| Amber | You | The main button, drafts waiting for you, your own actions |
| Blue | A machine | Times, run ids, Claude and engine actions |
| Green | It worked | Sent, last run worked |
| Red | It failed, or check this | Errors, red flags, needs a re-draft |
| Gray | Closed | Rejected, superseded, vetoed |

This replaces the seven state colors. The state is always written in words too, so color is never the only signal.

**Type:** Host Grotesk for everything you read, in weights 400 and 500. Atkinson Hyperlegible Mono only for measured values: scores, times, counts, ids, JSON. Names such as Claude are not measurements, so they stay in Host Grotesk. Both fonts are in the installed `next/font`. Newsreader goes; the message is set in Host Grotesk at 17 px. Sizes are 13, 15, 17, 20 and 24 px. On phones, normal text, buttons and inputs go up to 16 px.

**Shape:** panels 10 px, controls 6 px, chips 4 px. One surface divided by 1 px lines, never a card inside a card. No shadows except on menus and dialogs. Gaps and padding follow a 4 px grid.

**Controls:** 36 px high on desktop and 44 px on phones. Each has hover, pressed, focus and disabled styles.

**Phone tables:** rows restack. On Leads, company and score share the first line and the stage gets its own line.

**Theme:** Console is dark by design, and its light version defines only four colors. I derived the rest and made the amber darker so it stays readable. Both themes stay, following the system setting.

## 6. What the Hallmark check changed

I ran the checker on 18 versions of the mockup: nine views, each in dark and light.

| | Before | After |
|---|---|---|
| Must fix | 0 | 0 |
| Should fix | 12 | 0, with 1 type waived: list rows are taller than buttons on purpose |
| Finishing touches | 6 | 0, with 2 types dismissed as false alarms |

"Before" counts the first run, on the main view only.

Looking at the screens found more than the checker did:

- On a phone, the "Draft to review" label ran into the edge of the Leads table.
- Panel headers and rows were a few pixels out of line.
- The Filter button ran off the screen at 320 px.
- The plan had no loading, empty or error states.

**Today's console, for comparison:** 57 must-fix findings in `app` and `components`. 50 are false alarms, because the checker does not recognize a `.dark` block as a place for color tokens. One is the missing Hallmark stamp comment. The other six are real but small: four `transition-all` animations, one letter-spaced menu label and no guard against sideways scroll. Phase 1 clears all of them.

**What the checker cannot do:** it cannot sign in, so it can only read the code of the private pages. Screens are still checked by eye in the signed-in browser.

## 7. Build steps

Each phase is one commit that builds and can ship alone. Per `gtm-console/CLAUDE.md`, each starts with a file list and waits for your "go".

**Before Phase 1:** commit the Sprint 19 bake-off page first. On 2026-12-14 it was still uncommitted in this folder, and it touches `gtm-console/CLAUDE.md` (Phase 1) and `runs/page.tsx` (Phase 4). A clean start keeps each redesign phase easy to read and undo.

### Phase 1: the look (small)

No layout changes, so it is easy to judge and to undo.

- New `app/tokens.css`: every color, font and radius for both themes, in one file.
- `app/globals.css`: the existing shadcn names point at those tokens, and the old state tokens map to the five meanings. shadcn already uses `accent` for its hover gray and `muted` for a quiet background, so the Hallmark amber is named `signal` and its gray text `ink-3`.
- `app/layout.tsx`: the two fonts and the browser bar color. Keep the `robots` line.
- `lib/format.ts`, `components/status-chip.tsx`, `components/segmented-links.tsx`.
- `components/ui/`: `button.tsx`, `badge.tsx`, `switch.tsx`, `tabs.tsx` and `dropdown-menu.tsx`, for the findings in section 6.
- New `gtm-console/DESIGN.md` with section 5 as the standing rules, in the format Hallmark reads first on every later run. Update the UI rules in `gtm-console/CLAUDE.md` to point to it.
- `scripts/s10_extract_console_files.mjs`: its default guide path is out of date (the guide moved to `Sprints/`), so the check fails without `--guide`.

### Phase 2: Queue (large, most of the value)

- `queue/page.tsx`, `queue-workspace.tsx`, `draft-detail.tsx`, `review-actions.tsx`.
- New `components/send-actions.tsx` and `components/queue-filter.tsx`.
- New `app/(console)/error.tsx` for every page, and `app/(console)/queue/loading.tsx`. Phases 3 and 4 add a `loading.tsx` for their own lists.
- Old `?tab=` links map to the new steps.
- "Copy and open" is a real link that copies on click, so phone browsers do not block it as a pop-up.

### Phase 3: Leads (medium)

- `console-nav.tsx` and `(console)/layout.tsx` for the three sections.
- `accounts/page.tsx`, `accounts/[id]/page.tsx`, `gigs/page.tsx`, `add-gig-form.tsx`.
- New `app/(console)/jobs/page.tsx`, reading `v_agent_job_openings`.
- New `accountStage()` in `lib/format.ts`.

### Phase 4: System (medium)

- `runs/page.tsx`, `config/page.tsx`, `config-workspace.tsx`, `config-editor.tsx`.
- New `components/health.tsx`, which replaces `sync-health.tsx`. `account-menu.tsx` goes.
- New `app/(console)/activity/page.tsx`.

### Phase 5: final check (small)

- Full pass over every screen, then new README screenshots with prospect names blurred, as now.

### Checks for every phase

- `npm run build`, `npm run lint` and the guarded-file check pass.
- The Hallmark checker reports no must-fix findings on the changed files.
- Every link, form, field and action from the old screen still exists, or the commit says why it went.
- 320, 390, 768, 1280 and 1440 px, in dark and light, with no sideways scroll.
- One full keyboard pass with visible focus.
- The writes still work: approve, edit, reject and mark sent. These change real data, so you pick the test draft.

No phase needs a database change, a new package or an edit to a guarded file.

## 8. Your calls

| Question | My recommendation |
|---|---|
| Replace the seven state colors with the five meanings? This changes a rule in `gtm-console/CLAUDE.md` | Yes. It is the core of the Console theme |
| Drop the serif font for messages? | Yes. Recipients do not see a serif either |
| Restyle the login page? It is a guarded file, and its black button nearly disappears on the dark background | Yes, as a separate small change to the file and the Sprint 10 guide |
| Update the `gtm-console-ui` skill? It still describes the old look and would pull later sessions back to it | Yes, after phase 1. I can write the new text; you upload it |

## 9. Not included

- **Logging follow-ups and replies from the console.** Claude logged 29 touches and 1 reply in the last 30 days, and the console has no button for either. It needs a new database function, so it should be its own piece of work.
- Any change to n8n, the database or the engine.

## Sources

- Hallmark: [site](https://www.usehallmark.com/), [Console sample](https://www.usehallmark.com/themes/console/), [repo](https://github.com/Nutlope/hallmark) (`references/themes/console.md`, `flow.md`, `gates.md`, `redesign.md`, `export-formats.md`), version 2.0.0, commit `04977e1`
- Astryx: [site and docs](https://astryx.atmeta.com/), [repo](https://github.com/meta/astryx)
