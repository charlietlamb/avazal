import type { Message } from "@avazal/schema/mail";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { MessageBody } from "@/components/mail/message-body";
import { mailClient } from "@/mail/mail-queries";
import { messageTime } from "@/mail/mail-time";
import { recipientsLine } from "@/mail/message-people";

export function MessageSolo({ message }: { readonly message: Message }) {
  return (
    <>
      <section className="flex flex-col gap-3.5">
        <header className="flex items-center gap-2.5">
          <ContactAvatar contact={message.from} size="md" />
          <div className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="font-medium text-[13px] text-ink leading-4">
              {message.from.name}
            </span>
            <span className="truncate text-ink-faint text-xs leading-4">
              {recipientsLine(
                message,
                mailClient.self,
                (contact) => contact.name
              )}
            </span>
          </div>
          <time className="shrink-0 text-ink-muted text-xs leading-4">
            {messageTime(message.sentAt, mailClient.now())}
          </time>
        </header>
        <div className="flex flex-col gap-2.5 pl-[38px]">
          <MessageBody message={message} />
        </div>
      </section>
      {message.attachments.length > 0 ? (
        <div className="pl-[38px]">
          <MessageAttachments attachments={message.attachments} />
        </div>
      ) : null}
    </>
  );
}
