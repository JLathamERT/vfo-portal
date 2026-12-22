import { useEffect, useState, useRef } from 'react'
import CollapsibleNavBar from '../shared/CollapsibleNavBar'
import { TopTab } from '../shared/topBarTabs'
import EventsNavLabel from '../events/EventsNavLabel'
import { callApi, loadCachedData, loadCachedAction, getLastSeen } from '../../lib/api'
import { PROGRAM_ORDER } from '../shared/programOrder'

// The member portal's tab bar, moved out of MemberPortal.jsx on 2026-10-20 so the
// member's client page draws the very same bar. MemberPortal switches its own tab;
// the client page stores the pick in memberActiveTab and navigates to /member.

export const PROGRAM_KEYS = { 'VFO Holistic Planning': 'msm_holistic', 'Partnership Fast Track': 'msm_partnership', 'Tailored Route for Accountants': 'msm_tailored', 'VFO Tax Planning': 'msm_tax', 'Advanced Coaching': 'msm_coaching', 'Standard Coaching': 'msm_standard' }
// Canonical program order: shared/programOrder.js (Tax first, 2026-11-26).
const TAX_PROGRAM_NAME = 'VFO Tax Planning'
const HOLISTIC_PROGRAM_NAME = 'VFO Holistic Planning'

export const MEMBER_TAB_LABELS = {
  profile: 'Profile', msm_home: 'Programs',
  msm_holistic: 'Holistic Planning', msm_partnership: 'Partnership Fast Track', msm_tailored: 'Tailored Route for Accountants',
  msm_tax: 'Tax Planning', msm_coaching: 'Advanced Coaching', msm_standard: 'Standard Coaching',
  specialists: 'Specialists', showroom: 'Showroom', website: 'Website Plugin',
  events: 'Events', ciq: 'CIQ', growthplan: 'Growth Plan', gc: 'Growth Credit Marketplace', vault: 'Vault'
}

// ANY member may start a tax client once Jake flips portal_feature_flags.tax_intake;
// until then VFO Tax Planning follows the rule every other program shares: a
// member_program_enabled row. Holistic the same way for a member trained to run it
// (features.holistic_add, 2026-12-21).
export function orderMemberPrograms(allPrograms, enabledPrograms, features) {
  const taxIntakeEnabled = features?.tax_intake === true
  const holisticAdd = features?.holistic_add === true
  return (allPrograms || [])
    .filter(p => (enabledPrograms || []).some(e => e.program_id === p.id) || (taxIntakeEnabled && p.name === TAX_PROGRAM_NAME) || (holisticAdd && p.name === HOLISTIC_PROGRAM_NAME))
    .sort((a, b) => {
      const ia = PROGRAM_ORDER.indexOf(a.name), ib = PROGRAM_ORDER.indexOf(b.name)
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
    })
}

// For a page outside MemberPortal: the same inputs MemberPortal loads, drawn at
// once from its last-seen snapshot and refreshed behind it.
export function useMemberNavData(session, enabled = true) {
  const memberNumber = session?.member_number
  const [nav, setNav] = useState(() => enabled ? memberNavSnapshot(session) : EMPTY_NAV)
  useEffect(() => {
    if (!enabled || !memberNumber) return
    let live = true
    Promise.all([
      loadCachedData(),
      loadCachedAction('msm_load_programs'),
      callApi('msm_load_enabled_programs', { member_number: memberNumber }),
    ]).then(([data, progData, enabledData]) => { if (live) setNav(fromLoads(data, progData, enabledData, memberNumber)) })
      .catch(err => console.error(err))
    return () => { live = false }
  }, [enabled, memberNumber])
  return nav
}
const EMPTY_NAV = { programs: [], websiteEnabled: false, tier1: null, eventsEnabled: false }
// The member's tab inputs from the last-seen snapshot only, never a server call:
// the page-loading top bar draws from this (shared/PortalShellHeader, 2026-12-09).
export function memberNavSnapshot(session) {
  const memberNumber = session?.member_number
  const snap = memberNumber ? getLastSeen(`memberportal:${memberNumber}`) : null
  return snap ? fromLoads(snap.data, snap.progData, snap.enabledData, memberNumber) : EMPTY_NAV
}
function fromLoads(data, progData, enabledData, memberNumber) {
  const me = (data?.members || []).find(m => m.member_number === memberNumber)
  return {
    programs: orderMemberPrograms(progData?.programs, enabledData?.enabled, enabledData?.features),
    websiteEnabled: !!me?.website_enabled,
    // L6: the member tier, from the member type.
    tier1: enabledData?.features?.member_tier === 1,
    // The Events tab (2026-11-25): the events feature switch.
    eventsEnabled: enabledData?.features?.events === true,
  }
}

// onLabelClick (optional): clicking the tab's own label navigates too, so the
// first option is reachable without opening the menu (Profile uses it).
function NavDropdown({ label, isActive, options, activeTab, onSelect, onLabelClick, tourId }) {
  const [open, setOpen] = useState(false)
  const closeTimer = useRef(null)

  function handleMouseEnter() { clearTimeout(closeTimer.current); setOpen(true) }
  function handleMouseLeave() { setOpen(false) }

  return (
    <div style={{ position: 'relative' }} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      <TopTab data-tour={tourId} onClick={onLabelClick ? () => { onLabelClick(); setOpen(false) } : undefined} active={isActive} chevron>{label}</TopTab>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, background: 'var(--vfo-card)', border: '1px solid var(--vfo-border)', borderRadius: '12px', minWidth: '200px', zIndex: 200, padding: '4px 0', boxShadow: '0 14px 36px rgba(20,45,95,0.16)' }}>
          {options.map(opt => (
            <button key={opt.key} onClick={() => { onSelect(opt.key); setOpen(false) }}
              // No highlight for the page you are on, as in the admin's dropdowns (2026-11-26).
              style={{ display: 'block', width: '100%', padding: '8px 16px', background: 'transparent', border: 'none', color: 'var(--vfo-ink)', fontSize: '13px', cursor: 'pointer', textAlign: 'left', fontFamily: 'Inter, sans-serif' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--vfo-tint)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// Portal licensing L6 (2026-10-28): the tabs a TIER 1 member keeps (Profile ▾ is
// always drawn). Every other tab is hidden, and its actions are refused server-side
// (MEMBER_TIER2_ACTIONS) - this list is only what the bar draws.
export const TIER1_TABS = ['profile', 'profile_edit', 'events', 'client_overview', 'showroom']

// Every fixed tab key the bar can draw (the programs' keys are PROGRAM_KEYS). The
// guided tour's build check (scripts/check-tours.mjs) reads this list: a key
// added here needs a line in tours/memberTourSteps.js MEMBER_TAB_COVERAGE.
export const MEMBER_NAV_TABS = ['profile', 'profile_edit', 'events', 'vault', 'msm_home', 'client_overview', 'tax_diagnostic', 'showroom', 'specialists', 'website', 'growthplan', 'ciq', 'gc']

// The tab keys this member's bar draws - the bar below and the guided tour both
// read it, so the tour never points at a tab the member doesn't have.
// tier1 = null while the member's tier is not loaded yet: only Profile is drawn, so a
// Tier 1 member never sees a Tier 2 tab, not even for the first paint.
export function memberTabsShown({ programs = [], websiteEnabled = false, tier1 = null, eventsEnabled = false }) {
  const tierKnown = tier1 !== null
  const allowed = tab => tierKnown && (!tier1 || TIER1_TABS.includes(tab))
  const shown = new Set(['profile', 'profile_edit'])
  if (eventsEnabled && tierKnown) shown.add('events')
  if (tierKnown && !tier1) {
    shown.add('msm_home')
    programs.forEach(p => { if (PROGRAM_KEYS[p.name]) shown.add(PROGRAM_KEYS[p.name]) })
  }
  ;['vault', 'client_overview', 'tax_diagnostic', 'showroom', 'specialists', 'growthplan', 'ciq', 'gc'].filter(allowed).forEach(t => shown.add(t))
  if (websiteEnabled && allowed('website')) shown.add('website')
  return shown
}

export default function MemberNavBar({ activeTab, onSelect, programs = [], websiteEnabled = false, tier1 = null, eventsEnabled = false }) {
  const shown = memberTabsShown({ programs, websiteEnabled, tier1, eventsEnabled })
  const has = tab => shown.has(tab)
  // data-tour: where the guided tour's bubble points (tab-<key>).
  const tabBtn = (key, label) => (
    <TopTab key={key} data-tour={`tab-${key}`} onClick={() => onSelect(key)} active={activeTab === key}>{label}</TopTab>
  )

  // The order (Jake, 2026-11-26; Events right after Profile on every portal,
  // 2026-12-04): Profile, Events, Vault, Programs (was MSM),
  // Client Overview, Tax Diagnostic, Showroom (with Specialists and Website Plugin
  // under it), Growth Plan, CIQ, Growth Credit Marketplace - the admin's view of a
  // member draws the same order.
  const tabLabel = key => ({ client_overview: 'Client Overview', tax_diagnostic: 'Tax Diagnostic', profile_edit: 'Edit Profile' })[key] || MEMBER_TAB_LABELS[key] || ''
  const profileOptions = [{ key: 'profile', label: 'Profile' }, { key: 'profile_edit', label: 'Edit Profile' }]
  const msmOptions = [
    { key: 'msm_home', label: 'Programs' },
    ...programs.map(p => ({ key: PROGRAM_KEYS[p.name], label: p.name })).filter(o => o.key)
  ]
  const showroomOptions = ['showroom', 'specialists', 'website']
    .filter(has)
    .map(key => ({ key, label: tabLabel(key) }))
  const midTabs = ['client_overview', 'tax_diagnostic'].filter(has)
  const endTabs = ['growthplan', 'ciq', 'gc'].filter(has)
  const pick = o => ({ key: o.key, label: o.label, active: activeTab === o.key, onSelect: () => onSelect(o.key) })
  // Events shimmers, for every member (Jake, 2026-11-25).
  const showEvents = has('events')
  const showVault = has('vault')
  const showPrograms = has('msm_home')
  const showroomGroup = showroomOptions.length > 1
  const menuItems = [
    { key: 'profile_group', label: 'Profile', options: profileOptions.map(pick) },
    ...(showEvents ? [pick({ key: 'events', label: <EventsNavLabel /> })] : []),
    ...(showVault ? [pick({ key: 'vault', label: tabLabel('vault') })] : []),
    ...(showPrograms ? [{ key: 'msm_group', label: 'Programs', options: msmOptions.map(pick) }] : []),
    ...midTabs.map(key => pick({ key, label: tabLabel(key) })),
    ...(showroomGroup ? [{ key: 'showroom_group', label: 'Showroom', options: showroomOptions.map(pick) }] : showroomOptions.map(pick)),
    ...endTabs.map(key => pick({ key, label: tabLabel(key) })),
  ]

  return (
    <CollapsibleNavBar items={menuItems}
      collapsedExtra={showEvents && activeTab !== 'events' ? <button onClick={() => onSelect('events')} style={{ padding: '10px 4px', background: 'transparent', border: 'none', fontSize: '14px', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}><EventsNavLabel /></button> : null}>
      <NavDropdown
        label="Profile"
        tourId="tab-profile_edit"
        isActive={activeTab === 'profile' || activeTab === 'profile_edit'}
        activeTab={activeTab}
        options={profileOptions}
        onSelect={onSelect}
        onLabelClick={() => onSelect('profile')}
      />
      {showEvents && tabBtn('events', <EventsNavLabel />)}
      {showVault && tabBtn('vault', tabLabel('vault'))}
      {showPrograms && (
        <NavDropdown
          label="Programs"
          tourId="tab-msm_home"
          isActive={activeTab === 'msm_home' || !!activeTab?.startsWith('msm_')}
          activeTab={activeTab}
          options={msmOptions}
          onSelect={onSelect}
        />
      )}
      {/* Tax Diagnostic: every member, no switch (2026-10-14) — see MemberTaxDiagnostic. */}
      {midTabs.map(tab => tabBtn(tab, tabLabel(tab)))}
      {showroomGroup ? (
        <NavDropdown
          label="Showroom"
          tourId="tab-showroom"
          isActive={showroomOptions.some(o => o.key === activeTab)}
          activeTab={activeTab}
          options={showroomOptions}
          onSelect={onSelect}
          onLabelClick={() => onSelect('showroom')}
        />
      ) : showroomOptions.map(o => tabBtn(o.key, o.label))}
      {endTabs.map(tab => tabBtn(tab, tabLabel(tab)))}
    </CollapsibleNavBar>
  )
}
