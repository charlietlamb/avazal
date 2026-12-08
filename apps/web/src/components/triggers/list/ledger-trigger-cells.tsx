import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { ReactNode } from "react";
import { StatusDot } from "@/components/triggers/status-dot";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { personTime } from "@/mail/mail-time";
import { type ChipNames, routesLabel } from "@/triggers/trigger-compose";
import type { TriggerState } from "@/triggers/trigger-list";
import { ledgerWhenLabel } from "@/triggers/when-labels";

const PROVIDER = { Message: "Slack", Github: "GitHub", Schedule: "Schedule" };

export function LedgerTriggerCells({
  action,
  fields,
  lastRun,
  now,
  state,
  trigger,
}: {
  readonly action: ReactNode;
  readonly fields: ChipNames;
  readonly lastRun: Date | null;
  readonly now: Date;
  readonly state: TriggerState;
  readonly trigger: Trigger;
}) {
  const [source] = trigger.when.sources;
  const destination = trigger.refs?.find(({ kind }) => kind === "channel");
  const summary =
    destination === undefined
      ? routesLabel(trigger.routes, fields.routes)
      : `Posts in #${destination.label}`;
  return (
    <>
      <span className="pointer-events-none flex w-9 shrink-0 in-data-off:opacity-45">
        {source === undefined ? null : (
          <span className="grid size-6 place-items-center rounded-md bg-alpha-4">
            <SourceMark size={14} tag={source._tag} />
          </span>
        )}
      </span>
      <span className="pointer-events-none flex w-60 min-w-0 flex-col in-data-off:opacity-45">
        <span className="truncate font-medium text-ink text-label/4.5">
          {trigger.name}
        </span>
        <span
          className="truncate text-ink-muted text-xs/4"
          data-design="trigger-chips"
        >
          {source === undefined
            ? null
            : `${PROVIDER[source._tag]} · ${ledgerWhenLabel(trigger.when, fields.when)}`}
        </span>
      </span>
      <span className="pointer-events-none flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-ink-muted text-xs/4">
          {summary}
        </span>
        {action === null ? null : (
          <span className="pointer-events-auto relative shrink-0">
            {action}
          </span>
        )}
      </span>
      <span className="pointer-events-none hidden w-18 shrink-0 truncate text-ink-muted text-xs/4 tabular-nums sm:block">
        {lastRun === null ? null : (
          <time dateTime={lastRun.toISOString()}>
            {personTime(lastRun, now)}
          </time>
        )}
      </span>
      <span className="pointer-events-none flex w-30 shrink-0 items-center gap-2 max-sm:w-20">
        <StatusDot tone={state.tone} />
        <span
          className="truncate text-ink-body text-xs/4"
          data-design="trigger-status"
        >
          {state.label}
        </span>
      </span>
    </>
  );
}
