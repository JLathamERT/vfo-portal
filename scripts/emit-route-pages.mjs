import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BF_HERO_BG } from '../src/lib/bfHeroBg.js'
import { EVENT_HERO_BG } from '../src/lib/eventBg.js'

// GitHub Pages has no SPA rewrite: a request for a client-side route is a real
// HTTP 404 rescued only by the JS in public/404.html. Humans never notice;
// scanners, spam filters and link checkers stop at the 404 and read it as
// cloaking. Writing dist/<route>/index.html makes each route a genuine 200.
// Every path emailed to a client or partner belongs in this list.
const ROUTES = [
  'accountant-decide',
  // The public Black Friday Growth Credits page (2026-11-20).
  'black-friday',
  // Buying Growth Credits: the bank-or-card page (2026-11-20).
  'growth-credits-pay',
  // The public events page and its bank-or-card page (2026-11-25).
  'events',
  'event-pay',
  // The Fusion members' registration page and its emailed link (2026-12-02).
  'events/fusion',
  'accountant-pay',
  'advisor-decide',
  'advisor-pay',
  'client-setup',
  'connect-card',
  'decide',
  'forgot-password',
  'map4-form',
  // Choosing the times of a scheduled meeting (2026-12-15).
  'meeting-times',
  // Where Google sends someone back after connecting their calendar.
  'calendar-connected',
  'member-setup',
  'membership-meeting',
  'membership-pay',
  'onboarding-meeting',
  'pay',
  // Where Stripe sends a payer after a hosted Checkout (2026-11-23).
  'payment-complete',
  'payout-setup',
  'pft-decide',
  'pft-discovery',
  'pft-ft-decide',
  'pip-pay',
  'portal-license-pay',
  'set-password',
  'specialist-ddc',
  'specialist-ddc-help',
  'specialist-pay',
  'specialist-questions',
  'specialist-revenue-pay',
  'specialist-revshare-final',
  'specialist-sif',
  'tailored-decide',
  'tax-decide',
  'tax-deposit-pay',
  'tax-diagnostic',
  'tax-implement-decide',
  'tax-intake',
  'tax-pay',
  'sdp-atsg-pay',
  'tax-postreview-decide',
  'tax-question',
  'tax-upload',
  'update-card',
  'vault-upload',
  // The emailed VFO Certified nomination vote link (2026-12-15).
  'vfo-certified-vote',
  // The five portals and their sign-in pages. Without these a bookmark, refresh
  // or first open of a portal was an HTTP 404 that bounced through 404.html and
  // loaded the site twice. GitHub Pages serves them as /admin/ etc.; main.jsx
  // strips the trailing slash before anything reads the path.
  'admin',
  'admin/login',
  'member',
  'member/login',
  'client',
  'client/login',
  'specialist',
  'specialist/login',
  'tax-planner',
  'tax-planner/login',
]

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const source = join(dist, 'index.html')

if (!existsSync(source)) {
  console.error('emit-route-pages: dist/index.html missing - run vite build first')
  process.exit(1)
}

for (const route of ROUTES) {
  const dir = join(dist, route)
  mkdirSync(dir, { recursive: true })
  copyFileSync(source, join(dir, 'index.html'))
}

// The Black Friday and events pages are dark: each file paints the same background
// until React draws into #root (the rule stops matching then), so it never opens on
// white.
for (const [route, bg] of [['black-friday', BF_HERO_BG], ['events', EVENT_HERO_BG], ['events/fusion', EVENT_HERO_BG]]) {
  const page = join(dist, route, 'index.html')
  const html = readFileSync(page, 'utf8')
  if (!html.includes('</head>')) {
    console.error('emit-route-pages: no </head> in dist/index.html')
    process.exit(1)
  }
  writeFileSync(page, html.replace('</head>', () => `<style>#root:empty{min-height:100vh;background:${bg}}</style>
  </head>`))
}

console.log(`emit-route-pages: wrote ${ROUTES.length} route pages`)
