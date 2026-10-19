import type { OutboxId } from "@avazal/schema/outbox";
import type { RestoredDraft } from "@avazal/schema/outbox-api";
import { dismissNotice, notifyCustom } from "@avazal/ui/lib/notify";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { SendToast } from "@/components/mail/send-toast";
import type { ErrorMeta } from "@/errors/error-policy";
import { startGmailConnect } from "@/errors/show-error-toast";
import { useMailNavigate } from "@/mail/mail-navigation";
import { composeQuery, refreshMail, threadQuery } from "@/mail/mail-queries";
import type { UndoSend } from "@/mail/mail-state";
import { cancelSend } from "@/mail/outbox-api";
import { latestUndoable, type TrackedSend } from "@/mail/send-phase";
import { type SendToastAction, sendToastView } from "@/mail/send-toast-view";
import { type SendSnapshot, sendTracker } from "@/mail/send-tracker";

const UNDO_ERRORS: ErrorMeta = { inlineErrors: ["AlreadySent"] };

export function useSendToasts(): UndoSend {
  const queryClient = useQueryClient();
  const navigate = useMailNavigate();
  const shown = useRef(new Map<OutboxId, string>());

  const reopen = (restored: RestoredDraft) => {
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

  const undo = useMutation({
    mutationFn: cancelSend,
    meta: UNDO_ERRORS,
    onSuccess: (restored, outboxId) => {
      sendTracker.undone(outboxId);
      reopen(restored);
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
    openSource(send);
  };

  const undoSend = (outboxId: OutboxId) => {
    if (!undo.isPending) {
      undo.mutate(outboxId);
    }
  };

  const present = useEffectEvent((sends: SendSnapshot) => {
    const now = Date.now();
    for (const send of sends.values()) {
      const view = sendToastView(send, now);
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
