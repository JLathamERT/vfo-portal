import { useEffect, useState, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSession, endSession, callApi, loadCachedData, loadCachedAction, clearCachedData, getLastSeen, setLastSeen } from '../lib/api'
import MemberWebsitePlugin from '../components/shared/MemberWebsitePlugin'
import MemberVault from '../components/shared/MemberVault'
import MemberCIQ from '../components/shared/MemberCIQ'
import MemberGCMarketplace, { GCMarketplaceSkeleton } from '../components/member/MemberGCMarketplace'
import MemberEvents, { MemberEventsSkeleton } from '../components/member/MemberEvents'
import MemberMSMTracking, { MemberProgramLoading } from '../components/member/MemberMSMTracking'
import MemberTaxDiagnostic from '../components/member/MemberTaxDiagnostic'
import ClientOverviewPanel from '../components/admin/ClientOverviewPanel'
import MemberShowroom from '../components/member/MemberShowroom'
import MemberGrowthPlan from '../components/member/MemberGrowthPlan'
import PortalHeader from '../components/shared/PortalHeader'
import { BlackFridayStrip } from '../components/shared/BlackFridayPromo'
import MemberNavBar, { orderMemberPrograms, TIER1_TABS, memberTabsShown } from '../components/member/MemberNavBar'
import GuidedTour from '../components/tours/GuidedTour'
import NotReadyCard from '../components/shared/NotReadyCard'
import { MEMBER_TOUR_STEPS } from '../components/tours/memberTourSteps'
import AppearanceCard from '../components/shared/AppearanceCard'
import CalendarCard from '../components/shared/CalendarCard'
import { HeroAvatar } from '../components/shared/TrackKit'
import { cardBox, DotText, Field, FormGrid, formInput, formLabel, formReadOnly, PersonName, ProfileCard, ProfileHero, SaveBar, SETTINGS_WIDTH, SettingsHeader, useSettingsReturn } from '../components/shared/ProfileKit'
import { btnPrimary, btnSecondary } from '../components/shared/buttonStyles'
import { usePortalTheme } from '../lib/theme'
import { usePreloadPages } from '../lib/preloadPages'
import { useIsPhone } from '../lib/useMediaQuery'
import { statusColor } from '../components/shared/statusColors'
import { HEADSHOTS_URL } from '../lib/environment'
import SpecialistPicker from '../components/shared/SpecialistPicker'

const HEADSHOT_SUPABASE = HEADSHOTS_URL
// Prepend https:// to a bare domain so member website links resolve as absolute.
const normalizeUrl = (u) => { const s = (u || '').trim(); return s && !/^https?:\/\//i.test(s) ? 'https://' + s : s }
import vfoCertifiedSeal from '../assets/vfo-certified-emblem.png'
import vfoAccreditedSeal from '../assets/vfo-accredited-emblem.png'
import { MemberEditProfileSkeleton, MemberProfileDetailsSkeleton, MemberTabSkeleton } from '../components/shared/Skeleton'
import { CORPORATE_TYPES, leadMemberNumberOf, findLeadMember } from '../components/shared/corporateMember'
import { formatDate } from '../lib/dates'
import MemberBrandingCard from '../components/shared/MemberBrandingCard'
import MultiValueInput from '../components/shared/MultiValueInput'
import MemberProfileDetails, { PayoutStatusLine } from '../components/shared/MemberProfileDetails'
import ImageCropModal from '../components/admin/ImageCropModal'
import PasswordInput from '../components/shared/PasswordInput'
import { isGoneStatus, MEMBER_ENDED_COLOR, memberFacingStatus } from '../lib/memberDiscussing'
import { memberTypeLabel } from '../components/shared/memberTypes'
import { usePreloadMyCalendar } from '../lib/calendarConnect'
import { FLASH_MS } from '../lib/flash'

export default function MemberPortal() {
  usePreloadMyCalendar()
  const navigate = useNavigate()
  const session = getSession()
  usePortalTheme()
  const isPhone = useIsPhone()
  const [pickedTab, setActiveTab] = useState(() => {
    const qs = new URLSearchParams(window.location.search)
    // Land returning Stripe buyers (/member?gc_success=1) on the GC Marketplace.
    if (qs.get('gc_success') === '1') return 'gc'
    // Back from paying for event tickets, or the event link.
    if (qs.get('event_paid') === '1' || qs.get('tab') === 'events') return 'events'
    // Tax intake (2026-09-17): the $500 deposit Checkout returns to
    // ?tab=msm_tax&intake=<id>&paid=1, which lands on the Tax Planning tab
    // regardless of the tab the member last used.
    if (qs.get('intake')) return 'msm_tax'
    // The Client Mirroring email's Open Client Overview button (L5).
    if (qs.get('tab') === 'client_overview') return 'client_overview'
    // Back from paying a tax deposit started on the Tax Diagnostic tab.
    if (qs.get('tab') === 'tax_diagnostic') return 'tax_diagnostic'
    return sessionStorage.getItem('memberActiveTab') || 'profile'
  })
  const [showSettings, setShowSettings] = useState(false)
  // The Black Friday strip's click opens Buy Credits on the GC Marketplace (2026-11-20).
  const [gcBuyKey, setGcBuyKey] = useState(0)
  const [memberData, setMemberData] = useState(null)
  // A corporate member: their own portal, on their lead's tier (2026-12-15).
  const corporate = !!session?.corporate
  const [allMembers, setAllMembers] = useState([])
  const [memberConnections, setMemberConnections] = useState([])
  const [allExperts, setAllExperts] = useState([])
  const [exclusions, setExclusions] = useState([])
  const [ecoMap, setEcoMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [enabledPrograms, setEnabledPrograms] = useState([])
  // null until msm_load_enabled_programs answers: the member's tier is unknown till then.
  const [features, setFeatures] = useState(null)
  // Portal licensing L6: the member tier, from the member type (null = not loaded yet).
  const tier1 = features ? features.member_tier === 1 : null
  // A Tier 1 member is never drawn a hidden tab, not even for the paint before the
  // effect below moves them to Profile.
  const eventsEnabled = features?.events === true
  const activeTab = (tier1 && pickedTab && !TIER1_TABS.includes(pickedTab)) || (features && pickedTab === 'events' && !eventsEnabled) ? 'profile' : pickedTab
  const [allPrograms, setAllPrograms] = useState([])

  useLayoutEffect(() => {
    if (!session || session.role !== 'member') { navigate('/member/login?next=' + encodeURIComponent(window.location.pathname + window.location.search)); return }
    if (sessionStorage.getItem('memberOpenView') === 'settings') {
      sessionStorage.removeItem('memberOpenView')
      setShowSettings(true); setActiveTab(null)
    }
    // Re-mount (e.g. Back from a client page): draw the last portal at once, refresh behind it.
    const snap = getLastSeen(`memberportal:${session.member_number}`)
    if (snap) { applyData(snap.data, snap.progData, snap.enabledData); setLoading(false) }
    loadData(!!snap)
  }, [])

  useEffect(() => {
    if (activeTab) sessionStorage.setItem('memberActiveTab', activeTab)
    else sessionStorage.removeItem('memberActiveTab')
  }, [activeTab])

  // Portal licensing L6: a Tier 1 member landing on a hidden tab (remembered, or a
  // deep link such as ?gc_success=1 / ?intake=) is put on Profile instead.
  useEffect(() => {
    if (tier1 && pickedTab && !TIER1_TABS.includes(pickedTab)) setActiveTab('profile')
  }, [tier1, pickedTab])

  async function loadData(quiet) {
    try {
      // loadData re-runs after saves (onDataChange) — clear any prior banner first.
      setLoadError(null)
      const [data, progData, enabledData] = await Promise.all([
        loadCachedData(),
        loadCachedAction('msm_load_programs'),
        callApi('msm_load_enabled_programs', { member_number: session.member_number }),
      ])
      applyData(data, progData, enabledData)
      setLastSeen(`memberportal:${session.member_number}`, { data, progData, enabledData })
    } catch (err) {
      console.error('Load error:', err)
      if (quiet !== true) setLoadError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  function applyData(data, progData, enabledData) {
    const me = (data.members || []).find(m => m.member_number === session.member_number)
    setMemberData(me || null)
    // Full roster is kept only to name a corporate member's lead member.
    setAllMembers(data.members || [])
    setMemberConnections(data.member_connections || [])
    setAllExperts(data.experts || [])
    const myExclusions = (data.exclusions || [])
      .filter(e => e.member_number === session.member_number)
      .map(e => e.expert_id)
    setExclusions(myExclusions)
    const eco = {}
    ;(data.ecosystems || []).forEach(e => {
      if (!eco[e.expert_id]) eco[e.expert_id] = []
      eco[e.expert_id].push(e.name)
    })
    setEcoMap(eco)
    setAllPrograms(progData.programs || [])
    setEnabledPrograms(enabledData.enabled || [])
    setFeatures(enabledData.features || {})
  }

  async function signOut() { await endSession(); navigate('/') }
  function handleTitleClick() { setShowSettings(false); setActiveTab('profile') }
  // Settings keeps the tab you were on (drawn hidden underneath) so Back returns to it.
  const settingsReturn = useSettingsReturn(navigate)
  function closeSettings() { settingsReturn.back(() => { setShowSettings(false); if (!activeTab) setActiveTab('profile') }) }

  usePreloadPages('client')
  if (!session) return null

  const taxIntakeEnabled = features?.tax_intake === true
  const orderedEnabledPrograms = orderMemberPrograms(allPrograms, enabledPrograms, features)
  // The guided tour (2026-12-10) reads the same tab list the bar draws.
  // This member leads corporate members: the access card, and its tour step.
  const hasCorporate = allMembers.some(m => leadMemberNumberOf(m) === session.member_number && m.elite_status === 'Active')
  // A corporate member has no advisor / accountant category of their own: their Growth
  // Plan is the kind their lead has.
  const planCategory = memberData?.member_category || findLeadMember(allMembers, memberData)?.member_category
  const tourTabs = memberTabsShown({ programs: orderedEnabledPrograms, websiteEnabled: !!memberData?.website_enabled, tier1, eventsEnabled })

  return (
    // Phone: room under the page for the floating Help (?) button, which sat
    // over a page's last button (MemberHelpButton, bottom-right).
    <div style={{ minHeight: '100vh', background: 'var(--vfo-page)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', ...(isPhone ? { paddingBottom: '64px' } : {}) }}>
      <PortalHeader name={session.name} onTitleClick={handleTitleClick} actions={[
        { key: 'settings', label: 'Settings', onClick: () => { if (!showSettings) settingsReturn.open(); setShowSettings(true) } },
        { key: 'signout', label: 'Sign Out', onClick: signOut },
      ]}>
        {/* The bell inside: the member's rows are scoped server-side to their own
            login email - never the 'admin'/'all' broadcasts (#259). */}
        {!showSettings && <MemberNavBar activeTab={activeTab} onSelect={setActiveTab} programs={orderedEnabledPrograms} websiteEnabled={!!memberData?.website_enabled} tier1={tier1} eventsEnabled={eventsEnabled} />}
      </PortalHeader>

      {/* Black Friday (2026-11-20): above every tab, for the members who have the
          Growth Credits marketplace (Tier 1 has none). Hidden when no sale is on. */}
      {tier1 === false && (
        <BlackFridayStrip onShop={() => { setShowSettings(false); setActiveTab('gc'); setGcBuyKey(k => k + 1) }} />
      )}

      {showSettings && <MemberSettings session={session} onBack={closeSettings} />}

      <div style={{ display: showSettings ? 'none' : 'contents' }}>
          {loadError && (
            <div style={{ maxWidth: '980px', margin: '20px auto 0', padding: '0 var(--vfo-gutter)' }}>
              <div style={{ background: 'rgba(217,48,37,0.10)', border: '1px solid rgba(217,48,37,0.32)', borderRadius: '12px', padding: '14px 16px' }}>
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#d93025', marginBottom: '6px' }}>We couldn't load your portal</div>
                <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', wordBreak: 'break-word' }}>{loadError}</div>
                <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', marginTop: '6px' }}>Please refresh the page — if this keeps happening, contact your VFO team.</div>
              </div>
            </div>
          )}

          <div style={{ flex: 1, overflow: 'auto' }}>
          {loading && activeTab && (activeTab === 'profile_edit' ? <MemberEditProfileSkeleton /> : activeTab === 'gc' ? <GCMarketplaceSkeleton /> : activeTab === 'events' ? <MemberEventsSkeleton /> : activeTab.startsWith('msm_') && activeTab !== 'msm_home' ? <MemberProgramLoading tab={activeTab} /> : <MemberTabSkeleton tab={activeTab} />)}

          {!loading && activeTab === 'profile' && memberData && (
            <MemberProfile member={memberData} allMembers={allMembers} memberConnections={memberConnections} />
          )}
          {!loading && activeTab === 'profile_edit' && memberData && (
            <MemberEditProfile member={memberData} onSaved={() => { clearCachedData(); setActiveTab('profile'); loadData() }} />
          )}
          {!loading && (activeTab === 'msm_home' || activeTab?.startsWith('msm_')) && memberData && (
            <MemberMSMTracking member={memberData} activeTab={activeTab} onNavigate={setActiveTab} />
          )}
          {!loading && activeTab === 'client_overview' && <ClientOverviewPanel mode="member" canAddClient={taxIntakeEnabled} canAutoMirror hasCorporate={hasCorporate} corporate={corporate} />}
          {!loading && activeTab === 'tax_diagnostic' && memberData && <MemberTaxDiagnostic member={memberData} />}
          {!loading && activeTab === 'specialists' && memberData && (
            <MemberSpecialists member={memberData} allExperts={allExperts} exclusions={exclusions} ecoMap={ecoMap} onDataChange={loadData} />
          )}
          {!loading && activeTab === 'showroom' && <MemberShowroom experts={allExperts} exclusions={exclusions} ecoMap={ecoMap} showMemberServices showRevenueShare showVault showAccredited />}
          {!loading && activeTab === 'website' && memberData && memberData.website_enabled && (
            <div style={{ maxWidth: '800px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
              <MemberWebsitePlugin member={memberData} onDataChange={loadData} />
            </div>
          )}
          {!loading && activeTab === 'ciq' && (
            <div style={{ maxWidth: '900px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
              <MemberCIQ memberNumber={session.member_number} memberName={session.name || session.member_number} ciqEnabled={session.ciq_enabled} ciqVfosManaged={session.ciq_vfos_managed} isAdmin={false} />
            </div>
          )}
          {!loading && activeTab === 'growthplan' && (
            (planCategory === 'advisor' || planCategory === 'accountant')
              ? <MemberGrowthPlan memberNumber={session.member_number} memberName={session.name || session.member_number} variant={planCategory === 'accountant' ? 'accountant' : 'advisor'} />
              : <ComingSoon title="Growth Plan" />
          )}
          {!loading && activeTab === 'events' && eventsEnabled && (
            <div style={{ maxWidth: '980px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
              <MemberEvents memberNumber={session.member_number} corporate={corporate} />
            </div>
          )}
          {!loading && activeTab === 'gc' && (
            <div style={{ maxWidth: '980px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
              <MemberGCMarketplace memberNumber={session.member_number} openBuyKey={gcBuyKey} />
            </div>
          )}
          {!loading && activeTab === 'vault' && (
            <div style={{ maxWidth: '800px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
              <MemberVault memberNumber={session.member_number} />
            </div>
          )}
          </div>
      </div>

      <GuidedTour steps={MEMBER_TOUR_STEPS} tabs={tourTabs}
        ctx={{ tier1, corporate, hasCorporate, canAddClient: taxIntakeEnabled }}
        ready={!loading && !!memberData && tier1 !== null}
        prefetch={() => { const n = memberData?.member_number; if (n) callApi('member_profile_load', { member_number: n }).then(d => setLastSeen(`memberportalprofile:${n}`, d)).catch(() => {}) }}
        openTab={key => { setShowSettings(false); setActiveTab(key) }} />
    </div>
  )
}

// The member's own Edit Profile page. Profile fields save through
// member_self_profile_save (the member's own row only; revenue decision, status
// and the rest stay admin-owned); Branding saves through member_branding_save.
// The form to fill from a profile row.
const editForm = p => ({
  email: p.email || '', preferred_name: p.preferred_name || '', trading_name: p.trading_name || '', website_url: p.website_url || '',
  extra_company_names: p.extra_company_names || [], extra_website_urls: p.extra_website_urls || [], bio: p.bio || '',
})

function MemberEditProfile({ member, onSaved }) {
  // Drawn at once from the Profile page's last load (memberportalprofile:<n>, the
  // same member_profile_load), refreshed behind it - so the guided tour, and
  // anyone, sees it filled in rather than loading (2026-12-10).
  const snapProfile = getLastSeen(`memberportalprofile:${member.member_number}`)?.profile || null
  const [row, setRow] = useState(snapProfile)
  const [form, setForm] = useState(() => editForm(snapProfile || {}))
  const [loadError, setLoadError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [statusType, setStatusType] = useState('success')
  const [photoPreview, setPhotoPreview] = useState(null)
  const [cropState, setCropState] = useState(null)
  const [brandingKey, setBrandingKey] = useState(0)

  async function load() {
    try {
      const d = await callApi('member_profile_load', { member_number: member.member_number })
      const p = d?.profile || {}
      setLastSeen(`memberportalprofile:${member.member_number}`, d)
      setRow(p)
      setForm(editForm(p))
      setDirty(false)
    } catch (err) { setLoadError(err?.message || 'Your profile could not be loaded') }
  }
  useEffect(() => { load() }, [member.member_number])

  function update(key, val) { setForm(f => ({ ...f, [key]: val })); setDirty(true); setStatus('') }

  function pickPhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => setCropState({ src: ev.target.result })
    reader.readAsDataURL(file)
  }

  async function save() {
    setSaving(true); setStatus('')
    try {
      const payload = {
        email: form.email, preferred_name: form.preferred_name, trading_name: form.trading_name, website_url: form.website_url,
        extra_company_names: form.extra_company_names, extra_website_urls: form.extra_website_urls, bio: form.bio,
      }
      if (photoPreview) payload.headshot_base64 = photoPreview.split(',')[1]
      await callApi('member_self_profile_save', payload)
      setPhotoPreview(null)
      await load()
      setBrandingKey(k => k + 1)
      setStatusType('success'); setStatus('Saved!')
      onSaved()
    } catch (err) { setStatusType('error'); setStatus(err?.message || 'Something went wrong') }
    finally { setSaving(false) }
  }

  const sectionStyle = cardBox
  const labelStyle = formLabel
  const inputStyle = formInput

  if (loadError) return <div style={{ maxWidth: '980px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}><div style={sectionStyle}><div style={{ color: '#d93025', fontSize: '13px' }}>{loadError}</div></div></div>
  if (!row) return <MemberEditProfileSkeleton />

  const currentPhoto = photoPreview || (row.headshot_image ? HEADSHOT_SUPABASE + encodeURIComponent(row.headshot_image) : null)
  const initials = `${row.first_name || ''} ${row.last_name || ''}`.split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()

  return (
    <div style={{ maxWidth: '980px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
      {/* Laid out like the admin Edit Profile's card of the same name (MembersPanel). */}
      <ProfileCard icon="camera" title={'Photo, Bio & Website'}>
        <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ textAlign: 'center', flexShrink: 0, margin: '0 auto' }}>
            <div onClick={() => { if (currentPhoto) setCropState({ src: currentPhoto }) }}
              style={{ width: '104px', height: '104px', borderRadius: '50%', overflow: 'hidden', background: currentPhoto ? 'var(--vfo-tint)' : 'linear-gradient(135deg, #125ecc 0%, #0a85e8 100%)', border: '3px solid var(--vfo-card)', boxShadow: '0 6px 18px rgba(18,94,204,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: currentPhoto ? 'pointer' : 'default', margin: '0 auto' }}>
              {currentPhoto
                ? <img src={currentPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <span style={{ color: '#fff', fontSize: '30px', fontWeight: 700 }}>{initials || '?'}</span>}
            </div>
            <label style={{ ...btnPrimary, display: 'inline-block', marginTop: '12px' }}>
              {currentPhoto ? 'Change photo' : 'Upload photo'}
              <input type="file" accept="image/*" onChange={pickPhoto} style={{ display: 'none' }} />
            </label>
            {currentPhoto && <button type="button" onClick={() => setCropState({ src: currentPhoto })} style={{ ...btnSecondary, display: 'block', margin: '8px auto 0' }}>Adjust / Zoom</button>}
          </div>
          <div style={{ flex: 1, minWidth: 'min(260px, 100%)' }}>
            <div style={{ marginBottom: '16px' }}>
              <label style={labelStyle}>Bio</label>
              <textarea value={form.bio} onChange={e => update('bio', e.target.value)} rows={7} placeholder="A short professional biography. It shows on your Profile page." style={{ ...inputStyle, resize: 'vertical' }} />
              <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '6px' }}>Line breaks are kept. Leave it empty to remove your bio.</div>
            </div>
            <MultiValueInput label="Website" noun="website" addLabel="+ Add Website" placeholder="https://example.com"
              main={form.website_url} onMainChange={v => update('website_url', v)}
              extras={form.extra_website_urls} onExtrasChange={v => update('extra_website_urls', v)}
              inputStyle={inputStyle} labelStyle={labelStyle} />
          </div>
        </div>
        {photoPreview && <div style={{ fontSize: '12.5px', color: 'var(--vfo-gold-text)', fontWeight: 600, marginTop: '12px' }}>New photo selected. Click Save Changes to use it.</div>}
      </ProfileCard>

      <ProfileCard icon="building" title={'Contact & Company'}>
        <FormGrid min={240}>
          <MultiValueInput label="Company Name" noun="company name" addLabel="+ Add Company Name"
            main={form.trading_name} onMainChange={v => update('trading_name', v)}
            extras={form.extra_company_names} onExtrasChange={v => update('extra_company_names', v)}
            inputStyle={inputStyle} labelStyle={labelStyle} />
          <div><label style={labelStyle}>Preferred Name (optional)</label><input value={form.preferred_name} onChange={e => update('preferred_name', e.target.value)} maxLength={60} placeholder="If different from your first name" style={inputStyle} /></div>
          <div><label style={labelStyle}>Work email (emails sent here)</label><input value={form.email} onChange={e => update('email', e.target.value)} type="email" style={inputStyle} /></div>
          <div><label style={labelStyle}>Personal email (not emailed)</label><input value={row.personal_email || ''} readOnly title="Ask the VFO team to change this" style={formReadOnly} /></div>
        </FormGrid>
      </ProfileCard>

      <SaveBar dirty={!!(dirty || photoPreview)} saving={saving} disabled={!(dirty || photoPreview)} onSave={save} status={status} statusType={statusType} />

      <MemberBrandingCard memberNumber={member.member_number} mode="member" reloadKey={brandingKey} />

      {cropState && <ImageCropModal src={cropState.src} onApply={dataUrl => { setPhotoPreview(dataUrl); setCropState(null) }} onCancel={() => setCropState(null)} />}
    </div>
  )
}

function ComingSoon({ title }) {
  return <NotReadyCard page title={title}>Your {title} isn't available yet.</NotReadyCard>
}

function MemberSpecialists({ member, allExperts, exclusions, ecoMap = {}, onDataChange }) {
  // The shared Specialists tab (2026-11-26); the member saves through member_save_exclusions.
  return (
    <div data-tour="specialist-picker" style={{ maxWidth: '900px', margin: '0 auto', padding: 'var(--vfo-gutter) var(--vfo-gutter) 0' }}>
      <SpecialistPicker allExperts={allExperts} excluded={exclusions} ecoMap={ecoMap}
        intro="Which specialists appear in your VFO Showroom and, if enabled, your Website Plugin."
        onSave={async list => { await callApi('member_save_exclusions', { member_number: member.member_number, exclusions: list }); await onDataChange() }} />
    </div>
  )
}

function MemberProfile({ member, allMembers = [], memberConnections = [] }) {
  const isPhone = useIsPhone()
  // The member's own Stripe Connect setup state — a tag, never the account id
  // (member_my_connect_status is session-scoped and strips it).
  const [connectStatus, setConnectStatus] = useState(null)
  useLayoutEffect(() => {
    let alive = true
    // Re-opened tab: show the last status at once, refresh behind it.
    const key = `memberportalconnect:${member?.member_number}`
    const snap = getLastSeen(key)
    if (snap) setConnectStatus(snap.status || 'unavailable')
    callApi('member_my_connect_status', {})
      .then(r => { if (alive) { setConnectStatus(r?.status || 'unavailable'); setLastSeen(key, r || {}) } })
      .catch(() => { if (alive && !snap) setConnectStatus('unavailable') })
    return () => { alive = false }
  }, [member?.member_number])

  // The member's own full row (renewal date, credit note, Direct eligibility)
  // through member_profile_load, which is confined to the session's member.
  const [profileRow, setProfileRow] = useState(null)
  const [directEligibility, setDirectEligibility] = useState(null)
  const [holisticRun, setHolisticRun] = useState(null)
  const [profileLoadError, setProfileLoadError] = useState('')
  useLayoutEffect(() => {
    let alive = true
    // Re-opened tab: show the last row at once, refresh behind it.
    const key = `memberportalprofile:${member.member_number}`
    const snap = getLastSeen(key)
    const apply = d => { setProfileRow({ ...member, ...(d?.profile || {}) }); setDirectEligibility(d?.direct_eligibility || null); setHolisticRun(d?.holistic_run || null) }
    if (snap) apply(snap)
    callApi('member_profile_load', { member_number: member.member_number })
      .then(d => { if (alive) { apply(d); setLastSeen(key, d) } })
      .catch(err => { if (!alive) return; if (snap) console.error(err); else setProfileLoadError(err?.message || 'Your profile details could not be loaded') })
    return () => { alive = false }
  }, [member?.member_number])

  // Network: the same four groups the admin Details tab shows, built from the
  // roster load_data already returns. Names are plain text here.
  const me = member.member_number
  const person = m => ({ ...m, number: m.member_number || m.plugin_member_number })
  const introducedByRow = member.introduced_by_member_number ? allMembers.find(m => m.member_number === member.introduced_by_member_number) : null
  const partnerNumbers = [...new Set(memberConnections
    .map(p => String(p.member_a) === String(me) ? String(p.member_b) : String(p.member_b) === String(me) ? String(p.member_a) : null)
    .filter(Boolean))]
  const people = {
    introducedBy: introducedByRow && !CORPORATE_TYPES.includes(member.member_type) ? { ...person(introducedByRow), chip: member.connection_type || null } : null,
    introducerOf: allMembers.filter(m => m.introduced_by_member_number === me && !CORPORATE_TYPES.includes(m.member_type)).map(m => ({ ...person(m), chip: m.connection_type || null })),
    connections: partnerNumbers.map(n => allMembers.find(m => m.member_number === n)).filter(m => m && !CORPORATE_TYPES.includes(m.member_type)).map(person),
    corporate: allMembers.filter(m => m.member_number?.startsWith(me + '-C') || m.member_number?.startsWith(me + '-FC')).map(person),
    lead: (() => { const l = findLeadMember(allMembers, member); return l ? person(l) : null })(),
  }

  // Mirrors the admin-side member profile (MembersPanel MemberProfile):
  // hero header with headshot + status meta, short facts side by side, then
  // full-width long-form (bio).
  const sectionStyle = cardBox
  // Accountants have no revenue decision — hide the field for them. Advisors
  // and uncategorized members keep it. Mirrors the admin-side hiddenFields.
  const isAccountant = member.member_category === 'accountant'
  const isAdvisor = member.member_category === 'advisor'
  const hasCerts = member.vfo_certified_date || member.vfo_accredited_date
  const headshotSrc = member.headshot_image ? HEADSHOT_SUPABASE + encodeURIComponent(member.headshot_image) : null
  // Corporate members name their lead member in the identity line. Plain text
  // here — MemberNameLink routes into the admin portal.
  const leadNumber = leadMemberNumberOf(member)
  const leadName = findLeadMember(allMembers, member)?.name

  return (
    <div style={{ maxWidth: '980px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>
      {/* Profile header: the shared profile hero (shared/ProfileKit) - name, then
          number, type and status in its fact strip. */}
      <ProfileHero
        eyebrow="Member Profile"
        name={<PersonName first={member.first_name} last={member.last_name} preferred={member.preferred_name || profileRow?.preferred_name} fallback={member.name} />}
        avatar={<HeroAvatar src={headshotSrc} name={member.name} size={isPhone ? 56 : 72} />}
        facts={[
          { label: 'Member number', value: <span style={{ fontFamily: 'monospace' }}>{member.member_number}</span> },
          { label: 'Type', value: member.member_type ? `${memberTypeLabel(member.member_type)}${leadNumber ? ` - ${leadName || leadNumber}` : ''}` : null },
          { label: 'Status', value: member.elite_status ? <DotText color={isGoneStatus(member.elite_status) ? MEMBER_ENDED_COLOR : statusColor(member.elite_status)}>{memberFacingStatus(member.elite_status)}</DotText> : null },
        ]}
      />

      {/* The read-only body is SHARED with the admin member profile's Details
          tab (shared/MemberProfileDetails) so the two always mirror. */}
      {profileLoadError && <div style={{ ...sectionStyle, color: '#d93025', fontSize: '13px' }}>{profileLoadError}</div>}
      {!profileRow && !profileLoadError && <MemberProfileDetailsSkeleton />}
      {profileRow && (
        <MemberProfileDetails
          profile={profileRow}
          memberNumber={member.member_number}
          directEligibility={directEligibility}
          holisticRun={holisticRun}
          hideRevenueDecision={isAccountant}
          people={people}
          payoutSlot={<Field label="Revenue Share Payout Account"><PayoutStatusLine status={connectStatus} /></Field>}
        />
      )}
    </div>
  )
}

function MemberSettings({ session, onBack }) {
  const isPhone = useIsPhone()
  const [email, setEmail] = useState(session.email || '')
  const [newPasscode, setNewPasscode] = useState('')
  const [confirmPasscode, setConfirmPasscode] = useState('')
  const [status, setStatus] = useState('')
  const [statusType, setStatusType] = useState('success')

  function showStatus(type, msg) { setStatusType(type); setStatus(msg); setTimeout(() => setStatus(''), FLASH_MS) }

  async function update() {
    if (newPasscode && newPasscode !== confirmPasscode) { showStatus('error', 'Passcodes do not match.'); return }
    try {
      // The member's own login (member_update_login keys on the session, never a body number).
      await callApi('member_update_login', { email, passcode: newPasscode || undefined })
      setNewPasscode(''); setConfirmPasscode('')
      showStatus('success', 'Account updated!')
    } catch (err) { showStatus('error', err.message) }
  }

  return (
    <div style={{ maxWidth: SETTINGS_WIDTH, margin: '0 auto', padding: '32px var(--vfo-gutter)' }}>
      <SettingsHeader name={session.name} email={session.email} onBack={onBack} />
      <ProfileCard icon="lock" title="Account Settings" sub="The email you sign in with, and your passcode.">
        <form onSubmit={e => { e.preventDefault(); update() }}>
          <div style={{ marginBottom: '14px' }}>
            <label style={formLabel} htmlFor="username">Email</label>
            <input id="username" name="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} style={formInput} />
          </div>
          {/* Phone: the two passcode boxes stack (FormGrid wraps them). */}
          <FormGrid min={220}>
            <div>
              <label style={formLabel} htmlFor="new-password">New Passcode</label>
              <PasswordInput id="new-password" name="new-password" value={newPasscode} autoComplete="new-password" onChange={e => setNewPasscode(e.target.value)} placeholder="Leave blank to keep current" style={formInput} />
            </div>
            <div>
              <label style={formLabel} htmlFor="confirm-password">Confirm Passcode</label>
              <PasswordInput id="confirm-password" name="confirm-password" value={confirmPasscode} autoComplete="new-password" onChange={e => setConfirmPasscode(e.target.value)} placeholder="Confirm new passcode" style={formInput} />
            </div>
          </FormGrid>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginTop: '18px' }}>
            <button type="submit" style={btnPrimary}>Update</button>
            {status && <span style={{ color: statusType === 'success' ? 'var(--vfo-success-text)' : '#d93025', fontSize: '13px', fontWeight: 500 }}>{status}</span>}
          </div>
        </form>
      </ProfileCard>
      <CalendarCard />
      <AppearanceCard />
    </div>
  )
}
