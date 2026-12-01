import { SectionCaretGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";

export const ROW =
  "flex h-8 w-full shrink-0 items-center rounded-md px-2 text-left text-label leading-4.5 outline-none";
export const PICK_ROW = `${ROW} hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4`;

export function RowText({
  caret = false,
  dim = false,
  label,
  muted = false,
  value,
}: {
  readonly caret?: boolean;
  readonly dim?: boolean;
  readonly label: string;
  readonly muted?: boolean;
  readonly value: string;
}) {
  return (
    <>
      <span
        className={cn(
          "w-26 shrink-0",
          dim ? "text-ink-subtle" : "text-ink-faint"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "min-w-0 truncate",
          muted ? "text-ink-subtle" : "text-ink-secondary"
        )}
      >
        {value}
      </span>
      {caret ? (
        <SectionCaretGlyph className="ml-auto shrink-0 text-ink-subtle" />
      ) : null}
    </>
  );
}
