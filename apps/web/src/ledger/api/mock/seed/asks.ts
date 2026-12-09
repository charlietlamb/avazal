import type { EventView } from "@/ledger/api/contract/event";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { at } from "@/ledger/api/mock/clock";
import {
  type AskItem,
  actorOf,
  askId,
  chain,
  eng,
  reply,
  SLACK,
  seededEvent,
  support,
} from "@/ledger/api/mock/seed/ask-builders";
import {
  seedAcmeThread,
  slackMessage,
} from "@/ledger/api/mock/seed/ask-thread";
import { CHECKOUT_EMAIL } from "@/ledger/api/mock/seed/email-events";
import { buildEvent } from "@/ledger/api/mock/seed/event-builder";
import { dan, maya } from "@/ledger/api/mock/seed/people";
import { WAITING_ASKS } from "@/ledger/api/mock/seed/waiting-asks";
import { wireEvent } from "@/ledger/api/mock/wire-event";

export interface MockAsk {
  readonly chainEvents: readonly EventView[];
  readonly files: ServerOutput<"inbox.get">["files"];
  readonly item: AskItem;
  readonly thread: readonly EventView[];
}

const ACME_ASK = "ask_01acmewebhookretriescharli";
const CHECKOUT_ASK = askId("01mailglobexcheckout");
const OUTSIDER = "slack:user:T01:U07AYUSH";
const OUTSIDER_ASK =
  "Is this for batch approvals in general, or just migrations?";

const acmeThread = seedAcmeThread();
const checkoutEmail = seededEvent(CHECKOUT_EMAIL, 3);
const acmeAsk = acmeThread.at(-1) as EventView;

const NEEDS_YOU: readonly AskItem[] = [
  {
    ask: askId("01decide1192ratelimit"),
    kind: "decide",
    stage: "needsYou",
    shownAs: "decide",
    title: "Rate-limit Slack backfill per org",
    asker: { actor: "github:user:danokafor", person: dan.id },
    lastAskedAt: at(0, "10:43"),
    reason: "review",
    cause: {
      _tag: "asked",
      event: seededEvent(
        {
          id: "evt_01askreview1192",
          at: at(0, "10:43"),
          sourceId: "src_github",
          type: "github.pull_request.review_requested",
          actor: "github:user:danokafor",
          person: dan,
          subject: "github:avazal/avazal/pull/1192",
          title: "Rate-limit Slack backfill per org",
        },
        1
      ),
    },
    place: { source: "github", name: "avazal/avazal" },
    exit: "review",
    openUrl: "https://github.com/avazal/avazal/pull/1192",
    unread: true,
  },
  {
    ask: askId("01tell1187globexexport"),
    kind: "reply",
    stage: "needsYou",
    shownAs: "tell",
    title: "Can Globex get the export fix this week?",
    asker: actorOf(maya),
    lastAskedAt: at(0, "10:46"),
    reason: "mention",
    cause: {
      _tag: "finished",
      news: "live",
      pr: 1187,
      event: seededEvent(
        {
          id: "evt_01askvercel1187",
          at: at(0, "10:46"),
          sourceId: "src_vercel",
          type: "vercel.deployment.succeeded",
          actor: "vercel:app:vercel",
          subject: "vercel:dpl_api_1187",
          title: "Deployed api to production",
          data: { target: "production" },
        },
        2
      ),
    },
    place: support,
    chain: chain("ENG-409", "Retry failed webhooks once"),
    exit: "tell",
    openUrl: `${SLACK}/C01SUPPORT/p1733200000`,
    unread: true,
  },
  {
    ...reply("acme", acmeAsk.title, acmeAsk.occurredAt, maya, support),
    ask: ACME_ASK,
    title: "Can you check the Acme webhook retries before their call?",
    cause: { _tag: "asked", event: wireEvent(acmeAsk) },
    chain: chain("ENG-412", "Acme webhook retries"),
    exit: "replyOrShip",
  },
  {
    ask: CHECKOUT_ASK,
    kind: "reply",
    stage: "needsYou",
    shownAs: "reply",
    title: CHECKOUT_EMAIL.title,
    asker: { actor: CHECKOUT_EMAIL.actor as string, name: "Dana Ruiz" },
    lastAskedAt: CHECKOUT_EMAIL.at,
    reason: "mention",
    cause: { _tag: "asked", event: checkoutEmail },
    place: { source: "gmail", name: "Email" },
    chain: chain("ENG-409", "Retry failed webhooks once"),
    exit: "reply",
    openUrl: CHECKOUT_EMAIL.url as string,
    unread: true,
  },
  {
    ...reply("01outsiderbatch", OUTSIDER_ASK, at(0, "09:30"), maya, support),
    asker: { actor: OUTSIDER, name: "Ayush" },
    cause: {
      _tag: "asked",
      event: seededEvent(
        {
          ...slackMessage(
            "outsider",
            at(0, "09:30"),
            undefined,
            "support",
            OUTSIDER_ASK
          ),
          actor: OUTSIDER,
          data: {
            channel: "support",
            actorName: "Ayush",
            actorImage: "/demo/avatars/arjun.svg",
          },
        },
        3
      ),
    },
  },
  {
    ...reply(
      "01unlinkedscheduledexports",
      "Does the export fix cover scheduled exports?",
      at(0, "08:55"),
      dan,
      eng
    ),
    cause: { _tag: "unlinked", from: chain("ENG-409", "Export fix") },
  },
  {
    ...reply(
      "01northwindsoc2report",
      "Is the SOC 2 report ready for Northwind?",
      at(1, "10:55"),
      maya,
      support
    ),
    unread: false,
  },
];

const ACME_FILES = [
  { name: "refund-webhooks.log" },
  { name: "acme-retries.csv" },
];

const ACME: Omit<MockAsk, "item"> = {
  chainEvents: acmeThread,
  thread: acmeThread.filter(({ sourceId }) => sourceId === acmeAsk.sourceId),
  files: ACME_FILES,
};

const QUIET: Omit<MockAsk, "item"> = { chainEvents: [], thread: [], files: [] };

const THREADS: Readonly<Record<string, Omit<MockAsk, "item">>> = {
  [ACME_ASK]: ACME,
  [CHECKOUT_ASK]: {
    ...QUIET,
    thread: [buildEvent(CHECKOUT_EMAIL, checkoutEmail.seq)],
  },
};

export const seedAsks = (
  items = [...NEEDS_YOU, ...WAITING_ASKS] as readonly AskItem[]
): MockAsk[] =>
  items.map((item) => ({
    item,
    ...(THREADS[item.ask] ?? QUIET),
  }));
