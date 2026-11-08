import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { PlainText } from "@/components/mail/message/content/plain-text";
import { QuotedToggle } from "@/components/mail/message/content/quoted-toggle";
import { TextBlocks } from "@/components/mail/message/content/text-blocks";
import { splitMessageText } from "@/mail/email/text/message-text";

const TEXT =
  "whitespace-pre-wrap text-sm leading-5.5 [overflow-wrap:anywhere] [unicode-bidi:plaintext]";

export function MessagePlain({ text }: { readonly text: string }) {
  const { body, signature, quoted } = splitMessageText(text);
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2.5" data-testid="message-plain">
      {body ? (
        <div
          className={cn(TEXT, "text-ink-body")}
          data-testid="message-text"
          dir="auto"
        >
          <TextBlocks text={body} />
        </div>
      ) : null}
      {signature ? (
        <div
          className={cn(TEXT, "not-first:mt-3 text-ink-muted")}
          data-testid="message-signature"
          dir="auto"
        >
          <PlainText text={signature} />
        </div>
      ) : null}
      {quoted ? (
        <>
          <QuotedToggle
            onToggle={() => setShown((current) => !current)}
            shown={shown}
          />
          {shown ? (
            <blockquote
              className={cn(
                TEXT,
                "border-ring-line border-l-2 py-0.5 pl-3.5 text-ink-muted"
              )}
              dir="auto"
            >
              <PlainText text={quoted} />
            </blockquote>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
