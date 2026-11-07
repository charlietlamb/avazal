import { SearchGlyph } from "@/components/tasks/table/sheet-icons";

const PASS_THROUGH: ReadonlySet<string> = new Set([
  "ArrowDown",
  "ArrowUp",
  "Escape",
  "Tab",
]);

export function PickerSearch({
  label,
  onChange,
  value,
}: {
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  return (
    <label className="flex h-7 items-center gap-1.5 px-2 text-icon">
      <SearchGlyph height={13} width={13} />
      <input
        aria-label={label}
        className="w-full min-w-0 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-subtle"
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
