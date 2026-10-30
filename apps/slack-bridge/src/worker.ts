import { type PageResult, readFollowedThreads } from "./slack-page";
import { MAX_PAGES, PAGE_SIZE, syncFollowedThreads } from "./sync";

type Listener = (
  message: unknown,
  sender: { url?: string; id?: string },
  reply: (value: unknown) => void
) => boolean;
declare const AVAZAL_ORIGIN: string;
declare const TRUSTED_EXTENSION_IDS: readonly string[];
declare const chrome: {
  alarms: {
    create: (name: string, info: { periodInMinutes: number }) => void;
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

const readPage = async (teamId: string): Promise<PageResult> => {
  const tabs = await chrome.tabs.query({ url: "https://app.slack.com/*" });
  let last: PageResult = { ok: false, error: "no_slack_tab" };
  for (const tab of tabs) {
    if (tab.id === undefined) {
      continue;
    }
    const [injection] = await chrome.scripting
      .executeScript({
        target: { tabId: tab.id },
        world: "MAIN",
        func: readFollowedThreads,
        args: [teamId, PAGE_SIZE, MAX_PAGES],
      })
      .catch(() => []);
    last = injection?.result ?? { ok: false, error: "slack_tab_unavailable" };
    if (last.ok || last.error !== "signed_out") {
      return last;
    }
  }
  return last;
};

let running: Promise<unknown> | undefined;
const sync = () => {
  running ??= syncFollowedThreads({
    origin: AVAZAL_ORIGIN,
    fetch: (url, init) => fetch(url, init),
    readPage,
  })
    .then(
      (teams) => ({ status: "done", teams }),
      (error: unknown) => ({
        status: "failed",
        reason: error instanceof Error ? error.message : "unknown",
      })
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
  (allowed: (sender: { url?: string; id?: string }) => boolean): Listener =>
  (message, sender, reply) => {
    if (message !== "sync" || !allowed(sender)) {
      return false;
    }
    sync().then(reply);
    return true;
  };

chrome.alarms.create("followed-threads", { periodInMinutes: 15 });
const syncInBackground = () => {
  sync();
};
chrome.alarms.onAlarm.addListener(syncInBackground);
chrome.runtime.onStartup.addListener(syncInBackground);
chrome.runtime.onInstalled.addListener(syncInBackground);
chrome.runtime.onMessage.addListener(
  answer((sender) => sender.url === chrome.runtime.getURL("popup.html"))
);
chrome.runtime.onMessageExternal.addListener(
  answer(
    (sender) =>
      (sender.id !== undefined && TRUSTED_EXTENSION_IDS.includes(sender.id)) ||
      Boolean(
        sender.url?.startsWith("https://app.slack.com/") ||
          sender.url?.startsWith(`${AVAZAL_ORIGIN}/`)
      )
  )
);
