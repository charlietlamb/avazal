import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import {
  type SheetItem,
  TODO_SHEET_ME,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";

const ME: Inline = { _tag: "MemberMention", memberId: TODO_SHEET_ME };

/* The fifteen cases on the "cell-values" board, top to bottom. */
export const CELL_CASES: readonly SheetItem[] = [
  {
    id: 101,
    title: [
      { _tag: "Text", text: "Sorry another one with agent " },
      ME,
      {
        _tag: "Text",
        text: " should say whether this guy can approve it or not?",
      },
    ],
    who: ["charlie"],
  },
  { id: 102, title: "", who: ["charlie"] },
  {
    id: 103,
    title: [
      {
        _tag: "Link",
        url: "https://autumnpricing.slack.com/archives/C0B1UM9FSH2/p1793701634938959",
      },
    ],
    who: ["tanvir"],
    msg: ["C0INCIDENTS"],
  },
  {
    id: 104,
    title: "Check customer 65c033f8a1b2c3d4e5f630ae reset date",
    who: ["tanvir"],
    msg: ["C0TEAM"],
  },
  {
    id: 105,
    title: [ME, { _tag: "Text", text: " ship this 🚀 before Friday" }],
    who: ["owen"],
    due: "2026-11-04",
    msg: ["C0READYMAG"],
  },
  {
    id: 106,
    title: "Contracts review",
    who: ["charlie", "tanvir", "owen"],
    due: "2026-11-09",
    pri: "high",
  },
  { id: 107, title: "Handover billing notes", who: ["gone"] },
  { id: 108, title: "Update pricing page" },
  {
    id: 109,
    title: "Invoice issue method",
    due: "2026-11-03",
    pri: "medium",
  },
  {
    id: 110,
    title: "Annual plan review",
    who: ["charlie"],
    due: "2027-01-04",
  },
  {
    id: 111,
    title: "Refund flow",
    who: ["charlie"],
    msg: ["C0BILLING", "C0TEAM", "C0INCIDENTS"],
  },
  {
    id: 112,
    title: "Escalation follow up",
    who: ["charlie"],
    msg: ["C0ESCALATE"],
  },
  { id: 113, title: "Old thread", who: ["charlie"], msg: [null] },
  {
    id: 114,
    title: "Quantity add ons",
    who: ["charlie"],
    context: "Not sure exactly what's happening here",
  },
  {
    id: 115,
    title: "Trial end date off by one day",
    who: ["charlie"],
    due: "2026-11-03",
    done: true,
  },
];
