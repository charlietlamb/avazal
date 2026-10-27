import { stampTime } from "@/chat/chat-time";
import { useChatDirectory } from "@/components/chat/chat-context";

export function EditedMark({ at }: { readonly at: Date }) {
  const { now } = useChatDirectory();
  return (
    <span
      className="shrink-0 text-ink-subtle text-xs"
      title={`Edited ${stampTime(at, now)}`}
    >
      (edited)
    </span>
  );
}
