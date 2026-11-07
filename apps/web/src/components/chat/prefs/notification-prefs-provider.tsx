import { type ReactNode, useState } from "react";
import { chatNotifier } from "@/chat/notify";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { NotificationPrefsContext } from "@/components/chat/prefs/notification-prefs-context";

export function NotificationPrefsProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { loaded, preferences, set } = useChatPreferences();
  const [permission, setPermission] = useState(() =>
    chatNotifier().permission()
  );
  const blocked = permission === "denied";
  const setDesktop = (on: boolean) => {
    if (!on) {
      set({ desktopNotifications: false });
      return;
    }
    chatNotifier()
      .request()
      .then((next) => {
        setPermission(next);
        if (next === "granted") {
          set({ desktopNotifications: true });
        }
      })
      .catch(() => undefined);
  };
  return (
    <NotificationPrefsContext
      value={{
        state: {
          blocked,
          desktop: preferences.desktopNotifications && !blocked,
          reminderTime: preferences.reminderTime,
        },
        actions: {
          setDesktop,
          setReminderTime: (reminderTime) => set({ reminderTime }),
        },
        meta: { loaded },
      }}
    >
      {children}
    </NotificationPrefsContext>
  );
}
