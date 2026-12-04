import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/settings/people")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>people</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
