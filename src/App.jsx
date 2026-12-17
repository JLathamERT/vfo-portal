import { lazy, Suspense, useEffect, useState } from 'react'
import { Routes, Route, Navigate, useParams, useLocation } from 'react-router-dom'
// Each portal and each emailed-link page is its own chunk (src/lib/lazyPage.js).
import { lazyPage } from './lib/lazyPage'
import { BF_HERO_BG } from './lib/bfHeroBg'
import { EVENT_HERO_BG } from './lib/eventBg'
import PortalShellHeader from './components/shared/PortalShellHeader'

// Shown while a page's chunk is still arriving. No placeholder card: it matched no
// page, and each portal draws its own skeleton for the tab it opens the moment its
// chunk lands (Jake, 2026-11-27). A portal page gets its whole top bar AT ONCE —
// wordmark, tabs, bell, initials (PortalShellHeader) — so the bar never goes blank
// (Jake, 2026-12-09); any other page, just its colour after a moment.
function RouteFallback() {
  const [show, setShow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setShow(true), 300); return () => clearTimeout(t) }, [])
  const path = window.location.pathname
  // The Black Friday page is dark from the first paint, so it never flashes light.
  if (/^\/black-friday\/?$/.test(path)) return <div style={{ minHeight: '100vh', background: BF_HERO_BG }} />
  // So are the public events page and its Fusion page.
  if (/^\/events(\/fusion)?\/?$/.test(path)) return <div style={{ minHeight: '100vh', background: EVENT_HERO_BG }} />
  // A portal page (never its sign-in page, which is in the entry and never waits here).
  if (/^\/(admin|member|client|specialist|tax-planner)(\/|$)/.test(path)) {
    return <div style={{ minHeight: '100vh', background: 'var(--vfo-page)' }}><PortalShellHeader path={path} /></div>
  }
  if (!show) return null
  return <div style={{ minHeight: '100vh', background: 'var(--vfo-page)' }} />
}
import RolePicker from './pages/RolePicker'
import AdminLogin from './pages/AdminLogin'
import MemberLogin from './pages/MemberLogin'
const AdminPortal = lazyPage(() => import('./pages/AdminPortal'))
const MemberPortal = lazyPage(() => import('./pages/MemberPortal'))
const ClientDetail = lazyPage(() => import('./pages/ClientDetail'))

// ClientDetail captures its tab / plan deep link at mount, so a notification
// opened while already on a client page (a different client, or the same one
// with a new ?tab=) must remount it: key on the client id + the bell's _n nonce.
function KeyedClientDetail() {
  const { clientId } = useParams()
  const { search } = useLocation()
  return <ClientDetail key={`${clientId}|${new URLSearchParams(search).get('_n') || ''}`} />
}
const DecidePage = lazyPage(() => import('./pages/DecidePage'))
const TaxDecidePage = lazyPage(() => import('./pages/TaxDecidePage'))
const VfoCertifiedVotePage = lazyPage(() => import('./pages/VfoCertifiedVotePage'))
const TaxImplementDecidePage = lazyPage(() => import('./pages/TaxImplementDecidePage'))
const TaxPostReviewDecidePage = lazyPage(() => import('./pages/TaxPostReviewDecidePage'))
const AdvisorDecidePage = lazyPage(() => import('./pages/AdvisorDecidePage'))
const AccountantDecidePage = lazyPage(() => import('./pages/AccountantDecidePage'))
const PftFtDecidePage = lazyPage(() => import('./pages/PftFtDecidePage'))
const PftDecidePage = lazyPage(() => import('./pages/PftDecidePage'))
const PftDiscoveryPage = lazyPage(() => import('./pages/PftDiscoveryPage'))
const TailoredDecidePage = lazyPage(() => import('./pages/TailoredDecidePage'))
const PayPage = lazyPage(() => import('./pages/PayPage'))
const PaymentCompletePage = lazyPage(() => import('./pages/PaymentCompletePage'))
const TaxPayPage = lazyPage(() => import('./pages/TaxPayPage'))
const SdpAtsgPayPage = lazyPage(() => import('./pages/SdpAtsgPayPage'))
const AdvisorPayPage = lazyPage(() => import('./pages/AdvisorPayPage'))
const AccountantPayPage = lazyPage(() => import('./pages/AccountantPayPage'))
const PipPayPage = lazyPage(() => import('./pages/PipPayPage'))
const MemberSetupPage = lazyPage(() => import('./pages/MemberSetupPage'))
const SetPasswordPage = lazyPage(() => import('./pages/SetPasswordPage'))
const ForgotPasswordPage = lazyPage(() => import('./pages/ForgotPasswordPage'))
const SpecialistSifPage = lazyPage(() => import('./pages/SpecialistSifPage'))
const SpecialistPayPage = lazyPage(() => import('./pages/SpecialistPayPage'))
const SpecialistQuestionsPage = lazyPage(() => import('./pages/SpecialistQuestionsPage'))
const SpecialistDdcPage = lazyPage(() => import('./pages/SpecialistDdcPage'))
const TaxUploadPage = lazyPage(() => import('./pages/TaxUploadPage'))
const TaxQuestionPage = lazyPage(() => import('./pages/TaxQuestionPage'))
const TaxIntakePage = lazyPage(() => import('./pages/TaxIntakePage'))
const TaxDepositPayPage = lazyPage(() => import('./pages/TaxDepositPayPage'))
const TaxDiagnosticPage = lazyPage(() => import('./pages/TaxDiagnosticPage'))
const BlackFridayPage = lazyPage(() => import('./pages/BlackFridayPage'))
const GrowthCreditsPayPage = lazyPage(() => import('./pages/GrowthCreditsPayPage'))
const EventsPage = lazyPage(() => import('./pages/EventsPage'))
const EventsFusionPage = lazyPage(() => import('./pages/EventsFusionPage'))
const EventPayPage = lazyPage(() => import('./pages/EventPayPage'))
const CalendarConnectedPage = lazyPage(() => import('./pages/CalendarConnectedPage'))
const MeetingTimesPage = lazyPage(() => import('./pages/MeetingTimesPage'))
const VaultUploadPage = lazyPage(() => import('./pages/VaultUploadPage'))
import ClientLogin from './pages/ClientLogin'
const ClientSetupPage = lazyPage(() => import('./pages/ClientSetupPage'))
const ClientPortal = lazyPage(() => import('./pages/ClientPortal'))
import SpecialistLogin from './pages/SpecialistLogin'
const SpecialistPortal = lazyPage(() => import('./pages/SpecialistPortal'))
import TaxPlannerLogin from './pages/TaxPlannerLogin'
const TaxPlannerPortal = lazyPage(() => import('./pages/TaxPlannerPortal'))
const PlannerMemberView = lazyPage(() => import('./pages/PlannerMemberView'))
const SpecialistDdcHelpPage = lazyPage(() => import('./pages/SpecialistDdcHelpPage'))
const SpecialistRevShareFinalPage = lazyPage(() => import('./pages/SpecialistRevShareFinalPage'))
const Map4FormPage = lazyPage(() => import('./pages/Map4FormPage'))
const UpdateCardPage = lazyPage(() => import('./pages/UpdateCardPage'))
const ConnectCardPage = lazyPage(() => import('./pages/ConnectCardPage'))
const PayoutSetupPage = lazyPage(() => import('./pages/PayoutSetupPage'))
const SpecialistRevenuePayPage = lazyPage(() => import('./pages/SpecialistRevenuePayPage'))
const MembershipPayPage = lazyPage(() => import('./pages/MembershipPayPage'))
const PortalLicensePayPage = lazyPage(() => import('./pages/PortalLicensePayPage'))
const MembershipMeetingPage = lazyPage(() => import('./pages/MembershipMeetingPage'))
const OnboardingMeetingPage = lazyPage(() => import('./pages/OnboardingMeetingPage'))
import { MemberHelpMount, ClientHelpMount } from './components/member/MemberHelpButton'
import { PhoneNoticeMount } from './components/shared/PhoneNotReady'
// Dev server only: the portal in phone-sized frames. A production build drops
// this branch, so neither the route nor the file is ever published.
const PhonePreview = import.meta.env.DEV ? lazy(() => import('./dev/PhonePreview')) : null
// Dev only: the error page on its own, to look at without breaking anything.
const ErrorPreview = import.meta.env.DEV ? lazy(() => import('./components/ErrorBoundary').then(m => ({ default: () => <m.ErrorPage onRetry={() => {}} /> }))) : null

export default function App() {
  return (
    <>
    <Suspense fallback={<RouteFallback />}>
    <Routes>
      <Route path="/" element={<RolePicker />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/member/login" element={<MemberLogin />} />
      <Route path="/admin" element={<AdminPortal />} />
      <Route path="/admin/client/:clientId" element={<KeyedClientDetail />} />
      <Route path="/member" element={<MemberPortal />} />
      <Route path="/member/client/:clientId" element={<KeyedClientDetail />} />
      <Route path="/decide" element={<DecidePage />} />
      <Route path="/tax-decide" element={<TaxDecidePage />} />
      <Route path="/vfo-certified-vote" element={<VfoCertifiedVotePage />} />
      <Route path="/tax-implement-decide" element={<TaxImplementDecidePage />} />
      <Route path="/tax-postreview-decide" element={<TaxPostReviewDecidePage />} />
      <Route path="/advisor-decide" element={<AdvisorDecidePage />} />
      <Route path="/accountant-decide" element={<AccountantDecidePage />} />
      <Route path="/pft-ft-decide" element={<PftFtDecidePage />} />
      <Route path="/pft-decide" element={<PftDecidePage />} />
      <Route path="/pft-discovery" element={<PftDiscoveryPage />} />
      <Route path="/tailored-decide" element={<TailoredDecidePage />} />
      <Route path="/pay" element={<PayPage />} />
      <Route path="/payment-complete" element={<PaymentCompletePage />} />
      <Route path="/tax-pay" element={<TaxPayPage />} />
      <Route path="/sdp-atsg-pay" element={<SdpAtsgPayPage />} />
      <Route path="/advisor-pay" element={<AdvisorPayPage />} />
      <Route path="/accountant-pay" element={<AccountantPayPage />} />
      <Route path="/pip-pay" element={<PipPayPage />} />
      <Route path="/update-card" element={<UpdateCardPage />} />
      <Route path="/connect-card" element={<ConnectCardPage />} />
      <Route path="/payout-setup" element={<PayoutSetupPage />} />
      <Route path="/specialist-revenue-pay" element={<SpecialistRevenuePayPage />} />
      <Route path="/membership-pay" element={<MembershipPayPage />} />
      <Route path="/portal-license-pay" element={<PortalLicensePayPage />} />
      <Route path="/membership-meeting" element={<MembershipMeetingPage />} />
      <Route path="/onboarding-meeting" element={<OnboardingMeetingPage />} />
      <Route path="/member-setup" element={<MemberSetupPage />} />
      <Route path="/set-password" element={<SetPasswordPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/specialist-sif" element={<SpecialistSifPage />} />
      <Route path="/map4-form" element={<Map4FormPage />} />
      <Route path="/specialist-pay" element={<SpecialistPayPage />} />
      <Route path="/specialist-questions" element={<SpecialistQuestionsPage />} />
      <Route path="/specialist-ddc" element={<SpecialistDdcPage />} />
      <Route path="/tax-upload" element={<TaxUploadPage />} />
      <Route path="/tax-question" element={<TaxQuestionPage />} />
      <Route path="/tax-intake" element={<TaxIntakePage />} />
      <Route path="/tax-deposit-pay" element={<TaxDepositPayPage />} />
      <Route path="/tax-diagnostic" element={<TaxDiagnosticPage />} />
        <Route path="/black-friday" element={<BlackFridayPage />} />
        <Route path="/growth-credits-pay" element={<GrowthCreditsPayPage />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/events/fusion" element={<EventsFusionPage />} />
      <Route path="/event-pay" element={<EventPayPage />} />
      <Route path="/calendar-connected" element={<CalendarConnectedPage />} />
      <Route path="/meeting-times" element={<MeetingTimesPage />} />
      <Route path="/vault-upload" element={<VaultUploadPage />} />
      <Route path="/client/login" element={<ClientLogin />} />
      <Route path="/client-setup" element={<ClientSetupPage />} />
      <Route path="/client" element={<ClientPortal />} />
      <Route path="/specialist/login" element={<SpecialistLogin />} />
      <Route path="/specialist" element={<SpecialistPortal />} />
      <Route path="/tax-planner/login" element={<TaxPlannerLogin />} />
      <Route path="/tax-planner" element={<TaxPlannerPortal />} />
      <Route path="/tax-planner/client/:clientId" element={<KeyedClientDetail />} />
      <Route path="/tax-planner/member/:memberNumber" element={<PlannerMemberView />} />
      <Route path="/specialist-ddc-help" element={<SpecialistDdcHelpPage />} />
      <Route path="/specialist-revshare-final" element={<SpecialistRevShareFinalPage />} />
      {PhonePreview && <Route path="/phone-preview" element={<PhonePreview />} />}
      {ErrorPreview && <Route path="/error-preview" element={<ErrorPreview />} />}
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
    </Suspense>
    <MemberHelpMount />
    <ClientHelpMount />
    <PhoneNoticeMount />
    </>
  )
}