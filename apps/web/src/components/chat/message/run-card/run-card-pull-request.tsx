import type { PullRequestPart } from "@avazal/schema/agents/runs/transcript";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { GitPullRequestIcon } from "@phosphor-icons/react";

const ICON: Readonly<Record<PullRequestPart["state"], string>> = {
  open: "text-success",
  merged: "text-brand-text",
  closed: "text-ink-faint",
};

export function RunCardPullRequest({
  part,
}: {
  readonly part: PullRequestPart;
}) {
  return (
    <a
      className={cn(
        "relative z-10 flex h-9.5 items-center gap-2.5 rounded-sm bg-alpha-4 pr-1.5 pl-2.5 outline-none ring-1 ring-border ring-inset hover:bg-alpha-8",
        FOCUS_RING
      )}
      href={part.url}
      rel="noreferrer noopener"
      target="_blank"
    >
      <GitPullRequestIcon
        className={cn("size-3.5 shrink-0", ICON[part.state])}
      />
      <span className="min-w-0 flex-1 truncate font-medium text-ink text-label leading-4.5">
        {part.title ?? part.url}
      </span>
      {part.number === null ? null : (
        <span className="shrink-0 font-mono text-2xs text-ink-subtle tabular-nums">
          #{part.number}
        </span>
      )}
      <span
        className={buttonVariants({ variant: "default", size: "compact-xs" })}
      >
        Review
      </span>
    </a>
  );
}
