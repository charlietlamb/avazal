import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import type { FileChipState } from "@avazal/ui/lib/styles/file-chip-styles";
import { FileIcon } from "@phosphor-icons/react";
import { AttachmentChipMeta } from "@/components/mail/attachments/attachment-chip-meta";
import type { AttachmentChip as Chip } from "@/mail/compose/compose-attachments";

const FILE_STATES: Readonly<Record<Chip["state"]["_tag"], FileChipState>> = {
  Ready: "ready",
  Uploading: "uploading",
  Failed: "failed",
};

export function AttachmentChip({
  chip,
  onRemove,
  onRetry,
}: {
  readonly chip: Chip;
  readonly onRemove: () => void;
  readonly onRetry?: () => void;
}) {
  return (
    <li className="flex min-w-0">
      <FileChip className="h-8 pr-1" state={FILE_STATES[chip.state._tag]}>
        <FileChip.Body>
          <FileChip.Icon
            render={<FileIcon className="text-icon" weight="bold" />}
          />
          <FileChip.Name title={chip.filename}>{chip.filename}</FileChip.Name>
          <AttachmentChipMeta chip={chip} onRetry={onRetry} />
        </FileChip.Body>
        {chip.state._tag === "Uploading" ? (
          <>
            <span
              aria-hidden
              className="absolute inset-x-2 bottom-1 h-0.5 rounded-xs bg-border"
            />
            <FileChip.Progress
              className="inset-x-2 bottom-1 rounded-xs bg-ink"
              value={chip.state.progress}
            />
          </>
        ) : null}
        <FileChip.Remove
          aria-label={`Remove ${chip.filename}`}
          onClick={onRemove}
        />
      </FileChip>
    </li>
  );
}
