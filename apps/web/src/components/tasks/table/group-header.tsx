import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  CaretRightGlyph,
  SectionCaretGlyph,
} from "@/components/tasks/table/sheet-icons";

export function GroupHeader({
  count,
  label,
  lead,
  onToggle,
  open,
  quiet,
}: {
  readonly count: number;
  readonly label: string;
  readonly lead?: ReactNode;
  readonly onToggle: () => void;
  readonly open: boolean;
  readonly quiet: boolean;
}) {
  return (
    <button
      aria-expanded={open}
      className="flex h-7.5 w-full items-center gap-2 bg-soft pl-4 text-left outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
      data-design="todo-group"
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
  );
}
