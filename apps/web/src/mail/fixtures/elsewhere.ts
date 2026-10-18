import type { Draft } from "@avazal/schema/mail";
import { EDITING, message, type ThreadData } from "@/mail/fixtures/build";
import { ana, charlie, daniel, sam } from "@/mail/fixtures/contacts";

const boardDeck: ThreadData = {
  id: "thr_board_deck",
  subject: "Board deck feedback",
  category: "investors",
  triage: "needs_reply",
  status: { _tag: "reminder", at: "2025-10-20T09:00:00Z" },
  participants: [ana, charlie],
  messages: [
    message({
      id: "msg_board_deck",
      threadId: "thr_board_deck",
      from: ana,
      to: [charlie],
      sentAt: "2025-10-16T18:00:00Z",
      body: [
        "Left comments on slides 4 and 9. The pipeline slide could lead with the pilot conversion.",
      ],
    }),
  ],
};

const renewal: ThreadData = {
  id: "thr_renewal_terms",
  subject: "Renewal terms for next year",
  category: "customers",
  triage: "needs_reply",
  status: { _tag: "reminder", at: "2025-10-21T09:00:00Z" },
  participants: [daniel, charlie],
  messages: [
    message({
      id: "msg_renewal_terms",
      threadId: "thr_renewal_terms",
      from: daniel,
      to: [charlie],
      sentAt: "2025-10-15T12:30:00Z",
      body: [
        "Once the pilot is signed, can we talk renewal terms for next year? Finance wants a number by November.",
      ],
    }),
  ],
};

const offsite: ThreadData = {
  id: "thr_offsite",
  subject: "Offsite venue options",
  triage: "update",
  status: { _tag: "done", at: "2025-10-17T10:00:00Z" },
  participants: [sam, charlie],
  messages: [
    message({
      id: "msg_offsite",
      threadId: "thr_offsite",
      from: sam,
      to: [charlie],
      sentAt: "2025-10-16T09:15:00Z",
      body: ["Two options for the offsite, both within an hour of the office."],
    }),
  ],
};

export const ELSEWHERE: readonly ThreadData[] = [boardDeck, renewal, offsite];

export const COMPOSE: readonly (typeof Draft.Encoded)[] = [
  {
    id: "drf_northwind_call",
    threadId: "thr_northwind_call",
    kind: "new",
    to: [sam],
    cc: [],
    bcc: [],
    subject: "Northwind partner call",
    body: "Hey Sam, the Northwind partners want to meet Wednesday or Thursday afternoon. They have questions on the data pipeline, mainly retention and where data lives.\n\nCan you make either",
    basedOn: null,
    status: EDITING,
  },
  {
    id: "drf_hiring_plan",
    threadId: "thr_hiring_plan",
    kind: "new",
    to: [ana],
    cc: [],
    bcc: [],
    subject: "Hiring plan for Q1",
    body: "Hi Ana, sharing where we've landed on Q1 hiring before the board meeting.",
    basedOn: null,
    status: EDITING,
  },
];
