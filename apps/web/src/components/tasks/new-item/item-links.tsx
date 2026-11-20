import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { ChatCircleIcon, FileTextIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { useRefName } from "@/components/tasks/messages/message-refs";
import { LockGlyph } from "@/components/tasks/table/sheet-icons";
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
    <span
      className="inset-ring inset-ring-hairline flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-md pr-1 pl-2 text-ink-body text-xs"
      data-design="todo-new-link"
    >
      {children}
      <button
        aria-label={`Remove ${label}`}
        className="flex size-5 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-none hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        onClick={onRemove}
        type="button"
      >
        <XIcon className="size-3" />
      </button>
    </span>
  );
}

function MessageName({ refValue }: { readonly refValue: TaskRef }) {
  const { glyph, name } = useRefName(refValue);
  return (
    <>
      {glyph === "hash" ? <span className="text-ink-faint">#</span> : null}
      {glyph === "lock" ? <LockGlyph className="text-ink-faint" /> : null}
      {glyph === "none" ? (
        <ChatCircleIcon className="size-3.5 shrink-0 text-icon" />
      ) : null}
      <span className="truncate">{name}</span>
    </>
  );
}

export function ItemLinks({
  draft,
  setDraft,
}: {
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
            <FileTextIcon className="size-3.5 shrink-0 text-icon" />
            <span className="truncate">{name}</span>
          </LinkChip>
        );
      })}
    </div>
  );
}
