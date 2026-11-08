import { LinkContextMenu } from "@/components/chat/message/link-context-menu";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { LinkPill } from "@/components/chat/rich/links/link-pill";

export function LinkInline({ inline }: InlineProps<"Link">) {
  return (
    <LinkContextMenu url={inline.url}>
      <LinkPill inline={inline} />
    </LinkContextMenu>
  );
}
