import type { SmartLabelId, ThreadDetail } from "@avazal/schema/mail-ai";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { putThreadLabel } from "@/mail/labels-api";
import { refreshMail, threadQuery } from "@/mail/mail-queries";
import { type LabelChoice, withThreadLabel } from "@/mail/thread-labels";

interface LabelInput {
  readonly choice: LabelChoice;
  readonly detail: ThreadDetail;
  readonly labelId: SmartLabelId;
}

export function useThreadLabel() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ detail, labelId, choice }: LabelInput) =>
      putThreadLabel(detail.thread.id, labelId, choice),
    onMutate: ({ detail, labelId, choice }) => {
      const key = threadQuery(detail.thread.id).queryKey;
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (current) =>
        current ? withThreadLabel(current, labelId, choice) : current
      );
      return { key, previous };
    },
    onError: (_error, _input, context) => {
      if (context) {
        queryClient.setQueryData(context.key, context.previous);
      }
    },
    onSettled: () => refreshMail(queryClient),
  });
  return {
    failed: mutation.isError,
    setLabel: (
      detail: ThreadDetail,
      labelId: SmartLabelId,
      choice: LabelChoice
    ) => mutation.mutate({ detail, labelId, choice }),
  };
}
