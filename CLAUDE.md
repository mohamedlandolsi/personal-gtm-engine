# Personal GTM Engine: rules for Claude Code

## n8n access
- n8n is the source of truth. Edit workflows ONLY through the n8n MCP tools. Never edit files in workflows/ to change behavior; those are sanitized snapshots.
- Workflow IDs (n8n folders in brackets):
  - Personal GTM Engine: AlDFQcPA9KyItHZq [1 Core]
  - GTM Contact Finder: XZNsJ8Wnhc1CNxPc [1 Core]
  - GTM Run: VMZbk71OhCT74WbR [1 Core, manual run chain: Gig Finder, Neon Sync, Engine, Contact Finder, Engine, Neon Sync]
  - GTM Gig Finder: rQ8R3zlIpw6U1bcD [1 Core, Sprint 15 gig lane, called by GTM Run; every 3 h once published]
  - GTM Clay Bridge: Sz28KXKeEgtT5ZwI [2 Clay]
  - Clay Email Queue: 3A4LdccBizsXcJIW [2 Clay]
  - Clay Email Import: 7IwxEV0Pn4QC5koj [2 Clay]
  - Clay Meter: znGHQwl0706dI2ES [2 Clay]
  - GTM Neon Sync: oVuFHj1w20pt9uie [3 Ops, published, every 15 min]
  - GTM Engine: Error Alerts: CEc6gDLm2WD7mgXl [3 Ops, published, error workflow]
  - GTM HubSpot Sync: ehIqpZl7XjfgBrCI [4 CRM, published, every 30 min]
  - HubSpot Upsert Record: I4etZGppBTYQqeJp [4 CRM, published, sub-workflow]
  - BK Tapline Call: ktnKy7at8KajYij8 [5 Lab, Sprint 19 bake-off sub-workflow, never published]
  - BK Apify Run: fgl3bRZIvlfqSdRE [5 Lab, Sprint 19 bake-off sub-workflow, never published]
  - GTM Source Bake-off: hwgNCxvSN356wiVp [5 Lab, Sprint 19 runner, manual only; the user starts every run. In test_workflow, disable or pin Call Tapline / Call Apify / Call Tapline FU first: Execute Sub-workflow nodes are not auto-pinned and would spend credits]

## Edit protocol (always, in this order)
1. get_workflow_details on the target workflow right before editing. Never rely on an earlier read; the user edits in the UI too.
2. Explain the planned change as a short list (node, field, old, new) and wait for "go".
3. Build the change, run validate_workflow, fix until valid.
4. Apply with update_workflow using the smallest operations possible (setNodeParameter / updateNodeParameters). Never recreate a workflow that already exists.
5. Report what changed, then stop. Do not publish.

## Hard rules
- NEVER call publish_workflow or unpublish_workflow. The user publishes in the UI.
- NEVER use renameNode on existing nodes. Code nodes reference other nodes by exact name ($('Node Name')).
- NEVER call execute_workflow in production mode. Prefer test_workflow (pins Sheets/HTTP/credentialed nodes). Ask before any manual-mode run, because it writes to the real Google Sheet and Neon.
- Never touch credentials except via setNodeCredential with an ID from list_credentials, and only when asked.
- Deterministic gates before LLM calls; free tiers only; no em dashes in any text you write into nodes.
- Before using a node type, call search_nodes / get_node_types. Do not guess parameter names or typeVersions.

## Lab runner exception (Sprint 19)
- Claude Code may run "GTM Source Bake-off" (hwgNCxvSN356wiVp) with execute_workflow, executionMode "manual",
  only after I reply "go <lane> <kind>" for that run (e.g. "go L2 pilot"). One approval = one run.
- Before each run: set Run Settings with setNodeParameter (lane, kind, round, depth, input_limit, followup_cap,
  top_k, run_suffix), re-read the node, show me the values, v_bk_budget and the current Tapline balance. Then wait
  for my "go".
- Tapline or Apify use between runs (e.g. the scheduled Claude digest) is not a blocker: Finish Run records it in
  summary.outside_spend_since_last (this run's opening balance against the last run's closing balance). Only an
  in-run reconciliation mismatch fails a run.
- Never start a run between 01:30 and 03:00 Tunis time on Mon, Wed or Fri (digest window), even after a "go".
- Preflight drift check, before every run: the live node bodies of the runner, BK Tapline Call and BK Apify Run
  must match scripts/s19/nodes/ byte for byte. Save each get_workflow_details result to a file and run
  `node scripts/s19/verify_nodes.mjs <files>`; any DRIFT (or a disabled node) stops the run. scripts/s19/nodes/ is
  the source of truth: change a node there first, test it, then push it to n8n and re-verify.
- After each run: poll get_workflow_execution until it finishes, then report it the standard way (calls per arm,
  unrounded reconciliation, samples, null fields). Never re-run a failed run without a new "go".
- Never execute any other workflow, never use production mode, never publish. The engine rules above still apply.

## Git
- After an accepted change: export, sanitize, commit (see docs/SETUP.md section 10).

