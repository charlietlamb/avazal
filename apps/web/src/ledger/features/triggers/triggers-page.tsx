import { Panel } from "@/ledger/components/panel/panel";
import { TriggersList } from "@/ledger/features/triggers/triggers-list";
import { TriggersToolbar } from "@/ledger/features/triggers/triggers-toolbar";

export function TriggersPage() {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Triggers</Panel.Title>
      </Panel.Header>
      <TriggersToolbar />
      <TriggersList />
    </Panel>
  );
}
