import { stampTime } from "@/chat/chat-time";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function EditedMark({ at }: { readonly at: Date }) {
  const { now } = useChatDirectory();
  return (
    <span
      className="shrink-0 text-ink-muted text-xs"
      title={`Edited ${stampTime(at, now)}`}
    >
      (edited)
    </span>
  );
}
