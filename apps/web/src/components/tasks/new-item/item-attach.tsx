import type { DocumentId } from "@avazal/schema/documents/documents";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_CARET } from "@avazal/ui/lib/popup";
import {
  CaretRightIcon,
  ChatCircleIcon,
  FileTextIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DocumentItems } from "@/components/tasks/menus/document-items";
import { MessageLinkItems } from "@/components/tasks/menus/message-link-items";
import { SQUARE_PILL } from "@/components/tasks/new-item/item-pills";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { resolveDocumentLink } from "@/tasks/api/work-documents";

type Step = "menu" | "document" | "message";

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
  const resolve = useMutation({
    mutationFn: (url: string) => resolveDocumentLink(client, url),
    onSuccess: (id) => {
      onDocument(id);
      setStep(null);
    },
    meta: INLINE_ERRORS,
  });
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        setStep(open ? "menu" : null);
        resolve.reset();
      }}
      open={step !== null}
    >
      <DropdownMenuTrigger
        aria-label="Attach"
        className={SQUARE_PILL}
        data-design="todo-new-attach"
        disabled={disabled}
      >
        <PlusIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={step === "menu" ? "w-52" : "w-80"}
        side="top"
      >
        {step === "menu" ? (
          <>
            <DropdownMenuItem
              closeOnClick={false}
              onClick={() => setStep("document")}
            >
              <FileTextIcon />
              Link a document
              <CaretRightIcon aria-hidden className={MENU_CARET} />
            </DropdownMenuItem>
            {messages ? (
              <DropdownMenuItem
                closeOnClick={false}
                onClick={() => setStep("message")}
              >
                <ChatCircleIcon />
                Link a message
                <CaretRightIcon aria-hidden className={MENU_CARET} />
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}
        {step === "document" ? (
          <DocumentItems
            busy={resolve.isPending}
            failed={resolve.isError}
            linked={new Set(documents)}
            onDocument={onDocument}
            onUrl={(url) => resolve.mutate(url)}
          />
        ) : null}
        {step === "message" ? <MessageLinkItems onLink={onMessage} /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
