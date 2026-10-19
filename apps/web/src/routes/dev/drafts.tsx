import { createFileRoute } from "@tanstack/react-router";
import {
  DRAFT_SETTINGS_STATES,
  type DraftSettingsFixture,
} from "@/components/dev/draft-settings-fixtures";
import { DraftSettingsPreview } from "@/components/dev/draft-settings-preview";

const isState = (value: unknown): value is DraftSettingsFixture =>
  DRAFT_SETTINGS_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/drafts")({
  validateSearch: (search: {
    readonly state?: unknown;
  }): { readonly state: DraftSettingsFixture } => ({
    state: isState(search.state) ? search.state : "off",
  }),
  component: DevDraftsRoute,
});

function DevDraftsRoute() {
  const { state } = Route.useSearch();
  return <DraftSettingsPreview key={state} state={state} />;
}
