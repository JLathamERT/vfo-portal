# Email history: a viewable copy of every email the portal sends

**Status: Stage 1 built and tested on the test site, 2026-12-23 (Paxton): phases A to D passed.** How it works now: [flows/email-history.md](../../flows/email-history.md). Portal Backlog #56. The full spec is the Workbench card "Spec: Email history".

| Stage | What | State |
|---|---|---|
| 1A | Saving in the three senders, the tables, the security rules | built and tested 2026-12-23 (a Meeting 2 confirmation saved with its intended recipients and its step) |
| 1B | Viewer, Download PDF, the clickable Partnership Fast Track step | built and tested 2026-12-23 |
| 1C | `emails_list`, Profile ▾ Emails (member, client), More ▾ Sent Emails | built and tested 2026-12-23 |
| 1D | The 5-minute mailbox check | built and tested 2026-12-23: a hand-typed email with a file was saved, filed under the client (To) and the member (Cc) with its file copied; one to an outside address went to No match; a second run made no duplicates. Saved emails are drawn in Gmail's reading style (Paxton, same day). **Owed:** the scheduled job, which goes on with the release |
| 2 | The clickable step on the other trackers (MAP 1, PIP, Regular, Tax, the three onboardings), passing `about` from their senders | not started |
| 3 | `automation_EMAILS_import`: the whole Sent folder, newest first, in batches, overnight until done | not started |
| 4 | Member and client Emails pages behind the `email_history` switch, links working for the person on To, `my_emails_list` | not started |

## Decisions

- **2026-12-22 (Paxton, spec session):** PDFs are made only on Download, never stored; the import covers the whole mailbox; no Emails tab for Basic clients; emails are kept forever; members see only their own emails.
- **2026-12-23 (Paxton):** login emails are not saved at all (the sign-in and tax decision codes, the passcode reset, the four login setup emails), rather than saved with the code hidden. The two client portal welcome emails are saved with their setup link removed.

## Before the release

- Apply `20261223150000_portal_email_history.sql` on live (DDL, ask first), then deploy, then apply `20261223160000_email_sync_job.sql` on both projects once the backend there has `automation_EMAILS_sync`.
- Live's Google sign-in must read the Sent folder and drafts (`gmail.readonly` or wider). The test site's does; live's exact permissions are not in the repo.
- Jake's open question from the spec: is anything in the aipc Sent folder the wider admin team should not see? Hand-typed mail is saved for every admin.
