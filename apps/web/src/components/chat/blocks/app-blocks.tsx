import { cn } from "@avazal/ui/lib/utils";
import type { AppBlock } from "@/chat/app-content/app-content";
import { ActionScopeProvider } from "@/components/chat/blocks/block-actions";
import { BlockView } from "@/components/chat/blocks/block-view";

export function AppBlocks({
  blocks,
  className,
}: {
  readonly blocks: readonly AppBlock[];
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-160 max-w-full flex-col gap-2.5",
        blocks[0]?.kind === "issue" && "w-170",
        className
      )}
    >
      <ActionScopeProvider>
        {blocks.map((block, index) => (
          <BlockView
            block={block}
            id={`block:${index}`}
            key={`${block.kind}:${index}`}
          />
        ))}
      </ActionScopeProvider>
    </div>
  );
}
