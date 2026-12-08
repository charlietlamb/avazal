import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useNow } from "@/agents/use-now";
import { TriggerRow } from "@/components/triggers/list/trigger-row";
import { CARD } from "@/components/triggers/trigger-card";
import { SCOPE_LABEL, triggerGroups } from "@/triggers/trigger-list";
import type { RunEntry } from "@/triggers/trigger-runs";
import {
  type TriggerMeta,
  useTriggerFields,
} from "@/triggers/use-trigger-meta";
import { useWhenOptions } from "@/triggers/use-when-options";

export function TriggerList({
  latest,
  ledger,
  meta,
  onOpen,
  selected,
  triggers,
}: {
  readonly ledger: boolean;
  readonly latest: ReadonlyMap<TriggerId, RunEntry>;
  readonly meta: TriggerMeta;
  readonly onOpen: (id: TriggerId) => void;
  readonly selected: TriggerId | undefined;
  readonly triggers: readonly Trigger[];
}) {
  const now = useNow();
  const fields = {
    personal: {
      routes: useTriggerFields("personal").names,
      when: useWhenOptions("personal").names,
    },
    team: {
      routes: useTriggerFields("team").names,
      when: useWhenOptions("team").names,
    },
  };
  const renderRow = (trigger: Trigger) => (
    <TriggerRow
      fields={fields[trigger.scope]}
      key={trigger.id}
      latest={latest.get(trigger.id)}
      ledger={ledger}
      meta={meta}
      now={now}
      onOpen={() => onOpen(trigger.id)}
      selected={trigger.id === selected}
      trigger={trigger}
    />
  );
  if (ledger) {
    return <ul data-design="triggers-list">{triggers.map(renderRow)}</ul>;
  }
  return (
    <div className="flex flex-col gap-6" data-design="triggers-list">
      {triggerGroups(triggers).map(({ rows, scope }) => (
        <section className={CARD} key={scope}>
          <h3 className="flex h-10 shrink-0 items-center border-hairline border-b px-4 font-medium text-ink text-label leading-4">
            <span className="flex-1">{SCOPE_LABEL[scope]}</span>
            <span className="font-normal text-ink-secondary text-xs tabular-nums">
              {rows.length}
            </span>
          </h3>
          <ul>{rows.map(renderRow)}</ul>
        </section>
      ))}
    </div>
  );
}
