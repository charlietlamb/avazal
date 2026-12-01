import { useMutation, useQueryClient } from "@tanstack/react-query";
import { refreshMail } from "@/mail/data/mail-queries";
import { useScheduledActions } from "@/mail/sending/schedule/use-scheduled-actions";
import { SEND_ERRORS } from "@/mail/sending/send-errors";
import type { TrackedSend } from "@/mail/sending/send-phase";
import { sendTracker } from "@/mail/sending/send-tracker";
import { useMailActions } from "@/mail/threads/mail-actions";

export function useOutgoingActions(send: TrackedSend) {
  const queryClient = useQueryClient();
  const { drafts } = useMailActions();
  const scheduled = useScheduledActions(send.outboxId, { closeReader: false });
  const { origin, outboxId } = send;

  const retry = useMutation({
    meta: SEND_ERRORS,
    mutationFn: async () => {
      if (origin.kind === "reply") {
        const { sendAt: _scheduledFor, ...reply } = origin.reply;
        await drafts.send(origin.threadId, reply);
        sendTracker.forget(outboxId);
      }
    },
  });

  const dismiss = () => {
    sendTracker.forget(outboxId);
    refreshMail(queryClient);
  };

  return {
    busy: scheduled.busy || retry.isPending,
    cancel: scheduled.cancel,
    edit: send.phase._tag === "Failed" ? dismiss : scheduled.edit,
    retry: () => retry.mutate(),
    sendNow: scheduled.sendNow,
    undo: scheduled.edit,
  };
}

export type OutgoingActions = ReturnType<typeof useOutgoingActions>;
