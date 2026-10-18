import type { Attachment, AttachmentKind } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { attachmentMeta } from "@/mail/message-size";

const TILES: Record<
  AttachmentKind,
  { readonly label: string; readonly tone: string }
> = {
  pdf: { label: "PDF", tone: "bg-file-pdf text-file-pdf-foreground" },
  csv: { label: "CSV", tone: "bg-file-csv text-file-csv-foreground" },
  doc: { label: "DOC", tone: "bg-selected text-ink-secondary" },
  image: { label: "IMG", tone: "bg-selected text-ink-secondary" },
};

export function AttachmentCard({
  attachment,
}: {
  readonly attachment: Attachment;
}) {
  const tile = TILES[attachment.kind];
  return (
    <div className="flex w-[230px] shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--ring-line)]">
      <span
        className={cn(
          "flex h-8 w-7 shrink-0 items-center justify-center rounded font-semibold text-[9px] leading-3",
          tile.tone
        )}
      >
        {tile.label}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[13px] text-ink leading-4">
          {attachment.name}
        </span>
        <span className="text-ink-faint text-xs leading-4">
          {attachmentMeta(attachment)}
        </span>
      </div>
    </div>
  );
}
