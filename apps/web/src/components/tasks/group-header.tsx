import { cn } from "@avazal/ui/lib/utils";
import {
  CaretDownGlyph,
  CaretRightGlyph,
} from "@/components/tasks/sheet-icons";

export const FULL_ROW = "flex h-full w-full items-center gap-2.5 pl-6";

const LABEL = {
  group: "font-semibold text-ink",
  quiet: "font-medium text-ink-muted",
} as const;

export function GroupHeader({
  count,
  label,
  onToggle,
  open,
  tone,
}: {
  readonly count: number;
  readonly label: string;
  readonly onToggle: (() => void) | null;
  readonly open: boolean;
  readonly tone: keyof typeof LABEL;
}) {
  const Caret = open ? CaretDownGlyph : CaretRightGlyph;
  return (
    <button
      aria-expanded={open}
      className={cn(
        FULL_ROW,
        "text-left outline-none focus-visible:bg-alpha-4"
      )}
      disabled={onToggle === null}
      onClick={onToggle ?? undefined}
      type="button"
    >
      <span className="flex w-3.5 shrink-0 justify-center text-icon">
        <Caret />
      </span>
      <span className={cn("truncate text-label leading-4.5", LABEL[tone])}>
        {label}
      </span>
      <span className="text-ink-subtle text-label tabular-nums leading-4.5">
        {count}
      </span>
    </button>
  );
}
