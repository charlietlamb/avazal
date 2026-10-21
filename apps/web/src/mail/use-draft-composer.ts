import { Attachment } from "@avazal/schema/attachment";
import type {
  Draft,
  ReplyRequest,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail-ai";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { useMutation } from "@tanstack/react-query";
import { Schema } from "effect";
import {
  type FocusEvent,
  type KeyboardEvent,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { toAppError } from "@/errors/app-error";
import { type ErrorMeta, handledInline } from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";
import { isPlainEnter } from "@/mail/compose-recipients";
import {
  adjacentGap,
  type DraftSegment,
  nextEmptyGap,
  parseDraftBody,
  savedBody,
  sendBlockedReason,
  sendCheck,
} from "@/mail/draft-body";
import { focusedGap, focusGap, readSegments } from "@/mail/draft-dom";
import { useMailActions } from "@/mail/mail-actions";
import type { DraftEdit } from "@/mail/mail-state";
import { missingTimes, offeredSlots } from "@/mail/proposed-slots";
import { useDraftAttachments } from "@/mail/use-draft-attachments";
import { useDraftAutosave } from "@/mail/use-draft-autosave";
import { useDraftEditor } from "@/mail/use-mail-ui";
import { type SendCheckSource, useSendGate } from "@/mail/use-send-gate";

const REPLY_ERRORS: ErrorMeta = {
  inlineErrors: [
    "AttachmentsTooLarge",
    "BadRequest",
    "Conflict",
    "InvalidAttachment",
    "NotFound",
    "Unknown",
  ],
};

const decodeAttachments = Schema.decodeSync(Schema.Array(Attachment));

const STILL_UPLOADING = "Wait for attachments to finish uploading.";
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
  const editor = useDraftEditor();
  const editorRef = useRef<HTMLDivElement>(null);
  const pointerFocus = useRef(false);
  const [initial] = useState(() =>
    parseDraftBody(draft.editedBody ?? content.body, content.gaps)
  );
  const latest = useRef<readonly DraftSegment[]>(initial);
  const [segments, setSegments] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const autosave = useDraftAutosave<DraftEdit>({
    initial: { body: savedBody(initial), attachments: draft.attachments },
    onError: (error) =>
      toastAppError(toAppError(error), () => autosave.flush()),
    save: (edit) => drafts.save(draft.id, edit),
  });
  const watchReply = useRef<() => void>(() => undefined);
  const attachments = useDraftAttachments({
    initial: draft.attachments,
    onChange: (attached) => {
      autosave.schedule({
        body: savedBody(latest.current),
        attachments: attached,
      });
      watchReply.current();
    },
  });
  const replyRequest = (reply: Omit<ReplyRequest, "attachments">) => ({
    ...reply,
    attachments: decodeAttachments(attachments.current()),
    timeZone: browserTimeZone(),
  });
  const replyCheck = (
    current: readonly DraftSegment[]
  ): SendCheckSource | null => {
    const check = sendCheck(current, { draftId: draft.id, stale });
    if (check.kind !== "ready") {
      return null;
    }
    return replySource(replyRequest(check.reply));
  };
  const replySource = (reply: ReplyRequest): SendCheckSource => ({
    key: JSON.stringify(reply),
    request: () =>
      Promise.resolve({ _tag: "reply", threadId: detail.thread.id, reply }),
  });
  const verdictGate = useSendGate(() => replyCheck(initial));
  watchReply.current = () => verdictGate.watch(replyCheck(latest.current));
  const [held, setHeld] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: async ({
      reply,
      sendAt,
    }: {
      readonly reply: ReplyRequest;
      readonly sendAt: Date | undefined;
    }) => {
      const outcome = await verdictGate.review(replySource(reply));
      if (outcome.kind === "held") {
        return outcome;
      }
      autosave.drop();
      await drafts.send(detail.thread.id, {
        ...reply,
        acknowledged: outcome.acknowledged,
        ...(sendAt === undefined ? {} : { sendAt }),
      });
      return outcome;
    },
    onMutate: () => setHeld(null),
    onSuccess: (outcome) => {
      if (outcome.kind === "held") {
        setHeld(outcome.notice);
      }
    },
    meta: REPLY_ERRORS,
  });
  const sent = send.data?.kind === "send";

  const focusOn = (gapId: number | null) => {
    if (gapId !== null && editorRef.current) {
      focusGap(editorRef.current, gapId);
    }
  };

  const currentGap = () =>
    editorRef.current ? focusedGap(editorRef.current) : null;

  const keyDown = useRef<(event: KeyboardEvent<HTMLElement>) => void>(
    () => undefined
  );

  const [surface] = useState(() => ({
    editorRef,
    initial,
    onChange: () => {
      if (!editorRef.current) {
        return;
      }
      latest.current = readSegments(editorRef.current, content.gaps);
      setSegments(latest.current);
      autosave.schedule({
        body: savedBody(latest.current),
        attachments: attachments.current(),
      });
      watchReply.current();
    },
    onFocus: (event: FocusEvent<HTMLDivElement>) => {
      const fromPointer = pointerFocus.current;
      pointerFocus.current = false;
      const editor = event.currentTarget;
      const entered = !editor.contains(event.relatedTarget);
      if (event.target === editor && entered && !fromPointer) {
        const gapId = nextEmptyGap(latest.current, null);
        if (gapId !== null) {
          focusGap(editor, gapId);
        }
      }
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => keyDown.current(event),
    onPointerDown: () => {
      pointerFocus.current = true;
    },
  }));

  const submit = (sendAt: Date | undefined) => {
    const check = sendCheck(segments, { draftId: draft.id, stale });
    if (check.kind === "blocked") {
      setAttempted(true);
      focusOn(check.gapId);
      return;
    }
    if (check.kind === "empty") {
      setHeld(NOTHING_TO_SEND);
      return;
    }
    if (attachments.uploading) {
      setHeld(STILL_UPLOADING);
      return;
    }
    if (check.kind === "ready" && !send.isPending) {
      send.mutate({ reply: replyRequest(check.reply), sendAt });
    }
  };

  const attemptSend = () => submit(undefined);

  const regenerate = async () => {
    await autosave.flush();
    drafts.request(detail);
  };

  const moveBetweenGaps = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Tab") {
      const direction = event.shiftKey ? "previous" : "next";
      const target = adjacentGap(segments, currentGap(), direction);
      if (target !== null) {
        event.preventDefault();
        focusOn(target);
      }
      return;
    }
    if (isPlainEnter(event) && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      focusOn(nextEmptyGap(segments, currentGap()));
    }
  };

  keyDown.current = moveBetweenGaps;

  useImperativeHandle(editor, () => ({
    canSend: () => !(stale || send.isPending || sent),
    focus: () => editorRef.current?.focus(),
    send: attemptSend,
  }));

  return {
    attachments,
    attemptSend,
    missingTimes: missingTimes(draft.times),
    offered: offeredSlots(draft.times, savedBody(segments)),
    regenerate,
    reason: held ?? (attempted ? sendBlockedReason(segments) : null),
    sendDialog: verdictGate.dialog,
    sendIssues: verdictGate.issues,
    scheduleSend: (at: Date) => submit(at),
    send,
    sent,
    sendFailed:
      send.error !== null &&
      handledInline(REPLY_ERRORS, toAppError(send.error)),
    surface,
  };
}
