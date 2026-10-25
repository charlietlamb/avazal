import type { Member } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";

export function MemberPhoto({
  className,
  member,
}: {
  readonly className: string;
  readonly member: Member;
}) {
  return (
    <ContactAvatar
      className={cn(
        "shrink-0 rounded-lg font-medium text-display-sm leading-none",
        className
      )}
      email={member.externalId}
      image={member.avatarUrl}
      name={member.name}
      size="sm"
    />
  );
}
