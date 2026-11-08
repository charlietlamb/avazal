import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { failedDraft } from "@/components/dev/mail/fixtures/mail-fixture-drafts";

const NINA = "Nina Okafor <nina@brightlease.com>";
const OMAR = "Omar Haddad <omar@keystoneliving.com>";

export const UNDRAFTED_THREAD_ID = "mthr_omar";

export const DRAFTING = [
  thread("mthr_nina", {
    from: NINA,
    subject: "Renewal pricing for 2027",
    tab: "needs_reply",
    draft: failedDraft("nina", NINA),
    messages: [
      message("mmsg_nina_1", {
        from: NINA,
        to: OWNER,
        sentAt: at(18, 11, 20),
        text: "Before we renew, could you send the 2027 pricing for 40 buildings? Finance wants it by Friday.",
      }),
    ],
  }),
  thread(UNDRAFTED_THREAD_ID, {
    from: OMAR,
    subject: "Can we move our onboarding?",
    tab: "needs_reply",
    unread: true,
    messages: [
      message("mmsg_omar_1", {
        from: OMAR,
        to: OWNER,
        sentAt: at(19, 8, 47),
        text: "Our ops lead is out next week. Could we push onboarding to the week of Nov 2?",
      }),
    ],
  }),
];
