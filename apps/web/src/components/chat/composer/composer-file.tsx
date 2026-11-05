import { formatSize } from "@avazal/schema/attachment";
import { FileChip } from "@avazal/ui/components/file-chip";
import type { FileChipState } from "@avazal/ui/lib/file-chip-styles";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type {
  ComposerAttachment,
  UploadState,
} from "@/chat/composer/composer-state";
import { useComposer } from "@/components/chat/composer/composer-context";
import { COMPOSER_FILE_ICONS } from "@/components/chat/composer/composer-icons";
import { fileKindOf } from "@/components/chat/file-kind";
import { fileExtension } from "@/lib/file-name";

const CHIP_STATE: Readonly<Record<UploadState["_tag"], FileChipState>> = {
  Uploading: "uploading",
  Uploaded: "ready",
  Failed: "failed",
};

export function ComposerFile({
  attachment,
  className,
}: {
  readonly attachment: ComposerAttachment;
  readonly className?: string;
}) {
  const { actions } = useComposer();
  const upload = attachment.state;
  const extension = fileExtension(attachment.name);
  const { icon, tone } = fileKindOf(extension);
  const Glyph = COMPOSER_FILE_ICONS[extension.toUpperCase()] ?? icon;
  return (
    <FileChip
      className={className}
      state={CHIP_STATE[upload._tag]}
      title={attachment.name}
    >
      <FileChip.Body className="pr-1.5">
        <FileChip.Icon
          render={
            <Glyph className={upload._tag === "Failed" ? undefined : tone} />
          }
        />
        <FileChip.Name>{attachment.name}</FileChip.Name>
        {upload._tag === "Failed" ? (
          <FileChip.Meta>
            {upload.reason} ·{" "}
            <button
              className={cn(
                "rounded-xs font-medium outline-none hover:underline",
                FOCUS_RING
              )}
              onClick={() => actions.retryAttachment(attachment)}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              Retry
            </button>
          </FileChip.Meta>
        ) : (
          <FileChip.Meta>
            {upload._tag === "Uploading"
              ? `${Math.round(upload.progress * 100)}%`
              : formatSize(attachment.size)}
          </FileChip.Meta>
        )}
        <FileChip.Remove
          aria-label={`Remove ${attachment.name}`}
          onClick={() => actions.removeAttachment(attachment.id)}
          onMouseDown={(event) => event.preventDefault()}
        />
      </FileChip.Body>
      {upload._tag === "Uploading" ? (
        <FileChip.Progress value={upload.progress} />
      ) : null}
    </FileChip>
  );
}
