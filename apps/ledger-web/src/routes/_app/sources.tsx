import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/_app/sources")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>Sources</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
