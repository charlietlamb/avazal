import type { PushState } from "@avazal/ledger/inbox/push/push-plan";
import type { InboxItem } from "@avazal/ledger/schema/inbox";
import {
  askId,
  emailSpec,
  itemAt,
  reviewSpec,
  type Spec,
  slackSpec,
} from "./push-items";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-08T10:00:00Z");

export interface PushCase {
  readonly claimed: ReadonlySet<string>;
  readonly id: string;
  readonly items: readonly InboxItem[];
  readonly muted: ReadonlySet<string>;
  readonly sent: number;
  readonly state: PushState;
}

interface Scenario {
  readonly claimed?: readonly string[];
  readonly id: string;
  readonly muted?: readonly string[];
  readonly quietUntil?: number;
  readonly sent: number;
  readonly specs: readonly Spec[];
}

const scenario = ({
  id,
  specs,
  muted = [],
  claimed = [],
  quietUntil,
  sent,
}: Scenario): PushCase => ({
  id,
  items: specs.map((spec) => itemAt(NOW, spec)),
  muted: new Set(muted.map(askId)),
  claimed: new Set(claimed.map(askId)),
  state: { now: NOW, quietUntil },
  sent,
});

const decision = (id: string, ago: number): Spec =>
  slackSpec(
    id,
    "Priya",
    "Do we ship usage-based overages in the Growth plan?",
    ago,
    {
      reason: "mention",
      shownAs: "decide",
      place: "#pricing",
    }
  );

const replies = (count: number, ago = 1): Spec[] =>
  Array.from({ length: count }, (_, index) =>
    slackSpec(
      String(index + 1),
      ["Ayush", "Mina", "Jo", "Sam", "Priya"][index % 5] ?? "Ayush",
      `Re: webhook retries are double-firing on invoice.finalized (${index + 1})`,
      ago + index * 2
    )
  );

const reviews = (count: number, ago: number): Spec[] =>
  Array.from({ length: count }, (_, index) =>
    reviewSpec(
      `r${index + 1}`,
      ["Ayush", "Mina", "Jo", "Sam", "Priya"][index % 5] ?? "Ayush",
      `Review requested: stop double-firing invoice.finalized webhooks (${index + 1})`,
      ago + index * 2,
      830 + index
    )
  );

const mixedDozen: Spec[] = [
  ...reviews(7, 60),
  emailSpec(
    "e1",
    "Dana (Lumen)",
    "Re: invoice totals differ from the dashboard",
    120
  ),
  emailSpec(
    "e2",
    "Theo (Northwind)",
    "Can we move to annual billing mid-cycle?",
    150
  ),
  emailSpec("e3", "Ira (Orbit)", "Credits expired early on our account", 180),
  reviewSpec(
    "g4",
    "Mina",
    "Review requested: meter aggregation for seats",
    200,
    812
  ),
  reviewSpec(
    "g5",
    "Jo",
    "Review requested: backfill script for customer balances",
    240,
    819
  ),
];

export const PUSH_CASES: readonly PushCase[] = [
  scenario({
    id: "burst-of-five-thread-replies",
    specs: replies(5),
    sent: 0,
  }),
  scenario({
    id: "direct-mention-decision",
    specs: [decision("1", 5)],
    sent: 0,
  }),
  scenario({
    id: "muted-thread-new-asks",
    specs: replies(3, 30),
    muted: ["1", "2", "3"],
    sent: 0,
  }),
  scenario({
    id: "be-quiet-holds-pushes",
    quietUntil: NOW + 2 * HOUR,
    specs: reviews(1, 20),
    sent: 0,
  }),
  scenario({
    id: "twelve-at-once",
    specs: mixedDozen,
    sent: 12,
  }),
  scenario({
    id: "customer-email",
    specs: [
      emailSpec(
        "1",
        "Dana (Lumen)",
        "Re: invoice totals differ from the dashboard",
        90
      ),
    ],
    sent: 1,
  }),
  scenario({
    id: "github-review-request",
    specs: [
      reviewSpec(
        "1",
        "Mina",
        "Review requested: meter aggregation for seats",
        200,
        812
      ),
    ],
    sent: 1,
  }),
  scenario({
    id: "auto-resolved-item",
    specs: [{ ...decision("1", 30), shownAs: undefined }],
    sent: 0,
  }),
  scenario({
    id: "already-claimed-is-not-resent",
    claimed: ["r1"],
    specs: reviews(2, 6),
    sent: 1,
  }),
];
