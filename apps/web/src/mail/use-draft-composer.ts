import type {
  Draft,
  ReplyRequest,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail/ai";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import { useMutation } from "@tanstack/react-query";
import { Schema } from "effect";
import { useRef, useState } from "react";
import { toAppError } from "@/errors/app-error";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";
import { browserTimeZone } from "@/lib/browser-time-zone";
import {
  type DraftSegment,
  emptyGapIds,
  parseDraftBody,
  type ReplyContent,
  savedBody,
  sendBlockedReason,
  sendCheck,
} from "@/mail/draft-body";
import { draftNote } from "@/mail/draft-note";
import { heldSendNote } from "@/mail/held-send";
import { useMailActions } from "@/mail/mail-actions";
import type { DraftEdit } from "@/mail/mail-state";
import { missingTimes, offeredSlots } from "@/mail/proposed-slots";
import { SEND_ERRORS, SEND_FAILED } from "@/mail/send-errors";
import { useDraftAttachments } from "@/mail/use-draft-attachments";
import { useDraftAutosave } from "@/mail/use-draft-autosave";
import { useDraftEditorSurface } from "@/mail/use-draft-editor-surface";
import { useDraftHandle } from "@/mail/use-draft-handle";
import { useDraftPresence } from "@/mail/use-draft-presence";
import { useGatedSend } from "@/mail/use-gated-send";
import { useReplyRecipients } from "@/mail/use-reply-recipients";
import type { SendCheckSource } from "@/mail/use-send-gate";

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
  const watchReply = useRef<() => void>(() => undefined);
  const saveEdit = () => {
    autosave.schedule({
      body: savedBody(latest.current),
      attachments: attachments.current(),
      recipients: recipients.current(),
    });
    watchReply.current();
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
    timeZone: browserTimeZone(),
  });
  const replyCheck = (
    current: readonly DraftSegment[]
  ): SendCheckSource | null => {
    const check = sendCheck(current, { draftId: draft.id, stale });
    if (check.kind !== "ready" || recipients.current().to.length === 0) {
      return null;
    }
    return replySource(replyRequest(check.reply));
  };
  const replySource = (reply: ReplyRequest): SendCheckSource => ({
    key: JSON.stringify(reply),
    request: () =>
      Promise.resolve({ _tag: "reply", threadId: detail.thread.id, reply }),
  });
  const gated = useGatedSend({
    failureNotice: () => SEND_FAILED,
    initial: () => replyCheck(initial),
    meta: SEND_ERRORS,
    prepare: (reply: ReplyRequest) =>
      Promise.resolve({
        source: replySource(reply),
        deliver: async (options) => {
          autosave.drop();
          await drafts.send(detail.thread.id, { ...reply, ...options });
        },
      }),
  });
  watchReply.current = () => gated.watch(replyCheck(latest.current));
  const { send, sent } = gated;

  const submit = (sendAt: Date | undefined) => {
    const check = sendCheck(segments, { draftId: draft.id, stale });
    if (check.kind === "blocked") {
      setAttempted(true);
      focusOn(check.gapId);
      return;
    }
    if (check.kind === "empty") {
      gated.setNotice(NOTHING_TO_SEND);
      return;
    }
    if (check.kind === "stale" || !gated.ready(attachments.uploading)) {
      return;
    }
    const addressed = recipients.commit();
    if (addressed.kind === "blocked") {
      gated.setNotice(addressed.message);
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
    note: draftNote({
      discardFailed: discard.isError,
      reason:
        gated.notice ??
        (attempted ? sendBlockedReason(segments) : null) ??
        heldSendNote(draft.heldSend),
      regenerationFailed: draft.regenerationFailedAt !== null,
    }),
    sendDialog: gated.dialog,
    sendIssues: gated.issues,
    send,
    sent,
    surface,
  };
}
