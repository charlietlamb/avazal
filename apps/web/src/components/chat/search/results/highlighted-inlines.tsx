import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { searchInlines } from "@/chat/search/search-highlight";
import { RichInline } from "@/components/chat/rich/inline/rich-inline";
import { HighlightedText } from "@/components/chat/search/results/highlighted-text";

export function HighlightedInlines({
  content,
  terms,
}: {
  readonly content: RichText;
  readonly terms: readonly string[];
}) {
  return searchInlines(content).map((inline, index) => {
    const key = `${inline._tag}:${index}`;
    switch (inline._tag) {
      case "Text":
        return <HighlightedText key={key} terms={terms} text={inline.text} />;
      case "Link":
        return (
          <span className="text-brand-text" key={key}>
            <HighlightedText terms={terms} text={inline.text ?? inline.url} />
          </span>
        );
      default:
        return <RichInline inline={inline} key={key} />;
    }
  });
}
