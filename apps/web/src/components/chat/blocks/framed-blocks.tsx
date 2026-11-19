import type { ProviderBlocks } from "@avazal/schema/chat/messages/message";
import { formsCard } from "@/chat/app-content/card-layout";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppBlocks } from "@/components/chat/blocks/app-blocks";
import { AppCard } from "@/components/chat/blocks/app-card";
import { ColorBarCard } from "@/components/chat/blocks/color-bar-card";
import { AttachmentSource } from "@/components/chat/files/attachment-source";

export function FramedBlocks({
  attachment,
}: {
  readonly attachment: typeof ProviderBlocks.Type;
}) {
  const blocks = APP_CONTENT[attachment.provider](attachment.payload);
  const frame = attachment.frame ?? null;
  if (frame === null || formsCard(blocks)) {
    return <AppCard blocks={blocks} frame={frame} />;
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
