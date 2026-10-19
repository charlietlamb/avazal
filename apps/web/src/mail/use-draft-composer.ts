import type { Draft, ReplyRequest, ThreadDraft } from "@avazal/schema/mail-ai";
import { useMutation } from "@tanstack/react-query";
import { type FocusEvent, type KeyboardEvent, useRef, useState } from "react";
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
import { useDraftAutosave } from "@/mail/use-draft-autosave";

const isSendKey = (event: KeyboardEvent) =>
  event.key === "Enter" && (event.metaKey || event.ctrlKey);

export function useDraftComposer({
  content,
  draft,
  threadId,
}: {
  readonly content: Draft;
  readonly draft: ThreadDraft;
  readonly threadId: string;
}) {
  const { drafts } = useMailActions();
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
  const send = useMutation({
    mutationFn: (reply: ReplyRequest) => drafts.send(threadId, reply),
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

  const attemptSend = () => {
    const check = sendCheck(segments);
    if (check.kind === "blocked") {
      setAttempted(true);
      focusOn(check.gapId);
      return;
    }
    if (check.kind === "ready" && !send.isPending) {
      autosave.drop();
      send.mutate(check.reply);
    }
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
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      focusOn(nextEmptyGap(segments, currentGap()));
    }
  };

  keyDown.current = (event) => {
    if (isSendKey(event)) {
      event.preventDefault();
      attemptSend();
      return;
    }
    moveBetweenGaps(event);
  };

  return {
    attemptSend,
    reason: attempted ? sendBlockedReason(segments) : null,
    send,
    surface,
  };
}
