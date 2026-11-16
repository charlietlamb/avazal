import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { PreviewInline } from "@/components/chat/rich/inline/preview-inline";

export function PreviewText({ content }: { readonly content: RichText }) {
  const lines = content.blocks.flatMap((block) =>
    block._tag === "List" ? block.items : [block.inlines]
  );
  return lines.map((inlines, line) => (
    <span key={line}>
      {line === 0 ? null : " "}
      {inlines.map((inline, index) => (
        <PreviewInline inline={inline} key={index} />
      ))}
    </span>
  ));
}
