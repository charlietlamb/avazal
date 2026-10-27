import { Pill } from "@avazal/ui/components/pill";
import type { InlineProps } from "@/components/chat/rich/inline-props";

export function BroadcastInline({ inline }: InlineProps<"Broadcast">) {
  return (
    <Pill className="px-1.5" tone="attention" variant="inline">
      @{inline.range}
    </Pill>
  );
}
