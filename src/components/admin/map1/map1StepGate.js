// MAP 1 step order (Jake, 2026-12-21): a step opens once the one before it is done, as
// on the tax track (TaxPrioritiesTab stepGate, docs/flows/tax-planning.md "STEP
// PREREQUISITE GATING"). Two of its rules:
//   - a step already answered never locks, so history stays editable;
//   - "answered" is not "go ahead": No response, No show and a declined email keep the
//     next step locked.
// Unlike tax, a client's No skips nothing: on a member-run case the PIP Follow Up
// decision waits for the service level whatever they said (Jake, 2026-12-21).
// On screen only: msm_save_client_task still accepts a write to a locked step.
//
// Steps are matched by program_client_tasks.name, as the rest of the MAP 1 track does.
// The PC Admin phase is automatic and has no gate.

const DECLINED = ['Send declined email', 'Sent declined email']
const PAID = ['succeeded', 'processing', 'check_pending']

// The steps drawn indented, under the step each belongs to (Jake, 2026-12-21).
export const MAP1_SUB_STEPS = {
  'Who is completing the tracking for this client?': ['Call arranged with client', 'Call outcome'],
  'PIP Initial presentation': ['CIQ complete', 'Prioritization complete'],
  'PIP Follow up presentation': ['Client PIP decision', 'Priorities Decided (and Risk Profile if applicable)', 'Service level decided'],
}
const SUB_STEP_NAMES = Object.values(MAP1_SUB_STEPS).flat()
export const isMap1SubStep = name => SUB_STEP_NAMES.includes(name)
// The steps only a member-run case has: the indented ones and the PIP 1 email. On a VFOS
// case nothing draws, counts or waits for them. KEEP IN SYNC with MEMBER_STEPS in the
// edge repo's overview-map1.ts.
export const isMap1MemberStep = name => isMap1SubStep(name) || name === 'PIP 1 Confirmation Email'

// The MAP 1 steps a member answers on a case they run (plan step 2, 2026-12-21). The
// email steps (MAP1_EMAIL_STEPS) have their own member actions and send today's VFO
// Services wording until the member-run emails exist (plan step 4). KEEP IN SYNC with MEMBER_EDITABLE_STEPS in the edge repo's
// actions/clients/member-holistic-save-step.ts, which enforces it.
export const MAP1_MEMBER_EDITABLE = [
  'Call arranged with client', 'Call outcome', 'PIP Initial presentation', 'CIQ complete', 'Prioritization complete',
  'PIP Follow up presentation', 'Client PIP decision', 'Priorities Decided (and Risk Profile if applicable)', 'Service level decided',
]
export const MAP1_EMAIL_STEPS = ['PIP 1 Confirmation Email', 'PIP Follow-up Confirmation Email', 'PIP Follow Up decision']

/** What stops this step, as a short reason; null = open. */
export function map1StepLock(taskName, { statusOf, memberRun, pay1Status }) {
  const before = name => `Complete "${name}" first`
  const confirmed = name => {
    const s = statusOf(name)
    if (DECLINED.includes(s)) return 'The client declined the meeting'
    return s ? null : before(name)
  }
  const completed = name => (statusOf(name) === 'Completed' ? null : before(name))
  const answered = name => (statusOf(name) ? null : before(name))

  switch (taskName) {
    case 'Call outcome':
      return statusOf('Call arranged with client') === 'Call arranged' ? null : before('Call arranged with client')
    case 'PIP 1 Confirmation Email': return answered('Call outcome')

    case 'PIP Initial presentation': return memberRun ? confirmed('PIP 1 Confirmation Email') : null
    case 'CIQ complete': return completed('PIP Initial presentation')
    case 'Prioritization complete': return completed('CIQ complete')
    case 'PIP Follow-up Confirmation Email': return completed(memberRun ? 'Prioritization complete' : 'PIP Initial presentation')

    case 'PIP Follow up presentation': return confirmed('PIP Follow-up Confirmation Email')
    case 'Client PIP decision': return completed('PIP Follow up presentation')
    case 'Priorities Decided (and Risk Profile if applicable)': return answered('Client PIP decision')
    case 'Service level decided': return answered('Priorities Decided (and Risk Profile if applicable)')
    case 'PIP Follow Up decision': return memberRun ? answered('Service level decided') : completed('PIP Follow up presentation')

    // Either one, once the first payment is made (a bank payment or check on its way counts).
    case 'Move to Regular Priorities':
    case 'Move to Tax Priorities':
      return PAID.includes(pay1Status) ? null : 'Unlocks when the first payment is made'
    default: return null
  }
}
