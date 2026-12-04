import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/settings/general")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>general</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
