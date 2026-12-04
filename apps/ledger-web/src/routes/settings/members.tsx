import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/settings/members")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>members</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
