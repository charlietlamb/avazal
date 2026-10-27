import { Pill } from "@avazal/ui/components/pill";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";

export function CreateGroupButton() {
  const { capabilities, workspaceId } = useChatDirectory();
  const open = useOpenLink();
  const provider = capabilities?.linkOut?.label ?? null;
  if (provider === null || workspaceId === null) {
    return null;
  }
  return (
    <Pill
      onClick={() => open("workspace")}
      render={<button type="button" />}
      title={`User groups are created in ${provider}`}
      variant="action"
    >
      Create user group
    </Pill>
  );
}
