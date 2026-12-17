// The member portal's guided tour (2026-12-10, Jake). THE ONLY PLACE ITS STEPS
// LIVE: docs/flows/portal-tours.md lists them for the team, and
// scripts/check-tours.mjs (run by `npm run build`) fails the build when a step
// points at something that is gone, or a member tab has no line in
// MEMBER_TAB_COVERAGE below. Plain JS, no imports, so that script can read it.
//
// A step:
//   id      its name in portal_tours_seen. A NEW id shows to everyone who has
//           already finished the tour, as "New in your portal"; renaming an id
//           shows that step again.
//   tab     the member tab the step opens (a MemberNavBar key). A step whose tab
//           the person's bar doesn't draw (their tier, a program they're not in,
//           Events switched off) is left out for them automatically.
//   anchor  'tab' = the tab itself (`data-tour="tab-<tab>"`, or the phone's Menu
//           button when the tabs are folded); any other word = an element on the
//           page with that `data-tour`; none = a bubble in the middle.
//   when    extra rule on the tour context ({ tier1, corporate, hasCorporate, canAddClient }).
//   frame   'welcome' / 'end': the full tour's first and last steps, never part
//           of a "New in your portal" tour.

export const MEMBER_TOUR_STEPS = [
  {
    id: 'm_welcome', frame: 'welcome',
    title: 'Welcome to your VFO portal',
    text: 'Let\'s take two minutes to show you around. Follow each step to see the key things you can do here.',
    next: 'Let\'s go',
  },
  {
    id: 'm_corporate_portal',
    when: (c) => c.corporate,
    title: 'This portal is yours',
    text: 'As a corporate member you have your own portal: your own clients, vault and Growth Credits. Your lead member can see your clients and follow their progress, but can\'t change them. You see your lead member\'s clients here only if they switch that on for you.',
  },
  {
    id: 'm_client_overview', tab: 'client_overview', anchor: 'tab',
    title: 'Client Overview',
    text: 'Every client you work with, in one place, and where each one stands in every program. Click a client\'s name to open their page: that\'s where you give them their own client portal with Send portal access.',
  },
  {
    id: 'm_add_client', tab: 'client_overview', anchor: 'add-client',
    when: (c) => c.canAddClient,
    title: 'Add a client',
    text: 'Click + Add Client to add someone new. They appear in your Client Overview, ready for the programs you run with them.',
  },
  {
    id: 'm_corporate_access', tab: 'client_overview', anchor: 'corporate-access',
    when: (c) => c.hasCorporate,
    title: 'Your corporate members',
    text: 'Your corporate members have their own portals now, and their clients show in your Client Overview, view only. Click Corporate members to choose who can see your clients, and who can add clients and upload files for you. Everything is off until you switch it on.',
  },
  {
    id: 'm_tax_diagnostic', tab: 'tax_diagnostic', anchor: 'tab',
    title: 'Tax Diagnostic',
    text: 'Start a VFO Tax Diagnostic for a client or prospect, and see every diagnostic already sent in. It\'s the way into VFO Tax Planning.',
  },
  {
    id: 'm_programs', tab: 'msm_home', anchor: 'tab',
    title: 'Programs',
    text: 'Follow each client\'s progress, step by step, in every program you\'re part of. Open Programs to pick one.',
  },
  {
    id: 'm_showroom', tab: 'showroom', anchor: 'tab',
    title: 'Your Showroom',
    text: 'The specialists on your VFO team. Click any specialist to see who they are and what they do.',
  },
  {
    id: 'm_specialists', tab: 'specialists', anchor: 'specialist-picker',
    title: 'Choose your clients\' specialists',
    text: 'Pick which specialists your clients see in their own portal\'s Showroom (and your Website Plugin, if you have one). Switch off anyone you\'d rather they didn\'t see, then Save Changes at the bottom. You\'ll find this any time under Showroom, then Specialists.',
  },
  {
    id: 'm_edit_profile', tab: 'profile_edit', anchor: 'tab',
    title: 'Edit your profile',
    text: 'Open Edit Profile any time from the Profile menu. Keep your photo, bio, company name, work email and website up to date, and add your logo, which appears on your clients\' ROI presentations.',
  },
  {
    id: 'm_vault', tab: 'vault', anchor: 'tab',
    title: 'Your Vault',
    text: 'Your documents, kept safe in one place. Upload your own and find what the VFO team shares with you.',
  },
  {
    id: 'm_events', tab: 'events', anchor: 'tab',
    title: 'Events',
    text: 'See the VFO events coming up and get your tickets here.',
  },
  {
    id: 'm_growth_plan', tab: 'growthplan', anchor: 'tab',
    title: 'Growth Plan',
    text: 'Your One Page Plan for growing your business: the priorities you\'re working on with your coach, and how each one is going.',
  },
  {
    id: 'm_ciq', tab: 'ciq', anchor: 'tab',
    title: 'CIQ',
    text: 'Start a CIQ with a client and pick it up where you left off. Every CIQ you\'ve started is listed here.',
  },
  {
    id: 'm_gc', tab: 'gc', anchor: 'tab',
    title: 'Growth Credit Marketplace',
    text: 'Spend your Growth Credits on services from the VFO team here. Have a look whenever you like.',
  },
  {
    id: 'm_bell', anchor: 'bell',
    title: 'Notifications',
    text: 'The bell tells you when something needs you, like a client signing or a document arriving. A number on it means something new.',
  },
  {
    id: 'm_help', anchor: 'help', frame: 'end',
    title: 'You\'re all set',
    text: 'Click ? any time for answers, videos and guides. You can take this tour again from there too.',
    next: 'Finish tour',
  },
]

// Every tab the member tab bar can draw (MemberNavBar MEMBER_NAV_TABS and the
// program keys), and the step that shows it off, or why it is left out. A tab
// added to the bar fails the build until it has a line here.
export const MEMBER_TAB_COVERAGE = {
  profile: 'left out: the page they land on',
  profile_edit: 'm_edit_profile',
  events: 'm_events',
  vault: 'm_vault',
  msm_home: 'm_programs',
  msm_holistic: 'm_programs',
  msm_partnership: 'm_programs',
  msm_tailored: 'm_programs',
  msm_tax: 'm_programs',
  msm_coaching: 'm_programs',
  msm_standard: 'm_programs',
  client_overview: 'm_client_overview',
  tax_diagnostic: 'm_tax_diagnostic',
  showroom: 'm_showroom',
  specialists: 'm_specialists',
  website: 'left out: only some members have it; the Specialists step names it',
  growthplan: 'm_growth_plan',
  ciq: 'm_ciq',
  gc: 'm_gc',
}
