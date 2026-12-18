import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { callApi, setSession } from '../lib/api'
import AuthShell from '../components/shared/AuthShell'
import LoginError from '../components/shared/LoginError'
import PasswordInput from '../components/shared/PasswordInput'
import { btnPrimary, btnState } from '../components/shared/buttonStyles'
import { useFlash } from '../lib/flash'

const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '14px' }
const labelStyle = { display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--vfo-muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.8px' }

export default function SpecialistLogin() {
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
  const emailRef = useRef(null)
  const passRef = useRef(null)

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const emailVal = (email || emailRef.current?.value || '').trim()
      const passVal = passcode || (passRef.current?.value ?? '')
      const data = await callApi('specialist_login', { email: emailVal, passcode: passVal })
      sessionStorage.removeItem('specialistActiveTab')
      setSession({ token: data.token, email: emailVal, name: data.name, role: 'specialist', expert_id: data.expert_id })
      navigate('/specialist')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <p style={{ fontSize: '11.5px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2.5px', margin: '0 0 10px' }}>Specialist Portal</p>
      <h2 style={{ fontFamily: 'Inter, sans-serif', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--vfo-heading)', marginTop: 0, marginBottom: '8px', fontSize: '28px' }}>Sign in</h2>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '14px', marginBottom: '28px' }}>Welcome back — enter your specialist credentials.</p>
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
        <LoginError message={error} portalLabel="Specialist" />
        <button type="submit" disabled={loading} style={{ ...btnState(btnPrimary, loading), padding: '13px', fontSize: '15px', marginTop: '4px' }}>{loading ? 'Signing in...' : 'Sign In'}</button>
      </form>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', marginTop: '20px', textAlign: 'center', cursor: 'pointer' }} onClick={()=>navigate('/forgot-password?type=specialist')}>Forgot passcode?</p>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', marginTop: '10px', textAlign: 'center', cursor: 'pointer' }} onClick={()=>navigate('/')}>← Back to portal selection</p>
    </AuthShell>
  )
}
