import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import { readFixture } from "@/ledger/api/mock/fixture";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import type { MockAsk } from "@/ledger/api/mock/seed/asks";
import type { MockStore } from "@/ledger/api/mock/store";
import { wireEvent } from "@/ledger/api/mock/wire-event";

type InboxHandlers = HandlersOf<
  Pick<
    DashboardOperations,
    | "inbox.counts"
    | "inbox.get"
    | "inbox.list"
    | "inbox.mark"
    | "inbox.seen"
    | "inbox.settings"
    | "inbox.tune"
    | "inbox.unmark"
  >
>;

type Stage = MockAsk["item"]["stage"];

const listed = (
  store: MockStore,
  { item, thread }: MockAsk
): MockAsk["item"] => {
  const mark = store.marks.get(item.ask);
  const answer = readFixture().cleared === item.ask ? thread[0] : undefined;
  if (mark?.mark === "kept" || (mark === undefined && answer === undefined)) {
    return item;
  }
  const { shownAs, exit, cause, ...rest } = item;
  return {
    ...rest,
    stage: "done",
    ...(answer !== undefined && mark === undefined
      ? {
          cause: {
            _tag: "resolved",
            by: "teammate",
            event: {
              ...wireEvent(answer),
              occurredAt: new Date().toISOString(),
            },
          },
        }
      : {}),
  };
};

const inStage = (store: MockStore, stage: Stage) =>
  store.asks
    .map((ask) => listed(store, ask))
    .filter((item) => item.stage === stage);

const askOf = (store: MockStore, ask: string) =>
  found(
    "inbox.get",
    store.asks.find(({ item }) => item.ask === ask),
    ask
  );

const countsOf = (store: MockStore) => ({
  needsYou: inStage(store, "needsYou").length,
  waiting: inStage(store, "waiting").length,
  hidden: 0,
});

export const inboxHandlers: InboxHandlers = {
  "inbox.counts": countsOf,
  "inbox.list": (store, { group }) => ({
    items: inStage(store, group),
    nextCursor: null,
    counts: countsOf(store),
  }),
  "inbox.get": (store, { ask }) => {
    const found = askOf(store, ask);
    return {
      item: listed(store, found),
      thread: found.thread.map(wireEvent),
      files: found.files,
    };
  },
  "inbox.mark": (store, input) => {
    askOf(store, input.ask);
    store.marks.set(input.ask, input);
    return {};
  },
  "inbox.unmark": (store, { ask }) => {
    store.marks.delete(ask);
    return {};
  },
  "inbox.settings": (store) => store.inboxSettings,
  "inbox.tune": (store, input) => {
    store.inboxSettings = {
      ...store.inboxSettings,
      ...input,
      slackDms: input.slackDms ?? store.inboxSettings.slackDms,
      picks: {},
    };
    return store.inboxSettings;
  },
  "inbox.seen": (store, { asks }) => {
    store.asks = store.asks.map((entry) =>
      asks.includes(entry.item.ask)
        ? { ...entry, item: { ...entry.item, unread: false } }
        : entry
    );
    return {};
  },
};
