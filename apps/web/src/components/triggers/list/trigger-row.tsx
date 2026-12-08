import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import { PromptText } from "@/components/prompt/prompt-text";
import { LedgerTriggerCells } from "@/components/triggers/list/ledger-trigger-cells";
import { OpenThread } from "@/components/triggers/list/open-thread";
import { rowActionOf } from "@/components/triggers/list/trigger-row-action";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
import { StatusDot } from "@/components/triggers/status-dot";
import { CARD_ROW, ROW_LINK } from "@/components/triggers/trigger-card";
import { TriggerSwitch } from "@/components/triggers/trigger-switch";
import { personTime } from "@/mail/mail-time";
import { type ChipNames, resolvedLabel } from "@/triggers/trigger-compose";
import { valuesOf } from "@/triggers/trigger-draft";
import { justFired, pauseOf, triggerState } from "@/triggers/trigger-list";
import type { RunEntry } from "@/triggers/trigger-runs";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

const DIM = "pointer-events-none in-data-off:opacity-45";

export function TriggerRow({
  fields,
  latest,
  ledger,
  meta,
  now,
  onOpen,
  selected,
  trigger,
}: {
  readonly fields: ChipNames;
  readonly ledger: boolean;
  readonly latest: RunEntry | undefined;
  readonly meta: TriggerMeta;
  readonly now: Date;
  readonly onOpen: () => void;
  readonly selected: boolean;
  readonly trigger: Trigger;
}) {
  const state = triggerState(trigger, latest);
  const editable = meta.canEdit(trigger);
  const agent = meta.shownOf(trigger.agent);
  const action =
    rowActionOf(meta, trigger) ??
    (latest !== undefined && justFired(latest, now) ? (
      <OpenThread entry={latest} />
    ) : null);
  return (
    <li
      className={cn(
        ledger ? "relative rounded-[7px] hover:bg-alpha-4" : CARD_ROW,
        selected && (ledger ? "bg-selected hover:bg-selected" : "bg-alpha-4")
      )}
      data-design="trigger-row"
      data-off={trigger.enabled ? undefined : ""}
      data-paused={pauseOf(trigger)?.reason}
      data-selected={selected ? "" : undefined}
    >
      <div
        className={cn(
          "flex items-center",
          ledger ? "h-12 gap-2 px-2" : "h-15.5 gap-3.5 px-4"
        )}
      >
        <button
          aria-label={`Open ${trigger.name}`}
          aria-pressed={selected}
          className={cn(ROW_LINK, ledger && "rounded-[7px]")}
          onClick={onOpen}
          type="button"
        />
        {ledger ? (
          <LedgerTriggerCells
            action={action}
            fields={fields}
            lastRun={latest?.at ?? trigger.lastRunAt}
            now={now}
            state={state}
            trigger={trigger}
          />
        ) : (
          <>
            <span className={DIM}>
              <AgentIcon harness={agent} size={20} />
            </span>
            <span className={cn("flex min-w-0 flex-1 flex-col gap-0.75", DIM)}>
              {trigger.refs === undefined ? (
                <span className="h-4.5 truncate font-medium text-ink text-label leading-4.5">
                  {trigger.name}
                </span>
              ) : (
                <PromptText
                  className="h-5 truncate text-ink text-label leading-5"
                  value={{ refs: trigger.refs, text: trigger.prompt }}
                />
              )}
              <span
                className="truncate text-ink-muted text-xs leading-4.5"
                data-design="trigger-chips"
              >
                {resolvedLabel(valuesOf(trigger), fields, agentName(agent))}
              </span>
            </span>
            <span className="flex w-65 shrink-0 items-center gap-2 max-xl:w-52">
              <StatusDot tone={state.tone} />
              <span
                className="min-w-0 flex-1 truncate text-ink text-label leading-4"
                data-design="trigger-status"
              >
                {state.label}
              </span>
              {state.at === null ? null : (
                <span className="shrink-0 text-ink-body text-xs leading-4">
                  {personTime(state.at, now)}
                </span>
              )}
            </span>
            <span className="flex w-32 shrink-0 justify-end">{action}</span>
          </>
        )}
        <TriggerSwitch editable={editable} trigger={trigger} />
      </div>
    </li>
  );
}
