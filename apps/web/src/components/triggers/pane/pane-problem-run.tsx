import { RunFix } from "@/components/triggers/run-fix";
import { StatusDot } from "@/components/triggers/status-dot";
import { messageTime } from "@/mail/mail-time";
import { type SourceNames, sourceLine } from "@/triggers/run-source";
import type { Trigger } from "@/triggers/trigger-model";
import { durationOf, type RunEntry } from "@/triggers/trigger-runs";
import { findSource } from "@/triggers/when-values";

export function PaneProblemRun({
  editable,
  entry,
  names,
  now,
  trigger,
}: {
  readonly editable: boolean;
  readonly entry: RunEntry;
  readonly names: SourceNames;
  readonly now: Date;
  readonly trigger: Trigger;
}) {
  return (
    <li
      className="flex flex-col gap-2.5 rounded-md bg-alpha-4 px-2 pt-3 pb-3.5"
      data-design="pane-run"
      data-status={entry.status}
    >
      <span className="flex items-center gap-2">
        <StatusDot tone={entry.status} />
        <span className="flex-1 font-medium text-ink text-label leading-4">
          {entry.label}
        </span>
        <span className="text-ink-secondary text-xs leading-4">
          {messageTime(entry.at, now)} · {durationOf(entry, now)}
        </span>
      </span>
      <span className="flex flex-col gap-1.5 pl-3.5">
        <span className="text-ink-body text-label leading-5">
          {sourceLine(entry, names)}
        </span>
        <RunFix
          editable={
            editable && findSource(trigger.when, "GmailReceived") === undefined
          }
          entry={entry}
          retryVariant="line"
          routes={trigger.routes}
        />
      </span>
    </li>
  );
}
