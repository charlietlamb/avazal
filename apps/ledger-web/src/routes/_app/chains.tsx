import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/_app/chains")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>Chains</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
