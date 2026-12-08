import type { ReplyCase } from "./types";
import { gmail, linear, pull, slack } from "./urls";

const priyaDecision = slack("C0PRICING", "1765180412.004100");
const webhookThread = slack("C0ENG0001", "1765171200.002300");
const lumenEmail = gmail("19b3f0c2a77d1e04");
const northwindEmail = gmail("19b3ee91c0a5b312");
const stripeIssue = linear("AUT-231", "migrate-billing-to-stripe-v2");
const pricingIssue = linear("AUT-310", "ship-new-pricing-page");
const pricingPr = pull(826);

export const REPLY_CASES_A: readonly ReplyCase[] = [
  {
    id: "what-needs-me-today",
    question: "what needs me today?",
    requiredLinks: [priyaDecision, lumenEmail, pull(812)],
    calls: [
      {
        name: "inbox_list",
        input: {},
        result: {
          counts: { needsYou: 3, waiting: 1 },
          needsYou: [
            {
              ask: "ask_0000000000000000000000a1b2",
              shownAs: "decide",
              title: "Do we ship usage-based overages in the Growth plan?",
              asker: { name: "Priya" },
              place: { source: "slack", name: "#pricing" },
              openUrl: priyaDecision,
              lastAskedAt: "2026-12-08T08:12:00Z",
            },
            {
              ask: "ask_0000000000000000000000c3d4",
              shownAs: "reply",
              title: "Re: invoice totals differ from the dashboard",
              asker: { name: "Dana (Lumen)" },
              place: { source: "gmail", name: "Inbox" },
              openUrl: lumenEmail,
              lastAskedAt: "2026-12-07T16:40:00Z",
            },
            {
              ask: "ask_0000000000000000000000e5f6",
              shownAs: "tell",
              title: "Review requested: meter aggregation for seats",
              asker: { name: "Mina" },
              place: { source: "github", name: "autumn-pricing/autumn" },
              openUrl: pull(812),
              lastAskedAt: "2026-12-07T11:05:00Z",
            },
          ],
          waiting: [
            {
              title: "Backfill plan for customer balances",
              place: { source: "slack", name: "#eng" },
              openUrl: webhookThread,
            },
          ],
        },
      },
    ],
  },
  {
    id: "what-did-ayush-ship",
    question: "what did Ayush ship this week?",
    requiredLinks: [
      pull(804),
      pull(809),
      linear("AUT-244", "idempotency-keys-on-usage-events"),
    ],
    calls: [
      {
        name: "work_list",
        input: { person: "Ayush", since: "2026-12-01" },
        result: {
          items: [
            {
              key: "AUT-244",
              title: "Idempotency keys on usage events",
              board: "shipped",
              url: linear("AUT-244", "idempotency-keys-on-usage-events"),
              kinds: ["linear", "github"],
              people: ["Ayush", "Mina"],
              lastAt: "2026-12-04T15:20:00Z",
              prs: [{ number: 804, url: pull(804), state: "merged" }],
            },
            {
              key: "PR #809",
              title: "Fix double-fired invoice.finalized webhooks",
              board: "shipped",
              url: pull(809),
              kinds: ["github", "slack"],
              people: ["Ayush"],
              lastAt: "2026-12-05T10:02:00Z",
            },
            {
              key: "AUT-251",
              title: "Credit grants API",
              board: "in_review",
              url: linear("AUT-251", "credit-grants-api"),
              kinds: ["linear", "github"],
              people: ["Ayush", "Jo"],
              lastAt: "2026-12-07T17:45:00Z",
            },
          ],
        },
      },
    ],
  },
  {
    id: "stripe-migration-status",
    question: "status of the Stripe migration?",
    requiredLinks: [stripeIssue, pull(798)],
    calls: [
      {
        name: "work_get",
        input: { ref: "AUT-231" },
        result: {
          key: "AUT-231",
          title: "Migrate billing to Stripe v2",
          board: "in_progress",
          url: stripeIssue,
          members: [
            {
              subject: "github:pr:798",
              title: "Dual-write invoices to Stripe v2",
              state: "open",
              url: pull(798),
            },
            {
              subject: "github:pr:781",
              title: "Stripe v2 customer sync",
              state: "merged",
              url: pull(781),
            },
          ],
          events: [
            {
              at: "2026-12-02T09:00:00Z",
              type: "linear.issue.moved",
              text: "Moved to In Progress by Jo",
            },
            {
              at: "2026-12-05T14:10:00Z",
              type: "github.pr.review_requested",
              text: "Mina requested to review PR 798",
            },
            {
              at: "2026-12-07T09:30:00Z",
              type: "slack.message",
              actor: "Jo",
              text: "Dual-write is live for 10% of tenants, no mismatches yet. Waiting on Mina's review before 50%.",
              url: slack("C0ENG0001", "1765099800.001900"),
            },
          ],
        },
      },
    ],
  },
  {
    id: "customer-emails-owed",
    question: "any customer emails I owe a reply?",
    requiredLinks: [lumenEmail, northwindEmail],
    calls: [
      {
        name: "inbox_list",
        input: { source: "gmail" },
        result: {
          counts: { needsYou: 2, waiting: 0 },
          needsYou: [
            {
              shownAs: "reply",
              title: "Re: invoice totals differ from the dashboard",
              asker: { name: "Dana (Lumen)" },
              place: { source: "gmail", name: "Inbox" },
              openUrl: lumenEmail,
              lastAskedAt: "2026-12-07T16:40:00Z",
            },
            {
              shownAs: "reply",
              title: "Can we move to annual billing mid-cycle?",
              asker: { name: "Theo (Northwind)" },
              place: { source: "gmail", name: "Inbox" },
              openUrl: northwindEmail,
              lastAskedAt: "2026-12-05T13:15:00Z",
            },
          ],
          waiting: [],
        },
      },
    ],
  },
  {
    id: "pricing-page-blockers",
    question: "what's blocking the pricing page launch?",
    requiredLinks: [pricingIssue, pricingPr],
    calls: [
      {
        name: "work_list",
        input: { text: "pricing page" },
        result: {
          items: [
            {
              key: "AUT-310",
              title: "Ship new pricing page",
              board: "in_review",
              url: pricingIssue,
              people: ["Sam"],
              lastAt: "2026-12-07T18:00:00Z",
              members: [
                { title: "Pricing page v2", state: "open", url: pricingPr },
              ],
              latest:
                "Mina requested changes on PR 826: annual toggle shows monthly price for Scale plan.",
            },
            {
              key: "AUT-312",
              title: "Legal sign-off on pricing copy",
              board: "todo",
              url: linear("AUT-312", "legal-signoff-pricing-copy"),
              people: [],
              lastAt: "2026-12-03T10:00:00Z",
            },
          ],
        },
      },
    ],
  },
  {
    id: "who-reviewed-pr-812",
    question: "who reviewed PR #812?",
    requiredLinks: [pull(812)],
    calls: [
      {
        name: "work_get",
        input: { ref: "github:pr:812" },
        result: {
          key: "PR #812",
          title: "Meter aggregation for seats",
          board: "in_review",
          url: pull(812),
          events: [
            {
              at: "2026-12-04T10:00:00Z",
              type: "github.pr.opened",
              actor: "Ayush",
            },
            {
              at: "2026-12-05T09:12:00Z",
              type: "github.pr.review",
              actor: "Mina",
              text: "approved",
            },
            {
              at: "2026-12-06T16:40:00Z",
              type: "github.pr.review",
              actor: "Jo",
              text: "changes requested: rounding of partial seats",
            },
          ],
        },
      },
    ],
  },
];
