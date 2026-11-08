import {
  closeChannelDialog,
  type SectionDialog,
} from "@/chat/channels/channel-dialogs";
import { useSidebarEdit } from "@/chat/sidebar/use-sidebar-sections";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { SectionNameDialog } from "@/components/chat/sidebar/sections/section-name-dialog";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function SidebarSectionDialogs({
  dialog,
}: {
  readonly dialog: SectionDialog;
}) {
  const edit = useSidebarEdit(INLINE_ERRORS);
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
