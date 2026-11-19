import type { AppBlock } from "@/chat/app-content/app-content";
import { BlockList } from "@/components/chat/blocks/block-list";
import { BlocksColumn } from "@/components/chat/blocks/blocks-column";

export function AppBlocks({
  blocks,
}: {
  readonly blocks: readonly AppBlock[];
}) {
  return (
    <BlocksColumn>
      <BlockList blocks={blocks} start={0} />
    </BlocksColumn>
  );
}
