import { QuoteBar } from "@avazal/ui/components/quote-bar";
import type { RichBlockProps } from "@/components/chat/rich/block-props";
import { Inlines } from "@/components/chat/rich/inlines";

export function QuoteBlock({ block }: RichBlockProps<"Quote">) {
  return (
    <blockquote className="flex gap-3 py-0.5 text-ink-muted">
      <QuoteBar />
      <span className="whitespace-pre-wrap">
        <Inlines inlines={block.inlines} />
      </span>
    </blockquote>
  );
}
