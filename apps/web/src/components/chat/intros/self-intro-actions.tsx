import { Button } from "@avazal/ui/components/buttons/button";
import { useState } from "react";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { useMyProfile } from "@/components/chat/status/use-my-profile";

type SelfDialog = "edit" | "status" | null;

export function SelfIntroActions() {
  const member = useMyProfile().data?.member ?? null;
  const [dialog, setDialog] = useState<SelfDialog>(null);
  return (
    <div className="flex gap-2">
      <Button onClick={() => setDialog("edit")} size="mail" variant="line">
        Edit profile
      </Button>
      <Button onClick={() => setDialog("status")} size="mail" variant="line">
        Set a status
      </Button>
      {member === null ? null : (
        <>
          <StatusDialog
            onClose={() => setDialog(null)}
            open={dialog === "status"}
            status={member.status}
          />
          {dialog === "edit" ? (
            <EditProfileDialog
              member={member}
              onClose={() => setDialog(null)}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
