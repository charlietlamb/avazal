import { toast } from "@avazal/ui/components/toast/show-toast";
import { ToastBellIcon } from "@avazal/ui/components/toast/toast-icons";
import { STICKY } from "@avazal/ui/lib/notifications/toast-durations";

const noop = () => undefined;

export const showDevToasts = () => {
  toast.success({ id: "dev-toast:copied", title: "Link copied" });
  toast.success({
    detail: "Tomorrow at 9:00 AM",
    id: "dev-toast:reminder-set",
    title: "Reminder set",
  });
  toast.success({
    action: { label: "Undo", run: noop, shortcut: "undo" },
    detail: "#design-reviews",
    id: "dev-toast:left",
    title: "Left",
  });
  toast.info({
    action: { label: "Open", run: noop, shortcut: "enter" },
    detail: "can you book the venue in with Sarah?",
    duration: STICKY,
    icon: <ToastBellIcon />,
    id: "dev-toast:due",
    title: "Maya Chen",
  });
  toast.info({
    detail: "Waiting for an organization owner to approve",
    id: "dev-toast:info",
    title: "GitHub setup pending",
  });
  toast.loading({
    detail: "3 of 12",
    id: "dev-toast:loading",
    title: "Copying Status to Slack",
  });
  toast.error({
    action: { label: "Retry", run: noop },
    detail: "Slack is unreachable",
    id: "dev-toast:failed",
    title: "Couldn't add reaction",
  });
};
