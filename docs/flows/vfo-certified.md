# VFO Certified Nominations (More ▾ → VFO Certified Nominations)

> Built 2026-12-15 from Jake's Workbench card *VFO Certification Nomination Form* and its spec *Spec: VFO Certified Nominations* (Portal Backlog #93), with Paxton's decisions. Round 2 updates (vote rounds, the restyled vote email, the MSM prefill, the certified date set on a pass, the real names on the test site) built 2026-12-16 from Jake's Workbench card *VFO Certified Nominations - round 2 updates* (Portal Backlog #105). Tables: [tables/vfo-certified.md](../tables/vfo-certified.md). Actions: [architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md) *VFO Certified Nominations*. *(v: 2026-12-16)*

## What it is

An admin nominates a current advisor or accountant for **VFO Certified**. The reviewer (Jena Wilson) approves or denies it. On approval, the two executive voters (Anton Anderson and Paul Latham) each vote Yes or No, in the portal or from their email, without seeing the other's vote. Both Yes passes it and both No closes it. **A split vote opens another round** at once, with no limit, until both votes in a round agree.

```
Start Nomination ─► Awaiting Jena ─┬─ Deny ──────────────────────────► Not approved
                                   └─ Approve ─► Awaiting executive vote (round 1) ─┬─ both Yes ─► Approved
                                                        ▲                           ├─ both No ──► Not approved
                                                        └──── split: round + 1 ─────┘
```

- **Who sees it:** every admin. The More ▾ entry sits between Tax Diagnostics and FAQ Editor, is never gated by `allowed_tabs` and has no `TAB_ACTIONS` key. Every action is in `ADMIN_ONLY_ACTIONS`, so members, clients, specialists and tax planners never reach it. The one exception is the public vote link (below).
- **Who may review and vote** comes only from `constants/vfo-certified.ts` (`certReviewer()`, `certVoters()`), checked on the server by session email. A notification rule can re-route a bell but never grants a review or a vote. Superadmins (`constants/superadmin.ts`) may also review, but never vote unless they are a voter.
- **The test site names the same people as live** (Jena, Anton and Paul; Jake's round 2 card, 2026-12-16). Nobody signs in there as them, so a superadmin tester approves the review, and votes as Anton or Paul only with the **Vote Yes / Vote No links in the test emails** (the nomination says so on the test site). Every email and bell meant for them goes to the tester, as below. **Reset my test data** deletes every nomination of the tester's test member, and their vote rows, before the member itself (the nomination's foreign key has no cascade); **Reset everyone** wipes both tables (`constants/staging-tables.ts`, 2026-12-17).
- **The certified date is set on a pass:** an Approved outcome sets `members.vfo_certified_date` to today (America/New_York), **only if it is blank**; an existing date is kept (Jake's open question, defaulted). The outcome bells say which.
- **MSM prefill:** picking a member fills the MSM from `members.assigned_msm` when it matches a name on the list (case ignored). Otherwise the MSM is left to pick, with "No MSM on this member's profile" or `Profile MSM "<name>" isn't on the list` under it.

## The page

`src/components/admin/VfoCertifiedNominations.jsx`, laid out like Advisor Onboarding: a **+ Start Nomination** button, the form opening under it, then every nomination in a `ListTable` (search, a Status / Type / MSM filter, a sort; all kept in `sessionStorage` key `vfoCertifiedListView1`). Columns: **Member · Type · MSM · Nomination Date · Status · Started by**. Status dots: Approved green, Not approved red, in progress blue. **The list never carries a vote**, for anyone. A row, or a bell (`/admin?tab=vfo_certified&nomination=<id>`, read in `AdminPortal.jsx`), opens the nomination.

### The form (`vfoCertified/NominationForm.jsx`)

Sections **Member details · Nomination · Growth Plan · Supporting notes**. Every field is required unless noted, and the server re-checks each (`vfo_certified_create`):

| Field | Rule |
|---|---|
| Member | A type-ahead (`vfo_certified_member_search`, from 2 characters, at most 10): current members (`leave_date` null) whose `member_category` is advisor or accountant, matching first, last, preferred or trading name, every word. Picking fills a read-only name and email and a Type tag. |
| MSM | A dropdown of `CERT_MSM_NAMES` (Sarah Freitas, Rachael Hopson, Ian Welham), sent by the server; it starts on the signed-in admin when they are one of them, and picking a member fills it from the member's `assigned_msm` when that is on the list (with a hint when it can't). |
| Nomination Date | Today (America/New_York), editable. |
| Growth Plan Date | A date. |
| Growth Plan % Rating at Creation Date / at Nomination Date | 0 to 100, decimals allowed, shown with a % suffix. |
| Relationship Meetings Completed? | Yes / No. |
| Number of Strikes | 0 / 1 / 2+. **2+** opens a reason box, required then; switching away clears it. |
| Top Growth Plan Achievements, Further Notes to Support Nomination | Text, up to 4000 characters each. |

- **One open nomination per member:** a member with one Awaiting Jena or Awaiting executive vote gets "This member already has an open nomination" and an **Open it** button, and Submit stays off. The server refuses it too (409 with `open_id`) and so does the table (`vfo_cert_one_open_per_member`). A closed one can be followed by a new one.
- **Already certified:** a member with a `vfo_certified_date` shows "Already VFO Certified on <date>. You can still submit a nomination."
- Submit saves it as **Awaiting Jena** with the member's name and email copied in, and `created_by_*` from the session.

### The nomination (`vfoCertified/NominationDetail.jsx`)

The form's answers (**Started by** shows the name only), then two cards. **The server decides what each person gets** (`vfo_certified_load`); the screen only draws it:

| Viewer | Form | Reviewer's decision and note | Own vote | Votes |
|---|---|---|---|---|
| Any admin | yes | the status only | — | — (never the round number) |
| The reviewer | yes | yes (and Approve / Deny while Awaiting Jena) | — | — |
| A voter | yes | yes | this round's | the final round's, once it has closed |
| A superadmin | yes | yes (and Approve / Deny) | — (unless a voter) | every round (`rounds`), always |

- **Review card:** Approve or Deny, an optional Reason / note, then a "Yes, approve" / "Yes, deny" confirm. A decision is final: the update is guarded on `awaiting_jena`, so a second click gets 409.
- **Executive vote card:** a voter sees **Vote Yes** / **Vote No** with a confirm, then "You voted Yes on <date> in the portal / from the email" and "Waiting for the other executive". A vote is final for its round (409 "You already voted Yes"). Nobody sees whether the other voter has voted until both have. From round 2 a voter sees an amber "Round N: the last vote was split. Please meet with <other first name> to discuss it, then vote again." **Split votes stay private:** a voter never sees an earlier round's votes, only superadmins do (one "Round N" block each).

## The vote email and the public vote page

The **one team email in the portal**: a named exception to TEAM_RULES §8 (team notifications are bells only), Paxton 2026-12-15, because the voters do not always check their bells.

- **When:** the reviewer approves (round 1), and again each time a split vote opens the next round. Each voter gets their own email (`actions/vfo-certified/vote-email.ts`, template `VFO_CERTIFIED` / `VFOCERT_vote_request`, To = that voter alone, `send_mode` true so it is sent, not drafted). It is editable in Settings → Email Templates → **VFO Certified Nominations**.
- **Subject:** "VFO Certified Nomination - Vote Required[ROUND_LABEL]: <member> - <voter full name>". `[ROUND_LABEL]` is empty in round 1 and " (Round N)" from round 2, before the colon, so the subject still ends with the full name (#679, `withSubjectName`; the card put "- Round 2" at the end, changed with Paxton 2026-12-16).
- **Body** (wording approved by Paxton 2026-12-16, migration `20261216200100_vfo_certified_vote_email_round2.sql`): a short editable intro, then blocks the server builds: `[ROUND_BLOCK]` (from round 2, the amber "Round N: the last vote was split. Please meet with <other first name> to discuss it, then vote again."), `[DETAILS_BLOCK]` (the form as a label / value table), `[NOTES_BLOCK]` (the achievements and supporting notes, each under a heading), `[JENA_NOTE_BLOCK]` (the reviewer's note when there is one), `[VOTE_BUTTONS]` (green **Vote Yes**, red **Vote No**) and `[PORTAL_BUTTON]` (**Open the nomination**, then "These vote links work for 30 days."). The server wraps it all in a portal-style card: grey page, white 640px card, navy "VFO Certified Nomination" header, the sign-off inside the card. Free text is HTML-escaped.
- **No template row, or no Gmail token:** nothing is sent, the bells still go, and `vote_emails_sent_at` stays empty.
- **The links:** `/vfo-certified-vote?t=<token>&v=yes|no`. Each voter's token, per round, is 32 random bytes (base64url); only its SHA-256 is stored (`token_hash`), and it expires 30 days after that round opened. An earlier round's link no longer records anything.
- **On the test site** (Paxton 2026-12-16: no email may reach Anton or Paul there): the email guard sends every vote email to the tester who clicked. When a vote link opens the next round nobody is signed in, so `public-vote.ts` runs the outcome as the admin who started the nomination (`runAsStagingActor`; never when that is Jena, Anton or Paul). As a backstop, `vote-email.ts` refuses to send on the test site when there is no such tester or the tester is one of them (a `console.warn`, no email). Live is unchanged.
- **One click records the vote** (the spec's design, kept by Paxton 2026-12-15): opening the link records it at once, with no sign-in and no confirm. **Known risk, accepted:** a mail system or link scanner that opens the link casts that vote, and a vote can't be undone (compare the tax decide pages' emailed codes, #665).
- **The page** (`src/pages/VfoCertifiedVotePage.jsx`, `TokenShell`) calls `vfo_certified_vote_by_token` once (a ref guards React StrictMode's double effect) and shows one card:

| State | Card |
|---|---|
| `recorded` | Vote recorded: "Thanks <first name>, your Yes vote for <member>'s VFO Certified nomination is recorded." |
| `already` | Already voted: the vote and its date. Nothing changes. |
| `closed` | Voting has closed. Nothing changes. |
| `superseded` | A newer vote has started: an earlier round's link while the nomination is still open. "Please use the links in the latest email. Nothing was recorded from this link." |
| `expired` | This link has expired, with Open the portal. |
| `invalid` | This link isn't valid, with Open the portal (also a missing token or a `v` other than yes / no, with no call made). |
| `busy` | Too many tries: 30 tries per IP per 60 minutes (`public_rate_hits` bucket `vfo_certified_vote`). |

The token row is the whole credential (#310): the voter, the nomination and everything shown come from the row its hash finds, never from the body.

## The outcome

After every vote, from either channel, `runOutcomeCheck` (`actions/vfo-certified/outcome.ts`) looks at the current round once both voters have voted in it:

- **Split:** `vote_round` goes up by one (guarded on the status and the round, so two votes landing together open it once), then `openVoteRound` makes a new vote row and token per voter, sends the round's bells and emails and stamps `vote_emails_sent_at`. If that fails, the round number is put back.
- **Both agree:** it sets **Approved** or **Not approved** and stamps `outcome_at` (guarded on `awaiting_votes` and the round), clears the action bells and sends the outcome bells. On Approved it sets the member's `vfo_certified_date` when blank (above).

## Bells

Pipeline `VFO_CERTIFIED`, area **VFO Certified** in the Notification Editor. All go through `notifyByRule`. Each message carries the member number.

| Rule | When | To | Kind |
|---|---|---|---|
| `VFOCERT_review_needed` | A nomination is submitted | The reviewer | Action required, not dismissible; cleared when it is reviewed |
| `VFOCERT_reviewer_denied` | The reviewer denies it | The MSM's admin login and the admin who started it, never the person who denied it; with the reason | FYI |
| `VFOCERT_vote_needed` | The reviewer approves it, and each new round | Each voter | Action required, not dismissible; cleared when that voter votes, in either channel. From round 2: "Round N: the vote on <member>'s VFO Certified nomination (member <n>) was split. Please meet with <other first name> to discuss it, then vote again. Your vote is private." |
| `VFOCERT_outcome_approved` / `VFOCERT_outcome_not_approved` | The closing vote | The reviewer, the MSM, the admin who started it, both voters | FYI. Never says who voted what, nor how many rounds. Approved ends with "Their VFO Certified Date is now set to m/d/yyyy." or "They already had a VFO Certified Date of m/d/yyyy, so it was kept."; if setting it failed, only the MSM's bell says "…could not be set. Please set it on the member profile." |

The MSM's login is found by matching `msm_name` to `allowed_admins.name`. On the test site every bell goes to the tester, starting "TEST - meant for:", like every other bell there. The two vote bells then sit side by side ("TEST - meant for: aanderson@…" and "…platham@…"); each is cleared on its own, by matching that prefix, when that voter votes.

## Not built (the spec's defaults, Jake's open questions 2-6)

Votes can't be changed within a round; the whole team sees each nomination's status but not its round; only the two voters are told about a split; there are no reminders; the Growth Plan % at nomination is typed in, not pre-filled; any admin may nominate on an MSM's behalf. VFO Accredited is not covered.
