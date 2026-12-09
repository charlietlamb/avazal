import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { useNow } from "@/agents/use-now";
import { TriggerRow } from "@/components/triggers/list/trigger-row";
import { CARD } from "@/components/triggers/trigger-card";
import { SettingsSection } from "@/ledger/features/settings/layout/settings-section";
import { matchesLedgerTrigger } from "@/triggers/ledger-trigger-labels";
import {
  LEDGER_SCOPE_LABEL,
  ledgerTriggerGroups,
  SCOPE_LABEL,
  triggerGroups,
} from "@/triggers/trigger-list";
import type { Trigger } from "@/triggers/trigger-model";
import type { RunEntry } from "@/triggers/trigger-runs";
import {
  type TriggerMeta,
  useTriggerFields,
} from "@/triggers/use-trigger-meta";
import { useWhenOptions } from "@/triggers/use-when-options";

const WHITESPACE = /\s+/;

export function TriggerList({
  latest,
  ledger,
  meta,
  onClearSearch,
  onOpen,
  query,
  selected,
  triggers,
}: {
  readonly ledger: boolean;
  readonly latest: ReadonlyMap<TriggerId, RunEntry>;
  readonly meta: TriggerMeta;
  readonly onClearSearch: () => void;
  readonly onOpen: (id: TriggerId) => void;
  readonly query: string;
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
    const terms = query.trim().toLowerCase().split(WHITESPACE).filter(Boolean);
    const matching = terms.length
      ? triggers.filter((trigger) =>
          matchesLedgerTrigger(trigger, fields[trigger.scope], terms)
        )
      : triggers;
    if (matching.length === 0 && terms.length > 0) {
      return (
        <EmptyState variant="list">
          <EmptyState.Title>No triggers match this search</EmptyState.Title>
          <EmptyState.Actions>
            <Button onClick={onClearSearch} variant="outline">
              Clear search
            </Button>
          </EmptyState.Actions>
        </EmptyState>
      );
    }
    return (
      <div className="flex flex-col gap-6" data-design="triggers-list">
        {ledgerTriggerGroups(matching).map(({ rows, scope }) => (
          <SettingsSection key={scope} title={LEDGER_SCOPE_LABEL[scope]}>
            <ul>{rows.map(renderRow)}</ul>
          </SettingsSection>
        ))}
      </div>
    );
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
