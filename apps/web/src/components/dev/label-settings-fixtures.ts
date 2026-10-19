import type { SmartLabel, SmartLabelInput } from "@avazal/schema/mail-ai";
import {
  FIXTURE_LABELS,
  INVESTORS,
  INVESTORS_ID,
  INVESTORS_PREVIEW,
  LIMIT_LABELS,
} from "@/components/dev/label-fixtures";
import type {
  LabelEditTarget,
  LabelsState,
  PreviewResult,
} from "@/labels/label-settings-state";

export const LABEL_SETTINGS_STATES = [
  "default",
  "empty",
  "preview",
  "limit",
  "loading",
  "error",
] as const;
export type LabelSettingsState = (typeof LABEL_SETTINGS_STATES)[number];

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

const INVESTORS_INPUT: SmartLabelInput = {
  name: INVESTORS.name,
  description: INVESTORS.description,
  color: INVESTORS.color,
};

export const fixturePreview = (
  state: LabelSettingsState
): PreviewResult | null =>
  state === "preview"
    ? { input: INVESTORS_INPUT, preview: INVESTORS_PREVIEW }
    : null;

export const fixtureEditing = (
  state: LabelSettingsState,
  edit: LabelEditTarget | undefined
): LabelEditTarget | null => {
  if (state === "preview") {
    return edit ?? INVESTORS_ID;
  }
  return edit ?? null;
};
