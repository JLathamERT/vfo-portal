import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { callApi, setSession, getTrustedDevice, setTrustedDevice } from '../lib/api'
import AuthShell from '../components/shared/AuthShell'
import { PhoneNoticeGate } from '../components/shared/PhoneNotReady'
import LoginError from '../components/shared/LoginError'
import PasswordInput from '../components/shared/PasswordInput'
import LoginCodeStep from '../components/shared/LoginCodeStep'
import { btnPrimary, btnState } from '../components/shared/buttonStyles'
import { useFlash } from '../lib/flash'

const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '14px' }
const labelStyle = { display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--vfo-muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.8px' }

export default function TaxPlannerLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const prefilledEmail = location.state?.email || ''
  // "Login created" goes after 5 seconds, like every confirmation (Jake, 2026-12-18).
  const [fromSetup, setFromSetup] = useState(!!location.state?.fromSetup)
  useFlash(fromSetup, () => setFromSetup(false))
  const [email, setEmail] = useState(prefilledEmail)
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Two-step sign-in (2026-12-02): set once the passcode is right and a code is emailed.
  const [codeStep, setCodeStep] = useState(null)
  const emailRef = useRef(null)
  const passRef = useRef(null)

  // Step 1: the passcode. A trusted device signs straight in; otherwise the server
  // emails a code and answers needs_code. An older backend answers with the token
  // at once, which finish() also takes.
  async function signIn() {
    const emailVal = (email || emailRef.current?.value || '').trim()
    const passVal = passcode || (passRef.current?.value ?? '')
    const deviceToken = getTrustedDevice('tax_planner', emailVal)
    const data = await callApi('tax_planner_login', { email: emailVal, passcode: passVal, device_token: deviceToken })
    if (data.needs_code) {
      if (deviceToken) setTrustedDevice('tax_planner', emailVal, null)
      setCodeStep({ email: emailVal, challenge: data.challenge, masked: data.masked_email, minutes: data.expires_minutes })
      return
    }
    finish(data, emailVal)
  }

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await signIn()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Step 2: the emailed code.
  async function verifyCode(code, trust) {
    const data = await callApi('login_code_verify', { challenge: codeStep.challenge, code, trust_device: trust })
    if (data.device_token) setTrustedDevice('tax_planner', codeStep.email, data.device_token)
    finish(data, codeStep.email)
  }

  function finish(data, emailVal) {
    sessionStorage.removeItem('taxPlannerActiveTab')
    setSession({ token: data.token, email: emailVal, name: data.name, role: 'tax_planner', tax_planner_id: data.tax_planner_id })
    // A logged-out deep link (a bell or emailed client link) arrives as ?next=;
    // only a planner-portal address is followed (#599).
    const next = new URLSearchParams(window.location.search).get('next') || ''
    const safeNext = (next === '/tax-planner' || next.startsWith('/tax-planner?') || next.startsWith('/tax-planner/')) && !next.startsWith('/tax-planner/login')
    navigate(safeNext ? next : '/tax-planner')
  }

  return (
    <AuthShell>
      <PhoneNoticeGate portal="tax_planner">
      <p style={{ fontSize: '11.5px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2.5px', margin: '0 0 10px' }}>Tax Planner Portal</p>
      <h2 style={{ fontFamily: 'Inter, sans-serif', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--vfo-heading)', marginTop: 0, marginBottom: '8px', fontSize: '28px' }}>Sign in</h2>
      {codeStep ? (<>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '14px', marginBottom: '20px' }}>Check your email to finish signing in.</p>
      <LoginCodeStep maskedEmail={codeStep.masked} expiresMinutes={codeStep.minutes || 15} onVerify={verifyCode} onResend={signIn} onBack={() => { setCodeStep(null); setError('') }} />
      </>) : (<>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '14px', marginBottom: '28px' }}>Welcome back — enter your tax planner credentials.</p>
      {fromSetup && <p style={{ color: 'var(--vfo-success-text-2)', fontWeight: 500, fontSize: '13px', marginBottom: '16px', background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.25)', borderRadius: '10px', padding: '10px 14px' }}>Login created. Sign in with your new passcode.</p>}
      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={labelStyle}>Email</label>
          <input ref={emailRef} id="email" name="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" type="email" required style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle}>Passcode</label>
          <PasswordInput ref={passRef} id="password" name="password" autoComplete="current-password" value={passcode} onChange={e=>setPasscode(e.target.value)} placeholder="••••••••" required style={inputStyle} />
        </div>
        <LoginError message={error} portalLabel="Tax Planner" />
        <button type="submit" disabled={loading} style={{ ...btnState(btnPrimary, loading), padding: '13px', fontSize: '15px', marginTop: '4px' }}>{loading ? 'Signing in...' : 'Sign In'}</button>
      </form>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', marginTop: '20px', textAlign: 'center', cursor: 'pointer' }} onClick={()=>navigate('/forgot-password?type=tax_planner')}>Forgot passcode?</p>
      </>)}
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', marginTop: '10px', textAlign: 'center', cursor: 'pointer' }} onClick={()=>navigate('/admin/login')}>← Back to VFOS/ERT sign in</p>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', marginTop: '10px', textAlign: 'center', cursor: 'pointer' }} onClick={()=>navigate('/')}>← Back to portal selection</p>
      </PhoneNoticeGate>
    </AuthShell>
  )
}
