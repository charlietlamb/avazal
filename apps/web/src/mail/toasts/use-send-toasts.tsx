import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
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
import { SCHEDULED_VIEW } from "@/mail/state/mail-view";
import {
  type SendToastAction,
  type SendToastView,
  sendToastView,
} from "@/mail/toasts/send-toast-view";

const UNDO_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };
const SEND_NOW_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };

const inOpenThread = (send: TrackedSend, threadId: string | null) =>
  send.origin.kind === "reply" && send.origin.threadId === threadId;

export function useSendToasts(openThreadId: string | null) {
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

  const undoOf = (send: TrackedSend, undoable: boolean) =>
    undoable
      ? {
          run: () => undoSend(send.outboxId),
          until: send.undoUntil.getTime(),
        }
      : null;

  const hide = (outboxId: OutboxId) => {
    if (shown.current.delete(outboxId)) {
      panelToasts.dismiss(outboxId);
    }
  };

  const showToast = (send: TrackedSend, view: SendToastView) => {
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
        undo: undoOf(send, view.undoable),
      },
      view.duration
    );
  };

  const present = useEffectEvent((sends: SendSnapshot) => {
    const now = Date.now();
    const timeZone = browserTimeZone();
    for (const send of sends.values()) {
      if (inOpenThread(send, openThreadId)) {
        hide(send.outboxId);
        panelToasts.offer(
          send.outboxId,
          undoOf(send, send.phase._tag === "Undoable")
        );
        continue;
      }
      const view = sendToastView(send, now, timeZone);
      if (view === null) {
        hide(send.outboxId);
      } else if (shown.current.get(send.outboxId) !== view.key) {
        showToast(send, view);
      }
    }
  });

  useEffect(
    () => sendTracker.subscribe(() => present(sendTracker.snapshot())),
    []
  );

  useEffect(() => present(sendTracker.snapshot()), [openThreadId]);
}
