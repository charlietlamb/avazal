import type { Gap } from "@avazal/schema/mail/ai";
import {
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  useRef,
  useState,
} from "react";
import { isPlainEnter } from "@/lib/input/modifier-keys";
import { type DraftSegment, nextEmptyGap } from "@/mail/drafts/draft-body";
import {
  focusedGap,
  focusGap,
  readSegments,
  replaceBeforeCaret,
  textBeforeCaret,
} from "@/mail/drafts/draft-dom";
import { plainObjectText, useObjectPicker } from "@/objects/object-picker";

export interface DraftSurface {
  readonly editorRef: RefObject<HTMLDivElement | null>;
  readonly initial: readonly DraftSegment[];
  readonly onChange: () => void;
  readonly onFocus: (event: FocusEvent<HTMLDivElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  readonly onPointerDown: () => void;
}

export function useDraftEditorSurface({
  gaps,
  initial,
  onEdit,
}: {
  readonly gaps: readonly Gap[];
  readonly initial: readonly DraftSegment[];
  readonly onEdit: () => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const pointerFocus = useRef(false);
  const latest = useRef<readonly DraftSegment[]>(initial);
  const [segments, setSegments] = useState(initial);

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

  const [surface] = useState<DraftSurface>(() => ({
    editorRef,
    initial,
    onChange: () => {
      if (!editorRef.current) {
        return;
      }
      latest.current = readSegments(editorRef.current, gaps);
      picker.track(textBeforeCaret(editorRef.current));
      setSegments(latest.current);
      onEdit();
    },
    onFocus: (event) => {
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
    onKeyDown: (event) => keyDown.current(event),
    onPointerDown: () => {
      pointerFocus.current = true;
    },
  }));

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

  return {
    currentGap,
    focusOn,
    latest,
    objectMenu: picker.menu(editorRef),
    segments,
    surface,
  };
}
