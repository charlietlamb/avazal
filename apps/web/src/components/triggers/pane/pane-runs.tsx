import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useNow } from "@/agents/use-now";
import { PaneProblemRun } from "@/components/triggers/pane/pane-problem-run";
import { PaneRunLine } from "@/components/triggers/pane/pane-run-line";
import { TONE_FILL } from "@/components/triggers/status-dot";
import type { SourceNames } from "@/triggers/run-source";
import type { Trigger } from "@/triggers/trigger-model";
import type { RunEntry } from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";

const SHOWN = 6;
const BARS = 14;

export function PaneRuns({
  editable,
  entries,
  names,
  trigger,
}: {
  readonly editable: boolean;
  readonly entries: readonly RunEntry[];
  readonly names: SourceNames;
  readonly trigger: Trigger;
}) {
  const { copy, key, paths } = useTriggersBackend();
  const ledger = key === "ledger";
  const now = useNow();
  const shown = ledger ? entries : entries.slice(0, SHOWN);
  const problem = shown.find((entry) => entry.fix !== null);
  return (
    <section className="flex flex-col px-3 pb-5" data-design="pane-runs">
      <div className="flex items-center gap-2.5 px-2 pt-7 pb-2.5">
        <h3 className="font-medium text-ink text-label leading-4">Runs</h3>
        <span aria-hidden="true" className="flex flex-1 items-center gap-0.5">
          {entries
            .slice(0, BARS)
            .reverse()
            .map((entry) => (
              <span
                className={cn(
                  "h-3 w-1 shrink-0 rounded-2xs",
                  TONE_FILL[entry.status]
                )}
                key={entry.key}
              />
            ))}
        </span>
        {ledger ? null : (
          <Link
            className="flex h-6 items-center gap-1 rounded-sm px-2 font-medium text-ink text-xs leading-4 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
            search={{ of: trigger.id, view: "runs" }}
            to={paths.list}
          >
            All runs
            <CaretRightIcon className="size-2.5 text-ink-secondary" />
          </Link>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="px-2 text-ink-body text-label leading-5">
          {trigger.routes.some(({ _tag }) => _tag === "InAvazal")
            ? "No runs yet"
            : copy.noRuns}
        </p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((entry) =>
            entry.fix !== null && (ledger || entry === problem) ? (
              <PaneProblemRun
                editable={editable}
                entry={entry}
                key={entry.key}
                names={names}
                now={now}
                trigger={trigger}
              />
            ) : (
              <PaneRunLine
                entry={entry}
                key={entry.key}
                names={names}
                now={now}
              />
            )
          )}
        </ul>
      )}
    </section>
  );
}
