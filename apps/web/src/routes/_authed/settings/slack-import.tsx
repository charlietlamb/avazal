import { createFileRoute } from "@tanstack/react-router";
import { SlackImportSection } from "@/components/settings/slack-import/slack-import-section";

export const Route = createFileRoute("/_authed/settings/slack-import")({
  component: SlackImportSection,
});
