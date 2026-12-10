// The client portal's guided tour (2026-12-10, Jake). THE ONLY PLACE ITS STEPS
// LIVE; the step format and the rules are in memberTourSteps.js. The tour context
// here is { introOn } (the Showroom's Request an introduction is offered).
// A Basic client has the Showroom only; a Premium client also has My One Page
// Plan, My Progress and the Vault, so their tour is longer on its own.

export const CLIENT_TOUR_STEPS = [
  {
    id: 'c_welcome', frame: 'welcome',
    title: 'Welcome to your VFO portal',
    text: 'Let\'s take a minute to show you around and the key things you can do here.',
    next: 'Let\'s go',
  },
  {
    id: 'c_showroom', tab: 'showroom', anchor: 'tab',
    title: 'Your Showroom',
    text: 'The specialists your advisor works with. Click any specialist to see who they are and what they do.',
  },
  {
    id: 'c_request_intro', tab: 'showroom', anchor: 'specialist-card',
    when: (c) => c.introOn,
    title: 'Meet a specialist',
    text: 'Want to talk to one of them? Open their card and click Request an introduction. Your advisor gets your request and sets up the meeting.',
  },
  {
    id: 'c_plan', tab: 'plan', anchor: 'tab',
    title: 'My One Page Plan',
    text: 'Your plan on one page, as prepared with your advisor.',
  },
  {
    id: 'c_progress', tab: 'progress', anchor: 'tab',
    title: 'My Progress',
    text: 'Follow your plan step by step: what\'s done, and what comes next.',
  },
  {
    id: 'c_vault', tab: 'vault', anchor: 'tab',
    title: 'Your Vault',
    text: 'Upload documents for your advisor and the VFO team, and find what they share with you, all kept safe in one place.',
  },
  {
    id: 'c_help', anchor: 'help', frame: 'end',
    title: 'You\'re all set',
    text: 'Click ? any time for answers to common questions. You can take this tour again from there too.',
    next: 'Finish tour',
  },
]

// Every tab the client portal can draw (ClientPortal.jsx CLIENT_NAV_TABS) and
// the step that shows it off, or why it is left out.
export const CLIENT_TAB_COVERAGE = {
  showroom: 'c_showroom',
  plan: 'c_plan',
  progress: 'c_progress',
  vault: 'c_vault',
}
