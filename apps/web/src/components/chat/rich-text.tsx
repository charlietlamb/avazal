import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { RichInline } from "@/components/chat/rich-inline";

const INDENT = ["", "ml-4", "ml-8", "ml-12"] as const;

function Inlines({ inlines }: { readonly inlines: readonly Inline[] }) {
  return inlines.map((inline, index) => (
    <RichInline inline={inline} key={`${inline._tag}:${index}`} />
  ));
}

function Block({ block }: { readonly block: RichTextBlock }) {
  switch (block._tag) {
    case "Section":
      return (
        <p className="whitespace-pre-wrap">
          <Inlines inlines={block.inlines} />
        </p>
      );
    case "Quote":
      return (
        <blockquote className="flex gap-2.5 text-ink-secondary">
          <span className="w-0.5 shrink-0 rounded-full bg-edge" />
          <span className="whitespace-pre-wrap">
            <Inlines inlines={block.inlines} />
          </span>
        </blockquote>
      );
    case "Code":
      return (
        <pre className="w-full max-w-140 overflow-x-auto whitespace-pre-wrap rounded-control bg-raised px-3 py-2 font-mono text-ink-secondary text-xs leading-4.5 ring-1 ring-border ring-inset">
          <Inlines inlines={block.inlines} />
        </pre>
      );
    default: {
      const List = block.style === "ordered" ? "ol" : "ul";
      return (
        <List
          className={cn(
            "flex flex-col pl-4.5",
            INDENT[Math.min(block.indent, INDENT.length - 1)],
            block.style === "ordered" ? "list-decimal" : "list-disc"
          )}
          start={
            block.style === "ordered" ? (block.offset ?? 0) + 1 : undefined
          }
        >
          {block.items.map((item, index) => (
            <li key={`item:${index}`}>
              <Inlines inlines={item} />
            </li>
          ))}
        </List>
      );
    }
  }
}

export function RichTextView({
  className,
  content,
}: {
  readonly className?: string;
  readonly content: RichText;
}) {
  return (
    <div
      className={cn("flex flex-col gap-1 text-ink-body text-label", className)}
    >
      {content.blocks.map((block, index) => (
        <Block block={block} key={`${block._tag}:${index}`} />
      ))}
    </div>
  );
}
