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

const showing = new Map<string, Notification>();

export const showBrowserNotice = (notice: Notice, onOpen: () => void) => {
  const shown = new Notification(notice.title, {
    body: notice.body,
    tag: notice.id,
  });
  showing.set(notice.id, shown);
  shown.onclose = () => {
    if (showing.get(notice.id) === shown) {
      showing.delete(notice.id);
    }
  };
  shown.onclick = () => {
    window.focus();
    onOpen();
    shown.close();
  };
};

export const closeBrowserNotice = (id: string) => showing.get(id)?.close();
