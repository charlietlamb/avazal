import { formatSize } from "@avazal/schema/mail/content/attachment";
import { ProgressTrack } from "@avazal/ui/components/media/progress-track";
import type { AttachmentChip as Chip } from "@/mail/compose/compose-attachments";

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
        <ProgressTrack
          className="mt-1.5 h-0.75 overflow-hidden rounded-full bg-selected"
          fillClassName="rounded-full bg-brand transition-transform duration-enter ease-out motion-reduce:transition-none"
          value={chip.state.progress}
        />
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
