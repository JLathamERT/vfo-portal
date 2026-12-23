# Partnership Fast Track (PFT) — end-to-end flow

Built 2026-06-05/06 (branch `claude/objective-hopper-26d8a3`). Backend live **v415**; frontend **not yet deployed**; nothing committed.

## What it is
The Partnership Fast Track program recruits **accountants**. Each accountant is a `clients` row enrolled in
the "Partnership Fast Track" program (program_id=2) under a Testing/real member, shown in the admin under
**Accountants → member → Accountants tab → accountant → "PFT Engagement Process" tab**
(`components/admin/pft/PFTEngagementTrack.jsx`). At the end the accountant is handed off to the separate
**Accountant Onboarding** pipeline.

## Data model
- **Track structure** is DB-driven: `program_client_phases` + `program_client_tasks` with
  `track_type='partnership_fast_track'` (program-level rows shared by all PFT accountants). The component
  renders special UI by matching each task's **exact name**. Per-accountant task status lives in
  `client_progress` (`client_id`, `task_id`, `status`, `completed_date`, `notes`).
- **Per-accountant extras**: NEW table `pft_engagement` (one row per client) — `discovery_token`,
  `discovery_data` (jsonb), `discovery_submitted_at`, `discovery_email_sent_at`, `discovery_reminder_sent_at`,
  `discovery_pf_notified_at`, `ft_response_token`, `ft_email_sent_at`, `ft_response`
  (`confirm`|`another_meeting`), `ft_response_at`, `ft_reminder_sent_at`, `ft_pf_notified_at` (**history only since
  2026-12-01**: the follow-up email they tracked was removed, nothing writes them now), `accountant_onboarding_id`. **Undecided-decision columns** (2026-07-13): `decision_token`,
  `decision_email_sent_at`, `decision_task_id`, `decision_response` (`vfo_ft`|`vfo_associate`|`no`),
  `decision_response_at`, `decision_reminder_sent_at`, `decision_pf_notified_at`, and (2026-09-14) `decision_options`
  (`ft_no` | `ft_associate_no` | NULL = legacy = all three) — WHICH paths the Undecided email offered.
  **Tailored Route columns** (2026-11-12, migration `20261112130000`): `track` (`'pft'` default | `'tailored_route'`,
  NOT NULL — which program the row belongs to), `decision_message` (the team's typed middle of the email),
  `decision_questions` (jsonb list of `{question, asked_at, reply, replied_at}`), `decision_question_open_at`,
  `decision_ladder_from_at`; `decision_options` also takes `associate_no`. See *Tailored Route for Accountants* below.
- **Emails**: `email_templates` pipeline `PARTNERSHIP_FAST_TRACK` (incl. `PFT_decision_undecided`; derive the set with
  `select id, template_name, to_list, cc_list from email_templates where pipeline='PARTNERSHIP_FAST_TRACK' order by id`
  — never trust a count written here, #402). **Sandbox**:
  `pipeline_sandbox_config` row `PARTNERSHIP_FAST_TRACK` (`sandbox_mode=false` on live, derive it). **Every
  `PARTNERSHIP_FAST_TRACK` template is `send_mode=true` since 2026-12-08 (Jake), on live and the test site: PFT and
  Tailored Route emails SEND, none wait in Gmail Drafts** (derive: `select template_name, send_mode, active from
  email_templates where pipeline='PARTNERSHIP_FAST_TRACK'`).

## Phases
1. **Initial Contact** — **Who is completing the tracking for this accountant?** (`VFOS` / `Member`, first step) · Call arranged · Call outcome · **Meeting 1 confirmation email** (send-with-date + two declines). The tracking-owner step gates the other three: they render greyed + non-clickable until it is set, `VFOS` keeps them inert (phase = 1 step) and `Member` re-enables them (phase = 4 steps). Mirrored in the Client Overview engine (`overview-pft.ts`, `applicable:false`) — gotcha #218. _(The old **Preliminary Setup / Relationship type** phase was removed 2026-07-13.)_
2. **Accountant Meeting 1** — Initial high level discussion · Right accountant? (3 Yes/No + auto conclusion) ·
   **Meeting 2 confirmation email (+ discovery form)** (send-with-date + two declines).
3. **Accountant Meeting 2** — presentation · **"Does the Accountant need a third meeting?"** (Yes/No gate,
   both green) · then EITHER **Meeting 3 confirmation email** (gate=Yes) OR **Accountant decision confirmation
   email** (gate=No). Nothing past the gate is interactive until it's answered.
4. **Accountant Meeting 3** (only when gate=Yes) — presentation · **Accountant decision confirmation email**.
5. **VFO-Associate New Member Setup** / **VFO-FT Accountant New Member Setup** — task-less; rendered as 2
   dynamic progress indicators. Before the decision: both show greyed. After a decision: only the matching
   section shows.

## Email recipients — who is actually on a PFT email

**Read the HANDLER, not the template row (#324/#413).** Every PFT send builds a ctx and hands it to
`resolveTemplateRecipients`; a role token in `to_list`/`cc_list` that the ctx does not supply is dropped
**silently**, with no error and no empty-recipient guard tripping (the `to` list is always non-empty here).

The four ctx-building call sites are `pft/decision-email.ts` (shared ctx), `pft/meeting-email.ts`, and
`pft/sweep.ts`'s `sendDiscoveryReminder` + `sendFtReminder`. Each supplies `RECIPIENT` / `CLIENT` (the
accountant's `clients.email`), `ASSIGNED_PF` (via `getPfEmail`), and — **as of 2026-08-20 (v766)** —
**`MEMBER`**, resolved by the new `memberEmailForClient` helper in `pft/_shared.ts`
(`clients.member_number` → `members.email`; returns `null` for a client with no member and **swallows
lookup errors**, since a failed lookup must never break a send).

**Before that fix the connected member was never CC'd on any PFT email, ever.** The templates that carry
`MEMBER` in `cc_list` — every meeting-confirm, meeting-declined, decision and reminder row in the pipeline —
had listed it since they were seeded, but no handler resolved it, so it was dropped on every send for the
pipeline's whole life with nothing to notice. Do not read the template rows as a statement of current
behaviour for any pipeline you have not checked this way. Gotcha **#424**.

**`PFT_decision_undecided` (id 193) is the deliberate exception and must stay one.** It carries **no `MEMBER`
token at all** — its `to_list` is empty and its `cc_list` is two literal staff addresses — so
`undecided-email.ts` and `sweep.ts`'s `sendUndecidedReminder` were left untouched. Adding `MEMBER` to their
ctx would do nothing; adding the token to the template would change who gets the client's own decision
email and needs a decision, not a patch.

## Meeting confirmation emails (Meeting 1/2/3)
One warm template `PFT_meeting_confirm` for all three, parameterised by `automation_PFT_meetingemail`:
- `[PRIOR_MEETING]` (your recent call / our first meeting / our second meeting), `[NEXT_MEETING]`
  (our first/second/third Partnership Fast Track meeting), `[NEXT_MEETING_TITLE]` (Meeting 1/2/3, subject),
  `[FORM_SECTION]` (discovery-form button — Meeting 2 only), `[CLOSING]` ("on \<date> at \<time> \<tz>" for
  the with-date button, else "in due course").
- Buttons → `automation_PFT_meetingemail` with `decision` = `confirm_date` / `confirm_no_date` / `declined` / `us_declined`.
  Statuses written to `client_progress`: "Confirmation email sent" / "Email sent - date not yet arranged" /
  "Meeting declined" / "Declined by Member" (Meeting 1) / "Declined by ERT/VFOS" (Meeting 2/3). `declined` =
  the client declines us (`PFT_meeting_declined`). **`us_declined` = WE decline them** (2026-07-20, gotcha #247):
  requires a typed `decline_reason` (injected as `[DECLINE_REASON]`), opens an inline reason+preview card cloned
  from the Tax 3 decline card; Meeting 1 uses `PFT_meeting1_member_declined` (button "Send Email - Member
  Declined", "chat with us…"), Meetings 2/3 use `PFT_meeting_ert_declined` (button "Send Email - ERT/VFOS
  Declined", "meet with us…"). Send Decline Email runs the leftover-text check first (see *Leftover-text check* under
  the decision step below). **As of 2026-09-14 the step shows TWO rows: one green **"Send email (with date)"** (date required, matching the
  Tax high-level meeting step) and the red client/we-decline pair.** *Send Email - Date Not Confirmed* (`confirm_no_date`) and
  the Complete-NO-EMAIL row are hidden behind `SHOW_CONFIRM_NO_DATE` / `SHOW_NO_EMAIL_BACKFILL` (`false`) in
  `PFTEngagementTrack.jsx` — code kept, backend unchanged, existing *Email sent - date not yet arranged* rows still
  render. `[FORM_SECTION]` (discovery) attaches only on confirm decisions.
- **RESCHEDULE (2026-08-16, v746) — and the `reschedule` body flag is load-bearing (#404).** A sent Meeting 1/2/3 step offers **Reschedule**, reopening the same form pre-filled (the slot is parsed back out of the status/notes text token by token, best-effort) and re-sending the SAME `PFT_meeting_confirm` template. Only the two **confirm** statuses can be rescheduled — a decline has no next meeting. The frontend passes **`reschedule: true`**, and `actions/pft/meeting-email.ts` uses it to **keep the same `discovery_token` while skipping the `discovery_email_sent_at` / `discovery_pf_notified_at` writes**. That matters because those two columns are the **discovery reminder ladder's clock** in `actions/pft/sweep.ts`: re-stamping them on a resend would restart the chase from zero for a form the client has had all along, silently. (A genuine first send, or a resend that mints a new token, still arms the ladder.)
- **Automation & Config → Partnership Fast Track** (2026-07-20, gotcha #247): `PFTAutomationPanel` (loader
  `automation_load_pft_pipelines`) is the read-only pipeline view of every client with PFT email activity — meeting
  sends, discovery/decision/FT button-clicks, and the onboarding handoff — and shows the
  read-only `StripeAccountPill`. Its Meeting 1 card shows only when the Initial-Contact tracking-owner
  step = `Member`.
- **Admin backfill — "Complete - NO EMAIL"** (2026-07-17, gotcha #243; **HIDDEN since 2026-09-14** — flag above): a solid-green button marks the
  meeting step complete (status `Complete`) via `msm_save_client_task` with NO email — for bringing
  old-system accountants up to date. Frontend-only; PFT-only (lives in `PFTEngagementTrack.jsx`'s `MeetingStep`).

## Discovery form (Meeting 2)
- Meeting 2's confirm email contains a **Complete the discovery form** button →
  `<portal>/pft-discovery?token=<discovery_token>` (`PftDiscoveryPage.jsx`, SIF-style; all fields required
  **except "How long have you owned your firm?"**). Loads/saves via `automation_PFT_loaddiscovery` /
  `automation_PFT_submitdiscovery` (store into `pft_engagement.discovery_data`).
- Admin sees a **"View discovery form"** collapsible under the Meeting 2 step once submitted.
- On submit → notify the **assigned PF**. If not completed after **4 business days** (sweep) → notify PF.

## Decision step + handoff

**2026-12-01 (Jake) — PFT's decision step IS Tailored Route's Post Meeting Decision Email.** The task keeps its stored
name *Accountant decision confirmation email* (code finds it by name, #540) and its two places (Meeting 2 when no third
meeting, Meeting 3 otherwise), but the tracker shows it as **Post Meeting Decision Email** and renders the shared
`components/admin/pft/PostMeetingDecision.jsx`: **Write decision email** → tick VFO FT Accountant and/or VFO Associate
Accountant, type the middle → `automation_TRA_decisionemail` (now accepts this PFT task; the row keeps `track='pft'`)
drafts `TRA_decision` with the sample agreements. Everything after is the Tailored Route flow below — `/tailored-decide`,
`TRA_decision_reminder`, the questions loop (`TRA_question_reply`; only the bell differs: `PFT_question_asked`,
*Answer the Partnership Fast Track question from*), `TRA_decision_no`. The two empty *New Member Setup* phases
(VFO-Associate / VFO-FT Accountant) are hidden: the onboarding progress row and *View onboarding* sit under the step.
The admin's four buttons below, the Undecided email and `PFT_decision_undecided` / `PFT_decision_no` are retired
(templates inactive; `automation_PFT_undecided` is still registered but nothing calls it). An older PFT row decided by
those buttons shows only its handoff rows under the step. No live PFT accountant was waiting on a decision email when
this shipped.

**Leftover-text check (2026-12-08, Jake).** A decision email went out on live starting "Your message", the label
copied along with an earlier message. Now Send Decision Email and Send Decline Email first run
`components/shared/messageCheck.js` on the typed text. It is website-only and shape-based: a heading line at the top or
a label in front of the text, a second greeting (and one naming someone else), a sign-off, a sentence the email
already carries (each caller passes its own), a `Subject:` / `Attached:` line, a placeholder (`[..]`, `{..}`, `<..>`,
XXX, TBD, "insert .. here"), or under 20 characters. Anything found opens `shared/MessageCheckModal.jsx`
(*Are you sure?*): **Edit message**, **Remove it for me** (only for the heading, greeting and sign-off; it puts the
text back in the box unsent), **Send anyway**. It cannot judge meaning, so Send anyway always gets past it.

**The meeting buttons (both programs).** Each offered path is two buttons, *<path> - No Meeting Needed* /
*<path> - Meeting Requested* (`&meeting=no|yes`). `automation_PFT_undecided_response` validates `meeting` and, after
the handoff, stores it on `pft_engagement.ft_response` (`confirm` / `another_meeting`, the values the old follow-up
email used) and writes the onboarding's Preliminary Meeting — **only when it is still empty** — as *Request no meeting*
(done) or **`Meeting requested`** (NOT done: `stage1Steps` on both sides, `utils/onboarding-order.ts` ↔
`src/components/admin/onboardingOrder.js`, #594; the team holds the meeting and records the real outcome there). The
PF's pick bell says which, and on *Meeting Requested* links the onboarding record. A link from an email sent before
the split has no `meeting` and writes nothing extra.

*(History, before 2026-12-01:)* The tracker's **Accountant decision confirmation email** step showed four buttons: **Email confirming VFO FT**,
**Email confirming VFO Associate**, **Undecided email**, **Email confirming No**. The first two + "No" call
`automation_PFT_decisionemail` (`choice` = `vfo_ft` | `vfo_associate` | `no`); **Undecided email** calls
`automation_PFT_undecided` (see next section — defers the choice to the client) **after an inline chooser (2026-09-14):
*"Which options should the accountant see?"* → **VFO FT or No** (`options=ft_no`) / **VFO FT, VFO Associate or No**
(`options=ft_associate_no`) / Cancel.**

**Admin backfill — "Complete - NO EMAIL:" — REMOVED 2026-10-27** (was 2026-07-17, gotcha #243; hidden from
2026-09-14). It wrote the outcome status (`VFO FT confirmed` / `VFO Associate confirmed`) with NO email and NO
`accountant_onboarding` record, and a decided step shows only its pill — so every accountant it touched was
stranded at Phase 6 *"Sent to Accountant Onboarding: Pending"* with nothing to click. The code is deleted from
`DecisionStep`, leaving `automation_PFT_decisionemail` (and the Undecided path that delegates to it) as the ONLY
writers of a confirmed status, both of which create the handoff. The two stranded accountants (George Nwabukwu
170 → onboarding 38, Santonya Jones 275 → 39) were linked by hand; George Oluwaboro (165, placeholder email) and
Daliah Bui (99, her handoff record was created by the real email on 2026-07-17 and later DELETED — the FK is
`ON DELETE SET NULL`) were left as-is pending a decision. The Meeting-step NO-EMAIL buttons stay hidden but kept —
they only mark a meeting done and cannot strand a handoff.

`automation_PFT_decisionemail`:
- **vfo_ft** / **vfo_associate** — **(2026-12-01, Jake) send nothing** (the meeting answer is recorded by
  `undecided-response.ts`, above). They create the `accountant_onboarding`
  handoff (`selected_vfo_ft` + `accountant_type='VFO FT'`, or `selected_pft` + `accountant_type='VFO Associate'` on the
  Tier 1 path), link it on `pft_engagement.accountant_onboarding_id` (an existing link is reused) and mark the step
  `VFO FT confirmed` / `VFO Associate confirmed`. Until 2026-12-01 both also drafted a follow-up email
  (`PFT_decision_vfo_ft` / `PFT_decision_vfo_associate`, Tailored `TRA_` twins) with **"I Don't Need Another Meeting -
  Confirm Onboarding" / "I'd Like Another Meeting"** buttons, its own reminder ladder and stall bell; a *confirm* click
  ticked the onboarding's Preliminary Meeting as *Request no meeting*. All of that is gone: the accountant decides
  ONCE, from one email: a path with or without a meeting, No, or a typed question.
  Why: on live a pick left the follow-up sitting in Drafts while the team worked the onboarding and the agreement
  went out, so the draft could only confuse the accountant.
- **no** — drafts `TRA_decision_no` (both programs since 2026-12-01; `PFT_decision_no` before); sets client `status='lost'`. (2026-09-14: the subject now substitutes `[FULL_NAME]` —
  it previously rendered the literal token — and the body follows the house decline pattern.) **Ordering note (2026-08-03, gotcha #320):** `savePftProgress` now calls `activateClientIfPending` (which flips `pending`→`active`), but that call happens BEFORE this `'lost'` write returns — and because the auto-activate is conditional on `.eq("status","pending")`, the `'lost'` write lands last and correctly wins. A client declined here does NOT end up "active".

## Undecided decision — client self-selects (2026-07-13)

**RETIRED 2026-12-01** with the four buttons (see *Decision step + handoff*): PFT sends the Post Meeting Decision
Email instead. The section is kept as history and because older `/pft-decide` links still resolve (`PftDecidePage` is a
thin wrapper of `components/shared/PathDecisionPage.jsx`, like `/tailored-decide`).

Mirrors the MAP 1 `/decide` undecided flow. Admin clicks **Undecided email** →
`automation_PFT_undecided` (AUTH, body `options` = `ft_no` | `ft_associate_no`, 400 otherwise — **2026-09-14**): drafts
`PFT_decision_undecided` to the **client** with the chosen buttons (VFO FT / [VFO Associate] / No →
`/pft-decide?token=<decision_token>&choice=vfo_ft|vfo_associate|no`) and the matching bullet list via the **`[OPTIONS]`**
token (`undecidedOptionsHtml()` — the template no longer hardcodes the `<ul>`), stamps `decision_token` +
`decision_email_sent_at` + `decision_task_id` + **`decision_options`**, and marks the step
**"Undecided - awaiting client"** (an amber pending status that the tracker treats as "no final decision" so
both Phase-6 sections stay visible-but-pending). Client clicks → `PftDecidePage.jsx` (`/pft-decide`), which
**shows a confirmation card and records nothing until the client clicks it** (2026-07-27, gotcha #290 — note
this page's param is `choice`, not `decision`; the confirm card renders `vfo_ft`/`vfo_associate` as
"VFO Fast Track"/"VFO Associate") →
`automation_PFT_undecided_response` (PUBLIC, idempotent on `decision_response`) **refuses a `choice` the stored
`decision_options` never offered** (400 *"That option was not offered on this decision link"* — the hidden button is
not the guard; NULL reads as all three), records the choice, then
**delegates in-process to `automation_PFT_decisionemail`** with that choice, so the exact same per-choice work
runs (onboarding + progress + decline email and lost-on-no). Rolls `decision_response` back to null if the
delegate fails so the link can be retried. The sweep's 2-business-day re-send reads `decision_options` too
(`sendUndecidedReminder` selects it — #448) so the reminder offers the same set. The AI PC Admin row names the variant.

**2026-11-13 — the page asks before it shows the card, and the PF hears the pick.** `/pft-decide` and `/tailored-decide`
first call **`automation_PFT_undecided_peek`** (PUBLIC, READ-ONLY, same token + choice checks via `checkDecisionLink`):
an answered link opens straight on *Already Received*, a choice not offered on its refusal, anything else on the confirm
card. It writes nothing, so #290 still holds. It is a separate action, not a flag on `_undecided_response`, so a website
newer than its backend gets *Unknown action* and falls back to the card instead of recording on load (#750). After a
successful pick `_undecided_response` bells the assigned PF (`PFT_decision_picked`, FYI, all admins when there is no PF):
*"<name> chose VFO Fast Track"* / *"chose VFO Associate Accountant"* (each program's button words) / *"said No on the
decision email"*, linking the accountant's program tab.

An **AI PC Admin** history block under the decision step derives the timeline from `pft_engagement` — since
2026-12-01 the shared Tailored Route one (`PostMeetingDecision.jsx` `DecisionHistory`): decision email sent + your
message → each typed question and our reply (the reply box sits under an open one) → reminder / PF-notified rows →
the accountant's choice with its meeting answer → onboarding created (dated from `accountant_onboarding.created_at`,
which `pft_load_engagement` returns since 2026-11-13) → *Meeting requested* (done once the onboarding's Preliminary
Meeting has a real outcome) → onboarding progress + *View onboarding*. It counts as complete once there is a choice.
The old follow-up email's rows are gone; old engagements keep their `ft_*` stamps.

**2026-08-12 (v734) — the reminder / PF-notified rows changed in two ways that matter here.** (1) They are now **conditional on their own column being stamped** (`<stall>_reminder_sent_at` / `<stall>_pf_notified_at`); they previously rendered **always**, which showed a chase history on engagements that never stalled. (2) `PFTEngagementTrack.jsx` **dropped its extra `!decResp` / `!ftResp` guards**, so the rows now **survive the client's response** instead of disappearing the moment the accountant replies — the whole point of a paper trail is that it outlives the thing it was chasing. The PF-notified row (the 4-business-day tier) additionally carries an indented **"Reached out?"** checkbox saving through `automation_stall_ack` (`pipeline:'pft'`, `stall` ∈ `discovery` / `ft` / `decision` → `<stall>_pf_ack_at`), hidden in `readOnly`. Every row also shows a non-editable MM/DD date. **No live PFT data existed to click-test**, so these paths were verified by diff + build only. Gotcha **#381**.

**2026-08-19 (v760) — the `discovery` checkbox that sentence described did not actually exist until now.** `<stall> ∈ discovery / ft / decision` was true of the *backend* whitelist from day one, but `DiscoveryViewer` rendered neither the 4-business-day escalation row nor its **"Reached out?"** box, so the discovery stall had no surface at all — the doc above was describing the intended set, not the built one. It now renders the same `autoStep` + `StallAckRow` pair the decision/FT stalls carry, gated on `discovery_pf_notified_at`, in **both** of `DiscoveryViewer`'s branches (form awaiting completion, and form submitted), hidden in `readOnly`. Render + persist were click-tested this time. Two live consequences: ticking it now also **clears that step's unread bells** and `pft/sweep.ts` **stops re-minting** the discovery PF bell (`.is("discovery_pf_ack_at", null)`) — but `automation_PFT_meetingemail` still **nulls `discovery_pf_notified_at`** on a non-`reschedule` send, which erases the row the checkbox hangs on. That null-out is flagged, not fixed.

Phase 6 indicators (**hidden since 2026-12-01**; the same rows now sit under the decision step) (matching section only): **"Sent to Accountant Onboarding"** (green once an onboarding
row is found) + **"Accountant onboarding progress"** (the onboarding list's Phase from `pft_load_engagement`,
in `OnboardingPhaseChip`: *1 - Preliminary Meeting* ... *Ready to Create Accountant* in blue, *Complete · #N* in
green, *Stopped* in red; + a **View onboarding →** deep-link). The phase and its tracker step turn **Done** once
the member is created. **(2026-11-20)** The row is found through `accountant_onboarding_id`, else the one
onboarding row with the client's email (`utils/pft-linked-onboarding.ts`): an accountant moved over from the old
system can have no `pft_engagement` row at all (#777).

## VFO Fast Track / VFO Associate recipient response — RETIRED 2026-12-01
The follow-up email is gone (see `automation_PFT_decisionemail` above), so nothing answers its buttons any more.
Emails already sent still link to `/pft-ft-decide`, so the route stays: `PftFtDecidePage` shows *No Further Action
Needed — your onboarding is already under way* without calling anything, and `automation_PFT_ftresponse` (still
registered, PUBLIC) answers `{ ok, retired }` and writes nothing. Its rules `PFT_ft_confirm`, `PFT_ft_another_meeting`,
`PFT_ft_reminder_email` and `PFT_ft_stall_bell` are switched off and its eight templates (`PFT_`/`TRA_decision_vfo_ft`,
`_vfo_associate`, and their `_reminder`s) set inactive by migration `20261201120000`, not deleted.

## Tailored Route for Accountants (2026-11-12/13)

A second accountant program for an accountant who has had ONE tailored meeting (Jake 2026-11-12). It is its own
`programs` row, **"Tailored Route for Accountants"**, found by NAME everywhere (its id is 100000 on the test site and
differs on live). It runs on PFT's machinery: the same `pft_engagement` row with `track='tailored_route'`, the same
decision / onboarding / follow-up handlers, the same sweep. **Anything that reads `pft_engagement` must branch or filter
on `track`** (#751): `automation-load-pipelines.ts` lists `track='pft'` only, and `trackTemplateName(eng, 'PFT_…')`
swaps in the `TRA_` template, `trackTab(eng)` the `tailored` tab.

- **Accountants** get the ref `<member>-TRA<n>` (`utils/client-ref.ts` `accountantRefPrefixForProgram`). Every "is
  this an accountant?" check reads `isAccountantRef` (`-PFT` or `-TRA`), on both sides (`src/components/shared/accountantPrograms.js`).
- **Screens:** MSM Tracking has a Tailored Route program with **Home** (notes) and **Accountants** tabs (no 90 Day
  Plan); the member portal shows **Accountants** only. Each accountant's profile has a **Tailored Route for
  Accountants** tab (`TailoredRouteTrack.jsx`): phase notes (tab name `Tailored`, @mentions link here), then two steps.
- **Phases** (`track_type='tailored_route'`, migration `20261112120000`): **Tailored Meeting** → *Tailored meeting*
  (`Completed` / `No show`, a No show is only recorded) · **Post Meeting Decision** → *Post Meeting Decision Email*.
- **The decision email** (`automation_TRA_decisionemail`, AUTH, ADMIN_ONLY): the team ticks VFO FT Accountant and/or
  VFO Associate Accountant (never neither) and types the middle; `TRA_decision` = Hi + their text + a standard
  "Please let us know how you'd like to move forward…" line + buttons (the ticked paths, **No**, and **I have
  questions**) + Regards + footer. It attaches the matching agreements from the public `accountant-onboarding-agreements`
  bucket (Partnership version for FT, Connected version for Associate) and refuses to send if one is missing. One send
  per accountant (409 after). The step reads *Decision email sent - awaiting accountant*.
- **The accountant's page** `/tailored-decide` (`TailoredDecidePage.jsx`, a wrapper of
  `components/shared/PathDecisionPage.jsx` like `/pft-decide`) never names the program. A path or No goes through the
  PFT peek → confirm card → `automation_PFT_undecided_response`, so onboarding, lost-on-No (`TRA_decision_no`) and the
  bell all behave exactly as PFT. Each path is two buttons, *No Meeting Needed* / *Meeting Requested* (see *Decision
  step + handoff*). (Until 2026-12-01 a path also drafted the `TRA_decision_vfo_ft` / `_vfo_associate` follow-up with
  the "need another meeting?" buttons; retired.)
- **I have questions** copies the Tax Rapid Route loop: `automation_TRA_question` (PUBLIC; one question per email
  link via `q=<count>`, #548; one open at a time; 25 max) bells the assigned PF (`TRA_question_asked`,
  action-required, all admins when none); the reply box on the step sends `automation_TRA_questionreply` (AUTH,
  ADMIN_ONLY) → `TRA_question_reply` with the same buttons, and restarts the reminder ladder
  (`decision_ladder_from_at`). Reminders pause while a question is open. Picking an option closes any open question.
- **Reminders** are PFT's: the sweep's undecided tiers send `TRA_decision_reminder` (no attachments) then the PF stall bell.
- **Emails** (`20261112140000`): eight `TRA_` templates (Draft until 2026-12-08, Send since) in the `PARTNERSHIP_FAST_TRACK` pipeline with PFT's
  recipients; the four follow-up ones are inactive since 2026-12-01. Subjects say "VFO Services" / "VFO FT Accountant" / "VFO Associate", never "Tailored Route" (the
  accountant does not know the name).
- **Client Overview** has a *Tailored Route for Accountants* pill (`overview-tailored.ts`): meeting → decision email →
  the accountant's choice → onboarding, *Reply to the accountant's question* while one is open, closed on No. (The
  *Follow-up email response* step and its *Arrange another meeting* next action went with the email, 2026-12-01.)
  The PFT pill (`overview-pft.ts`) gained the same *Reply to the accountant's question* next action and lost its
  *Fast Track response* step.

## Notifications (who gets what)
PF routing via `actions/pft/_shared.ts` `PF_EMAILS` (Evan `eanderson@`, Bridger `bsilvester@`, Ian
`iwelham@`) → falls back to all-admins if the client has no Assigned PF (set in the Profile tab) or the name
isn't mapped. As of 2026-07-14 `notifyPfAndRachael` was renamed **`notifyPf`** and no longer CCs Rachael (the
`RACHAEL_EMAIL` export was removed) — so the pick, a typed question, discovery-complete, and the discovery + decision
stall bells (4 business days) **all notify the assigned PF only** (the FT-response and FT stall bells retired 2026-12-01). All notification links deep-link to the
specific record (`?onboarding=<id>` for the handoff record, `/admin/client/<id>?tab=pft` for the PFT track,
`?tab=tailored` for a Tailored Route accountant). **2026-11-13:** the accountant's pick on the decision email bells the PF
too (`PFT_decision_picked`); before that the PF's first bell came only with the follow-up email's answer (that email
was removed 2026-12-01).

**Emails Cc the assigned PF, never Tray (2026-11-10, migration `20261110120000`).** Every `PARTNERSHIP_FAST_TRACK` template Cc's `ASSIGNED_PF` and no longer Cc's `tvaldes@vfo-services.com` (the usual shape: To the accountant, Cc member + PF, Bcc Paul + Anton). The email token resolves through `utils/pf-emails.ts`, a SECOND name map beside the bell map above; Ian Welham was missing from it until the same day, so his clients' emails went out with no PF (#742). Adding a PF means both maps.

On handoff into Accountant Onboarding (a VFO FT / VFO Associate pick, `decision-email.ts`), the client's `assigned_pf` is copied into the new
`accountant_onboarding.onboarding_team_member` (+ `onboarding_team_member_at`), so the onboarding's downstream
Team-Member-Responsible notifications route to that PF from the start.

## Cron
**An accountant who pulls out after a meeting is confirmed: Set to Lost on their Profile tab** (2026-12-17). It stops every reminder and bell below, and sends no email. There is no decline button on a confirmed meeting (Jake), only Reschedule.

`pft-sweep-daily` 14:30 UTC Mon–Fri → `automation_PFT_sweep` (PUBLIC, service-role): discovery 2-business-day reminder
email + 4-business-day PF notice; **undecided-decision 2-business-day reminder email
(re-sends `PFT_decision_undecided`) + 4-business-day PF notice** (rules `PFT_undecided_reminder_email` /
`PFT_undecided_stall_bell`, guards `decision_reminder_sent_at` / `decision_pf_notified_at`; paused while a typed question is
open, restarted from the reply). No auto-decline. The FT follow-up tiers were removed on 2026-12-01.

**Every tier counts BUSINESS DAYS as of 2026-08-14.** The configured `notification_rules.delay_days` are
unchanged as numbers (2 and 4); the sweep resolves each cutoff through `businessDelayCutoffIso()` in
[`utils/notify.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/notify.ts), a backward walk
over weekdays only (Mon–Fri UTC, **no holiday calendar**) — so an accountant who goes quiet on a Thursday is
reminded the following Monday rather than over the weekend. The three PF bell bodies interpolate their own
delay and now read *"N business day(s) have passed since …"*. PFT has no auto-decline, so it has no calendar
survivor of the advisor/accountant 14-day kind.

## Stopping an onboarding — `advisor_onboarding.status` / `accountant_onboarding.status` *(2026-08-26, v793)*

Both tables gained `status` — `'active'` | `'stopped'`, **NOT NULL DEFAULT `'active'`**, bare `text`, no CHECK (#431), migration `20260826181000_advisor_accountant_onboarding_status.sql`. The value set deliberately mirrors `specialist_onboarding.status`, which has carried `'active' | 'stopped' | 'completed'` since that pipeline was built — but **`'completed'` is NOT written here**: advisor/accountant completion is already expressed by `member_created_at`, and the frontend classifies on that first.

**Two effects, and only two.** (1) **Display** — the onboarding list files the row under its existing **Stopped** section (the list classify now reads `ob.status`; before this it tested `final_decision === 'No'` only), and the detail header shows a **Live/Stopped toggle**, hidden once `member_created_at` is set. (2) **Sweep silencing** — every reminder ladder in `actions/advisor/sweep.ts` and `actions/accountant/sweep.ts` (decision, signing, payment; email tier + PF-bell tier = 6) **and the 14-day auto-decline query** filter `.eq("status","active")`. `NOT NULL DEFAULT` is load-bearing for the same `.eq`-vs-`.neq` reason as MAP 1 (#437). **As of 2026-09-04 the same filter also silences the deposit stall ladder (the sweeps' 4th tier) and all three tiers of the preliminary-meeting countdown in the shared `onboarding/meeting-reminder-sweep.ts`** — which is why a `No Show` recorded before the meeting time leaves the 60- and 10-minute tiers permanently unfired (**#472**).

**No money path reads this column** — once a payment link has been sent, Stripe collects the onboarding fee independently of onboarding status.

**Writers:** the new `advisor_update_status` / `accountant_update_status` actions (ADMIN_ONLY, not tab-gated), plus auto-stop on: `client-decision.ts` (**No**), `decision.ts` (prelim **No**; `'Undecided'` stays active — the decision cascade runs off it), `extra-meeting.ts` (**No**), `prelim-meeting.ts` (**No Show**), the sweep's **14-day auto-decline**, which writes `status:'stopped'` alongside `final_decision:'Auto-Declined'`, and — **added 2026-09-04** — `deposit-refund.ts`, because refunding the Membership Deposit ends the onboarding.

**Backfill — and the live bug it fixed.** `final_decision IN ('No','Auto-Declined') OR prelim_meeting_decision='No' OR prelim_meeting_status='No Show'` → **exactly ONE row flipped: `accountant_onboarding` id 24 (Jon Bell)**. `'Auto-Declined'` is the sweep's 14-day implicit No, and **the frontend classify had only ever tested for `'No'`**, so every auto-declined row had been rendering as *in progress* — Jon Bell was the live instance. Two exclusions are deliberate: **`'ExtraMeeting'`** parks `final_decision` while a meeting is pending and the engagement is still live; **`prelim_meeting_status='Request no meeting'`** is the PFT fast-track path (written by `actions/pft/ft-response.ts` until 2026-12-01, by the decision email's *No Meeting Needed* button since) and means the onboarding proceeds *without* a preliminary meeting, not that it stopped.

**Correcting a mis-picked "No Show" does NOT un-stop the row** — reopening is the header toggle's job, so a genuine stop is never silently undone by an unrelated edit to that dropdown.

## Accountant Onboarding handoff differences

> **The Advisor / Accountant onboarding pipeline itself now has its own file: [advisor-accountant-onboarding.md](advisor-accountant-onboarding.md)** — Stage 1's locked cascade, the preliminary-meeting reminder ladder and its 5-minute cron, the refundable Membership Deposit, the countersign money fork and the balance charge, the refund step and the deposit-aware invoice/receipt. This file keeps PFT itself and the two things that straddle the boundary: the handoff below, and *Stopping an onboarding* above.

- New `accountant_onboarding.accountant_type` (`'VFO FT'` | `'VFO Associate'`). "+ New Onboarding" requires it.
- **VFO Associate** skips Stages 1 & 2 (no agreement/payment) — `AccountantOnboarding.jsx` hides them and
  unlocks Stage 3; `create-member.ts` bypasses the `invoice_sent_at` gate for associates.
- Stage-1 Preliminary Meeting gained the status **"Request no meeting"** (auto-set by FT confirm until 2026-12-01, by the decision email's *No Meeting Needed* button since; *Meeting requested* is its open twin). **The STORED literal is unchanged by the 2026-09-04 vocabulary rework** — `actions/pft/ft-response.ts` wrote exactly this string, so only the UI label moved, to *"Requested no meeting"*. The other three outcomes are now `Completed - Send Deposit` / `Completed - No Deposit` / `No Show`; legacy `Completed` rows read as *No Deposit* and were not backfilled. See [advisor-accountant-onboarding.md](advisor-accountant-onboarding.md).

## Backend files (`actions/pft/`)
`_shared.ts` (PF_EMAILS, notify helpers, `undecidedButtons(base, options, askedSoFar)` + `decisionButtonsFor(base, eng)` +
`questionLoopFor(eng)` + `undecidedOptionsHtml` + `undecidedChoices`, template/sandbox/progress
helpers), `meeting-email.ts`, `decision-email.ts`, `ft-response.ts` (retired no-op), `undecided-email.ts`,
`undecided-response.ts`, `discovery.ts`, `sweep.ts`, `load-engagement.ts`; Tailored Route: `tailored-decision-email.ts`,
`tailored-question.ts`, `tailored-question-reply.ts` (the questions loop, BOTH tracks since 2026-12-01; + `actions/clients/overview-tailored.ts`).
Dispatched: `automation_PFT_meetingemail`/`_decisionemail`/**`_undecided`** + `pft_load_engagement` +
`automation_TRA_decisionemail`/`_questionreply` (AUTH);
`automation_PFT_ftresponse`/**`_undecided_response`**/`_undecided_peek`/`_sweep`/`_loaddiscovery`/`_submitdiscovery` +
`automation_TRA_question` (PUBLIC).

## Frontend
`components/admin/pft/PFTEngagementTrack.jsx` (track UI + `PFTTrackSkeleton` + the `DecisionStep` 4-button step
+ `DecisionHistory`/AI PC Admin cascade), `pages/PftFtDecidePage.jsx` (`/pft-ft-decide`, a static retired note since
2026-12-01), `pages/PftDecidePage.jsx` (`/pft-decide` — the old Undecided email's page, kept for older links),
`pages/PftDiscoveryPage.jsx` (`/pft-discovery`), `components/shared/PathDecisionPage.jsx` (the page body both decide
pages share), `components/admin/pft/DecisionQuestionRow.jsx` (a question + reply box), `components/admin/pft/PostMeetingDecision.jsx`
(the Post Meeting Decision Email step + its history, both trackers since 2026-12-01). Tailored Route: `components/admin/pft/TailoredRouteTrack.jsx`, `pages/TailoredDecidePage.jsx`
(`/tailored-decide`), `components/shared/accountantPrograms.js`. Nav: ClientDetail "Back to Accountants" restore + Phase-6 deep-link into Accountant Onboarding.

**Re-send email (2026-12-22, switch `client_email_resend`).** Admins get a small *Re-send email* button on each client email a step sent while it is the current one (Partnership Fast Track and Tailored Route: the three meeting confirmations and their declines, the Post Meeting Decision email, the question reply and the decline after a No; a typed decline reason is saved in `client_email_reasons`). [client-email-resend.md](client-email-resend.md).
