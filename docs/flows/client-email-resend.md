# Re-send client emails

The small **Re-send email** button on the client-email step a case is at, in Tax, MAP 1, PIP Meetings, Regular Priorities (MAP 4), Partnership Fast Track and Tailored Route for Accountants. It sends the same email again, and nothing else about the case changes. MAP 1 also has its own **Re-send agreement** for an agreement that can no longer be signed. Built 2026-12-22 (Portal Backlog #20, spec [specs/client-email-resend.md](../specs/client-email-resend.md)). *(v: 2026-12-22)*

## Who sees it

- **The switch:** `client_email_resend` ([feature-switches.md](feature-switches.md)), Off / On only, card *Re-send client emails*. Off means no button anywhere, both actions return an empty list or refuse, and every screen and first send is exactly as before. The migration adds it Off.
- **Admins** see it in every tracker above.
- **A member** sees it only on their own plan with `tax_route = 'direct'`, on every Tax email in the map, including the ones the tax planner sent. They use the Direct twins.
- **Nobody else:** not a member on a classic plan, a mirrored member, a tax planner or a client. The plain actions are `ADMIN_ONLY_ACTIONS`, are not on the tax planner allowlist, and check for an admin again in the handler.

## How it decides

The one rule lives in `utils/client-email-resend.ts` (`RESEND_MAP`). The website draws a button only where `client_email_resend_options` returns one, so no tracker has its own copy of the rule. Each entry gives:

- `sentAt`: when the email went out. Null means it was never sent, so there's no button.
- `hidden`: the step that makes the email out of date is done. That isn't always the next row on screen. An email with no later step, such as a decline or refund, keeps its button for good.
- `needsLivePlan`: the email carries a link or decision buttons. On a paused, stopped or completed tax plan, or a MAP 1 case that is stopped or whose client is marked lost, those pages are closed, so there's no button.
- `blocked`: an outside check, such as BoldSign saying the agreement can no longer be signed. While Tax's or MAP 1's **Re-send agreement** shows, **Re-send email** does not.
- `send`: the email's own build-and-send function. The step that first sends the email calls the same function, never the step's action (several actions refuse a second send, and others move the case on).
- `restart`: the reminder-ladder reset applied after a good send. The client reminder falls due 2 business days later and the PF notice 4, using the configured delays. The step's date moves to the re-send date, and the record keeps the earlier date as `first_sent_at`. Steps with no ladder, such as meetings and invoices, keep their date.

**Keys** (scope, then `email_key`):
- **tax** (`client_tax_plans.id`, 25 emails):
  - Stage 1: `tax_tpom_booked`, `tax_rapid_confirmed`, `tax_decision_undecided`, `tax_decision_rapid`, `tax_question_reply`, `tax_agreement`, `tax_payment_link`, `tax_check_instructions`, `tax_detailed_meeting`, `tax_decision1`, `tax_implementation_decision`.
  - Stage 2: `tax_tpom_declined`, `tax_decline`, `tax_payment_confirmation`, `tax_retainer_docs`, `tax_postreview_confirmed`, `tax_refund_request`, `tax_refund_processed`, `tax_final_retainer_receipt`, `tax_implementation_proceeding`, `tax_not_implementing`, `tax_implementation_confirmation`, `tax_implementation_receipt`, `tax_deposit_refund`, `tax_stop_no_deposit`.
- **map1** (the CLIENT id, 12 emails): `map1_pip1_confirm`, `map1_pipfu_confirm`, `map1_decision_undecided`, `map1_agreement`, `map1_payment_link`, `map1_check_instructions`, `map1_pip1_declined`, `map1_pipfu_declined`, `map1_decision_no`, `map1_final_no`, `map1_payment_confirmation`, `map1_first_invoice`.
- **pip** (`client_priority_tracks.id`, 4 emails): `pip_meeting_confirm`, `pip_payment_link`, `pip_confirmation`, `pip_invoice`.
- **regular** (`client_priority_tracks.id`, 3 emails): `regular_map4_confirm`, `regular_map4_followup`, `regular_map4_declined`.
- **pft** (the CLIENT id, so the accountant; Partnership Fast Track and Tailored share it, 9 emails): `pft_meeting1_confirm`, `pft_meeting2_confirm`, `pft_meeting3_confirm`, `pft_decision`, `pft_question_reply`, `pft_meeting1_declined`, `pft_meeting2_declined`, `pft_meeting3_declined`, `pft_decision_no`.

**Why MAP 1 and PFT use the client id:** `pipeline_map1` and `pft_engagement` keep one row per client, and they are only made part way through (MAP 1 at the PIP Follow-Up decision, PFT at Meeting 2), after the first meeting emails have gone.

**Questions (spec rule 13):** while a client's or accountant's question waits for a reply, the decision email has no button. Once the reply goes, the button is on the reply, which carries the decision buttons again. Once the client or accountant answers, the reply loses it too.

**Out of scope:**
- **Emails that aren't a step's:** questions for the client, plan stop / pause / next tax year, the tax deposit and new-case emails.
- **Automatic reminders.**
- **Internal emails:** CEO countersign, revenue share, Tracy's new case, planner emails, `TAX_presentation_link`.
- **Other programs and buttons:** SDP ATSG, the onboarding pipelines, and Accounting's own "Resend email" buttons.
- **MAP 1's later quarterly receipts** (payments 2-4). They have no step row, so whether they get a re-send is still an open question for Jake.
- **MAP 1's question reply.** It waits on the member-run Holistic branch (#806); both are tracked in #812.

## What a re-send does

`client_email_resend { scope, scope_id, email_key }` (or the Direct twin `{ tax_plan_id, email_key }`) runs these checks in order:
1. The switch is on.
2. The caller's role is allowed.
3. The key is in the map for that scope.
4. The row is read again (`resendRefusal`):
   - The email was sent.
   - Its step isn't hidden.
   - The plan is live, if the email needs it.
5. The outside `blocked` check passes.
6. It claims the email. Nobody may have re-sent it in the last 2 minutes, and it inserts a `client_email_resends` row with status `sending`. A unique index allows only one `sending` row per email, and the code treats a `sending` row older than 5 minutes as failed.

Then it calls `send`. On success it applies `restart` and marks the row `done`. On failure it puts back any columns the send itself wrote (`sendWrites`), leaves the clock alone, marks the row `failed` with the error, and returns that error.

- **The email itself:** the same template, slot, typed message, links, tokens and attachments. To, Cc and Bcc are worked out again, so a corrected address is used, and a member-signing or member-paying case still goes to the member. Send or Draft follows the template's own `send_mode`; the pop-up says which, and on Draft the button reads **Create new draft**.
- **Never:** a new BoldSign document, checkout token, invoice or receipt number, charge, refund, answer, price, status or bell.
- **Tax agreement:** `automation_TAX_sendagreement` with `redraft_email` is called in-process. It uses the same BoldSign document and gives a new link for the same signer.
- **Invoices and receipts:** the PDFs already in Drive are attached. If a file can't be read, nothing is sent.
- **Typed reasons:** a decline or refund written from a reason the admin typed is re-sent from `client_email_reasons` (`utils/client-email-reasons.ts`). The step that first sends the email saves the reason, one row per case and email, and a later one replaces it. Those emails are TPOM declined, Deposit refunded, PFT Meeting 1 declined by the member, PFT declined by ERT, and an asked-for deposit refund (saved even with no reason). An email sent before 2026-12-22 has no saved reason, so it has no button.
- **Steps that record "sent" with no date** (`SENT_NO_DATE`, such as a team No at a decision) show "—" as the first-sent date.

## MAP 1 Re-send agreement

Admins only, with the switch on.
- **Status:** `map1_agreement_status_load { client_id }` returns `ended` as `expired`, `declined`, `revoked` or null. It is the MAP 1 version of `tax_agreement_status_load`, and returns null while the switch is off.
- **The row:** `ClientTrackViewV2` shows *Agreement expired / declined / withdrawn* and **Re-send agreement** (`AgreementResend.jsx`, which now takes its actions and ids as props) on both agreement routes (Yes, and Undecided then Yes).
- **The action:** `automation_CONTRACT_sendagreement` with `resend: true` follows Tax's rules:
  - The switch must be on, and an agreement must have been sent and not signed.
  - BoldSign must confirm the old agreement has ended: 409 if it can still be signed, 502 if BoldSign can't be read.
  - A stopped case or lost client is refused.
  - Double clicks: the action first claims a `client_email_resends` lock row (`map1_agreement`), so it can't make two agreements.
  - On success it stores the new `boldsign_doc_id`, sets `c17_followup_sent_date` to today, clears `c17_reminder_sent_at`, `c17_pf_notified_at` and `c17_pf_ack_at`, and clears the "agreement ended" bell.
  - Without `resend`, the action is unchanged.
- **The email:** `CONTRACT_agreement_resent` and its "(member signing/paying on clients behalf)" twin (migration `20261222130000`). Each database copies its recipients and Send / Draft setting from its own `CONTRACT_agreementsent|Yes` row. The re-sent agreement *email* (`map1_agreement` under Re-send email) always uses the `agreementsent|Yes` wording.

## Data

- **`client_email_resends`**, one row per re-send:
  - Columns: `scope`, `scope_id`, `client_id`, `email_key`, `template_name`, `sent_to`, `mode` (`sent` / `draft`), `status` (`sending` / `done` / `failed`), `error`, `first_sent_at`, `resent_by`, `resent_by_role`, `created_at`.
  - Security: RLS with deny-all.
  - Migration: `20261222120000`, which also adds the switch.
  - The button's hover text "Last re-sent … by …" reads this table.
- **`client_email_reasons`**: `scope`, `scope_id`, `email_key`, `reason`, `saved_by`, `created_at`. It is unique on (`scope`, `scope_id`, `email_key`), with RLS deny-all (migration `20261222170000`).
- Both are listed in [tables/documents.md](../tables/documents.md).

## Website

- **The button:** `src/components/shared/ResendEmailButton.jsx` holds the button and its `Modal` pop-up, plus `useResendOptions({ scope, scopeId, direct })`.
- **The trackers:** each one (`TaxPrioritiesTab`, `ClientTrackViewV2`, `PipMeetingsTab`, `RegularPrioritiesTab`, `PFTEngagementTrack`, `TailoredRouteTrack`, `PostMeetingDecision` / `DecisionQuestionRow`) loads the options with its data, and again after a step is saved or an email is re-sent. A failed load shows no buttons.
- **Placement:** the button sits in the row's right-hand control slot, left of the date (HOUSE_STYLE §6).
- **Direct members:** they call the `tax_direct_` twins, which are in `DIRECT_ACTION_MAP`.
- **First-sent date:** a step that keeps only a day shows that calendar day, not a day early in US time.

## Changing a mapped email

**Change a mapped email only in its shared send function**, the one both the step and `RESEND_MAP` call. Never put it inline in the step's handler. If you do, the first send and the re-send drift apart.

**A new client email on a step:**
1. Give it an entry in `RESEND_MAP`, with `sentAt`, `hidden`, `needsLivePlan` and `restart` if it has a ladder.
2. Move its send into a function the step and the entry both call.
3. Check that the first send is unchanged.

## Testing on the test site

- **Where emails go:** every email goes to the tester and sends at once, whatever its Draft / Send setting. Check Draft by the pop-up's wording only.
- **Local dev server:** it must run on port 5173-5176, the only local origins the backend's CORS allows. On any other port, signing in fails with "Failed to fetch".
- **A payment-confirmation button** only shows between a payment starting and clearing, and a test payment clears in seconds. To test it, clear the "paid" stamp for a moment and put it back after.
