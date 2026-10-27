import { PILL } from "@avazal/ui/lib/pill";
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
    <button
      className={PILL}
      onClick={() => open("workspace")}
      title={`User groups are created in ${provider}`}
      type="button"
    >
      Create user group
    </button>
  );
}
