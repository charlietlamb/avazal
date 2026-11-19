import type { AppBlock } from "@/chat/app-content/app-content";
import { cardLayout } from "@/chat/app-content/card-layout";
import { AppBlocks } from "@/components/chat/blocks/app-blocks";
import { BlockList } from "@/components/chat/blocks/block-list";
import { BlocksColumn } from "@/components/chat/blocks/blocks-column";

export function AppCard({ blocks }: { readonly blocks: readonly AppBlock[] }) {
  const layout = cardLayout(blocks);
  if (layout === null) {
    return <AppBlocks blocks={blocks} />;
  }
  return (
    <BlocksColumn>
      <div
        className="flex flex-col overflow-hidden rounded-lg bg-alpha-4 ring-1 ring-border ring-inset"
        data-app-card=""
      >
        {layout.sections.map((section) => (
          <div
            className="flex flex-col gap-2.5 border-border not-first:border-t px-3.5 py-3"
            key={`section:${section.start}`}
          >
            <BlockList {...section} />
          </div>
        ))}
      </div>
      <BlockList {...layout.footer} />
    </BlocksColumn>
  );
}
