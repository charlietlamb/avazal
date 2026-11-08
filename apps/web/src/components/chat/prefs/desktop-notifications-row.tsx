import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { useNotificationPrefs } from "@/components/chat/prefs/notification-prefs-context";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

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
          size="compact"
        />
      </SettingsLane>
    </List.Row>
  );
}
