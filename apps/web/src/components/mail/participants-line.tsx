import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import {
  messageSender,
  participants,
  participantsSummary,
} from "@/mail/people";

export function ParticipantsLine({
  messages,
}: {
  readonly messages: readonly ThreadMessage[];
}) {
  return (
    <div className="-mt-2.5 flex items-center gap-2.5" data-participants>
      <div className="flex">
        {participants(messages).map((message, index) => (
          <ContactAvatar
            className={cn("shadow-avatar-ring", index > 0 && "-ml-[5px]")}
            email={message.fromEmail}
            key={message.fromEmail}
            name={messageSender(message)}
          />
        ))}
      </div>
      <p className="truncate text-[13px] text-ink-muted leading-4">
        {participantsSummary(messages)}
      </p>
    </div>
  );
}
