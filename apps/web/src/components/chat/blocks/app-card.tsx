import type { BlockFrame } from "@avazal/schema/chat/messages/message";
import type { AppBlock } from "@/chat/app-content/app-content";
import { cardLayout } from "@/chat/app-content/card-layout";
import { AppBlocks } from "@/components/chat/blocks/app-blocks";
import { BlockList } from "@/components/chat/blocks/block-list";
import { BlocksColumn } from "@/components/chat/blocks/blocks-column";
import { FrameSource } from "@/components/chat/blocks/frame-source";
import { FramedBlocks } from "@/components/chat/blocks/framed-blocks";

const SECTION =
  "flex flex-col gap-2.5 border-border not-first:border-t px-3.5 py-3";

export function AppCard({
  blocks,
  frame = null,
}: {
  readonly blocks: readonly AppBlock[];
  readonly frame?: typeof BlockFrame.Type | null;
}) {
  const layout = cardLayout(blocks);
  if (layout === null) {
    return frame === null ? (
      <AppBlocks blocks={blocks} />
    ) : (
      <FramedBlocks blocks={blocks} frame={frame} />
    );
  }
  return (
    <BlocksColumn>
      <div
        className="flex flex-col overflow-hidden rounded-lg bg-alpha-4 ring-1 ring-border ring-inset"
        data-app-card=""
      >
        {frame?.source == null ? null : (
          <div className={SECTION}>
            <FrameSource frame={frame} source={frame.source} />
          </div>
        )}
        {layout.sections.map((section) => (
          <div className={SECTION} key={`section:${section.start}`}>
            <BlockList {...section} />
          </div>
        ))}
      </div>
      <BlockList {...layout.footer} />
    </BlocksColumn>
  );
}
