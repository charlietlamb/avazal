import type { TextPart as Text } from "@avazal/schema/agents/runs/transcript";
import { Markdown } from "@/components/agents/thread/markdown";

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
  const caret = part.streaming ? <Caret /> : undefined;
  return (
    <div className="flex flex-col gap-2.5 text-ink-body text-label leading-5.5">
      {part.text.trim() === "" ? (
        <p>{caret}</p>
      ) : (
        <Markdown tail={caret} text={part.text} />
      )}
    </div>
  );
}
