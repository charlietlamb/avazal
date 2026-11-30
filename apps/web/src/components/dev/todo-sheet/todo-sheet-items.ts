import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import {
  type SheetItem,
  TODO_SHEET_ME,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";

const ME: Inline = { _tag: "MemberMention", memberId: TODO_SHEET_ME };
const said = (before: string, after: string): readonly Inline[] => [
  ...(before === "" ? [] : [{ _tag: "Text" as const, text: before }]),
  ME,
  { _tag: "Text", text: after },
];

const TEAM = "C0TEAM";

/* The ten rows every board draws, in Slack position order: kit.ts.txt ROWS. */
export const ROWS: readonly SheetItem[] = [
  {
    id: 1,
    title: "UI: Volume tiers for usage-based pricing",
    who: ["charlie"],
    due: "2026-11-09",
    pri: "high",
  },
  {
    id: 2,
    title: "When agent is creating an invoice, issue method should be clear",
    who: ["charlie"],
  },
  {
    id: 3,
    title: "Quantity add ons in stripe checkout?",
    who: ["charlie"],
    pri: "medium",
    msg: ["C0READYMAG"],
    context: "Not sure exactly what's happening here",
    comments: 2,
  },
  {
    id: 4,
    title: "Billing retry email copy",
    who: ["charlie"],
    msg: [TEAM],
    done: true,
  },
  {
    id: 5,
    title: "Contracts",
    who: ["charlie"],
    due: "2026-11-04",
    pri: "high",
  },
  {
    id: 6,
    title:
      "look into why customer 65c033f8a1b2c3d4e5f630ae has weird next reset dates",
    who: ["charlie"],
    due: "2026-11-03",
    msg: [TEAM],
    comments: 1,
  },
  {
    id: 7,
    title: said(
      "Sorry another one with agent ",
      " should say whether this guy can approve it or not?"
    ),
    who: ["charlie"],
    msg: [TEAM],
  },
  {
    id: 8,
    title: [
      {
        _tag: "Link",
        url: "https://autumnpricing.slack.com/archives/C0B1UM9FSH2/p1793701634938959",
      },
    ],
    who: ["charlie"],
    msg: ["C0INCIDENTS"],
  },
  {
    id: 9,
    title: "Trial end date off by one day",
    who: ["charlie"],
    msg: [TEAM],
    done: true,
  },
  {
    id: 10,
    title: said(
      "",
      " this looks a bit weird to me Agent tried to pass on end reset dates"
    ),
    who: ["charlie"],
    pri: "low",
    msg: [TEAM],
    comments: 3,
  },
];

const EXTRA = [
  "Refund flow for annual plans",
  "Check Stripe webhook retries",
  "Update the pricing page copy",
  "Agent approval limits",
  "Seat count on the invoice",
  "Usage alerts for enterprise",
  "Fix trial banner on mobile",
  "Reset dates in the admin view",
  "Tax IDs on checkout",
  "Contract renewal reminders",
  "Export invoices as CSV",
  "Plan change proration",
] as const;

const TEAMMATES = [
  ["owen", 6],
  ["charlie", 14],
  ["tanvir", 3],
  ["gone", 1],
] as const;

export const GROUPED: readonly SheetItem[] = [
  ...TEAMMATES.flatMap(([who, size], group) =>
    Array.from(
      { length: size },
      (_, index): SheetItem => ({
        id: 100 + group * 20 + index,
        title: EXTRA[(group * 5 + index) % EXTRA.length] ?? "",
        who: [who],
        ...(index % 3 === 0 ? { msg: [TEAM] } : {}),
        ...(index % 4 === 1 ? { pri: "high" as const } : {}),
      })
    )
  ),
  ...EXTRA.slice(0, 9).map(
    (title, index): SheetItem => ({ id: 200 + index, title })
  ),
];

/* Board 12: the open rows followed by twelve more, as r6.ts.txt `many` builds them. */
export const MANY: readonly SheetItem[] = [
  ...ROWS.filter((row) => row.done !== true),
  ...EXTRA.map(
    (title, index): SheetItem => ({
      id: 50 + index,
      title,
      who: ["charlie"],
      ...(index % 3 === 0 ? { msg: [TEAM] } : {}),
      ...(index % 4 === 1 ? { due: `2026-11-${10 + index}` } : {}),
      ...(index % 5 === 2 ? { pri: "low" as const } : {}),
    })
  ),
];
