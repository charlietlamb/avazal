import type { RestoredDraft } from "@avazal/schema/mail/api/outbox";
import { useQueryClient } from "@tanstack/react-query";
import {
  composeQuery,
  refreshMail,
  threadQuery,
} from "@/mail/data/mail-queries";
import { useMailNavigate } from "@/mail/state/mail-navigation";

export function useReopenDraft() {
  const queryClient = useQueryClient();
  const navigate = useMailNavigate();
  return (restored: RestoredDraft) => {
    if (restored.source === "compose") {
      queryClient.setQueryData(
        composeQuery(restored.draft.id).queryKey,
        restored.draft
      );
      navigate({ compose: restored.draft.id });
    } else {
      queryClient.setQueryData(
        threadQuery(restored.threadId).queryKey,
        (detail) => detail && { ...detail, draft: restored.draft }
      );
      navigate({ thread: restored.threadId });
    }
    refreshMail(queryClient);
  };
}
