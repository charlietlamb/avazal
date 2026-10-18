import type { Thread } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { mailClient } from "@/mail/mail-queries";
import { participantsSummary, selfLast } from "@/mail/message-people";

export function ParticipantsLine({ thread }: { readonly thread: Thread }) {
  const summary = participantsSummary(thread, mailClient.self);
  if (!summary) {
    return null;
  }
  return (
    <div className="-mt-2.5 flex items-center gap-2.5">
      <div className="flex">
        {selfLast(thread.participants, mailClient.self).map(
          (contact, index) => (
            <ContactAvatar
              className={cn("shadow-avatar-ring", index > 0 && "-ml-[5px]")}
              contact={contact}
              key={contact.email}
            />
          )
        )}
      </div>
      <p className="text-[13px] text-ink-muted leading-4">{summary}</p>
    </div>
  );
}
