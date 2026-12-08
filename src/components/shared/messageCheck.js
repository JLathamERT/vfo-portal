// The "are you sure?" check on a message the team types into the middle of an
// email (Jake 2026-12-08: a Tailored Route decision email went out starting
// "Your message", the label copied along with an earlier message). It looks for
// the shapes such leftovers take - a heading line, a second greeting or sign-off,
// text the email already carries, a placeholder - and can never read meaning, so
// "Send anyway" always gets past it. MessageCheckModal shows what it finds.

const LABEL_WORDS = '(?:your |the |my |email |e-mail )?(?:message|msg|body|email body|email text|text|note|notes|content|reason|decline reason|middle(?: of (?:the )?email)?|reply|response|draft|copy|type here|insert(?: text)? here|enter(?: your)? (?:message|text) here|message to (?:the )?(?:accountant|client|member))'
// The label alone on its line ("Your message", "Message:").
const LABEL_LINE = new RegExp(`^${LABEL_WORDS}\\s*[:\\-–—]?\\s*$`, 'i')
// The label in front of the text on the same line ("Message: Great to meet you").
const LABEL_PREFIX = new RegExp(`^${LABEL_WORDS}\\s*[:\\-–—]\\s*(?=\\S)`, 'i')
// Any short first line ending in a colon or dash, with more lines after it.
const SHORT_HEADING = /^[^\s:]+(?:\s+[^\s:]+){0,2}\s*[:\-–—]\s*$/

const GREETING = /^(?:hi|hello|hey|dear|greetings|good (?:morning|afternoon|evening))\b/i
// The greeting and whatever it is addressed to, up to the comma ("Hi Todd, ").
const GREETING_PART = /^(?:hi|hello|hey|dear|greetings|good (?:morning|afternoon|evening))\b[^,!:\n]{0,40}[,!:]?\s*/i
const SIGN_OFF = /^(?:regards|kind regards|best regards|warm regards|warmest regards|best|best wishes|all the best|thanks|thank you|many thanks|thanks again|cheers|sincerely|yours sincerely|yours truly|respectfully)\s*[,.!]?\s*$/i

const PLACEHOLDERS = [
  /\[[^\]\n]{1,40}\]/,
  /\{\{?[^}\n]{1,40}\}?\}/,
  /<[a-z][^>\n]{0,30}>/i,
  /\b(?:x{3,}|tbd|tbc|lorem ipsum)\b/i,
  /\binsert\b[^.\n]{0,30}\bhere\b/i,
]

const MIN_LENGTH = 20

const normalise = (s) => (s || '').toLowerCase().replace(/[‘’“”"']/g, '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()
const short = (s) => (s.length > 90 ? `${s.slice(0, 87)}...` : s)

// text: what was typed. firstName: who the email greets, greetingWord: how it
// does ("Hi", "Dear"). fixedText: sentences the
// email itself already carries around the message (its intro, closing, signature),
// so a copy of them in the message is a leftover.
// Returns [{ key, label, snippet, fix }] - fix(text) returns the text without the
// leftover, and is absent when only a person can put it right.
export function checkMessage(text, { firstName = '', greetingWord = 'Hi', fixedText = [] } = {}) {
  const issues = []
  const trimmed = (text || '').trim()
  if (!trimmed) return issues
  const lines = trimmed.split(/\r?\n/)
  const first = lines[0].trim()
  const rest = lines.slice(1).join('\n').trim()

  const labelLine = LABEL_LINE.test(first) || (!!rest && SHORT_HEADING.test(first) && !GREETING.test(first))
  if (labelLine) {
    issues.push({ key: 'label', label: 'It starts with a heading line, which would be the first thing the reader sees.', snippet: first, fix: (t) => t.trim().split(/\r?\n/).slice(1).join('\n').trim() })
  } else if (LABEL_PREFIX.test(first)) {
    issues.push({ key: 'label', label: 'It starts with a label in front of the message.', snippet: short(first), fix: (t) => t.trim().replace(LABEL_PREFIX, '') })
  }

  // The greeting can sit under a leftover heading, so look past one.
  const greetIdx = labelLine ? lines.findIndex((l, i) => i > 0 && l.trim()) : 0
  const greetLine = (lines[greetIdx] || '').trim()
  if (GREETING.test(greetLine)) {
    const addressed = greetLine.replace(/^(?:hi|hello|hey|dear|greetings|good (?:morning|afternoon|evening))\b/i, '').split(/[,!:\n]/)[0].trim()
    const otherName = firstName && addressed && !addressed.toLowerCase().includes(firstName.trim().toLowerCase())
    const opener = firstName ? `"${greetingWord} ${firstName},"` : 'a greeting'
    issues.push({
      key: 'greeting',
      label: otherName
        ? `It starts with a second greeting, to "${addressed}", but this email already opens with ${opener}.`
        : `It starts with a second greeting. The email already opens with ${opener}.`,
      snippet: short(greetLine),
      fix: (t) => {
        const ls = t.trim().split(/\r?\n/)
        const i = ls.findIndex(l => GREETING.test(l.trim()))
        if (i < 0) return t
        const left = ls[i].trim().replace(GREETING_PART, '')
        if (left) ls[i] = left[0].toUpperCase() + left.slice(1)
        else ls.splice(i, 1)
        return ls.join('\n').trim()
      },
    })
  }

  // A sign-off in the last three lines, with at most a name or two after it.
  const nonEmpty = lines.map((l, i) => ({ l: l.trim(), i })).filter(x => x.l)
  const tail = nonEmpty.slice(-3)
  const sign = tail.find(x => SIGN_OFF.test(x.l))
  if (sign && nonEmpty.length > 1) {
    const after = nonEmpty.filter(x => x.i > sign.i)
    if (after.every(x => x.l.split(/\s+/).length <= 4)) {
      issues.push({
        key: 'signoff',
        label: 'It ends with a sign-off. The email already ends with "Regards,".',
        snippet: short([sign.l, ...after.map(x => x.l)].join(' / ')),
        fix: (t) => {
          const ls = t.trim().split(/\r?\n/)
          let j = -1
          for (let k = ls.length - 1; k >= Math.max(0, ls.length - 6); k--) if (SIGN_OFF.test(ls[k].trim())) { j = k; break }
          return j < 0 ? t : ls.slice(0, j).join('\n').trim()
        },
      })
    }
  }

  const flat = normalise(trimmed)
  const copied = fixedText.filter(f => f && normalise(f).length >= 8 && flat.includes(normalise(f)))
  if (copied.length) {
    issues.push({ key: 'copied', label: 'It has text copied from the screen, which the email already carries or should not show.', snippet: short(copied.join(' / ')) })
  } else {
    const subj = lines.find(l => /^\s*(?:subject|attached|to|cc)\s*:/i.test(l))
    if (subj) issues.push({ key: 'copied', label: 'It has a line copied from the email screen.', snippet: short(subj.trim()) })
  }

  const ph = PLACEHOLDERS.map(re => trimmed.match(re)).find(Boolean)
  if (ph) issues.push({ key: 'placeholder', label: 'It has a placeholder that was never filled in.', snippet: ph[0] })

  if (trimmed.length < MIN_LENGTH) issues.push({ key: 'short', label: 'It is very short for the middle of an email.', snippet: trimmed })

  return issues
}

// Applies every fix the check can make on its own, in order.
export function fixMessage(text, issues) {
  return issues.reduce((t, i) => (i.fix ? i.fix(t) : t), text).trim()
}
