import PathDecisionPage from '../components/shared/PathDecisionPage'

// Public token page for the Tailored Route for Accountants decision email
// (2026-11-12): a path, No, or "I have questions" (components/shared/PathDecisionPage).
// The page never names the program: the accountant does not know it by name.
const COPY = {
  choiceLabels: { vfo_ft: 'VFO FT Accountant', vfo_associate: 'VFO Associate Accountant' },
  noConfirm: "You're about to let us know you won't be moving forward at this time.",
  noThanks: 'Thanks for letting us know. We appreciate you taking the time to meet with us.',
  pathConfirm: label => `You're about to confirm you would like to move forward as a ${label}.`,
  pathFallback: 'VFO accountant',
}

export default function TailoredDecidePage() {
  return <PathDecisionPage copy={COPY} />
}
