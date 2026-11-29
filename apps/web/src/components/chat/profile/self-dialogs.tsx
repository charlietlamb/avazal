import type { Member } from "@avazal/schema/chat/chat";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { StatusDialog } from "@/components/chat/status/status-dialog";

export type SelfDialog = "edit" | "status" | null;

export function SelfDialogs({
  dialog,
  member,
  onClose,
}: {
  readonly dialog: string | null;
  readonly member: Member;
  readonly onClose: () => void;
}) {
  return (
    <>
      <StatusDialog
        onClose={onClose}
        open={dialog === "status"}
        status={member.status}
      />
      <DialogPresence value={dialog === "edit"}>
        {() => <EditProfileDialog member={member} onClose={onClose} />}
      </DialogPresence>
    </>
  );
}
