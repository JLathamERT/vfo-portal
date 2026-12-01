import PathDecisionPage from '../components/shared/PathDecisionPage'

// Public token page for the Partnership Fast Track "Undecided" decision email:
// VFO Fast Track / VFO Associate / No, and since 2026-12-01 "I have questions"
// (the same loop as the Tailored Route, components/shared/PathDecisionPage).
// The email links with lowercase slugs, so the confirm copy needs display labels.
const COPY = {
  choiceLabels: { vfo_ft: 'VFO Fast Track', vfo_associate: 'VFO Associate' },
  noConfirm: "You're about to let us know you won't be joining the Partnership Fast Track at this time.",
  noThanks: 'Thanks for letting us know. We appreciate you taking the time to explore the Partnership Fast Track with us.',
  pathConfirm: label => `You're about to confirm you would like to move forward with the ${label} option.`,
  pathFallback: 'Partnership Fast Track',
}

export default function PftDecidePage() {
  return <PathDecisionPage copy={COPY} />
}
