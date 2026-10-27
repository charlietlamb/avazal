import { PILL } from "@avazal/ui/lib/pill";
import { useState } from "react";
import { CreateChannelDialog } from "@/components/chat/channels/create-channel-dialog";
import { useChatDirectory } from "@/components/chat/chat-context";

export function CreateChannelButton() {
  const { workspaceId } = useChatDirectory();
  const [open, setOpen] = useState(false);
  if (workspaceId === null) {
    return null;
  }
  return (
    <>
      <button className={PILL} onClick={() => setOpen(true)} type="button">
        Create channel
      </button>
      {open ? (
        <CreateChannelDialog
          onClose={() => setOpen(false)}
          workspaceId={workspaceId}
        />
      ) : null}
    </>
  );
}
