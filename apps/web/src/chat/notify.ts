export type NotifyPermission = "granted" | "denied" | "default" | "unsupported";

export interface ChatNotice {
  readonly body: string;
  readonly id: string;
  readonly title: string;
}

export interface Notifier {
  readonly permission: () => NotifyPermission;
  readonly request: () => Promise<NotifyPermission>;
  readonly show: (notice: ChatNotice, onOpen: () => void) => void;
}

const supported = () =>
  typeof window !== "undefined" && "Notification" in window;

export const browserNotifier: Notifier = {
  permission: () => (supported() ? Notification.permission : "unsupported"),
  request: async () =>
    supported() ? await Notification.requestPermission() : "unsupported",
  show: (notice, onOpen) => {
    if (!supported() || Notification.permission !== "granted") {
      return;
    }
    const shown = new Notification(notice.title, {
      body: notice.body,
      tag: notice.id,
    });
    shown.onclick = () => {
      window.focus();
      onOpen();
      shown.close();
    };
  },
};

export const desktopBridgeNotifier = (): Notifier | null => null;

export const chatNotifier = (): Notifier =>
  desktopBridgeNotifier() ?? browserNotifier;
