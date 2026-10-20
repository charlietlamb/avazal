import type { OutboxId } from "@avazal/schema/outbox";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { dismissNotice, notifyCustom } from "@avazal/ui/lib/notify";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { SendToast } from "@/components/mail/send-toast";
import type { ErrorMeta } from "@/errors/error-policy";
import { startGmailConnect } from "@/errors/show-error-toast";
import { useMailNavigate } from "@/mail/mail-navigation";
import { refreshMail } from "@/mail/mail-queries";
import type { UndoSend } from "@/mail/mail-state";
import { SCHEDULED_VIEW } from "@/mail/mail-view";
import { cancelSend, sendNow } from "@/mail/outbox-api";
import { latestUndoable, type TrackedSend } from "@/mail/send-phase";
import { type SendToastAction, sendToastView } from "@/mail/send-toast-view";
import { type SendSnapshot, sendTracker } from "@/mail/send-tracker";
import { useReopenDraft } from "@/mail/use-reopen-draft";

const UNDO_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };
const SEND_NOW_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };

export function useSendToasts(): UndoSend {
  const navigate = useMailNavigate();
  const reopen = useReopenDraft();
  const shown = useRef(new Map<OutboxId, string>());

  const undo = useMutation({
    mutationFn: cancelSend,
    meta: UNDO_ERRORS,
    onSuccess: (restored, outboxId) => {
      sendTracker.undone(outboxId);
      reopen(restored);
    },
  });

  const queryClient = useQueryClient();
  const sendNowMutation = useMutation({
    mutationFn: sendNow,
    meta: SEND_NOW_ERRORS,
    onSuccess: (_moved, outboxId) => {
      sendTracker.sentNow(outboxId);
      refreshMail(queryClient);
    },
  });

  const openSource = (send: TrackedSend) => {
    const { origin } = send;
    navigate(
      origin.kind === "compose"
        ? { compose: origin.composeId }
        : { thread: origin.threadId }
    );
  };

  const act = (send: TrackedSend, action: SendToastAction) => {
    dismissNotice(send.outboxId);
    if (action === "reconnect") {
      startGmailConnect();
      return;
    }
    if (action === "scheduled") {
      navigate(SCHEDULED_VIEW, { send: send.outboxId });
      return;
    }
    openSource(send);
  };

  const undoSend = (outboxId: OutboxId) => {
    if (!undo.isPending) {
      undo.mutate(outboxId);
    }
  };

  const present = useEffectEvent((sends: SendSnapshot) => {
    const now = Date.now();
    const timeZone = browserTimeZone();
    for (const send of sends.values()) {
      const view = sendToastView(send, now, timeZone);
      const presented = shown.current.get(send.outboxId);
      if (view === null) {
        if (presented !== undefined) {
          dismissNotice(send.outboxId);
          shown.current.delete(send.outboxId);
        }
      } else if (presented !== view.key) {
        shown.current.set(send.outboxId, view.key);
        notifyCustom(
          send.outboxId,
          () => (
            <SendToast
              onAction={(action) => act(send, action)}
              onSendNow={() => {
                if (!sendNowMutation.isPending) {
                  sendNowMutation.mutate(send.outboxId);
                }
              }}
              onUndo={() => undoSend(send.outboxId)}
              view={view}
            />
          ),
          view.duration
        );
      }
    }
  });

  useEffect(
    () => sendTracker.subscribe(() => present(sendTracker.snapshot())),
    []
  );

  return {
    available: () =>
      latestUndoable(sendTracker.snapshot().values(), Date.now()) !== undefined,
    run: () => {
      const latest = latestUndoable(
        sendTracker.snapshot().values(),
        Date.now()
      );
      if (latest) {
        undoSend(latest.outboxId);
      }
    },
  };
}
