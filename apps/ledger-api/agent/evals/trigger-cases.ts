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
    | { readonly send: true; readonly mentions: readonly string[] };
  readonly id: string;
  readonly instruction: string;
  readonly links: readonly { readonly label: string; readonly url: string }[];
  readonly world: Readonly<Record<string, Lookup>>;
}

const shippedPost = (text: string, url: string) =>
  fireMessage({
    cause: "messages.message",
    facts: {
      occurredAt: new Date("2026-12-09T12:59:00Z"),
      tickets: [],
      type: "slack.message",
      slack: {
        reply: false,
        bot: true,
        channelId: "C0SHIPPED",
        channelName: "shipped",
        authorName: "The Riddler",
        messageText: text,
      },
    },
    link: { label: "the post", url },
    tickets: [],
    toOwner: true,
    visible: true,
  });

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

const asksAbout = (input: Record<string, unknown>) => {
  const asked = JSON.stringify(input).toLowerCase();
  return asks
    .filter(({ matches }) => matches.some((word) => asked.includes(word)))
    .map(({ matches: _, ...event }) => event);
};

const releaseEntity = (state: "open" | "merged") => ({
  ref: "github:autumn-pricing/autumn/pull/6920",
  type: "github.pull_request",
  title: `${RELEASE} → main`,
  state,
  checks: state === "open" ? "pending" : "passed",
  ...(state === "merged" ? { mergedAt: "2026-12-09T13:02:51Z" } : {}),
  url: releasePr,
  contains: contents.map(({ ref, title }) => ({ ref, title })),
});

const pullDetail = (ref: unknown) => {
  const found = contents.find((pullRequest) => pullRequest.ref === ref);
  return found === undefined
    ? { error: "not found" }
    : {
        ...found,
        type: "github.pull_request",
        state: "merged",
        links: found.closes.map(({ key }) => linear(key, "issue")),
        mentionedIn: asksAbout({ ref }),
      };
};

const world = (
  state: "open" | "merged",
  shipped: readonly unknown[]
): TriggerCase["world"] => ({
  events_search: (input) => {
    const found = asksAbout(input);
    return { events: found.length === 0 ? shipped : found };
  },
  entities_get: ({ ref }) => {
    const id = JSON.stringify(ref).match(GITHUB_REF)?.[0];
    return id?.endsWith("/pull/6920") ? releaseEntity(state) : pullDetail(id);
  },
  work_list: () => ({
    items: contents.map(({ title, closes }) => ({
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
    world: world("merged", [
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
    ]),
    expect: {
      send: true,
      mentions: ["snooze", "okta", "northwind", "lumen"],
    },
  },
];
