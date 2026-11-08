import { MAIL_SUBJECTS, MAIL_TEXT } from "@avazal/fixtures/mail-scenarios";
import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import {
  readyDraft,
  staleDraft,
} from "@/components/dev/mail/fixtures/mail-fixture-drafts";
import {
  CUSTOMERS_ID,
  INTROS_ID,
  INVESTORS_ID,
} from "@/components/dev/settings/label-fixtures";

const MAYA = "Maya Chen <maya@northbeam.vc>";
const DANIEL = "Daniel Ortiz <daniel@harborpm.com>";
const LENA = "Lena Fischer <lena@harborpm.com>";
const SAM = "Sam Patel <sam@avazal.com>";
const PRIYA = "Priya Raman <priya@foundry.co>";
const SARAH = "Sarah Kim <sarah@harborpm.com>";
const JORDAN = "Jordan Lee <jordan@lumenhealth.com>";

const slot = (start: string, label: string) => ({
  start: new Date(start),
  end: new Date(Date.parse(start) + 30 * 60_000),
  label,
});

const PRIYA_TIMES = {
  slots: [
    slot("2026-10-27T15:00:00Z", "Tue 27 Oct 3pm GMT / 11am EDT"),
    slot("2026-10-29T14:00:00Z", "Thu 29 Oct 2pm GMT / 10am EDT"),
  ],
  taken: [],
};

const MAYA_REPLY = MAIL_TEXT.mayaReply;

export const NEEDS_REPLY = [
  thread("mthr_maya", {
    from: MAYA,
    labels: [INVESTORS_ID],
    subject: MAIL_SUBJECTS.partnerMeeting,
    tab: "needs_reply",
    unread: true,
    draft: staleDraft(
      "maya",
      {
        body: MAYA_REPLY,
        editedBody: MAYA_REPLY.replace(
          "great to hear",
          "great to hear from you"
        ),
        to: [MAYA],
      },
      { messageId: "mmsg_maya_2", from: MAYA, at: at(19, 9, 58) }
    ),
    messages: [
      message("mmsg_maya_0", {
        from: OWNER,
        to: MAYA,
        sentAt: at(14, 16, 5),
        text: "Sharing the memo ahead of Friday. Happy to walk the partners through it.",
      }),
      message("mmsg_maya_1", {
        from: MAYA,
        to: OWNER,
        sentAt: at(19, 9, 41),
        text: "The partners loved the memo, could we get everyone together next week? Tue or Wed afternoon works.\n\nMaya",
      }),
      message("mmsg_maya_2", {
        from: MAYA,
        to: OWNER,
        sentAt: at(19, 9, 58),
        text: "Actually, Tuesday is out for the partners. Could you do Wednesday at 2 or Thursday morning instead?\n\nWe'd love to hear how the Harbor pilot is going.\n\nMaya",
      }),
    ],
  }),
  thread("mthr_daniel", {
    from: DANIEL,
    labels: [CUSTOMERS_ID],
    subject: MAIL_SUBJECTS.redlines,
    tab: "needs_reply",
    unread: true,
    draft: readyDraft("daniel", {
      body: "Hi Daniel, 6 months with a {{gap:1}} extension at our option works for us. Lena, happy for you to make that change in 7.2 and send the final over. Sam's confirmed the data stays in the EU throughout.",
      gaps: [
        {
          id: 1,
          label: "extension length",
          question: "How long can the extension option run?",
        },
      ],
      to: [DANIEL, SAM],
      cc: [LENA],
    }),
    messages: [
      message("mmsg_daniel_1", {
        from: OWNER,
        to: DANIEL,
        cc: `${LENA}, ${SAM}`,
        sentAt: at(9, 16, 20),
        text: "Sending over the pilot agreement for review. Shout if anything looks off.",
      }),
      message("mmsg_daniel_2", {
        from: DANIEL,
        to: OWNER,
        cc: `${LENA}, ${SAM}`,
        sentAt: at(10, 11, 5),
        text: "Thanks. Looping in Lena from legal, she'll have comments by Monday.",
      }),
      message("mmsg_daniel_3", {
        from: LENA,
        to: OWNER,
        cc: `${DANIEL}, ${SAM}`,
        sentAt: at(13, 15, 40),
        text: "First pass attached. Mostly small things, but 4.1 and 7.2 need a conversation.",
      }),
      message("mmsg_daniel_4", {
        from: SAM,
        to: LENA,
        cc: `${DANIEL}, ${OWNER}`,
        sentAt: at(14, 9, 12),
        text: "On 4.1: all tenant data stays in the EU region, happy to put that in writing.",
      }),
      message("mmsg_daniel_5", {
        from: OWNER,
        to: LENA,
        cc: `${DANIEL}, ${SAM}`,
        sentAt: at(14, 17, 30),
        text: "Agree with Sam. For 7.2, what retention period would work for you?",
      }),
      message("mmsg_daniel_6", {
        from: LENA,
        to: OWNER,
        cc: `${DANIEL}, ${SAM}`,
        sentAt: at(16, 10, 2),
        text: "4.1 accepted. Still need to discuss 7.2, would 6 months work?",
      }),
      message("mmsg_daniel_7", {
        from: DANIEL,
        to: `${OWNER}, ${SAM}`,
        cc: LENA,
        sentAt: at(19, 9, 12),
        text: "Legal is fine with everything except 7.2, the retention clause. If we can land on 6 months with an option to extend, I can sign this week.\n\nDaniel\n\nOn Thu, Oct 16, 2026 at 10:02 AM Lena Fischer wrote:\n> 4.1 accepted. Still need to discuss 7.2, would 6 months work?",
      }),
    ],
  }),
  thread("mthr_priya", {
    from: PRIYA,
    labels: [INTROS_ID, CUSTOMERS_ID],
    labelOverrides: [
      { labelId: CUSTOMERS_ID, mode: "always" },
      { labelId: INVESTORS_ID, mode: "never" },
    ],
    subject: MAIL_SUBJECTS.lumenIntro,
    tab: "needs_reply",
    unread: true,
    draft: readyDraft("priya", {
      body: `Thanks Priya!\n\nJordan, great to meet you. I'd love to hear more about the CRM project. Would ${PRIYA_TIMES.slots[0]?.label} or ${PRIYA_TIMES.slots[1]?.label} work for a first call? I can walk you through how {{gap:1}} moved their whole portfolio over in a week.`,
      gaps: [
        {
          id: 1,
          label: "customer",
          question: "Which customer story should Jordan hear about?",
        },
      ],
      times: PRIYA_TIMES,
      to: [JORDAN],
      cc: [PRIYA],
    }),
    messages: [
      message("mmsg_priya_1", {
        from: PRIYA,
        to: `${OWNER}, ${JORDAN}`,
        sentAt: at(19, 7, 58),
        text: "Charlie, meet Jordan. Their COO is replacing their CRM this quarter and I think Avazal is a great fit.\n\nJordan, Charlie is the founder of Avazal. I'll let you two take it from here.",
      }),
    ],
  }),
  thread("mthr_sarah", {
    from: SARAH,
    labels: [CUSTOMERS_ID],
    subject: MAIL_SUBJECTS.harborNotes,
    tab: "needs_reply",
    draft: readyDraft("sarah", {
      body: "Hi Sarah, yes. The import handles 8 years of tenant history, and we can run a test import this week so they see it before March.\n\nI'll send the export checklist today.",
      to: [SARAH],
    }),
    messages: [
      message("mmsg_sarah_1", {
        from: SARAH,
        to: OWNER,
        sentAt: at(17, 14, 30),
        text: "They need 8 years of tenant history before March. Can we confirm the import handles that volume?",
      }),
    ],
  }),
];
