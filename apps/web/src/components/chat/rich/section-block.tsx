import type { RichBlockProps } from "@/components/chat/rich/block-props";
import { Inlines } from "@/components/chat/rich/inlines";

export function SectionBlock({ block }: RichBlockProps<"Section">) {
  return (
    <p className="whitespace-pre-wrap">
      <Inlines inlines={block.inlines} />
    </p>
  );
}
