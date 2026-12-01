import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import {
  panelToasts,
  panelUndo,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { SendToast } from "@/components/mail/sending/send-toast";
import type { ErrorMeta } from "@/errors/error-policy";
import { startGmailConnect } from "@/errors/show-error-toast";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { cancelSend, sendNow } from "@/mail/api/outbox-api";
import { refreshMail } from "@/mail/data/mail-queries";
import { useReopenDraft } from "@/mail/drafts/use-reopen-draft";
import type { TrackedSend } from "@/mail/sending/send-phase";
import { type SendSnapshot, sendTracker } from "@/mail/sending/send-tracker";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import type { UndoSend } from "@/mail/state/mail-state";
import { SCHEDULED_VIEW } from "@/mail/state/mail-view";
import {
  type SendToastAction,
  sendToastView,
} from "@/mail/toasts/send-toast-view";

const UNDO_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };
const SEND_NOW_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };

const inOpenThread = (send: TrackedSend, threadId: string | null) =>
  send.origin.kind === "reply" && send.origin.threadId === threadId;

const latestUndoable = () =>
  [...sendTracker.snapshot().values()].findLast(
    (send) =>
      send.phase._tag === "Undoable" && send.undoUntil.getTime() > Date.now()
  );

export function useSendToasts(openThreadId: string | null): UndoSend {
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
    panelToasts.dismiss(send.outboxId);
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
      const view = inOpenThread(send, openThreadId)
        ? null
        : sendToastView(send, now, timeZone);
      const presented = shown.current.get(send.outboxId);
      if (view === null) {
        if (presented !== undefined) {
          panelToasts.dismiss(send.outboxId);
          shown.current.delete(send.outboxId);
        }
      } else if (presented !== view.key) {
        shown.current.set(send.outboxId, view.key);
        panelToasts.show(
          {
            id: send.outboxId,
            render: () => (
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
            undo: view.undoable
              ? {
                  run: () => undoSend(send.outboxId),
                  until: send.undoUntil.getTime(),
                }
              : null,
          },
          view.duration
        );
      }
    }
  });

  useEffect(
    () => sendTracker.subscribe(() => present(sendTracker.snapshot())),
    []
  );

  useEffect(() => present(sendTracker.snapshot()), [openThreadId]);

  return {
    available: () => latestUndoable() !== undefined || panelUndo.available(),
    run: () => {
      const send = latestUndoable();
      if (send) {
        undoSend(send.outboxId);
      } else {
        panelUndo.run();
      }
    },
  };
}
