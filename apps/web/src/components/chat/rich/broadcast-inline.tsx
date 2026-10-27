import { cn } from "@avazal/ui/lib/utils";
import { inlinePillClass } from "@/components/chat/inline-pill";
import type { InlineProps } from "@/components/chat/rich/inline-props";

export function BroadcastInline({ inline }: InlineProps<"Broadcast">) {
  return (
    <span className={cn(inlinePillClass("attention"), "px-1.5")}>
      @{inline.range}
    </span>
  );
}
