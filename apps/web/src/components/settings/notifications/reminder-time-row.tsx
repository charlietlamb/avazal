import { wallClock } from "@avazal/ui/lib/time/time-label";
import { reminderTimes } from "@/chat/later/reminder-times";
import { OptionSelectRow } from "@/components/settings/forms/option-select-row";
import { useNotificationPrefs } from "@/components/settings/notifications/notification-prefs-context";

export function ReminderTimeRow() {
  const { actions, state } = useNotificationPrefs();
  return (
    <OptionSelectRow
      label={wallClock}
      look="pill"
      name="Default reminder time"
      onChange={actions.setReminderTime}
      options={reminderTimes(state.reminderTime)}
      value={state.reminderTime}
    />
  );
}
