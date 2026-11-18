import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { HoverPreview } from "@avazal/ui/components/overlays/preview-card";
import { SenderCard } from "@/components/mail/message/sender-card";
import { type Owner, senderLabel } from "@/mail/people";

export function MessageSender({
  message,
  owner,
}: {
  readonly message: ThreadMessage;
  readonly owner: Owner;
}) {
  return (
    <HoverPreview
      card={<SenderCard message={message} owner={owner} />}
      className="w-80"
      trigger={<span dir="auto" />}
    >
      {senderLabel(message)}
    </HoverPreview>
  );
}
