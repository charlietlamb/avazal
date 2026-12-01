import { cn } from "@avazal/ui/lib/utils";
import { MESSAGE_TEXT } from "@/components/mail/message/content/message-text-style";
import { PlainText } from "@/components/mail/message/content/plain-text";

export function QuotedText({ text }: { readonly text: string }) {
  return (
    <blockquote
      className={cn(
        MESSAGE_TEXT,
        "mt-2 border-ring-line border-l-2 py-0.5 pl-3.5 text-ink-muted"
      )}
      dir="auto"
    >
      <PlainText text={text} />
    </blockquote>
  );
}
