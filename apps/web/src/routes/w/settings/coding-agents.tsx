import { createFileRoute } from "@tanstack/react-router";
import { validateConnectSearch } from "@/agents/connect-step";
import { CodingAgentsSection } from "@/components/settings/agents/coding-agents-section";

export const Route = createFileRoute("/w/settings/coding-agents")({
  validateSearch: validateConnectSearch,
  component: CodingAgentsSection,
});
