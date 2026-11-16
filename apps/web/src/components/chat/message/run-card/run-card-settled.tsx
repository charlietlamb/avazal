import { latestPart, summaryLine } from "@avazal/schema/agents/runs/describe";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import { RunCardHeader } from "@/components/chat/message/run-card/run-card-header";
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
      className="relative mt-2 flex max-w-xl flex-col rounded-md bg-fill-card text-xs ring-1 ring-border ring-inset transition-[box-shadow,background-color] duration-150 hover:bg-alpha-4 hover:ring-line-strong"
      data-run-card={run.id}
      data-run-state={state}
      ref={ref}
    >
      <Link
        aria-label="Open run"
        className={cn("absolute inset-0 rounded-md outline-none", FOCUS_RING)}
        {...openRun}
        search={{ run: run.id }}
        to="/agents"
      />
      <RunCardHeader
        harness={run.harness}
        status={
          <RunStatusLabel
            className="ml-auto text-ink-subtle"
            from={transcript?.startedAt ?? run.createdAt}
            settledAt={transcript?.updatedAt ?? run.updatedAt}
            size={12}
            state={state}
          />
        }
        target={run.target}
      />
      <div className="flex flex-col gap-2.5 px-3 pb-3 empty:hidden">
        {transcript === undefined ? null : (
          <p className="line-clamp-2 text-ink-body text-sm leading-5">
            {summaryLine(transcript)}
          </p>
        )}
        {pullRequest === undefined ? null : (
          <RunCardPullRequest part={pullRequest} />
        )}
      </div>
    </div>
  );
}
