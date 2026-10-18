import {
  EDITING,
  INBOX,
  message,
  type ThreadData,
} from "@/mail/fixtures/build";
import {
  charlie,
  daniel,
  lena,
  marcus,
  maya,
  priya,
  sam,
  sarah,
} from "@/mail/fixtures/contacts";

const partnerMeeting: ThreadData = {
  id: "thr_partner_meeting",
  subject: "Partner meeting next week?",
  category: "investors",
  triage: "needs_reply",
  status: INBOX,
  participants: [maya, charlie],
  messages: [
    message({
      id: "msg_memo",
      threadId: "thr_partner_meeting",
      from: charlie,
      to: [maya],
      sentAt: "2025-10-14T16:20:00Z",
      snippet: "Sharing the memo ahead of Friday",
      body: [
        "Hi Maya, sharing the memo ahead of Friday. It covers the pilot numbers and how we're thinking about next year.",
      ],
    }),
    message({
      id: "msg_partners_loved",
      threadId: "thr_partner_meeting",
      from: maya,
      to: [charlie],
      sentAt: "2025-10-18T09:41:00Z",
      read: false,
      snippet:
        "The partners loved the memo, could we get everyone together next week? Tue or Wed afternoon",
      body: [
        "The partners loved the memo. Could we get everyone together next week? Tue or Wed afternoon would be ideal.",
      ],
    }),
    message({
      id: "msg_tuesday_out",
      threadId: "thr_partner_meeting",
      from: maya,
      to: [charlie],
      sentAt: "2025-10-18T09:58:00Z",
      read: false,
      snippet: "Actually, Tuesday is out for the partners",
      body: [
        "Actually, Tuesday is out, two of the partners are travelling. Wednesday or Thursday afternoon instead?",
      ],
    }),
  ],
  draft: {
    id: "drf_partner_meeting",
    threadId: "thr_partner_meeting",
    kind: "reply",
    to: [maya],
    cc: [],
    bcc: [],
    body: "Hi Maya, great to hear. Tuesday at 3pm or Wednesday at 2pm both work, and I'll bring Sam so we can go deep on the pipeline.",
    basedOn: "msg_partners_loved",
    status: EDITING,
  },
  revision: {
    body: "Hi Maya, no problem. Wednesday at 2pm or Thursday at 3pm both work, and I'll bring Sam so we can go deep on the pipeline.",
    basedOn: "msg_tuesday_out",
  },
};

const redlines: ThreadData = {
  id: "thr_pilot_redlines",
  subject: "Pilot contract redlines",
  category: "customers",
  triage: "needs_reply",
  status: INBOX,
  participants: [daniel, lena, sam, charlie],
  messages: [
    message({
      id: "msg_agreement",
      threadId: "thr_pilot_redlines",
      from: charlie,
      to: [daniel],
      cc: [sam],
      sentAt: "2025-10-09T15:05:00Z",
      snippet: "Sending over the pilot agreement for review",
      body: [
        "Hi Daniel, sending over the pilot agreement for review. Sam is copied for anything on the data side.",
      ],
      attachments: [
        {
          name: "Pilot agreement.pdf",
          kind: "pdf",
          bytes: 420_000,
          detail: "9 pages",
        },
      ],
    }),
    message({
      id: "msg_to_legal",
      threadId: "thr_pilot_redlines",
      from: daniel,
      to: [charlie],
      cc: [lena],
      sentAt: "2025-10-10T10:12:00Z",
      read: false,
      body: ["Thanks Charlie, passing this to Lena in legal now."],
    }),
    message({
      id: "msg_first_redlines",
      threadId: "thr_pilot_redlines",
      from: lena,
      to: [charlie, daniel],
      sentAt: "2025-10-11T14:30:00Z",
      read: false,
      body: [
        "A few comments on 4.1 and 7.2. Everything else looks fine to us.",
      ],
    }),
    message({
      id: "msg_eu_data",
      threadId: "thr_pilot_redlines",
      from: sam,
      to: [lena, daniel],
      cc: [charlie],
      sentAt: "2025-10-13T09:20:00Z",
      read: false,
      body: [
        "Confirming all pilot data stays in our EU region, including backups.",
      ],
    }),
    message({
      id: "msg_call_offer",
      threadId: "thr_pilot_redlines",
      from: charlie,
      to: [daniel, lena],
      cc: [sam],
      sentAt: "2025-10-14T17:45:00Z",
      body: ["Happy to get on a call Thursday to close out the open points."],
    }),
    message({
      id: "msg_four_one",
      threadId: "thr_pilot_redlines",
      from: lena,
      to: [charlie, daniel],
      cc: [sam],
      sentAt: "2025-10-16T11:02:00Z",
      read: false,
      snippet: "4.1 accepted. Still need to discuss 7.2, would 6 months work?",
      body: [
        "4.1 accepted. Still need to discuss 7.2, would 6 months work? Updated redlines attached.",
      ],
      attachments: [
        {
          name: "Redlines v2.docx",
          kind: "doc",
          bytes: 86_000,
          detail: "4 pages",
        },
      ],
    }),
    message({
      id: "msg_retention",
      threadId: "thr_pilot_redlines",
      from: daniel,
      to: [charlie, sam],
      cc: [lena],
      sentAt: "2025-10-18T09:12:00Z",
      read: false,
      snippet:
        "Legal is fine with everything except 7.2, the retention clause. If we can land on 6 months",
      body: [
        "Legal is fine with everything except 7.2, the retention clause. If we can land on 6 months with an option to extend, I can sign this week.",
      ],
      signature: "Daniel",
      quoted: [
        "On Oct 16, Lena Fischer wrote:",
        "4.1 accepted. Still need to discuss 7.2, would 6 months work? Updated redlines attached.",
      ],
    }),
  ],
  draft: {
    id: "drf_pilot_redlines",
    threadId: "thr_pilot_redlines",
    kind: "reply_all",
    to: [daniel, sam, lena],
    cc: [],
    bcc: [],
    body: "Hi Daniel, 6 months with a 6 month extension at our option works for us. Lena, happy for you to make that change in 7.2 and send the final over. Sam's confirmed the data stays in the EU throughout.",
    basedOn: "msg_retention",
    status: EDITING,
  },
};

const lumenIntro: ThreadData = {
  id: "thr_lumen_intro",
  subject: "Intro: Avazal and Lumen Health",
  category: "intros",
  triage: "needs_reply",
  status: INBOX,
  participants: [priya, marcus, charlie],
  messages: [
    message({
      id: "msg_lumen_intro",
      threadId: "thr_lumen_intro",
      from: priya,
      to: [charlie, marcus],
      sentAt: "2025-10-18T07:58:00Z",
      read: false,
      snippet: "Their COO is replacing their CRM this quarter",
      body: [
        "Charlie, meet Marcus, COO at Lumen Health. They're replacing their CRM this quarter and I think you two should talk. Forwarding his note below. I'll let you take it from here.",
      ],
      forwarded: {
        from: marcus,
        sentAt: "2025-10-16T16:40:00Z",
        body: [
          "We need eight years of patient correspondence migrated before March. Attached our requirements and the current vendor export.",
        ],
      },
      attachments: [
        {
          name: "CRM requirements.pdf",
          kind: "pdf",
          bytes: 1_200_000,
          detail: "14 pages",
        },
        {
          name: "vendor-export.csv",
          kind: "csv",
          bytes: 48_000_000,
          detail: "212k rows",
        },
      ],
    }),
  ],
  draft: {
    id: "drf_lumen_intro",
    threadId: "thr_lumen_intro",
    kind: "reply",
    to: [marcus],
    cc: [],
    bcc: [priya],
    bccNote: "Moved from To, as with your other intros",
    body: "Thanks Priya (to bcc). Marcus, great to meet you. Eight years before March is very doable. Could we do 30 minutes Thursday to walk through the export?",
    basedOn: "msg_lumen_intro",
    status: EDITING,
  },
};

const harborNotes: ThreadData = {
  id: "thr_harbor_notes",
  subject: "Harbor PM call notes",
  category: "customers",
  triage: "needs_reply",
  status: INBOX,
  participants: [sarah, charlie],
  messages: [
    message({
      id: "msg_harbor_notes",
      threadId: "thr_harbor_notes",
      from: sarah,
      to: [charlie],
      sentAt: "2025-10-17T16:15:00Z",
      snippet: "They need 8 years of tenant history before March",
      body: [
        "Notes from today's call. They need 8 years of tenant history before March, and the export from their current system is in CSV only.",
        "Can you confirm we can scope that before their board meets on the 30th?",
      ],
      signature: "Sarah",
    }),
  ],
};

export const NEEDS_REPLY: readonly ThreadData[] = [
  partnerMeeting,
  redlines,
  lumenIntro,
  harborNotes,
];
