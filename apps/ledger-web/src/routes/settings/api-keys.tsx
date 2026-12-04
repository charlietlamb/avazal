import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/settings/api-keys")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>api-keys</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
