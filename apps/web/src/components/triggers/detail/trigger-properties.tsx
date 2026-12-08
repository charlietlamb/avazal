import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { useNow } from "@/agents/use-now";
import { StatusDot } from "@/components/triggers/status-dot";
import { TriggerSwitch } from "@/components/triggers/trigger-switch";
import { Panel } from "@/ledger/components/panel/panel";
import {
  PropertyRow,
  PropertyValue,
} from "@/ledger/features/sources/property-row";
import { titleState } from "@/triggers/trigger-list";
import type { RunEntry } from "@/triggers/trigger-runs";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerProperties({
  editable,
  entries,
  meta,
  trigger,
}: {
  readonly editable: boolean;
  readonly entries: readonly RunEntry[];
  readonly meta: TriggerMeta;
  readonly trigger: Trigger;
}) {
  const now = useNow();
  const state = titleState(
    trigger,
    entries.find(({ run }) => run !== null),
    "Avazal",
    now
  );
  const owner = meta.ownerOf(trigger.ownerId);
  return (
    <Panel.Aside data-design="trigger-properties">
      <PropertyRow label="Status">
        <div className="flex min-w-0 items-center gap-1.75">
          <StatusDot tone={state.tone} />
          <PropertyValue>{state.label}</PropertyValue>
        </div>
      </PropertyRow>
      {owner === null ? null : (
        <PropertyRow label="Owner">
          <PropertyValue>{owner.name}</PropertyValue>
        </PropertyRow>
      )}
      <PropertyRow label="On">
        <TriggerSwitch editable={editable} trigger={trigger} />
      </PropertyRow>
    </Panel.Aside>
  );
}
