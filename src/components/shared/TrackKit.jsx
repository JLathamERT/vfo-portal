import { Children, Fragment } from 'react'
import { useIsPhone } from '../../lib/useMediaQuery'
import ExpandChevron from './ExpandChevron'
import Tag from './Tag'
import StepDate from './StepDate'

// Purely presentational track-view kit — progress hero + phase badges.
// No API calls, no state, no business logic: callers pass display data only.

// onMouseDown for a clickable phase-card header: a fast double click would
// otherwise select the text of the phase's open steps below it.
export const noMultiClickSelect = e => { if (e.detail > 1) e.preventDefault() }

// Numbered circle for phase-card headers. done = green check, active = blue
// gradient number, pending = tinted grey number.
export function PhaseBadge({ number, state }) {
  const isDone = state === 'done'
  const isActive = state === 'active'
  return (
    <div style={{
      width: '24px', height: '24px', borderRadius: '50%', flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: '11px', fontWeight: 700, fontFamily: 'Inter, sans-serif', lineHeight: 1,
      background: isDone ? '#1b9254' : isActive ? 'linear-gradient(135deg, #125ecc 0%, #0a85e8 100%)' : 'var(--vfo-tint)',
      color: (isDone || isActive) ? '#ffffff' : 'var(--vfo-muted)',
      border: (isDone || isActive) ? 'none' : '1px solid var(--vfo-border-chip)',
      boxShadow: isActive ? '0 2px 8px rgba(18,94,204,0.28)' : 'none',
    }}>
      {isDone ? '✓' : number}
    </div>
  )
}

// Horizontal mini-stepper: one node per phase, connected by lines.
// steps: [{ label, state: 'done' | 'active' | 'pending', number? }]
// `number` overrides the positional 1..N node label for tracks whose business
// numbering doesn't match render order (see the tax track's Set Up / Tax 5).
function PhaseStepper({ steps }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--vfo-tint)' }}>
      {steps.map((s, i) => {
        const isDone = s.state === 'done'
        const isActive = s.state === 'active'
        const lineDone = i > 0 && steps[i - 1].state === 'done'
        return (
          <Fragment key={i}>
            {i > 0 && <div style={{ flex: 1, height: '2px', borderRadius: '2px', background: lineDone ? 'rgba(27,146,84,0.4)' : 'var(--vfo-border)', margin: '10px 4px 0', minWidth: '10px' }} />}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', maxWidth: '96px', flexShrink: 0 }}>
              <div style={{
                width: '21px', height: '21px', borderRadius: '50%', boxSizing: 'border-box',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '10px', fontWeight: 700, lineHeight: 1,
                background: isDone ? '#1b9254' : 'var(--vfo-card)',
                border: isDone ? 'none' : isActive ? '2px solid #0a85e8' : '2px solid var(--vfo-border-chip)',
                color: isDone ? '#ffffff' : isActive ? 'var(--vfo-accent-text)' : 'var(--vfo-faint)',
                boxShadow: isActive ? '0 2px 8px rgba(18,94,204,0.22)' : 'none',
              }}>
                {isDone ? '✓' : (s.number != null ? s.number : i + 1)}
              </div>
              <div style={{
                fontSize: '10px', fontWeight: 600, lineHeight: 1.25, textAlign: 'center',
                color: isActive ? 'var(--vfo-accent-text)' : isDone ? 'var(--vfo-muted)' : 'var(--vfo-faint)',
              }}>{s.label}</div>
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}

// Circular hero avatar — a headshot image when `src` is given, else a
// gradient-filled initials circle. Used in profile heroes (members, clients).
export function HeroAvatar({ src, name, size = 60 }) {
  const initials = (name || '?').split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: src ? 'var(--vfo-tint)' : 'linear-gradient(135deg, #125ecc 0%, #0a85e8 100%)', border: '1px solid var(--vfo-border-chip)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(18,94,204,0.28)' }}>
      {src
        ? <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <span style={{ color: '#fff', fontWeight: 700, fontSize: Math.round(size * 0.36) }}>{initials}</span>}
    </div>
  )
}

// Designed progress hero for track views: gradient accent strip, eyebrow +
// title, optional meta line, % + progress bar (when completed/total given),
// optional right-side action node, optional phase stepper.
// `accent={false}` drops the gradient strip; omitting `title` turns the card
// into a pure progress card (counter shown in the title slot) — use these for
// nested cards so stacked heroes don't repeat the same treatment.
// `bar={false}` (tax plan, 2026-11-23) drops the progress bar where the stepper
// shows; a phone has no stepper, so it keeps the bar.
// Phone: no phase stepper - a dozen phases ran ~1,100px wide and were cut off,
// it is not tappable, and the bar + the phase list below already say where the
// track is (2026-10-28). Also on a phone the % stays on the title's line (it had
// wrapped onto a row of its own) and the 'n / m tasks' caption sits under the bar.
export function TrackHero({ eyebrow, title, meta, action, completed, total, unitLabel = 'tasks completed', steps, accent = true, avatar = null, bar = true }) {
  const isPhone = useIsPhone()
  const hasBar = typeof total === 'number' && total > 0
  const pct = hasBar ? Math.round(completed / total * 100) : 0
  return (
    <div style={{ background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '16px', boxShadow: 'var(--vfo-shadow-card)', marginBottom: isPhone ? '14px' : '20px', overflow: 'hidden' }}>
      {accent && <div style={{ height: '4px', background: 'linear-gradient(90deg, #002973 0%, #125ecc 55%, #0a85e8 100%)' }} />}
      <div style={{ padding: isPhone ? '14px 16px' : '18px 22px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: isPhone ? '12px' : '16px', flexWrap: isPhone && !action ? 'nowrap' : 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: isPhone ? 0 : '200px', flex: 1 }}>
            {avatar}
            <div style={{ minWidth: 0, flex: 1 }}>
            {eyebrow && <div style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '1.2px', color: '#0095ff', textTransform: 'uppercase', marginBottom: '5px' }}>{eyebrow}</div>}
            {title && <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '22px', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--vfo-heading)', lineHeight: 1.15 }}>{title}</div>}
            {!title && hasBar && (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px' }}>
                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '24px', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--vfo-heading)', lineHeight: 1 }}>{completed}</span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--vfo-faint)' }}>/ {total}</span>
                <span style={{ fontSize: '10.5px', fontWeight: 600, letterSpacing: '0.8px', color: 'var(--vfo-muted)', marginLeft: '8px', textTransform: 'uppercase' }}>{unitLabel}</span>
              </div>
            )}
            {meta && <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>{meta}</div>}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            {hasBar && (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '26px', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--vfo-primary)', lineHeight: 1 }}>{pct}%</div>
                {title && !isPhone && <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '0.7px', color: 'var(--vfo-muted)', marginTop: '5px', textTransform: 'uppercase' }}>{completed} / {total} {unitLabel}</div>}
              </div>
            )}
            {action}
          </div>
        </div>
        {hasBar && (bar || isPhone) && (
          <div style={{ marginTop: '14px', height: '8px', borderRadius: '999px', background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border)', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', background: 'linear-gradient(90deg, #125ecc 0%, #0a85e8 100%)', transition: 'width 0.3s' }} />
          </div>
        )}
        {hasBar && title && isPhone && <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '0.7px', color: 'var(--vfo-muted)', marginTop: '6px', textTransform: 'uppercase' }}>{completed} / {total} {unitLabel}</div>}
        {steps && steps.length > 0 && !isPhone && <PhaseStepper steps={steps} />}
      </div>
    </div>
  )
}

// Designed header row for list views (e.g. "Tax Plans", "Regular Priorities"):
// navy title + count chip on the left, caller-provided action on the right.
export function ListHeader({ title, count, action }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '12px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '19px', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--vfo-heading)' }}>{title}</span>
        {typeof count === 'number' && <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '999px', background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-chip)', color: 'var(--vfo-muted)' }}>{count}</span>}
      </div>
      {action}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The program tracker pieces (HOUSE_STYLE §6, Issue #661 part 5). Every track
// (MAP 1, Regular, Tax, PIP, PFT, Tailored Route, the onboardings, MSM) draws its
// phases and steps from these, so they read the same everywhere. The phone
// layout (index.css "Phone step rows") keys on this exact shape: the dot first,
// then `.vfo-stepname`, then the control, the date and `.vfo-steparrow`.

export const STEP_GREEN = '#1b9254'
export const STEP_RED = '#e74c3c'
export const STEP_AMBER = '#e06717'

// 8px circle (6px on an automated sub-step): filled with the status colour once
// done, an empty ring before.
export function StepDot({ done, color = STEP_GREEN, small = false }) {
  const size = small ? '6px' : '8px'
  return <div style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, background: done ? color : 'transparent', border: `${small ? 1 : 1.5}px solid ${done ? color : 'var(--vfo-border-mid)'}`, boxSizing: 'border-box' }} />
}

// The row's chevron, the house ExpandChevron, sits in the card's right margin
// (the row is position: relative), so every row's date ends at the same right
// edge whether or not that row opens (Jake 2026-11-28). That margin is
// STEP_CHEVRON_MARGIN wide on a desktop, so the ▼ has room between the date and
// the card's edge (Jake 2026-11-28: 18px squeezed it against both). `sub` = a row
// inside an automated-steps box (14px right padding): its ▼ goes past the box's
// edge into the same card margin, in line with every other row's.
export const STEP_CHEVRON_MARGIN = 30
const SUB_BOX_PAD = 14
// A step's own dropdown or small field, in the control slot of a step row (Issue #661
// part 6b: seven trackers each typed it out). 8px corners, like the value box.
export const stepSelect = { padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '12px', fontFamily: 'Inter, sans-serif' }

export function StepChevron({ open, onToggle, sub = false }) {
  const isPhone = useIsPhone()
  const inset = isPhone ? (sub ? 10 : 14) : STEP_CHEVRON_MARGIN
  const reach = !isPhone && sub ? SUB_BOX_PAD + inset : inset
  return (
    <span className="vfo-steparrow" style={{ position: 'absolute', right: `-${reach}px`, top: '50%', transform: 'translateY(-50%)', display: 'inline-flex', width: `${inset}px`, justifyContent: 'center' }}>
      <ExpandChevron open={open} onToggle={onToggle} style={{ width: `${inset}px` }} />
    </span>
  )
}

// A step's real answer once it is done (Meeting booked..., Submitted, Yes, the
// people allocated): the value box, the same shape as the dropdowns on the rows
// around it, so every answered step shows its answer the same way (Jake
// 2026-11-28, option B). Never a tag, never a button. ONE look everywhere: the
// neutral grey box, whatever the answer (Jake 2026-11-28: "consistency is the
// whole goal" — no green, red or blue boxes). The step's dot carries the colour.
// `color` is accepted from older callers and ignored.
// eslint-disable-next-line no-unused-vars
export function answerBox(color) {
  return {
    display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', lineHeight: 1.3, padding: '5px 10px', borderRadius: '8px', fontFamily: 'Inter, sans-serif', boxSizing: 'border-box',
    border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-tint)', color: 'var(--vfo-ink)',
  }
}

export function StepAnswer({ color, children, style }) {
  return <span className="vfo-stepchips" style={{ ...answerBox(color), ...style }}>{children}</span>
}

// One step, left to right: dot, name (+ owner tag + Emails), the control
// (`children`: a select, a row of step buttons, an answer, then btnStep), the
// date, the chevron. `date` is a <StepDate> node; leaving it out still holds the
// empty date slot so the row lines up, `date={null}` drops it. `onToggle` adds
// the chevron; `onClick` makes the whole row its click target. The name keeps
// 200px: on a narrow row the controls wrap under it instead of squeezing it.
export function StepRow({ done, dotColor, name, owner, emails, children, date, open, onToggle, onClick, strong, nameColor, title, style, rowRef }) {
  return (
    <div ref={rowRef} title={title} onClick={onClick} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', cursor: onClick ? 'pointer' : undefined, ...style }}>
      <StepDot done={done} color={dotColor} />
      <span className="vfo-stepname" style={{ fontSize: '13px', color: nameColor || (done ? 'var(--vfo-muted)' : 'var(--vfo-ink)'), flex: 1, minWidth: '200px', fontWeight: strong ? 600 : undefined }}>
        {name}{owner}{emails && <span style={{ marginLeft: '8px' }}>{emails}</span>}
      </span>
      <StepRight date={date === undefined ? <StepDate value="" /> : date}>{children}</StepRight>
      {onToggle && <StepChevron open={open} onToggle={onToggle} />}
    </div>
  )
}

// The right side of a step row: the control, then the date. They stay on one
// line together; a row too full for its buttons wraps the buttons among
// themselves, never the date onto a hidden second line (Jake 2026-11-28). On a
// phone both wrappers are `display: contents`, so the phone grid (index.css)
// still sees the control and the date as rows of their own.
export function StepRight({ children, date }) {
  const hasControl = Children.toArray(children).some(c => c !== null && c !== false && c !== '')
  return (
    <div className="vfo-stepright" style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '0 1 auto' }}>
      {hasControl && <div className="vfo-stepcontrols" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px', minWidth: 0 }}>{children}</div>}
      {date}
    </div>
  )
}

// One automated sub-step inside AutoSteps: 6px dot, label, control, date.
export function SubStepRow({ done, dotColor, name, emails, children, date, open, onToggle, onClick, last, style }) {
  return (
    <div onClick={onClick} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 0', borderBottom: last ? 'none' : '1px solid var(--vfo-border-soft)', cursor: onClick ? 'pointer' : undefined, ...style }}>
      <StepDot small done={done} color={dotColor} />
      <span className="vfo-substepname" style={{ fontSize: '12px', color: 'var(--vfo-ink)', flex: 1, minWidth: '180px' }}>{name}{emails && <span style={{ marginLeft: '8px' }}>{emails}</span>}</span>
      <StepRight date={date === undefined ? <StepDate value="" /> : date}>{children}</StepRight>
      {onToggle && <StepChevron open={open} onToggle={onToggle} sub />}
    </div>
  )
}

// The tinted box of sub-steps under a step, indented 18px (flush on a phone).
function SubStepBox({ children }) {
  const isPhone = useIsPhone()
  return (
    <div style={{ marginLeft: isPhone ? 0 : '18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
      {children}
    </div>
  )
}

// Sub-steps under an ordinary StepRow (MAP 1's member steps): put SubStepRows inside.
export function SubSteps({ children }) {
  return <div style={{ padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}><SubStepBox>{children}</SubStepBox></div>
}

// "Automated steps": its own step row, then the box of sub-steps.
export function AutoSteps({ done, label = 'Automated steps', children, emails }) {
  return (
    <div style={{ padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
        <StepDot done={done} />
        <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, fontWeight: 600 }}>{label}{emails && <span style={{ marginLeft: '8px' }}>{emails}</span>}</span>
      </div>
      <SubStepBox>{children}</SubStepBox>
    </div>
  )
}

// One phase of a track (`badge` replaces the numbered badge, `style` adds to the
// card, e.g. MSM's indented Review checkpoint): the card, its header row (badge, name, `nameAfter` (a
// short note such as a lock), then on the right
// `extra`, the Notes button, the "In progress · n/m" tag and the chevron), the
// notes panel and, while open, the steps. Only In progress is a tag: a finished
// phase has its green badge and a phase not started shows nothing. `dimmed` greys
// out a phase that does not apply yet and makes it unclickable.
export function PhaseCard({ number, badge, state, name, nameAfter, done, total, notes, notesPanel, extra, open, onToggle, children, bodyStyle, dimmed = false, cardRef, style }) {
  const isPhone = useIsPhone()
  const borderColor = state === 'done' ? 'rgba(27,146,84,0.3)' : state === 'active' ? 'rgba(0,149,255,0.4)' : 'var(--vfo-border)'
  return (
    <div ref={cardRef} style={{ background: 'var(--vfo-card)', border: `1px solid ${borderColor}`, borderRadius: '14px', boxShadow: '0 3px 12px rgba(20,45,95,0.05)', marginBottom: '10px', overflow: 'hidden', opacity: dimmed ? 0.3 : 1, pointerEvents: dimmed ? 'none' : undefined, ...style }}>
      {/* Phone: the name keeps its own width, so when the name and the Notes / status
          group do not fit on one line the group drops under it instead of squeezing
          the name onto three lines (#665). */}
      <div onClick={onToggle} onMouseDown={noMultiClickSelect} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', rowGap: '8px', flexWrap: isPhone ? 'wrap' : undefined, padding: isPhone ? '12px 14px' : '14px 18px', cursor: onToggle ? 'pointer' : 'default' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: isPhone ? '1 1 auto' : 1, minWidth: 0, flexWrap: nameAfter ? 'wrap' : undefined }}>
          {badge || <PhaseBadge number={number} state={state} />}
          <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', fontWeight: 800, color: state === 'active' ? 'var(--vfo-primary)' : 'var(--vfo-heading)', textTransform: 'uppercase', letterSpacing: '1px' }}>{name}</span>
          {nameAfter}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0, marginLeft: isPhone ? 'auto' : undefined }}>
          {extra}
          {notes}
          {state === 'active' && <Tag color="#0095ff">In progress{typeof total === 'number' && total > 0 ? ` · ${done}/${total}` : ''}</Tag>}
          {/* Into the header's right padding (18px, 14px on a phone); on a desktop in line with the steps' ▼ (StepChevron). */}
          {onToggle && <ExpandChevron open={open} style={{ margin: isPhone ? '-6px -6px -6px -4px' : '-6px -11px -6px -4px', width: '17px' }} />}
        </div>
      </div>
      {notesPanel}
      {open && (
        <div style={{ borderTop: `1px solid ${borderColor}`, padding: isPhone ? '12px 14px' : `12px ${STEP_CHEVRON_MARGIN}px 12px 18px`, ...bodyStyle }}>
          {children}
        </div>
      )}
    </div>
  )
}

// A step that cannot be done until an earlier one is: the red circle-slash and a short
// grey reason where the control would sit (the tax track's look, MAP 1 since 2026-12-21).
export const lockedHintStyle = { fontSize: '11px', color: 'var(--vfo-muted)', fontWeight: 500 }
export function LockedIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ opacity: 0.75, flexShrink: 0 }}>
      <circle cx="8" cy="8" r="6.5" stroke="#e74c3c" strokeWidth="1.6" fill="none" />
      <line x1="3.9" y1="12.1" x2="12.1" y2="3.9" stroke="#e74c3c" strokeWidth="1.6" />
    </svg>
  )
}
export function LockedStepRow({ name, hint, sub = false }) {
  const Row = sub ? SubStepRow : StepRow
  return (
    <Row done={false} name={name} date={<StepDate value="" readOnly />}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <LockedIcon />
        <span style={lockedHintStyle}>{hint}</span>
      </span>
    </Row>
  )
}

// A track's "nothing here yet": centred under the list or page (`inline` = a
// line inside a card, such as a phase with no steps).
export function TrackEmpty({ children, inline = false }) {
  return inline
    ? <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', padding: '8px 0' }}>{children}</div>
    : <div style={{ textAlign: 'center', padding: '40px 20px', fontSize: '13px', color: 'var(--vfo-muted)' }}>{children}</div>
}
