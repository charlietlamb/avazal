import type { TextPart as Text } from "@avazal/schema/agents/runs/transcript";
import { paragraphsOf } from "@/agents/run-inline";
import { InlineText } from "@/components/agents/thread/inline-text";

function Caret() {
  return (
    <span
      aria-hidden="true"
      className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse bg-ink-muted motion-reduce:animate-none"
      data-caret=""
    />
  );
}

export function TextPart({ part }: { readonly part: Text }) {
  const paragraphs = paragraphsOf(part.text);
  const last = paragraphs.length - 1;
  return (
    <div className="flex flex-col gap-2.5 text-ink-body text-label leading-5.5">
      {paragraphs.map((paragraph, index) => (
        <p className="whitespace-pre-wrap break-words" key={paragraph}>
          <InlineText text={paragraph} />
          {part.streaming && index === last ? <Caret /> : null}
        </p>
      ))}
      {paragraphs.length === 0 && part.streaming ? (
        <p>
          <Caret />
        </p>
      ) : null}
    </div>
  );
}
