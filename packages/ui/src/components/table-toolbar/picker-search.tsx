import { SearchGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { MENU_FIELD, MENU_SEARCH } from "@avazal/ui/lib/popup";
import type { ReactNode, Ref } from "react";

const LOOK = { field: MENU_FIELD, row: MENU_SEARCH } as const;

const PASS_THROUGH: ReadonlySet<string> = new Set(["ArrowUp", "Escape", "Tab"]);

const focusFirstItem = (input: HTMLElement) =>
  input
    .closest('[role="menu"]')
    ?.querySelector<HTMLElement>('[role^="menuitem"]')
    ?.focus();

export function PickerSearch({
  children,
  inputRef,
  glyph = <SearchGlyph height={13} width={13} />,
  label,
  look = "field",
  onChange,
  onSubmit,
  value,
}: {
  readonly children?: ReactNode;
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly glyph?: ReactNode;
  readonly label: string;
  readonly look?: keyof typeof LOOK;
  readonly onChange: (value: string) => void;
  readonly onSubmit?: () => void;
  readonly value: string;
}) {
  return (
    <label className={LOOK[look]}>
      {glyph}
      <input
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle"
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            focusFirstItem(event.currentTarget);
          }
          if (event.key === "Enter" && onSubmit !== undefined) {
            event.preventDefault();
            onSubmit();
          }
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
