import { createFileRoute } from "@tanstack/react-router";
import { IdentitiesSection } from "@/components/settings/agents/identities/identities-section";

export const Route = createFileRoute("/w/settings/agents")({
  component: IdentitiesSection,
});
