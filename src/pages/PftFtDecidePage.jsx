import { useSearchParams } from 'react-router-dom'
import TokenShell from '../components/shared/TokenShell'

// Public token page for the follow-up email a Partnership Fast Track or Tailored
// Route path pick used to send ("I Don't Need Another Meeting - Confirm
// Onboarding" / "I'd Like Another Meeting"). Retired 2026-12-01 (Jake): the pick
// now goes straight to Accountant Onboarding and nobody asks for another meeting.
// Emails already sent still link here, so the page answers every click with the
// same note and records nothing (the backend action is a no-op too).
export default function PftFtDecidePage() {
  const [searchParams] = useSearchParams()
  const valid = !!searchParams.get('token')
  return (
    <TokenShell maxWidth={520}>
      <div style={{ textAlign: 'center', padding: '12px 0' }}>
        <div style={{ width: '72px', height: '72px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px', background: (valid ? '#16a34a' : '#ef4444') + '20', color: valid ? '#16a34a' : '#ef4444' }}>
          <span style={{ fontSize: '30px', lineHeight: 1, fontWeight: 700 }}>{valid ? '✓' : '!'}</span>
        </div>
        <h1 style={{ fontSize: '24px', fontWeight: 700, color: 'var(--vfo-ink)', marginBottom: '12px' }}>{valid ? 'No Further Action Needed' : 'Something Went Wrong'}</h1>
        <p style={{ fontSize: '15px', color: 'var(--vfo-muted)', lineHeight: 1.6 }}>
          {valid
            ? 'Your onboarding is already under way and our team will be in touch with your next steps. If you have any questions, simply reply to the email.'
            : 'Invalid link - missing required parameters.'}
        </p>
      </div>
    </TokenShell>
  )
}
