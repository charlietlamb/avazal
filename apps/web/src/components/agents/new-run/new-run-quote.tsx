import { sourceLabel } from "@/agents/agent-labels";
import type { RunContext } from "@/agents/use-new-run";

export function NewRunQuote({ context }: { readonly context: RunContext }) {
  const quote = context.quote.trim();
  return (
    <figure className="mx-4 mt-3.5 flex flex-col gap-0.5 border-edge border-l-2 pl-2.5 text-xs">
      <figcaption className="truncate text-ink-subtle">
        {sourceLabel(context.source)}
      </figcaption>
      {quote === "" ? null : (
        <blockquote className="line-clamp-2 break-words text-ink-muted">
          {quote}
        </blockquote>
      )}
    </figure>
  );
}
