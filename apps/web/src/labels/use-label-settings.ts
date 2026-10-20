import type {
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type {
  LabelEditTarget,
  LabelSettingsActions,
  LabelsState,
} from "@/labels/label-settings-state";
import {
  createLabel,
  deleteLabel,
  previewLabel,
  updateLabel,
} from "@/mail/labels-api";
import { labelsQuery, refreshMail } from "@/mail/mail-queries";

export function useLabelSettings(): {
  readonly actions: LabelSettingsActions;
  readonly labels: LabelsState;
} {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery(labelsQuery());

  const refreshed = <Value>(value: Value) =>
    refreshMail(queryClient).then(() => value);

  const save = (target: LabelEditTarget, input: SmartLabelInput) =>
    (target === "new" ? createLabel(input) : updateLabel(target, input)).then(
      refreshed
    );

  const remove = useMutation({
    mutationFn: (labelId: SmartLabelId) => deleteLabel(labelId).then(refreshed),
  });

  return {
    labels: labelsState(query.data, query.error),
    actions: {
      edit: (target) =>
        navigate({
          to: "/settings/labels",
          search: target === null ? {} : { edit: target },
        }),
      preview: previewLabel,
      remove: remove.mutateAsync,
      retry: () => refreshMail(queryClient),
      save,
    },
  };
}

const labelsState = (
  labels: readonly SmartLabel[] | undefined,
  error: unknown
): LabelsState => {
  if (labels) {
    return { status: "ready", labels };
  }
  return error ? { status: "error", error } : { status: "loading" };
};
