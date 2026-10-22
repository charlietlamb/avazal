const ROWS = [
  { row: "cc", label: "Cc" },
  { row: "bcc", label: "Bcc" },
] as const;

type CopyRow = (typeof ROWS)[number]["row"];

export function ComposeCopyToggles({
  shown,
  onToggle,
}: {
  readonly shown: Readonly<Record<CopyRow, boolean>>;
  readonly onToggle: (row: CopyRow) => void;
}) {
  return (
    <div className="flex shrink-0 items-center">
      {ROWS.map(({ row, label }) => (
        <button
          aria-pressed={shown[row]}
          className="flex h-7 items-center rounded-sm px-2 text-ink-muted text-xs leading-4 outline-none hover:bg-alpha-4 hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/40 aria-pressed:text-ink-secondary"
          key={row}
          onClick={() => onToggle(row)}
          type="button"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
