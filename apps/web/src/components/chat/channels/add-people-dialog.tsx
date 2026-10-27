import type { Conversation } from "@avazal/schema/chat";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { plural } from "@avazal/ui/lib/plural";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { AddPeopleForm } from "@/components/chat/channels/add-people-form";
import { DIALOG_DESCRIPTION } from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";

const createdLabel = (count: number) => {
  if (count === 0) {
    return "Add";
  }
  return `Add ${plural(count, "person", "people")}`;
};

export function AddPeopleContent({
  conversation,
  onClose,
  step,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
  readonly step?: ReactNode;
}) {
  const { capabilities } = useChatDirectory();
  const provider = capabilities?.linkOut?.label ?? null;
  const creating = step !== undefined;
  const historyLine =
    provider === null
      ? "They'll see the full history."
      : `They'll see the full history, in ${provider} too.`;
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className={cn(DIALOG_TITLE, "truncate")}>
            Add people to #{conversation.name}
          </DialogTitle>
          {step}
        </div>
        <DialogDescription className={DIALOG_DESCRIPTION}>
          {creating ? "Search by name, email or user group." : historyLine}
        </DialogDescription>
      </div>
      <AddPeopleForm
        cancelLabel={creating ? "Skip for now" : "Cancel"}
        conversation={conversation}
        onDone={onClose}
        submitLabel={creating ? createdLabel : () => "Add"}
        withExternalNote={!creating}
      />
    </>
  );
}

export function AddPeopleDialog({
  conversation,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
}) {
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-120")}
        showCloseButton={false}
      >
        <AddPeopleContent conversation={conversation} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}
