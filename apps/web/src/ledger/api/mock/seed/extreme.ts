import type { Delivery } from "@/ledger/api/contract/source";
import { at } from "@/ledger/api/mock/clock";
import {
  buildEvent,
  type EventSpec,
} from "@/ledger/api/mock/seed/event-builder";
import { maya } from "@/ledger/api/mock/seed/people";
import type { MockStore } from "@/ledger/api/mock/store";

const UNBROKEN = "Supercalifragilisticexpialidocious".repeat(4);
const LONG_ID = `evt_${"57m4wplyarkqf3zhtbbqm27j4".repeat(3)}`;
const MIXED = "🚀🔥 发布流水线 مرحبا بالعالم 데이터 パイプライン 👩🏽‍💻";
const LONG_TITLE = `#1369 Show each event's chain in the Log and group the Log by chain ${UNBROKEN} ${MIXED}`;
const LONG_URL = `https://example.com/${"deeply/nested/path/".repeat(8)}?q=${"x".repeat(120)}`;
const BROKEN_IMAGE = "/missing-avatar.png";
const CHAIN_KEY = `ENG-${"9".repeat(12)}`;
const BULK_EVENTS = 30;
const HOSTILE =
  '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
const SLACK_HOSTILE = HOSTILE.replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const people = [
  {
    id: "per_unbroken" as const,
    name: `Wolfeschlegelsteinhausenbergerdorff${UNBROKEN}`,
    image: BROKEN_IMAGE,
  },
  { id: "per_mixed" as const, name: MIXED },
  { id: "per_blank" as const, name: "" },
];

const [unbroken, mixed, blank] = people;

const chain = {
  id: CHAIN_KEY,
  key: CHAIN_KEY,
  title: LONG_TITLE,
  state: "deploy_failed" as const,
};

const specs = (): EventSpec[] => [
  {
    id: "evt_xmerged",
    at: at(0, "10:54"),
    sourceId: "src_github",
    type: "github.pull_request.merged",
    actor: "github:bot:usehoplite[bot]",
    subject: "github:pr/avazal/avazal/1369",
    title: LONG_TITLE,
    url: LONG_URL,
    refs: [{ to: `ledger:${LONG_ID}`, rel: "about" }],
    chain,
    data: { actorImage: BROKEN_IMAGE, body: UNBROKEN.repeat(20) },
  },
  {
    id: "evt_xslack",
    at: at(0, "10:53"),
    sourceId: "src_slack",
    type: "slack.message.posted",
    person: unbroken,
    subject: "slack:T01/C99/1",
    title: "Message",
    text: `${UNBROKEN} ${MIXED} ${LONG_URL} ${SLACK_HOSTILE}`,
    refs: [{ to: `linear:${CHAIN_KEY}`, rel: "mentions" }],
    chain,
    data: { channel: `${MIXED}-${UNBROKEN}` },
  },
  {
    id: "evt_xlinear",
    at: at(0, "10:52"),
    sourceId: "src_linear",
    type: "linear.issue.moved",
    person: mixed,
    subject: `linear:${CHAIN_KEY}`,
    title: LONG_TITLE,
    data: {
      key: CHAIN_KEY,
      state: `Waiting on ${UNBROKEN}`,
      stateType: "started",
    },
  },
  {
    id: "evt_xvercel",
    at: at(0, "10:51"),
    sourceId: "src_vercel",
    type: "vercel.deployment.failed",
    subject: "vercel:dpl_x",
    title: "",
    data: { project: UNBROKEN, target: MIXED },
  },
  {
    id: "evt_xblank",
    at: at(1, "23:59"),
    sourceId: "src_support_desk",
    type: "webhook.unknown",
    person: blank,
    subject: "",
    title: "",
  },
  {
    id: "evt_xopened",
    at: at(0, "10:50"),
    sourceId: "src_github",
    type: "github.pull_request.opened",
    actor: `github:user:${UNBROKEN}`,
    subject: "github:pr/avazal/avazal/1369",
    title: `${HOSTILE} ${LONG_TITLE}`,
    url: LONG_URL,
    refs: [{ to: `linear:${CHAIN_KEY}`, rel: "fixes" }],
    chain,
    text: HOSTILE,
    data: {
      repo: `${UNBROKEN}/${UNBROKEN}`,
      number: 9_876_543_210,
      state: "open",
      draft: true,
      headRef: `${UNBROKEN}/${MIXED}`,
      base: UNBROKEN,
      changedFiles: 9_876_543_210,
      additions: 9_876_543_210,
      deletions: 9_876_543_210,
    },
  },
  {
    id: "evt_xwebhook",
    at: at(0, "10:49"),
    sourceId: "src_extreme",
    type: "deploy.finished",
    person: maya,
    subject: "service:api",
    title: `Deployed ${UNBROKEN}`,
    refs: [{ to: `linear:${CHAIN_KEY}`, rel: "about" }],
    chain,
  },
  {
    id: "evt_xold",
    at: at(400, "00:00"),
    sourceId: "src_github",
    type: "github.pull_request.opened",
    actor: "github:user:ghost",
    subject: "github:pr/x/1",
    title: MIXED,
    data: Object.fromEntries(
      Array.from({ length: 200 }, (_, index) => [`field_${index}`, UNBROKEN])
    ),
  },
  ...Array.from(
    { length: BULK_EVENTS },
    (_, index): EventSpec => ({
      id: `evt_xbulk${index}`,
      at: at(0, "09:00"),
      sourceId: "src_linear",
      type: "linear.issue.created",
      person: unbroken,
      subject: `linear:${CHAIN_KEY}`,
      title: `${index} ${UNBROKEN}`,
      chain,
    })
  ),
];

const delivery = (index: number): Delivery => ({
  id: `dlv_${UNBROKEN}${index}`,
  sourceId: "src_github",
  status: index % 2 ? "rejected" : "accepted",
  receivedAt: at(index, "12:00"),
  error: index % 2 ? `${UNBROKEN} ${MIXED}` : undefined,
  eventId: LONG_ID,
  state: index % 2 ? "failed" : "done",
  reason: index % 2 ? "mapping" : null,
  eventIds: [LONG_ID, LONG_ID],
});

export const withExtreme = (store: MockStore): MockStore => {
  const first = store.events.length + 1;
  const events = specs().map((spec, index) => buildEvent(spec, first + index));
  return {
    ...store,
    events: [...events, ...store.events].toSorted((a, b) =>
      b.occurredAt.localeCompare(a.occurredAt)
    ),
    deliveries: Array.from({ length: 12 }, (_, index) => delivery(index)),
    people: [
      ...store.people,
      ...people.map((person) => ({
        ...person,
        team: true,
        member: true,
        email: `${UNBROKEN}@${UNBROKEN}.example.com`,
        lastSeenAt: at(0, "10:53"),
        accounts: [
          {
            kind: "github" as const,
            handle: UNBROKEN,
            key: `github:${UNBROKEN}`,
          },
          { kind: "slack" as const, handle: MIXED, key: `slack:${MIXED}` },
        ],
      })),
    ],
    sources: [
      ...store.sources,
      {
        ...store.sources[2],
        kind: "webhook" as const,
        id: "src_extreme",
        name: `${UNBROKEN} ${MIXED}`,
        webhook: {
          url: LONG_URL,
          secretHint: "zzzz",
          fields: [{ label: UNBROKEN, path: `${UNBROKEN}.${UNBROKEN}` }],
        },
        lastEvent: { at: at(2, "08:00"), title: LONG_TITLE },
      },
    ],
    chains: [
      {
        ...chain,
        sources: ["linear", "slack", "github", "vercel", "capy", "webhook"],
        people: [...people, ...store.people.slice(0, 5)],
        lastEventAt: at(0, "10:54"),
      },
      ...store.chains,
    ],
    members: [
      ...store.members,
      ...people.map((person) => ({
        personId: person.id,
        name: person.name,
        email: `${UNBROKEN}@example.com`,
        role: "member" as const,
      })),
    ],
    keys: [
      ...store.keys,
      { ...store.keys[0], id: "key_extreme", name: `${UNBROKEN} ${MIXED}` },
    ],
    workspace: { ...store.workspace, name: `${UNBROKEN} ${MIXED}` },
    usage: {
      total: 9_876_543_210,
      bySource: [
        ...store.usage.bySource,
        { kind: "webhook", name: `${UNBROKEN} ${MIXED}`, count: 9_876_543_210 },
      ],
    },
    auth: {
      ...store.auth,
      user: {
        ...store.auth.user,
        name: unbroken.name,
        email: `${UNBROKEN}@example.com`,
      },
    },
  };
};
