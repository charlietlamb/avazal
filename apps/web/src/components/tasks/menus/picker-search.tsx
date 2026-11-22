import { MENU_FIELD } from "@avazal/ui/lib/popup";
import type { ReactNode, Ref } from "react";
import { SearchGlyph } from "@/components/tasks/table/sheet-icons";

const PASS_THROUGH: ReadonlySet<string> = new Set([
  "ArrowDown",
  "ArrowUp",
  "Escape",
  "Tab",
]);

export function PickerSearch({
  inputRef,
  children,
  glyph = <SearchGlyph height={13} width={13} />,
  label,
  onChange,
  value,
}: {
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly children?: ReactNode;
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
        ref={inputRef}
        value={value}
      />
      {children}
    </label>
  );
}
