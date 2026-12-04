import { createFileRoute } from "@tanstack/react-router";
import { SlackImportSection } from "@/components/settings/slack-import/slack-import-section";

export const Route = createFileRoute("/w/settings/slack-import")({
  component: SlackImportSection,
});
