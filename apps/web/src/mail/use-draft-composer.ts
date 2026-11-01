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
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { toAppError } from "@/errors/app-error";
import {
  type ErrorMeta,
  handledInline,
  INLINE_ERRORS,
} from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";
import { isPlainEnter } from "@/mail/compose-recipients";
import {
  type DraftSegment,
  emptyGapIds,
  nextEmptyGap,
  parseDraftBody,
  type ReplyContent,
  savedBody,
  sendBlockedReason,
  sendCheck,
  tabTarget,
} from "@/mail/draft-body";
import {
  focusedGap,
  focusGap,
  gapsAfterCaret,
  readSegments,
  replaceBeforeCaret,
  replaceText,
  setGapValue,
  textBeforeCaret,
} from "@/mail/draft-dom";
import { heldSendNote } from "@/mail/held-send";
import { useMailActions } from "@/mail/mail-actions";
import type { DraftEdit } from "@/mail/mail-state";
import { missingTimes, offeredSlots } from "@/mail/proposed-slots";
import { useDraftAttachments } from "@/mail/use-draft-attachments";
import { useDraftAutosave } from "@/mail/use-draft-autosave";
import { useDraftEditor, useMailUiDispatch } from "@/mail/use-mail-ui";
import { useReplyRecipients } from "@/mail/use-reply-recipients";
import { type SendCheckSource, useSendGate } from "@/mail/use-send-gate";
import { plainObjectText, useObjectPicker } from "@/objects/object-picker";

const REPLY_ERRORS: ErrorMeta = {
  inlineErrors: [
    "AttachmentsTooLarge",
    "BadRequest",
    "Conflict",
    "InvalidAttachment",
    "InvalidRecipients",
    "NotFound",
    "Unknown",
  ],
};

const decodeAttachments = Schema.decodeSync(Schema.Array(Attachment));

const draftNote = ({
  discardFailed,
  reason,
  regenerationFailed,
  sendFailed,
}: {
  readonly discardFailed: boolean;
  readonly reason: string | null;
  readonly regenerationFailed: boolean;
  readonly sendFailed: boolean;
}) => {
  if (discardFailed) {
    return "Couldn't discard. Try again.";
  }
  if (sendFailed) {
    return "Couldn't send. Try again.";
  }
  if (reason === null && regenerationFailed) {
    return "Couldn't regenerate. Your draft is unchanged.";
  }
  return reason;
};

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
  const dispatch = useMailUiDispatch();
  const editorRef = useRef<HTMLDivElement>(null);
  const [composing, setComposing] = useState(false);
  const pointerFocus = useRef(false);
  const [initial] = useState(() =>
    parseDraftBody(draft.editedBody ?? content.body, content.gaps)
  );
  const latest = useRef<readonly DraftSegment[]>(initial);
  const [segments, setSegments] = useState(initial);
  const [attempted, setAttempted] = useState(false);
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

  const picker = useObjectPicker({
    container: () => editorRef.current,
    onPick: (picked) => {
      if (editorRef.current) {
        replaceBeforeCaret(
          editorRef.current,
          picked.match.query.length + 1,
          `${plainObjectText(picked)} `
        );
      }
    },
  });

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
      picker.track(textBeforeCaret(editorRef.current));
      setSegments(latest.current);
      saveEdit();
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
    const addressed = recipients.commit();
    if (addressed.kind === "blocked") {
      setHeld(addressed.message);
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
    if (isPlainEnter(event) && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      focusOn(nextEmptyGap(segments, currentGap()));
    }
  };

  keyDown.current = (event) => {
    if (!picker.onKeyDown(event)) {
      moveBetweenGaps(event);
    }
  };

  const discard = useMutation({
    mutationFn: () => drafts.discard(draft.id),
    meta: INLINE_ERRORS,
  });

  const emptyGaps = emptyGapIds(segments).length;

  useEffect(() => {
    dispatch({
      type: "draft",
      draft: stale ? null : { focused: composing, emptyGaps },
    });
  }, [dispatch, composing, emptyGaps, stale]);

  useEffect(() => () => dispatch({ type: "draft", draft: null }), [dispatch]);

  const editing = () => {
    const root = editorRef.current;
    return root?.contains(root.ownerDocument.activeElement) ?? false;
  };

  useImperativeHandle(editor, () => ({
    canSend: () => !(stale || send.isPending || sent),
    discard: () => {
      if (!(send.isPending || discard.isPending)) {
        discard.mutate();
      }
    },
    fillGap: (value: string) => {
      const [gapId] = emptyGapIds(latest.current);
      if (gapId !== undefined && editorRef.current) {
        setGapValue(editorRef.current, gapId, value);
        surface.onChange();
      }
    },
    focus: () => editorRef.current?.focus(),
    gapPending: () => editing() && emptyGapIds(latest.current).length > 0,
    nextGap: () => {
      const root = editorRef.current;
      if (root) {
        focusOn(tabTarget(latest.current, currentGap(), gapsAfterCaret(root)));
      }
    },
    schedule: (at: Date) => submit(at),
    send: attemptSend,
    write: (text: string) => {
      if (editorRef.current) {
        replaceText(editorRef.current, text);
        surface.onChange();
      }
    },
  }));

  return {
    attachments,
    attemptSend,
    objectMenu: picker.menu(editorRef),
    composing,
    recipients,
    focusWithin: {
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setComposing(false);
        }
      },
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (editorRef.current?.contains(event.target)) {
          setComposing(true);
        }
      },
    },
    missingTimes: missingTimes(draft.times),
    offered: offeredSlots(draft.times, savedBody(segments)),
    regenerate,
    blocked: emptyGaps > 0,
    note: draftNote({
      discardFailed: discard.isError,
      reason:
        held ??
        (attempted ? sendBlockedReason(segments) : null) ??
        heldSendNote(draft.heldSend),
      regenerationFailed: draft.regenerationFailedAt !== null,
      sendFailed:
        send.error !== null &&
        handledInline(REPLY_ERRORS, toAppError(send.error)),
    }),
    sendDialog: verdictGate.dialog,
    sendIssues: verdictGate.issues,
    send,
    sent,
    surface,
  };
}
