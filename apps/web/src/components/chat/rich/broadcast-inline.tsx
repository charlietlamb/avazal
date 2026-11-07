import { mentionClass } from "@avazal/ui/lib/text/mention";
import type { InlineProps } from "@/components/chat/rich/inline-props";

export function BroadcastInline({ inline }: InlineProps<"Broadcast">) {
  return <span className={mentionClass("attention")}>@{inline.range}</span>;
}
