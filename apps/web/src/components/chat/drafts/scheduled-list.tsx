import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { plainText } from "@avazal/schema/chat-rich-text";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { List } from "@avazal/ui/components/list";
import { shortcodeText } from "@/chat/emoji";
import { dayClock } from "@/chat/saved-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ReminderIcon, TrashIcon } from "@/components/chat/chat-icons";
import { SavedRow } from "@/components/chat/drafts/saved-row";
import {
  ROW_BUTTON,
  ROW_ICON_BUTTON,
} from "@/components/chat/row-button-styles";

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
              <button
                className={ROW_BUTTON}
                disabled={busy}
                onClick={() => onEdit(item)}
                type="button"
              >
                Edit
              </button>
              <button
                className={ROW_BUTTON}
                disabled={busy}
                onClick={() => onSendNow(item)}
                type="button"
              >
                Send now
              </button>
              <button
                aria-label="Cancel scheduled message"
                className={ROW_ICON_BUTTON}
                disabled={busy}
                onClick={() => onCancel(item)}
                type="button"
              >
                <TrashIcon />
              </button>
            </>
          }
          conversationId={item.conversationId}
          key={item.id}
          text={shortcodeText(plainText(item.content))}
          time={dayClock(item.sendAt, now, timeZone)}
          timeIcon={<ReminderIcon />}
        />
      ))}
    </List>
  );
}
