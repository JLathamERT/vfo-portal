// The guided portal tours' build check (2026-12-10, Jake): run by `npm run build`
// and `npm run build:staging` before Vite, and on its own with `npm run check:tours`.
// It fails the build when the member or client portal's tabs and its tour no
// longer agree, so a chat that adds, removes, renames or moves a tab has to
// update the tour in the same change (docs/flows/portal-tours.md).
//
// Checks, per portal:
//   - every tab the bar can draw has a line in the steps file's *_TAB_COVERAGE
//     (a step id, or "left out: <why>"), and every line names a real tab;
//   - every step's `tab` is a real tab, its id is unique and a valid step name;
//   - every step's `anchor` exists in the code as data-tour="<anchor>", and a tab
//     anchor's tab carries its data-tour="tab-<key>" marker;
//   - the phone Menu button, the bell and the Help button keep their markers.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(fileURLToPath(import.meta.url), '..', '..')
const src = join(root, 'src')
const tours = join(src, 'components', 'tours')
const problems = []

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return sourceFiles(p)
    return /\.(jsx?|tsx?)$/.test(name) ? [p] : []
  })
}
const code = sourceFiles(src)
  .filter((p) => !p.startsWith(tours + sep))
  .map((p) => ({ file: relative(root, p), text: readFileSync(p, 'utf8') }))
const hasMarker = (name) => code.some((f) => f.text.includes(`data-tour="${name}"`))

function stringsIn(text, label, file) {
  if (!text) { problems.push(`${file}: could not find ${label}. If it was renamed, update scripts/check-tours.mjs.`); return [] }
  return [...text.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
}

// The member bar: MEMBER_NAV_TABS + the program keys.
const navFile = join(src, 'components', 'member', 'MemberNavBar.jsx')
const nav = readFileSync(navFile, 'utf8')
const memberFixed = stringsIn(nav.match(/export const MEMBER_NAV_TABS = \[([^\]]*)\]/)?.[1], 'MEMBER_NAV_TABS', 'MemberNavBar.jsx')
const programKeys = stringsIn(nav.match(/export const PROGRAM_KEYS = \{([^}]*)\}/)?.[1]?.replace(/'[^']*':/g, ''), 'PROGRAM_KEYS', 'MemberNavBar.jsx')
const memberTabs = new Set([...memberFixed, ...programKeys])

// The client bar: CLIENT_NAV_TABS' keys.
const clientFile = join(src, 'pages', 'ClientPortal.jsx')
const client = readFileSync(clientFile, 'utf8')
const clientList = client.match(/const CLIENT_NAV_TABS = (\[.*\])\s*$/m)?.[1]
const clientTabs = new Set(clientList ? [...clientList.matchAll(/\['([a-z0-9_]+)',/g)].map((m) => m[1]) : [])
if (!clientList) problems.push('ClientPortal.jsx: could not find CLIENT_NAV_TABS. If it was renamed, update scripts/check-tours.mjs.')

const { MEMBER_TOUR_STEPS, MEMBER_TAB_COVERAGE } = await import(pathToFileURL(join(tours, 'memberTourSteps.js')).href)
const { CLIENT_TOUR_STEPS, CLIENT_TAB_COVERAGE } = await import(pathToFileURL(join(tours, 'clientTourSteps.js')).href)

function checkPortal(name, stepsFile, steps, coverage, tabs, tabMarkerText) {
  const ids = new Set()
  for (const s of steps) {
    if (!/^[a-z0-9_]{1,40}$/.test(s.id || '')) problems.push(`${stepsFile}: step "${s.id}" - an id is lower-case letters, digits and _ (40 at most).`)
    if (ids.has(s.id)) problems.push(`${stepsFile}: two steps are called "${s.id}".`)
    ids.add(s.id)
    if (s.tab && !tabs.has(s.tab)) problems.push(`${stepsFile}: step "${s.id}" opens the tab "${s.tab}", which the ${name} portal no longer has. Point it at the tab's new key, or remove the step.`)
    if (s.anchor === 'tab') {
      if (!s.tab) problems.push(`${stepsFile}: step "${s.id}" points at its tab but names none.`)
      else if (!tabMarkerText.includes(`"tab-${s.tab}"`) && !tabMarkerText.includes('`tab-${key}`')) problems.push(`${stepsFile}: step "${s.id}" points at the "${s.tab}" tab, but no tab carries data-tour="tab-${s.tab}".`)
    } else if (s.anchor && !hasMarker(s.anchor)) {
      problems.push(`${stepsFile}: step "${s.id}" points at data-tour="${s.anchor}", which is no longer in the code. Put the marker back on the element it shows off, or change the step.`)
    }
  }
  for (const tab of tabs) {
    if (!(tab in coverage)) problems.push(`${stepsFile}: the ${name} portal has a tab "${tab}" that the tour doesn't know about. Add a step for it, or a line "${tab}: 'left out: <why>'" in the coverage list.`)
  }
  for (const [tab, value] of Object.entries(coverage)) {
    if (!tabs.has(tab)) problems.push(`${stepsFile}: the coverage list names a tab "${tab}" the ${name} portal no longer has. Remove the line (and its step).`)
    if (typeof value !== 'string' || !(ids.has(value) || value.startsWith('left out:'))) problems.push(`${stepsFile}: the coverage line for "${tab}" must be a step id or "left out: <why>".`)
  }
}

checkPortal('member', 'memberTourSteps.js', MEMBER_TOUR_STEPS, MEMBER_TAB_COVERAGE, memberTabs, nav)
checkPortal('client', 'clientTourSteps.js', CLIENT_TOUR_STEPS, CLIENT_TAB_COVERAGE, clientTabs, client)
for (const marker of ['menu', 'bell', 'help']) {
  if (!hasMarker(marker)) problems.push(`The tour needs data-tour="${marker}" in the code (the phone Menu button, the bell, the Help button).`)
}

if (problems.length) {
  console.error('\nThe portal tours are out of step with the portal (docs/flows/portal-tours.md):\n')
  for (const p of problems) console.error(`  - ${p}`)
  console.error('')
  process.exit(1)
}
console.log(`check-tours: member tour ${MEMBER_TOUR_STEPS.length} steps over ${memberTabs.size} tabs, client tour ${CLIENT_TOUR_STEPS.length} steps over ${clientTabs.size} tabs - in step.`)
