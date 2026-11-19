import type { BlockRun } from "@/chat/app-content/card-layout";
import { BlockView } from "@/components/chat/blocks/block-view";

export function BlockList({ blocks, start }: BlockRun) {
  return blocks.map((block, offset) => (
    <BlockView
      block={block}
      id={`block:${start + offset}`}
      key={`${block.kind}:${start + offset}`}
    />
  ));
}
