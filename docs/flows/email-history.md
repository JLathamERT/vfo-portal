# Email history

A saved copy of every email the portal sends from the aipc mailbox, so the team can open exactly what went out: subject, sent time, From, To, Cc, Bcc, files, and the email as it looked. Built 2026-12-23 (Portal Backlog #56). Stage 1 is admin only; the plan for Stages 2 to 4 (other trackers, old mail, member and client pages) is [plans/email-history/README.md](../plans/email-history/README.md). *(v: 2026-12-23)*

## Saving

- **Where:** the three senders, `draftGmail` (`utils/gmail-draft.ts`), `gmailDraftFetch` and `deliverRaw` (`utils/email-delivery.ts`), call `prepareArchiveRaw` / `prepareArchiveEncoded` (`utils/portal-email-archive.ts`) just before the Gmail write, then `recordPortalEmail` once Gmail accepts it. `maybeSendDraft` calls `markPortalEmail` on every return: it fills the template name and marks the copy Sent with the sent message id.
- **The copy holds the intended recipients.** It is read before the test site's email guard rewrites To / Cc and the subject, so a test send keeps the real recipients and no "[TEST]" banner.
- **`X-VFO-Email-Id: <uuid>`** is added to every saved message (the guard keeps it). It is how the mailbox check matches a sent message to its copy.
- **Saving never blocks or delays an email:** every step is wrapped, logs its error and carries on. A copy that failed to save is picked up by the mailbox check (its header is still on the message).
- **What a caller adds:** `about` on the sender (`EmailAbout`: `client_id`, `member_number`, `task_id`, `context_type`, `context_id`). The Partnership Fast Track meeting email passes its step (`task_id`), first send and re-send alike.
- **Never saved (rule 24, Paxton 2026-12-23):** login emails, by template (`NOT_SAVED_TEMPLATES`: `LOGIN_sign_in_code`, `TAX_decision_code`, `password_reset`, `MANUAL_login_setup`, `ADVISOR_login_setup`, `ACCOUNTANT_login_setup`, `SPECIALIST_login_setup`) and by subject (`NOT_SAVED_SUBJECT`), so mail read later from the mailbox is caught too.
- **Saved with the link removed:** any `/set-password?` or `/member-setup?` link in any email becomes `href="#"` and "(link removed for security)"; `content_rule = 'link_removed'`. Always so for `CLIENT_portal_access` and `TAX_client_portal_login`.

## Tables (migration `20261223150000_portal_email_history.sql`)

| Table | What |
|---|---|
| `portal_emails` | One row per email. `status` draft / sent / discarded; `source` portal (since 2026-12-23 every row; `gmail`, typed by hand, is no longer written); `to_list` / `cc_list` / `bcc_list` jsonb `{name, address}`; `to_sort` / `cc_sort` (first recipient, for sorting); `body_html`; `attachments` jsonb `{name, size, path}` (`path` null until the file is copied); the Gmail ids (`gmail_message_id` unique); `client_id`, `member_number`, `task_id`, `context_*`. |
| `portal_email_people` | Who it is filed under: one row per person and role (to / cc), `via` own / contact, `ambiguous`. Cascades when the person is deleted; the email stays. |
| `portal_email_sync` | One row: where the mailbox check stopped (`last_history_id`), its last run, last success, last error, `failing_since`. The `import_*` columns are Stage 2's. |

All three are RLS deny-all and read only through the server. `portal_email_people_for(addrs)` (service role only) matches addresses to people: `members.email` / `personal_email`, `member_logins`, `clients.email`, `client_logins`, and the two contacts tables (`via = contact`). Attachments go to the private bucket `sent-emails`, `<email id>/<index>-<name>`. Feature switch `email_history` (Off) is for Stage 4; admins see everything either way.

## Filing (`filePortalEmail`)

Every To and Cc address is matched to members and clients. Filing is by person, so a later email change does not move someone's history. An address shared by more than one person (live had 31 on 2026-12-23) is filed under each, marked `ambiguous`, unless the email's own `client_id` / `member_number` settles it. An email that matches nobody has no filing and shows under Sent Emails, No match.

## Reading (admin only, `ADMIN_ONLY_ACTIONS` and checked again in each handler)

| Action | What |
|---|---|
| `emails_for_steps` `{client_id}` | `{steps: {<task_id>: [{id, subject, status, at}]}}`, newest first, no discarded drafts. The PFT tracker loads it with the track. |
| `email_open` `{id}` | The email, cleaned (`cleanEmailHtml`: no scripts, frames, forms, `on*` handlers or `javascript:` links) and with links switched off (`rewriteLinks`): each link loses its href and shows "Goes to: host/path", so no query string or token reaches the browser. Returned as a whole page in Gmail's reading style (`emailDocument`: Arial at Gmail's "small" size, Gmail's link blue, images fitted), so it looks as it did in the inbox; the PDF uses the same style. Unknown id: 404 "Not found". |
| `email_pdf` `{id}` | Made on the click by `renderHtmlToPdfQuiet` (no Jake bell on failure, the person sees the error) and never stored. |
| `email_attachment` `{id, index}` | A 300-second signed link, or 409 while the file is not copied yet. |
| `emails_list` | `scope` member / client / all (`tab` all / no_match / drafts), with `search` (subject, To, Cc), `filter` (`role`, `status`, `pipelines[]`) and `sort` (`at` / `to` / `cc`, `dir`). Sorted and searched on the server over the whole history, 100 rows a page. Discarded drafts only in Drafts. |

## Screens

- **The step answer** (`shared/SentEmailAnswer.jsx`): on the Partnership Fast Track tracker, a meeting step's "Confirmation email sent" becomes a button when a saved email is behind it. One email opens it; several show a short list, newest tagged Latest.
- **The viewer** (`shared/EmailViewer.jsx`): the house `Modal`, the email in a sandboxed frame that runs no script, Download PDF, files with Open.
- **The list** (`shared/EmailHistory.jsx`): `ListTable` with `presorted` (the server's order, never re-sorted on the loaded rows), "Show more". Used by member Profile ▾ Emails (`MembersPanel`, `profile_emails`), client Profile ▾ Emails (`ClientDetail`, tab `emails`, admins only) and More ▾ **Sent Emails** (`admin/SentEmailsPage.jsx`: All, No match, Drafts).

## The mailbox check (`automation_EMAILS_sync`, `actions/emails/sync.ts`)

Service-role only, scheduled every 5 minutes at 2, 7, 12... past the hour (migration `20261223160000_email_sync_job.sql`, copied from the meetings sweep's command). Each run:

1. Reads Gmail history for new Sent messages since `last_history_id`, at most 40 a run. A message with our header: a draft sent from Gmail is marked Sent and its copy replaced by what was sent, hand edits included, then re-filed; a copy that failed to save is saved now; one already Sent only gets its files copied. A message without the header is skipped: mail typed by hand in the aipc mailbox, or sent by another copy of the backend, is never saved (Jake, 2026-12-23). Only the portal's own emails are tracked.
2. Drafts no longer in the Drafts folder: found sent in their thread, or marked Discarded.
3. Copies the files of up to 5 recent saved emails that have none copied yet.
4. In the first 5 minutes of each hour (or `refile: true`): mail with no filing is matched again, so a member or client added since finds it.

The first run only notes where the Sent folder stands; older mail is Stage 2's import. If Gmail's history is too old (about a week), it restarts from now and logs it. Running twice never duplicates. A failure is recorded in `portal_email_sync`; after an hour of failures Jake gets one bell (rule `FAILURE_email_delivery`, title "Mailbox check failing - sent emails are not being saved"), cleared on the next good run. The Gmail sign-in here is `getGmailAccessToken({ quiet: true })`, which does not bell at once.

**Running it by hand on the test site:** the scheduled job calls the shared `vfo-admin-api`. To run it on your own copy, `net.http_post` the meetings sweep's command with the URL's function name changed and `action` set to `automation_EMAILS_sync`; the key is read from the Vault inside the database.

## Test site

The full Reset wipes both tables and empties `sent-emails` (`constants/staging-tables.ts`); `portal_email_sync` is kept.
