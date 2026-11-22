import type { RichBlockProps } from "@/components/chat/rich/blocks/block-props";
import { Inlines } from "@/components/chat/rich/inline/inlines";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

const JUMBO = { state: { jumbo: true, links: "pill" } } as const;

export function JumboSection({ block }: RichBlockProps<"Section">) {
  return (
    <RichTextContext value={JUMBO}>
      <p className="flex flex-wrap gap-1">
        <Inlines inlines={block.inlines} />
      </p>
    </RichTextContext>
  );
}
