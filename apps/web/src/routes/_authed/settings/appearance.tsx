import { createFileRoute } from "@tanstack/react-router";
import { AppearanceSection } from "@/components/settings/appearance/appearance-section";

export const Route = createFileRoute("/_authed/settings/appearance")({
  component: AppearanceSection,
});
