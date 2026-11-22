import type { PullRequestPart } from "@avazal/schema/agents/runs/transcript";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { GitPullRequestIcon } from "@phosphor-icons/react";

export function PanePullRequest({
  agent,
  ended,
  part,
}: {
  readonly agent: string;
  readonly ended: boolean;
  readonly part: PullRequestPart | undefined;
}) {
  if (part === undefined) {
    return (
      <p className="text-ink-faint text-label">
        {ended ? "None" : `None yet — appears here when ${agent} opens one`}
      </p>
    );
  }
  return (
    <a
      className={cn(
        "flex h-9.5 items-center gap-2 rounded-lg px-2.5 text-label shadow-[inset_0_0_0_0.5px_var(--color-edge)] outline-none hover:bg-alpha-4",
        FOCUS_RING
      )}
      href={part.url}
      rel="noreferrer noopener"
      target="_blank"
    >
      <GitPullRequestIcon
        className={cn(
          "size-3.5 shrink-0",
          part.state === "open" ? "text-success" : "text-icon"
        )}
      />
      <span className="min-w-0 flex-1 truncate font-medium text-ink">
        {part.title ?? part.url}
      </span>
      {part.number === null ? null : (
        <span className="shrink-0 font-mono text-ink-faint text-xs">
          #{part.number}
        </span>
      )}
    </a>
  );
}
