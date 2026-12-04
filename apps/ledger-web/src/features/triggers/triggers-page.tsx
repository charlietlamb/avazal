import { Panel } from "@/components/panel/panel";
import { TriggersList } from "@/features/triggers/triggers-list";
import { TriggersToolbar } from "@/features/triggers/triggers-toolbar";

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
