import { highlightSegments } from "@/chat/search/search-highlight";

export function TypedPrefix({
  terms,
  text,
}: {
  readonly terms: readonly string[];
  readonly text: string;
}) {
  return highlightSegments(text, terms).map((segment, index) =>
    segment.hit ? (
      <strong className="font-semibold" key={`hit:${index}`}>
        {segment.text}
      </strong>
    ) : (
      <span key={`text:${index}`}>{segment.text}</span>
    )
  );
}
