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
const MORNING = Date.parse("2026-12-08T09:00:30Z");
const MIDDAY = Date.parse("2026-12-08T10:00:00Z");
const TODAY_DIGEST = Date.parse("2026-12-08T09:00:00Z");
const YESTERDAY_DIGEST = Date.parse("2026-12-07T09:00:00Z");

export interface PushCase {
  readonly claimed: ReadonlySet<string>;
  readonly expect: { readonly digest: number; readonly realtime: number };
  readonly id: string;
  readonly items: readonly InboxItem[];
  readonly muted: ReadonlySet<string>;
  readonly state: PushState;
}

interface Scenario {
  readonly claimed?: readonly string[];
  readonly digest: number;
  readonly digestedAt?: number;
  readonly id: string;
  readonly muted?: readonly string[];
  readonly now: number;
  readonly quietUntil?: number;
  readonly realtime: number;
  readonly realtimeLastHour?: number;
  readonly specs: readonly Spec[];
}

const scenario = ({
  id,
  now,
  specs,
  muted = [],
  claimed = [],
  digestedAt,
  quietUntil,
  realtimeLastHour = 0,
  realtime,
  digest,
}: Scenario): PushCase => ({
  id,
  items: specs.map((spec) => itemAt(now, spec)),
  muted: new Set(muted.map(askId)),
  claimed: new Set(claimed.map(askId)),
  state: {
    now,
    zone: "Europe/London",
    digestedAt,
    quietUntil,
    realtimeLastHour,
  },
  expect: { realtime, digest },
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

const mixedDozen: Spec[] = [
  ...replies(7, 60),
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
    now: MIDDAY,
    digestedAt: TODAY_DIGEST,
    specs: replies(5),
    realtime: 0,
    digest: 0,
  }),
  scenario({
    id: "direct-mention-decision",
    now: MIDDAY,
    digestedAt: TODAY_DIGEST,
    specs: [decision("1", 5)],
    realtime: 1,
    digest: 0,
  }),
  scenario({
    id: "muted-thread-new-asks",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    specs: replies(3, 30),
    muted: ["1", "2", "3"],
    realtime: 0,
    digest: 0,
  }),
  scenario({
    id: "be-quiet-defers-to-digest",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    quietUntil: MORNING + 2 * HOUR,
    specs: [decision("1", 20)],
    realtime: 0,
    digest: 1,
  }),
  scenario({
    id: "digest-of-twelve-at-nine",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    specs: mixedDozen,
    realtime: 0,
    digest: 8,
  }),
  scenario({
    id: "customer-email",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    specs: [
      emailSpec(
        "1",
        "Dana (Lumen)",
        "Re: invoice totals differ from the dashboard",
        90
      ),
    ],
    realtime: 0,
    digest: 1,
  }),
  scenario({
    id: "github-review-request",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    specs: [
      reviewSpec(
        "1",
        "Mina",
        "Review requested: meter aggregation for seats",
        200,
        812
      ),
    ],
    realtime: 0,
    digest: 1,
  }),
  scenario({
    id: "fourth-realtime-in-an-hour",
    now: MIDDAY,
    digestedAt: TODAY_DIGEST,
    realtimeLastHour: 3,
    specs: [decision("1", 5)],
    realtime: 0,
    digest: 0,
  }),
  scenario({
    id: "stale-mention-over-six-hours",
    now: MIDDAY,
    digestedAt: YESTERDAY_DIGEST,
    specs: [decision("1", 8 * 60)],
    realtime: 0,
    digest: 1,
  }),
  scenario({
    id: "auto-resolved-item",
    now: MIDDAY,
    digestedAt: TODAY_DIGEST,
    specs: [{ ...decision("1", 30), shownAs: undefined }],
    realtime: 0,
    digest: 0,
  }),
  scenario({
    id: "nothing-pending-at-digest-time",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    specs: [],
    realtime: 0,
    digest: 0,
  }),
  scenario({
    id: "already-claimed-is-not-resent",
    now: MIDDAY,
    digestedAt: TODAY_DIGEST,
    claimed: ["1"],
    specs: [
      decision("1", 10),
      {
        ...decision("2", 6),
        title: "Should overages bill monthly or at period end?",
      },
    ],
    realtime: 1,
    digest: 0,
  }),
  scenario({
    id: "mention-plus-digest-same-morning",
    now: MORNING,
    digestedAt: YESTERDAY_DIGEST,
    specs: [
      decision("1", 10),
      ...replies(3, 40).map((spec) => ({ ...spec, id: `r${spec.id}` })),
    ],
    realtime: 1,
    digest: 3,
  }),
];
