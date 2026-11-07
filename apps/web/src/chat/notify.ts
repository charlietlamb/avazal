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

export const showBrowserNotice = (notice: Notice, onOpen: () => void) => {
  const shown = new Notification(notice.title, {
    body: notice.body,
    tag: notice.id,
  });
  shown.onclick = () => {
    window.focus();
    onOpen();
    shown.close();
  };
};
