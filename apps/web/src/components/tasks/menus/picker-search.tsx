import { MENU_FIELD } from "@avazal/ui/lib/popup";
import type { ReactNode } from "react";
import { SearchGlyph } from "@/components/tasks/table/sheet-icons";

const PASS_THROUGH: ReadonlySet<string> = new Set([
  "ArrowDown",
  "ArrowUp",
  "Escape",
  "Tab",
]);

export function PickerSearch({
  glyph = <SearchGlyph height={13} width={13} />,
  label,
  onChange,
  value,
}: {
  readonly glyph?: ReactNode;
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  return (
    <label className={MENU_FIELD}>
      {glyph}
      <input
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle"
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (!PASS_THROUGH.has(event.key)) {
            event.stopPropagation();
          }
        }}
        placeholder={label}
        value={value}
      />
    </label>
  );
}
