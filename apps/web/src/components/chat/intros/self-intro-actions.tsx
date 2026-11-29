import { Button } from "@avazal/ui/components/buttons/button";
import { useState } from "react";
import {
  type SelfDialog,
  SelfDialogs,
} from "@/components/chat/profile/self-dialogs";
import { useMyProfile } from "@/components/chat/status/use-my-profile";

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
        <SelfDialogs
          dialog={dialog}
          member={member}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
