import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";

export function BroadcastInline({ inline }: InlineProps<"Broadcast">) {
  return <InlineRef tone="attention">@{inline.range}</InlineRef>;
}
