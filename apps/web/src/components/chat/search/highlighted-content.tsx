import type { RichText } from "@avazal/schema/chat-rich-text";
import { HighlightedInlines } from "@/components/chat/search/highlighted-inlines";

export function HighlightedContent({
  content,
  terms,
}: {
  readonly content: RichText;
  readonly terms: readonly string[];
}) {
  return (
    <p className="line-clamp-3 text-ink-body text-label">
      <HighlightedInlines content={content} terms={terms} />
    </p>
  );
}
