import { use } from "react";
import { LinkContextMenu } from "@/components/chat/message/link-context-menu";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { LinkPill } from "@/components/chat/rich/links/link-pill";
import { TextLink } from "@/components/chat/rich/links/text-link";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

export function LinkInline({ inline }: InlineProps<"Link">) {
  const { state } = use(RichTextContext);
  return (
    <LinkContextMenu key={inline.url} url={inline.url}>
      {state.links === "text" && inline.text ? (
        <TextLink inline={inline} />
      ) : (
        <LinkPill inline={inline} />
      )}
    </LinkContextMenu>
  );
}
