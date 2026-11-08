import type { SmartLabel } from "@avazal/schema/mail/ai";
import type { LabelSettingsState } from "@/components/dev/dev-states";
import {
  FIXTURE_LABELS,
  INVESTORS_ID,
  LIMIT_LABELS,
} from "@/components/dev/settings/label-fixtures";
import type { LabelEditTarget } from "@/labels/label-settings-state";

export const initialLabels = (
  state: LabelSettingsState
): readonly SmartLabel[] => {
  if (state === "empty") {
    return [];
  }
  return state === "limit" ? LIMIT_LABELS : FIXTURE_LABELS;
};

export const fixtureEditing = (
  state: LabelSettingsState,
  edit: LabelEditTarget | undefined
): LabelEditTarget | null => {
  if (state === "editing") {
    return edit ?? INVESTORS_ID;
  }
  return edit ?? null;
};
