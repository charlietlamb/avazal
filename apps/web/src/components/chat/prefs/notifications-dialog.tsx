import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { useNavigate } from "@tanstack/react-router";
import { preferencesSearch } from "@/chat/chat-view";
import { NotificationPrefsProvider } from "@/components/chat/prefs/notification-prefs-provider";
import { NotificationsBlocked } from "@/components/chat/prefs/notifications-blocked";
import { NotificationsCard } from "@/components/chat/prefs/notifications-card";

export function NotificationsDialog() {
  const navigate = useNavigate();
  const close = () => {
    navigate({ to: ".", search: preferencesSearch(null) }).catch(
      () => undefined
    );
  };
  return (
    <NotificationPrefsProvider>
      <DialogFrame onClose={close} open width="form">
        <DialogFrame.Header>
          <DialogFrame.Heading>
            <DialogFrame.Title>Notifications</DialogFrame.Title>
            <DialogFrame.Description>
              These apply in Avazal only. Nothing here changes your workspace
              settings.
            </DialogFrame.Description>
          </DialogFrame.Heading>
          <DialogFrame.Close />
        </DialogFrame.Header>
        <NotificationsBlocked />
        <NotificationsCard />
        <DialogFrame.Note>
          Only in Avazal · changes save as you make them
        </DialogFrame.Note>
      </DialogFrame>
    </NotificationPrefsProvider>
  );
}
