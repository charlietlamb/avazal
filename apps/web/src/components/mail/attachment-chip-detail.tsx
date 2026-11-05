import { formatSize } from "@avazal/schema/attachment";
import type { AttachmentChip as Chip } from "@/mail/compose-attachments";

export function AttachmentChipDetail({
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
