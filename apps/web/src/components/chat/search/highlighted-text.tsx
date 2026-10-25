import { highlightSegments } from "@/chat/search-highlight";

export function HighlightedText({
  terms,
  text,
}: {
  readonly terms: readonly string[];
  readonly text: string;
}) {
  return highlightSegments(text, terms).map((segment, index) =>
    segment.hit ? (
      <mark
        className="rounded-xs bg-alpha-8 px-0.5 text-ink"
        key={`hit:${index}`}
      >
        {segment.text}
      </mark>
    ) : (
      <span key={`text:${index}`}>{segment.text}</span>
    )
  );
}
