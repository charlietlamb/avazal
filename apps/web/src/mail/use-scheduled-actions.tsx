import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import {
  dismissNotice,
  notifyCustom,
} from "@avazal/ui/lib/notifications/notify";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SendToast } from "@/components/mail/send-toast";
import { useMailNavigate } from "@/mail/mail-navigation";
import { refreshMail, SCHEDULED_KEY } from "@/mail/mail-queries";
import { cancelSend, rescheduleSend, sendNow } from "@/mail/outbox-api";
import { noticeView } from "@/mail/send-toast-view";
import { sendTracker } from "@/mail/send-tracker";
import { useReopenDraft } from "@/mail/use-reopen-draft";

const CANCELLED_NOTICE = "scheduled-cancelled";

const replaced =
  (updated: ScheduledSend) => (sends: readonly ScheduledSend[] | undefined) =>
    sends?.map((send) => (send.id === updated.id ? updated : send));

export function useScheduledActions(outboxId: OutboxId) {
  const queryClient = useQueryClient();
  const navigate = useMailNavigate();
  const reopen = useReopenDraft();

  const reschedule = useMutation({
    mutationFn: (sendAt: Date) => rescheduleSend({ outboxId, sendAt }),
    onSuccess: (updated) => {
      queryClient.setQueryData(SCHEDULED_KEY, replaced(updated));
      refreshMail(queryClient);
    },
  });

  const now = useMutation({
    mutationFn: () => sendNow(outboxId),
    onSuccess: () => {
      navigate({ send: undefined });
      refreshMail(queryClient);
    },
  });

  const edit = useMutation({
    mutationFn: () => cancelSend(outboxId),
    onSuccess: (restored) => {
      sendTracker.undone(outboxId);
      reopen(restored);
    },
  });

  const cancel = useMutation({
    mutationFn: () => cancelSend(outboxId),
    onSuccess: (restored) => {
      sendTracker.undone(outboxId);
      navigate({ send: undefined });
      refreshMail(queryClient);
      const view = noticeView("Send cancelled", "openDraft");
      notifyCustom(
        CANCELLED_NOTICE,
        () => (
          <SendToast
            onAction={() => {
              dismissNotice(CANCELLED_NOTICE);
              reopen(restored);
            }}
            onUndo={() => undefined}
            view={view}
          />
        ),
        view.duration
      );
    },
  });

  return {
    busy:
      reschedule.isPending ||
      edit.isPending ||
      cancel.isPending ||
      now.isPending,
    cancel: () => cancel.mutate(),
    edit: () => edit.mutate(),
    reschedule: (sendAt: Date) => reschedule.mutate(sendAt),
    sendNow: () => now.mutate(),
  };
}
