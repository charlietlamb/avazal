import { MessageQuoted } from "@/components/mail/message-quoted";
import { splitMessageText } from "@/mail/message-text";

export function MessageBody({ text }: { readonly text: string }) {
  const { paragraphs, quoted } = splitMessageText(text);
  return (
    <>
      {paragraphs.map((paragraph, index) => (
        <p
          className="whitespace-pre-line text-[14px] text-ink-body leading-[22px] [overflow-wrap:anywhere]"
          key={`${index}:${paragraph.slice(0, 24)}`}
        >
          {paragraph}
        </p>
      ))}
      {quoted ? <MessageQuoted quoted={quoted} /> : null}
    </>
  );
}
