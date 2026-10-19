import { createFileRoute } from "@tanstack/react-router";
import {
  LABEL_SETTINGS_STATES,
  type LabelSettingsState,
} from "@/components/dev/label-settings-fixtures";
import { LabelSettingsPreview } from "@/components/dev/label-settings-preview";
import {
  type LabelSearch,
  type LabelSearchInput,
  validateLabelSearch,
} from "@/labels/label-search";

interface DevLabelSearch extends LabelSearch {
  readonly state: LabelSettingsState;
}

const isState = (value: unknown): value is LabelSettingsState =>
  LABEL_SETTINGS_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/labels")({
  validateSearch: (
    search: LabelSearchInput & { readonly state?: unknown }
  ): DevLabelSearch => ({
    ...validateLabelSearch(search),
    state: isState(search.state) ? search.state : "default",
  }),
  component: DevLabelsRoute,
});

function DevLabelsRoute() {
  const { edit, state } = Route.useSearch();
  return <LabelSettingsPreview edit={edit} key={state} state={state} />;
}
