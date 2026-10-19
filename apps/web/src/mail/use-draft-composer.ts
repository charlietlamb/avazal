import type {
  Draft,
  ReplyRequest,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail-ai";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { useMutation } from "@tanstack/react-query";
import {
  type FocusEvent,
  type KeyboardEvent,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { toAppError } from "@/errors/app-error";
import { type ErrorMeta, handledInline } from "@/errors/error-policy";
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
import { makeSendGate } from "@/mail/send-gate";
import { useDraftAutosave } from "@/mail/use-draft-autosave";
import { useDraftEditor } from "@/mail/use-mail-ui";
import { useSendGate } from "@/mail/use-send-gate";

const REPLY_ERRORS: ErrorMeta = {
  inlineErrors: ["BadRequest", "Conflict", "NotFound", "Unknown"],
};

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
  const autosave = useDraftAutosave({
    initial: savedBody(initial),
    save: (body) => drafts.save(draft.id, body).catch(() => undefined),
  });
  const [gate] = useState(makeSendGate);
  const verdictGate = useSendGate();
  const [held, setHeld] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (reply: ReplyRequest) => drafts.send(detail.thread.id, reply),
    meta: REPLY_ERRORS,
  });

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
      autosave.schedule(savedBody(latest.current));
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
    if (check.kind === "ready") {
      gate
        .run(async () => {
          const reply = { ...check.reply, timeZone: browserTimeZone() };
          const outcome = await verdictGate.review(
            { _tag: "reply", threadId: detail.thread.id, reply },
            JSON.stringify(check.reply)
          );
          if (outcome.kind === "held") {
            setHeld(outcome.notice);
            return;
          }
          setHeld(null);
          autosave.drop();
          await send.mutateAsync({
            ...reply,
            acknowledged: outcome.acknowledged,
            ...(sendAt === undefined ? {} : { sendAt }),
          });
        })
        .catch(() => undefined);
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
    canSend: () => !(stale || send.isPending || send.isSuccess),
    focus: () => editorRef.current?.focus(),
    send: attemptSend,
  }));

  return {
    attemptSend,
    regenerate,
    reason: held ?? (attempted ? sendBlockedReason(segments) : null),
    sendDialog: verdictGate.dialog,
    sendWarnings: verdictGate.warnings,
    scheduleSend: (at: Date) => submit(at),
    send,
    sendFailed:
      send.error !== null &&
      handledInline(REPLY_ERRORS, toAppError(send.error)),
    surface,
  };
}
