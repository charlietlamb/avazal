import { ExternalId } from "@avazal/schema/chat-ids";
import type { SheetItem } from "@/components/dev/todo-sheet-fixture";

export const OPEN_ITEMS: readonly SheetItem[] = [
  {
    title:
      "Send invoice on an existing sub upgrade should keep the charge on the same period",
    who: ["tanvir"],
    due: "2026-11-04",
    pri: "high",
    msg: "team",
  },
  {
    title:
      "Annual prepaid credits reset monthly when the linked Stripe price is monthly",
    who: ["tanvir", "owen"],
    due: "2026-11-03",
    pri: "high",
    msg: "billing",
    context:
      "Three customers on the Growth annual plan saw credits drop to 0 on Nov 1.",
  },
  {
    title: "Credit notes don't look right in the Slack UI",
    who: ["tanvir"],
    pri: "medium",
    msg: "billing",
  },
  {
    title: "When reissuing an invoice, should be able to change the due date",
    who: ["tanvir"],
    due: "2026-11-07",
    pri: "medium",
  },
  {
    title:
      "Look into why customer e4986aa9-1cd8-4a37-a694-cb24a027dfb6 has no invoice after the plan switch",
    who: ["charlie"],
    due: "2026-10-30",
    pri: "high",
    msg: "team",
  },
  {
    title: "Allow usage-based items to have a different billing interval",
    who: ["tanvir"],
    pri: "low",
    msg: "autumn-bluebell",
  },
  {
    title: [
      { _tag: "MemberMention", memberId: ExternalId.make("U0CHARLIE") },
      {
        _tag: "Text",
        text: " this looks a bit weird to me on the plan picker",
      },
    ],
    who: ["charlie"],
    due: "2026-11-12",
    pri: "low",
    msg: "team",
  },
  {
    title: "enable_plan param: immediately / on_period_end needs docs",
    who: ["tanvir"],
    pri: "low",
    msg: "autumn-speck",
  },
  {
    title: "Agent should say which plan it attached",
    who: ["charlie"],
    due: "2026-10-31",
    pri: "medium",
    msg: "team",
  },
  { title: "Add a recommended cache size for Edge", who: ["owen"], pri: "low" },
  {
    title: "Sorry another one with agent, it retries the same tool call",
    who: ["charlie"],
    due: "2026-11-10",
    msg: "team",
  },
  {
    title:
      "Look into why customer 65c033f8-4b1e-4d2a-9c3f-8a2b1e7d30ae has a stale balance",
    who: ["charlie"],
    due: "2026-11-12",
    pri: "low",
    msg: "team",
  },
  {
    title: "getCustomer and getEntity can be served from edge cache",
    who: ["owen"],
    pri: "medium",
  },
  {
    title: "Fix push hourly meters",
    who: ["tanvir"],
    due: "2026-11-07",
    context: "Hourly meters feed the invoice run.",
  },
  {
    title: "trigger.dev migration lock failure",
    who: ["tanvir"],
    pri: "high",
    msg: "errors",
  },
  {
    title: "SetupPayment saves the new card as the default payment method",
    who: ["tanvir"],
    pri: "medium",
    msg: "billing",
  },
  {
    title: "Can we ship a tool to swap customer IDs across orgs?",
    due: "2026-11-18",
    pri: "low",
    msg: "autumn-speck",
  },
  { title: "" },
];

export const DONE_ITEMS: readonly SheetItem[] = [
  {
    title: "Review and test PR #5732: previewAttach next cycle",
    who: ["tanvir"],
    due: "2026-10-28",
  },
  {
    title: "Investigate AI costs",
    who: ["charlie"],
    due: "2026-10-27",
    pri: "medium",
  },
  {
    title: "Provision SLG customers ahead of plan start date",
    who: ["tanvir"],
    pri: "low",
    msg: "autumn-bluebell",
  },
  {
    title: "Dashboard customer page 429s",
    who: ["charlie"],
    due: "2026-10-24",
    pri: "high",
    msg: "team",
  },
  {
    title: "Annual prepaid credits resetting monthly when the plan renews",
    who: ["tanvir"],
    msg: "billing",
  },
  {
    title: "Transferring a revert trial should restore the plan",
    who: ["charlie"],
    due: "2026-10-22",
    msg: "billing",
  },
  {
    title: "Send invoice on an existing sub upgrade shows the wrong total",
    who: ["tanvir"],
    msg: "team",
  },
  {
    title: "Agent confused because of trial on end response",
    who: ["charlie"],
    msg: "team",
  },
  { title: "Some delete issue for raybloom", who: ["tanvir"], msg: "team" },
  {
    title: "Hey Ayush, we've hit a billing edge case on the credits page",
    who: ["charlie"],
    due: "2026-10-20",
    msg: "autumn-speck",
  },
  { title: "Fix the webhook retry window", who: ["owen"], due: "2026-10-18" },
  { title: "Update the pricing table copy", who: ["ayush"] },
];

const BASE: SheetItem = {
  title: "When reissuing an invoice, should be able to change the due date",
  who: ["tanvir"],
  due: "2026-11-07",
  pri: "medium",
  msg: "billing",
};

export const MATRIX_ITEMS: readonly SheetItem[] = [
  BASE,
  { ...BASE, title: "" },
  {
    ...BASE,
    title:
      "Send invoice on an existing sub upgrade should keep the charge on the same period and not create a second invoice for the difference",
  },
  {
    ...BASE,
    title: [
      { _tag: "Text", text: "Look into why customer " },
      { _tag: "Text", text: "e4986aa9-1cd8-4a37-a694-cb24a027dfb6" },
      { _tag: "Text", text: " has no invoice" },
    ],
  },
  {
    ...BASE,
    title: [
      {
        _tag: "Link",
        url: "https://autumnpricing.slack.com/archives/C09T4A5B7KQ/p1730000000000100",
      },
    ],
  },
  { title: BASE.title },
  { ...BASE, who: ["tanvir", "owen", "charlie"] },
  { ...BASE, who: ["gone"] },
  { ...BASE, due: "2026-11-03" },
  { ...BASE, due: "2026-10-30" },
  { ...BASE, due: "2027-01-04" },
  { ...BASE, due: "2025-12-30" },
  { ...BASE, msg: "leadership" },
  { ...BASE, msg: ["billing", "team"] },
  { ...BASE, msg: "inc-2026-03-15-emergency-review" },
  { ...BASE, msg: "C0UNKNOWN" },
];

export const MATRIX_DONE: readonly SheetItem[] = [
  BASE,
  { ...BASE, due: "2026-10-30" },
];
