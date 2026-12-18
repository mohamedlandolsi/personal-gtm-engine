# Design: GTM Console

The locked system. Every Hallmark run reads this first and every screen shares it. Change it on purpose; the file is the rule.
Background and the reasons: [docs/console-redesign/PLAN.md](../docs/console-redesign/PLAN.md).

## System
- Genre: modern-minimal
- Shape: app screen (a private ops console, one user, often on a phone)
- Theme: Hallmark Console (by request), graphite in dark, paper in light, following the system setting
- Posture: restrained. The amber marks the one main action, the current selection and work waiting on you, nothing else

## Tokens
`app/tokens.css` is the source of truth. `app/globals.css` points the shadcn names at it, so components keep using
`bg-card`, `text-muted-foreground`, `border` and so on. New code may also use `signal`, `cool`, `ok`, `bad` and their `-soft` tints.

| Token | Role |
|---|---|
| `paper`, `paper-2`, `paper-3` | page, panels, inputs and code (the deepest step) |
| `ink`, `ink-2`, `ink-muted` | text, lede, labels and secondary text |
| `rule`, `rule-2`, `field` | hairlines, a stronger hairline, input edges (3:1) |
| `signal` + `signal-ink`, `signal-soft` | amber: you |
| `cool`, `cool-soft` | blue: a machine (times, ids, Claude and engine actions) |
| `ok`, `ok-soft` / `bad`, `bad-soft` | it worked / it failed or check this |

**Colour answers one question: whose move is it?** Draft states: pending, edited and approved (not sent) are amber;
sent is green; needs re-draft is red; rejected and superseded are grey, superseded struck through. The chip always
names the state, so colour is never the only signal. Never use these colours for decoration.

## Type
- Host Grotesk 400 and 500 for everything a person reads, outreach copy included. Never 600 or bolder.
- Atkinson Hyperlegible Mono (`font-mono`) only for what was measured: scores, times, counts, ids, JSON. Never on a
  label, a heading, a name or a button.
- Sizes 13, 15, 17, 20 and 24 px. The message is 17 px at line-height 1.6, at most 64ch wide.
- Sentence case, no tracked capitals, no eyebrow above a heading, no em dashes.

## Shape
- Panels 10 px (`rounded-lg`), controls 6 px (`rounded-md`), chips 4 px (`rounded-sm`).
- One surface divided by 1 px hairlines, never a card inside a card. No shadows except menus and dialogs.
- Gaps and padding on a 4 px grid.

## Controls
- Primary: amber fill with `signal-ink` text, 6 px. One per screen.
- Secondary: 1 px `rule-2` outline on `card`, same radius and height. Quiet: text only.
- 36 px high on desktop, 44 px on phones. Every control has hover, pressed, focus (2 px amber outline) and disabled
  (55% opacity, not-allowed cursor, the native attribute).

## States
Every list has loading (still grey bars in its shape), empty (what belongs here and one link onward), error (what
broke, Try again, the error code) and full. Failed actions show the database message word for word in a toast.

## Motion
- Character: still. Colour and border changes over about 120 ms; no reveals, no hover lift, no animation of size.
  Under reduced motion everything ends at once.

## Checks
`node ~/.claude/skills/hallmark/scripts/sloplint.mjs app components --genre modern-minimal --scope app` reports no FAIL.
Screens are checked by eye at 320, 390, 768, 1280 and 1440 px, dark and light, because the checker cannot sign in.

## Exports
`app/tokens.css` and the shadcn mapping in `app/globals.css`.
