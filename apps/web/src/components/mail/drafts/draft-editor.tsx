import { cn } from "@avazal/ui/lib/utils";
import {
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type RefObject,
} from "react";
import { GapChip } from "@/components/mail/drafts/gap-chip";
import { type DraftSegment, draftParagraphs } from "@/mail/drafts/draft-body";
import { PARAGRAPH } from "@/mail/drafts/draft-dom";

interface DraftEditorProps {
  readonly editorRef: RefObject<HTMLDivElement | null>;
  readonly initial: readonly DraftSegment[];
  readonly onChange: () => void;
  readonly onFocus: (event: FocusEvent<HTMLDivElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  readonly onPointerDown: () => void;
  readonly stale: boolean;
}

function DraftEditorSurface({
  editorRef,
  initial,
  onChange,
  onFocus,
  onKeyDown,
  onPointerDown,
  stale,
}: DraftEditorProps) {
  return (
    <div
      aria-label="Draft reply"
      aria-multiline
      className={cn(
        "min-h-5.25 whitespace-pre-wrap text-sm leading-5.25 caret-caret outline-none [overflow-wrap:anywhere] [&>[data-paragraph]:not(:first-child)]:mt-2",
        stale ? "text-ink-faint" : "text-ink-body"
      )}
      contentEditable="plaintext-only"
      data-primary-input=""
      onFocus={onFocus}
      onInput={onChange}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      ref={editorRef}
      role="textbox"
      spellCheck
      suppressContentEditableWarning
      tabIndex={0}
    >
      {draftParagraphs(initial).map((paragraph, index) => (
        <div {...PARAGRAPH} key={`paragraph:${index}`}>
          {paragraph.map((segment) =>
            segment.kind === "gap" ? (
              <GapChip gap={segment.gap} key={`gap:${segment.gap.id}`} />
            ) : (
              segment.text
            )
          )}
        </div>
      ))}
    </div>
  );
}

export const DraftEditor = memo(
  DraftEditorSurface,
  (previous, next) => previous.stale === next.stale
);
