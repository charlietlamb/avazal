import type { DocumentId } from "@avazal/schema/documents/documents";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { ChatCircleIcon, FileTextIcon, PlusIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { SQUARE_PILL } from "@/components/tasks/new-item/item-pills";
import { DocumentSearch } from "@/components/tasks/pane/task-document-picker";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { resolveDocumentLink } from "@/tasks/api/work-documents";
import { slackMessageRef } from "@/tasks/links/task-message";

type Step = "menu" | "document" | "message";

function MessageLink({ onLink }: { readonly onLink: (ref: TaskRef) => void }) {
  const [search, setSearch] = useState("");
  const ref = slackMessageRef(search);
  return (
    <Command shouldFilter={false}>
      <CommandInput
        aria-label="Paste a Slack message link"
        autoFocus
        onValueChange={setSearch}
        placeholder="Paste a Slack message link"
        value={search}
      />
      <CommandList>
        {ref === null ? (
          search.trim() !== "" && (
            <p className="px-3 py-2 text-ink-muted text-xs" role="status">
              That isn’t a Slack message link.
            </p>
          )
        ) : (
          <CommandItem onSelect={() => onLink(ref)} value={ref.url}>
            <ChatCircleIcon />
            Link this message
          </CommandItem>
        )}
      </CommandList>
    </Command>
  );
}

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
  const client = useQueryClient();
  const [step, setStep] = useState<Step | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = () => setStep(null);
  const resolve = useMutation({
    mutationFn: (url: string) => resolveDocumentLink(client, url),
    meta: INLINE_ERRORS,
  });
  const linkDocument = (id: DocumentId) => {
    onDocument(id);
    return Promise.resolve();
  };
  return (
    <Popover
      onOpenChange={(open) => {
        setStep(open ? "menu" : null);
        resolve.reset();
      }}
      open={step !== null}
    >
      <PopoverTrigger
        aria-label="Attach"
        className={SQUARE_PILL}
        data-design="todo-new-attach"
        disabled={disabled}
      >
        <PlusIcon />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Attach"
        className={step === "menu" ? "w-70 p-0" : "w-80 p-0"}
        initialFocus={menu}
        side="top"
      >
        {step === "menu" ? (
          <Command className="outline-none" ref={menu} tabIndex={-1}>
            <CommandList>
              <CommandItem onSelect={() => setStep("document")}>
                <FileTextIcon />
                <span className="flex-1">Link a document</span>
                <span className="text-ink-subtle text-xs">Files</span>
              </CommandItem>
              {messages ? (
                <CommandItem onSelect={() => setStep("message")}>
                  <ChatCircleIcon />
                  <span className="flex-1">Link a message</span>
                  <span className="text-ink-subtle text-xs">Slack</span>
                </CommandItem>
              ) : null}
            </CommandList>
          </Command>
        ) : null}
        {step === "document" ? (
          <DocumentSearch
            busy={resolve.isPending}
            failed={resolve.isError}
            linked={new Set(documents)}
            onDocument={linkDocument}
            onDone={close}
            onUrl={(url) => resolve.mutateAsync(url).then(linkDocument)}
          />
        ) : null}
        {step === "message" ? (
          <MessageLink
            onLink={(ref) => {
              onMessage(ref);
              close();
            }}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
