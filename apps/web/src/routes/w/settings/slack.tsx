import { createFileRoute } from "@tanstack/react-router";
import { FullSyncSection } from "@/components/settings/slack/full-sync-section";

export const Route = createFileRoute("/w/settings/slack")({
  component: FullSyncSection,
});
