import { noticeSettingsWith } from "@avazal/schema/chat/notices/notice-settings";
import { type ReactNode, useState } from "react";
import { chatNotifier } from "@/chat/notify";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { NotificationPrefsContext } from "@/components/settings/notifications/notification-prefs-context";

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
          notices: preferences.notices,
          reminderTime: preferences.reminderTime,
        },
        actions: {
          setDesktop,
          setNotice: (kind, channel, on) =>
            set({
              notices: noticeSettingsWith(
                preferences.notices,
                kind,
                channel,
                on
              ),
            }),
          setReminderTime: (reminderTime) => set({ reminderTime }),
        },
        meta: { loaded },
      }}
    >
      {children}
    </NotificationPrefsContext>
  );
}
