import { cn } from "@avazal/ui/lib/utils";
import { MESSAGE_TEXT } from "@/components/mail/message/content/message-text-style";
import { PlainText } from "@/components/mail/message/content/plain-text";
import { TextBlocks } from "@/components/mail/message/content/text-blocks";
import type { MessageText } from "@/mail/email/text/message-text";

export function MessagePlain({
  parts: { body, signature },
}: {
  readonly parts: MessageText;
}) {
  return (
    <div className="flex flex-col" data-testid="message-plain">
      {body ? (
        <div
          className={cn(MESSAGE_TEXT, "text-ink-body")}
          data-testid="message-text"
          dir="auto"
        >
          <TextBlocks text={body} />
        </div>
      ) : null}
      {signature ? (
        <div
          className={cn(MESSAGE_TEXT, "not-first:mt-2.5 text-ink-muted")}
          data-testid="message-signature"
          dir="auto"
        >
          <PlainText text={signature} />
        </div>
      ) : null}
    </div>
  );
}
