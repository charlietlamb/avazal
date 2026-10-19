import {
  CUSTOMERS_ID,
  INTROS_ID,
  INVESTORS_ID,
} from "@/components/dev/label-fixtures";
import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail-fixture-builders";

const MAYA = "Maya Chen <maya@northbeam.vc>";
const DANIEL = "Daniel Ortiz <daniel@harborpm.com>";
const LENA = "Lena Fischer <lena@harborpm.com>";
const SAM = "Sam Patel <sam@avazal.com>";
const PRIYA = "Priya Raman <priya@foundry.co>";
const SARAH = "Sarah Kim <sarah@harborpm.com>";

export const NEEDS_REPLY = [
  thread("mthr_maya", {
    from: MAYA,
    labels: [INVESTORS_ID],
    subject: "Partner meeting next week?",
    tab: "needs_reply",
    unread: true,
    messages: [
      message("mmsg_maya_1", {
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
    subject: "Pilot contract redlines",
    tab: "needs_reply",
    unread: true,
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
    subject: "Intro: Avazal and Lumen Health",
    tab: "needs_reply",
    unread: true,
    messages: [
      message("mmsg_priya_1", {
        from: PRIYA,
        to: `${OWNER}, Jordan Lee <jordan@lumenhealth.com>`,
        sentAt: at(19, 7, 58),
        text: "Charlie, meet Jordan. Their COO is replacing their CRM this quarter and I think Avazal is a great fit.\n\nJordan, Charlie is the founder of Avazal. I'll let you two take it from here.",
      }),
    ],
  }),
  thread("mthr_sarah", {
    from: SARAH,
    labels: [CUSTOMERS_ID],
    subject: "Harbor PM call notes",
    tab: "needs_reply",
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
