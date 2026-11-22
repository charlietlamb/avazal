import type { DocumentId } from "@avazal/schema/documents/documents";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { MENU_FOOTNOTE } from "@avazal/ui/lib/popup";
import { PlusIcon } from "@phosphor-icons/react";
import {
  useMutation,
  usePrefetchQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { DocumentItems } from "@/components/tasks/menus/document-items";
import { MessageLinkItem } from "@/components/tasks/menus/message-link-item";
import { SQUARE_PILL } from "@/components/tasks/new-item/item-pills";
import { documentsQuery } from "@/documents/api/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { resolveDocumentLink } from "@/tasks/api/work-documents";
import { slackMessageRef } from "@/tasks/links/task-message";

export function ItemAttach({
  disabled,
  documents,
  messages,
  onDocument,
  onMessage,
}: {
  readonly disabled: boolean;
  readonly documents: readonly DocumentId[];
  readonly messages: boolean;
  readonly onDocument: (id: DocumentId) => void;
  readonly onMessage: (ref: TaskRef) => void;
}) {
  usePrefetchQuery(documentsQuery());
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const resolve = useMutation({
    mutationFn: (url: string) => resolveDocumentLink(client, url),
    onSuccess: (id) => {
      onDocument(id);
      setOpen(false);
    },
    meta: INLINE_ERRORS,
  });
  const term = search.trim();
  const message = messages ? slackMessageRef(term) : null;
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => {
        setOpen(next);
        setSearch("");
        resolve.reset();
      }}
      open={open}
    >
      <DropdownMenuTrigger
        aria-label="Attach"
        className={SQUARE_PILL}
        data-design="todo-new-attach"
        disabled={disabled}
      >
        <PlusIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80">
        <PickerSearch
          label="Search documents or paste a link"
          onChange={setSearch}
          value={search}
        />
        {message === null ? (
          <DocumentItems
            busy={resolve.isPending}
            failed={resolve.isError}
            linked={new Set(documents)}
            onDocument={onDocument}
            onUrl={(url) => resolve.mutate(url)}
            term={term}
          />
        ) : (
          <MessageLinkItem onLink={onMessage} refValue={message} />
        )}
        {messages && term === "" ? (
          <>
            <DropdownMenuSeparator />
            <p className={MENU_FOOTNOTE}>
              Paste a Slack message link to link the message.
            </p>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
