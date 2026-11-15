import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { elapsed, STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import { isFinal } from "@avazal/schema/agents/runs/events";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { sourceLabel } from "@/agents/agent-labels";
import { useNow } from "@/agents/use-now";
import { validateChatSearch } from "@/chat/search/chat-search";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunStatusGlyph } from "@/objects/runs/run-status";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

const SECTION = "px-3.5 py-2.5";

export function RunHoverCard({
  summary,
}: {
  readonly summary: SummaryOf<"Run">;
}) {
  const now = useNow();
  const openRun = useRunLinkClick(summary.id);
  const { source } = summary;
  const label = sourceLabel(source);
  const end = isFinal(summary.state) ? summary.updatedAt : now;
  return (
    <div className="flex flex-col divide-y divide-border text-label">
      <div className={`${SECTION} flex items-center gap-2 text-xs`}>
        <AgentMark harness={summary.harness} />
        <span className="font-medium text-ink">
          {HARNESS_INFO[summary.harness].name}
        </span>
        {summary.target === null ? null : (
          <span className="min-w-0 truncate font-mono text-ink-faint">
            {summary.target}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-ink-muted">
          <RunStatusGlyph state={summary.state} />
          {STATE_LABEL[summary.state]} · {elapsed(summary.startedAt, end)}
        </span>
      </div>
      <div className={`${SECTION} flex flex-col gap-1`}>
        <p className="font-semibold text-ink">{summary.title}</p>
        <p className="text-ink-muted text-xs">
          Started by {summary.requester}
          {label === null ? null : ` in ${label}`}
        </p>
      </div>
      {summary.step === null ? null : (
        <p className={`${SECTION} truncate text-ink-muted text-xs`}>
          {summary.step}
        </p>
      )}
      <div className={`${SECTION} flex items-center justify-end gap-1.5`}>
        {source._tag === "ChatThread" ? (
          <Link
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            search={validateChatSearch({
              conversation: source.conversationId,
              thread: source.threadRootId,
            })}
            to="/chat"
          >
            Open thread
          </Link>
        ) : null}
        <Link
          className={buttonVariants({ variant: "default", size: "sm" })}
          onClick={openRun}
          search={{ run: summary.id }}
          to="/agents"
        >
          Open run
        </Link>
      </div>
    </div>
  );
}
