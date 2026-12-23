<!-- From VFO Workbench card "Option to resend clients emails" (Portal Backlog #20), spec "Spec: Re-send client emails", copied 2026-12-22. -->

> **Build notes (2026-12-22, Paxton; the build differs from this spec here).** Current behaviour: [flows/client-email-resend.md](../flows/client-email-resend.md).
> - **Built in five phases, not two stages:**
>   1. The switch, table, button and actions, plus the Tax agreement and payment link.
>   2. The rest of Stage 1 Tax.
>   3. Stage 1 MAP 1, PIP, MAP 4, PFT and Tailored, plus MAP 1's Re-send agreement.
>   4. Stage 2: (a) Tax, with the reasons table; (b) MAP 1, PIP, MAP 4 and PFT.
>   5. The acceptance list.
>
>   One switch covers all of it, as specified.
> - **The typed reasons have their own table, `client_email_reasons`**, keyed like `client_email_resends`, rather than a column on each case row. A PFT Meeting 1 decline can happen before the `pft_engagement` row exists. An asked-for deposit refund saves a row even with no reason, so it can still be re-sent.
> - **MAP 1 and PFT re-sends are keyed by the client id**, not the case row: both rows are made part way through, after the first meeting emails.
> - **MAP 1 Re-send agreement's double-click guard** is a lock row in `client_email_resends` (`map1_agreement`). No new column.
> - **A stopped MAP 1 case or a client marked lost** gets no re-send of an email with a link, and no Re-send agreement.
> - **The re-sent MAP 1 agreement *email*** always uses the `CONTRACT_agreementsent|Yes` wording, whichever route first sent it. `CONTRACT_agreement_resent` is used only by Re-send agreement. Paxton approved its wording on 2026-12-22.
> - **Steps that record an email as sent without a time** show "—" as the first-sent date and store null. A team No at the PIP Follow-up decision is one: `c14_email_sent_at` is stamped only for Undecided, because the revenue-share sweep relies on it.
> - **A card first payment** never sent a MAP 1 payment confirmation email, so it has no button.
> - **Not built:**
>   - MAP 1's question reply. It waits on the member-run Holistic branch (#806).
>   - MAP 1's later quarterly receipts. That's still the open question for Jake below.
> - **"Not yet verified" below, settled:**
>   - MAP 1's "Decline email sent to client" row now shows done after a No, with its button.
>   - The PIP Follow-up decision rows now refresh straight after Submit.

# Spec: Re-send client emails
Source: Portal Backlog #20 (Holistic Planning), requested 11 Aug 2026; spec written with Paxton, 2026-12-22. Requester: Tracy. Updated 2026-12-22 with Paxton's answers.

## User story
As an admin (VFOS),
I want a small "Re-send email" button on the step a client is currently at,
so that I can send a missed or lost email again without redoing the step or writing it by hand.

As a member running my own Direct to Tax Planning case,
I want the same button on my own case,
so that I can get my client moving again without asking VFO Services.

## Goal
Put one small, consistent "Re-send email" button on every client-email step in the program trackers. It shows only while that email is the current one, asks before sending, and sends the same email again. Nothing else about the case changes. It ships behind a new feature switch that is **Off**, and is built in two stages.

## Scope
- In:
  - **Tax Planning** (program 4) and **Holistic tax** (program 1): `TaxPrioritiesTab`.
  - **MAP 1**: `ClientTrackViewV2`. **PIP Meetings**: `PipMeetingsTab`. **Regular Priorities / MAP 4**: `RegularPrioritiesTab`.
  - **Partnership Fast Track** and **Tailored Route for Accountants**: `PFTEngagementTrack`, `TailoredRouteTrack`, `PostMeetingDecision`. The accountant is the "client" here.
  - Every email a step sends to the client: meeting confirmations, decisions, agreements, payment links, payment confirmations, invoices and receipts, refunds and declines. The full list is the **Email map** below.
  - A **"Re-send agreement"** button for MAP 1, the same as Tax already has, for an agreement that can no longer be signed.
- Out:
  - Emails that don't belong to a step: questions for the client, plan status changes (stop / pause / next tax year), and the tax deposit and new-case emails.
  - Automatic reminder emails (they send themselves) and internal emails: CEO countersign, revenue share, Tracy new case, planner emails. `TAX_presentation_link` is also out, because it goes to the member.
  - SDP ATSG, Advisor / Accountant Onboarding and Specialist Onboarding.
  - Accounting's existing "Resend email" buttons (`OutstandingLinksPanel`). Unchanged.
  - Editing an email before it is re-sent. Changing a meeting date stays with "Reschedule".
  - Tax planners and their team members. They get no button on any case, Direct included.

### Build stages
Both stages sit behind the one switch, which stays Off until stage 2 is tested.
- **Stage 1:** the switch, the table, the button and pop-up, the two actions and their Direct twins, and the emails a client has to act on: meeting confirmations, Rapid Route confirmed, decisions and question replies, agreements, payment links, check instructions and the MAP 4 follow-up form. Also MAP 1's "Re-send agreement". These rows are marked **1** in the map.
- **Stage 2:** payment confirmations, invoices and receipts, refunds, other acknowledgements and declines, plus saving the typed decline reasons. Marked **2**.

## Behaviour
1. **Switch off** (the default): no button for anyone, the re-send actions refuse, and every screen and automatic email is exactly as today.
2. **When it shows.** The button appears once the step's email has gone out (or been drafted). It disappears when the step in the map's "Hidden once" column is done. Example: once the agreement is signed, its button is gone; when the payment link goes out, the button is on that row instead. "Done" means the step that makes the email out of date, which is not always the next row on screen. Revenue share steps never count.
3. An email with no step after it (a decline, a refund) keeps its button for good.
4. **Who sees it.** Admins, in every program above. A member, only on their **own** plan with `tax_route = 'direct'`, on every step in the Tax map, including emails the tax planner sent. Nobody else: not a member on a classic case, a mirrored member, a tax planner or a client.
5. **Confirm first.** Clicking opens a `Modal`, "Re-send this email?", with the subject, To, Cc and the date first sent. Cancel, ×, Escape or a click outside sends nothing.
6. **Send or Draft follows the template's own setting** (`email_templates.send_mode`):
   - Send: "This goes to the client straight away…", button **Re-send email**, then "✓ Email sent".
   - Draft: "This email is set to Draft. A new draft is made in Gmail, and the client gets nothing until someone opens it and presses Send.", button **Create new draft**, then "✓ Email drafted".
7. **Same email, current details.** It uses the same template, meeting slot, typed message, links, tokens and attachments as the first send. To / Cc / Bcc are worked out again, so a corrected client email address is used. When the member signs or pays for the client, it goes to the member, as the first one did.
8. **Nothing else happens.** "Re-send email" never creates a new BoldSign agreement, checkout token, invoice or receipt number, charge or refund. It never changes a step's answer, a decision, a price or a plan's status, and raises no new bell.
9. **Reminders restart.** Where the email has an automatic reminder, a successful re-send restarts it: the client reminder is due 2 business days from the re-send and the PF notice 4, using the delays already configured. A failed re-send changes nothing. The date shown on those steps (agreements, payment links, decisions) becomes the re-send date; the earlier date is kept in the re-send record. Steps with no reminder, such as meetings and invoices, keep their date.
10. **If the client has just moved on** (the page was open while they signed), nothing is sent. The pop-up says why, and the row refreshes when it closes.
11. **No double sends.** The button is disabled while sending. A second re-send of the same email within 2 minutes, from any screen or person, is refused: "This email was re-sent a moment ago."
12. **A tax plan that is paused, stopped or completed** shows no button on emails with a link or decision button, because those pages are closed. Its decline, stop and refund emails keep theirs.
13. **Questions.** While a client's or accountant's question is waiting for a reply, the decision email shows no button. After the reply goes out, the button is on the reply (it carries the decision buttons again) and no longer on the original email.
14. **Existing resend buttons stay, and no row gets two:**
    - "Resend request email" (tax returns; additional information).
    - "Resend payment request" (re-engaged plan).
    - "Re-send agreement" (`AgreementResend`, when BoldSign says the agreement expired, was declined or was withdrawn). While it shows, the new button does not. Tax's keeps working whether the switch is on or off.
15. Every re-send is recorded: who, when, which email, who it went to, and whether it was sent or drafted. Hovering the button shows "Last re-sent 12/22/2026 by <name>".
16. **MAP 1 agreement that can no longer be signed** (switch On, admins only). Under "Engagement agreement created and sent for signing" a row says "Agreement expired", "Agreement declined" or "Agreement withdrawn" with a **Re-send agreement** button. After a confirm, it makes a new BoldSign agreement with the same service level, fees and signer, emails the new link, and restarts the signing reminders. The old agreement stays closed. This is the only button in this spec that creates an agreement.

### Email map
This table is the rule for each email. "Hidden once" is the step that makes the email out of date.

**Tax (`client_tax_plans`)**

| Stage | Step | Template(s) | Hidden once | Reminder clock to restart |
|---|---|---|---|---|
| 1 | TPOM booked | `TAX_readyfortax3\|Yes` | "ROI Presentation" is done | none |
| 1 | Rapid Route confirmed | `TAX_readyfortax3\|Rapid` | the Rapid Route email is sent | none |
| 2 | TPOM declined | `TAX_readyfortax3\|No` | never | none |
| 1 | Decision: Undecided | `TAX_decision_undecided` | `tax_final_decision` is set | `tax_decision_email_sent_at`, `rapid_ladder_from_at` |
| 1 | Decision: Rapid Route | `TAX_decision_rapid` | `tax_final_decision` is set | same |
| 1 | Reply to a question | `TAX_decision_question_reply`, `TAX_rapid_question_reply` | `tax_final_decision` is set | same |
| 2 | Decision: No | `TAX_decision_decline` | never | none |
| 1 | Agreement sent | `TAX_agreementsent\|Yes` (and `\|skipped`), `TAX_agreement_resent` | `client_signed = 'Yes'` | `signed_followup_sent_date` |
| 1 | Payment link sent | `TAX_paymentemail\|Yes` | `retainer_status` is set | `payment_email_sent_at` |
| 1 | Paying by check | `TAX_paidbycheck\|check` | `retainer_status = 'succeeded'` | none |
| 2 | Payment confirmation | `TAX_confirmationemail\|ach`, `\|ach_verify`, `\|check` | retainer invoice sent | none |
| 2 | Retainer invoice + receipt | `TAX_invoicereceipt_email\|retainer` (and `\|reengage`) | detailed meeting confirmation sent | none |
| 1 | Detailed tax plan meeting | `TAX_highlevelmeeting_confirm\|Yes` | "Detailed tax plan presentation" is done | none |
| 1 | Client decision 1 | `TAX_postreview\|Continue`, `\|Undecided` (and `\|3pay`) | `post_review_client_decision` is set | `post_review_decision_email_sent_at` |
| 2 | Client decision 1 confirmed | `TAX_postreview_confirmed` (and `\|3pay`) | "Allocate to VFO Specialist" is done | none |
| 2 | Refund requested | `TAX_postreview_refund_request` | refund confirmed or cancelled | none |
| 2 | Refund processed | `TAX_refund_email\|Yes` | plan re-engaged, else never | none |
| 2 | Final retainer receipt | `TAX_invoicereceipt_email\|final_retainer` | "Allocate to VFO Specialist" is done | none |
| 1 | Implementation decision | `TAX_implementdecision\|Undecided`, `\|Proceed` | `implementation_final_decision` is set | `implementation_decision_email_sent_at` |
| 2 | Client chose Proceed | `TAX_implementdecision\|Proceeding` | `implementation_charge_status = 'succeeded'` | none |
| 2 | Not implementing | `TAX_implementdecision\|Not Implementing` | never | none |
| 2 | Implementation confirmation, receipt | `TAX_confirmationemail\|implementation`, `TAX_invoicereceipt_email\|implementation` | first Tax 6 step is done | none |
| 2 | Deposit refunded / stopped | `TAX_deposit_refund`, `TAX_stop_no_deposit` | never | none |

**MAP 1 (`pipeline_map1`)**

| Stage | Step | Template(s) | Hidden once | Reminder clock to restart |
|---|---|---|---|---|
| 1 | PIP 1 Confirmation Email | `PIP_meeting_confirm` | "PIP Initial presentation" is done | none |
| 1 | PIP Follow-up Confirmation Email | `PIP_meeting_confirm` | "PIP Follow up presentation" is done | none |
| 2 | Meeting declined | `PIP_meeting_declined` | never | none |
| 1 | Undecided | `PCADMIN_followup\|Undecided`, `PCADMIN_question_reply` | `c15_final_decision` is set | `c14_email_sent_at`, `undecided_ladder_from_at` |
| 2 | No | `PCADMIN_followup\|No`, `PIP1_reconfirmation\|No` | never | none |
| 1 | Agreement sent | `CONTRACT_agreementsent\|Yes` | `c17_client_signed = 'Yes'` | `c17_followup_sent_date` |
| 1 | Payment link sent | `CONTRACT_paymentemail\|Yes` | `pay1_status` is set | `pay1_email_sent_at` |
| 1 | Paying by check | `CONTRACT_paidbycheck\|check` | `pay1_status = 'succeeded'` | none |
| 2 | Payment confirmation | `CONTRACT_confirmationemail\|ach`, `\|ach_verify`, `\|check` | invoice sent | none |
| 2 | First invoice + receipt | `CONTRACT_invoicereceipt_email\|first` | an Allocation step is done | none |

**PIP, MAP 4, PFT and Tailored**

| Stage | Step | Template(s) | Hidden once | Reminder clock to restart |
|---|---|---|---|---|
| 1 | PIP Meeting confirmation email | `PIP_meeting_confirmation` | "PIP Meeting presentation" is done | none |
| 1 | PIP payment link | `PIP_payment` | `pip_payment_status` is set | none |
| 2 | PIP bank transfer confirmation | `PIP_confirmation` | `pip_payment_completed_at` is set | none |
| 2 | PIP invoice + receipt | `PIP_invoicereceipt_email` | never | none |
| 1 | MAP 4 confirmation | `REGULAR_map4confirm` | "MAP 4 meeting" is done | none |
| 2 | MAP 4 declined | `REGULAR_map4declined` | never | none |
| 1 | MAP 4 follow-up form | `REGULAR_map4followup` | `map4_form_submitted_at` is set | `map4_followup_sent_at` |
| 1 | PFT Meeting 1 / 2 / 3 confirmation | `PFT_meeting_confirm` | that meeting's own step is done ("Initial high level discussion", "Accountant Meeting 2 presentation", "Accountant Meeting 3 presentation") | Meeting 2 only: `discovery_email_sent_at` |
| 2 | PFT meeting declined | `PFT_meeting_declined`, `PFT_meeting1_member_declined`, `PFT_meeting_ert_declined` | never | none |
| 1 | Post Meeting Decision (PFT + Tailored) | `TRA_decision`, `TRA_question_reply` | `decision_response` is set | `decision_email_sent_at`, `decision_ladder_from_at` |
| 2 | Accountant chose No | `TRA_decision_no` | never | none |

"Restart" means: set the listed column(s) to now and clear that ladder's reminder-sent, PF-notified and PF-acknowledged stamps, as `automation_TAX_sendagreement` already does with `resend: true`. For the tax agreement also set `agreement_sent_at`, which is the date its row shows. Never move an invoice's sent stamp: MAP 1 dates a reissued invoice from it.

## Data
Checked on **VFO Staging**, 2026-12-22. Code read the same day from the `main` branch of both repos, level with `origin/main` for the backend.
- `portal_feature_flags` (`key`, `enabled_for_all`, `member_numbers`, `note`, …) holds the switches. `email_templates` holds `send_mode`, `to_list`, `cc_list`, `bcc_list`.
- Send / Draft on staging today: every active `PIP` and `REGULAR` template is Draft. `MAP 1` has 33 of 38 on Draft, including the agreement and payment link. All 9 `PARTNERSHIP_FAST_TRACK` are Send. `TAX` has 141 of 150 on Send.
- There is no general log of sent emails, so a re-send has to rebuild the email rather than replay a stored copy.
- Meeting slots are stored: `tax3_meeting_*`, `tax4_meeting_*`, `pip_scheduled_*`, and the step's `notes` for MAP 1, MAP 4 and PFT.
- **Typed decline reasons are not stored** for `TAX_readyfortax3|No`, `PFT_meeting1_member_declined` and `PFT_meeting_ert_declined` or `TAX_deposit_refund`. The stop reason is (`tax_stop_reason`).
- Staging has 3 live tax plans and **no Direct plans**, so testing needs one created.

Migrations:
1. Switch: insert `client_email_resend`, `enabled_for_all = false`, `member_numbers = '{}'`, `on conflict (key) do nothing`.
2. New table `client_email_resends`: `id`, `scope` (`tax` / `map1` / `pip` / `regular` / `pft`), `scope_id`, `client_id`, `email_key`, `template_name`, `sent_to`, `mode` (`sent` / `draft`), `status` (`sending` / `done` / `failed`), `error`, `first_sent_at` (as it stood before the re-send), `resent_by`, `resent_by_role`, `created_at`. RLS on with no policies (backend only). A unique index on (`scope`, `scope_id`, `email_key`) where `status = 'sending'` stops two clicks sending at once; a `sending` row older than 5 minutes is treated as failed.
3. (Stage 2) Somewhere to keep the typed reasons above, saved on the first send from now on. A decline sent before this ships has no stored reason, so it gets **no** button rather than an email with a gap in it.
4. New `email_templates` rows in `MAP 1`: `CONTRACT_agreement_resent` and its "(member signing/paying on clients behalf)" twin, modelled on `TAX_agreement_resent`. Recipients and Send / Draft setting are copied from `CONTRACT_agreementsent|Yes`. Suggested text:
   - Subject: `VFO Services Membership Agreement - [Client Name]`
   - Body: "Dear [Client First], The signing link we sent you for your VFO Services [Service Level] Membership Agreement can no longer be used, so we have prepared a new one for you. **Next Steps** 1) Your new agreement is ready: [ENGAGEMENT] 2) As soon as you have signed the agreement, you will automatically receive a separate email with a secure payment link to set up your first payment. This is hosted by Stripe - we never see or store your payment details. If you have any questions, please don't hesitate to reach out. We look forward to working with you!"

## API
In `vfo-edge-functions`, `supabase/functions/vfo-admin-api`:

**New actions**
- `client_email_resend_options` `{ scope, scope_id }` returns the emails that can be re-sent now: `[{ email_key, step, subject, to, cc, mode, first_sent_at, last_resent_at, last_resent_by, note }]`. Switch off = an empty list. The website draws only what this returns, so the "current step" rule lives in one place.
- `client_email_resend` `{ scope, scope_id, email_key }`. It never accepts a template name, address or text from the browser.
- Direct twins `tax_direct_email_resend_options` and `tax_direct_email_resend`, wrapped in `directMemberHandler`.

**Checks on every re-send, in order**
1. `featureEnabledGlobally(client_email_resend)`, else 403.
2. Role. The plain actions join `ADMIN_ONLY_ACTIONS` and are **not** in `TAX_PLANNER_ALLOWED_ACTIONS`. The twins join `TAX_DIRECT_MEMBER_ACTIONS`: own plan, taken from the session, and `tax_route = 'direct'`.
3. `email_key` is in the map for that `scope`.
4. Read the row again: the email was sent, its "Hidden once" step is not done, and the plan is live if the email carries a link. Otherwise 409 with a plain reason.
5. Agreements only: ask BoldSign (`boldSignDocumentStatus`). If the agreement has ended, 409.
6. Not re-sent in the last 2 minutes, and claim the `sending` row.

**Building the email**
- Keep the map in one file, `utils/client-email-resend.ts`: each entry has its key, sent test, hidden test, clock columns and builder.
- **Do not call the original actions to re-send.** Several refuse a second send ("Agreement already sent", "The decision email has already been sent"). Others change the case: `automation_TAX_readyfortax3` stops the plan on a decline, `automation_TAX_paidbycheck` starts a payment, and `automation_TAX_highlevelmeeting_confirm` resets a reminder and can bell the planner. Move each email's build-and-send part into a function that both the original action and the re-send call. The original must send exactly what it sends today.
- Tax agreement: reuse the `redraft_email` path in `actions/tax/send-agreement.ts` (same BoldSign document, new link for the same signer). MAP 1's `contract-send-agreement.ts` has no such path and needs the same one.
- Invoices and receipts: attach the PDFs already in Drive, never regenerate them. If a file cannot be read, send nothing and say so.
- Send through the existing `draftGmail` / `gmailDraftFetch`, so Draft / Send, the signature, retries, failure bells and the staging email guard all still apply.
- On success only: restart the clock, then mark the row `done`. On failure: mark it `failed`, leave the clock alone and return the error.

**MAP 1 "Re-send agreement"**
- New admin-only action `map1_agreement_status_load` `{ client_id }`, the MAP 1 version of `tax_agreement_status_load`: returns `ended` as `expired`, `declined`, `revoked` or null, and null when the switch is off.
- `automation_CONTRACT_sendagreement` gains `resend: true`, copying Tax's rules: the switch is on; an agreement was sent and is not signed; BoldSign confirms the old one has ended (409 if it can still be signed, 502 if BoldSign can't be read); and the re-send is claimed first so a double click can't make two. On success it stores the new `boldsign_doc_id`, sets `c17_followup_sent_date` to today, and clears `c17_reminder_sent_at`, `c17_pf_notified_at`, `c17_pf_ack_at` and the "agreement expired / declined / revoked" bell. Tax's `clearAgreementEndedBells` works on a tax plan, so MAP 1 needs its own.
- Without `resend`, the action behaves exactly as today.
- MAP 1 agreements print payment dates 2-4 counted from the day they are made, so a new agreement shows later dates than the old one. The real charge dates are set when the first payment is made, so nothing else needs to change.

## UI
In `vfo-react`:
- New `src/components/shared/ResendEmailButton.jsx`, with the confirm pop-up built on `shared/Modal.jsx`. Style `btnStep`, the same small grey button as "Reschedule". Sent / drafted messages use `useFlash`.
- **Placement** (HOUSE_STYLE §6): in the row's right-hand control slot, after the answer and "Reschedule", just left of the date. The date column, row name, "Emails" chip and chevron do not move. On a phone it sits under the step name with the other controls.
- `StepRow` / `SubStepRow` rows pass it as `children`. The bespoke rows in `TaxPrioritiesTab` place it inside `StepRight`; the `autoStep` helpers in Tax, MAP 1, PIP and PFT need a way to take it.
- Each tracker loads the options once with its data and again after any step is saved. A failed load shows no buttons and never blocks the page.
- Direct members: their screens draw many of these rows read-only, so the button must show on read-only rows too. Add both twins to `DIRECT_ACTION_MAP`.
- `AgreementResend.jsx` is written for a tax plan. Make it take its two actions and ids as props so MAP 1 uses the same component, and show it in `ClientTrackViewV2` on both agreement cascades (Yes, and Undecided then Yes). If the new MAP 1 template is on Draft, its confirm says a draft will be made.
- `FeatureSwitchesPanel`: a new card, *Re-send client emails*, Off / On only.
- Docs in the same change: `docs/flows/feature-switches.md` and the action catalog.

## Mockups
Design canvas: https://claude.ai/artifact/TykTMdkxD9VHNt8HRhuLjG
1. `TaxPrioritiesTab`: agreement out and not signed, button on the agreement row.
2. `TaxPrioritiesTab`: agreement signed, button now on the payment link row only.
3. Confirm pop-up, email set to Send.
4. Confirm pop-up, email set to Draft.
5. Pop-up when the client has already moved on.
6. MAP 1, PIP, MAP 4, PFT and Tailored rows, plus a decline email that keeps its button.
7. Member portal, Direct to Tax Planning case.
8. The same rows on a phone.
9. The re-sent agreement email (`TAX_agreementsent|Yes`).
10. `FeatureSwitchesPanel` card.
11. `ClientTrackViewV2`: MAP 1 agreement expired, with "Re-send agreement".
12. The new `CONTRACT_agreement_resent` email.

## Acceptance
Run after stage 1 for the stage 1 emails, and in full after stage 2.

On staging every email goes to the tester and is sent at once, whatever its Draft / Send setting. Check Draft there by the pop-up's wording only.

Switch and access
- [ ] After deploy the switch exists and is Off. No tracker shows the button, and calling `client_email_resend` directly is refused.
- [ ] Switch On: an admin sees the button in Tax, MAP 1, PIP, MAP 4, PFT and Tailored.
- [ ] A member sees it on their own Direct plan, and not on a classic plan or a mirrored client.
- [ ] A tax planner and a client see no button, and their direct API calls are refused. So is a member's call for another member's plan.

Current step only
- [ ] Tax: with the agreement out, its row has the button. After signing it is gone, and the payment link row has it. After payment starts, that one is gone too.
- [ ] Repeat for MAP 1. A meeting confirmation loses its button when the meeting step is marked done.
- [ ] A decline email still has its button after the page is reloaded.
- [ ] Leave the page open, sign as the client, then click Re-send: nothing is sent and the pop-up says why.

The email
- [ ] The re-sent email matches the first: subject, body, meeting slot, links and attachments. Each link opens and works.
- [ ] Change the client's email address, then re-send: the pop-up shows the new address.
- [ ] A member-pays case goes to the member, not the client.
- [ ] Re-sending an agreement creates no new BoldSign document. Re-sending an invoice creates no new number.
- [ ] Before and after a re-send, the step's answer, prices, payment status and plan status are the same.
- [ ] A MAP 1 agreement (Draft) shows the Draft wording and "Create new draft".

MAP 1 "Re-send agreement"
- [ ] With an expired, declined or withdrawn MAP 1 agreement, the row and button show and "Re-send email" does not. Switch Off: neither shows.
- [ ] It makes one new agreement with the same service level and fees. Signing it moves the case on to the payment link as normal.
- [ ] While the old agreement can still be signed, the action refuses and makes nothing. Two clicks at once make one agreement.

Safety
- [ ] Double-clicking, or two admins clicking at once, sends one email.
- [ ] After a re-send the reminder and PF stamps are cleared and the clock column is now, and the step shows the re-send date. An invoice re-send leaves its date alone. After a failed one they are unchanged.
- [ ] Each re-send adds one `client_email_resends` row with the right person.
- [ ] Rows with "Resend request email", "Resend payment request" or "Re-send agreement" never show a second button.
- [ ] A paused tax plan shows no button on its payment link or decision email.

Regression and look
- [ ] The first send of each email in the map is unchanged, compared before and after the refactor.
- [ ] Dates still line up in every tracker with the button showing, on desktop and phone, light and dark.

## Open questions for Jake
1. Later MAP 1 quarterly receipts (payments 2-4) have no step row of their own, so they are left out for now. Should they get a re-send somewhere?

## Not yet verified
- That the BoldSign webhook picks up the new MAP 1 agreement with no change. It finds MAP 1 rows by `boldsign_doc_id`, so it should.
- The wording of `CONTRACT_agreement_resent`, which is new and needs approval.
- Live's Draft / Send settings. The counts above are staging's.
- The exact row where a few emails show: MAP 1's "Decline email sent to client" row is drawn as not done after a No, so it needs its real sent state before it can carry a button.
- Whether BoldSign keeps the first signing link working after a new one is issued for the same signer.
- How the agreement link renders in the live email (mockup 9 uses the MAP 1 link wording), and the phone layout in mockup 8, which was drawn from the code comments.
