import { RECIPIENT_LABELS } from "@/mail/compose/compose-send";

const ROWS = ["cc", "bcc"] as const;

type CopyRow = (typeof ROWS)[number];

export function ComposeCopyToggles({
  shown,
  onToggle,
}: {
  readonly shown: Readonly<Record<CopyRow, boolean>>;
  readonly onToggle: (row: CopyRow) => void;
}) {
  return (
    <div className="flex shrink-0 items-center">
      {ROWS.map((row) => (
        <button
          aria-pressed={shown[row]}
          className="flex h-7 items-center rounded-sm px-2 text-ink-muted text-xs leading-4 outline-none hover:bg-alpha-4 hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/40 aria-pressed:text-ink-secondary"
          key={row}
          onClick={() => onToggle(row)}
          type="button"
        >
          {RECIPIENT_LABELS[row]}
        </button>
      ))}
    </div>
  );
}
