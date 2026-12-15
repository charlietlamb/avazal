import { fileRefsOf, withoutTaskFile } from "@avazal/schema/tasks/task-files";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@phosphor-icons/react";
import { useRef } from "react";
import { AttachmentRemove } from "@/components/chat/composer/attachments/attachment-remove";
import { MEDIA_TILE } from "@/components/chat/composer/attachments/attachment-styles";
import { FileCard } from "@/components/chat/composer/attachments/file-card";
import { MediaTile } from "@/components/chat/composer/attachments/media-tile";
import { SavedFileTile } from "@/components/tasks/files/saved-file-tile";
import type { TaskFiles as Files } from "@/components/tasks/files/use-task-files";
import { useTasks } from "@/components/tasks/tasks-context";

function PendingFiles({ files }: { readonly files: Files }) {
  return files.pending.map((attachment) => {
    const Tile = attachment.preview._tag === "None" ? FileCard : MediaTile;
    return (
      <Tile
        attachment={attachment}
        key={attachment.id}
        onRetry={() => files.retry(attachment)}
      >
        <AttachmentRemove
          name={attachment.name}
          onRemove={() => files.remove(attachment.id)}
        />
      </Tile>
    );
  });
}

export function UploadingFiles({ files }: { readonly files: Files }) {
  return files.pending.length === 0 ? null : (
    <ul
      aria-label="Uploading files"
      className="flex flex-wrap gap-1.5 py-1"
      data-design="todo-files-uploading"
    >
      <PendingFiles files={files} />
    </ul>
  );
}

export function TaskFiles({
  field,
  files,
  task,
}: {
  readonly field: TaskField;
  readonly files: Files;
  readonly task: Task;
}) {
  const { save } = useTasks("save");
  const input = useRef<HTMLInputElement>(null);
  const value = task.values[field.id];
  const saved = fileRefsOf(value);
  return (
    <ul
      aria-label={field.name}
      className="flex flex-wrap gap-1.5 py-1"
      data-design="todo-files"
    >
      {saved.map((ref) => (
        <SavedFileTile
          key={ref.url}
          onRemove={() =>
            save(task.id, field.id, withoutTaskFile(value, ref.url))
          }
          refValue={ref}
        />
      ))}
      <PendingFiles files={files} />
      <li className="flex">
        <IconButton
          aria-label="Add files"
          className={cn(
            MEDIA_TILE,
            "text-ink-muted transition-colors hover:bg-alpha-8 hover:text-ink"
          )}
          data-design="todo-files-add"
          onClick={() => input.current?.click()}
          size={null}
          type="button"
          variant={null}
        >
          <PlusIcon className="size-4" />
        </IconButton>
        <input
          className="hidden"
          multiple
          onChange={(event) => {
            files.add([...(event.currentTarget.files ?? [])]);
            event.currentTarget.value = "";
          }}
          ref={input}
          type="file"
        />
      </li>
    </ul>
  );
}
