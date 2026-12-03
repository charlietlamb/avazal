import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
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
          className={`flex h-6 items-center rounded-item px-1 font-medium text-ink-faint text-xs leading-4 outline-none hover:bg-alpha-4 hover:text-ink-secondary ${FOCUS_RING} aria-pressed:text-ink-secondary`}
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
