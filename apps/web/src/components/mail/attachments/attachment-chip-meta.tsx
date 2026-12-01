import { formatSize } from "@avazal/schema/mail/content/attachment";
import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import type { AttachmentChip as Chip } from "@/mail/compose/compose-attachments";

const percent = (progress: number) => `${Math.round(progress * 100)}%`;

export function AttachmentChipMeta({
  chip,
  onRetry,
}: {
  readonly chip: Chip;
  readonly onRetry?: () => void;
}) {
  switch (chip.state._tag) {
    case "Uploading":
      return <FileChip.Meta>{percent(chip.state.progress)}</FileChip.Meta>;
    case "Failed":
      return (
        <FileChip.Meta className="truncate">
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
        </FileChip.Meta>
      );
    default:
      return <FileChip.Meta>{formatSize(chip.size)}</FileChip.Meta>;
  }
}
