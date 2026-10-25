import { chatClock } from "@/chat/chat-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CLEAR_AFTER_LABEL,
  type ClearAfter,
  statusExpiresAt,
} from "@/components/chat/status/status-presets";
import { untilLabel } from "@/components/chat/status/status-time";
import { localTimeZone } from "@/components/chat/status/zoned-time";

const capitalised = (text: string) =>
  `${text.slice(0, 1).toUpperCase()}${text.slice(1)}`;

export function ClearAfterLabel({
  clearAfter,
  current,
}: {
  readonly clearAfter: ClearAfter | null;
  readonly current: Date | null;
}) {
  const { now } = useChatDirectory();
  const zone = localTimeZone();
  if (clearAfter === null) {
    return (
      <span>
        {current === null
          ? CLEAR_AFTER_LABEL.never
          : capitalised(untilLabel(current, now, zone))}
      </span>
    );
  }
  const at = statusExpiresAt(clearAfter, now, zone);
  return (
    <span className="flex-1 text-left">
      {CLEAR_AFTER_LABEL[clearAfter]}
      {at === null || clearAfter === "week" ? "" : ` · ${chatClock(at, zone)}`}
    </span>
  );
}
