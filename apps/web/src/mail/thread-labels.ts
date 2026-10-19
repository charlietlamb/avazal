import type {
  LabelOverrideMode,
  SenderLabelOverride,
  SmartLabel,
  SmartLabelId,
  ThreadDetail,
} from "@avazal/schema/mail-ai";

export type LabelChoice = boolean | null;

export const withLabel = (
  labels: readonly SmartLabelId[],
  labelId: SmartLabelId,
  apply: boolean
): readonly SmartLabelId[] => {
  const rest = labels.filter((id) => id !== labelId);
  return apply ? [...rest, labelId] : rest;
};

const modeOf = (apply: boolean): LabelOverrideMode =>
  apply ? "always" : "never";

const withOverride = (
  overrides: readonly SenderLabelOverride[],
  labelId: SmartLabelId,
  choice: LabelChoice
): readonly SenderLabelOverride[] => {
  const rest = overrides.filter((override) => override.labelId !== labelId);
  return choice === null ? rest : [...rest, { labelId, mode: modeOf(choice) }];
};

export const withThreadLabel = (
  detail: ThreadDetail,
  labelId: SmartLabelId,
  choice: LabelChoice
): ThreadDetail => ({
  thread:
    choice === null
      ? detail.thread
      : {
          ...detail.thread,
          labels: withLabel(detail.thread.labels, labelId, choice),
        },
  sender: {
    ...detail.sender,
    labelOverrides: withOverride(detail.sender.labelOverrides, labelId, choice),
  },
  messages: detail.messages,
});

export const overrideMode = (
  detail: ThreadDetail,
  labelId: SmartLabelId
): LabelOverrideMode | null =>
  detail.sender.labelOverrides.find((override) => override.labelId === labelId)
    ?.mode ?? null;

export const appliedLabels = (
  ids: readonly SmartLabelId[],
  labels: readonly SmartLabel[]
) => labels.filter((label) => ids.includes(label.id));
