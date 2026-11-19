import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { SheetInline } from "@/components/tasks/table/sheet-inline";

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
      {lineOf(rich).map((inline, index) => (
        <SheetInline inline={inline} key={`${inline._tag}:${index}`} />
      ))}
    </span>
  );
}
