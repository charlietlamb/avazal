import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { plainText } from "@avazal/schema/chat-rich-text";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { shortcodeText } from "@/chat/emoji";
import { dayClock } from "@/chat/saved-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ReminderIcon, TrashIcon } from "@/components/chat/chat-icons";
import { ListEmpty } from "@/components/chat/drafts/list-empty";
import { ListHeading } from "@/components/chat/drafts/list-heading";
import { ListNote } from "@/components/chat/drafts/list-note";
import {
  ROW_ACTION,
  ROW_ICON_ACTION,
  SavedRow,
} from "@/components/chat/drafts/saved-row";
import { LinkOutLabel } from "@/components/chat/link-out-label";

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
    <>
      {scheduled.length === 0 ? (
        <ListEmpty
          description="Messages you schedule in Avazal wait here until they send."
          title="Nothing scheduled"
        />
      ) : (
        <>
          <ListHeading>Scheduled to send</ListHeading>
          {scheduled.map((item) => (
            <SavedRow
              actions={
                <>
                  <button
                    className={ROW_ACTION}
                    disabled={busy}
                    onClick={() => onEdit(item)}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className={ROW_ACTION}
                    disabled={busy}
                    onClick={() => onSendNow(item)}
                    type="button"
                  >
                    Send now
                  </button>
                  <button
                    aria-label="Cancel scheduled message"
                    className={ROW_ICON_ACTION}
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
        </>
      )}
      <ListNote
        trailing={
          <LinkOutLabel
            className="font-medium text-ink-muted text-xs"
            to="workspace"
          />
        }
      >
        Messages scheduled outside Avazal keep their schedule but don't show up
        here.
      </ListNote>
    </>
  );
}
