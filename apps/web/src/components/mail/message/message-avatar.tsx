import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { useContactPhoto } from "@/contacts/use-contact-photo";
import { messageSender } from "@/mail/people";

export function MessageAvatar({
  message,
}: {
  readonly message: ThreadMessage;
}) {
  const image = useContactPhoto(message.fromEmail);
  return (
    <ContactAvatar
      className="mt-px rounded-md"
      email={message.fromEmail}
      image={image}
      name={messageSender(message)}
      owner={message.fromOwner}
      size={32}
    />
  );
}
