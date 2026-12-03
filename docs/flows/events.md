# Events (the Elite VFO Collective)

Tickets and registration for an event, built for the Elite VFO Collective 2027 (2026-11-25). Four screens: the member portal's **Events** tab, the public **`/events`** page, the **Fusion page `/events/fusion`** (2026-12-02) and the admin **More ▾ → Events**. Tables: [../tables/events.md](../tables/events.md).

**The switch.** `portal_feature_flags.events` (More ▾ → Feature Switches → *Events*, Off / On only). Off = no member tab, the public page and the Fusion page are a plain *"There are no events open right now"* (the Black Friday page's no-sale look; nothing names the event, the tab title included), and every buy / register / search / link action refuses. More ▾ → Events works either way, and a buyer back from paying still gets the thank-you.

**The header** (`EventFacts`, every screen): the logo, the dates, the place, then `events.description` as a small italic line (the accredited sessions' dates, *"Special Accredited Member Sessions 8/17-8/18"*, Lindsay 2026-12-02), then `date_note`. Both are rows, changed without a release; `date_note` also goes into the emails' `[Event Location]`, `description` does not.

## Who pays

| Who | What |
|---|---|
| Tier 3 member (`memberTierOf` = 3: every Fusion type, Accelerator, Plus, Advanced) | Registers free in the portal, with their corporate members and up to `events.free_guests` (4) free guests. A guest past those is a normal ticket; the server refuses a paid ticket while a free place is left |
| A corporate member of a Tier 3 lead | Free. Their portal is the lead's, view only, so the lead ticks them |
| Everyone else (Tier 1 and 2 members, other corporate members, the public) | Buys a ticket |

**The price** is the one `event_tickets` row whose window holds now (`openTicket`); the others are greyed (*Opens …* / *Ended …*). Nothing the browser sends decides a price. A checkout is open for **one hour** (`expires_at`), so nobody holds a price past its window. Dates, place, wording, prices and windows are rows, so a change needs no release. Windows are Pacific midnight; `closes_at` is exclusive.

## Buying

1. **Who they are.** Portal: the member's own record, only the phone is typed (the portal holds no member phone; it is remembered from their last order). Public: first name, last name, email, phone, all required, for the buyer and every guest, plus *Are you an ERT member?* (yes / a member invited me / no) with the member-name type-ahead of the Tax Diagnostic (`utils/public-member-search.ts`, shared, one rate budget). A member's own name may be left out; the inviter's may not.
   - **Every guest, on every form** (portal registration, portal tickets, public page, Fusion page): *What best describes this guest?* Accountant Partner / CFP / EA Partner / Personal Guest / VFO Specialist, required (Lindsay, 2026-12-02; CFP 2026-12-03). One list, `GUEST_TYPES`, in `utils/events.ts` and `src/lib/events.js`; stored as `event_attendees.guest_type`. Shown after the guest's name in the member's *My Tickets*, under *Coming as* on Admin > Events > Attendees, and in the export's *Guest Type* column. Not in the emails. A guest saved before it has none, and the member is asked for one the next time they save their registration.
   - **Everyone coming, on every form: Designations (select all that apply)** CPA / CFP / EA, optional, under a paragraph about CPE credits (CPAs) and CE credits (CFPs, EAs) shown once per form (Lindsay, 2026-12-03). For the buyer when they attend, each guest, the member registering themselves, and each ticked corporate member (`corporate_designations`, keyed by member number). One list, `DESIGNATIONS`, in `utils/events.ts` (`readDesignations`, inside `readPerson`) and `src/lib/events.js` (`DesignationsNote`, `DesignationsPicker` in `EventParts.jsx`); stored as `event_attendees.designations`, none = null. Shown under *Coming as* on Admin > Events > Attendees and in the export's *Designations* column; a free registration reloads them into its form. Not in the emails or HubSpot. The dropdown says who a guest is; the designations say which credentials a person holds, so a guest can be an *Accountant Partner* holding *CPA, CFP*.
2. **`/event-pay`** (bank or card, a copy of `/growth-credits-pay`) reads the order from sessionStorage `eventOrder` → `events_create_checkout` (member) or `events_public_checkout` (public, 10 an hour per IP, #531).
3. **`startEventCheckout`** (`utils/events.ts`) writes the `event_orders` row and one `event_attendees` row per ticket, then opens the Checkout Session on the `EVENTS` pipeline's account (**ERT**). The card price is grossed up (`gcCharge`). The session and its PaymentIntent carry `metadata.pipeline = EVENTS` and `event_order_id`.
4. **The webhook** (`utils/events-webhook.ts`, called before the Growth Credits branch in `router/webhooks.ts`) stops an EVENTS session or PaymentIntent there. It acts only when the order carries THIS session id and the event's mode matches the order's (`sandbox`). Card: `paid` at once. Bank: `clearing`, then `paid` at `async_payment_succeeded`, or `failed` (a failure bell to Jake). Every step is safe to repeat (#327): statuses only move forward and each email is claimed first. `paid` answers Stripe, then chains `automation_EVENT_invoicereceipt` in the background (#788).
5. **The emails** (pipeline `EVENTS`, Send mode, Bcc the address on each template row, no bells):

| Template | When |
|---|---|
| `EVENT_ticket_invoicereceipt` | Card at once, bank when it clears: the confirmation with **`INV-VFOC-<order>-NNNN`** / **`REC-VFOC-<order>-NNNN`** (`utils/events-html.ts`), latch `docs_emailed_at`. A portal order's pair is also filed in the member's ERT/VFOS Documentation vault |
| `EVENT_ticket_ach_confirmation` | Bank payment on its way, latch `confirmation_sent_at` |
| `EVENT_registration_confirmation` | A free registration saved or changed (portal tab or Fusion page). `[ALSO_ATTENDING]` lists the people the member bought tickets for, or nothing. Says changes are made on the Events tab *"or from the registration link we emailed you"* (2026-12-02) |
| `EVENT_registration_link` | The Fusion page's link (2026-12-02). To the member's own address only: no Cc, no Bcc, no `MEMBER` token, because the link is the credential |
| `EVENT_refund_confirmation` | A refund, latch `event_refunds.email_sent_at` |

`MEMBER` is filled only on a member's own portal order, so their additional contacts are Cc'd on theirs and never on a public buyer's.

## Registering free

`events_register` keeps ONE `event_orders` row per event and member (`kind='complimentary'`, unique index) and re-writes its people: rows are updated, added or cancelled, never duplicated. Nobody already checked in can be taken off. Nobody left = `cancelled`.

**A member who leaves Tier 3** keeps their free places and can no longer edit them; Attendees flags them *No longer comes free* (Jake, 2026-11-25).

## The Fusion page (`/events/fusion`, 2026-12-02)

A link the team posts where only Fusion members read it (the Fusion Skool thread), for Tier 3 members with no portal sign-in yet (Jena). No sign-in and no admin check: the member proves who they are by opening their own inbox.

1. **Ask for a link** (`events_fusion_request_link`): they type an email. If exactly ONE Tier 3 member has it as their `members.email`, `members.personal_email` or `member_logins.email` (case-blind exact match), `EVENT_registration_link` goes to that address with `/events/fusion?t=<token>`. Whatever happens, the answer is the same (*"If that email belongs to a membership that includes complimentary registration, we've sent it a link"*), with a 1.2 s floor, so the page cannot be used to find out who is a member (#355). Two Tier 3 members sharing an email get nothing (logged). Rate limits: 5 an hour per IP, and 3 an hour per email answered silently. The page then says *Check your inbox* and offers *Didn't get it? ... support@elitert.com*.
2. **The link** (`utils/event-access-link.ts`): signed, not stored, `<base64url(member_number.expiry)>.<base64url(HMAC-SHA256)>` keyed on the service role key, good for **7 days**; a new one can be asked for any time. It names ONE member and reaches only their free registration. Refused when bad (404), expired (410), or the member no longer comes free (403); the page then shows the reason above the email form.
3. **The registration** (`events_fusion_load` / `events_fusion_register`): the portal tab's own form (`MemberEvents` with `token`): self, corporate members, up to `free_guests` guests. The two actions run `eventsMemberLoad` / `eventsRegister` with the token's member number, so every rule above applies unchanged; the load drops the purchases and the email. No ticket buying here (a line points to `/events` for more guests).

## More ▾ → Events (admin, every admin)

`events_admin_load`, works whatever the switch says; the heading carries the public page's link.

- **Attendees:** one row per PERSON coming, in parties (`eventRows.js partiesOf`): a member, or a buyer who is nobody's guest, then everyone they bring across all their purchases. Someone who bought for guests but is not coming is a grey heading, not counted. **Export** is the same people, one row each, refunded and cancelled by filter.
- **Purchases:** one row per payment: the money, who a public buyer is, and Refund in its own column.
  - **Allocating** (`events_allocate_order`): *Is a member* / *Is a member's guest* / *Not connected*, opened on what the buyer said and the name matches (`utils/name-match.ts`). No money or credits move, so it can be answered again. A buyer who should have come free (Tier 3, their corporate member, or a Tier 3 member's guest) is flagged *may be owed a refund*.
  - **Refund** (`events_refund_order`): pick whose tickets. The ticket price only, never the card fee. The tickets are claimed before Stripe is called; a refusal gives them back; a lost answer leaves the refund `pending` with *Check again*, which looks on the payment first (metadata `event_refund_id`) and only then asks again under the same idempotency key. A refund made in the Stripe dashboard follows through `charge.refunded` (the order's total; a full one cancels everyone), and `refund.failed` gives the tickets back.
- **Check-in:** one row per person, Check in / Undo (`events_check_in`).
- **Member preview:** the member screen on made-up details, paying or free. Nothing can be saved or bought.

- **Send to HubSpot** (`events_hubspot_sync`, in the heading beside the public page link): sends everyone again, below.

Event tickets and their refunds also show in Accounting → Payments (`all_payments_load`, category *Event tickets*, person type *Event buyer* for a non-member).

## HubSpot (2026-12-03)

Marketing's lists (Lindsay, Issue JLathamERT/vfo-edge-functions#677). Every person with a confirmed place is a HubSpot contact with ONE field per event, **"Elite VFO Collective 2027"** (internal `vfo_event_<events.key>`, a dropdown the portal creates itself the first time), set to **Accredited** (their own member record has `vfo_accredited_date`), **General Admission** (everyone else, public buyers included) or **Cancelled**. Marketing builds the two lists from it in HubSpot. Code: `utils/events-hubspot.ts`; the key and the HubSpot calls: [../integrations/hubspot.md](../integrations/hubspot.md).

- **Who is sent:** everyone coming: attendees of kind `buyer`, `corporate` and `guest` (every guest has an email). Guests are General Admission (Jena, 2026-12-03: this year there is no separate Fusion day, so everyone is on one list for Aug 19-20 and Accredited is its own list for Aug 17-18; until then guests were never sent). A member who bought only guests' tickets is not coming, so is not sent themselves. Accredited members are at the main days too, so the all-attendees list in HubSpot takes **Accredited or General Admission**.
- **Swapping a person:** on a free registration, editing a guest (or anyone) to a different email cancels the old row and adds a new one (`eventsRegister` `upsert`), so the old email becomes Cancelled instead of staying on the list. Someone already checked in is corrected in place.
- **When:** after a card payment or a bank payment clears (the webhook's `markPaid`), a free registration saved or changed (portal or Fusion page), a refund (the Refund button, the Stripe dashboard's `charge.refunded`, and `refund.failed` giving tickets back), and an allocation (who a public buyer is decides Accredited). Each runs in the background (`hubspotAfterOrder`); a registration never waits on HubSpot.
- **Worked out again each time** from the database, per email, across every order on the event: anyone still on a `paid` / `registered` order is Accredited or General Admission; anyone who once was but no longer is becomes Cancelled, so they drop off the list. A bank payment still clearing, an unpaid checkout and a Stripe test-mode order send nothing. Safe to repeat.
- **An existing contact** gets only the event field; HubSpot's name and phone for them are left alone. A new contact also gets first name, last name and phone.
- **A failure** (HubSpot refused or unreachable) is logged and rings Jake's `FAILURE_hubspot_sync` bell; **Send to HubSpot** on More ▾ → Events sends everyone again and catches it up.
- **The test site has no HubSpot key**, so nothing is ever sent from it: Send to HubSpot answers *"Test site: nothing was sent to HubSpot. It would send N people …"* with each person's name, email and value.

## Auth

`events_public_load`, `events_member_search`, `events_public_checkout`, `events_fusion_request_link`, `events_fusion_load`, `events_fusion_register` and `automation_EVENT_invoicereceipt` (service role or an admin session) are PUBLIC. The two Fusion token actions never read `body.member_number`: the signed token is the whole credential (#310). `events_member_load`, `events_create_checkout`, `events_register` are `MEMBER_SCOPED_ACTIONS` (they read and write by `member_number` alone) and NOT in `MEMBER_TIER2_ACTIONS`: Tier 1 members see Events. `events_admin_load`, `events_allocate_order`, `events_check_in`, `events_refund_order`, `events_hubspot_sync` are `ADMIN_ONLY_ACTIONS` with no tab key, so that list is their whole gate.

## Code

Edge: `utils/events.ts`, `events-emails.ts`, `events-html.ts`, `events-webhook.ts`, `events-hubspot.ts`, `event-access-link.ts`, `public-member-search.ts`, `integrations/hubspot/client.ts`; `actions/events/*` (`fusion.ts` = the Fusion page). Website: `components/events/*`, `member/MemberEvents.jsx`, `pages/EventsPage.jsx`, `pages/EventsFusionPage.jsx`, `pages/EventPayPage.jsx`, `admin/EventsAdminPage.jsx` + `EventAttendeesTable` / `EventPurchasesTable` / `EventConnectionCell` / `EventRefundDialog` / `EventCheckIn` / `EventTiles` / `eventRows.js`, `lib/events.js`. The shimmering tab label is `components/events/EventsNavLabel.jsx` (still for reduced motion); a collapsed nav bar keeps it beside Menu (`CollapsibleNavBar collapsedExtra`).

**Not exercised:** Issue JLathamERT/vfo-edge-functions#648.
