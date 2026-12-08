import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useNow } from "@/agents/use-now";
import { AgentMark } from "@/components/agents/agent-mark";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { RunLink } from "@/components/triggers/runs/run-link";
import { StatusDot } from "@/components/triggers/status-dot";
import { sourceLine } from "@/triggers/run-source";
import {
  agentLine,
  type RunEntry,
  sentTo,
  statusLine,
  whenLabel,
} from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useRetryRun } from "@/triggers/triggers-queries";
import { useSourceNames } from "@/triggers/use-run-entries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

const HEAD = "h-9 px-3 text-left font-normal text-ink-muted text-xs";
const CELL = "h-10 truncate px-3 text-label leading-4";
const NONE = <span className="text-ink-ghost">—</span>;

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
}: {
  readonly entries: readonly RunEntry[];
  readonly meta: TriggerMeta;
}) {
  const now = useNow();
  const names = useSourceNames(meta);
  const retry = useRetryRun();
  const { features, runLink } = useTriggersBackend();
  const agents = features.has("agents");
  if (entries.length === 0) {
    return <TableMessage title="No runs yet" />;
  }
  return (
    <table
      className="w-full max-w-272 table-fixed border-collapse"
      data-design="trigger-run-table"
    >
      <colgroup>
        <col className="w-28" />
        <col />
        {agents ? <col className="w-44" /> : null}
        <col className="w-32" />
        <col className="w-64" />
      </colgroup>
      <thead>
        <tr className="border-hairline border-b">
          <th className={HEAD}>Time</th>
          <th className={HEAD}>Fired by</th>
          {agents ? <th className={HEAD}>Agent</th> : null}
          <th className={HEAD}>Sent to</th>
          <th className={HEAD}>Status</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const skipped = entry.status === "skipped";
          const { run } = entry;
          const link = run === null ? null : runLink(run);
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
                {link === null ? (
                  sourceLine(entry, names)
                ) : (
                  <RunLink
                    className="outline-none hover:underline focus-visible:underline"
                    destination={link}
                  >
                    {sourceLine(entry, names)}
                  </RunLink>
                )}
              </td>
              {agents ? (
                <td className={CELL}>
                  <AgentCell entry={entry} />
                </td>
              ) : null}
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
