import { styleClass } from "@avazal/ui/lib/text/text-style";
import type { SlackRun } from "@/ledger/features/event/slack-markup";

export function SlackInline({ run }: { readonly run: SlackRun }) {
  if (run.kind === "mention") {
    return <span className="font-semibold text-ink">{run.text}</span>;
  }
  if (run.kind === "link") {
    return (
      <a
        className="text-ink underline decoration-line-strong underline-offset-3 hover:decoration-ink"
        href={run.url}
        rel="noreferrer"
        target="_blank"
      >
        {run.text}
      </a>
    );
  }
  return <span className={styleClass(run.style) || undefined}>{run.text}</span>;
}
