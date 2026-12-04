import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { FileTextIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { MessageSourceChip } from "@/components/tasks/messages/message-source-chip";
import { TaskDocumentLink } from "@/components/tasks/task-document-link";
import { documentsQuery } from "@/documents/api/documents-queries";
import type { ItemDraft } from "@/tasks/new-item/item-draft";

function LinkChip({
  children,
  label,
  onRemove,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly onRemove: () => void;
}) {
  return (
    <FileChip className="pr-1" data-design="todo-new-link">
      <FileChip.Body>{children}</FileChip.Body>
      <FileChip.Remove aria-label={`Remove ${label}`} onClick={onRemove} />
    </FileChip>
  );
}

export function ItemLinks({
  draft,
  setDraft,
  onDocumentOpen,
}: {
  readonly onDocumentOpen: () => void;
  readonly draft: ItemDraft;
  readonly setDraft: Dispatch<SetStateAction<ItemDraft>>;
}) {
  const library = useQuery(documentsQuery());
  const { documents, message } = draft;
  if (documents.length === 0 && message === null) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {message === null ? null : (
        <MessageSourceChip
          onOpen={onDocumentOpen}
          onRemove={() =>
            setDraft((current) => ({ ...current, message: null }))
          }
          refValue={message}
        />
      )}
      {documents.map((id) => {
        const name =
          library.data?.find((node) => node.id === id)?.name ?? "Document";
        return (
          <LinkChip
            key={id}
            label={name}
            onRemove={() =>
              setDraft((current) => ({
                ...current,
                documents: current.documents.filter((entry) => entry !== id),
              }))
            }
          >
            <TaskDocumentLink
              className={`flex min-w-0 items-center gap-1.5 rounded-sm outline-none hover:text-ink ${FOCUS_RING}`}
              id={id}
              onOpen={onDocumentOpen}
            >
              <FileChip.Icon render={<FileTextIcon className="text-icon" />} />
              <FileChip.Name>{name}</FileChip.Name>
            </TaskDocumentLink>
          </LinkChip>
        );
      })}
    </div>
  );
}
