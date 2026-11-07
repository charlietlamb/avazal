import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { List } from "@avazal/ui/components/list/list";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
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
              <button
                className={buttonVariants({
                  size: "compact-sm",
                  variant: "tab",
                })}
                disabled={busy}
                onClick={() => onEdit(item)}
                type="button"
              >
                Edit
              </button>
              <button
                className={buttonVariants({
                  size: "compact-sm",
                  variant: "tab",
                })}
                disabled={busy}
                onClick={() => onSendNow(item)}
                type="button"
              >
                Send now
              </button>
              <button
                aria-label="Cancel scheduled message"
                className={iconButtonVariants({ size: "sm" })}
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
