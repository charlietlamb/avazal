import { createFileRoute } from "@tanstack/react-router";
import { DraftSettings } from "@/components/drafts/draft-settings";
import { useDraftSettings } from "@/drafts/use-draft-settings";
import { requireFeature } from "@/workspace-features/require-feature";

export const Route = createFileRoute("/_authed/settings/drafts")({
  beforeLoad: ({ context }) => requireFeature(context.session, "gmail"),
  component: DraftSettingsPage,
});

function DraftSettingsPage() {
  const { actions, state } = useDraftSettings();
  return <DraftSettings actions={actions} state={state} />;
}
