import type {
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
} from "@avazal/schema/mail/ai";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type {
  LabelEditTarget,
  LabelSettingsActions,
} from "@/labels/label-settings-state";
import { createLabel, deleteLabel, updateLabel } from "@/mail/api/labels-api";
import { labelsQuery, refreshMail } from "@/mail/data/mail-queries";
import type { SettingsQuery } from "@/settings/api/settings-query";

export function useLabelSettings(): {
  readonly actions: LabelSettingsActions;
  readonly labels: SettingsQuery<readonly SmartLabel[]>;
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
    meta: INLINE_ERRORS,
    mutationFn: (labelId: SmartLabelId) => deleteLabel(labelId).then(refreshed),
  });

  return {
    labels: query,
    actions: {
      edit: (target) =>
        navigate({
          to: "/settings/labels",
          search: target === null ? {} : { edit: target },
        }),
      remove: remove.mutateAsync,
      save,
    },
  };
}
