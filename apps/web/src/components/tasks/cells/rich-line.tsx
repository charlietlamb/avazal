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

/* In the pane each Slack block keeps its own line, as the editor shows it. */
function RichLines({
  className,
  rich,
}: {
  readonly className?: string;
  readonly rich: RichText;
}) {
  return (
    <span className={cn("flex min-w-0 flex-col", className)}>
      {rich.blocks.map((block, row) => (
        <span
          className="min-h-5 whitespace-pre-wrap [overflow-wrap:anywhere]"
          key={`${block._tag}:${row}`}
        >
          {blockInlines(block).map((inline, index) => (
            <SheetInline inline={inline} key={`${inline._tag}:${index}`} />
          ))}
        </span>
      ))}
    </span>
  );
}

export function RichLine({
  className,
  lines = false,
  rich,
}: {
  readonly className?: string;
  readonly lines?: boolean;
  readonly rich: RichText;
}) {
  if (lines) {
    return <RichLines className={className} rich={rich} />;
  }
  return (
    <span className={cn("min-w-0 truncate", className)}>
      {lineOf(rich).map((inline, index) => (
        <SheetInline inline={inline} key={`${inline._tag}:${index}`} />
      ))}
    </span>
  );
}
