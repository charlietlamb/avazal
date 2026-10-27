import { browserTimeZone } from "@avazal/schema/zoned-time";
import { clock12 } from "@avazal/ui/lib/time-label";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CLEAR_AFTER_LABEL,
  type ClearAfter,
  statusExpiresAt,
} from "@/components/chat/status/status-presets";
import { untilLabel } from "@/components/chat/status/status-time";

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
  const zone = browserTimeZone();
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
      {at === null || clearAfter === "week" ? "" : ` · ${clock12(at, zone)}`}
    </span>
  );
}
