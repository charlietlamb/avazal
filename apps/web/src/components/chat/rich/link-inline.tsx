import { LinkContextMenu } from "@/components/chat/link-context-menu";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { LinkPill } from "@/components/chat/rich/link-pill";

export function LinkInline({ inline }: InlineProps<"Link">) {
  return (
    <LinkContextMenu url={inline.url}>
      <LinkPill inline={inline} />
    </LinkContextMenu>
  );
}
