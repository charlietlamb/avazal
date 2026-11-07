import {
  MAX_SMART_LABELS,
  SmartLabel,
  SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail/ai";
import {
  LabelLimitReached,
  LabelNameTaken,
} from "@avazal/schema/mail/api/labels";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { settle } from "@/components/dev/settle";
import type {
  LabelEditTarget,
  LabelSettingsActions,
} from "@/labels/label-settings-state";

const nameTaken = (
  labels: readonly SmartLabel[],
  target: LabelEditTarget,
  input: SmartLabelInput
) =>
  labels.some(
    (label) =>
      label.id !== target &&
      label.name.toLowerCase() === input.name.toLowerCase()
  );

export function useFixtureLabelActions(initial: readonly SmartLabel[]): {
  readonly actions: LabelSettingsActions;
  readonly labels: readonly SmartLabel[];
} {
  const navigate = useNavigate();
  const [labels, setLabels] = useState(initial);

  const save = (target: LabelEditTarget, input: SmartLabelInput) => {
    if (nameTaken(labels, target, input)) {
      return Promise.reject(new LabelNameTaken());
    }
    if (target === "new" && labels.length >= MAX_SMART_LABELS) {
      return Promise.reject(new LabelLimitReached());
    }
    const id =
      target === "new"
        ? SmartLabelId.make(`slbl_${input.name.toLowerCase()}`)
        : target;
    const saved = new SmartLabel({ id, ...input });
    setLabels((current) =>
      target === "new"
        ? [...current, saved]
        : current.map((label) => (label.id === id ? saved : label))
    );
    return settle(saved);
  };

  return {
    labels,
    actions: {
      edit: (target) =>
        navigate({
          to: ".",
          search: (prev) => ({ ...prev, edit: target ?? undefined }),
        }),
      remove: (labelId) => {
        setLabels((current) => current.filter((label) => label.id !== labelId));
        return settle(undefined);
      },
      save,
    },
  };
}
