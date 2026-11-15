import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { latestPart, summaryLine } from "@avazal/schema/agents/runs/describe";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunCardPullRequest } from "@/components/chat/message/run-card/run-card-pull-request";
import { RunStatusLabel } from "@/objects/runs/run-status-label";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

export function RunCardSettled({
  ref,
  run,
  state,
  transcript,
}: {
  readonly ref: Ref<HTMLDivElement>;
  readonly run: RunView;
  readonly state: RunState;
  readonly transcript: Transcript | undefined;
}) {
  const openRun = useRunLinkClick(run.id);
  const pullRequest =
    transcript === undefined
      ? undefined
      : latestPart(transcript, "PullRequest");
  return (
    <div
      className="mt-2 flex max-w-xl flex-col gap-2.5 rounded-md bg-fill-card pt-3 pr-2.5 pb-2.5 pl-3.5 text-xs ring-1 ring-border ring-inset"
      data-run-card={run.id}
      data-run-state={state}
      ref={ref}
    >
      {transcript === undefined ? null : (
        <p className="line-clamp-2 font-medium text-ink text-sm leading-5">
          {summaryLine(transcript)}
        </p>
      )}
      {pullRequest === undefined ? null : (
        <RunCardPullRequest part={pullRequest} />
      )}
      <div className="flex h-5.5 min-w-0 items-center gap-1.5">
        <AgentMark harness={run.harness} />
        <span className="text-ink-muted">{HARNESS_INFO[run.harness].name}</span>
        {run.target === null ? null : (
          <span className="min-w-0 truncate font-mono text-2xs text-ink-subtle">
            {run.target.label}
          </span>
        )}
        <RunStatusLabel
          className="text-ink-subtle"
          from={transcript?.startedAt ?? run.createdAt}
          settledAt={transcript?.updatedAt ?? run.updatedAt}
          size={12}
          state={state}
        />
        <Link
          className={cn(
            buttonVariants({
              variant: pullRequest === undefined ? "soft" : "quiet",
              size: "compact-xs",
            }),
            "ml-auto"
          )}
          {...openRun}
          search={{ run: run.id }}
          to="/agents"
        >
          Open run
        </Link>
      </div>
    </div>
  );
}
