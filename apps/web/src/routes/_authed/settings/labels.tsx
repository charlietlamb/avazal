import { createFileRoute } from "@tanstack/react-router";
import { LabelSettings } from "@/components/labels/settings/label-settings";
import { validateLabelSearch } from "@/labels/label-search";
import { useLabelSettings } from "@/labels/use-label-settings";

export const Route = createFileRoute("/_authed/settings/labels")({
  validateSearch: validateLabelSearch,
  component: LabelsSettingsPage,
});

function LabelsSettingsPage() {
  const { edit } = Route.useSearch();
  const { labels, actions } = useLabelSettings();
  return (
    <LabelSettings actions={actions} editing={edit ?? null} labels={labels} />
  );
}
