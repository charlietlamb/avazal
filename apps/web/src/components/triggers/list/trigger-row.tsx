import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import { OpenThread } from "@/components/triggers/list/open-thread";
import { rowActionOf } from "@/components/triggers/list/trigger-row-action";
import { AgentIcon } from "@/components/triggers/pills/agent-icon";
import { RuleSentence } from "@/components/triggers/rule-sentence";
import { StatusDot } from "@/components/triggers/status-dot";
import { CARD_ROW, ROW_LINK } from "@/components/triggers/trigger-card";
import { TriggerSwitch } from "@/components/triggers/trigger-switch";
import { personTime } from "@/mail/mail-time";
import { justFired, pauseOf, triggerState } from "@/triggers/trigger-list";
import type { RunEntry } from "@/triggers/trigger-runs";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

const DIM = "pointer-events-none in-data-off:opacity-45";

export function TriggerRow({
  latest,
  meta,
  now,
  onOpen,
  selected,
  trigger,
}: {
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
      className={cn(CARD_ROW, selected && "bg-alpha-4")}
      data-design="trigger-row"
      data-off={trigger.enabled ? undefined : ""}
      data-paused={pauseOf(trigger)?.reason}
      data-selected={selected ? "" : undefined}
    >
      <div className="flex h-15.5 items-center gap-3.5 px-4">
        <button
          aria-label={`Open ${trigger.name}`}
          aria-pressed={selected}
          className={ROW_LINK}
          onClick={onOpen}
          type="button"
        />
        <span className={DIM}>
          <AgentIcon harness={agent} size={20} />
        </span>
        <span className={cn("flex min-w-0 flex-1 flex-col gap-0.75", DIM)}>
          <span className="h-4.5 truncate font-medium text-ink text-label leading-4.5">
            {trigger.name}
          </span>
          <RuleSentence
            agent={agent}
            className="truncate text-xs leading-4.5"
            routes={trigger.routes}
            scope={trigger.scope}
            when={trigger.when}
          />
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
        <TriggerSwitch editable={editable} trigger={trigger} />
      </div>
    </li>
  );
}
