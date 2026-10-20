import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { forwardMessage } from "@/mail/compose-api";
import { useMailNavigate } from "@/mail/mail-navigation";
import { composeQuery, refreshMail } from "@/mail/mail-queries";

export function useForwardMessage() {
  const queryClient = useQueryClient();
  const navigate = useMailNavigate();
  const forward = useMutation({
    mutationFn: forwardMessage,
    onSuccess: (draft) => {
      queryClient.setQueryData(composeQuery(draft.id).queryKey, draft);
      navigate({ compose: draft.id });
      refreshMail(queryClient);
    },
  });
  return (detail: ThreadDetail | null) => {
    const latest = detail?.messages.findLast(
      (message) => !message.id.startsWith("pending:")
    );
    if (latest && !forward.isPending) {
      forward.mutate(latest.id);
    }
  };
}
