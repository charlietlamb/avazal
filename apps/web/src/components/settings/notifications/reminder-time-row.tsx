import { List } from "@avazal/ui/components/list/list";
import { wallClock } from "@avazal/ui/lib/time/time-label";
import { reminderTimes } from "@/chat/later/reminder-times";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { useNotificationPrefs } from "@/components/settings/notifications/notification-prefs-context";

export function ReminderTimeRow() {
  const { actions, state } = useNotificationPrefs();
  return (
    <List.Row>
      <List.Content>
        <List.Title>Default reminder time</List.Title>
      </List.Content>
      <SettingsLane kind="control">
        <OptionSelect
          label={wallClock}
          look="pill"
          name="Default reminder time"
          onChange={actions.setReminderTime}
          options={reminderTimes(state.reminderTime)}
          value={state.reminderTime}
        />
      </SettingsLane>
    </List.Row>
  );
}
