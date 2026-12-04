import { createFileRoute } from "@tanstack/react-router";
import { AppearanceSection } from "@/components/settings/appearance/appearance-section";

export const Route = createFileRoute("/w/settings/appearance")({
  component: AppearanceSection,
});
