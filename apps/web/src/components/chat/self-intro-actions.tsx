import { useState } from "react";
import { INTRO_BUTTON } from "@/components/chat/intro-styles";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { useMyProfile } from "@/components/chat/status/use-my-profile";

type SelfDialog = "edit" | "status" | null;

export function SelfIntroActions() {
  const member = useMyProfile().data?.member ?? null;
  const [dialog, setDialog] = useState<SelfDialog>(null);
  return (
    <div className="flex gap-2">
      <button
        className={INTRO_BUTTON}
        onClick={() => setDialog("edit")}
        type="button"
      >
        Edit profile
      </button>
      <button
        className={INTRO_BUTTON}
        onClick={() => setDialog("status")}
        type="button"
      >
        Set a status
      </button>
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
