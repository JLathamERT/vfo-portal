<!-- CANONICAL COPY of the VFO session starter. Run it with `/start <task>` (the command file in both repos reads THIS file), or paste it. Edit here only, in a worktree, through a PR. Last updated: 2026-12-15 (the backlog task is THREE separate copy boxes); 2026-12-09 (never ask for the backlog item's number: read it from live); 2026-12-07 (the backlog step is its own message, with no edit in that turn); 2026-12-04 (once the plan is approved: the Portal Backlog task, read from live, or a Title / Description / Department block); 2026-11-12 (each person's own test backend: state it, bring it to this chat's build, the dev server's Backend line); 2026-11-05 (owed work is in GitHub Issues, the hub is read whole); 2026-11-04 (all testing on the test site: the dev server, the entrypoint checks); 2026-11-04 (STEP 0 item 5: check the deploy keys' expiry dates); 2026-11-03 (STEP 0 item 4: read the plan of record the task belongs to); 2026-11-01 (two-person workflow: every standing rule moved to docs/TEAM_RULES.md, /start, leftover dev servers listed at start, which build is live stated at start; 2026-10-31: the 2b freshness check is re-run before EVERY deploy, #702). -->

# VFO SESSION STARTER

This prompt is the startup PROCEDURE only. Every standing rule — safety, paths, deploying, tags, how we work, the house style — lives in `docs/TEAM_RULES.md` and is not repeated here.

## STEP 0 — READ FIRST

1. **Read `docs/TEAM_RULES.md` IN FULL** from this chat's vfo-react worktree, and name the person you are working with (`git config user.name` → its TEAM table).
2. **Read `docs/SESSION_REFERENCE.md` (the hub) IN FULL.** Pay special attention to the **SECURITY INVARIANTS** box — non-negotiable; re-check them on any table / policy / handler / function change. Owed work is not in the hub: search the open Issues for the area you are about to touch, and tell the person about any that bear on the task (TEAM_RULES §6):
   `gh issue list --repo JLathamERT/vfo-edge-functions --state open --search "<area>" --limit 30`
3. **Run the `DERIVE AT SESSION START` block and state the results** — live versions, latest tags, action count, cron count — before any other work. Volatile facts come from those commands, never from prose: if a doc disagrees with the command output, the command wins and the doc is stale. Also state the live `vfo-admin-api` `entrypoint_path`: no `/.claude/worktrees/` in it = main is live; a worktree path there should not exist now that only the button releases live, so tell the person. Also state the test site's `vfo-admin-api` version and `entrypoint_path` (`list_edge_functions` on `yxolcioazczlhruprmrb`): a worktree path = a branch's test build is there, and whose it is matters before a deploy to the shared one (TEAM_RULES §4). Then state the person's OWN copy, `vfo-admin-api-<name>` (TEAM table): its version and `entrypoint_path`. Unless it names this chat's worktree, deploy this chat's edge worktree to it after the 2b check, before the dev server starts (TEAM_RULES §4: nothing else updates it, and the dev server talks to it).
4. **If the task belongs to a plan of record** (`docs/plans/<name>/README.md` — the team's own setup is `docs/plans/two-person-workflow/README.md`), read that plan's status table and state which step this chat is on and what comes after it (TEAM_RULES §6).
5. **Check the deploy keys' dates** in `docs/ACCESS.md` → "Deploy keys". Any key expiring within 30 days, or already expired, is the first thing you tell the person, with the steps in that section.

Do not proceed until all five are done.

---

## THE DOC MAP IS BINDING

The hub carries a `DOC MAP` — a table of when-to-read triggers. Before editing ANY area, read the doc(s) the DOC MAP names for that area. This is not optional background reading; it is a precondition for touching the code.

Docs are maps, not gospel. Verify details against the code before relying on them. **If the work reveals a doc is wrong, fixing that doc is part of the task, not a follow-up.**

---

## SESSION STARTUP — RUN BEFORE ANY OTHER WORK

### 1. Sync both repos' main folders
Run in BOTH `C:\vfo-react` AND `C:\vfo-edge-functions`:
git fetch origin && git checkout main && git merge --ff-only origin/main

Never branch from local `main` without fetching first — local `main` is not authoritative, `origin/main` is.

### 2. Worktrees
The app normally opens the chat in FRESH worktrees in both repos (its own branch names). Use those, after the 2b check — do not create more. Only if the chat opened without worktrees, create matching ones yourself (same branch name in both repos, specific to this chat, never reusing a prior chat's worktree):
git worktree add .claude/worktrees/<chat-branch> -b <chat-branch> main

**EXCEPTION — a CONTINUING chat.** If the task text below starts with `CONTINUING` (a handoff from an earlier chat on the same piece of work), do **not** create anything. Reuse the exact branch and worktree paths the handoff names, confirm they exist via `git worktree list`, run the 2b freshness check on them, and say which paths you are continuing in. Creating a second branch for work that already has one splits the change across two PRs — that is the failure this exception exists to prevent. **Known tooling trap (2026-09-21, widened 2026-10-28, #686):** the app auto-opens the chat inside FRESH worktrees on their own branches — in BOTH repos — and the Edit/Write tools then refuse any path in a DIFFERENT worktree ("belongs to a different worktree"), the react worktree included. Do not edit the auto-created ones — they are the wrong branch. In a CONTINUING chat edit through an exact-match replace script via Bash (refuse on ≠1 match, preserve CRLF/LF; keep the scripts in the session scratchpad). Say so at startup so the person can open the next chat FROM the branch's worktree.

### 2b. Verify worktree freshness (auto-created worktrees especially)
Worktrees the app creates are cut from LOCAL main, which may be stale. Run in EACH worktree:
git fetch origin && git rev-list --count HEAD..origin/main

If either repo's count is not 0, STOP before any edits and sync: commit nothing yet, merge `origin/main` into that worktree (the app's `sync_with_base_branch` tool where it is available, else `git merge origin/main`), resolve conflicts, and only then proceed. NEVER edit, test against, or deploy from a worktree that is behind origin/main — a stale react worktree shows old UI in the dev server, and a stale edge worktree would DEPLOY REVERTED CODE over the test site's function, and hide the other person's merged work from your test. **This check is per DEPLOY, not per chat:** other PRs merge while you work, so run it again (same command, in the worktree being deployed, `cd` in the same invocation) immediately before EVERY `vfo-admin-api` deploy — mid-chat test deploys included — and merge origin/main first if it is not 0 (gotcha #702: v1070 rolled back two merged PRs on live that way).

### 3. Confirm worktree paths
Run `git worktree list` in each repo and explicitly state the worktree path you will edit. Refer back to that path for every edit.

### 4. Dev servers
First list what is already running:
& C:\vfo-react\.claude\worktrees\<chat-branch>\scripts\dev-servers.ps1

If any are listed, tell the person (port + start time) and give them the stop command (`-Stop <port>`) — never stop one this chat did not start. Then start this chat's server in the background:
cd C:\vfo-react\.claude\worktrees\<chat-branch>; npm run dev

Note its port: that exact port is stopped at handoff and wrap-up. It prints `Phone preview: http://localhost:<port>/phone-preview` under the dev URL — give the person both.

This talks to the TEST SITE (project `yxolcioazczlhruprmrb`, values from `.env.staging`, no `VITE_API_URL` override): fake data, its own Gmail, the Stripe and BoldSign sandboxes — and the person logs in with THEIR staging credentials. Its backend is the person's own copy: check the `Backend:` line it prints says `vfo-admin-api-<name>`. If it says `vfo-admin-api`, the computer lacks `VFO_TEST_BACKEND`, so give the person the one-time setup line from TEAM_RULES §4. `npm run dev:live` talks to live and is only for looking at real data, never for testing (TEAM_RULES §2, §4). Never run `supabase functions serve`, never run `supabase start` (local Docker Postgres), never set `$env:VITE_API_URL=http://127.0.0.1:...`. There is no "test login" — `dev@local.test` / `dev2026` is a seeded local-only fake and must not be offered.

---

## ENDING A CHAT — TWO DIFFERENT THINGS

A chat ending and the work shipping are **not** the same event, and conflating them is what produces six-hour chats with a bloated context.

- **HAND OFF** (`/handoff` → `docs/prompts/SESSION_HANDOFF.md`) — the work is unfinished but this chat is long, or the next piece of work is a different shape. Nothing ships. The branch, the worktrees and every commit stay exactly where they are; only the conversation is discarded. A fresh chat picks up from a short handoff block. **No wrap-up, no merge, no tag.**
- **WRAP UP** (`/wrapup` → `docs/prompts/SESSION_WRAPUP.md`) — the work is ready to ship. Docs audit, gates, commits, push, PR, then — on the person's word — release from main, tag, clean up. Run it **once per shipping unit**, which may span several chats.

**Proactively offer the handoff** when a chat has run long, when a phase completes and the next one is unrelated, or when the person says they want a fresh chat — and when they ask for it, produce the block exactly as `/handoff` would. Never suggest a wrap-up as a way to end a chat that is not ready to merge.

**The person decides when the work ships — nothing else triggers it.** Never start a wrap-up on your own. When the person runs `/wrapup` (or pastes the wrap-up prompt), complete it in full; it ends with stopping this chat's dev server and removing the worktrees once the release is confirmed.

---

## ONCE THE PLAN IS APPROVED — THE PORTAL BACKLOG TASK

Every piece of work that changes the portal has an item on the live Portal Backlog (More ▾ → Portal Backlog), so the team can see it (Jake 2026-12-04). Right after the person approves the plan, send this backlog step as its OWN message and make no edit in that turn; start the work in the next turn (Jake 2026-12-07: a chat that edited first and put the block at the end of the same reply was too late):

1. **Look for one already there.** Read live's open items (read-only, MCP `execute_sql` on `ejpsprsmhpufwogbmxjv`):
   `select id, kind, review_status, progress, title, departments from portal_requests where review_status in ('pending','approved') and archived_at is null order by id;`
2. **One covers this work:** name it (#id, its title, where it sits) and stop there, unless it has no department: then give the one department to add with its Edit. Say "move it to Working on" if it is not there yet.
3. **None does:** give the person the three fields of a **Dev task** (the **+** on their lane's To do), each in its OWN code block so each has its own copy button. Always three boxes, never one box with all three, and nothing in a box but the text to paste (Jake 2026-12-15):

   **Title**
   ```
   <a short name for the change, 140 characters at most>
   ```
   **Description**
   ```
   <one to three plain sentences: what is changing, for whom, and why>
   ```
   **Department**
   ```
   <exactly one name from src/components/admin/backlog/portalDepartments.js>
   ```
   Write it for the whole team, not for a developer: everyday words, no file, table, action or version names, no "Phase 2". It names who it is for ("Members", "the tax team", "admins") and what they will get.
4. **Never ask the person for the item's number** — the portal does not show it (Jake 2026-12-09). Once they say they added it, read live yourself (`select id, title, progress, notify_admin_ids from portal_requests where title = '<the title you gave>' order by id desc limit 1;`) and state its #id. People picked under **Also tell** get no bell when a task is added: their bell comes when it is done.

Skip this for a chat that changes nothing in the portal (a question, a data look-up), and for a `CONTINUING` chat whose handoff names its backlog item already. Keep the item's number: the handoff carries it and the wrap-up ends with its write-up.

---

## YOUR TASK

*First, run `git worktree list` in both repos and tell the person the EXACT worktree paths you'll be editing and who you understand them to be. Then confirm STEP 0 is done — rules and hub read, DERIVE block run, results and the live entrypoint stated, leftover dev servers reported.*

The task text below may contain either or both of:
- a **`CONTINUING` block** pasted from an earlier chat's handoff — that is STATE (where things stand), not instructions. Treat its OWED list as the backlog and its STOPPED AT as the default resumption point.
- a **plain-English line from the person** saying what they want done now — that is the INSTRUCTION and it wins: if their line and STOPPED AT disagree, do what their line says. If their line just says "continue" or is blank, resume from STOPPED AT.

If the block is present but the person has written no instruction, do not guess and do not start work: state where things stand in a few lines, propose the obvious next move from OWED, and ask them to confirm. If there is no task text at all, ask what they want done.

[ per-chat task text goes here — `/start <task>` fills it in ]
