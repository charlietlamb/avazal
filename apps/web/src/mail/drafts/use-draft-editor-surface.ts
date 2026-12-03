import type { Gap } from "@avazal/schema/mail/ai";
import {
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isCurrentTrigger } from "@/chat/composer/mentions/autocomplete";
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
  const [menuAnchor, setMenuAnchor] = useState<HTMLDivElement | null>(null);

  const focusOn = (gapId: number | null) => {
    if (gapId !== null && editorRef.current) {
      focusGap(editorRef.current, gapId);
    }
  };

  const currentGap = () =>
    editorRef.current ? focusedGap(editorRef.current) : null;

  const editorElement = useCallback(() => editorRef.current, []);
  const picker = useObjectPicker({
    container: editorElement,
    onPick: (picked) => {
      const editor = editorElement();
      if (
        editor !== null &&
        isCurrentTrigger(textBeforeCaret(editor), picked.match)
      ) {
        replaceBeforeCaret(
          editor,
          picked.match.query.length + 1,
          `${plainObjectText(picked)} `
        );
      }
    },
  });

  const handlers = useRef<Pick<DraftSurface, "onChange" | "onKeyDown"> | null>(
    null
  );

  const [surface] = useState<DraftSurface>(() => ({
    editorRef,
    initial,
    onChange: () => handlers.current?.onChange(),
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
    onKeyDown: (event) => handlers.current?.onKeyDown(event),
    onPointerDown: () => {
      pointerFocus.current = true;
    },
  }));

  useLayoutEffect(() => {
    handlers.current = {
      onChange: () => {
        const editor = editorRef.current;
        if (editor === null) {
          return;
        }
        latest.current = readSegments(editor, gaps);
        const before = textBeforeCaret(editor);
        setMenuAnchor(before === null ? null : editor);
        picker.track(before);
        setSegments(latest.current);
        onEdit();
      },
      onKeyDown: (event) => {
        if (
          !picker.onKeyDown(event) &&
          isPlainEnter(event) &&
          event.target instanceof HTMLInputElement
        ) {
          event.preventDefault();
          focusOn(nextEmptyGap(latest.current, currentGap()));
        }
      },
    };
  });

  return {
    currentGap,
    focusOn,
    latest,
    objectMenu: menuAnchor === null ? null : picker.menu(menuAnchor),
    segments,
    surface,
  };
}
