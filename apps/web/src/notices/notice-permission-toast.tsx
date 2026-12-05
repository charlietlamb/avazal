import { toast } from "@avazal/ui/components/toast/show-toast";
import { ToastBellIcon } from "@avazal/ui/components/toast/toast-icons";
import { STICKY } from "@avazal/ui/lib/notifications/toast-durations";

export const showNoticePermission = (turnOn: () => void) =>
  toast.info({
    action: { label: "Turn on", run: turnOn },
    duration: STICKY,
    icon: <ToastBellIcon />,
    id: "notice-permission",
    title: "Turn on notifications",
  });
