import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { List } from "@avazal/ui/components/list/list";
import { dayClock } from "@/chat/saved/saved-time";
import { ReminderIcon, TrashIcon } from "@/components/chat/chat-icons";
import { SavedRow } from "@/components/chat/drafts/saved-row";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { browserTimeZone } from "@/lib/browser-time-zone";

export function ScheduledList({
  busy,
  onCancel,
  onEdit,
  onSendNow,
  scheduled,
}: {
  readonly busy: boolean;
  readonly onCancel: (item: ScheduledMessage) => void;
  readonly onEdit: (item: ScheduledMessage) => void;
  readonly onSendNow: (item: ScheduledMessage) => void;
  readonly scheduled: readonly ScheduledMessage[];
}) {
  const { now } = useChatDirectory();
  const timeZone = browserTimeZone();
  return (
    <List>
      {scheduled.map((item) => (
        <SavedRow
          actions={
            <>
              <Button
                disabled={busy}
                onClick={() => onEdit(item)}
                size="compact-sm"
                type="button"
                variant="tab"
              >
                Edit
              </Button>
              <Button
                disabled={busy}
                onClick={() => onSendNow(item)}
                size="compact-sm"
                type="button"
                variant="tab"
              >
                Send now
              </Button>
              <IconButton
                aria-label="Cancel scheduled message"
                disabled={busy}
                onClick={() => onCancel(item)}
                size="sm"
                type="button"
              >
                <TrashIcon />
              </IconButton>
            </>
          }
          conversationId={item.conversationId}
          key={item.id}
          text={displayText(item.content)}
          time={dayClock(item.sendAt, now, timeZone)}
          timeIcon={<ReminderIcon />}
        />
      ))}
    </List>
  );
}
