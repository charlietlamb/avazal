import type { SmartLabel } from "@avazal/schema/mail-ai";
import type { LabelSettingsState } from "@/components/dev/dev-states";
import {
  FIXTURE_LABELS,
  INVESTORS_ID,
  LIMIT_LABELS,
} from "@/components/dev/label-fixtures";
import type {
  LabelEditTarget,
  LabelsState,
} from "@/labels/label-settings-state";

export const initialLabels = (
  state: LabelSettingsState
): readonly SmartLabel[] => {
  if (state === "empty") {
    return [];
  }
  return state === "limit" ? LIMIT_LABELS : FIXTURE_LABELS;
};

export const fixtureLabelsState = (
  state: LabelSettingsState,
  labels: readonly SmartLabel[]
): LabelsState => {
  if (state === "loading") {
    return { status: state };
  }
  if (state === "error") {
    return { status: state, error: new TypeError("Failed to fetch") };
  }
  return { status: "ready", labels };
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
