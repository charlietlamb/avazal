import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { firstName } from "@/mail/compose/recipients/addresses";
import type { Sender } from "@/triggers/trigger-history";

export function MessageCell({
  className,
  sender,
  text,
}: {
  readonly className: string;
  readonly sender: Sender | null;
  readonly text: string;
}) {
  return (
    <span
      className={cn(
        "flex h-full min-w-0 flex-1 items-center gap-2 pr-3 text-label leading-4.5",
        className
      )}
    >
      {sender === null ? null : (
        <>
          <ContactAvatar
            className="rounded-tile"
            email={sender.id}
            image={sender.image}
            name={sender.name}
            size={18}
          />
          <span className="shrink-0 font-medium text-ink">
            {firstName(sender.name)}
          </span>
        </>
      )}
      <span className="min-w-0 flex-1 truncate text-ink-body">{text}</span>
    </span>
  );
}
