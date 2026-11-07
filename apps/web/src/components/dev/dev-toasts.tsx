import { showActionToast } from "@avazal/ui/components/toast/show-action-toast";
import {
  showChatFailure,
  showChatNotice,
  showChatReminder,
} from "@/components/chat/feedback/chat-toasts";
import { CheckIcon } from "@/components/icons/app-icons";

const UNDO_MS = 6000;
const noop = () => undefined;

export const showDevToasts = () => {
  showChatNotice("dev-toast:copied", "Link copied");
  showChatNotice(
    "dev-toast:reminder-set",
    "Reminder set",
    "Tomorrow at 9:00 AM"
  );
  showActionToast({
    detail: "#design-reviews",
    duration: UNDO_MS,
    icon: <CheckIcon />,
    id: "dev-toast:left",
    onUndo: noop,
    title: "Left",
  });
  showChatReminder(
    "dev-toast:due",
    "Maya Chen",
    "can you book the venue in with Sarah?",
    noop
  );
  showChatFailure(
    "dev-toast:failed",
    "Couldn't add reaction",
    "Slack is unreachable",
    noop
  );
};
