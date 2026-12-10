import { useEffect, useRef, useState } from 'react'
import PortalTour from './PortalTour'
import { callApi } from '../../lib/api'
import { setTourState, onTourRequest, takeTourOnArrival } from './tourBus'

// The member and client portals' guided tour (2026-12-10, Jake): the Portal
// Backlog tutorial's bubble (PortalTour), walked through a portal's step list
// (memberTourSteps.js / clientTourSteps.js). Rules (Jake):
//   - Everyone gets it the first time they open the portal while the
//     portal_tours switch is On, existing members and clients included.
//   - No Skip, and Escape does nothing; Next on every step, and nobody has to do
//     anything (add a client, send a request) to get through.
//   - Only Done (the last step) saves it. A refresh or sign-out part-way through
//     starts it again from step 1 next time.
//   - A step whose tab this person doesn't have is left out, so each tier and
//     each client level gets its own tour from the one list.
//   - Someone who has finished it and later gains a step (a new step, a tab they
//     didn't have) gets only those steps, as "New in your portal".
//   - The Help (?) panel's "Take the tour again" runs the whole tour.
//
// Props: steps, ctx (the step `when` rules read it), tabs (a Set of the tab keys
// this person's bar draws), ready (the portal has loaded enough to know `tabs`),
// openTab(key).

function selectorFor(step) {
  if (!step.anchor) return null
  if (step.anchor === 'tab') return [`[data-tour="tab-${step.tab}"]`, '[data-tour="menu"]']
  return `[data-tour="${step.anchor}"]`
}

export default function GuidedTour({ steps, ctx, tabs, ready, openTab, prefetch }) {
  const [run, setRun] = useState(null) // { list, isNew, i }
  const tour = useRef({ asked: false, on: false, seen: [] })
  const latest = useRef(null)
  latest.current = { steps, ctx, tabs, openTab, prefetch }

  const start = (full) => {
    const { steps: all, ctx: c, tabs: t } = latest.current
    const mine = all.filter((s) => (!s.tab || t.has(s.tab)) && (!s.when || s.when(c)))
    const seen = new Set(tour.current.seen)
    const list = full ? mine : mine.filter((s) => !s.frame && !seen.has(s.id))
    if (!list.length) return
    // Warm the pages the tour opens, so they draw filled in (Jake 2026-12-10).
    try { latest.current.prefetch?.() } catch { /* a warm-up only */ }
    setRun({ list, isNew: !full, i: 0 })
  }

  useEffect(() => {
    setTourState(true)
    const off = onTourRequest(() => { if (tour.current.on) start(true) })
    return () => { off(); setTourState(false) }
  }, [])

  useEffect(() => {
    if (!ready || tour.current.asked) return
    tour.current.asked = true
    callApi('portal_tour_load', {})
      .then((d) => {
        tour.current.on = !!d?.on
        setTourState(true, tour.current.on)
        if (!tour.current.on) return
        tour.current.seen = d.steps_seen || []
        start(takeTourOnArrival() || tour.current.seen.length === 0)
      })
      .catch(() => {})
  }, [ready])

  const step = run ? run.list[run.i] : null
  useEffect(() => { if (step?.tab) latest.current.openTab(step.tab) }, [step])

  // No scrolling while the tour is up: only Next moves it on (Jake 2026-12-10).
  // The tour itself still scrolls the page to each step's element.
  useEffect(() => {
    if (!run) return
    const KEYS = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'])
    const stop = (e) => e.preventDefault()
    const keys = (e) => { if (KEYS.has(e.key) && !e.target.closest?.('button, input, textarea, select')) e.preventDefault() }
    window.addEventListener('wheel', stop, { passive: false })
    window.addEventListener('touchmove', stop, { passive: false })
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchmove', stop)
      window.removeEventListener('keydown', keys)
    }
  }, [!!run])

  if (!step) return null
  const last = run.i === run.list.length - 1
  const finish = () => {
    const ids = run.list.map((s) => s.id)
    tour.current.seen = [...new Set([...tour.current.seen, ...ids])]
    setRun(null)
    callApi('portal_tour_done', { steps: ids }).catch(() => {})
  }
  const text = (ctx?.corporate && step.corporateText) || step.text
  return (
    <PortalTour key={`${run.isNew}-${step.id}`} selector={selectorFor(step)} block
      step={run.i + 1} total={run.list.length}
      eyebrow={run.isNew ? `New in your portal - ${run.i + 1} of ${run.list.length}` : undefined}
      title={step.title} text={text}
      primary={last
        ? { label: step.next || 'Done', onClick: finish }
        : { label: step.next || 'Next', onClick: () => setRun((r) => ({ ...r, i: r.i + 1 })) }} />
  )
}
