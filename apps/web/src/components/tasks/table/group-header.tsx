import {
  CaretRightGlyph,
  PlusGlyph,
  SectionCaretGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import { TOOL } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function GroupHeader({
  className,
  count,
  label,
  lead,
  onAdd,
  onToggle,
  open,
  quiet,
}: {
  readonly className?: string;
  readonly count: number;
  readonly label: string;
  readonly lead?: ReactNode;
  readonly onAdd?: (() => void) | null;
  readonly onToggle: () => void;
  readonly open: boolean;
  readonly quiet: boolean;
}) {
  return (
    <div
      className={cn("flex h-8 w-full items-center bg-soft pr-2", className)}
      data-design="todo-group"
    >
      <button
        aria-expanded={open}
        className="flex h-full min-w-0 flex-1 items-center gap-2 pl-4 text-left outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        onClick={onToggle}
        type="button"
      >
        <span className="flex text-ink-muted">
          {open ? <SectionCaretGlyph /> : <CaretRightGlyph />}
        </span>
        {lead}
        <span
          className={cn(
            "truncate font-medium text-label leading-4",
            quiet ? "text-ink-muted" : "text-ink"
          )}
        >
          {label}
        </span>
        <span className="text-ink-faint text-xs tabular-nums leading-4">
          {count}
        </span>
      </button>
      {onAdd ? (
        <button
          aria-label={`New item in ${label}`}
          className={cn(TOOL, "size-6")}
          data-design="todo-group-add"
          onClick={onAdd}
          type="button"
        >
          <PlusGlyph />
        </button>
      ) : null}
    </div>
  );
}
