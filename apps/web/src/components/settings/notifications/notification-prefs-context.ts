import type {
  NoticeChannel,
  NoticeKind,
  NoticeSettings,
} from "@avazal/schema/chat/notices/notice-settings";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";

interface NotificationPrefsState {
  readonly blocked: boolean;
  readonly desktop: boolean;
  readonly notices: NoticeSettings;
  readonly reminderTime: string;
}

interface NotificationPrefsActions {
  readonly setDesktop: (on: boolean) => void;
  readonly setNotice: (
    kind: NoticeKind,
    channel: NoticeChannel,
    on: boolean
  ) => void;
  readonly setReminderTime: (time: string) => void;
}

interface NotificationPrefsMeta {
  readonly loaded: boolean;
}

interface NotificationPrefsValue {
  readonly actions: NotificationPrefsActions;
  readonly meta: NotificationPrefsMeta;
  readonly state: NotificationPrefsState;
}

export const NotificationPrefsContext =
  createContext<NotificationPrefsValue | null>(null);

export const useNotificationPrefs = () => {
  const value = use(NotificationPrefsContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "NotificationPrefsContext",
      message: "useNotificationPrefs needs a NotificationPrefsProvider",
    });
  }
  return value;
};
