# Email history: a viewable copy of every email the portal sends

**Status: Stage 1 built and tested on the test site, 2026-12-23 (Paxton): phases A to D passed.** How it works now: [flows/email-history.md](../../flows/email-history.md). Portal Backlog #56. The full spec is the Workbench card "Spec: Email history".

| Stage | What | State |
|---|---|---|
| 1A | Saving in the three senders, the tables, the security rules | built and tested 2026-12-23 (a Meeting 2 confirmation saved with its intended recipients and its step) |
| 1B | Viewer, Download PDF, the clickable Partnership Fast Track step | built and tested 2026-12-23 |
| 1C | `emails_list`, Profile ▾ Emails (member, client), More ▾ Sent Emails | built and tested 2026-12-23 |
| 1D | The 5-minute mailbox check | built and tested 2026-12-23 (files copied, filing, No match, no duplicates on a second run). Changed the same day (Jake): it tracks only the portal's own emails and skips mail typed by hand. Saved emails are drawn in Gmail's reading style (Paxton, same day). **Owed:** the scheduled job, which goes on with the release |
| 2 | The clickable step on the other trackers (MAP 1, PIP, Regular, Tax, the three onboardings), passing `about` from their senders | not started |
| 3 | `automation_EMAILS_import`: the whole Sent folder, newest first, in batches, overnight until done | **on hold:** mail sent before Stage 1 has no `X-VFO-Email-Id`, so Jake's 2026-12-23 rule (only the portal's own emails) leaves nothing for it to import unless old portal mail is matched another way. Needs a decision first (Issue #820) |
| 4 | Member and client Emails pages behind the `email_history` switch, links working for the person on To, `my_emails_list` | not started |

## Decisions

- **2026-12-22 (Paxton, spec session):** PDFs are made only on Download, never stored; the import covers the whole mailbox; no Emails tab for Basic clients; emails are kept forever; members see only their own emails.
- **2026-12-23 (Jake):** only emails the portal sent (carrying `X-VFO-Email-Id`) are tracked. Mail typed by hand in the aipc mailbox is never saved. The check for portal drafts sent or deleted from Gmail stays. This answers the spec's open question (Issue #818).
- **2026-12-23 (Paxton):** login emails are not saved at all (the sign-in and tax decision codes, the passcode reset, the four login setup emails), rather than saved with the code hidden. The two client portal welcome emails are saved with their setup link removed.

## Before the release

- Done 2026-12-23: `20261223150000` on live (tables empty until the release), `20261223160000` on the test site. Left: the backend and website release (held; Issue #817), then `20261223160000` on live.
- Live's Google sign-in must read the Sent folder and drafts (`gmail.readonly` or wider). The test site's does; live's exact permissions are not in the repo.
