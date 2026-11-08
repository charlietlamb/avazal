import type { Member } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import { avatarSource } from "@/chat/avatar-source";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function MemberPhoto({
  className,
  member,
  width,
}: {
  readonly className: string;
  readonly member: Member;
  readonly width: number;
}) {
  return (
    <ContactAvatar
      className={cn("shrink-0 rounded-lg font-medium text-monogram", className)}
      email={member.externalId}
      image={avatarSource(member, width)}
      name={member.name}
      size={20}
    />
  );
}
