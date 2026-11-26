import { ExternalId } from "@avazal/schema/chat/ids";
import { taskFileId } from "@avazal/schema/tasks/task-files";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { PaperclipIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { sentPreview } from "@/chat/composer/sending/sent-previews";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { AttachmentRemove } from "@/components/chat/composer/attachments/attachment-remove";
import {
  MEDIA_TILE,
  TILE_COVER,
  TILE_RING,
} from "@/components/chat/composer/attachments/attachment-styles";
import { useTasks } from "@/components/tasks/tasks-context";
import { openOutside } from "@/lib/links/open-outside";

export function SavedFileTile({
  onRemove,
  refValue,
}: {
  readonly onRemove: (() => void) | null;
  readonly refValue: TaskRef;
}) {
  const { conversation } = useTasks("conversation");
  const backend = useSurfacesBackend();
  const [broken, setBroken] = useState(false);
  const raw = taskFileId(refValue);
  const fileId = raw === null ? null : ExternalId.make(raw);
  const href = (variant: "thumb" | "full") =>
    fileId === null
      ? refValue.url
      : backend.fileHref(conversation.workspaceId, fileId, variant);
  const thumb =
    fileId === null ? null : (sentPreview(fileId)?.url ?? href("thumb"));
  const name = refValue.label ?? "file";
  return (
    <li
      className={MEDIA_TILE}
      data-design="todo-file"
      title={refValue.label ?? undefined}
    >
      {thumb === null || broken ? (
        <span className="flex size-full items-center justify-center text-ink-muted">
          <PaperclipIcon className="size-4" />
        </span>
      ) : (
        // biome-ignore lint/a11y/noNoninteractiveElementInteractions: Image load failures require an onError handler.
        <img
          alt=""
          className="size-full object-cover"
          draggable={false}
          height={48}
          onError={() => setBroken(true)}
          src={thumb}
          width={48}
        />
      )}
      <button
        aria-label={`Open ${name}`}
        className={cn(TILE_COVER, TILE_RING.ready)}
        onClick={() => openOutside(href("full"))}
        type="button"
      />
      {onRemove === null ? null : (
        <AttachmentRemove name={name} onRemove={onRemove} />
      )}
    </li>
  );
}
