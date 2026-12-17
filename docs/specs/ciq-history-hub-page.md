<!-- From VFO Workbench card "CIQ History as its own hub page" (task mxqel406tur76d), spec "Spec: CIQ History as its own hub page", exported 2026-12-16. The spec session's unrelated side note is left out. -->

> **Build notes (2026-12-16, Paxton; the build differs from this spec here).**
> - The page is its own component, `src/components/shared/CiqHistory.jsx`, rendered by MemberCIQ for `ciqView === 'history'`.
> - **No per-version Save as PDF in read-only (mirrored) mode** (Paxton 2026-12-16), matching the One Page Plan's Save CIQ as PDF. Behaviour 7 and the read-only acceptance line are changed by this.
> - **No loading skeleton** (Behaviour 9): the versions are the snapshots MemberCIQ loads when the CIQ opens, so the page has no load of its own.
> - Not yet verified, now checked: `ciq_load_priority_snapshots` is fenced by `denyIfNotOwnOrMirroredCiq` (owner, mirrored member, admin); no tour step targets the History pill; `saveClientPlanPdf` prints "One Page Plan for {client}", "working with {member}", "Version from {date}", then Immediate and Parked only, so no wrapper was needed.

# Spec: CIQ History as its own hub page
Source: Paxton, VFO spec session in Claude chat, 16 Dec 2026. Requester: Paxton

## User story
As a member (advisor) working through a client's CIQ,
I want the CIQ's saved versions on their own CIQ History page, reached from the CIQ menu,
so that I can find past versions of the One Page Plan the same way I find Growth History in the Growth Plan.

As an admin viewing a member's client CIQ,
I want the same CIQ History page,
so that the history looks and works the same wherever I open it.

## Goal
Move the CIQ "History" sub-tab out of the One Page Plan and onto a new CIQ History page, opened from a new card on the CIQ hub (chooser). The new page uses the same layout and behaviour as `GrowthHistory.jsx` (Growth Plan › Growth History).

## Scope
- In:
  - New `CiqHistory` view in `src/components/shared/MemberCIQ.jsx` (`ciqView === 'history'`), or a new `src/components/shared/CiqHistory.jsx` component that MemberCIQ renders.
  - New 5th HubCard "CIQ History" on the CIQ chooser.
  - Remove the Latest Version / History pill row from the One Page Plan view.
  - Applies wherever `MemberCIQ` renders: the member's CIQ tab, the client page's CIQ tab, and the admin views of both (read-only mode included).
- Out:
  - The client portal's read-only One Page Plan (`OnePagePlanView.jsx`, Premium client's My Plan tab). It keeps its own Latest Version / History pills.
  - A CIQ activity log. Growth History's "Activity Log" box has no CIQ equivalent (CIQ only stores snapshots), and none is added.
  - Any database change.

## Behaviour
1. The CIQ chooser (completed CIQ) shows 5 HubCards: Diagnostic, Report, Prioritize, One Page Plan, **CIQ History**. The new card has the title "CIQ History", sub "Previous versions of the One Page Plan", accent `#5a6b85` (the same accent as the Growth History card in `GrowthHub.jsx`).
2. The CIQ History card is locked until priorities are completed, the same as the One Page Plan card. While `activeCiq.priorities_completed_at` is empty it is rendered `disabled` with the sub "Complete Prioritize first" and no status. Once priorities are completed it is clickable (in `readOnly` mode too) and shows the status "N saved versions", or no status when there are none.
3. Clicking it sets `ciqView = 'history'`. The page shows `HubMenuBar` ("CIQ Menu", back to the chooser), then a `TrackHero` with eyebrow "CIQ", title "CIQ History", and meta "Every saved version of <client first last>'s One Page Plan, newest first."
4. Below the hero sits one `ProfileCard` (icon `layers`, title "Past Versions") listing every `ciq_priority_snapshots` row for this CIQ, newest `saved_at` first.
5. Each row shows the date and time (`formatDateTime(saved_at)`), "Saved by <saved_by>", and a count such as "3 immediate · 2 parked". It also has a ▼/▲ toggle. Clicking a row expands it inline (accordion, like `ArchivedRow` in `GrowthHistory.jsx`). Clicking it again collapses it. More than one row may be open at once, the same as Growth History.
6. An expanded row shows that snapshot's Immediate Priorities (`decision = 'prioritize'` and `progress_status != 'completed'`) and Parked Priorities (`decision = 'park'`). Labels use the same rules as `renderPlanItems`: the `other_focus` item uses `item_value`, and a "Business Advisory — X" section shows as "<label> — X" with section "Business Advisory". No progress controls appear here.
7. Each expanded row has its own one-click **Save as PDF** button (`PdfExportButton oneClick`, right-aligned under the two lists). It saves just that version: the CIQ client's name in the title, "working with <member name>", and "Version from <date>", followed by its Immediate and Parked boxes (no Completed box, the same as on screen). It is available in `readOnly` mode too. *(Build: hidden in `readOnly` mode, see the build notes.)*
8. Empty state: "No saved versions yet. A version is saved each time priorities are updated."
9. Loading: show `HeroSkeleton` plus one `ProfileCardSkeleton`, as Growth History does. *(Build: not needed, see the build notes.)*
10. The One Page Plan view no longer shows the Latest Version / History pills. It always shows the latest version (today's `oppSubTab === 'latest'` content). `oppSubTab`, `selectedSnapshot` and the snapshot branch of `displayPriorities` are removed from the One Page Plan view. Update Progress and Save CIQ as PDF stay where they are.
11. Snapshots keep being written exactly as now (`ciq_save_priority_snapshot` on Prioritize save). After a save, the History page shows the new version the next time it opens.

## Data
Checked on VFO Staging (`yxolcioazczlhruprmrb`), 16 Dec 2026:
- `ciq_priority_snapshots(id bigint, ciq_id bigint, saved_by text, saved_at timestamptz, snapshot jsonb)`. `snapshot` is an array of priority items (`item_key, item_label, item_section, item_value, decision, notes, progress_status`). Staging has 4 snapshots across 2 CIQs, with up to 13 items each.
- `saved_by` is free text (the session name, member name or member number at save time), not a foreign key.
- No migration.

## API
- Per-version PDF: client-side, no handler. Reuse `saveClientPlanPdf({ plan, version, clientName, memberName })` from `src/components/shared/ciqPdf.js`, passing `plan = { priorities_completed_at: activeCiq.priorities_completed_at }` and `version = { saved_at, items: <the snapshot's item array> }` (`planBoxes` already reads raw snapshot items, the same as `drawHistory` does). If the shared title needs to differ for a member, add a thin `saveCiqVersionPdf` wrapper in `ciqPdf.js` instead of copying the code.
- Reuse `ciq_load_priority_snapshots({ ciq_id })`, which MemberCIQ already calls when a CIQ opens and returns `{ snapshots }`. No new handler is needed, and the page can use the `snapshots` state MemberCIQ already holds.
- Server-side checks: the handler must return snapshots only to a caller who may read that CIQ (the owning member, an admin, or the client-page context that already loads it). This page adds no new access path, but confirm that the handler enforces this.

## UI
- `src/components/shared/MemberCIQ.jsx`
  - Chooser (`ciqView === 'chooser'`): add the 5th `HubCard`.
  - New `ciqView === 'history'` branch (or `<CiqHistory ciq={activeCiq} snapshots={snapshots} client={client} onBack=… />`).
  - One Page Plan (`ciqView === 'onePagePlan'`): delete the sub-tab pill row and the `oppSubTab === 'history'` block. Unwrap the `latest` block, drop `oppSubTab`/`setOppSubTab` and `selectedSnapshot`, and remove the `setOppSubTab('latest')` / `setSelectedSnapshot(null)` calls in the back handlers and in `openCiq`.
- The chooser's History HubCard follows the One Page Plan card's pattern: `activeCiq.priorities_completed_at ? <HubCard … onClick/> : <HubCard … sub="Complete Prioritize first" disabled />`.
- Reuse from Growth History: `TrackHero`, `ProfileCard`, `rowRule`, `INK`/`MUTED`, and skeletons. If `ArchivedRow`'s expand pattern is lifted into a shared piece, keep `GrowthHistory.jsx` unchanged in behaviour.
- `src/components/shared/skeletons/portal.jsx`: add a skeleton for `history` if MemberCIQ picks skeletons per view.
- Tours: check `memberTourSteps.js` / `clientTourSteps.js` for any step that targets the One Page Plan's History pill, and repoint it to the hub card.

## Mockups
Canvas: CIQ History page mockups (a claude.ai artifact; the PDF is on the Workbench card).
- **CIQ hub (chooser)**: the MemberCIQ chooser with the new "CIQ History" HubCard (accent #5a6b85, status "3 saved versions"), shown unlocked. Before Prioritize is completed it is disabled, reading "Complete Prioritize first", like One Page Plan.
- **CiqHistory**: the new page, with CIQ Menu bar, hero, and a "Past Versions" ProfileCard with 3 rows. The first row is expanded to show Immediate / Parked and its own Save as PDF button.
- **One Page Plan**: the existing view with the Latest Version / History pill row struck out as removed. Everything else is unchanged.

## Acceptance
- On staging, open a completed CIQ that has snapshots. The chooser shows 5 cards, and "CIQ History" shows the correct "N saved versions".
- Open CIQ History. Rows match `select saved_at, saved_by from ciq_priority_snapshots where ciq_id = X order by saved_at desc`, with the same count and order.
- Expand a row. Its Immediate and Parked items match that snapshot's JSON.
- "CIQ Menu" returns to the chooser.
- The One Page Plan shows no pill row. Update Progress and Save CIQ as PDF still work.
- A CIQ with no snapshots shows the empty-state text, and the card shows no status.
- A CIQ whose priorities aren't completed yet shows the CIQ History card disabled with "Complete Prioritize first".
- Expand a version and click Save as PDF: the PDF contains only that version, headed "Version from <date>", and its Immediate and Parked items match the screen.
- The same holds from the admin member-detail CIQ, the client page CIQ tab, and read-only mode. *(Build: read-only mode has no Save as PDF.)*
- The client portal's My Plan tab (`OnePagePlanView`) is unchanged and still has its History pill.
- Growth History is unchanged.

## Decisions (answered by Paxton, 16 Dec 2026)
- Each past version gets its own Save as PDF.
- The CIQ History card stays locked until Prioritize is completed.
- "Saved by" shows the stored text as-is, even where older rows hold a member number.
- (Build) A mirrored member gets no per-version Save as PDF.

## Open questions for Jake
- None.
