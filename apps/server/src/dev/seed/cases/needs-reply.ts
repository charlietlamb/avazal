import {
  ana,
  daniel,
  lena,
  marcus,
  maya,
  priya,
  sam,
  sarah,
  TEST_OWNER,
} from "../people";
import type { SeedThread } from "../seed-case";

const partnerMeeting: SeedThread = {
  subject: "Partner meeting next week?",
  triage: "needs_reply",
  labels: ["Investors"],
  messages: [
    {
      from: TEST_OWNER,
      to: [maya],
      ago: "4 days",
      text: "Hi Maya, sharing the memo ahead of Friday. It covers the pilot numbers and how we're thinking about next year.",
    },
    {
      from: maya,
      to: [TEST_OWNER],
      ago: "3 hours",
      unread: true,
      text: "The partners loved the memo. Could we get everyone together next week? Tue or Wed afternoon would be ideal.",
    },
    {
      from: maya,
      to: [TEST_OWNER],
      ago: "160 minutes",
      unread: true,
      text: "Actually, Tuesday is out, two of the partners are travelling. Wednesday or Thursday afternoon instead?",
    },
  ],
  draft: {
    _tag: "Stale",
    body: "Hi Maya, great to hear. Tuesday at 3pm or Wednesday at 2pm both work, and I'll bring Sam so we can go deep on the pipeline.",
  },
};

const redlines: SeedThread = {
  subject: "Pilot contract redlines",
  triage: "needs_reply",
  labels: ["Customers"],
  messages: [
    {
      from: TEST_OWNER,
      to: [daniel],
      cc: [sam],
      ago: "9 days",
      text: "Hi Daniel, sending over the pilot agreement for review. Sam is copied for anything on the data side.",
    },
    {
      from: daniel,
      to: [TEST_OWNER],
      cc: [lena],
      ago: "8 days",
      text: "Thanks Charlie, passing this to Lena in legal now.",
    },
    {
      from: lena,
      to: [TEST_OWNER, daniel],
      ago: "7 days",
      text: "A few comments on 4.1 and 7.2. Everything else looks fine to us.",
    },
    {
      from: sam,
      to: [lena, daniel],
      cc: [TEST_OWNER],
      ago: "5 days",
      text: "Confirming all pilot data stays in our EU region, including backups.",
    },
    {
      from: TEST_OWNER,
      to: [daniel, lena],
      cc: [sam],
      ago: "4 days",
      text: "Happy to get on a call Thursday to close out the open points.",
    },
    {
      from: lena,
      to: [TEST_OWNER, daniel],
      cc: [sam],
      ago: "2 days",
      text: "4.1 accepted. Still need to discuss 7.2, would 6 months work? Updated redlines attached.",
    },
    {
      from: daniel,
      to: [TEST_OWNER, sam],
      cc: [lena],
      ago: "4 hours",
      unread: true,
      text: "Legal is fine with everything except 7.2, the retention clause. If we can land on 6 months with an option to extend, I can sign this week.\n\nDaniel\n\nOn Oct 16, Lena Fischer wrote:\n> 4.1 accepted. Still need to discuss 7.2, would 6 months work? Updated redlines attached.",
    },
  ],
  draft: {
    _tag: "Ready",
    body: "Hi Daniel, 6 months with a 6 month extension at our option works for us. Lena, happy for you to make that change in 7.2 and send the final over. Sam's confirmed the data stays in the EU throughout.",
  },
};

const harborNotes: SeedThread = {
  subject: "Harbor PM call notes",
  triage: "needs_reply",
  labels: ["Customers"],
  messages: [
    {
      from: sarah,
      to: [TEST_OWNER],
      ago: "1 day",
      text: "Notes from today's call. They need 8 years of tenant history before March, and the export from their current system is in CSV only.\n\nCan you confirm we can scope that before their board meets on the 30th?\n\nSarah",
    },
  ],
  draft: {
    _tag: "Ready",
    body: "Hi Sarah, yes, we can scope that before the 30th. CSV only is fine for the migration. I'll have a written scope over by {{gap:1}}, covering all {{gap:2}} of tenant history.",
    gaps: [
      {
        id: 1,
        label: "Scope date",
        question: "When will you send Sarah the written scope?",
      },
      {
        id: 2,
        label: "History length",
        question: "How many years of tenant history will the scope cover?",
      },
    ],
  },
};

const lumenIntro: SeedThread = {
  subject: "Intro: Avazal and Lumen Health",
  triage: "needs_reply",
  labels: ["Intros"],
  messages: [
    {
      from: priya,
      to: [TEST_OWNER, marcus],
      ago: "5 hours",
      unread: true,
      text: "Charlie, meet Marcus, COO at Lumen Health. They're replacing their CRM this quarter and I think you two should talk. Forwarding his note below. I'll let you take it from here.\n\n---------- Forwarded message ----------\nFrom: Marcus Webb <marcus@lumenhealth.com>\n\nWe need eight years of patient correspondence migrated before March. Attached our requirements and the current vendor export.",
    },
  ],
};

const renewal: SeedThread = {
  subject: "Renewal terms for next year",
  triage: "needs_reply",
  labels: ["Customers"],
  messages: [
    {
      from: daniel,
      to: [TEST_OWNER],
      ago: "3 days",
      text: "Once the pilot is signed, can we talk renewal terms for next year? Finance wants a number by November.",
    },
  ],
  draft: { _tag: "Failed", reason: "malformed_output" },
};

const boardDeck: SeedThread = {
  subject: "Board deck feedback",
  triage: "needs_reply",
  labels: ["Investors"],
  messages: [
    {
      from: ana,
      to: [TEST_OWNER],
      ago: "54 hours",
      text: "Left comments on slides 4 and 9. The pipeline slide could lead with the pilot conversion.",
    },
  ],
};

export const NEEDS_REPLY: readonly SeedThread[] = [
  partnerMeeting,
  redlines,
  harborNotes,
  lumenIntro,
  renewal,
  boardDeck,
];
