import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function MailboxTile({
  address,
  className,
}: {
  readonly address: string;
  readonly className: string;
}) {
  return (
    <ContactAvatar
      className={cn(
        "rounded-tile font-semibold text-[8px] leading-2.5",
        className
      )}
      email={address}
      name={address}
      size={16}
    />
  );
}
