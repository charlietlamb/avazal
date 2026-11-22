import {
  BRANDS,
  CHANNELS,
  COMPANY,
  external,
  MEMBERS,
  PULLS,
} from "@avazal/fixtures/story";
import type {
  DemoEvent,
  DemoPreset,
  DemoScenario,
  DemoSender,
} from "@avazal/schema/dev/demo";

const mail = {
  ...external,
  paylark: {
    name: BRANDS.paylark.name,
    email: `notifications@${BRANDS.paylark.domain}`,
  },
} satisfies Record<string, DemoSender>;

const member = MEMBERS;
const channel = CHANNELS;

const NAMES: Readonly<Record<string, string>> = {
  [member.maya]: "Maya",
  [member.daniel]: "Daniel",
  [member.priya]: "Priya",
  [member.sarah]: "Sarah",
  [member.tom]: "Tom",
  [member.ana]: "Ana",
  [channel.general]: "#general",
  [channel.eng]: "#eng",
  [channel.design]: "#design",
  [channel.customers]: "#customers",
  [channel.billing]: "#billing-approvals",
  [channel.northwind]: "#ext-northwind",
  [channel.dmMaya]: "DM with Maya",
  [channel.dmSarah]: "DM with Sarah",
  tada: "🎉",
  eyes: "👀",
  "+1": "👍",
  raised_hands: "🙌",
};

export const demoName = (id: string) => NAMES[id] ?? id;

const email = {
  investorMetrics: {
    _tag: "Email",
    from: mail.james,
    subject: "Updated metrics before Thursday's partner meeting?",
    text: `Hi Charlie,\n\nI'm presenting ${COMPANY.name} at our partner meeting on Thursday. Could you send me the latest MRR, net retention and burn numbers by Wednesday evening?\n\nA one-pager is perfect, no need for the full deck.\n\nThanks,\nJames`,
    draft:
      "Hi James,\n\nOf course. A one-pager with MRR, net retention and burn is on its way before Wednesday evening. Happy to jump on a quick call afterwards if the partners have questions.\n\nBest,\nCharlie",
  },
  customerEscalation: {
    _tag: "Email",
    from: mail.ben,
    subject: "URGENT: invoices failing to sync since this morning",
    text: "Charlie,\n\nNone of our invoices have synced since 8am and our finance team closes the month tomorrow. Can someone look at this today? Who should we talk to?\n\nBen Carter\nHead of platform, Acme",
    draft:
      "Hi Ben,\n\nSorry about this, I know the timing is bad with month-end. Daniel on our engineering team is on it now and will post on this thread until your invoices are syncing again. If it's easier, I can set up a call with your finance lead this afternoon.\n\nCharlie",
  },
  contractQuestion: {
    _tag: "Email",
    from: mail.ana,
    subject: "Pilot extension: can we add two more seats?",
    text: "Hi Charlie,\n\nThe team loves the pilot. Could we add two more seats for our ops leads before the extension starts on the 1st? Happy to sign an amendment.\n\nAna",
    draft:
      "Hi Ana,\n\nGreat to hear the team is enjoying it. Yes, we can add two seats for your ops leads from the 1st. The amendment is coming over today so you can sign before the extension starts.\n\nCharlie",
  },
  candidate: {
    _tag: "Email",
    from: mail.rosa,
    subject: "Following up on the staff engineer role",
    text: "Hi Charlie,\n\nThanks again for today's interview, I really enjoyed digging into the ledger design. I'd love to keep going with the process. Are you free for the system design round on Tuesday or Wednesday afternoon?\n\nBest,\nRosa",
    draft:
      "Hi Rosa,\n\nThanks for following up, we enjoyed it too. The system design round will be with Daniel and Tom, and a calendar invite with the details is on its way.\n\nBest,\nCharlie",
  },
  partnerIntro: {
    _tag: "Email",
    from: mail.nina,
    subject: "Harbor: bringing two more regions onto credits",
    text: "Hi Charlie,\n\nNow the renewal is signed, we'd like to move our Lisbon and Austin teams onto credit billing too. Would you have 20 minutes next week to walk their finance leads through it?\n\nNina Alvarez\nVP Operations, Harbor",
    draft:
      "Hi Nina,\n\nGreat news, thank you. Happy to walk them through it. Send over a couple of afternoons next week that suit your finance leads and we'll find 20 minutes. Sarah will join so they have a contact for onboarding.\n\nCharlie",
  },
  payout: {
    _tag: "Email",
    from: mail.paylark,
    subject: "Your payout of $18,420.00 is on the way",
    text: "A payout of $18,420.00 is on its way to your bank account ending 4410. It should arrive within two business days.",
    labels: ["CATEGORY_UPDATES"],
    headers: {
      "Auto-Submitted": "auto-generated",
      "Feedback-ID": "payouts:paylark",
    },
  },
} satisfies Record<string, DemoEvent>;

const slack = {
  mayaInvestorPing: {
    _tag: "Message",
    channel: channel.general,
    author: member.maya,
    text: "Heads up: James from Cedar just asked for updated metrics before Thursday. I can pull the retention chart if you take MRR?",
    key: "investor-ping",
  },
  danielShipped: {
    _tag: "Message",
    channel: channel.eng,
    author: member.daniel,
    text: "Invoice sync fix is deployed to production. Backfilling the last 6 hours now.",
    key: "eng-update",
  },
  sarahCustomers: {
    _tag: "Message",
    channel: channel.customers,
    author: member.sarah,
    text: "Acme is escalating: invoices haven't synced since 8am and their month-end close is tomorrow. Who can take this?",
    key: "escalation",
  },
  designReview: {
    _tag: "Message",
    channel: channel.design,
    author: member.priya,
    text: "New onboarding flow is up for review. Would love eyes on the empty states before Friday.",
    key: "design-review",
  },
  northwindNote: {
    _tag: "Message",
    channel: channel.northwind,
    author: member.ana,
    text: "Our ops leads start on Monday. Can we get them added to the pilot workspace?",
    key: "northwind",
  },
  mayaDm: {
    _tag: "Message",
    channel: channel.dmMaya,
    author: member.maya,
    text: "Got a sec? Want to sanity check the retention number before it goes to James.",
  },
  sarahDm: {
    _tag: "Message",
    channel: channel.dmSarah,
    author: member.sarah,
    text: "Ben from Acme just called me directly. Can you reply to his email? He's pretty stressed.",
  },
  danielReply: {
    _tag: "Reply",
    channel: channel.customers,
    author: member.daniel,
    text: "On it. Looks like their webhook secret rotated overnight, fix going out in 20 minutes.",
  },
  tomReply: {
    _tag: "Reply",
    channel: channel.general,
    author: member.tom,
    text: "I'll take MRR, should have it in the sheet by lunch.",
  },
  priyaReply: {
    _tag: "Reply",
    channel: channel.design,
    author: member.maya,
    text: "Looks great. The illustration on step 2 feels a little heavy, otherwise ship it.",
  },
  tadaReaction: {
    _tag: "Reaction",
    channel: channel.eng,
    author: member.tom,
    emoji: "tada",
  },
  eyesReaction: {
    _tag: "Reaction",
    channel: channel.customers,
    author: member.daniel,
    emoji: "eyes",
  },
  thumbsReaction: {
    _tag: "Reaction",
    channel: channel.general,
    author: member.sarah,
    emoji: "+1",
  },
  mayaTyping: {
    _tag: "Typing",
    channel: channel.general,
    author: member.maya,
  },
  danielTyping: {
    _tag: "Typing",
    channel: channel.eng,
    author: member.daniel,
  },
  editDeployed: {
    _tag: "Edit",
    channel: channel.eng,
    text: "Invoice sync fix is deployed to production. Backfill finished, all 1,204 invoices are caught up.",
  },
  editDesign: {
    _tag: "Edit",
    channel: channel.design,
    text: "New onboarding flow is up for review (updated with the new empty states). Would love eyes before Friday.",
  },
} satisfies Record<string, DemoEvent>;

const invite = {
  partnerPrep: {
    _tag: "Invite",
    from: mail.james,
    title: `${COMPANY.name} partner meeting prep`,
    description:
      "Quick run through MRR, net retention and burn before Thursday's partner meeting.",
    inWorkdays: 1,
    at: "14:00",
    minutes: 30,
  },
  systemDesign: {
    _tag: "Invite",
    from: mail.rosa,
    title: "System design round with Rosa",
    description:
      "Staff engineer loop: ledger design deep dive with Daniel and Tom.",
    inWorkdays: 2,
    at: "15:00",
    minutes: 60,
  },
} satisfies Record<string, DemoEvent>;

const agent = {
  webhookFix: {
    _tag: "AgentRun",
    title: "Fix invoice sync after the webhook secret rotation",
    prompt:
      "Acme's invoices stopped syncing at 8am because their webhook secret rotated overnight. Reload rotated secrets without a restart and backfill the missed invoices.",
  },
  prorationQuestion: {
    _tag: "AgentRun",
    title: "Proration edge case for annual plans",
    prompt:
      "Annual plans upgraded on the last day of the cycle are charged twice. Can you find the cause and propose a fix?",
  },
} satisfies Record<string, DemoEvent>;

export const DEMO_PRESETS: Readonly<Record<string, DemoPreset>> = {
  "email-investor": {
    label: "James asks for metrics",
    event: email.investorMetrics,
  },
  "email-escalation": {
    label: "Acme escalation",
    event: email.customerEscalation,
  },
  "email-pilot": {
    label: "Northwind wants more seats",
    event: email.contractQuestion,
  },
  "email-candidate": { label: "Candidate follow-up", event: email.candidate },
  "email-intro": { label: "Harbor expansion", event: email.partnerIntro },
  "email-payout": { label: "Paylark payout (Updates)", event: email.payout },
  "slack-general": { label: "Maya in #general", event: slack.mayaInvestorPing },
  "slack-eng": { label: "Daniel ships in #eng", event: slack.danielShipped },
  "slack-customers": {
    label: "Sarah in #customers",
    event: slack.sarahCustomers,
  },
  "slack-design": { label: "Priya in #design", event: slack.designReview },
  "slack-northwind": {
    label: "Ana in #ext-northwind",
    event: slack.northwindNote,
  },
  "slack-dm-maya": { label: "DM from Maya", event: slack.mayaDm },
  "slack-dm-sarah": { label: "DM from Sarah", event: slack.sarahDm },
  "slack-reply-customers": {
    label: "Daniel replies in thread",
    event: slack.danielReply,
  },
  "slack-reply-general": {
    label: "Tom replies in thread",
    event: slack.tomReply,
  },
  "slack-reply-design": {
    label: "Maya replies in #design",
    event: slack.priyaReply,
  },
  "slack-react-tada": {
    label: "Tom reacts 🎉 in #eng",
    event: slack.tadaReaction,
  },
  "slack-react-eyes": {
    label: "Daniel reacts 👀 in #customers",
    event: slack.eyesReaction,
  },
  "slack-react-thumbs": {
    label: "Sarah reacts 👍 in #general",
    event: slack.thumbsReaction,
  },
  "slack-typing-maya": {
    label: "Maya typing in #general",
    event: slack.mayaTyping,
  },
  "slack-typing-daniel": {
    label: "Daniel typing in #eng",
    event: slack.danielTyping,
  },
  "slack-edit-eng": {
    label: "Daniel edits his #eng update",
    event: slack.editDeployed,
  },
  "slack-edit-design": {
    label: "Priya edits her #design post",
    event: slack.editDesign,
  },
  "github-merge": {
    label: `#${PULLS.invoiceV3.number} merges, todo completes`,
    event: {
      _tag: "Merge",
      pull: PULLS.invoiceV3.number,
      title: PULLS.invoiceV3.title,
    },
  },
  "calendar-invite": {
    label: "James sends a meeting invite",
    event: invite.partnerPrep,
  },
  "calendar-invite-rosa": {
    label: "Rosa's system design round",
    event: invite.systemDesign,
  },
  "agent-run": {
    label: "Agent fixes invoice sync (to review)",
    event: agent.webhookFix,
  },
  "agent-run-question": {
    label: "Agent asks a question (needs input)",
    event: agent.prorationQuestion,
  },
};

export const DEMO_DEFAULT_EMAILS: readonly DemoEvent[] = [
  email.investorMetrics,
  email.contractQuestion,
  email.partnerIntro,
  email.candidate,
  email.customerEscalation,
];

export const DEMO_SCENARIOS: Readonly<Record<string, DemoScenario>> = {
  "investor-follow-up": {
    label: "Investor follow-up",
    steps: [
      { event: email.investorMetrics },
      { event: slack.mayaTyping, pauseMs: 2500 },
      { event: slack.mayaInvestorPing, pauseMs: 3000 },
      { event: { ...slack.tomReply, to: "investor-ping" }, pauseMs: 4000 },
      {
        event: { ...slack.thumbsReaction, to: "investor-ping" },
        pauseMs: 3000,
      },
    ],
  },
  "customer-escalation": {
    label: "Customer escalation",
    steps: [
      { event: email.customerEscalation },
      { event: slack.sarahCustomers, pauseMs: 3000 },
      { event: slack.sarahDm, pauseMs: 3000 },
      { event: { ...slack.eyesReaction, to: "escalation" }, pauseMs: 2500 },
      { event: { ...slack.danielReply, to: "escalation" }, pauseMs: 3500 },
      { event: agent.webhookFix, pauseMs: 3000 },
    ],
  },
  "busy-monday": {
    label: "Busy Monday morning",
    steps: [
      { event: email.payout },
      { event: slack.designReview, pauseMs: 5000 },
      { event: email.contractQuestion, pauseMs: 6000 },
      { event: slack.northwindNote, pauseMs: 6000 },
      { event: email.partnerIntro, pauseMs: 6000 },
      { event: slack.danielShipped, pauseMs: 6000 },
    ],
  },
  hiring: {
    label: "Hiring",
    steps: [
      { event: email.candidate },
      { event: slack.danielTyping, pauseMs: 2500 },
      {
        event: {
          _tag: "Message",
          channel: channel.eng,
          author: member.daniel,
          text: "Rosa wants to do the system design round Tue or Wed afternoon. Who can pair with me?",
          key: "hiring",
        },
        pauseMs: 3000,
      },
      {
        event: {
          _tag: "Reply",
          channel: channel.eng,
          author: member.tom,
          text: "I can do Tuesday 2pm. I'll bring the system design prompt.",
          to: "hiring",
        },
        pauseMs: 4000,
      },
      {
        event: {
          _tag: "Reaction",
          channel: channel.eng,
          author: member.daniel,
          emoji: "raised_hands",
          to: "hiring",
        },
        pauseMs: 2500,
      },
      { event: invite.systemDesign, pauseMs: 3000 },
    ],
  },
  "ship-it": {
    label: "Ship it",
    steps: [
      { event: slack.danielShipped },
      { event: { ...slack.tadaReaction, to: "eng-update" }, pauseMs: 2500 },
      { event: { ...slack.editDeployed, to: "eng-update" }, pauseMs: 4000 },
      { event: email.payout, pauseMs: 4000 },
    ],
  },
};
