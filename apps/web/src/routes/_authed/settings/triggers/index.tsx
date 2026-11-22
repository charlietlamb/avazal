import { createFileRoute } from "@tanstack/react-router";
import { TriggersSection } from "@/components/triggers/triggers-section";

export const Route = createFileRoute("/_authed/settings/triggers/")({
  component: TriggersSection,
});
