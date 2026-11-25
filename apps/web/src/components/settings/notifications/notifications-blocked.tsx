import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useNotificationPrefs } from "@/components/settings/notifications/notification-prefs-context";

export function NotificationsBlocked() {
  const { state } = useNotificationPrefs();
  if (!state.blocked) {
    return null;
  }
  return (
    <DialogFrame.Failure
      reason="Allow notifications for Avazal in your browser settings."
      title="Notifications are blocked"
    />
  );
}
