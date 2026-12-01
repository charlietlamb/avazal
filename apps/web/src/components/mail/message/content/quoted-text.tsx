import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { monthDay } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { MESSAGE_TEXT } from "@/components/mail/message/content/message-text-style";
import { PlainText } from "@/components/mail/message/content/plain-text";
import { QuotedToggle } from "@/components/mail/message/content/quoted-toggle";
import { senderLabel } from "@/mail/people";

export function QuotedText({
  from,
  onHide,
  text,
}: {
  readonly from: ThreadMessage | null;
  readonly onHide: () => void;
  readonly text: string;
}) {
  return (
    <>
      <div className="mt-3 flex flex-col items-start gap-1.5 border-tab-edge border-l-2 pl-3">
        {from ? (
          <p className="text-ink-faint text-xs leading-4">
            {senderLabel(from)} · {monthDay(from.sentAt)}
          </p>
        ) : null}
        <blockquote className={cn(MESSAGE_TEXT, "text-ink-muted")} dir="auto">
          <PlainText text={text} />
        </blockquote>
      </div>
      <QuotedToggle
        className="mt-2 self-start"
        onToggle={onHide}
        shown
      />
    </>
  );
}
