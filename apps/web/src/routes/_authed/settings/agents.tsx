import { createFileRoute } from "@tanstack/react-router";
import { IdentitiesSection } from "@/components/settings/agents/identities-section";

export const Route = createFileRoute("/_authed/settings/agents")({
  component: IdentitiesSection,
});
