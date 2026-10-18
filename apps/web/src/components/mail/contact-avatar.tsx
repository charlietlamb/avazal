import type { Contact } from "@avazal/schema/mail";
import { Avatar, AvatarFallback } from "@avazal/ui/components/avatar";
import { initials } from "@avazal/ui/lib/initials";
import { cn } from "@avazal/ui/lib/utils";
import { avatarTone } from "@/mail/avatar-tone";
import { mailClient } from "@/mail/mail-queries";

const SIZES = {
  xs: "size-4 text-[8px] leading-[10px]",
  sm: "size-5 text-[9px] leading-3",
  md: "size-7 text-[11px] leading-[14px]",
} as const;

export function ContactAvatar({
  contact,
  size = "sm",
  className,
}: {
  readonly contact: Contact;
  readonly size?: keyof typeof SIZES;
  readonly className?: string;
}) {
  return (
    <Avatar className={cn("after:hidden", SIZES[size], className)}>
      <AvatarFallback
        className={cn(
          "font-semibold text-[length:inherit] leading-[inherit]",
          avatarTone(contact, mailClient.self)
        )}
      >
        {initials(contact.name, contact.email)}
      </AvatarFallback>
    </Avatar>
  );
}
