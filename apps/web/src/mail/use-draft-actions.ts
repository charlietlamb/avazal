import { useQueryClient } from "@tanstack/react-query";
import {
  discardDraft,
  keepDraft,
  requestDraft,
  saveDraft,
  sendReply,
} from "@/mail/drafts-api";
import { refreshMail } from "@/mail/mail-queries";
import type { DraftActions } from "@/mail/mail-state";
import { useDraftRequests } from "@/mail/use-draft-requests";

const currentTime = () => new Date();

export function useDraftActions(): DraftActions {
  const queryClient = useQueryClient();
  const refreshed =
    <Args extends unknown[]>(run: (...args: Args) => Promise<void>) =>
    async (...args: Args) => {
      try {
        await run(...args);
      } finally {
        await refreshMail(queryClient);
      }
    };
  const { request, requests } = useDraftRequests({
    clock: currentTime,
    post: refreshed(requestDraft),
  });
  return {
    discard: refreshed(discardDraft),
    keep: refreshed(keepDraft),
    request,
    requests,
    save: refreshed(saveDraft),
    send: refreshed(sendReply),
  };
}
