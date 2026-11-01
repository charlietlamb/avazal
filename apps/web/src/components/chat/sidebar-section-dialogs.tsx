import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { closeChannelDialog, type SectionDialog } from "@/chat/channel-dialogs";
import { useSidebarEdit } from "@/chat/use-sidebar-sections";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import {
  FIELD,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";
import { ChatDialog } from "@/components/chat/chat-dialog";

const NAME_MAX = 80;

function SectionNameDialog({
  confirmLabel,
  initial,
  onSave,
  title,
}: {
  readonly confirmLabel: string;
  readonly initial: string;
  readonly onSave: (name: string) => Promise<unknown>;
  readonly title: string;
}) {
  const [name, setName] = useState(initial);
  const save = useMutation({
    mutationFn: onSave,
    onSuccess: closeChannelDialog,
  });
  const trimmed = name.trim();
  const submit = () => {
    if (trimmed !== "" && trimmed !== initial && !save.isPending) {
      save.mutate(trimmed);
    }
  };
  return (
    <ChatDialog
      description="Sections group channels and direct messages in your sidebar. Only you see them."
      onClose={closeChannelDialog}
      open
      pending={save.isPending}
      title={title}
      width="form"
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL} htmlFor="section-name">
            Name
          </label>
          <div className={cn(FIELD, "flex h-8 items-center px-2.5")}>
            <input
              autoFocus
              className={FIELD_INPUT}
              id="section-name"
              maxLength={NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Projects"
              value={name}
            />
          </div>
        </div>
        <DialogFooter
          disabled={trimmed === "" || trimmed === initial}
          label={confirmLabel}
          onCancel={closeChannelDialog}
          onConfirm={submit}
          pending={save.isPending}
          pendingLabel="Saving…"
        />
      </form>
    </ChatDialog>
  );
}

export function SectionDialogs({ dialog }: { readonly dialog: SectionDialog }) {
  const edit = useSidebarEdit();
  switch (dialog.kind) {
    case "section-new":
      return (
        <SectionNameDialog
          confirmLabel="Create"
          initial=""
          onSave={(name) =>
            edit.mutateAsync({
              _tag: "Create",
              name,
              conversationId: dialog.conversationId,
            })
          }
          title="New section"
        />
      );
    case "section-rename":
      return (
        <SectionNameDialog
          confirmLabel="Save"
          initial={dialog.section.name ?? ""}
          onSave={(name) =>
            edit.mutateAsync({
              _tag: "Rename",
              sectionId: dialog.section.id,
              name,
            })
          }
          title="Rename section"
        />
      );
    default:
      return (
        <ChannelConfirmDialog
          confirmLabel="Delete section"
          description="Its conversations move back to Channels and Direct messages. Nothing changes in Slack."
          onClose={closeChannelDialog}
          onConfirm={() =>
            edit.mutateAsync({ _tag: "Delete", sectionId: dialog.section.id })
          }
          title={`Delete ${dialog.section.name ?? "section"}?`}
        />
      );
  }
}
