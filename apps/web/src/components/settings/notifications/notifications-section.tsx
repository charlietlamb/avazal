import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { DesktopNotificationsRow } from "@/components/settings/notifications/desktop-notifications-row";
import { NoticesTable } from "@/components/settings/notifications/notices-table";
import { useNotificationPrefs } from "@/components/settings/notifications/notification-prefs-context";
import { NotificationPrefsProvider } from "@/components/settings/notifications/notification-prefs-provider";
import { NotificationsBlocked } from "@/components/settings/notifications/notifications-blocked";
import { ReminderTimeRow } from "@/components/settings/notifications/reminder-time-row";
import { SlackDefaultsRow } from "@/components/settings/notifications/slack-defaults-row";

function NotificationsBody() {
  const { meta } = useNotificationPrefs();
  return (
    <SkeletonScope loading={!meta.loaded}>
      <NotificationsBlocked />
      <SlackDefaultsRow />
      <SettingsCard>
        <DesktopNotificationsRow />
        <ReminderTimeRow />
      </SettingsCard>
      <NoticesTable />
      <p className="text-ink-faint text-xs leading-4">
        Slack DM comes from the Avazal bot and only applies to urgent asks and
        agent reports. Urgent DMs stay off until you turn them on.
      </p>
    </SkeletonScope>
  );
}

export function NotificationsSection() {
  return (
    <SettingsSection
      description="Choose what Avazal notifies you about. Changes save as you make them."
      section="notifications"
    >
      <NotificationPrefsProvider>
        <NotificationsBody />
      </NotificationPrefsProvider>
    </SettingsSection>
  );
}
