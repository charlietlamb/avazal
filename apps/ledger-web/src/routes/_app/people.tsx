import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";

export const Route = createFileRoute("/_app/people")({
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>People</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
