import { useState } from "react";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { useMyProfile } from "@/components/chat/status/use-my-profile";

const ACTION =
  "flex h-6.5 items-center rounded-sm px-2.5 font-medium text-ink text-xs shadow-line outline-none transition-colors hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30";

type SelfDialog = "edit" | "status" | null;

export function SelfIntroActions() {
  const member = useMyProfile().data?.member ?? null;
  const [dialog, setDialog] = useState<SelfDialog>(null);
  return (
    <div className="flex gap-2 pt-1">
      <button
        className={ACTION}
        onClick={() => setDialog("edit")}
        type="button"
      >
        Edit profile
      </button>
      <button
        className={ACTION}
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
