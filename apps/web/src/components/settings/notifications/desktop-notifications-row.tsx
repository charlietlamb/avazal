import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { useNotificationPrefs } from "@/components/settings/notifications/notification-prefs-context";

export function DesktopNotificationsRow() {
  const { actions, state } = useNotificationPrefs();
  return (
    <List.Row>
      <List.Content>
        <List.Title>Desktop notifications</List.Title>
        <List.Description>
          Banners from Avazal on this computer.
        </List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <Switch
          aria-label="Desktop notifications"
          checked={state.desktop}
          onCheckedChange={actions.setDesktop}
        />
      </SettingsLane>
    </List.Row>
  );
}
