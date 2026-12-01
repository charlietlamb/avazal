import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SendToast } from "@/components/mail/sending/send-toast";
import { replaceById } from "@/lib/replace-by-id";
import { cancelSend, rescheduleSend, sendNow } from "@/mail/api/outbox-api";
import { refreshMail, SCHEDULED_KEY } from "@/mail/data/mail-queries";
import { useReopenDraft } from "@/mail/drafts/use-reopen-draft";
import { sendTracker } from "@/mail/sending/send-tracker";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import { noticeView } from "@/mail/toasts/send-toast-view";

const CANCELLED_NOTICE = "scheduled-cancelled";

const replaced =
  (updated: ScheduledSend) => (sends: readonly ScheduledSend[] | undefined) =>
    sends && replaceById(sends, updated.id, () => updated);

export function useScheduledActions(
  outboxId: OutboxId,
  { closeReader }: { readonly closeReader: boolean }
) {
  const queryClient = useQueryClient();
  const navigate = useMailNavigate();
  const reopen = useReopenDraft();
  const closeSendView = () => {
    if (closeReader) {
      navigate({ send: undefined });
    }
  };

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
      sendTracker.sentNow(outboxId);
      closeSendView();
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
      closeSendView();
      refreshMail(queryClient);
      const view = noticeView("Send cancelled", "openDraft");
      panelToasts.show(
        {
          id: CANCELLED_NOTICE,
          render: () => (
            <SendToast
              onAction={dismissThen(CANCELLED_NOTICE, () => reopen(restored))}
              onUndo={() => undefined}
              view={view}
            />
          ),
          undo: null,
        },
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
