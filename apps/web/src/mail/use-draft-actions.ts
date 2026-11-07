import type { ReplyRequest } from "@avazal/schema/mail/ai";
import { useQueryClient } from "@tanstack/react-query";
import {
  discardDraft,
  keepDraft,
  requestDraft,
  saveDraft,
  sendReply,
} from "@/mail/drafts-api";
import { refreshMail, threadQuery } from "@/mail/mail-queries";
import type { DraftActions } from "@/mail/mail-state";
import { sendTracker } from "@/mail/send-tracker";
import { replySend } from "@/mail/track-sends";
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
  const sendTracked = async (threadId: string, reply: ReplyRequest) => {
    const accepted = await sendReply(threadId, reply);
    const detail = queryClient.getQueryData(threadQuery(threadId).queryKey);
    if (detail) {
      sendTracker.track(replySend(detail, reply, accepted, new Date()));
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
    send: refreshed(sendTracked),
  };
}
