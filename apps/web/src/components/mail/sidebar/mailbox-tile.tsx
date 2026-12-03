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
        "rounded-tile font-semibold text-5xs",
        className
      )}
      email={address}
      name={address}
      size={16}
    />
  );
}
