import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { DesktopNotificationsRow } from "@/components/chat/prefs/desktop-notifications-row";
import { useNotificationPrefs } from "@/components/chat/prefs/notification-prefs-context";
import { ReminderTimeRow } from "@/components/chat/prefs/reminder-time-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";

export function NotificationsCard() {
  const { meta } = useNotificationPrefs();
  return (
    <SkeletonScope loading={!meta.loaded}>
      <SettingsCard density="relaxed">
        <DesktopNotificationsRow />
        <ReminderTimeRow />
      </SettingsCard>
    </SkeletonScope>
  );
}
