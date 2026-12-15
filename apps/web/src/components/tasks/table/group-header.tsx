import { IconButton } from "@avazal/ui/components/buttons/icon-button";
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
  detail = null,
  label,
  lead,
  onAdd,
  onToggle,
  open,
  quiet,
}: {
  readonly className?: string;
  readonly count: number;
  readonly detail?: string | null;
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
        {detail === null ? null : (
          <span className="truncate text-ink-muted text-label leading-4">
            {detail}
          </span>
        )}
        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-alpha-8 px-1.25 font-medium text-2xs text-ink-muted tabular-nums">
          {count}
        </span>
      </button>
      {onAdd ? (
        <IconButton
          aria-label={`New item in ${label}`}
          className={cn(TOOL, "size-6")}
          data-design="todo-group-add"
          onClick={onAdd}
          size={null}
          type="button"
          variant={null}
        >
          <PlusGlyph />
        </IconButton>
      ) : null}
    </div>
  );
}
