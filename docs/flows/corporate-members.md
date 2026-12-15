# Corporate members — their own portal, and what they share with their lead

Built 2026-12-15 (Jake, Portal Backlog #100 and #47, plan decision 120). Replaces the view-only copy of the lead's portal (decision 117).

A **corporate member** (`Corporate Member`, `Free Corporate Member`, `Free Corporate Member (Legacy)`) belongs to a **lead member**: `members.connected_member_number`, else the number before the dash (`58147-C1` -> `58147`; `utils/corporate-lead.ts` ↔ `src/components/shared/corporateMember.js`).

## The rules (Jake, 2026-12-15)

- **Their own portal.** They sign in and act as themselves, with everything a member has: their own clients, CIQs, tax cases, vault, Growth Credits, Growth Plan, Auto-Mirror. Their **tier is their lead's** (`memberPortalTier`), and so is the kind of Growth Plan (they have no advisor / accountant category). A lead who is Lost, Removed or has no portal still keeps them out.
- **The lead always sees their corporate members' clients**, view-only, now and later, labelled *Corporate member: <name>*. Nothing to switch on.
- **A corporate member sees none of the lead's clients** until the lead (or an admin for them) switches it on, per person, on the **Corporate member access** card:
  1. **Can see your clients** - every client, view-only, files in the client vaults included. Labelled *Lead member: <name>*.
  2. **Can add clients and upload files** - needs the first. + Add Client then asks *Whose client is this?* (nothing is picked for them: the owner is who gets paid), and a client added for the lead belongs to the lead. Files go to General or Sensitive of any of the lead's clients. Nothing else can be changed.
- Switching the first off ends both, at once.
- **Never shared:** accountant clients (`-PFT` / `-TRA`), either side's own Vault tab, Growth Credits or Growth Plan, and one corporate member's clients with another.
- Fees are masked as on a mirrored client; the agreements and invoices in the client vault show them.
- No agreement to click: the **"i"** beside the title says what each switch shares (`sharingInfo.js`, also on Auto-Mirror and Client Mirroring). No email and no bell when a switch moves.
- A lead and their corporate members are not offered to each other in Auto-Mirror, and the server refuses it (400).
- **Events are unchanged:** a corporate member takes only their own place ([events.md](events.md)); `events_register` / `events_create_checkout` are refused for them (`CORPORATE_REFUSED_ACTIONS`).

## How it is built

| Piece | Where |
|---|---|
| Who may read a client | `memberClientAccessDetail` (`utils/client-ownership.ts`) -> `{ access, relation: mirror / corporate / lead, canUpload }`. Every mirrored read goes through it, so the lead / corporate link needed no change in the read handlers |
| The link itself | `utils/corporate-access.ts`: `corporateClientRelation` (one client), `corporateSharedClients` (the Client Overview list), `myLeadGrants`. Worked out on every read, so a new client is there at once and a member who stops being corporate drops out. A failed read answers no |
| The switches | table `corporate_member_access` ([../tables/members.md](../tables/members.md)); `corporate_access_load` / `corporate_access_set` (`actions/members/corporate-access.ts`), in NO gate list: the lead is the SESSION's member, only an admin names one in the body, and the target must be that lead's own corporate member |
| Adding a client for the lead | `member_add_client { for_lead: true }`: the lead is worked out from the session and must have switch 2 on |
| Uploading | `denyIfCannotUploadToClient` on `member_client_vault_upload_url` / `_upload_notify`, the ONE write a non-owner may make |
| Screens | `CorporateAccessCard.jsx`: the lead's Client Overview (**Corporate members** button, only with an active corporate member) and the admin member profile under Auto-Mirror. `sharedClientLabel.js` = the labels. `AddClientForm` `ownerChoices` |
| Tour | *This portal is yours* (corporate members) and *Your corporate members* (leads), [portal-tours.md](portal-tours.md) |

Sign-in answers the corporate member's OWN `member_number` plus `corporate: true`. A session opened before the release still holds the lead's number in the browser, so corporate members' open sessions are ended at release.
