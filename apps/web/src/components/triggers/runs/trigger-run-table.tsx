import type {
  SourceTag,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { useNow } from "@/agents/use-now";
import { AgentMark } from "@/components/agents/agent-mark";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { StatusDot } from "@/components/triggers/status-dot";
import { sourceLine } from "@/triggers/run-source";
import {
  agentLine,
  type RunEntry,
  sentTo,
  statusLine,
  whenLabel,
} from "@/triggers/trigger-runs";
import { useRetryRun } from "@/triggers/triggers-queries";
import { useSourceNames } from "@/triggers/use-run-entries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

const HEAD = "h-9 px-3 text-left font-normal text-ink-muted text-xs";
const CELL = "h-10 truncate px-3 text-label leading-4";
const NONE = <span className="text-ink-ghost">—</span>;

const EMPTY_NOTE: Readonly<Record<SourceTag, string>> = {
  Message: "It runs the next time a message matches.",
  Github: "It runs the next time GitHub activity matches.",
  Schedule: "It runs at its next scheduled time.",
};

const emptyNote = ({ sources }: Trigger["when"]) => {
  const [only] = sources;
  return sources.length === 1 && only !== undefined
    ? EMPTY_NOTE[only._tag]
    : "It runs the next time one of its triggers fires.";
};

function AgentCell({ entry }: { readonly entry: RunEntry }) {
  const agent = agentLine(entry);
  if (agent === null) {
    return NONE;
  }
  return (
    <span
      className="flex min-w-0 items-center gap-2"
      title={
        agent.fallbackFrom === null
          ? undefined
          : `${agent.fallbackFrom} is no longer available, so it used ${agent.label}`
      }
    >
      <AgentMark harness={agent.harness} size={12} />
      <span className="truncate text-ink-body">{agent.label}</span>
      {agent.fallbackFrom === null ? null : (
        <span className="shrink-0 text-ink-faint" data-design="model-fallback">
          default
        </span>
      )}
    </span>
  );
}

export function TriggerRunTable({
  entries,
  meta,
  trigger,
}: {
  readonly entries: readonly RunEntry[];
  readonly meta: TriggerMeta;
  readonly trigger: Trigger;
}) {
  const now = useNow();
  const names = useSourceNames(meta);
  const retry = useRetryRun();
  if (entries.length === 0) {
    return (
      <TableMessage description={emptyNote(trigger.when)} title="No runs yet" />
    );
  }
  return (
    <table
      className="w-full max-w-272 table-fixed border-collapse"
      data-design="trigger-run-table"
    >
      <colgroup>
        <col className="w-28" />
        <col />
        <col className="w-44" />
        <col className="w-32" />
        <col className="w-64" />
      </colgroup>
      <thead>
        <tr className="border-hairline border-b">
          <th className={HEAD}>Time</th>
          <th className={HEAD}>Fired by</th>
          <th className={HEAD}>Agent</th>
          <th className={HEAD}>Sent to</th>
          <th className={HEAD}>Status</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const skipped = entry.status === "skipped";
          const { run } = entry;
          return (
            <tr
              className="border-hairline border-b"
              data-design="trigger-run"
              data-status={entry.status}
              key={entry.key}
            >
              <td className={cn(CELL, "text-ink-muted tabular-nums")}>
                {whenLabel(entry.at, now)}
              </td>
              <td className={cn(CELL, "text-ink")}>
                {run === null ? (
                  sourceLine(entry, names)
                ) : (
                  <Link
                    className="outline-none hover:underline focus-visible:underline"
                    search={{ run: run.id }}
                    to="/agents"
                  >
                    {sourceLine(entry, names)}
                  </Link>
                )}
              </td>
              <td className={CELL}>
                <AgentCell entry={entry} />
              </td>
              <td
                className={cn(
                  CELL,
                  entry.status === "done" ? "text-ink-body" : "text-ink-muted"
                )}
              >
                {sentTo(entry) ?? NONE}
              </td>
              <td className={CELL}>
                <span className="flex min-w-0 items-center gap-2">
                  <StatusDot tone={entry.status} />
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      skipped ? "text-ink-muted" : "text-ink-body"
                    )}
                    title={statusLine(entry)}
                  >
                    {statusLine(entry)}
                  </span>
                  {entry.status === "failed" && run !== null ? (
                    <button
                      className={cn(
                        buttonVariants({
                          size: "compact-sm",
                          variant: "ghost",
                        }),
                        "shrink-0 font-medium text-ink"
                      )}
                      disabled={retry.isPending}
                      onClick={() => retry.mutate(run.id)}
                      type="button"
                    >
                      Retry
                    </button>
                  ) : null}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
