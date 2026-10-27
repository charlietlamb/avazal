import { List } from "@avazal/ui/components/list";
import { reminderClock, reminderTimes } from "@/chat/reminder-times";
import { useNotificationPrefs } from "@/components/chat/prefs/notification-prefs-context";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsLane } from "@/components/settings/settings-lane";

export function ReminderTimeRow() {
  const { actions, state } = useNotificationPrefs();
  return (
    <List.Row>
      <List.Content>
        <List.Title>Default reminder time</List.Title>
        <List.Description>When a Later reminder has no time.</List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <OptionSelect
          label={reminderClock}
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
