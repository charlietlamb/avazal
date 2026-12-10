import type { BlockFrame } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { AppBlock } from "@/chat/app-content/app-content";
import { cardLayout, isActions } from "@/chat/app-content/card-layout";
import { AppBlocks } from "@/components/chat/blocks/app-blocks";
import { BlockList } from "@/components/chat/blocks/block-list";
import { BlocksColumn } from "@/components/chat/blocks/blocks-column";
import { FramedBlocks } from "@/components/chat/blocks/framed-blocks";
import {
  AttachmentSource,
  CARD_SURFACE,
} from "@/components/chat/files/attachment-source";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

const CARD_TEXT = { state: { jumbo: false, links: "text" } } as const;

const SECTION = "flex flex-col gap-2.5 border-border not-first:border-t";

const BODY = "px-3.5 py-3";

const FOOTER = "bg-fill-footer px-3.5 py-2.5";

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
      <FramedBlocks frame={frame}>
        <AppBlocks blocks={blocks} />
      </FramedBlocks>
    );
  }
  return (
    <BlocksColumn>
      <RichTextContext value={CARD_TEXT}>
        <div
          className={cn(CARD_SURFACE, "flex-col overflow-hidden")}
          data-app-card=""
        >
          {layout.sections.map((section, index) => (
            <div
              className={cn(
                SECTION,
                isActions(section.blocks[0]) ? FOOTER : BODY
              )}
              key={`section:${section.start}`}
            >
              {index === 0 && frame?.source != null ? (
                <AttachmentSource
                  color={frame.color}
                  iconUrl={frame.iconUrl}
                  label={frame.source}
                />
              ) : null}
              <BlockList {...section} />
            </div>
          ))}
        </div>
      </RichTextContext>
      <BlockList {...layout.footer} />
    </BlocksColumn>
  );
}
