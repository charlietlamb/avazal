import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageTime() {
  const { actions, state } = useMessage();
  const { message } = state;
  const time = (
    <time dateTime={message.sentAt.toISOString()}>
      {clock12(message.sentAt)}
    </time>
  );
  if (actions === null) {
    return <span className="shrink-0 text-ink-faint text-xs">{time}</span>;
  }
  return (
    <button
      className={cn(
        "shrink-0 rounded-xs text-ink-faint text-xs underline-offset-2 outline-none hover:text-ink-muted hover:underline",
        FOCUS_RING
      )}
      onClick={() => actions.api.copyLink(message)}
      title="Copy link to message"
      type="button"
    >
      {time}
    </button>
  );
}
