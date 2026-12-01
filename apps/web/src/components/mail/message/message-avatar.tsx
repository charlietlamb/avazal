import type { ThreadMessage } from "@avazal/schema/mail/ai";
import type { AvatarSize } from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { useContactPhoto } from "@/contacts/use-contact-photo";
import { messageSender } from "@/mail/people";

export function MessageAvatar({
  className,
  message,
  size = 32,
}: {
  readonly className?: string;
  readonly message: ThreadMessage;
  readonly size?: AvatarSize;
}) {
  const image = useContactPhoto(message.fromEmail);
  return (
    <ContactAvatar
      className={cn("rounded-md", className)}
      email={message.fromEmail}
      image={image}
      name={messageSender(message)}
      owner={message.fromOwner}
      size={size}
    />
  );
}
