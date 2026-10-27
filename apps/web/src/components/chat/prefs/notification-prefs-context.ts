import { createContext, use } from "react";

interface NotificationPrefsState {
  readonly blocked: boolean;
  readonly desktop: boolean;
  readonly reminderTime: string;
}

interface NotificationPrefsActions {
  readonly setDesktop: (on: boolean) => void;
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
    throw new Error("useNotificationPrefs needs a NotificationPrefsProvider");
  }
  return value;
};
