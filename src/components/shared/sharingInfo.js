// What the "i" says on the three cards that share clients (Jake 2026-12-15):
// Corporate member access, Auto-Mirror and Client Mirroring. Keep these true: they
// are what a member reads before letting someone in (utils/client-ownership.ts and
// utils/corporate-access.ts on the server decide what is actually shared).
const CASE = 'contact details, progress, CIQs, notes and every file in the vault, such as tax returns, signed agreements and invoices'
const FEES = 'Fees and payments are hidden in the case, but the agreements and invoices in the vault show them.'
const NO_CHANGES = "They can download files, but can't change anything."
const STOPPING = "Stopping takes their access away at once, but files already downloaded can't be taken back."

/** Client Mirroring: one client. */
export const mirrorInfo = [{ heading: 'What they can see', points: [`This client's ${CASE}.`, FEES, NO_CHANGES, STOPPING] }]

/** The member a client was mirrored to, on the same card. */
export const mirroredToYouInfo = [{ heading: 'What you can see', points: [`This client's ${CASE}.`, "You can download files, but can't change anything."] }]

/** Auto-Mirror: every client. whose = "your" or "Jake Member's". */
export const autoMirrorInfo = (whose) => [{
  heading: 'What they can see',
  points: [`All of ${whose} clients, now and any added later. Accountants are not included.`, `Each client's ${CASE}.`, FEES, NO_CHANGES, STOPPING],
}]

/** Corporate member access: its two switches. me = "you" or the lead's name. */
export const corporateAccessInfo = (whose, me) => [
  { heading: `Can see ${whose} clients`, points: [`All of ${whose} clients, now and any added later. Accountants are not included.`, `Each client's ${CASE}.`, FEES, NO_CHANGES] },
  { heading: 'Can add clients and upload files', points: [
    `Add new clients for ${me}. Those clients belong to ${me}, not to the corporate member.`,
    `Upload files to the vault of any of ${whose} clients, including tax returns.`,
    "They still can't edit or remove clients, delete files, or start or pay for anything.",
  ] },
  { heading: 'Switching off', points: ["Their access stops at once. Files already downloaded can't be taken back, and clients and files already added stay."] },
]
