import { createFileRoute } from "@tanstack/react-router";
import { AgentsPreview } from "@/components/dev/agents/agents-preview";
import { AGENTS_STATES, type AgentsState } from "@/components/dev/dev-states";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";

const isState = (value: unknown): value is AgentsState =>
  AGENTS_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/agents")({
  validateSearch: (search: {
    readonly state?: unknown;
  }): { readonly state: AgentsState } => ({
    state: isState(search.state) ? search.state : "needs-you",
  }),
  component: DevAgentsRoute,
  ssr: false,
});

function DevAgentsRoute() {
  const { state } = Route.useSearch();
  return (
    <>
      <AgentsPreview key={state} state={state} />
      <PreviewStateNav
        current={state}
        options={AGENTS_STATES}
        to="/dev/agents"
      />
    </>
  );
}
