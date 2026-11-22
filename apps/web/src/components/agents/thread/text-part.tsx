import type { TextPart as Text } from "@avazal/schema/agents/runs/transcript";
import { useSmoothText } from "@/agents/use-smooth-text";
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
  const text = useSmoothText(part.text, part.streaming);
  const caret = part.streaming ? <Caret /> : undefined;
  return (
    <div className="flex flex-col gap-2.5 text-ink-body text-message leading-5.5">
      {text.trim() === "" ? (
        <p>{caret}</p>
      ) : (
        <Markdown tail={caret} text={text} />
      )}
    </div>
  );
}
