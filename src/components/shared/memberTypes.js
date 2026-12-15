// The member-type vocabularies, shared by the admin member profile (MembersPanel)
// and anything else that has to offer the same list — e.g. the membership-fee
// plan's "member type from renewal" picker.

export const MEMBER_TYPES = [
  'Implementation', 'Catalyst', 'Catalyst A', 'Free Catalyst',
  'Fusion', 'Fusion A', 'Fusion A - I/M', 'Free Fusion', 'Free Legacy TBM', 'Legacy Fusion',
  'Accelerator', 'Accelerator A', 'Legacy Accelerator',
  'Corporate Member', 'Free Corporate Member', 'Free Corporate Member (Legacy)',
  'Financial Collaborator', 'VFO Reconciliation (Free)'
]

export const ACCOUNTANT_TYPES = [
  'Implementation - VFO FT (Direct)',
  'Implementation - VFO FT (Advisor)',
  'Advanced (Direct)', 'Advanced (Advisor)',
  'Plus (Direct)', 'Plus (Advisor)',
  'VFO FT (Direct)', 'VFO FT (Advisor)',
  'VFO Associate (Direct)', 'VFO Associate (Advisor)',
  'Team Member',
  'Survey #1', 'Survey #2', 'Survey #3',
  'FAC Historic',
]

// How a type is shown. The saved value keeps "(Advisor)" because tiers, KPI families
// and sign-in match it exactly; people see "(Advisor Partnership)" (Jake 2026-12-15).
export function memberTypeLabel(type) {
  return String(type || '').replace(/ \(Advisor\)$/, ' (Advisor Partnership)')
}
