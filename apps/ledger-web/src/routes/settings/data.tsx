import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/settings/data")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>data</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
