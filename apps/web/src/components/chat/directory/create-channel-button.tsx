import { Pill } from "@avazal/ui/components/pill";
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
      <Pill
        onClick={() => setOpen(true)}
        render={<button type="button" />}
        variant="action"
      >
        Create channel
      </Pill>
      {open ? (
        <CreateChannelDialog
          onClose={() => setOpen(false)}
          workspaceId={workspaceId}
        />
      ) : null}
    </>
  );
}
