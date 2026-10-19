import { cn } from "@avazal/ui/lib/utils";
import {
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type RefObject,
} from "react";
import { GapChip } from "@/components/mail/gap-chip";
import type { DraftSegment } from "@/mail/draft-body";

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
        "min-h-[44px] whitespace-pre-wrap text-[14px] leading-[22px] outline-none [overflow-wrap:anywhere]",
        stale ? "text-ink-faint" : "text-ink"
      )}
      contentEditable="plaintext-only"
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
      {initial.map((segment) =>
        segment.kind === "gap" ? (
          <GapChip gap={segment.gap} key={`gap:${segment.gap.id}`} />
        ) : (
          segment.text
        )
      )}
    </div>
  );
}

export const DraftEditor = memo(
  DraftEditorSurface,
  (previous, next) => previous.stale === next.stale
);
