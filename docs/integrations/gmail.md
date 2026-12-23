# Gmail integration

A single Google OAuth client (`GMAIL_CLIENT_ID` + `GMAIL_CLIENT_SECRET` + `GMAIL_REFRESH_TOKEN`) authorizes access to **Gmail, Google Sheets, and Google Drive** APIs. Every automation that produces an email creates a **Gmail draft** (not a sent message) — a human still has to open the draft and click Send.

## Env vars

| Var | Purpose |
|---|---|
| `GMAIL_CLIENT_ID` | Google OAuth client ID |
| `GMAIL_CLIENT_SECRET` | Google OAuth client secret |
| `GMAIL_REFRESH_TOKEN` | Long-lived refresh token (offline access). Single token covers Gmail + Sheets + Drive scopes. |

The Gmail account behind the refresh token is **not visible from the codebase** — flagged. Drafts appear in whichever Gmail account holds the OAuth grant. Most automation code routes drafts via `From: VFO Services <aipc@vfo-services.com>` ([admin-api:4916](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts) — only the `automation_CONTRACT_sendagreement` action sets the From header; other handlers omit it, defaulting to the OAuth account's primary address).

## Token refresh pattern

Used identically in **9 different handlers** in admin-api. The pattern is:

```ts
const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    client_id: GMAIL_CLIENT_ID!,
    client_secret: GMAIL_CLIENT_SECRET!,
    refresh_token: GMAIL_REFRESH_TOKEN!,
    grant_type: "refresh_token",
  }),
});
const accessToken = (await tokenRes.json()).access_token;
```

> **Inefficiency observation (not a correction):** every handler that sends an email refreshes the token from scratch — there is no caching, even within a single chained automation. A typical contract+payment+receipt flow refreshes the token 5+ times in serial. Tokens are valid for an hour but always discarded.

## API endpoints used

### Gmail

| Endpoint | Method | When | Where (admin-api) |
|---|---|---|---|
| `https://gmail.googleapis.com/gmail/v1/users/me/drafts` | POST | Create a Gmail draft | lines 690, 848, 1039, 1609, 1638, 1788, 2161, 4055, 4303, 4543, 4929 |
| `https://gmail.googleapis.com/gmail/v1/users/me/drafts/r-8771745882155742140?format=full` | GET | **Debug fetch** of a hardcoded draft ID | line 2170 |
| `…/users/me/messages?q=subject:"<subject>" to:<email>` and `…/users/me/threads/<id>?format=metadata` | GET | **2026-09-15** — find the original invoice email's thread + its first `Message-ID`, to place the revised tax invoice as a reply in it (`utils/gmail-thread.ts`). The first READ of the mailbox the portal makes; the refresh token carries the scope (proven live). Failure → null → fresh email. |
| `…/users/me/messages?q=filename:"<file>.pdf" to:<email>&maxResults=10` | GET | **2026-09-23** — `utils/gmail-thread.ts` `findThreadByAttachment(accessToken, fileName, toEmail)`: finds a thread by the PDF it CARRIED rather than its subject (several emails to one person can share a subject — MAP 1's member-pays agreement email and its invoice/receipt email both read *"Meeting with the Proactive Planning Team - …"*). Returns the OLDEST matching thread, or null; the caller then builds reply headers with `threadReplyHeaders`. Used only by the MAP 1 invoice/receipt **reissue** (`automation_CONTRACT_invoicereceipt` `reissue: true`, searching `REC-….pdf`), which falls back to the subject search above when it returns null. |
| `…/users/me/drafts` with `message.threadId` | POST | **2026-09-15** — `gmailDraftFetch` / `deliverRaw` accept an optional `threadId`; with `In-Reply-To` / `References` in the raw message and the thread's subject, Gmail files the draft as a reply. A draft only threads onto a SENT message (drafts have no `Message-ID`). |

> **Dev artifact:** [admin-api line 2170](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts) reads back a draft with a hardcoded ID `r-8771745882155742140` immediately after creation, just to log the multipart structure. This appears to be leftover debug code — it always fetches the same (now-stale) draft. Flagged in [03-edge-functions.md](../architecture/03-edge-functions.md).

### Sheets and Drive

See [google-sheets.md](google-sheets.md) and [google-drive.md](google-drive.md). Both use the same access token from the same refresh.

## Draft message construction

All drafts are built as **RFC 2822 raw messages**, base64url-encoded into the `message.raw` field. Two patterns:

### Single-part HTML (most automation emails)

```ts
const headers = [
  `To: ${toEmail}`,
  ccEmails.length ? `Cc: ${ccEmails.join(", ")}` : "",
  bccEmails.length ? `Bcc: ${bccEmails.join(", ")}` : "",
  `Subject: ${emailSubject}`,
  "MIME-Version: 1.0",
  "Content-Type: text/html; charset=UTF-8",
].filter(Boolean).join("\r\n");

const rawEmail = `${headers}\r\n\r\n${emailBody}`;
const encodedEmail = btoa(unescape(encodeURIComponent(rawEmail)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
```

### Shared draft helper + RFC 2047 subject encoding (`utils/gmail-draft.ts`)

The newer handlers (Specialist Onboarding chain, the Phase D card-update email, the New Model Sale team email) build drafts via the shared [`utils/gmail-draft.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gmail-draft.ts) helpers — `getGmailAccessToken()` (the token-refresh pattern above) + `draftGmail({to, subject, htmlBody, cc, bcc, attachments})` (builds the RFC 2822 raw message, single-part or multipart-with-PDF, and POSTs `drafts.create`).

`draftGmail` runs the **subject** through an **RFC 2047 encoded-word** helper, `encodeHeaderWord()` ([gmail-draft.ts:21-25](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gmail-draft.ts)):

```ts
function encodeHeaderWord(s: string): string {
  if (/^[\x00-\x7F]*$/.test(s)) return s;            // pure-ASCII → unchanged
  const b64 = btoa(unescape(encodeURIComponent(s))); // UTF-8 bytes → base64
  return `=?UTF-8?B?${b64}?=`;                        // RFC 2047 encoded-word
}
```

Email headers are ASCII-only, so a non-ASCII subject (e.g. an em dash "—") would otherwise arrive as mojibake (`â€"`) in the client. ASCII subjects pass through byte-identical; only non-ASCII ones get wrapped. **Only the subject is encoded** — the HTML *body* already declares `Content-Type: text/html; charset=UTF-8` and carries UTF-8 directly. The older inline single-part pattern above does **not** apply this (it predates the helper); subjects there are assumed ASCII.

### Multipart with PDF attachments (`automation_CONTRACT_invoicereceipt`)

[Lines 2122-2159](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts):

```
Content-Type: multipart/mixed; boundary="vfo_boundary_<timestamp>"
--<boundary>
Content-Type: text/html; charset=UTF-8
<emailBody>
--<boundary>
Content-Type: application/pdf; name="<invoice>.pdf"
Content-Disposition: attachment; filename="<invoice>.pdf"
Content-Transfer-Encoding: base64
<base64 PDF>
--<boundary>
Content-Type: application/pdf; name="<receipt>.pdf"
Content-Disposition: attachment; filename="<receipt>.pdf"
Content-Transfer-Encoding: base64
<base64 PDF>
--<boundary>--
```

PDFs are fetched from Google Drive (via `?alt=media`) and inlined as base64 in the same multipart message — they're not just Drive links.

## Recipients pattern

Every automation email follows the same routing:

```
toEmail   = isSandbox ? sandboxEmail : <real recipient (typically client.email)>
ccEmails  = isSandbox ? [] : dedupeEmails([<member email, PF email, ...additionalContactCc>, ...tplCc])
bccEmails = dedupeEmails(tplBcc)   // from the template's bcc_list; [] in sandbox
```

In sandbox mode, ALL emails go to a single `pipeline_sandbox_config.sandbox_email` with no CC/BCC.

**Recipients are template-driven too (2026-07-03).** `email_templates.to_list` / `cc_list` / `bcc_list` hold a mix of raw emails and UPPERCASE role tokens (`CLIENT`, `MEMBER`, `ASSIGNED_PF`, `SPECIALIST`, `ADVISOR`, `ACCOUNTANT`, `TAX_PLANNER` (added 2026-07-22; **widened 2026-09-16 to resolve to TWO people — the plan's allocated tax planner AND its allocated team member**, via `taxPlanPeopleEmails(supabase, plan)`, chip label *"Tax Planner + allocated Team Member"* via `ROLE_LABELS`; a tax handler MUST pass `TAX_PLANNER` in its `resolveTemplateRecipients` ctx or the chip silently no-ops — gotcha #266; sandbox suppresses all Cc, so since v855 read the `sandbox: would have sent` log line instead), `TEAM_MEMBER`, `TEAM` = everyone on the **Team Notification Emails** list (`team_notification_recipients`, Automation & Config, since 2026-11-02 — every `allowed_admins` row before; a failed read falls back to that),  `RECIPIENT` = the handler's built-in target, and — added 2026-10-02 — `FACILITATOR` (the program's Proactive Facilitator) + `ASSIGNED_MSM` (the member's assigned MSM), which **only the `TRAINING` roleplay handler supplies** in its ctx; the frontend `src/components/shared/templateMeta.js` `ROLE_LABELS` gained both, so the Email Editor's recipient picker offers them on EVERY template, where they are inert (#324/#424)), edited as chips in the Email Templates tab. Every templated handler resolves them per-send via `utils/email-recipients.ts resolveTemplateRecipients(supabase, tmpl, ctx, isSandbox, sandboxEmail, extraCc?, options?)` — the handler supplies `ctx` (which email each token means for THIS send); tokens with no ctx value are skipped; an empty resolved To falls back to `ctx.RECIPIENT`, so an email can never go unaddressed; sandbox still reroutes everything to the sandbox address with no Cc/Bcc. The old hardcoded counterparty Cc arrays (member/PF/tracy@vfo-services.com) were REMOVED from handlers — that routing now lives in the seeded template config (migration `email_templates_recipient_seeds`). Per-client Cc is appended through the same call's `extraCc` parameter — see the Additional Contacts paragraph below. The legacy `templateRecipients()` remains only for unwired hardcoded emails.

**A ctx value may be an ARRAY as of 2026-09-16.** `RecipientCtx` is `Partial<Record<string, string | string[] | null | undefined>>`; `resolveList` and the `RECIPIENT` fallback both flatten, so **any** role token can now address several people. `TAX_PLANNER` is the first to use it (planner + allocated team member). **When you widen a token this way, widen EVERY producer of it in the same change** — census them by grepping the single helper they all call, never by reading template rows — and check the bell side too: `notifyByRule`'s `dynamic` map already accepted arrays, so emails and bells drift apart silently (gotcha **#503**).

**Recipient resolution has a PER-CLIENT leg as of 2026-08-20 (v767–v771) — `resolveTemplateRecipients`'s 6th `extraCc` parameter.** Handlers pass `loadAdditionalContacts(supabase, clientId).ccList` — the `client_contacts` rows an admin flagged `cc_on_emails` — so a second person on the client's side is Cc'd on **every** client-facing email for that client, from the profile rather than from a form. **53 call sites in 45 files** at ship; the loader never throws, and because the Cc goes through the same `extraCc` parameter it inherits sandbox suppression, To-collision filtering and `dedupeEmails`. A companion `withGreetingNames` folds greeting-flagged contacts' first names into the **`[Client First]` body token only** (*"Dear Dane and Veronica,"*) — never `[Client Name]`, never a subject. **Login-setup and password-reset emails are permanently excluded** (a credential link is not something a Cc contact is entitled to), and so are the planner-facing assess-reminder tiers.

> **THE RULE SINCE 2026-08-27 (v798): an additional-contact Cc rides ONLY on an email actually addressed TO the client — and so does the `CLIENT` role token itself.** The moment the To flips to the member, the client's whole side of the recipient list drops out. Two shapes carry this. (a) **Member-pays-on-behalf**: **26 `resolveTemplateRecipients` sites across 25 files** (17 tax actions + 8 pipeline actions) pass `CLIENT: memberPays ? undefined : clientEmail` **and** an empty `extraCc` when the member pays, so the client is on neither To nor Cc. (b) **`tax/presentation-sweep.ts`**, which is addressed to the member by design: it now loads the contacts only when `member.email` is missing and the To falls back to the client. Both **REPLACE the 2026-08-20 decision** that kept them wired on the reasoning that the client remains the *subject* of the email — being the subject is no longer enough, being the To is. **The member-pays template rows still list `CLIENT` in `cc_list` and that was deliberately not edited: the entry is inert because the handler no longer resolves the token (#324), and it must not be read as proof the client is Cc'd.** Note the whole rule is unobservable in sandbox, which suppresses every Cc.

**And a PER-MEMBER leg as of 2026-09-16 — resolved CENTRALLY, inside `resolveTemplateRecipients` itself.** After the real To/Cc/Bcc are computed, `loadMemberContactCc` appends the flagged `member_contacts` rows of **any member whose own email already landed in To or Cc** (never Bcc — a hidden member stays hidden). **No handler was changed and no handler can forget it**, which is the whole structural difference from the client leg above. The compare on `members.email` is case-insensitive in JS (36 rows are mixed-case); the loader never throws. **Opting out is an explicit flag:** the new 7th `options` parameter's `{ skipMemberContacts: true }`, set on exactly the five credential handlers (`login-setup/send-email.ts`, `login-setup/request-reset.ts`, `advisor/login-setup-email.ts`, `accountant/login-setup-email.ts`, `onboarding/login-setup-email.ts`) — a login link is not something a Cc contact is entitled to. Derive the set: `grep -rn "skipMemberContacts"`. The same `options` object carries **`ccCorporateLeadOf`** *(since 2026-10-07)* — a revenue-share payee's `member_number`; when that member is a Corporate Member, their LEAD's email (only — not the lead's own contacts) is added to Cc. Set at every member revenue-share email; see [flows/additional-contacts.md](../flows/additional-contacts.md#corporate-member-lead-cc-2026-10-07).

**THE SANDBOX RECIPIENT LOG (v855) — how to verify any recipient change without sending.** Sandbox reroutes the whole send, so a recipient change is invisible by construction (#324) and every feature in this section shipped unverifiable. `resolveTemplateRecipients` now resolves the REAL recipients FIRST and logs

```
sandbox: would have sent to=[…] cc=[…] bcc=[…]
```

before returning the sandbox shape. **Non-sandbox output is byte-identical.** Read `function_logs` for `sandbox: would have sent`. Gotcha **#505**.

Full mechanism, exclusions and the retired `extra_cc` predecessor → **[flows/additional-contacts.md](../flows/additional-contacts.md)**.

**⚠️ THE RESOLUTION CONTRACT, STATED PLAINLY — a role token does NOTHING without the handler (gotcha #324).** "Tokens with no ctx value are skipped" above is the single most consequential sentence on this page, and it is skipped **silently**: `resolveList` does `if (isRecipientRoleToken(entry)) { const email = ctx[entry]; if (email) out.push(…); continue; }` — no throw, no `console.error`, no counter. **A template can therefore look perfectly configured in the Email Templates tab and Cc absolutely nobody.** That is not hypothetical: both `CLIENT_PAYMENT_CONTINUATION` templates (**id 172 `setup_link`**, **id 209 `setup_link_reminder`**) listed `ASSIGNED_PF` + `MEMBER` in `cc_list` from the day they were created while **neither** handler passed those keys, so every payment-continuation email ever sent went To the client with an **empty Cc** — fixed 2026-08-03 in v696. Because **sandbox suppresses all Cc**, this class of bug is invisible in sandbox by construction and only ever observable on a live send.

**It recurred at PIPELINE scale, and that is the reason to audit rather than spot-check (2026-08-20, v766 — gotcha #424).** **Nine of the ten `PARTNERSHIP_FAST_TRACK` templates** (ids 104–110, 196, 197 — every meeting-confirm, meeting-declined, decision and reminder row) listed `MEMBER` in `cc_list` from the day they were seeded, and **no PFT handler had ever passed a `MEMBER` key**, so the connected member was never Cc'd on a single PFT email for the pipeline's entire life. Fixed by `memberEmailForClient` in `actions/pft/_shared.ts` (`clients.member_number` → `members.email`, errors degrade to `null`) plus `MEMBER:` at the four ctx sites — `decision-email.ts`, `meeting-email.ts`, and `sweep.ts`'s `sendDiscoveryReminder` + `sendFtReminder`. The tenth, `PFT_decision_undecided` (id 193), carries no `MEMBER` token and was correctly left alone. **The lesson beyond #324: when every template in a pipeline agrees, that is evidence of a shared code path, not evidence it is correct** — so when you touch one template, run `select template_name, to_list, cc_list from email_templates where pipeline='X'` against a grep of `actions/<pipeline>/` for each distinct token, in one pass.

Two rules follow:

- **To know who actually receives a templated email, read the HANDLER's ctx — not the template row.** The tab shows intent; the ctx map is the implementation. `grep -n "resolveTemplateRecipients" -A6` over the handler is the fastest check, and it must be repeated for **every** handler that sends that `template_name`.
- **Adding a role-token chip to an existing template is only half the change.** The other half is the ctx in each sending handler. The canonical fix shape is `MEMBER: member?.email` + `ASSIGNED_PF: getPfEmail(client.assigned_pf || "")` — **in a TAX handler, `ASSIGNED_PF: await resolvePfEmail(supabase, client)` instead (2026-09-18, #514: on a Direct plan the PF is the member, and the select must carry `pf_member_number` too, #448)** — which usually also means widening the handler's `clients` `.select()` to include `member_number, assigned_pf` and adding a guarded members lookup.

**`ASSIGNED_PF` has a second silent drop behind it.** [`utils/pf-emails.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/pf-emails.ts) is a **hardcoded four-name map** — `Evan Anderson` → `eanderson@vfo-services.com`, `Bridger Silvester` → `bsilvester@vfo-services.com`, `Lindsay Morris` → `lmorris@vfo-services.com`, `Jake Latham` → `jlatham@elitert.com` — matched on the exact display string and returning `""` on a miss. `""` is falsy, so it fails the very same `if (email)` guard: **a client whose `assigned_pf` is any other name, or blank, gets no PF Cc and nothing says so.** Adding a PF to the assignment dropdown without adding them to that map ships a half-working Cc on every pipeline at once.

**Blanket internal Cc: Tracy + Tray on four pipelines — and the address DIFFERS BY PIPELINE ON PURPOSE (2026-07-31 seeded, addresses corrected 2026-08-03; DML only — no code changed. Gotcha #326).** Every `email_templates` row in pipelines **`MAP 1` (34), `TAX` (59 — that pipeline serves BOTH Tax Planning program 4 and Tax Priorities/Holistic program 1), `PIP` (5)** and **`PARTNERSHIP_FAST_TRACK` (10)** — **108 templates, verified 108/108** — carries **`tnmiller@vfo-services.com`** (Tracy Miller) **and** **`tvaldes@vfo-services.com`** (Tray Valdés-Dennis) in `cc_list`, with **zero** leftover `@elitert.com` Tracy/Tray Cc in those four pipelines.

The 2026-07-31 pass originally seeded `@elitert.com` for both and counted 107 templates. Both facts have moved: an order-preserving in-place jsonb swap corrected the addresses on 2026-08-03 (TAX **id 148** `TAX_highlevelmeeting_confirm|Yes`, which carried a pre-existing `tnmiller@elitert.com` from before that pass, was swapped too), and the count is now 108 because TAX **id 211** `TAX_implementdecision|Proceeding` was seeded in between.

**The split that remains is DELIBERATE — the same person has two addresses depending on the pipeline, and unifying them is a regression, not a cleanup.** **45** templates OUTSIDE those four pipelines keep `@elitert.com`: `SPECIALIST_ONBOARDING` 27, `VFO_SPECIALIST_REVENUE` 9, `MEMBER_MEMBERSHIP_FEES` 8, `SPECIALIST_LICENSE_CONTINUATION` 1. (Those counts are net of four rows — 167 / 182 / 190 / 191 — that moved to the `@vfo-services.com` addresses because they belong to the auto-send nine below.) **Portal logins, `notification_rules` recipients and code constants** (`constants/tax-access.ts` `TAX_VIEWERS`, the various `*_EMAIL` aliases) **still use `@elitert.com` and were NOT touched — this was email Cc only** (#291: an address lives in four independent layers).

The original entries were appended skip-if-present, so a template that already named one was not duplicated. Nothing in the delivery path needed changing: `resolveTemplateRecipients` passes raw addresses through unchanged, `dedupeEmails` folds case-insensitive duplicates, a Cc already present in To is dropped, and sandbox sends suppress all Cc — so the only observable effect is live. **Adding a NEW template to any of those four pipelines does NOT inherit this** — the Cc lives in the row, so seed it explicitly or the new email goes out without them. In the same pass the typo address **`tracy@vfo-services.com`** (an address that does not exist — Tracy's real addresses are `tnmiller@vfo-services.com` on those four pipelines and `tnmiller@elitert.com` elsewhere) was removed from `cc_list` on ids **10 + 115** (`CONTRACT_invoicereceipt_email|first`) and **25 + 137** (`TAX_invoicereceipt_email|retainer`); **zero occurrences of it remain anywhere** in to/cc/bcc/body.

**The staging email guard (2026-11-02, `utils/staging-email-guard.ts`).** `gmailPostWithRetry` is the one function that writes to Gmail, and on every project that is not live it rewrites the message first:
- To / Cc / Bcc / Reply-To become ONE address: the TESTER (`stagingTesterFor`, re-ruled 2026-11-13), else `STAGING_EMAIL_TO` (the team inbox `staging@vfo-services.com`). The tester is, in order: **the admin or member who clicked** (carried across this backend's own service-role chain calls in the `x-vfo-staging-actor` header, which `index.ts` reads only beside the service-role key and only on staging — most clicks send their email from such a chain, e.g. the advisor No decision → `automation_ADVISOR_declineemail`); else (a sweep, a webhook, a public link) the owner of the test data the email is about — a recipient that is a made-up test address (a test client's tagged `jlatham+tax@…`, a `staging+10001-…` onboarding address, a `tp` / `tm` / `group` planner address), or a test record the email names (`Jake Tax Client`, `Anton Specialist`, `Paul Test Group 10011`…; since 2026-11-25 also any advisor, accountant or specialist onboarding an admin started by hand, owned by its `created_by` whatever address was typed, except one named exactly like an admin). **A real staff address never counts:** each test member's own email IS its owner's real login (since 2026-11-11 the whole team has one, 10003-10017), so the old rule — "a recipient that is a test member's login → its owner" — sent every staff To / Cc / Bcc the test email. Only an admin or a test member's own login is ever chosen, so a fake client typed with an outsider's address is never emailed;
- **No tester = not sent** (Jake 2026-11-13): the draft is made in the staging mailbox, addressed to the team inbox, and left in Drafts. A scheduled job about nobody's test data (the Friday arrears digest) reaches nobody, and the caller sees an ordinary success, so no failure bell;
- the subject starts `[TEST] `, and the body opens with a box naming who it would have gone to and why it came to you.

It fails closed: no inbox set, an unreadable message, or any Gmail call other than create / send a draft is refused. **On a guarded project every draft that has a tester is SENT the moment it is made** (`gmailPostWithRetry` follows the create with `drafts/send`; `maybeSendDraft` then does nothing), so each email really reaches the tester whatever the template's Draft/Send setting, and `draftOnly` is not honoured (`honourDraftOnly`). Live never calls the guard. Staging drafts and sends from its own account, `staging@vfo-services.com`, with its own Google Cloud project and OAuth client. **Live's drafts land in `aipc@vfo-services.com`** (Jake, 2026-10-31).

**Failures retry, then bell Jake (2026-10-21).** The three delivery functions (`draftGmail`, `gmailDraftFetch`, `deliverRaw`) and `maybeSendDraft` POST through `utils/delivery-failure-alert.ts gmailPostWithRetry`: a Gmail 429 / 5xx or a network error is retried twice (about 1.5 s, then 4 s, jittered); any other status fails at once. A draft that still is not created, or an auto-send that still fails (the draft stays in Drafts), raises one `FAILURE_email_delivery` bell to Jake naming the pipeline / template, the To and the error (deduped while unread). `getGmailAccessToken()` retries once and bells on a failed sign-in, and `renderHtmlToPdf` bells when its three attempts are spent. Before this a failure lived only in the function log (24 h) — #645. Caveats: a retried 5xx can leave a duplicate DRAFT (only one is ever auto-sent); the ~77 handlers that refresh their own Gmail token inline and the few that call html2pdf directly do not bell — the daily `automation_DOCS_missing_sweep` is the net under them for receipts.

**Draft vs Send is template-driven (2026-07-03).** Every templated email is created as a Gmail **draft first**, then — only if that template's `email_templates.send_mode` is `true` (the Draft/Send toggle in the Email Templates tab) — immediately dispatched via Gmail `drafts.send` by [`utils/email-delivery.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/email-delivery.ts). Inline-MIME handlers call `gmailDraftFetch(supabase, accessToken, encodedRaw, pipeline, templateName)` (fetch-compatible: returns a `Response` carrying the draft-create status/body); `draftGmail()` callers pass `sendMode: { supabase, pipeline, templateName }`. A failed `drafts.send` leaves the draft in Drafts (nothing is lost); a missing template row = draft-only. `send_mode` defaults to `false` everywhere, so behavior is unchanged until a toggle is flipped. Sandbox rerouting happens upstream of delivery, so send mode is safe to test in sandbox. **Corrected 2026-10-30 (#696):** rerouting changes recipients, never the Send mode — an internal `send_mode=true` template still real-sends on a sandbox row (a test onboarding real-sent the CEO countersign email); a sender that must never send on a test run passes `draftOnly` (*Drafts vs. sent* below). New emails MUST route through this layer — see gotcha #181.

**Subject rule (2026-10-28, Jake):** every template's subject ends `- [<name token>]` — the full name of the person the email is for — and the sending handler fills it with `withSubjectName` (`utils/subject-name.ts`) (gotcha #679). A plain hyphen, never an em dash.

**The auto-send roster: exactly ELEVEN templates, and everything else in the table is Draft (2026-08-03, gotcha #325; id 215 added 2026-08-10 — gotcha #351; id 216 added 2026-08-10 — gotchas #355/#356).** Until this date the toggle was effectively unused, so "sending an email" meant "creating a Gmail draft a human then reviews and sends". That is no longer universally true. **Derive the live count (`select count(*) from email_templates where send_mode`) — 71 on 2026-10-27, when the fifteen Tax Diagnostic / Tax Planning Form rows (275, 277–280, 181, 286–292, 310, 315) went to Send.** **The census has since grown twice and this table is NO LONGER the whole roster — it is the original eleven link-emails:** 11 → **17** on 2026-09-04 (the six advisor/accountant meeting-reminder rows) and 17 → **31** on 2026-09-08 (fourteen more: per onboarding pipeline the four stall reminders and the three deposit emails), so **all twenty rows of the two onboarding pipelines now auto-send** — see [flows/advisor-accountant-onboarding.md](../flows/advisor-accountant-onboarding.md) and gotcha #325, and run the query rather than trusting any count written here (#402). **2026-10-27: id 332 `TAX` / `TAX_decision_code` was SEEDED in Send mode** — the confirmation code for a Tax money decision (#672), sent by `decision_code_send` through `deliverRaw`; To `RECIPIENT` only, empty Cc / Bcc, and resolved with `skipMemberContacts` so neither the team nor a member's contacts ever see a code. It MUST stay Send (a Draft code reaches nobody in time) and must never gain a Cc. **These eleven were the first to leave without anyone looking at them:**

| id | pipeline | template_name |
|----|----------|---------------|
| **158** | `LOGIN_SETUP` | `MANUAL_login_setup` |
| **159** | `MEMBER_PAYOUT` | `member_connect_setup` |
| **167** | `VFO_SPECIALIST_REVENUE` | `SPECREV_connect_setup` |
| **182** | `SPECIALIST_PAYOUT` | `specialist_connect_setup` |
| **183** | `STRATEGIC` | `strategic_group_connect_setup` |
| **190** | `MEMBER_MEMBERSHIP_FEES` | `MEMBERSHIP_setup_link` |
| **191** | `MEMBER_MEMBERSHIP_FEES` | `MEMBERSHIP_transfer_setup_link` |
| **200** | `TAX` | `tax_planning_group_connect_setup` |
| **210** | `VAULT` | `VAULT_request_documentation` |
| **215** | `MEMBER_MEMBERSHIP_FEES` | `MEMBERSHIP_transfer_setup_link|annual` |
| **216** | `LOGIN_SETUP` | `password_reset` |

The selection is deliberate: every one is a **"here is your link, go do the thing"** email — portal password setup, Stripe Connect payout setup, membership setup, a documentation request, a self-service passcode reset. **Nothing carrying money, a decision, an agreement or a receipt was flipped**, including the two `CLIENT_PAYMENT_CONTINUATION` setup-link templates (ids 172/209), which stay in Draft on purpose.

**Two of the eleven are SHARED rows, and that is the trap — a `template_name` is not one-to-one with a use case.** **id 158 `MANUAL_login_setup` serves FOUR login types** (member, specialist, client and tax planner all draft that single row from `send_login_setup_email`), so it auto-sends portal login links for all four; it is also one of only two rows with **no Cc at all** (216 is the other), which is correct for a login link. **id 210 `VAULT_request_documentation` serves THREE entity types** (client / member / specialist — see gotcha #310), and its `cc_list` leads with the `MEMBER` role token, which resolves only for the branches whose handler supplies it (#324). **As of 2026-08-20 its `client` branch also carries the client's Additional Contact Cc list — and because this row is `send_mode=true`, the first real vault request to a client with a Cc contact REAL-SENDS to that contact with nobody reviewing the draft.**

**id 216 `password_reset` is auto-send for a different reason, and its flag is load-bearing.** Its sender is the **PUBLIC, unauthenticated** `request_password_reset` (2026-08-10, v716) — nobody triggered it from an admin screen and nobody is watching the Drafts folder, and the handler deliberately reports success to the caller whatever happens (gotcha **#355**). Flipping this row to Draft therefore breaks self-service password reset for four portals **silently**, presenting only as "the email never arrived". Same for the `(pipeline, template_name)` pair used in the `sendMode` argument: get it wrong and the mail is built perfectly and never sent (**#356**).

**Recipient shape, uniform across the eleven:** **Bcc = `jlatham@elitert.com` and nothing else** — `aanderson@elitert.com` + `platham@elitert.com` were removed **from the original nine only** (ids 215 and 216 were seeded already matching the shape), and **181 other templates still carry them** — and **Cc = `tnmiller@vfo-services.com` + `tvaldes@vfo-services.com`** on all but 158 and 216. Where 190 / 191 / 182 / 167 already named Tracy or Tray at `@elitert.com`, those entries were **replaced in place, not duplicated**.

**Operationally:** `send_mode` is a per-row DB flag with no code guard behind it — the Draft/Send pill is the entire control surface, and a section's bulk **"All send"** button will happily flip rows you did not intend. **Editing the subject, body or recipients of one of these eleven reaches a real person on the next trigger with nobody in between.** When an auto-send "didn't arrive", check the Drafts folder first: a failed `drafts.send` leaves the draft sitting there and says nothing — **and so does a `sendMode` argument naming a `(pipeline, template_name)` pair that does not match the row the handler loaded**, which is the same symptom from a different cause (gotcha **#356**; the reset email hit exactly this, `'LOGIN'` vs `'LOGIN_SETUP'`, before it shipped).

**Standing recipient rule (2026-09-15, data-only, migration `20260915100000_invoice_receipt_bcc_gorriaran.sql`): every email that carries an invoice and/or receipt PDF Bcc's `dgorriaran@elitert.com`** — added to `bcc_list` on all 20 `*invoice*` / `*receipt*` templates (MAP 1 ×4, TAX ×6, PIP, Membership ×4, Advisor, Accountant, Specialist bg + licence, SpecRev), beside `aanderson@` + `platham@` which already rode the same family. Because the rule lives in DATA, **a new invoice/receipt template must add the address itself** — nothing in code enforces it. Sandbox drops every Cc/Bcc, so only a real draft shows it.

**Internal CC/BCC is template-driven (Email Templates Phase 2, 2026-06-01).** Across all 5 pipelines, every send-handler sources its internal CC/BCC from `email_templates.cc_list` / `bcc_list` (jsonb) via `utils/email-recipients.ts` — `templateRecipients(tmpl, isSandbox)` (returns `{cc:[],bcc:[]}` in sandbox) + `dedupeEmails()` (trims/dedupes, **drops non-email junk** — kills the `extra_cc="[]"` "Invalid Cc header" bug). The **counterparty** CC (member/PF) stays in the handler; the template's `cc_list` is **additive**. _(The `tracy@vfo-services.com` address this paragraph originally named was un-hardcoded from the handlers on 2026-07-03 and its last four `cc_list` occurrences were deleted on 2026-07-31 — it was a typo for `tnmiller@elitert.com` and never existed. Do not reintroduce it.)_ The internal `aanderson@elitert.com` + `platham@elitert.com` BCC, previously hardcoded per handler, now comes entirely from each template's `bcc_list`. _(That pair has since spread well beyond the original 28 seeds: as of 2026-08-03 **181 templates** carry one or both in `bcc_list`. The nine auto-send templates of #325 were deliberately stripped down to **`jlatham@elitert.com` only**; whether to apply the same strip to the remaining 181 was raised with the user and **left undecided** — treat the 181 as intentional-until-told-otherwise.)_ The `ceoEmail = "aanderson@elitert.com"` in `*/ceo-countersign.ts` + `*/send-agreement.ts` is a BoldSign **signer** address, unrelated. Templates are editable from the admin Email Templates tab; a handler's `.select()` must include `cc_list, bcc_list` or the BCC silently drops. The `automation_CONTRACT_sendagreement` flow appends the client's **Additional Contact** Cc list (2026-08-20 — this REPLACED, not merged with, its old `pipeline_map1.extra_cc` read; that column is now dormant — [flows/additional-contacts.md](../flows/additional-contacts.md)). The inline member-confirmation emails in `*/revshare.ts` keep their hardcoded BCC (no `email_templates` row). See GOTCHAS.md gotcha #53.

### Internal "New Model Sale" team email (2026-06-15)

One automation email breaks the counterparty-CC pattern: when an advisor/accountant is created (the final onboarding step), [`utils/new-model-sale-email.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/new-model-sale-email.ts) `sendNewModelSaleEmail()` drafts an **internal** notification sourced from the `TEAM` / `new_model_sale` template. Routing differs from every other email:

- **To** = the template's `to_list` (jsonb) column — a configurable list of internal addresses, editable from the Email Templates tab. Drafts go directly **TO each** address; **no Cc, no Bcc**.
- In **sandbox** (the onboarding pipeline's `pipeline_sandbox_config`) it drafts to the sandbox address only (falling back to `jlatham@elitert.com`), so test runs never email the real team.
- **Send-once:** atomically claims `<table>.new_model_sale_email_sent_at` before drafting (idempotent create-member retry can't double-draft); the stamp is rolled back if the draft fails. Never throws — a failure here must not block member creation.
- Builds via `draftGmail` / `getGmailAccessToken` (same `utils/gmail-draft.ts` helpers as other handlers); placeholders include `[MEMBER_NAME]`, `[MEMBER_FIRST_NAME]`, `[MEMBER_NUMBER]`, `[MEMBER_EMAIL]`, `[AGREEMENT_NAME]`, `[SELECTED_PLANS]`, `[PAYMENT_PLAN]`, `[INVOICE_NUMBER]`, `[TRANSITION_DATE]`, `[MSM_NAME]` (first name of the MSM pick), `[CLOSER]`, `[SETTER]`, `[INTRODUCED_BY]`, `[MEMBER_INTRODUCTION]`, conditional `[COMPANY_BULLET]` / `[WEBSITE_BULLET]` (rendered only when the optional Company/Website fields were filled), and `[SKOOL_BULLET]` — the Skool-invitation line, **built in code and differing by pipeline** (accountant → "FAC and the VFO Community"; advisor → "the Catalyst Community"). `[AGREEMENT_NAME]` for accountants is partnership-branched **(Direct)** / **(Advisor Partnership)**. Because the Skool line and MSM/member-first-name substitutions live in `new-model-sale-email.ts`, the `TEAM/new_model_sale` template body carries a bare `[SKOOL_BULLET]` placeholder — a draft rendered by a backend build that predates these substitutions would show the literal token.

### 90 Day Plan roleplay emails — pipeline `TRAINING` (2026-10-02, v935)

A NEW pipeline label, shown in the Email Editor as section **"90 Day Plan"** (`EmailTemplatesPanel.jsx`, pipeline `TRAINING`). Sent only by the three admin roleplay writers through `sendRoleplayEmail` in `actions/msm/roleplay-shared.ts` (flow: [flows/msm-tracking.md](../flows/msm-tracking.md#the-proactive-facilitator-roleplay-step-2026-10-02-v935)). All **Draft** (`send_mode=false`); Bcc `aanderson@` + `platham@` on all four.

| template_name | To | Cc | Subject |
|---|---|---|---|
| `TRAINING_roleplay_intro\|holistic` | `MEMBER`, `FACILITATOR` | `ASSIGNED_MSM` | `VFO Holistic Planning - Proactive Facilitator Role-Play - [Member Name]` |
| `TRAINING_roleplay_intro\|pft` | `MEMBER`, `FACILITATOR` | `ASSIGNED_MSM` | `Partnership Fast Track - Proactive Facilitator Role-Play - [Member Name]` |
| `TRAINING_roleplay_confirm` | `MEMBER` | `FACILITATOR`, `ASSIGNED_MSM` | `[Program] - Your Proactive Facilitator Role-Play is Confirmed - [Member Name]` |
| `TRAINING_roleplay_confirm\|rescheduled` | `MEMBER` | `FACILITATOR`, `ASSIGNED_MSM` | `[Program] - Your Proactive Facilitator Role-Play has been Rescheduled - [Member Name]` |

(`TRAINING_roleplay_intro|tax` was seeded and then deleted the same day — one intro per program, migration `20261002180000`.) **The Calendly booking links live in the intro bodies**, not in code — change them in the Email Editor. Tokens, substituted with replacer functions (#438): `[Member First]`, `[Member Name]`, `[Program]` (from the stored `intro_variant`), `[Facilitator First]`, `[Roleplay Date]` (MM/DD/YYYY), `[Roleplay Time]` (12-hour), `[Roleplay Timezone]`; an unknown `[Token]` is left literal. Ctx: `RECIPIENT` + `MEMBER` = the member's email, `FACILITATOR` = `constants/proactive-facilitators.ts` (Evan for program 1, Ian for program 2), `ASSIGNED_MSM` = `resolveAssignedMsmEmail` (none → the Cc is silently skipped).

**Sandbox comes from `MEMBER_MEMBERSHIP`, not `TRAINING`.** There is no `TRAINING` row in `pipeline_sandbox_config`; the handler calls `loadSandboxConfigForMember(supabase, "MEMBER_MEMBERSHIP", member)`, so the **environment decides sandbox and the MEMBER_MEMBERSHIP row supplies `sandbox_email`** for these emails.

## Email-template substitution

All automation emails use HTML templates from the [`email_templates`](../tables/documents.md) table, keyed on `(pipeline, template_name)`. Templates known to exist:

| `template_name` | Used by |
|---|---|
| `PIP1_reconfirmation\|Yes` / `\|No` | `automation_PIP1_reconfirmationemail`, `automation_PCADMIN_extrameeting` (No) |
| `PCADMIN_followup\|Undecided` / `\|No` | `automation_PIPFU_decision` |
| `CONTRACT_agreementsent\|Yes` | `automation_CONTRACT_sendagreement` |
| `CONTRACT_ceocountersign\|Yes` | `automation_CONTRACT_ceocountersign` |
| `CONTRACT_paymentemail\|Yes` | `automation_CONTRACT_paymentemail` |
| `CONTRACT_confirmationemail\|card` / `\|ach` / `\|check` | `automation_CONTRACT_confirmationemail`. **The `\|card` variant is no longer sent automatically** (2026-07-26): a card payment 1 is receipt-only, so only `\|ach` and `\|check` are drafted by the automation. The row is kept for reference + manual resend. The same rule retires the automatic use of `TAX_confirmationemail\|card`, `ADVISOR_payment_confirmation\|card`, `ACCOUNTANT_payment_confirmation\|card`, `SPECIALIST_bg_confirmation\|card`, `SPECIALIST_lic_confirmation\|card` and `MEMBERSHIP_confirmation\|card`; `PIP_confirmation` and `SPECREV_payment_confirmation` are single-variant templates that are now ACH-only. See [stripe.md](stripe.md#purchase-email-policy--system-wide-2026-07-26-v663). |
| `CONTRACT_invoicereceipt_email\|first` / `\|subsequent` | `automation_CONTRACT_invoicereceipt` |
| `CONTRACT_paidbycheck\|check` | `automation_CONTRACT_paidbycheck` (inline Gmail draft when admin clicks "Pay via check"). Body has a `[QUARTERLY_NOTE]` placeholder that the handler substitutes per payment plan (Quarterly: reminder-note sentence; OneTime: empty). |
| `CONTRACT_installment_charge_failed` | `utils/map1-installment-failure.ts`, shared by `automation_CONTRACT_chargescheduled_sweep`, the webhook's late-ACH failure branch and (2026-09-04) `accounting_redraft_installment_link`; each first mints a `checkout_token` on a row that has none (`ensureMap1CheckoutToken`, 2026-10-22 — old-system rows), so the util's own no-token no-op is now reached only when that mint fails. **`send_mode=false`** — it lands in Drafts and a human must send it, which is why the sweep's bell reports `"sent" | "drafted" | false` rather than asserting the client was emailed (#468a). **It may only use `[Client First]`, `[Client Name]`, `[X]` and `[PAY_BUTTON]`** — those are the four handles in that util's `subst()`. `[PF Name]` is NOT substituted here and would print literally (#324). |
| `CONTRACT_checkreminder\|check` | `automation_CONTRACT_checkreminder_sweep` (daily 04:00 UTC cron). `[Due Date]` substituted via `utils/format-date.ts::formatLongDate()`. |

The `pipeline` field is `"MAP 1"` for all of the above. No other pipelines exist yet.

The `automation_CONTRACT_revshare` handler does **not** use `email_templates` — it builds its email HTML inline ([admin-api:1580, 1583](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts)) and similarly inlines the Tracy intro email at [line 1624](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts).

### Voice: every client-facing template speaks as WE, not I *(2026-09-04, v808)*

The shared signature appended to every draft is `VFO Services - Proactive Coordinator Team` (`VFO_SIGNATURE` in `utils/gmail-draft.ts`), so the body must not speak in the first-person singular. On 2026-09-04 an audit of all 230 `email_templates` rows found **82 first-person-singular occurrences across 41 rows** — *"I understand that"*, *"I attach a copy"*, *"I hope that"*, *"I am writing"*, *"reach out to me"* — every one of them contradicting the sign-off directly below it. All were converted to plural by data migration (`20260904120000_email_templates_first_person_plural.sql`); no code changed, because these strings are read straight out of the column at send time.

**Three rules for anyone editing or adding a template body, all learned by getting them wrong first (#468c):**

1. **The sender is not the only voice in the template.** Three matches were deliberately left singular because they are BUTTON LABELS in the RECIPIENT's voice: *"I Have Further Questions"* (ids 78, 80) and *"Reset my passcode"* (id 216). Pluralising those makes the reader speak for a group they are not part of. A find-and-replace over a copy column has to answer *"who is talking?"* per occurrence.
2. **"I" is capitalised in every position; "we" is not.** A global swap silently capitalises mid-sentence wherever the original followed a comma — *"Nevertheless, I hope that…"* became *"Nevertheless, **We** hope…"* eleven times on the first pass. The check that catches it is total rather than sampled: group every occurrence by its preceding ~24 characters and read the groups.
3. **Carry the verb.** Match `I am writing` → `We are writing`, never the pronoun alone.

### Body markup: no font box — Gmail's "Normal" is the house look *(2026-10-02)*

**Do not wrap a template body in a `font-size` / `font-family` box.** Gmail renders an unstyled body at its own "Normal" size, which is how a human-written email in the same thread looks; a `<div style="font-family:Arial…;font-size:14px;line-height:1.6;color:#1e293b;…">` wrapper makes the automated email read visibly larger and different. Migration `20261002170000_email_font_normal_roleplay_copy.sql` stripped those wrappers (→ `<div>`) from ids 155, 164, 167, 171, 181, 188, 189, 231, 232, 265, 279, 280, 282–285 and 303–308, the per-paragraph `font-size:14px` from 181 / 279 / 280, and one paragraph's from 159 — 23 rows edited, 305 since deleted; verify with `select id from email_templates where body ilike '%font-size:14px%'` rather than a count here. Each edit is an exact `replace()` scoped by id, reversible by swapping the strings back (they are listed in the migration header). **Deliberately left:** `<a>` button text sizes, 12–13px fine print, and the ten revenue-share card / table layouts. Two of the changed rows auto-send (167 `SPECREV_connect_setup`, 159 `member_connect_setup`). Gotcha **#575**.

### Standard placeholders

Across templates:
- `[Client Name]`, `[Client First]`, `[Member Name]`, `[PF Name]`, `[Meeting Attendees]`, `[Service Level]`
- `[Payment Amount]`, `[X]`, `[Y]` (e.g. "Payment 1 of 4"), `[Total Fee]`
- `[Receipt Number]`
- `[ENGAGEMENT]`, `[SIGNING_LINK]`, `[PAYMENT_LINK]` (HTML anchor tags substituted in)
- `[PRIORITIES]`, `[PARKED_PRIORITIES]`, `[MEMBERSHIP_OPTIONS]`, `[BUTTONS]` (HTML lists/buttons)
- `[CARD_FEE_TEXT]`, `[PROCESSING_TIME]`, `[CONTRIBUTION_NOTE]`, `[SERVICE_LEVEL_TEXT]`, `[SPECIALIST_INTRO]`, `[TAX_UPLOAD]`, `[UNDECIDED_REASON]`, `[Follow Up Meeting Date]`

**`[TAX_UPLOAD]` is now the tax-form block ONLY, and `[PORTAL_SETUP]` no longer exists (2026-08-26, v789).** `contract-invoice-receipt.ts` used to render the static Tax Form button *plus* a portal intro sentence and a blue `#00488d` "Set up your secure portal login" button after it; the portal half is gone, and the matching `[PORTAL_SETUP]` token was stripped from the two `TAX_invoicereceipt` bodies by live SQL with its render path deleted from `actions/tax/invoice-receipt.ts` — so **no first-payment email in any pipeline carries a portal-setup button any more**, and `clients.client_setup_token` has no writer (see [../architecture/04-auth-and-sessions.md](../architecture/04-auth-and-sessions.md)). **The substitution is a `<br>`-swallowing PAIR and both halves must stay**: the body reads `…[PRIORITIES][TAX_UPLOAD]<br>If you have…`, so `replace(/\[TAX_UPLOAD\]<br>/g, …)` runs FIRST and eats the template's trailing `<br>` when the block is empty (otherwise a non-tax client gets a stray double blank line under the priorities list), with a bare-token `replace` after it as the catch-all for any other body shape. Editing either template body around that token without keeping the `<br>` adjacency re-opens the spacing bug.

An HTML signature is appended to most bodies. It is **not** stored in templates — bodies end on their own sign-off line (*"Thank you,"* / *"Kind regards,"*) and the footer is concatenated in code.

**One shared constant, since 2026-08-20: `VFO_SIGNATURE` in `utils/gmail-draft.ts`.** It renders a single line — `<p style="color:#00488d;…border-top:1px solid #00488d;…"><strong style="font-size:18px;letter-spacing:0.5px;">VFO Services - Proactive Coordinator Team</strong></p>` — and **every** `actions/` call site imports it (`import { VFO_SIGNATURE } from "../../utils/gmail-draft.ts"`). The previous shape, in which each handler declared its own `const signature = '<p …'` literal, is gone: the two-paragraph **AI-PC / Proactive Coordinator / VFO SERVICES** block and the short 4-file variant of it no longer exist anywhere in admin-api. `grep -rn "const signature = '<p" supabase/functions/vfo-admin-api` must return **nothing** — a hit means a handler has re-forked the footer, which is exactly the divergence the constant exists to prevent.

Changing the footer for the whole system is therefore a one-line edit to the constant plus a redeploy — no template edits, no per-handler sweep.

### The delivery-layer footer guard (2026-09-17)

**`VFO_SIGNATURE` moved to `utils/email-signature.ts`** (`utils/gmail-draft.ts` re-exports it, so every existing `import { VFO_SIGNATURE } from "../../utils/gmail-draft.ts"` still compiles), and the footer is now **guaranteed by the delivery layer rather than by the ~118 call sites**. Three functions apply it, which is every place a Gmail message is actually created:

| Function | File | How |
|---|---|---|
| `draftGmail` | `utils/gmail-draft.ts` | `ensureSignature(opts.htmlBody)` on the HTML before the RFC 2822 build |
| `gmailDraftFetch` | `utils/email-delivery.ts` | `ensureSignatureEncoded(encodedRaw)` — decodes the base64url raw message, patches the HTML part, re-encodes |
| `deliverRaw` | `utils/email-delivery.ts` | same |

`ensureSignature` appends the block **only when the body does not already carry it**, matching on the sign-off TEXT `Proactive Coordinator Team` rather than the markup — so a hand-written variant of the same line still counts as present, and every existing per-handler `+ VFO_SIGNATURE` append is now **idempotent** (they were left in place, untouched). The insertion point is BEFORE any trailing run of `</div>` closers, so a template whose whole body sits in a styled `max-width:640px` container gets the footer inside the card, where the old in-body block used to sit. **Rule 16 of the [DIRECT plan](../plans/direct-tax-planning/README.md): every outbound email ends with `VFO Services - Proactive Coordinator Team` — exactly once.**

**Two consequences, both deliberate.** (1) The retired **AI-PC / Proactive Coordinator / VFO SERVICES** block does NOT match the guard (it has no "Team"), so a template body that still carried it would have shipped with TWO footers — which is why `20260917120100_tax_intake_email_templates.sql` stripped it from the six revshare templates that had it (`TAX_member_revshare|retainer` / `|implementation`, `TAX_planner_revshare|retainer` / `|implementation`, `strategic_partner_revshare`, `PIP_member_revshare`) and from `TAX_deposit_refund` (181); **0 bodies carry it live**, and the five new intake templates carry no footer by design. The glossary's "gone from admin-api" claim about that block now holds for the DATA as well. (2) A NEW sender gets the footer for free and cannot forget it; a template edited in the Email Templates tab to include its own sign-off is left alone. Verified on the 2026-09-18 test: the old refund template (181) went out with the footer exactly once.

**A template's own sign-off (2026-12-23):** a template body whose sign-off element carries the attribute **`data-vfo-own-signoff`** (`OWN_SIGNOFF_MARKER`) also counts as signed, so the standard footer is left off. Only a template body carries it (no handler writes it); today that is the Client Announcements holiday email, signed "VFO Services Team: Tracy, Evan, Tray and Jake" in the same blue style.

## Drafts vs. sent

Every email is created as a **draft** first. A human (presumably someone with the OAuth account) opens Gmail, reviews the draft, and clicks Send — **unless the template's `send_mode` is `true`**, in which case `utils/email-delivery.ts` dispatches it immediately via `drafts.send` (see *Draft vs Send is template-driven* above; corrected 2026-10-02 — this section used to say nothing is ever sent). There is still no `users.me/messages/send` call anywhere in the codebase.

**`draftOnly` (2026-10-30, portal licensing L6b, #696).** `gmailDraftFetch(supabase, accessToken, encodedRaw, pipeline, templateName, { draftOnly })` and `deliverRaw({ …, draftOnly })` (`utils/email-delivery.ts`) create the draft and skip `maybeSendDraft`, so the message stays in Drafts whatever `send_mode` says. Every advisor / accountant onboarding send site passes `draftOnly: isSandbox`; `login-setup-email`, `deposit-confirmation` and `deposit-refund` read only the pipeline toggle, so they also OR in `isTestOnboardingEmail(ob.email)`.

## Frontend touch-points

None. The frontend never talks to Gmail.

## Cross-references

- Email templates table: [../tables/documents.md](../tables/documents.md)
- Sandbox config: [../tables/pipeline.md#pipeline_sandbox_config](../tables/pipeline.md)
- Action catalog (lists every handler that sends a draft): [../architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md)
