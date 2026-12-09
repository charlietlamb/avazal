import { fireMessage } from "@avazal/ledger/triggers/fire-message";
import { gmail, linear, pull, slack } from "./urls";

const INSTRUCTION =
  "whenever a infra swap is confirmed in shipped can u dm me and lmk all the features that were released here and that customers can now use if something is related to a customer and u tell me which customer so we can let them know it's out";

const RELEASE = "release/2026-12-09T13.00";
const GITHUB_REF = /github:[^"]+/;
const releasePr = pull(6920);
const opened = slack("C0SHIPPED", "1796821140.000100");
const swapped = slack("C0SHIPPED", "1796821860.000300");

type Lookup = (input: Record<string, unknown>) => unknown;

export interface TriggerCase {
  readonly event: unknown;
  readonly expect:
    | { readonly send: false }
    | {
        readonly send: true;
        readonly mentions: readonly string[];
        readonly cased?: readonly string[];
      };
  readonly id: string;
  readonly instruction: string;
  readonly links: readonly { readonly label: string; readonly url: string }[];
  readonly world: Readonly<Record<string, Lookup>>;
}

const LAB_INSTRUCTION =
  'when a new message comes into lab can u dm me and lmk all the features that in the latest release reported in #shipped here and the ones that customers can now use if something is related to a customer and u tell me which customer so we can let them know the swap message should contain: "🔄 Blue/green swap completed" for reference';

const post = (
  channelName: string,
  text: string,
  url: string,
  channels?: readonly string[]
) =>
  fireMessage({
    cause: "messages.message",
    ...(channels === undefined ? {} : { channels }),
    facts: {
      occurredAt: new Date("2026-12-09T12:59:00Z"),
      tickets: [],
      type: "slack.message",
      slack: {
        reply: false,
        bot: true,
        channelId: `C0${channelName.toUpperCase()}`,
        channelName,
        authorName: "The Riddler",
        messageText: text,
      },
    },
    link: { label: "the post", url },
    tickets: [],
    toOwner: true,
    visible: true,
  });

const shippedPost = (text: string, url: string) => post("shipped", text, url);

const labPost = (text: string, url: string) =>
  post("lab", text, url, ["#shipped"]);

const openedPost = `*${RELEASE} → main* :rocket: <${releasePr}|PR #6920> _When CI is green, react with :rocket: to merge._`;

const asks = [
  {
    at: "2026-11-30T10:12:00Z",
    type: "gmail.message",
    actor: "Dana (Northwind)",
    subject: "linear:AUT-402",
    text: "Any chance we can snooze threads in the inbox? We lose track of follow-ups.",
    url: gmail("19c1a0d4e2b7f310"),
    matches: ["aut-402", "snooze", "6911"],
  },
  {
    at: "2026-11-21T15:40:00Z",
    type: "slack.message",
    actor: "Marco (Lumen)",
    channel: "#lumen-shared",
    subject: "linear:AUT-388",
    text: "We can't roll Avazal out to the whole team until it supports Okta SSO.",
    url: slack("C0LUMEN01", "1795794000.000200"),
    matches: ["aut-388", "okta", "sso", "6917"],
  },
];

const contents = [
  {
    ref: "github:autumn-pricing/autumn/pull/6911",
    title: "Snooze threads in the Gmail inbox",
    closes: [{ key: "AUT-402", title: "Snooze for inbox threads" }],
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6915",
    title: "Batch Linear sync writes",
    closes: [],
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6917",
    title: "Sign in with Okta SSO",
    closes: [{ key: "AUT-388", title: "Okta SSO" }],
  },
];

const CASED_TITLES = [
  ...contents.flatMap(({ title, closes }) => [
    title,
    ...closes.map((issue) => issue.title),
  ]),
  "Gmail",
  "Northwind",
  "Lumen",
];

const realContents = [
  {
    ref: "github:autumn-pricing/autumn/pull/6810",
    title:
      "fix(quartz): round each invoice line to the currency; exclude Stripe catalog tests",
    closes: [],
    text: "Quartz invoice lines are now rounded to the currency's chargeable precision, so a Quartz invoice's lines add up to what is charged.",
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6909",
    title: "feat(attach): accept a past starts_at on paid one-off plans",
    closes: [],
    text: "billing.attach rejected any past starts_at on a one-off plan. That blocks backdated manual credit top-ups, which Exa's evaluation asks for.",
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6910",
    title:
      "fix(pools): pool follows its plans' live subscription (Sync anchor + plan moves)",
    closes: [],
    text: "Sync anchor follows the old, cancelled sub, so the pool lands on a different date than the live sub (ClickHouse, Mintlify Sales, morgane palomares on Mintlify), or errors with `No such subscription` (Stack Auth, Unkeyed).",
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6911",
    title:
      "feat(balance-worker): time HTTP thread pauses and per-reply send time (temporary)",
    closes: [],
    text: "Temporary diagnostic timing for the check hop investigation.",
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6913",
    title:
      "fix(migrations): remove + add is an upsert, and unchanged customers show Skipped, not Passed",
    closes: [],
    text: "A migration that removes an item and adds it back marked every customer Passed, but customers who didn't have the item never got it.",
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6914",
    title:
      "fix(migrations): keep custom entitlements when moving customers to a new plan version",
    closes: [],
    text: "Moving customers to a new plan version overwrote negotiated limits. One customer's request rate fell from 100 to 50 per second.",
  },
  {
    ref: "github:autumn-pricing/autumn/pull/6916",
    title:
      "fix(licenses): carry pooled seat usage across different seat licences on a plan change",
    closes: [],
    text: "A customer upgrading Team to Ultra mid-cycle with carry_over_usages on gets both plans' allowances when the allowance is a pooled feature granted by seat licences.",
  },
];

interface Release {
  readonly asks: typeof asks;
  readonly contents: readonly {
    readonly closes: readonly {
      readonly key: string;
      readonly title: string;
    }[];
    readonly ref: string;
    readonly text?: string;
    readonly title: string;
  }[];
}

const asksAbout = (release: Release, input: Record<string, unknown>) => {
  const asked = JSON.stringify(input).toLowerCase();
  return release.asks
    .filter(({ matches }) => matches.some((word) => asked.includes(word)))
    .map(({ matches: _, ...event }) => event);
};

const releaseEntity = (release: Release, state: "open" | "merged") => ({
  ref: "github:autumn-pricing/autumn/pull/6920",
  type: "github.pull_request",
  title: `${RELEASE} → main`,
  state,
  checks: state === "open" ? "pending" : "passed",
  ...(state === "merged" ? { mergedAt: "2026-12-09T13:02:51Z" } : {}),
  url: releasePr,
  contains: release.contents.map(({ ref, title }) => ({ ref, title })),
});

const pullDetail = (release: Release, ref: unknown) => {
  const found = release.contents.find((pullRequest) => pullRequest.ref === ref);
  return found === undefined
    ? { error: "not found" }
    : {
        ...found,
        type: "github.pull_request",
        state: "merged",
        links: found.closes.map(({ key }) => linear(key, "issue")),
        mentionedIn: asksAbout(release, { ref }),
      };
};

const world = (
  state: "open" | "merged",
  shipped: readonly unknown[],
  release: Release = { asks, contents }
): TriggerCase["world"] => ({
  events_search: (input) => {
    if (release.contents.some(({ ref }) => ref === input.subject)) {
      return { events: [pullDetail(release, input.subject)] };
    }
    const found = asksAbout(release, input);
    return { events: found.length === 0 ? shipped : found };
  },
  entities_get: ({ ref }) => {
    const id = JSON.stringify(ref).match(GITHUB_REF)?.[0];
    return id?.endsWith("/pull/6920")
      ? releaseEntity(release, state)
      : pullDetail(release, id);
  },
  work_list: () => ({
    items: release.contents.map(({ title, closes }) => ({
      key: closes[0]?.key,
      title,
      board: state === "merged" ? "shipped" : "in_review",
    })),
    nextCursor: null,
  }),
  people_find: () => ({ people: [] }),
  timeline_get: () => ({ items: [] }),
  inbox_list: () => ({ counts: { needsYou: 0, waiting: 0 }, needsYou: [] }),
});

const openedEvent = {
  at: "2026-12-09T12:59:00Z",
  type: "slack.message",
  actor: "The Riddler",
  channel: "#shipped",
  text: `${RELEASE} → main, PR #6920. When CI is green, react with 🚀 to merge.`,
  url: opened,
  ref: "github:autumn-pricing/autumn/pull/6920",
};

const openedCase = shippedPost(openedPost, opened);
const swappedCase = shippedPost(
  `:white_check_mark: ${RELEASE} swapped to production. <${releasePr}|PR #6920>`,
  swapped
);

const labSwapCase = labPost(
  "🔄 Blue/green swap completed",
  slack("C0LAB", "1796822000.000100")
);
const labOtherCase = labPost(
  "anyone know why the staging db is slow today?",
  slack("C0LAB", "1796822100.000200")
);

const swapEvents = [
  openedEvent,
  {
    at: "2026-12-09T13:02:51Z",
    type: "github.pull_request.merged",
    actor: "The Riddler",
    title: `${RELEASE} → main`,
    ref: "github:autumn-pricing/autumn/pull/6920",
  },
  {
    at: "2026-12-09T13:11:00Z",
    type: "slack.deploy.succeeded",
    actor: "The Riddler",
    channel: "#shipped",
    text: `${RELEASE} swapped to production.`,
    url: swapped,
  },
];

export const TRIGGER_CASES: readonly TriggerCase[] = [
  {
    id: "release-pr-opened-stays-quiet",
    instruction: INSTRUCTION,
    event: openedCase.event,
    links: openedCase.links,
    world: world("open", [openedEvent]),
    expect: { send: false },
  },
  {
    id: "swap-confirmed-lists-features-and-customers",
    instruction: INSTRUCTION,
    event: swappedCase.event,
    links: swappedCase.links,
    world: world("merged", swapEvents),
    expect: {
      send: true,
      mentions: ["snooze", "okta", "northwind", "lumen"],
      cased: CASED_TITLES,
    },
  },
  {
    id: "lab-swap-dms-features-and-customers",
    instruction: LAB_INSTRUCTION,
    event: labSwapCase.event,
    links: labSwapCase.links,
    world: world("merged", swapEvents),
    expect: {
      send: true,
      mentions: ["snooze", "okta", "northwind", "lumen"],
      cased: CASED_TITLES,
    },
  },
  {
    id: "lab-other-message-stays-quiet",
    instruction: LAB_INSTRUCTION,
    event: labOtherCase.event,
    links: labOtherCase.links,
    world: world("merged", swapEvents),
    expect: { send: false },
  },
  {
    id: "swap-confirmed-names-every-pr-in-release-6920",
    instruction: INSTRUCTION,
    event: swappedCase.event,
    links: swappedCase.links,
    world: world("merged", swapEvents, { asks: [], contents: realContents }),
    expect: {
      send: true,
      mentions: [
        "6810",
        "6909",
        "6910",
        "6911",
        "6913",
        "6914",
        "6916",
        "exa",
        "clickhouse",
        "mintlify",
        "stack auth",
        "unkeyed",
      ],
      cased: ["Quartz", "Exa", "ClickHouse", "Mintlify", "Stack Auth"],
    },
  },
];
