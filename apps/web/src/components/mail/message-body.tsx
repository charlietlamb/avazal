import type { Message } from "@avazal/schema/mail";
import { ForwardedBlock } from "@/components/mail/forwarded-block";
import { MessageQuoted } from "@/components/mail/message-quoted";

export function MessageBody({ message }: { readonly message: Message }) {
  return (
    <>
      {message.body.map((paragraph) => (
        <p className="text-[14px] text-ink-body leading-[22px]" key={paragraph}>
          {paragraph}
        </p>
      ))}
      {message.signature ? (
        <p className="text-[14px] text-ink-body leading-[22px]">
          {message.signature}
        </p>
      ) : null}
      {message.forwarded ? (
        <ForwardedBlock forwarded={message.forwarded} />
      ) : null}
      {message.quoted ? (
        <MessageQuoted quoted={message.quoted} threadId={message.threadId} />
      ) : null}
    </>
  );
}
