import type { Attachment, ProviderBlocks } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppBlocks } from "@/components/chat/app-blocks";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";
import { ColorBar, LegacyCard } from "@/components/chat/legacy-card";
import { MessageShare } from "@/components/chat/message-share";
import { UnfurlCard } from "@/components/chat/unfurl-card";

function FramedBlocks({
  attachment,
}: {
  readonly attachment: typeof ProviderBlocks.Type;
}) {
  const blocks = APP_CONTENT[attachment.provider](attachment.payload);
  const frame = attachment.frame ?? null;
  if (frame === null) {
    return <AppBlocks blocks={blocks} />;
  }
  return (
    <div
      className={cn(
        ATTACHMENT_CARD,
        "relative gap-1",
        frame.color !== null && "pl-3.5"
      )}
    >
      {frame.source === null ? null : (
        <AttachmentSource iconUrl={frame.iconUrl} label={frame.source} />
      )}
      <AppBlocks blocks={blocks} />
      <ColorBar color={frame.color} />
    </div>
  );
}

export function ChatAttachment({
  attachment,
}: {
  readonly attachment: Attachment;
}) {
  switch (attachment._tag) {
    case "Unfurl":
      return <UnfurlCard unfurl={attachment} />;
    case "Card":
      return <LegacyCard card={attachment} />;
    case "MessageShare":
      return <MessageShare share={attachment} />;
    default:
      return <FramedBlocks attachment={attachment} />;
  }
}
