import type { ReplyRequest } from "@avazal/schema/mail/ai";
import { useQueryClient } from "@tanstack/react-query";
import {
  discardDraft,
  keepDraft,
  requestDraft,
  saveDraft,
  sendReply,
} from "@/mail/api/drafts-api";
import { refreshMail, threadQuery } from "@/mail/data/mail-queries";
import { useDraftRequests } from "@/mail/drafts/use-draft-requests";
import { sendTracker } from "@/mail/sending/send-tracker";
import { replySend } from "@/mail/sending/track-sends";
import type { DraftActions } from "@/mail/state/mail-state";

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
