import type { DesktopBridge } from "@avazal/schema/desktop-bridge";
import { desktop } from "@/lib/desktop";

type NotifyPermission = "granted" | "denied" | "default" | "unsupported";

interface ChatNotice {
  readonly body: string;
  readonly id: string;
  readonly path: string;
  readonly title: string;
}

export interface Notifier {
  readonly permission: () => NotifyPermission;
  readonly request: () => Promise<NotifyPermission>;
  readonly show: (notice: ChatNotice, onOpen: () => void) => void;
}

const supported = () =>
  typeof window !== "undefined" && "Notification" in window;

const browserNotifier: Notifier = {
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

const bridgeNotifier = (bridge: DesktopBridge): Notifier => ({
  permission: () => "granted",
  request: async () => "granted",
  show: ({ title, body, path }) => {
    bridge.invoke("notify", { title, body, path }).catch(() => undefined);
  },
});

export const chatNotifier = (): Notifier =>
  desktop ? bridgeNotifier(desktop) : browserNotifier;
