import { formatSize } from "@avazal/schema/mail/content/attachment";
import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import {
  type AttachmentChip as Chip,
  uploadedLabel,
} from "@/mail/compose/compose-attachments";

export function AttachmentChipMeta({
  chip,
  onRetry,
}: {
  readonly chip: Chip;
  readonly onRetry?: () => void;
}) {
  switch (chip.state._tag) {
    case "Uploading":
      return (
        <FileChip.Meta>
          {uploadedLabel(chip.size, chip.state.progress)}
        </FileChip.Meta>
      );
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
