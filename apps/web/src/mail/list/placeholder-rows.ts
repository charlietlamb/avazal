import type { ThreadRow } from "@avazal/schema/mail/ai";
import {
  MailAccountWireId,
  MailThreadWireId,
} from "@avazal/schema/mail/wire-ids";

const SAMPLES = [
  [
    "Alex Morgan",
    "Quarterly planning notes",
    "Here are the notes from today, plus",
  ],
  [
    "Sam Lee",
    "Re: Contract review",
    "Thanks, I'll take a look at the redlines",
  ],
  [
    "Jordan Patel",
    "Invoice for September services",
    "Please find attached the invoice for",
  ],
  ["Riley Chen", "Lunch next week?", "Are you around on Tuesday or Wed"],
  [
    "Casey Kim",
    "Your weekly product digest",
    "Five things that shipped this week and",
  ],
  [
    "Morgan Diaz",
    "Re: Launch timeline",
    "Works for me. Let's lock the date in",
  ],
] as const;

const EPOCH = new Date(0);

export const PLACEHOLDER_ROWS: readonly ThreadRow[] = SAMPLES.map(
  ([from, subject, snippet], index) => ({
    id: MailThreadWireId.make(`placeholder-${index}`),
    accountId: MailAccountWireId.make("placeholder"),
    subject,
    snippet,
    from,
    fromEmail: "placeholder@avazal.test",
    unread: false,
    lastMessageAt: EPOCH,
    messageCount: 1,
    tab: "needs_reply",
    labels: [],
  })
);

export const PLACEHOLDER_THREAD: ThreadRow = {
  id: MailThreadWireId.make("placeholder-thread"),
  accountId: MailAccountWireId.make("placeholder"),
  subject: "Loading this conversation",
  snippet: "Here are the notes from today, plus a few follow ups",
  from: "Alex Morgan",
  fromEmail: "placeholder@avazal.test",
  unread: false,
  lastMessageAt: EPOCH,
  messageCount: 2,
  tab: "needs_reply",
};
