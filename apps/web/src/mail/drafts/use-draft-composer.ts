import type {
  Draft,
  ReplyRequest,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail/ai";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import { useMutation } from "@tanstack/react-query";
import { Schema } from "effect";
import { useState } from "react";
import { toAppError } from "@/errors/app-error";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";
import {
  missingTimes,
  offeredSlots,
} from "@/mail/compose/meetings/proposed-slots";
import { useReplyRecipients } from "@/mail/compose/recipients/use-reply-recipients";
import {
  emptyGapIds,
  parseDraftBody,
  type ReplyContent,
  savedBody,
  sendBlockedReason,
  sendCheck,
} from "@/mail/drafts/draft-body";
import { draftNote } from "@/mail/drafts/draft-note";
import { useDraftAttachments } from "@/mail/drafts/use-draft-attachments";
import { useDraftAutosave } from "@/mail/drafts/use-draft-autosave";
import { useDraftEditorSurface } from "@/mail/drafts/use-draft-editor-surface";
import { useDraftHandle } from "@/mail/drafts/use-draft-handle";
import { useDraftPresence } from "@/mail/drafts/use-draft-presence";
import { heldSendNote } from "@/mail/sending/held-send";
import { SEND_ERRORS, SEND_FAILED } from "@/mail/sending/send-errors";
import { useSend } from "@/mail/sending/use-send";
import type { DraftEdit } from "@/mail/state/mail-state";
import { useMailActions } from "@/mail/threads/mail-actions";

const decodeAttachments = Schema.decodeSync(Schema.Array(Attachment));

const NOTHING_TO_SEND = "Write a reply to send.";

export function useDraftComposer({
  content,
  detail,
  draft,
  stale,
}: {
  readonly content: Draft;
  readonly detail: ThreadDetail;
  readonly draft: ThreadDraft;
  readonly stale: boolean;
}) {
  const { drafts } = useMailActions();
  const [initial] = useState(() =>
    parseDraftBody(draft.editedBody ?? content.body, content.gaps)
  );
  const [attempted, setAttempted] = useState(false);
  const { currentGap, focusOn, latest, objectMenu, segments, surface } =
    useDraftEditorSurface({
      gaps: content.gaps,
      initial,
      onEdit: () => {
        saveEdit();
        presence.edited();
      },
    });
  const presence = useDraftPresence({
    editorRef: surface.editorRef,
    latest,
    stale,
  });
  const autosave = useDraftAutosave<DraftEdit>({
    initial: {
      body: savedBody(initial),
      attachments: draft.attachments,
      recipients: draft.recipients,
    },
    onError: (error) =>
      toastAppError(toAppError(error), () => autosave.flush()),
    save: (edit) => drafts.save(draft.id, edit),
  });
  const saveEdit = () => {
    autosave.schedule({
      body: savedBody(latest.current),
      attachments: attachments.current(),
      recipients: recipients.current(),
    });
  };
  const recipients = useReplyRecipients({
    initial: draft.recipients,
    onChange: () => saveEdit(),
  });
  const attachments = useDraftAttachments({
    initial: draft.attachments,
    onChange: () => saveEdit(),
  });
  const replyRequest = (reply: ReplyContent): ReplyRequest => ({
    ...reply,
    recipients: recipients.current(),
    attachments: decodeAttachments(attachments.current()),
  });
  const sending = useSend({
    failureNotice: () => SEND_FAILED,
    meta: SEND_ERRORS,
    deliver: async (reply: ReplyRequest, sendAt) => {
      autosave.drop();
      await drafts.send(detail.thread.id, {
        ...reply,
        ...(sendAt === undefined ? {} : { sendAt }),
      });
    },
  });
  const { send, sent } = sending;

  const submit = (sendAt: Date | undefined) => {
    const check = sendCheck(segments, { draftId: draft.id, stale });
    if (check.kind === "blocked") {
      setAttempted(true);
      focusOn(check.gapId);
      return;
    }
    if (check.kind === "empty") {
      sending.setNotice(NOTHING_TO_SEND);
      return;
    }
    if (check.kind === "stale" || !sending.ready(attachments.uploading)) {
      return;
    }
    const addressed = recipients.commit();
    if (addressed.kind === "blocked") {
      sending.setNotice(addressed.message);
      return;
    }
    send.mutate({ payload: replyRequest(check.reply), sendAt });
  };

  const attemptSend = () => submit(undefined);

  const regenerate = async () => {
    await autosave.flush();
    drafts.request(detail);
  };

  const discard = useMutation({
    mutationFn: () => drafts.discard(draft.id),
    meta: INLINE_ERRORS,
  });

  const keep = useMutation({
    mutationFn: () => drafts.keep(draft.id),
    meta: INLINE_ERRORS,
  });

  useDraftHandle({
    canSend: () => !(stale || send.isPending || sent),
    currentGap,
    discard: () => {
      if (!(send.isPending || discard.isPending)) {
        discard.mutate();
      }
    },
    editorRef: surface.editorRef,
    focusOn,
    latest,
    onChange: surface.onChange,
    schedule: (at: Date) => submit(at),
    send: attemptSend,
  });

  const emptyGaps = emptyGapIds(segments).length;

  return {
    attachments,
    attemptSend,
    objectMenu,
    composing: presence.composing,
    recipients,
    focusWithin: presence.focusWithin,
    missingTimes: missingTimes(draft.times),
    offered: offeredSlots(draft.times, savedBody(segments)),
    regenerate,
    blocked: emptyGaps > 0,
    emptyGaps,
    keep: () => keep.mutate(),
    schedule: (at: Date) => submit(at),
    note: draftNote({
      discardFailed: discard.isError,
      keepFailed: keep.isError,
      reason:
        sending.notice ??
        (attempted ? sendBlockedReason(segments) : null) ??
        heldSendNote(draft.heldSend),
      regenerationFailed: draft.regenerationFailedAt !== null,
    }),
    send,
    sent,
    surface,
  };
}
