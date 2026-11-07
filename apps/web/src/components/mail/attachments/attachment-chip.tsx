import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import { AttachmentChipDetail } from "@/components/mail/attachments/attachment-chip-detail";
import { FileBadge } from "@/components/mail/attachments/file-badge";
import type { AttachmentChip as Chip } from "@/mail/compose/compose-attachments";

const percent = (progress: number) => `${Math.round(progress * 100)}%`;

export function AttachmentChip({
  chip,
  onRemove,
  onRetry,
}: {
  readonly chip: Chip;
  readonly onRemove: () => void;
  readonly onRetry?: () => void;
}) {
  const failed = chip.state._tag === "Failed";
  return (
    <li
      className={cn(
        "flex h-11 w-53 shrink-0 items-center gap-2.5 rounded-lg border bg-panel pr-2 pl-2.5",
        failed ? "border-destructive/40 bg-destructive/5" : "border-border"
      )}
    >
      {chip.state._tag === "Ready" ? (
        <FileBadge filename={chip.filename} />
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-label leading-4",
              failed ? "text-destructive" : "text-ink"
            )}
            title={chip.filename}
          >
            {chip.filename}
          </span>
          {chip.state._tag === "Uploading" ? (
            <span className="text-ink-muted text-xs tabular-nums leading-4">
              {percent(chip.state.progress)}
            </span>
          ) : null}
        </span>
        <AttachmentChipDetail chip={chip} onRetry={onRetry} />
      </span>
      <button
        aria-label={`Remove ${chip.filename}`}
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded text-ink-faint outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
          failed && "text-destructive hover:text-destructive"
        )}
        onClick={onRemove}
        type="button"
      >
        <XIcon className="size-3" weight="bold" />
      </button>
    </li>
  );
}
