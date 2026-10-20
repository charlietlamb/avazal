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
    <div className="flex h-6 shrink-0 items-center gap-1">
      {ROWS.map(({ row, label }) => (
        <button
          aria-pressed={shown[row]}
          className="rounded px-0.5 text-[13px] text-ink-faint leading-4 outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/40 aria-pressed:text-ink-secondary"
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
