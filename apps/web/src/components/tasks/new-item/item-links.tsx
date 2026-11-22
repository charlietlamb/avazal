import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import { ChatCircleIcon, FileTextIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import { useRefName } from "@/components/tasks/messages/message-refs";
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

function MessageName({ refValue }: { readonly refValue: TaskRef }) {
  const { conversation, glyph, name } = useRefName(refValue);
  return (
    <>
      <FileChip.Icon
        render={
          glyph === "none" ? (
            <ChatCircleIcon className="text-icon" />
          ) : (
            <span className="flex items-center justify-center text-icon *:size-full">
              <ChannelGlyph conversation={conversation} />
            </span>
          )
        }
      />
      <FileChip.Name>{name}</FileChip.Name>
    </>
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
  const library = useQuery({
    ...documentsQuery(),
    enabled: draft.documents.length > 0,
  });
  const { documents, message } = draft;
  if (documents.length === 0 && message === null) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {message === null ? null : (
        <LinkChip
          label="message"
          onRemove={() =>
            setDraft((current) => ({ ...current, message: null }))
          }
        >
          <MessageName refValue={message} />
        </LinkChip>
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
              className="flex min-w-0 items-center gap-1.5 rounded-sm outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
              id={id}
              name={name}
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
