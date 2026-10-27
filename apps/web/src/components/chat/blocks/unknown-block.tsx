import type { BlockProps } from "@/components/chat/blocks/block-props";
import { ChartIcon } from "@/components/chat/chat-icons";
import { LinkOutLabel } from "@/components/chat/link-out-label";

export function UnknownBlock({ block }: BlockProps<"unknown">) {
  return (
    <div className="flex h-9 items-center gap-2 rounded-md px-2.5 ring-1 ring-border ring-inset">
      <ChartIcon className="text-ink-subtle" />
      <span className="flex-1 text-ink-muted text-xs">
        {block.label} Avazal can't show yet
      </span>
      <LinkOutLabel className="text-2xs" />
    </div>
  );
}
