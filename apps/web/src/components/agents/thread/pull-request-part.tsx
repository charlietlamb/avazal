import type { PullRequestPart as PullRequest } from "@avazal/schema/agents/runs/transcript";
import { Badge } from "@avazal/ui/components/badge/badge";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { GitPullRequestIcon } from "@phosphor-icons/react";

const STATE: Readonly<
  Record<PullRequest["state"], { label: string; tone: StatusTone }>
> = {
  open: { label: "Open", tone: "ok" },
  merged: { label: "Merged", tone: "neutral" },
  closed: { label: "Closed", tone: "warning" },
};

export function PullRequestPart({ part }: { readonly part: PullRequest }) {
  const state = STATE[part.state];
  return (
    <a
      className="flex h-10 items-center gap-2.5 rounded-lg border border-border px-3 text-label outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/40"
      href={part.url}
      rel="noreferrer noopener"
      target="_blank"
    >
      <GitPullRequestIcon className="size-4 shrink-0 text-icon" />
      <span className="min-w-0 flex-1 truncate font-medium text-ink">
        {part.title ?? part.url}
      </span>
      {part.number === null ? null : (
        <span className="shrink-0 text-ink-faint text-xs tabular-nums">
          #{part.number}
        </span>
      )}
      <Badge variant="status">
        <Badge.Dot tone={state.tone} />
        {state.label}
      </Badge>
    </a>
  );
}
