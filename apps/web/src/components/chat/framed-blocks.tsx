import type { ProviderBlocks } from "@avazal/schema/chat/messages/message";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppBlocks } from "@/components/chat/app-blocks";
import { AttachmentSource } from "@/components/chat/attachment-source";
import { ColorBarCard } from "@/components/chat/color-bar-card";

export function FramedBlocks({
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
    <ColorBarCard color={frame.color}>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {frame.source === null ? null : (
          <AttachmentSource iconUrl={frame.iconUrl} label={frame.source} />
        )}
        <AppBlocks blocks={blocks} />
      </div>
    </ColorBarCard>
  );
}
