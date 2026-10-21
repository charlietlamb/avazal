import { createFileRoute } from "@tanstack/react-router";
import { SchedulingSection } from "@/components/settings/scheduling/scheduling-section";

export const Route = createFileRoute("/_authed/settings/scheduling")({
  component: SchedulingSection,
});
