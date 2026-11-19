import type { BlockFrame } from "@avazal/schema/chat/messages/message";
import type { AppBlock } from "@/chat/app-content/app-content";
import { AppBlocks } from "@/components/chat/blocks/app-blocks";
import { ColorBarCard } from "@/components/chat/blocks/color-bar-card";
import { AttachmentSource } from "@/components/chat/files/attachment-source";

export function FramedBlocks({
  blocks,
  frame,
}: {
  readonly blocks: readonly AppBlock[];
  readonly frame: typeof BlockFrame.Type;
}) {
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
