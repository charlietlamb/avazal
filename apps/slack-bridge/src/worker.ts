import {
  THREAD_SUBSCRIPTIONS_MAX_PAGES,
  THREAD_SUBSCRIPTIONS_METHOD,
  threadSubscriptionsParams,
} from "@avazal/slack/thread-subscriptions";
import { Effect, Option, Schema } from "effect";
import { PageRead } from "./page-read";
import { readSlackSession } from "./slack-page";
import { syncFollowedThreads } from "./sync";

interface Sender {
  readonly id?: string;
  readonly url?: string;
}
type Listener = (
  message: unknown,
  sender: Sender,
  reply: (value: unknown) => void
) => boolean;
declare const AVAZAL_ORIGIN: string;
declare const TRUSTED_EXTENSION_IDS: readonly string[];
declare const chrome: {
  alarms: {
    create: (name: string, info: { periodInMinutes: number }) => void;
    get: (name: string) => Promise<unknown>;
    onAlarm: { addListener: (listener: () => void) => void };
  };
  runtime: {
    getURL: (path: string) => string;
    onInstalled: { addListener: (listener: () => void) => void };
    onStartup: { addListener: (listener: () => void) => void };
    onMessage: { addListener: (listener: Listener) => void };
    onMessageExternal: { addListener: (listener: Listener) => void };
  };
  storage: { local: { set: (value: unknown) => Promise<void> } };
  tabs: { query: (filter: { url: string }) => Promise<{ id?: number }[]> };
  scripting: {
    executeScript: <A extends unknown[], R>(injection: {
      target: { tabId: number };
      world: "MAIN";
      func: (...args: A) => R;
      args: A;
    }) => Promise<{ result?: Awaited<R> }[]>;
  };
};

const ALARM = "followed-threads";
const SLACK_ORIGIN = "https://app.slack.com";
const decodePageRead = Schema.decodeUnknownOption(PageRead);

const readTab = async (tabId: number, teamId: string): Promise<PageRead> => {
  const [injection] = await chrome.scripting
    .executeScript({
      target: { tabId },
      world: "MAIN",
      func: readSlackSession,
      args: [
        teamId,
        THREAD_SUBSCRIPTIONS_METHOD,
        threadSubscriptionsParams(""),
        THREAD_SUBSCRIPTIONS_MAX_PAGES,
      ],
    })
    .catch(() => []);
  return Option.getOrElse(
    decodePageRead(injection?.result),
    (): PageRead => ({ ok: false, error: "slack_tab_unavailable" })
  );
};

const readPage = async (teamId: string): Promise<PageRead> => {
  const tabs = await chrome.tabs.query({ url: `${SLACK_ORIGIN}/*` });
  let last: PageRead = { ok: false, error: "no_slack_tab" };
  for (const tab of tabs) {
    if (tab.id === undefined) {
      continue;
    }
    last = await readTab(tab.id, teamId);
    if (last.ok) {
      return last;
    }
  }
  return last;
};

let running: Promise<{ readonly status: string }> | undefined;
const sync = () => {
  running ??= Effect.runPromise(
    syncFollowedThreads({
      origin: AVAZAL_ORIGIN,
      fetch: (url, init) => fetch(url, init),
      readPage,
    }).pipe(
      Effect.match({
        onSuccess: (teams) => ({ status: "done", teams }),
        onFailure: (error) => ({ status: "failed", reason: error.reason }),
      }),
      Effect.catchAllCause(() =>
        Effect.succeed({ status: "failed", reason: "unknown" })
      )
    )
  )
    .then(async (outcome) => {
      const saved = { ...outcome, at: Date.now() };
      await chrome.storage.local.set({ followedThreads: saved });
      return saved;
    })
    .finally(() => {
      running = undefined;
    });
  return running;
};

const answer =
  (
    allowed: (sender: Sender) => boolean,
    visible: (outcome: { readonly status: string }) => unknown
  ): Listener =>
  (message, sender, reply) => {
    if (message !== "sync" || !allowed(sender)) {
      return false;
    }
    sync().then((outcome) => reply(visible(outcome)));
    return true;
  };

const createAlarm = () => {
  chrome.alarms.create(ALARM, { periodInMinutes: 15 });
};
const ensureAlarm = async () => {
  if (!(await chrome.alarms.get(ALARM))) {
    createAlarm();
  }
};
const syncInBackground = () => {
  sync();
};

ensureAlarm();
chrome.alarms.onAlarm.addListener(syncInBackground);
chrome.runtime.onStartup.addListener(syncInBackground);
chrome.runtime.onInstalled.addListener(() => {
  createAlarm();
  syncInBackground();
});
chrome.runtime.onMessage.addListener(
  answer(
    (sender) => sender.url === chrome.runtime.getURL("popup.html"),
    (outcome) => outcome
  )
);
chrome.runtime.onMessageExternal.addListener(
  answer(
    (sender) =>
      (sender.id !== undefined && TRUSTED_EXTENSION_IDS.includes(sender.id)) ||
      Boolean(
        sender.url?.startsWith(`${SLACK_ORIGIN}/`) ||
          sender.url?.startsWith(`${AVAZAL_ORIGIN}/`)
      ),
    (outcome) => ({ status: outcome.status })
  )
);
