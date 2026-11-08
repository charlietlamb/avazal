import { type RefObject, useImperativeHandle } from "react";
import {
  type DraftSegment,
  emptyGapIds,
  tabTarget,
} from "@/mail/drafts/draft-body";
import {
  gapsAfterCaret,
  replaceText,
  setGapValue,
} from "@/mail/drafts/draft-dom";
import { useDraftEditor } from "@/mail/state/use-mail-ui";

export function useDraftHandle({
  canSend,
  currentGap,
  discard,
  editorRef,
  focusOn,
  latest,
  onChange,
  schedule,
  send,
}: {
  readonly canSend: () => boolean;
  readonly currentGap: () => number | null;
  readonly discard: () => void;
  readonly editorRef: RefObject<HTMLDivElement | null>;
  readonly focusOn: (gapId: number | null) => void;
  readonly latest: RefObject<readonly DraftSegment[]>;
  readonly onChange: () => void;
  readonly schedule: (at: Date) => void;
  readonly send: () => void;
}) {
  const editor = useDraftEditor();

  const editing = () => {
    const root = editorRef.current;
    return root?.contains(root.ownerDocument.activeElement) ?? false;
  };

  useImperativeHandle(editor, () => ({
    canSend,
    discard,
    fillGap: (value: string) => {
      const [gapId] = emptyGapIds(latest.current);
      if (gapId !== undefined && editorRef.current) {
        setGapValue(editorRef.current, gapId, value);
        onChange();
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
    schedule,
    send,
    write: (text: string) => {
      if (editorRef.current) {
        replaceText(editorRef.current, text);
        onChange();
      }
    },
  }));
}
