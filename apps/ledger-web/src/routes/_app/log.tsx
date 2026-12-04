import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";
import { logSearchSchema } from "@/features/log/log-search";

export const Route = createFileRoute("/_app/log")({
  validateSearch: logSearchSchema,
  component: () => (
    <Panel>
      <Panel.Header>
        <Panel.Title>Log</Panel.Title>
      </Panel.Header>
    </Panel>
  ),
});
