import { createFileRoute } from "@tanstack/react-router";
import { SchedulingSection } from "@/components/settings/scheduling/scheduling-section";
import { requireFeature } from "@/workspace-features/require-feature";
export const Route = createFileRoute("/w/settings/scheduling")({
  beforeLoad: ({ context }) => requireFeature(context.session, "calendar"),
  component: SchedulingSection,
});
