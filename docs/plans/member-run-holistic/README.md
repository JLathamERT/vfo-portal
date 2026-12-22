# Member-run Holistic Planning: build plan, decisions and wording

> **Plan of record.** Written 2026-12-21 from Jake's decisions that day. **Status (2026-12-22): step 1 and the MAP 1 half of step 2 are built and passed by Jake on the test site; so are the priced Undecided decision, its Edit pricing and "I have questions" (its reminder pause too). Nothing is on live.** **PAUSED 2026-12-22 by Jake** to work on other things: the branch is not merged and nothing goes live, not even behind the switch, until the work is finished. Pick up at "What is left in step 2" item 3. Six migrations (`20261221120000` to `20261221160000`, `20261222130000`) and two email-template changes (`20261222120000`, `20261222140000`) are applied to the TEST site only. No member-run email template or agreement row exists yet. Portal Backlog #108.
> Read this whole file before starting any step. Sections 4 and 5 hold the agreement and email wording: follow the swap rule there.

## 1. What it is

A trained Fusion member runs VFO Holistic Planning with their own client in the portal, instead of the VFO Services team running it. The member keeps the fee, less a $300 yearly client licence. VFO Services still sees everything. It is the "member-direct (DIY) Holistic" item from [../portal-licensing/README.md](../portal-licensing/README.md) (*LATER*), and it brings in that plan's L3 (the $300 Holistic licence) at the same time.

The closest thing already built is **Direct tax planning** ([../direct-tax-planning/README.md](../direct-tax-planning/README.md)). Copy its access pattern. **Do not copy its emails or agreement:** Direct tax sends the ordinary VFO Services ones unchanged.

## 2. Decisions

### Decided by Jake, 2026-12-21. Do not re-open.

| # | Decision |
|---|---|
| 1 | Build it now and adjust later if needed. |
| 2 | **Everything sits behind ONE feature switch, Off until Jake turns it on.** That includes the $300 licence on cases VFO Services runs. |
| 3 | **Training is one checkbox on the member's profile**, like the tax planning approval. The training itself is Ian showing the member the portal in a meeting; the checkbox just says it happened. No training steps in the portal. |
| 4 | **The agreement** is with VFO Services and names the member as leading, working with VFO Services. **Swap words where it makes sense; do not rewrite it** (section 4). |
| 5 | **The emails** go from the AIPC address but read as if the member wrote them. They are the existing emails with words swapped, **not rewritten** (section 5). |
| 6 | **The member-run emails are totally separate templates in their own group.** The existing Holistic templates are never edited for this. |
| 7 | **Jake goes through the emails before any goes in.** Show only the lines that change, old beside new. |
| 8 | **No limit on the fee** the member charges. |
| 9 | **One payment or quarterly.** The $300 always comes out of the FIRST payment, like the tax retainer. |
| 10 | **After 12 months the client goes back to the Basic portal**, unless the member turns on the $25 a month Premium portal. |
| 11 | **The $300 licence applies to BOTH** member-run Holistic and Holistic run by VFO Services. (Answers portal-licensing decision 18.) |
| 12 | **Refund:** for now the licence ends and everyone gets their money back. **Ask Jake how it should really work when that step is reached.** |
| 13 | **Members add a Holistic client the way they add a tax client:** + Add Client on their own Holistic Planning > Clients tab. Nothing goes on the client profile. **The form asks "Who runs this case?" like Tax:** VFO Services, or "I run this case (DIY)", which is greyed out until DIY Holistic Training is checked. |
| 14 | **Admins add Holistic clients exactly as they do today.** Nothing changes for them there. |
| 15 | **MAP 1 steps are done in order, like Tax:** the next one opens once the one before it is done. MAP 1 first, the other tabs later. On a member-run case the PIP Follow Up decision always waits for the service level, even when the client said No. |
| 16 | **"Who is completing the tracking for this client?" answers itself and can't be changed:** Member on a member-run case, VFOS on every other, and that includes everyone in the system today. |
| 17 | **The member's own steps are indented under their step, and only a member-run case has them.** Under Who is completing: Call arranged, Call outcome. PIP 1 Confirmation Email is a main step, also member-run only. Under PIP Initial presentation: CIQ complete, Prioritization complete. Under PIP Follow up presentation: Client PIP decision, Priorities Decided (and Risk Profile if applicable), Service level decided. |
| 18 | **The risk profile is set on the tax plan, for every case.** MAP 1's answer is no longer copied onto a new tax plan, and its step is renamed "Priorities Decided (and Risk Profile if applicable)" with Completed as the only choice (migration `20261221140000`, matched by name in the code, so apply it on live just before the release). |
| 19 | **The Proactive Facilitator box is someone at VFO Services, or None.** None is for a client whose case the member runs (Direct tax, DIY Holistic); a mixed client keeps a VFO Services PF for the case the team runs. |
| 20 | **An Undecided client's Yes sends the agreement at once, as Tax does.** For every MAP 1 client, not only member-run. The Undecided form takes a price per level and, once for all levels, the Member contribution, the member's share as ONE percentage, the payment plan and the PIP meeting count for Max. |
| 21 | **"Request extra meeting" is replaced by "I have questions"** on the MAP 1 Undecided email, as Tax did. |
| 22 | **The email steps are open to the member** on the test site with today's VFO Services wording: no lock is needed while the switch is Off for members. |

### Assumed by Claude. Told to Jake 2026-12-21, he has not objected or confirmed.

| # | Assumption |
|---|---|
| A | Checking the training box is also what lets that member run Holistic. Any admin can check it; it saves who and when. Shown for Fusion member types only. |
| B | The client and Anton sign the agreement. The member is named but does not sign. |
| C | The client already pays the card fee on top, so it does not come out of the member's share. |
| D | The first payment must be at least $300, so the licence fits. On a quarterly plan that means a fee of at least $1,200. |
| E | A member can run Holistic for a client they already have. VFO Services keeps running that client's other programs, such as tax. |
| F | On cases VFO Services runs, the $300 applies only to first payments made after the switch is turned on. |

## 3. Build order

| Step | What | Status |
|---|---|---|
| 1 | **Switch and access:** the feature switch, the training checkbox, and + Add Client on the member's Holistic Clients tab, asking who runs the case | **Done, passed by Jake** |
| 1b | **MAP 1 step order** (decisions 15 to 18) | **Done, passed by Jake** (the risk copy's removal and the renamed step were not click-tested, his choice) |
| 2 | **Running the case:** the member can do MAP 1, Regular priorities and PIP Meetings. VFO Services sees it all, marked as member-run | MAP 1, PF None and the member's bells **done, passed by Jake**. Priced Undecided (decision 20) Edit pricing and "I have questions" (decision 21) **done, passed by Jake 2026-12-22**. Left: see "What is left in step 2" |
| 3 | **Agreement:** section 4 | Wording agreed in principle, final rows not shown to Jake |
| 4 | **Emails:** section 5 | Swaps proposed, **not approved** |
| 5 | **$300 licence** for both kinds of case: section 6 | Not started |
| 6 | **Branded presentation:** the Holistic slides with the member's logo. Needs the source slides from Jake | Not started |
| 7 | **Refund:** section 6. Ask Jake first (decision 12) | Not started |

### Fixes Jake asked for (2026-12-21, after testing the member's PIP Follow Up decision)

2 and 3 are done (2026-12-22, wording approved by Jake); 1 and 4 are not built. Any email change: show Jake the full subject and body first.

1. **Member-run decision form:** no revenue split (the member keeps 100%, less the $300 licence) and no Member contribution field. Belongs with step 5.
2. **DONE. MAP 1 agreement email, every case (a general MAP 1 fix):** the signing link and the presentation link become buttons, copied exactly from how the tax agreement email does them.
3. **DONE. Same email, every case:** when no parked priorities were picked, the whole "We also identified the following parked priorities..." part is left out. It printed a red "DETAIL".
4. **Member-run version of that email:** no "Tracy Miller (VFO Liaison)" line. With PF None the team line reads "<member> and VFO Services Team"; the step 4 wording replaces it.

### How step 1 works

- **Switch:** `member_run_holistic`, Off / On only. Off = no checkbox, no button, and both actions refuse.
- **Checkbox, "DIY Holistic Training":** `members.holistic_run_approved_at` / `_by` / `_log`, written only by `member_holistic_run_set` (any admin). Shown on the profile for the five Fusion types, in the Program Settings box (the old Tax Planning box, renamed for every member), under its Holistic Planning sub-section (`HOLISTIC_RUN_MEMBER_TYPES`, `utils/holistic-member-run.ts`). Unchecking stops new cases only.
- **+ Add Client:** `member_holistic_add_client`, for every member with the Holistic tab, and a trained member without it (`holisticMemberAccess`). `runs_by` = `vfo` or `member`. The first one creates the member's Holistic enrollment, as the tax form does. A client they already have, matched by email, is added to Holistic after a "Add them?" question. A client already in Holistic is refused, so a VFO Services case can't be taken over.
- **Bell:** when the member picks VFO Services, Tracy, Tray and Evan get "New Holistic client: <name>" (rule `MAP1_member_added_client`, Jake 2026-12-21, the same three as Tax). None for a DIY case.
- **Who runs it:** `clients.holistic_run_by_member`, NULL = VFO Services. Never `pf_member_number` (section 7).
- **MAP 1 step order:** `src/components/admin/map1/map1StepGate.js`, two of Tax's rules and its locked row (`LockedStepRow`, TrackKit). It is NOT behind the switch: it changes MAP 1 for the VFO Services team too, as Tax's order does. On screen only, the server still accepts the write.
- **Who is completing the tracking (decision 16):** worked out from `clients.holistic_run_by_member` on screen and in Client Overview (`overview-map1.ts`); an old saved answer (task 170) is ignored on the track. Partnership Fast Track has its own copy of this step and is unchanged. Two live clients had answered Member: their finished Initial Contact steps are hidden, not deleted.
- **Member sub-steps (decision 17):** `MAP1_SUB_STEPS` and `isMap1MemberStep` in `map1StepGate.js`, same list in `overview-map1.ts`. Saved answers stay in the database.
- **Risk profile (decision 18):** `utils/tax-plan-seed.ts` (`seedRiskProfile`) is deleted, with its two callers (`tax_start_plan`, the tax form's plan creation). Not behind the switch. At wrap-up correct GOTCHAS #261, `flows/tax-planning.md` "Risk profile seeding", `tables/tax.md` and the `tax_start_plan` row of the action catalog.
- **PF None (decision 19, Jake 2026-12-21):** the PF box (`clients.assigned_pf`) only ever names someone at VFO Services; `clients.pf_none` = None, allowed only while the member runs one of the client's cases (`msm_update_client` refuses it otherwise), set by the Direct tax finalize and by a DIY add with no PF. None opens the program tabs. Emails name the member on their own case (`utils/pf-name.ts` `pfNameFor`, tax sites switched; Holistic sites in step 4). Client Overview's owner column names the member on their case. Migration `20261221150000`.
- **Member runs MAP 1 (step 2):** `member_holistic_save_step` (the select steps), `member_holistic_pip_confirm` (the two confirmation emails), `member_holistic_pipfu_decision` (the decision; its agreement is sent by a direct call, `pipfu-decision.ts` `opts.sendAgreement`). All in `actions/clients/member-holistic-save-step.ts`, MEMBER_TIER2, switch On, the member runs the case. The emails send today's VFO Services wording until step 4 (Jake: fine while the switch is Off). On screen: `ClientTrackViewV2` `memberEdit` (`ClientDetail` `runsHolistic`). The two "Move to ..." steps stay the team's.
- **`msm_save_client_task` is ADMIN_ONLY since 2026-12-21 (Jake).** Before, a Tier 2 member's call was accepted on any step of their own clients. No member screen used it.
- **The member's bells:** `holisticPfRouting` (`constants/map1-pfs.ts`) sends every Holistic PF bell to the member's portal login on a case they run, with a member-portal link: client signed, paid, agreement declined, the reminder-ladder bells, the client's Yes / extra meeting, MAP 4 form submitted / not submitted (Tracy keeps her copy of those two). Only the paid bell was seen working.
- **Priced Undecided (decision 20):** `PIPDecisionForm.jsx` works out each level (`undecidedQuote`) and sends `form_data.quote`; `pipfu-decision.ts` checks it (`utils/map1-undecided-quote.ts`) and stores `pipeline_map1.undecided_quote`; on the client's Yes `pcadmin-final-decision.ts` writes that level's pricing and calls the agreement sender directly, then the FYI bell `MAP1_client_decided_yes_sent`. A failed send takes the pricing back off and raises the old action-required bell, so the pricing form shows. No quote (an email sent before this) = the pricing form, as before. NOT behind the switch.
- **Edit pricing (2026-12-22):** `map1_undecided_pricing_edit` (admin) and `member_holistic_pricing_edit` (the member's twin), `actions/pipeline/undecided-pricing-edit.ts`. Open while the Undecided email is out, priced and unanswered. Only the figures change; who pays, the reasons, the priorities and the offered levels stay as the email said. Saves send nothing. No new column: `undecided_quote` gains `sent` (each level's price as first emailed, kept through every edit) and `edited_at`. The agreement email's `[UPDATED_TERMS]` (`map1UpdatedTermsHtml`, Tax's wording) appears only when the price of the level the client chose changed; contribution, split and payment-plan edits say nothing, as the first email never quoted them.
- **The client's answer is latched** on "no answer yet" (`pcadmin-final-decision.ts`), so a double click sends one agreement, and it reads the quote as the answer lands.
- **"I have questions" (2026-12-22):** Tax's Undecided loop on `pipeline_map1`. The button on the Undecided email and its reminder opens `/decide?decision=Questions&q=<count>`; `automation_MAP1_question` (public, `c15_token`) saves the question and raises the action-required bell `MAP1_question_asked`; the reply box (`Map1QuestionThread.jsx`, PC Admin box) calls `map1_question_reply` (admin) or `member_holistic_question_reply` (the member), which emails `PCADMIN_question_reply` (+ member-pays version, both send straight away). Reminders pause while a question is open and restart from the reply. Limits, text cleaning and the thread's shape are imported from `utils/tax-rapid-route.ts`; the rest is `utils/map1-undecided-questions.ts`. Columns `undecided_questions`, `undecided_question_open_at`, `undecided_ladder_from_at` (migration `20261222130000`, which also adds the two emails and the bell rule). "Request Additional Meeting" still works from emails already sent. A stopped MAP 1 case refuses every link, Yes and No included, as a closed tax plan does (Jake 2026-12-22). NOT behind the switch.
- **PC Admin box:** "PF completed pricing" is not drawn or counted when the Undecided email was priced; the answers sit on the right.

### What is left in step 2

1. ~~Edit pricing~~ done, see above.
2. **"I have questions"** (decision 21): **done, passed by Jake 2026-12-22** as the member (Fred Diy), and the reminder check too: no reminder or bell while a question is open, the count restarts from the reply (an admin's reply), the reminder's button carries `q=2`, and the 4-day bell reaches the member's login with a member-portal link. Not click-tested: member-pays, a failed reply email, the Client Overview line.
3. **Regular Priorities**, then **PIP Meetings**: the member works them on their own case. **Regular, proposed 2026-12-22, not approved:** member-only twins of the seven admin writes (add a priority, its status, a step, the MAP 4 confirmation email, the MAP 4 meeting date, "Reached out?", rename a Custom specialist) in a new `actions/clients/member-holistic-regular.ts`, each proven from the session (switch On, own client, member-run, the track is that client's Regular one), and a `memberEdit` mode on `RegularPrioritiesTab`. **Two questions for Jake first:** (a) the member records MAP 2 to MAP 4 and "Email to VFO Specialist confirming outcome", while VFO Services keeps "Specialist confirms implementation completed", "Specialist confirms $ value" and "VFO-L confirms receipt of $ value"? (b) the member may add priorities, change their status and rename a Custom specialist?
4. **A "Member-run" label** for the team, on the client and in the lists.
5. **Gap:** if the agreement fails to send on a member-run case, the bell asks the member for the pricing form, which only an admin can open.
6. The two "Move to ..." steps stay the team's on a member-run case. Not decided by Jake.

### Testing and release notes

- **An emailed link must be opened on the dev server** (swap `https://staging.vfoportal.com` for `http://localhost:5173`) to reach your own test backend.
- **BoldSign signings and Stripe payments always reach the SHARED test backend**, which runs main. To test those, put the branch there and put main back afterwards (TEAM_RULES section 4). Main was put back on 2026-12-21.
- **On live, apply `20261222120000` (the agreement email) AFTER the backend is out,** or the literal `[UPDATED_TERMS]` reaches a client. Until this branch merges, a MAP 1 agreement sent on the test site from the shared backend or Paxton's copy shows it.
- **On live, apply `20261222140000` (the Undecided reminder's last line) AFTER the backend:** it names a button the old code does not draw.
- **On live, apply `20261222130000` ("I have questions") BEFORE the backend:** it adds columns the new code reads.
- **On live, apply the five `20261221` migrations before the backend and website go out:** the new code reads the new columns, and matches the renamed MAP 1 step by name.
- **These parts change things for every client at release, switch On or Off:** the step order, the hidden steps on VFOS cases, the risk profile, PF None's Direct tax names, the priced Undecided decision, Edit pricing, the agreement email's changes, and the admin-only step save.

## 4. The agreement

**The rule (Jake): do not rewrite the agreement. Swap words where it makes sense and leave everything else exactly as it is.**

Copy the six client-paid Holistic agreements (`agreement_templates` 1 to 6: Lite, Core and Max, each quarterly and one payment) into six NEW member-run rows, then make only these three changes. The same three lines appear in all six, checked against live 2026-12-21.

| | Now | Member-run version |
|---|---|---|
| 1 | "...this Agreement defines the services we will perform for you as well as your responsibilities under this Agreement." | The same sentence, unchanged, followed by one new sentence: **"Your planning will be led by [MEMBER_NAME], working together with VFO Services."** |
| 2 | "**VFO Liaison** discusses priorities with Specialists" | "**[MEMBER_NAME]** discusses priorities with Specialists" |
| 3 | "**Proactive Coordinator** coordinates where "deeper dive" required (setting meetings and obtaining more information)" | "**[MEMBER_NAME]** coordinates where "deeper dive" required (setting meetings and obtaining more information)" |

**Stays word for word:** the rest of the opening, the service level lists, fees and payment terms, Unanticipated Services, Indemnification, the four initialed promises, the acknowledgment, and Anton's signature block for VFO Services.

For the build:
- `actions/pipeline/contract-send-agreement.ts` picks a row by service level, payment plan and `payer_type`. The unique key ignores `active`, so the new rows need their own value there (for example a new `payer_type`).
- The new sentence can move the signature and initial boxes down the page. Check `field_map` on a real PDF for all six.
- The sample agreements attached to the "undecided" email are fixed PDFs in the `map1-agreements` bucket. Member-run needs its own copies with the same three changes.
- `[MEMBER_NAME]` is the member's real name. Never leave it blank: Direct tax drops the member when their agreement-name choice was never set, and that must not happen here.

## 5. The emails

**The rule (Jake): do not rewrite the emails. Swap words where it makes sense and leave everything else exactly as it is.** The email should read as if the member wrote it.

### The standard swaps

| Now | Member-run version |
|---|---|
| "we", "our" and "us" when it means the planning team | "I", "my" and "me" |
| "we" when it means the member and the client together ("what we discussed") | leave it |
| "we" about payments and Stripe ("we never see or store your payment details") | leave it: VFO Services takes the payment |
| "your Proactive Planning Team" | "me" |
| "[PF Name], your Proactive Facilitator" | "me" |
| "Tracy Miller (VFO Liaison)" | "I" |
| "VFO Services" as the membership, the agreement or who a check is payable to | leave it |
| Sign-off "VFO Services - Proactive Coordinator Team" | the member's name |

### Every email, and the lines that change

26 client emails. **These swaps are proposed. Jake has not approved them.** Every email also gets the member's sign-off. Anything not listed stays as it is.

**Meetings and decision** (existing group: MAP 1)

| Email | Now | Member-run version |
|---|---|---|
| `PIP_meeting_confirm` | Subject: Meeting with the Proactive Planning Team | Meeting with [Member Name] |
| | Thank you for taking the time to meet with your Proactive Planning Team. It was a pleasure, and we're delighted | Thank you for taking the time to meet with me. It was a pleasure, and I'm delighted |
| | We look forward to ..., where the team will concentrate on | I look forward to ..., where we will concentrate on |
| `PIP_meeting_declined` | Subject: as above | Meeting with [Member Name] |
| | meet with your Proactive Planning Team. We understand ... and we wish you well | meet with me. I understand ... and I wish you well |
| `PCADMIN_followup\|Undecided` | Subject: as above | Meeting with [Member Name] |
| | Partners in Planning Meeting with [Meeting Attendees] | Partners in Planning Meeting with me |
| | We understand that you are undecided | I understand that you are undecided |
| | We outlined the following / We have also attached | I outlined the following / I have also attached |
| | Once we know your decision, we will contact you | Once I know your decision, I will contact you |
| | If we don't hear from you within 14 days, we will assume ... re-engage with us | If I don't hear from you within 14 days, I will assume ... re-engage with me |
| | reach out to [PF Name], your Proactive Facilitator | reach out to me |
| `PCADMIN_followup\|No` | Subject: as above | Meeting with [Member Name] |
| | Meeting with [Meeting Attendees] | Meeting with me |
| | We understand ... we hope that you found | I understand ... I hope that you found |
| | email [PF Name] or [Member Name] | email me |
| | We also attach a link | I also attach a link |
| `PIP1_reconfirmation\|No` | Subject: as above | Meeting with [Member Name] |
| | We understand ... we hope that you found | I understand ... I hope that you found |
| | email [PF Name] | email me |
| `CONTRACT_pcadmin_undecided_reminder` | We hope you're doing well ... the email we sent | I hope you're doing well ... the email I sent |
| | reach out to [PF Name], your Proactive Facilitator | reach out to me |

**Agreement and payment** (existing group: MAP 1)

| Email | Now | Member-run version |
|---|---|---|
| `CONTRACT_agreementsent\|Yes` | Meeting with your Proactive Planning Team: [Member Name] and [PF Name] | Meeting with me |
| | We understand that you have decided to move forward with our [Service Level] Membership | I understand that you have decided to move forward with the [Service Level] Membership |
| | We attach a copy of our Engagement Agreement | I attach a copy of the Engagement Agreement |
| | We also attach a link | I also attach a link |
| | We are looking forward to working with you! | I am looking forward to working with you! |
| `CONTRACT_signing_reminder` | We hope you're doing well ... we're looking forward | I hope you're doing well ... I'm looking forward |
| | reach out to [PF Name], your Proactive Facilitator | reach out to me |
| `CONTRACT_paymentemail\|Yes` | please let us know in advance | please let me know in advance |
| `CONTRACT_payment_reminder` | We hope you're doing well | I hope you're doing well |
| | reach out to [PF Name], your Proactive Facilitator | reach out to me |
| `CONTRACT_confirmationemail\|ach` | is on its way to us | is on its way |
| `CONTRACT_confirmationemail\|ach_verify` | we will need to send you a fresh link | I will need to send you a fresh link |
| `CONTRACT_confirmationemail\|check` | sign-off only | |
| `CONTRACT_paidbycheck\|check` | we'll send your invoice and receipt | I'll send your invoice and receipt |
| `CONTRACT_checkreminder\|check` | We hope you're doing well | I hope you're doing well |
| `CONTRACT_invoicereceipt_email\|first` | We attach a copy invoice | I attach a copy invoice |
| | We can confirm that Tracy Miller (VFO Liaison) is now starting work | I can confirm that I am now starting work |
| | please do not hesitate to email us | please do not hesitate to email me |
| `CONTRACT_invoicereceipt_email\|subsequent` | sign-off only | |
| `CONTRACT_installment_charge_failed` | we'll be happy to help | I'll be happy to help |

**Specialist meetings** (existing group: REGULAR)

| Email | Now | Member-run version |
|---|---|---|
| `REGULAR_map4confirm` | your continued engagement with your VFO Services team. We're pleased to confirm | your continued engagement with me and VFO Services. I'm pleased to confirm |
| | We look forward to speaking with you | I look forward to speaking with you |
| `REGULAR_map4declined` | with your VFO Services team. We understand | with me and VFO Services. I understand |
| | just let [PF Name] know. We look forward | just let me know. I look forward |
| `REGULAR_map4followup` | update us on your post-meeting thoughts | update me on your post-meeting thoughts |
| | Please let [PF Name] know | Please let me know |
| `REGULAR_map4reminder` | We hope you're doing well ... we haven't yet received ... we'd love to hear | I hope you're doing well ... I haven't yet received ... I'd love to hear |
| | reach out to [PF Name] | reach out to me |

**PIP Meetings** (existing group: PIP)

| Email | Now | Member-run version |
|---|---|---|
| `PIP_meeting_confirmation` | Subject: Meeting with the Proactive Planning Team | Meeting with [Member Name] |
| | Partners in Planning Meeting with: [Member Name] and [PF Name] | Partners in Planning Meeting with me |
| | They look forward to meeting on | I look forward to meeting on |
| | the Proactive Planning Team will discuss | we will discuss |
| `PIP_payment` | sign-off only | |
| `PIP_confirmation` | sign-off only | |
| `PIP_invoicereceipt_email` | sign-off only | |

### Wording that is in the code, not in a template

Changing the templates alone would miss these. Backend paths are under `supabase/functions/vfo-admin-api/actions/`.

| Where | Now | Member-run version |
|---|---|---|
| `pipeline/contract-send-agreement.ts` (~295) | Upon receipt of your payment, Tracy Miller (VFO Liaison) will begin working on your planning priorities | Upon receipt of your payment, I will begin working on your planning priorities (and the "first payment" version) |
| `pipeline/pipfu-decision.ts` (~196) and `pipeline/contract-revshare-sweep.ts` (~585), the button | Request Additional Meeting with Proactive Facilitator | Request Additional Meeting with [Member Name] |
| `pipeline/contract-paidbycheck.ts` (~160) | We'll also send a reminder | I'll also send a reminder |
| `src/pages/DecidePage.jsx` (~102, ~153) | your Proactive Facilitator | [Member Name] |
| `src/pages/Map4FormPage.jsx` (~104) | Our team will be in touch shortly | [Member Name] will be in touch shortly |

### For the build

- **Own group:** a new `pipeline` value for these templates, with its own heading on the Email Templates page.
- **Never fall back silently.** If a member-run template is missing, stop with an error. Do not send the VFO Services version.
- **Sign-off:** every sender adds `VFO_SIGNATURE`, and the delivery layer (`ensureSignature`) adds it again to any email without it. Both need a member-run option, or the VFO Services sign-off appears under the member's.
- **Who it goes to:** the client, with the member on Cc as today. Holistic senders use `getPfEmail`, which only knows VFO staff, so a member facilitator is dropped with no warning. Use `resolvePfEmail` or an equivalent.
- **Left alone:** emails to the member or the team, `CLIENT_portal_access` (already names the member), document requests, card update links, and the "member signing/paying on clients behalf" versions. `CONTRACT_confirmationemail|card` and `CONTRACT_invoicereceipt_email|failed` are not sent by any code today.
- **Existing typo:** `PIP_meeting_confirmation` starts "This **meeting** is to confirm". It should say "email". Ask Jake before fixing the existing one.
- **New wording still to write:** the first receipt email needs the Premium portal login paragraph that the tax one has. Show it to Jake.

## 6. The money

On a $2,600 fee:

| | VFO Services runs it, today | VFO Services runs it, switch on | Member runs it |
|---|---|---|---|
| Licence | none | $300 | $300 |
| Member | $1,300 | $1,150 | $2,300 |
| VFO Services | $1,300 | $1,150 | $0 |

- The $300 comes off payment 1 before the split. Payments 2 to 4 are split in full.
- Model to copy: tax's `licence_disbursement`, `grantTaxLicence` and `revshareBaseFor` in `utils/client-portal-licence.ts`. It is written for tax, so Holistic needs its own source and its own sums.
- The licence is 12 months of the Premium portal. It follows the existing rules when the client already has one from tax planning or a $25 month.
- **Everything that works out the split must know about the $300:** `contract-revshare.ts`, `contract-revshare-sweep.ts`, `payments/normalize.ts`, `payments/all-payments-load.ts`, `holistic/load.ts`, `utils/money-mapping.ts`, `utils/profit-loss.ts`, and on the website `holisticShared.jsx`, `Map1PricingSplitCard.jsx`, `AutomationPanel.jsx`, `PaymentsTable.jsx`.
- **Trap:** `holisticShared.jsx` reads a member share of 100 or less as a percentage. The payout code never does.
- **Refund is new work.** Holistic has no refund today: a refund made in Stripe only raises a bell. The member may already have been paid, so getting their share back has to be designed. Ask Jake first.

## 7. Access and traps

- **Who runs the case must be stored for Holistic only.** Direct tax stores it on the client (`clients.pf_member_number`), which covers every program that client is in. That is why Direct is for new clients only. Copying it would hand the member the client's tax case too (assumption E).
- **Access pattern to copy:** `utils/tax-direct-member.ts`. Member-only copies of the actions, each checking that the client belongs to the member and that the case is member-run. The admin actions stay admin-only.
- **On screen:** `ClientDetail.jsx` shows MAP 1, Regular and PIP Meetings read-only to members. Each needs the same "member can edit this step" mode Tax Priorities has.
- **Silent failure to avoid:** `pipfu-decision.ts` sends the agreement by calling another action with the caller's own login, and never checks the reply. For a member that call would be refused and no agreement would go out. Check `pcadmin-pricing.ts` and `pcadmin-extra-meeting.ts` for the same thing.
- **Bells** for a member-run case go to the member's login. Tax does this in `utils/tax-notify.ts`.
- **Members can't start a Holistic client today.** They can add a client, but only an admin can put it in the program.
- Tier 1 members and mirrored clients never get member-run access.

## 8. Still to ask Jake

1. The refund rules (decision 12), when step 7 is reached.
2. When a client replies to one of these emails, should it go to the member? Today replies go to the AIPC mailbox.
3. The source slides for the branded presentation (step 6).
