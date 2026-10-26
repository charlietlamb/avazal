import {
  showChatFailure,
  showChatNotice,
  showChatReminder,
} from "@/chat/chat-toasts";
import { ActionToast } from "@/components/mail/action-toast";
import { panelToasts } from "@/mail/panel-toasts";

const UNDO_MS = 6000;
const noop = () => undefined;

export const showDevToasts = () => {
  showChatNotice("dev-toast:copied", "Link copied");
  showChatNotice(
    "dev-toast:reminder-set",
    "Reminder set",
    "Tomorrow at 9:00 AM"
  );
  panelToasts.show(
    {
      id: "dev-toast:left",
      undo: { run: noop, until: Date.now() + UNDO_MS },
      render: () => (
        <ActionToast onUndo={noop} subject="#design-reviews" title="Left" />
      ),
    },
    UNDO_MS
  );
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
