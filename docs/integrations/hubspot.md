# HubSpot

Marketing's CRM (Lindsay, Jena). The portal writes to it for one thing only: event registrants, for the marketing lists ([../flows/events.md](../flows/events.md) *HubSpot*). Built 2026-12-03, Issue JLathamERT/vfo-edge-functions#677. Direct from the portal, no Zapier (Jake).

## The key

- **`HUBSPOT_TOKEN`**, a Supabase secret on **live only** ([env-vars.md](env-vars.md)). The test site has none, so it can never write fake contacts into the real HubSpot.
- It is a HubSpot **service key**, made by a super admin in marketing's HubSpot: Settings → Integrations → *Legacy Apps* → *Create* → **Service key** (HubSpot no longer lets anyone create the old "private app"; the service key replaced it). Scopes: `crm.objects.contacts.read`, `crm.objects.contacts.write`, `crm.schemas.contacts.read`, `crm.schemas.contacts.write`. Made with Jena on 2026-12-03 and added by Jake.
- To replace it: make a new service key with the same scopes, set it as `HUBSPOT_TOKEN` on live, then press Send to HubSpot on More ▾ → Events to prove it works. Setting a secret bumps every function's version (#485).

## The calls (`integrations/hubspot/client.ts`, `utils/events-hubspot.ts`)

| Call | When |
|---|---|
| `GET /crm/v3/properties/contacts/<name>`, then `POST /crm/v3/properties/contacts` on 404 | Every send: makes the event's dropdown field (`vfo_event_<events.key>`, label = event name + year, group *Contact information*, values Accredited / General Admission / Cancelled) the first time |
| `POST /crm/v3/objects/contacts/batch/read` (`idProperty: email`) | Which of the people are already contacts, so their name and phone are left alone |
| `POST /crm/v3/objects/contacts/batch/upsert` (`idProperty: email`) | Sets the field (and, for a new contact, first name, last name, phone). 100 per call |

20 s timeout per call, no retries: a failure rings `FAILURE_hubspot_sync` and Send to HubSpot catches up.

**Marketing contacts:** a contact made through an integration may arrive as a non-marketing contact, depending on the account's settings. Lindsay sets them to marketing in HubSpot if she needs to email them.
