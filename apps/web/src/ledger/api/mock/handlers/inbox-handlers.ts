import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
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

const stageOf = (store: MockStore, { item }: MockAsk): Stage =>
  store.marks.has(item.ask) ? "done" : item.stage;

const inStage = (store: MockStore, stage: Stage) =>
  store.asks.filter((ask) => stageOf(store, ask) === stage);

const askOf = (store: MockStore, ask: string) =>
  found(
    "inbox.get",
    store.asks.find(({ item }) => item.ask === ask),
    ask
  );

const doneItem = ({ shownAs, exit, ...item }: MockAsk["item"]) => ({
  ...item,
  stage: "done" as const,
});

const listed = (store: MockStore, ask: MockAsk) =>
  stageOf(store, ask) === "done" ? doneItem(ask.item) : ask.item;

const countsOf = (store: MockStore) => ({
  needsYou: inStage(store, "needsYou").length,
  waiting: inStage(store, "waiting").length,
  hidden: 0,
});

export const inboxHandlers: InboxHandlers = {
  "inbox.counts": countsOf,
  "inbox.list": (store, { group }) => ({
    items: inStage(store, group).map((ask) => listed(store, ask)),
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
