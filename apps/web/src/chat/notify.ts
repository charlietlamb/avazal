import type { Notice } from "@avazal/schema/chat/notices/notice";
import { desktop } from "@/lib/desktop/desktop";

type NotifyPermission = "granted" | "denied" | "default" | "unsupported";

export interface Notifier {
  readonly permission: () => NotifyPermission;
  readonly request: () => Promise<NotifyPermission>;
}

const supported = () =>
  typeof window !== "undefined" && "Notification" in window;

const browserNotifier: Notifier = {
  permission: () => (supported() ? Notification.permission : "unsupported"),
  request: async () =>
    supported() ? await Notification.requestPermission() : "unsupported",
};

const desktopNotifier: Notifier = {
  permission: () => "granted",
  request: async () => "granted",
};

export const chatNotifier = (): Notifier =>
  desktop ? desktopNotifier : browserNotifier;

export const requestDesktopNotices = (onGranted: () => void) =>
  chatNotifier()
    .request()
    .then((next) => {
      if (next === "granted") {
        onGranted();
      }
      return next;
    });

type NativeResult = "shown" | "failed" | "uncertain";

const SHOW_TIMEOUT_MS = 1000;
const showing = new Map<
  string,
  { readonly close: () => void; readonly result: Promise<NativeResult> }
>();

export const showBrowserNotice = (
  notice: Notice,
  onOpen: () => void
): Promise<NativeResult> => {
  const existing = showing.get(notice.id);
  if (existing) {
    return existing.result;
  }
  let notification: Notification;
  try {
    notification = new Notification(notice.title, {
      body: notice.body,
      tag: notice.id,
    });
  } catch {
    return Promise.resolve("failed");
  }
  const { promise: result, resolve } = Promise.withResolvers<NativeResult>();
  const events = new AbortController();
  const untrack = () => {
    if (showing.get(notice.id)?.result === result) {
      showing.delete(notice.id);
    }
  };
  const settle = (outcome: NativeResult) => {
    clearTimeout(timer);
    notification.removeEventListener("show", confirm);
    resolve(outcome);
  };
  const confirm = () => settle("shown");
  const timer = setTimeout(() => settle("uncertain"), SHOW_TIMEOUT_MS);
  const forget = () => {
    untrack();
    events.abort();
  };
  const close = () => {
    forget();
    settle("uncertain");
    notification.close();
  };
  const options = { signal: events.signal };
  notification.addEventListener("show", confirm, options);
  notification.addEventListener(
    "error",
    () => {
      forget();
      settle("failed");
    },
    options
  );
  notification.addEventListener(
    "close",
    () => {
      forget();
      settle("uncertain");
    },
    options
  );
  notification.addEventListener(
    "click",
    () => {
      window.focus();
      close();
      onOpen();
    },
    options
  );
  showing.set(notice.id, { close, result });
  return result;
};

export const closeBrowserNotice = (id: string) => showing.get(id)?.close();
