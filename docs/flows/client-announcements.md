# Client Announcements

One email to every active client at once, such as the end-of-year holiday message. Each client gets their own copy, addressed to them alone, so nobody sees anyone else's address and nobody gets it twice. Built 2026-12-23 (Portal Backlog #112). *(v: 2026-12-23)*

## Where it is and who can use it

- **Automation & Config → Emails & Notifications → Client Announcements.** Only superadmins (`constants/superadmin.ts`) see the sub-tab.
- The three actions are in `SUPERADMIN_ONLY_ACTIONS` (and `ADMIN_ONLY_ACTIONS` as the belt), in no `TAB_ACTIONS` list, and each handler checks `auth.isSuperadmin` again.

## Who gets it

Decided on the server only (`loadRecipients`, `actions/client-announcements/index.ts`), never by the browser:

- clients whose status **as every screen shows it** is **Active** (the Client Overview pill: `clients.auto_status` while the `client_auto_status` switch is On, Lost by hand winning; `shownStatus` in `actions/clients/auto-status.ts`), enrolled (`client_enrollments` → `member_enrollments.program_id`) in **VFO Holistic Planning (1)** or **VFO Tax Planning (4)**. Pending, Paused, Next tax year, Inactive and Lost clients, Partnership Fast Track and Tailored Route are left out. Never `clients.status` alone: since 2026-11-23 only Lost is set on it, so it says "active" for nearly everyone, and the 2026-12-23 holiday email reached inactive and pending clients through it *(v: 2026-12-23)*;
- **one copy per email address**: when two client records share an address, the older record is used;
- the client's **Additional Contacts** flagged *Cc on emails* are copied on their own client's copy and named in the greeting when flagged for it, as on every client email. A contact who is themselves an active client on the list gets their own copy instead and is not Cc'd;
- the client's **member** is copied too, at their work email (`members.email`), as Tracy asked (Jake, 2026-12-23). A member with ten clients gets ten copies, one per client, each naming its client in the subject. A member with no email on file is simply not copied; the page's *Member (copied)* column shows the address or says so. The **test** copy goes to the superadmin alone, with nobody on Cc.

The screen lists everyone with a check box; the one in the header selects or clears every row the search shows. Clearing someone's box leaves them out of this send only.

## The email

- An `email_templates` row under pipeline **`CLIENT_ANNOUNCEMENTS`**, one row per announcement (`template_name`, e.g. `HOLIDAY_2026`), edited in Email Templates → Client Announcements. Tokens: `[Client First]` (with greeting names) and `[Client Name]`. The subject ends " - [Client Name]" (`withSubjectName`).
- It must be set to **Send**: on Draft the screen says so and both buttons are off, and the server refuses (409).
- From the portal's usual mailbox (aipc@vfo-services.com); replies go there. The standard sign-off is added by the delivery layer (`deliverRaw`) unless the template signs off its own way: a sign-off element carrying `data-vfo-own-signoff` leaves the standard footer off (`utils/email-signature.ts`). The holiday email does: it ends "Warmest wishes," and a blue line "VFO Services Team: Tracy, Evan, Tray and Jake" (Tracy's ask, 2026-12-23).
- **A picture** (the holiday graphic) is an `<img>` in the template body, 600 px wide (`width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;"`), loaded from the public Storage bucket **`email-images`**. Upload the file there in the Supabase dashboard (PNG or JPG, 1200 px wide, under 2 MB) and use its public URL. Keep any words that matter in the text too: some email apps hide pictures until the reader allows them.

## Sending

- **Send me a test:** one copy to the superadmin who clicked, greeted by their own first name. Not recorded.
- **Send to N clients:** after an "Are you sure?", the browser sends the list in batches of 4 (`client_announcement_send`, under the 20 s call limit) with a progress bar and a Stop button. Keep the page open until it finishes.
- **No copy goes twice.** `client_announcement_sends` holds one row per announcement and address (`UNIQUE (announcement, email)`). A copy is claimed (`sending`) before it is sent, then marked `sent` or `failed`. A second click, a refresh or a second tab finds the claim and skips that client. A `failed` row, or a `sending` row older than 5 minutes (a crash), can be sent again; everything else is refused.
- The browser sends only client ids. The address always comes from the server's own list, and an id not on it is skipped.
- On the test site every copy goes to the tester, marked [TEST], like every other test-site email.

## Actions

| Action | Does |
|---|---|
| `client_announcement_load` | The announcements to pick from, the list with each client's status, a preview for "Jane Smith" |
| `client_announcement_test` | One copy to the caller |
| `client_announcement_send` | `{ announcement, client_ids }`, at most 4: claim, send, record |

## Adding the next announcement

Add an `email_templates` row (pipeline `CLIENT_ANNOUNCEMENTS`, a new `template_name`, `to_list` `["CLIENT"]`, `send_mode` true) on the test site and on live, with the wording approved first (TEAM_RULES §1). Add its line to `TEMPLATE_META` in `src/components/shared/templateMeta.js`. When there is more than one, the screen shows a picker.
