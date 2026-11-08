import { Pill } from "@avazal/ui/components/pill/pill";
import { useState } from "react";
import { GroupDialog } from "@/components/chat/directory/groups/group-dialog";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function CreateGroupButton() {
  const { provider, workspaceId } = useChatDirectory();
  const [open, setOpen] = useState(false);
  if (provider !== "slack" || workspaceId === null) {
    return null;
  }
  return (
    <>
      <Pill
        onClick={() => setOpen(true)}
        render={<button type="button" />}
        variant="action"
      >
        Create user group
      </Pill>
      {open ? (
        <GroupDialog group={null} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
