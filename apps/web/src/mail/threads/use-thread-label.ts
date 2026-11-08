import type { SmartLabelId, ThreadDetail } from "@avazal/schema/mail/ai";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { optimisticMutation } from "@/data/mutate";
import { putThreadLabel } from "@/mail/api/labels-api";
import { refreshMail, threadQuery } from "@/mail/data/mail-queries";
import {
  type LabelChoice,
  withThreadLabel,
} from "@/mail/threads/thread-labels";

interface LabelInput {
  readonly choice: LabelChoice;
  readonly detail: ThreadDetail;
  readonly labelId: SmartLabelId;
}

export function useThreadLabel() {
  const queryClient = useQueryClient();
  const mutation = useMutation(
    optimisticMutation<LabelInput>(queryClient, {
      run: ({ detail, labelId, choice }) =>
        putThreadLabel(detail.thread.id, labelId, choice),
      scope: ({ detail }) => [threadQuery(detail.thread.id).queryKey],
      patch: ({ detail, labelId, choice }) =>
        queryClient.setQueryData(
          threadQuery(detail.thread.id).queryKey,
          (current) =>
            current ? withThreadLabel(current, labelId, choice) : current
        ),
      settle: () => refreshMail(queryClient),
    })
  );
  return {
    setLabel: (
      detail: ThreadDetail,
      labelId: SmartLabelId,
      choice: LabelChoice
    ) => mutation.mutate({ detail, labelId, choice }),
  };
}
