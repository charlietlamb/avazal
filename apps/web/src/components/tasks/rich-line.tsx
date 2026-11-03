import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { Inlines } from "@/components/chat/rich/inlines";

const SPACE: Inline = { _tag: "Text", text: " " };

const blockInlines = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List"
    ? block.items.flatMap((item) => [...item, SPACE])
    : block.inlines;

const lineOf = (rich: RichText): readonly Inline[] =>
  rich.blocks.flatMap((block, index) =>
    index === 0 ? blockInlines(block) : [SPACE, ...blockInlines(block)]
  );

export function RichLine({
  className,
  rich,
}: {
  readonly className?: string;
  readonly rich: RichText;
}) {
  return (
    <span className={cn("min-w-0 truncate", className)}>
      <Inlines inlines={lineOf(rich)} />
    </span>
  );
}
