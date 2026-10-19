import { createFileRoute } from "@tanstack/react-router";
import { DraftSettings } from "@/components/drafts/draft-settings";
import { useDraftSettings } from "@/drafts/use-draft-settings";

export const Route = createFileRoute("/_authed/settings/drafts")({
  component: DraftSettingsPage,
});

function DraftSettingsPage() {
  const { actions, state } = useDraftSettings();
  return <DraftSettings actions={actions} state={state} />;
}
