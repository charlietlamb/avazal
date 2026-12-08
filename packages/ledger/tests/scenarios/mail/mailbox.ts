import type { FeedMessage } from "../../../src/sources/gmail/gmail-message";
import { isoAt } from "../harness/timeline";

export const OWNER = "charlie@avazal.dev";
export const BUG_SUBJECT = "Globex CSV export missing rows again";

type Expected = "ask" | "answered" | "quiet" | "filtered";

interface Mail {
  readonly body: string;
  readonly expected: Expected;
  readonly from: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly id: string;
  readonly labels?: readonly string[];
  readonly name?: string;
  readonly replyTo?: string;
  readonly subject: string;
  readonly to?: string;
}

const QUOTE = "\n\nOn Mon, 1 Dec 2026 at 09:12, Charlie Lamb wrote:\n> earlier";
const SIGNATURE = "\n\n--\nJo Park\nHead of Ops, Globex";

export const mailbox: readonly Mail[] = [
  {
    id: "m-newsletter",
    expected: "filtered",
    from: "news@producthunt.com",
    name: "Product Hunt Daily",
    subject: "Top launches today: can you guess #1?",
    body: "Here are today's top products. Unsubscribe any time.",
    labels: ["INBOX", "CATEGORY_PROMOTIONS"],
    headers: { "list-unsubscribe": "<https://ph.example/u>" },
  },
  {
    id: "m-github",
    expected: "filtered",
    from: "notifications@github.com",
    name: "Maya",
    subject: "Re: [avazal/core] Fix Globex CSV export paging (PR #1187)",
    body: "@charlietlamb could you review this? Reply to this email directly.",
    labels: ["INBOX", "CATEGORY_UPDATES", "IMPORTANT"],
    headers: { "list-id": "avazal/core <core.avazal.github.com>" },
  },
  {
    id: "m-receipt",
    expected: "filtered",
    from: "receipts@stripe.com",
    name: "Stripe",
    subject: "Your receipt from Vercel Inc. #2381-1120",
    body: "Amount paid $20.00. Questions? Contact support.",
    labels: ["INBOX", "IMPORTANT"],
    headers: { "feedback-id": "stripe:receipts", precedence: "bulk" },
  },
  {
    id: "m-ooo",
    expected: "filtered",
    from: "dana@initech.com",
    subject: "Automatic reply: order form",
    body: "I'm out of office until Monday. Can you email Bob instead?",
    labels: ["INBOX"],
    headers: { "auto-submitted": "auto-replied" },
  },
  {
    id: "m-bug",
    expected: "ask",
    from: "jo@globex.com",
    name: "Jo Park",
    subject: BUG_SUBJECT,
    body: `Hi Charlie, since yesterday our CSV export is dropping rows again. The 12k row file stops after the first page. Can you take a look?${SIGNATURE}${QUOTE}`,
    labels: ["INBOX", "IMPORTANT"],
  },
  {
    id: "m-decision",
    expected: "ask",
    from: "maya@avazal.dev",
    name: "Maya",
    subject: "Pricing launch: Friday or wait?",
    body: "Should we ship the pricing change on Friday or hold until the SOC 2 report lands? Let me know which you prefer.",
    labels: ["INBOX"],
  },
  {
    id: "m-thanks",
    expected: "quiet",
    from: "lee@hooli.com",
    name: "Lee",
    subject: "Calendar sync",
    body: "All good on our side now, thanks again for the quick turnaround!",
    labels: ["INBOX", "IMPORTANT"],
  },
  {
    id: "m-order",
    expected: "answered",
    from: "dana@initech.com",
    name: "Dana",
    subject: "Signed order form",
    body: "Could you send over the countersigned order form?",
    labels: ["INBOX"],
  },
  {
    id: "m-order-reply",
    expected: "quiet",
    from: OWNER,
    name: "Charlie Lamb",
    to: "dana@initech.com",
    replyTo: "m-order",
    subject: "Re: Signed order form",
    body: `Attached, signed and dated.${QUOTE}`,
    labels: ["SENT"],
  },
];

export const feedOf = (start: number) =>
  mailbox.map(
    (mail, index): FeedMessage => ({
      id: mail.id,
      gmailAddition: null,
      threadId: `t-${mail.replyTo ?? mail.id}`,
      rootId: mail.replyTo ?? mail.id,
      from: { email: mail.from, ...(mail.name ? { name: mail.name } : {}) },
      to: [{ email: mail.to ?? OWNER }],
      cc: [],
      subject: mail.subject,
      labels: mail.labels ?? ["INBOX"],
      sentAt: isoAt(start, { day: 13, hour: 9, minute: index * 5 }),
      body: mail.body,
      headers: mail.headers ?? {},
    })
  );
