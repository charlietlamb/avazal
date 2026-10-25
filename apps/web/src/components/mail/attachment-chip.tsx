import { formatSize } from "@avazal/schema/attachment";
import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import { FileBadge } from "@/components/mail/file-badge";
import type { AttachmentChip as Chip } from "@/mail/compose-attachments";

const percent = (progress: number) => `${Math.round(progress * 100)}%`;

function ChipDetail({
  chip,
  onRetry,
}: {
  readonly chip: Chip;
  readonly onRetry?: () => void;
}) {
  switch (chip.state._tag) {
    case "Uploading":
      return (
        <span className="mt-1.5 block h-0.75 overflow-hidden rounded-full bg-selected">
          <span
            className="block h-full origin-left rounded-full bg-brand transition-transform duration-150 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${chip.state.progress})` }}
          />
        </span>
      );
    case "Failed":
      return (
        <span className="block truncate text-destructive text-xs leading-4">
          {chip.state.message}
          {onRetry ? (
            <>
              {" · "}
              <button
                className="font-medium underline-offset-2 outline-none hover:underline focus-visible:underline"
                onClick={onRetry}
                type="button"
              >
                Retry
              </button>
            </>
          ) : null}
        </span>
      );
    default:
      return (
        <span className="block text-ink-muted text-xs tabular-nums leading-4">
          {formatSize(chip.size)}
        </span>
      );
  }
}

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
        <ChipDetail chip={chip} onRetry={onRetry} />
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
