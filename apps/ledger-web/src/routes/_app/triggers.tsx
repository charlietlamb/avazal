import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/_app/triggers")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>Triggers</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
